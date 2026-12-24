// App Icon Kit — main process. Stores apps in %APPDATA%\App Icon Kit\apps.json, writes icon packs,
// and applies names and icons to linked apps (see link.js).
const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const link = require('./link');
const makeUpdater = require('./update');

let win;
const userData = () => app.getPath('userData');
const dataFile = () => path.join(userData(), 'apps.json');
const prefsFile = () => path.join(userData(), 'prefs.json');

async function readJson(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch { return fallback; }
}
async function writeJson(file, value) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await fsp.rename(tmp, file);
}

const settings = {
  get() { try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch { return {}; } },
  set(patch) { const next = { ...settings.get(), ...patch }; fs.mkdirSync(path.dirname(prefsFile()), { recursive: true }); fs.writeFileSync(prefsFile(), JSON.stringify(next, null, 2)); },
};
const updater = makeUpdater({ send: (ch, p) => { if (win && !win.isDestroyed()) win.webContents.send(ch, p); }, settings });

const handle = (ch, fn) => ipcMain.handle(ch, async (_e, ...args) => {
  try { return { ok: true, data: await fn(...args) }; } catch (e) { return { ok: false, error: e && e.message ? e.message : String(e) }; }
});

// First run: seed. Later runs: give known apps their link once (1.0.0 had no links).
handle('apps:load', async () => {
  let list;
  if (!fs.existsSync(dataFile())) list = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
  else {
    list = await readJson(dataFile(), null);
    if (!Array.isArray(list)) throw new Error('Could not read ' + dataFile());
  }
  let changed = !fs.existsSync(dataFile());
  for (const a of list) {
    if ((a.linkVer || 0) < 2) {
      a.linkVer = 2; changed = true;
      if (a.link) a.link = link.upgradeLink(a.id, a.link, app.getPath('desktop'));
    }
    if (!('letters' in a)) { a.letters = ({ 'pc-housekeeping': 'Pc', 'app-icon-kit': 'Ik' })[a.id] || ''; changed = true; }
    if (a.linkChecked) continue;
    a.linkChecked = true; changed = true;
    if (a.link) continue;
    const l = link.defaultLink(a.id, app.getPath('desktop'));
    if (!l) continue;
    a.link = l;
    if (l.kind === 'chrome') {
      // keep the extension's real name so the first save doesn't rename it by surprise
      try { const r = await link.pickFolder(l.folder); if (r.appName) a.name = r.appName; } catch { /* keep kit name */ }
    }
  }
  if (changed) await writeJson(dataFile(), list);
  return list;
});
handle('apps:save', async (list) => {
  if (!Array.isArray(list)) throw new Error('bad list');
  await writeJson(dataFile(), list);
  return true;
});
handle('apps:where', async () => dataFile());
handle('apps:openFolder', async () => { shell.openPath(userData()); return true; });

/* GitHub token: kept encrypted with Windows' own data protection (safeStorage), never in apps.json. */
const tokenFile = () => path.join(userData(), 'github-token.bin');
function getToken() {
  try {
    const b = fs.readFileSync(tokenFile());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : null;
  } catch { return null; }
}
handle('gh:status', async () => {
  const t = getToken();
  if (!t) return { set: false };
  try { return { set: true, login: await link.checkToken(t) }; } catch (e) { return { set: true, error: e.message }; }
});
handle('gh:set', async (token) => {
  token = String(token || '').trim();
  if (!token) throw new Error('Paste a token first.');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows could not protect the token on this PC, so it was not saved.');
  const login = await link.checkToken(token);
  await fsp.mkdir(userData(), { recursive: true });
  await fsp.writeFile(tokenFile(), safeStorage.encryptString(token));
  return { set: true, login };
});
handle('gh:clear', async () => { await fsp.rm(tokenFile(), { force: true }); return { set: false }; });
handle('repo:push', (l, spec, assets) => link.pushRepo(getToken(), l, spec, assets, nativeImage));
handle('repo:releasePlan', (l, spec, assets) => link.releasePlan(getToken(), l, spec, assets, nativeImage));
handle('repo:release', (l, spec, assets, expect) => link.release(getToken(), l, spec, assets, nativeImage, expect));
handle('link:versions', (id, l) => link.versions(id, l, app.getVersion(), getToken()));

