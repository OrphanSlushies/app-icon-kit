// App Icon Kit — the Windows side of a rename: the .exe file's own icon and name, the .ico in the app's
// folder, and the shortcuts that point at the .exe. (1.6.0)
//
// Electron and .NET programs keep their icon and "File description" (what Task Manager and Explorer show)
// inside the .exe, so the kit writes a patched copy and swaps it in:
//   * another app: only while that app is closed (a running .exe can't be replaced)
//   * App Icon Kit itself: a small PowerShell helper waits for the kit to close, swaps it, and starts it again
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const { ResEdit, PE } = require('./vendor/resedit.cjs');
const { runPs, psStr } = require('./ps');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A name Windows accepts as a file name.
function fileNameFor(name) {
  let n = String(name || '').trim().slice(0, 60).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n)) n += ' app';
  return n || 'App';
}

// The program in an app's folder: the only .exe in its top folder, or the one we were told about.
async function findExe(folder, hint) {
  if (hint && fs.existsSync(hint)) return hint;
  let names = [];
  try { names = await fsp.readdir(folder); } catch { throw new Error('Can\'t open the app\'s folder: ' + folder); }
  const exes = names.filter((n) => /\.exe$/i.test(n) && !/\.aik-new$/i.test(n));
  if (exes.length === 1) return path.join(folder, exes[0]);
  if (!exes.length) throw new Error('No .exe in ' + folder);
  throw new Error('More than one .exe in ' + folder + ': ' + exes.join(', '));
}

// Icon + version-info names, written into a copy of the .exe (the original is untouched).
function patchExe(bytes, icoBytes, name) {
  const exe = PE.NtExecutable.from(bytes);
  const res = PE.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(Buffer.from(icoBytes));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const gid = groups.length ? groups[0].id : 1, lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, lang, ico.icons.map((i) => i.data));
  const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  for (const vi of vis) {
    const langs = vi.getAllLanguagesForStringValues();
    for (const l of (langs.length ? langs : [{ lang: 1033, codepage: 1200 }])) {
      vi.setStringValues(l, { FileDescription: name, ProductName: name, InternalName: name, OriginalFilename: fileNameFor(name) + '.exe' });
    }
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  return Buffer.from(exe.generate());
}

// Paths of every running program (lower case), to tell if an app is open.
async function runningPaths() {
  try {
    const r = await runPs("$p = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path } | ForEach-Object { $_.Path.ToLower() }); '@@R ' + (ConvertTo-Json -Compress -InputObject $p)");
    return new Set(Array.isArray(r) ? r : r ? [r] : []);
  } catch { return new Set(); }
}

// PowerShell that points shortcuts at the new .exe (Desktop, Dev Stuff, Start menu, taskbar pins) and
// refreshes Explorer's icon cache. Used by both the direct swap and the self-swap helper.
const SHORTCUT_PS = `
function Update-Shortcuts([string]$Old, [string]$New, [string[]]$Extra) {
  $n = 0
  try {
  $dirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'),
            [Environment]::GetFolderPath('Programs'), (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch')) + $Extra
  $sh = New-Object -ComObject WScript.Shell
  $oldBase = [IO.Path]::GetFileNameWithoutExtension($Old); $newBase = [IO.Path]::GetFileNameWithoutExtension($New)
  foreach ($d in ($dirs | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique)) {
    $depth = if ($d -like '*Programs*' -or $d -like '*Quick Launch*') { 5 } else { 1 }
    foreach ($f in (Get-ChildItem -LiteralPath $d -Filter *.lnk -File -Recurse -Depth $depth -ErrorAction SilentlyContinue)) {
      try {
        $l = $sh.CreateShortcut($f.FullName)
        if ($l.TargetPath -and ($l.TargetPath -ieq $Old -or $l.TargetPath -ieq $New)) {
          if ($l.TargetPath -ieq $New -and $f.BaseName -ine $oldBase) { continue }
          $l.TargetPath = $New; $l.WorkingDirectory = [IO.Path]::GetDirectoryName($New); $l.IconLocation = "$New,0"; $l.Save()
          if ($f.BaseName -ieq $oldBase -and $oldBase -ine $newBase) {
            $dest = Join-Path $f.DirectoryName ($newBase + '.lnk')
            if (-not (Test-Path -LiteralPath $dest)) { Rename-Item -LiteralPath $f.FullName -NewName ($newBase + '.lnk') }
          }
          $n++
        }
      } catch { }
    }
  }
  } catch { }
  try { Start-Process -FilePath "$env:WINDIR\\System32\\ie4uinit.exe" -ArgumentList '-show' -WindowStyle Hidden } catch { }
  return $n
}
`;

async function fixShortcuts(oldPath, newPath, extraDirs) {
  const script = SHORTCUT_PS + `\n$c = Update-Shortcuts ${psStr(oldPath)} ${psStr(newPath)} @(${(extraDirs || []).map(psStr).join(',')})\n'@@R ' + $c`;
  try { return await runPs(script); } catch { return 0; }
}

