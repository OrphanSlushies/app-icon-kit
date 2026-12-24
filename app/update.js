// App Icon Kit — self-update, the same way PC Housekeeping does it.
// A newer zip saved into the updates folder shows "ready to install":
//   app-icon-kit-update-vX.Y.Z.zip   app only (small): replaces resources\app.asar
//   App-Icon-Kit-X.Y.Z-win-x64.zip   full package: replaces the whole app folder
const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const { runPs, psStr } = require('./ps');

const UPD_RX = [/^app-icon-kit-update-v(\d+\.\d+\.\d+)\.zip$/i, /^app-icon-kit-(\d+\.\d+\.\d+)-win-x64\.zip$/i];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function cmpVer(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0), pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}

module.exports = function makeUpdater({ send, settings }) {
  const defaultDir = () => path.join(app.getPath('desktop'), 'Dev Stuff', 'Windows Apps', 'App Icon Kit');
  const dir = () => settings.get().updateDir || defaultDir();
  let watcher = null, watchDir = null, lastOffered = null, timer = null;

  function readZipText(zip, name) {
    const script = `Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::OpenRead(${psStr(zip)})
try { $e = $z.Entries | Where-Object { $_.Name -eq ${psStr(name)} } | Select-Object -First 1
  $t = ''; if ($e) { $r = New-Object IO.StreamReader($e.Open()); $t = $r.ReadToEnd(); $r.Close() }
  '@@R ' + (ConvertTo-Json -Compress -InputObject $t) } finally { $z.Dispose() }`;
    return runPs(script).catch(() => '');
  }

  async function find() {
    const d = dir();
    let names = [];
    try { names = await fsp.readdir(d); } catch { return { dir: d, found: false, missingDir: true }; }
    let best = null;
    for (const n of names) {
      for (const rx of UPD_RX) {
        const m = n.match(rx);
        if (m && cmpVer(m[1], app.getVersion()) > 0) {
          const full = rx === UPD_RX[1];
          if (!best || cmpVer(m[1], best.version) > 0 || (cmpVer(m[1], best.version) === 0 && best.full && !full)) best = { version: m[1], file: path.join(d, n), full };
        }
      }
    }
    if (!best) return { dir: d, found: false };
    let size = -1;   // the file may still be copying: wait until its size stops changing
    for (let i = 0; i < 10; i++) {
      const s = (await fsp.stat(best.file)).size;
      if (s === size && s > 0) break;
      size = s; await sleep(700);
    }
    best.notes = (await readZipText(best.file, 'CHANGES.txt')) || '';
    return { dir: d, found: true, ...best };
  }

  async function check(manual) {
    const r = await find();
    if (r.found && (manual || lastOffered !== r.version)) { lastOffered = r.version; send('update:available', r); }
    return r;
  }

  function watch() {
    const d = dir();
    if (watchDir === d && watcher) return;
    if (watcher) { try { watcher.close(); } catch { /* ignore */ } watcher = null; }
    watchDir = d;
    try {
      let t;
      watcher = fs.watch(d, () => { clearTimeout(t); t = setTimeout(() => check(false).catch(() => {}), 1500); });
      watcher.on('error', () => { watcher = null; });
    } catch { watcher = null; }
  }

  function start() {
    watch();
    setTimeout(() => check(false).catch(() => {}), 2000);
    clearInterval(timer);
    timer = setInterval(() => { watch(); check(false).catch(() => {}); }, 5 * 60 * 1000);
  }

  async function install(file) {
    const r = await find();
    if (!r.found || r.file !== file) throw new Error('That update file is gone. Check again.');
    const appDir = path.dirname(process.execPath);
    const nonce = Math.random().toString(36).slice(2);
    const logFile = path.join(os.tmpdir(), 'app-icon-kit-update.log');
    let body = await fsp.readFile(path.join(__dirname, 'updater.ps1'), 'utf8');
    body = body.replace(/^param\([\s\S]*?\n\)\s*$/m, `$Zip = ${psStr(file)}\n$AppDir = ${psStr(appDir)}\n$WaitPid = ${process.pid}\n$Nonce = ${psStr(nonce)}\n$ExeName = ${psStr(path.basename(process.execPath))}\n`);
    const bodyFile = path.join(os.tmpdir(), 'app-icon-kit-updater.txt');
    await fsp.writeFile(bodyFile, body, 'utf8');
    await runPs(`$b = [IO.File]::ReadAllText(${psStr(bodyFile)})
$enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($b))
Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-EncodedCommand',$enc)
'@@R true'`);
    for (let i = 0; i < 120; i++) {   // only close once the updater has really started
      await sleep(250);
      const txt = await fsp.readFile(logFile, 'utf8').catch(() => '');
      if (txt.includes(nonce)) { setTimeout(() => app.quit(), 200); return true; }
    }
    throw new Error("The updater didn't start, so the app stayed open. Try again, or tell Claude.");
  }

  return { dir, find, check, watch, start, install, setDir: (d) => { settings.set({ updateDir: d }); watch(); } };
};