handle('link:inspect', (id, l) => link.inspect(id, l, userData()));
function exeCtx() {
  const desk = app.getPath('desktop'), dev = path.join(desk, 'Dev Stuff');
  return {
    selfExe: app.isPackaged ? process.execPath : null,
    shortcutDirs: [desk, dev, path.join(dev, 'Windows Apps'), path.join(dev, 'Windows Apps', 'PC Manager'), path.join(dev, 'rom sorter windows')],
  };
}
handle('link:apply', (id, l, spec, assets) => link.apply(id, l, spec, assets, userData(), nativeImage, exeCtx()));
// After App Icon Kit changed its own .exe: close, so the helper can swap it and start the new one.
handle('kit:finishExe', async () => { setTimeout(() => app.quit(), 300); return true; });
handle('link:pick', async () => {
  const prefs = await readJson(prefsFile(), {});
  const r = await dialog.showOpenDialog(win, {
    title: 'Pick the extension folder (the one with manifest.json)',
    defaultPath: prefs.lastLinkDir && fs.existsSync(prefs.lastLinkDir) ? prefs.lastLinkDir : path.join(app.getPath('desktop'), 'Dev Stuff'),
    properties: ['openDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  prefs.lastLinkDir = path.dirname(r.filePaths[0]);
  await writeJson(prefsFile(), prefs).catch(() => {});
  return link.pickFolder(r.filePaths[0]);
});
handle('link:open', async (l) => { if (l && l.kind === 'chrome') { if (l.folder) shell.openPath(l.folder); else if (/^[\w.-]+\/[\w.-]+$/.test(l.repo || '')) shell.openExternal('https://github.com/' + l.repo); } else shell.openPath(link.brandDir(userData())); return true; });
handle('link:brandApps', async () => Object.keys(link.BRAND_APPS));

handle('file:saveZip', async (filename, bytes) => {
  const prefs = await readJson(prefsFile(), {});
  const startDir = prefs.lastDir && fs.existsSync(prefs.lastDir) ? prefs.lastDir : app.getPath('downloads');
  const r = await dialog.showSaveDialog(win, {
    title: 'Save icon pack', defaultPath: path.join(startDir, path.basename(filename)),
    filters: [{ name: 'Zip file', extensions: ['zip'] }],
  });
  if (r.canceled || !r.filePath) return { status: 'declined' };
  await fsp.writeFile(r.filePath, Buffer.from(bytes));
  prefs.lastDir = path.dirname(r.filePath);
  await writeJson(prefsFile(), prefs).catch(() => {});
  shell.showItemInFolder(r.filePath);
  return { status: 'saved', path: r.filePath };
});

// window
handle('win:ctl', (what) => {
  if (!win) return false;
  if (what === 'min') win.minimize();
  else if (what === 'max') (win.isMaximized() ? win.unmaximize() : win.maximize());
  else if (what === 'close') win.close();
  return win.isMaximized();
});
handle('win:brand', (name, png) => {
  if (!win) return false;
  if (name) win.setTitle(name);
  if (png && png.length) { const img = nativeImage.createFromBuffer(Buffer.from(png)); if (!img.isEmpty()) win.setIcon(img); }
  return true;
});
handle('update:check', () => updater.check(true));
handle('update:install', (file) => updater.install(file));
handle('update:folder', () => ({ dir: updater.dir() }));
handle('update:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Folder where you save App Icon Kit updates', defaultPath: updater.dir(), properties: ['openDirectory'] });
  if (!r.canceled && r.filePaths[0]) updater.setDir(r.filePaths[0]);
  return { dir: updater.dir() };
});
handle('update:openFolder', () => shell.openPath(updater.dir()));
handle('sys:version', () => app.getVersion());
handle('open:external', (url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return true; });

function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 900, minWidth: 820, minHeight: 600, show: false,
    title: 'App Icon Kit', backgroundColor: '#0b1020', frame: false,
    icon: path.join(__dirname, 'ui', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.removeMenu();
  win.on('maximize', () => win.webContents.send('win:max', true));
  win.on('unmaximize', () => win.webContents.send('win:max', false));
  win.once('ready-to-show', () => win.show());
  win.webContents.once('did-finish-load', () => updater.start());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