// Replace the .ico files in the app's top folder (e.g. RomTools.ico, which ROM Tools builds with).
async function writeFolderIcons(folder, icoBytes) {
  const written = [];
  let names = [];
  try { names = await fsp.readdir(folder); } catch { return written; }
  for (const n of names.filter((x) => /\.ico$/i.test(x))) {
    try { await fsp.writeFile(path.join(folder, n), Buffer.from(icoBytes)); written.push(n); } catch { /* read-only: skip */ }
  }
  return written;
}

/*
 * Apply a name + icon to an app's .exe.
 *   folder: the app's top folder; exePath: optional exact .exe; self: true for App Icon Kit itself
 *   extraDirs: more folders to look for shortcuts in (e.g. Desktop\Dev Stuff)
 * Returns { message, restart } — restart means the kit will close and reopen to finish.
 */
async function applyExe({ folder, exePath, name, ico, self, extraDirs, appLabel }) {
  const exe = await findExe(folder, exePath);
  const dir = path.dirname(exe);
  const final = path.join(dir, fileNameFor(name) + '.exe');
  const renamed = path.resolve(final).toLowerCase() !== path.resolve(exe).toLowerCase();
  if (renamed && fs.existsSync(final) && path.resolve(final).toLowerCase() !== path.resolve(exe).toLowerCase()) {
    // same name in another letter case is fine; a different existing file is not
    if (fs.realpathSync.native ? fs.realpathSync.native(final).toLowerCase() !== fs.realpathSync.native(exe).toLowerCase() : true) {
      throw new Error('There is already a file called ' + path.basename(final) + ' in ' + dir + '.');
    }
  }
  const icons = await writeFolderIcons(dir, ico);
  const staged = final + '.aik-new';
  await fsp.writeFile(staged, patchExe(await fsp.readFile(exe), ico, name));

  if (self) {
    const nonce = Math.random().toString(36).slice(2);
    const log = path.join(os.tmpdir(), 'app-icon-kit-swap.log');
    const body = SHORTCUT_PS + `
$ErrorActionPreference = 'Stop'
function Log($m) { Add-Content -Path ${psStr(log)} -Value ("{0:u}  {1}" -f (Get-Date), $m) }
Log "Started ${nonce}"
$old = ${psStr(exe)}; $new = ${psStr(final)}; $staged = ${psStr(staged)}
try {
  try { Wait-Process -Id ${process.pid} -Timeout 60 -ErrorAction SilentlyContinue } catch {}
  Start-Sleep -Milliseconds 600
  $ok = $false
  for ($i = 0; $i -lt 20 -and -not $ok; $i++) {
    try { if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Force }; Move-Item -LiteralPath $staged -Destination $new -Force; $ok = $true } catch { Start-Sleep -Milliseconds 500 }
  }
  if (-not $ok) { throw 'Could not replace the .exe (is App Icon Kit still open?)' }
  Log "Swapped to $new"
  $c = Update-Shortcuts $old $new @(${(extraDirs || []).map(psStr).join(',')})
  Log "Shortcuts updated: $c"
} catch {
  Log "FAILED: $($_.Exception.Message)"
  if (-not (Test-Path -LiteralPath $old) -and -not (Test-Path -LiteralPath $new) -and (Test-Path -LiteralPath $staged)) { Move-Item -LiteralPath $staged -Destination $new -Force }
}
if (Test-Path -LiteralPath $new) { Start-Process -FilePath $new } elseif (Test-Path -LiteralPath $old) { Start-Process -FilePath $old }
`;
    const bodyFile = path.join(os.tmpdir(), 'app-icon-kit-swap.txt');
    await fsp.writeFile(bodyFile, body, 'utf8');
    await runPs(`$b = [IO.File]::ReadAllText(${psStr(bodyFile)})
$enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($b))
Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-EncodedCommand',$enc)
'@@R true'`);
    for (let i = 0; i < 120; i++) {
      await sleep(250);
      const txt = await fsp.readFile(log, 'utf8').catch(() => '');
      if (txt.includes(nonce)) return { restart: true, message: 'App Icon Kit will close and open again to change its own .exe' + (renamed ? ' to ' + path.basename(final) : '') + '.' };
    }
    await fsp.rm(staged, { force: true });
    throw new Error("The helper that swaps App Icon Kit's .exe didn't start. Try again.");
  }

  // another app: only while it's closed
  const running = await runningPaths();
  if (running.has(exe.toLowerCase())) {
    await fsp.rm(staged, { force: true });
    throw new Error((appLabel || path.basename(exe, '.exe')) + ' is open. Close it, then press Save again to change its .exe icon' + (renamed ? ' and file name' : '') + '.');
  }
  try {
    await fsp.rm(exe, { force: false });
  } catch (e) {
    await fsp.rm(staged, { force: true });
    throw new Error('Windows would not let go of ' + path.basename(exe) + ' (' + (e.code || e.message) + '). Close the app and try again.');
  }
  await fsp.rename(staged, final);
  const links = await fixShortcuts(exe, final, extraDirs);
  const bits = ['.exe icon updated'];
  if (renamed) bits.push('renamed ' + path.basename(exe) + ' to ' + path.basename(final));
  if (icons.length) bits.push(icons.join(', ') + ' replaced');
  if (links) bits.push(links + ' shortcut' + (links === 1 ? '' : 's') + ' updated');
  return { restart: false, exe: final, message: bits.join(', ') + '.' };
}

module.exports = { applyExe, findExe, fileNameFor, patchExe };
