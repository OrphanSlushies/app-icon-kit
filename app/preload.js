// App Icon Kit — safe bridge between the window and the main process.
const { contextBridge, ipcRenderer } = require('electron');
const call = async (ch, ...args) => { const r = await ipcRenderer.invoke(ch, ...args); if (!r.ok) throw new Error(r.error); return r.data; };
contextBridge.exposeInMainWorld('kit', {
  load: () => call('apps:load'),
  save: (list) => call('apps:save', list),
  where: () => call('apps:where'),
  openDataFolder: () => call('apps:openFolder'),
  saveZip: (filename, bytes) => call('file:saveZip', filename, bytes),
  link: {
    inspect: (id, l) => call('link:inspect', id, l),
    apply: (id, l, spec, assets) => call('link:apply', id, l, spec, assets),
    pick: () => call('link:pick'),
    open: (l) => call('link:open', l),
    versions: (id, l) => call('link:versions', id, l),
    releasePlan: (l, spec, assets) => call('repo:releasePlan', l, spec, assets),
    release: (l, spec, assets, expect) => call('repo:release', l, spec, assets, expect),
    push: (l, spec, assets) => call('repo:push', l, spec, assets),
  },
  github: { status: () => call('gh:status'), set: (t) => call('gh:set', t), clear: () => call('gh:clear') },
  open: (url) => call('open:external', url),
  win: (what) => call('win:ctl', what),
  brand: (name, png) => call('win:brand', name, png),
  version: () => call('sys:version'),
  finishExe: () => call('kit:finishExe'),
  update: {
    check: () => call('update:check'), install: (f) => call('update:install', f),
    folder: () => call('update:folder'), pick: () => call('update:pick'), openFolder: () => call('update:openFolder'),
    onAvailable: (fn) => { const h = (_e, v) => fn(v); ipcRenderer.on('update:available', h); return () => ipcRenderer.removeListener('update:available', h); },
  },
  onMax: (fn) => { const h = (_e, v) => fn(v); ipcRenderer.on('win:max', h); return () => ipcRenderer.removeListener('win:max', h); },
});
