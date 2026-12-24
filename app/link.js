// App Icon Kit — applying a name and icon to the real apps.
// Two kinds of link:
//   brand:  the app reads %APPDATA%\App Icon Kit\brands\<id>.json (+ <id>.png, <id>.ico) itself
//           (PC Housekeeping 1.2.8+, ROM Tools 3.1.1+, App Icon Kit).
//   chrome: a Chrome extension folder; the kit rewrites manifest.json's name and the icon files it points to.
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const crypto = require('crypto');
const exe = require('./exe');

const BRAND_APPS = {
  'pc-housekeeping': { label: 'PC Housekeeping', when: 'PC Housekeeping updates its name and icon a few seconds after you save (version 1.2.8 or newer). Its .exe file is renamed too while it is closed (needs 1.3.2 or newer to keep updating).' },
  'rom-tools': { label: 'ROM Tools', when: 'ROM Tools shows the new name and icon the next time you open it (version 3.1.1 or newer). Its .exe file is renamed too while it is closed (needs 3.2.1 or newer to keep updating).' },
  'app-icon-kit': { label: 'App Icon Kit', when: 'This program updates right away.' },
};

function brandDir(userData) { return path.join(userData, 'brands'); }

// Where known Chrome extensions live on the PC, relative to the Desktop.
const KNOWN_REPOS = {
  'media-downloader': { repo: 'OrphanSlushies/media-downloader', dir: 'src' },
  'watch-later': { repo: 'OrphanSlushies/watch-later-manager', dir: 'src' },
  'price-finder': { repo: 'OrphanSlushies/price-finder', dir: 'src' },
};
// Where the Windows apps are installed, relative to the Desktop (used to read their version).
const BRAND_FOLDERS = {
  'pc-housekeeping': ['Dev Stuff', 'Windows Apps', 'PC Manager', 'PC Housekeeping'],
  'rom-tools': ['Dev Stuff', 'rom sorter windows', 'rom-tools-reworked'],
};
const KNOWN_FOLDERS = {
  'media-downloader': ['Dev Stuff', 'Chrome Extensions', 'Media Downloader', 'media-downloader'],
  'watch-later': ['Dev Stuff', 'Chrome Extensions', 'Watch Later Manager', 'wl-manager'],
  'price-finder': ['Dev Stuff', 'Chrome Extensions', 'Price Finder', 'price-finder-v1.0.0'],
};

function defaultLink(id, desktop) {
  if (BRAND_APPS[id]) {
    const rel = BRAND_FOLDERS[id];
    const folder = rel ? path.join(desktop, ...rel) : null;
    return folder && fs.existsSync(folder) ? { kind: 'brand', folder } : { kind: 'brand' };
  }
  const rel = KNOWN_FOLDERS[id];
  if (rel) {
    const folder = path.join(desktop, ...rel);
    if (fs.existsSync(path.join(folder, 'manifest.json'))) return { kind: 'chrome', folder, ...(KNOWN_REPOS[id] || {}) };
  }
  return null;
}

// 1.2: add what 1.1 didn't know (install folders for version, GitHub repos). Never overwrites a choice.
function upgradeLink(id, link, desktop) {
  if (!link) return link;
  const d = defaultLink(id, desktop);
  if (!d || d.kind !== link.kind) return link;
  const out = { ...link };
  if (link.kind === 'brand' && !out.folder && d.folder) out.folder = d.folder;
  if (link.kind === 'chrome' && !out.repo && KNOWN_REPOS[id] && path.resolve(out.folder || '') === path.resolve(d.folder)) Object.assign(out, KNOWN_REPOS[id]);
  return out;
}

/* ---------------- versions ---------------- */
function semverCmp(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0), pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}
function localVersion(id, link, selfVersion) {
  try {
    if (id === 'app-icon-kit') return selfVersion;
    if (link.kind === 'chrome') return JSON.parse(fs.readFileSync(path.join(link.folder, 'manifest.json'), 'utf8').replace(/^\uFEFF/, '')).version || null;
    if (!link.folder) return null;
    if (id === 'rom-tools') return fs.readFileSync(path.join(link.folder, 'VERSION.txt'), 'utf8').trim().split(/\s/)[0] || null;
    if (id === 'pc-housekeeping') return JSON.parse(fs.readFileSync(path.join(link.folder, 'resources', 'app.asar', 'package.json'), 'utf8')).version || null;
  } catch { /* not installed there */ }
  return null;
}

/* ---------------- GitHub ---------------- */
const GH = process.env.AIK_GH_API || 'https://api.github.com';
async function gh(token, method, url, body) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'App-Icon-Kit' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(GH + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  if (!r.ok) {
    const msg = (json && json.message) || ('HTTP ' + r.status);
    const perm = token && (r.status === 404 || (r.status === 403 && !/rate limit/i.test(msg)));
    const e = new Error(r.status === 401 ? 'GitHub did not accept the token. Check it in Settings.' : perm ? msg + ' (does the token have Contents: read and write on this repo?)' : msg);
    e.status = r.status; throw e;
  }
  return json;
}
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
const joinRepo = (dir, rel) => (dir ? dir.replace(/\/+$/, '') + '/' : '') + rel.replace(/^\.\//, '');

const RAW = process.env.AIK_GH_RAW || 'https://raw.githubusercontent.com';
async function repoManifest(token, repo, dir, branch) {
  if (!token && !branch) {
    // public repo, no token: raw files have no API rate limit
    const r = await fetch(RAW + '/' + repo + '/HEAD/' + enc(joinRepo(dir, 'manifest.json')), { headers: { 'User-Agent': 'App-Icon-Kit' } });
    if (r.ok) { const text = await r.text(); return { text, json: JSON.parse(text.replace(/^\uFEFF/, '')) }; }
  }
  const j = await gh(token, 'GET', '/repos/' + repo + '/contents/' + enc(joinRepo(dir, 'manifest.json')) + (branch ? '?ref=' + encodeURIComponent(branch) : ''));
  const text = Buffer.from(j.content, 'base64').toString('utf8');
  return { text, json: JSON.parse(text.replace(/^\uFEFF/, '')) };
}

async function versions(id, link, selfVersion, token) {
  const out = { local: link ? localVersion(id, link, selfVersion) : null, repo: null, repoError: null };
  if (link && link.repo) {
    try { out.repo = (await repoManifest(token, link.repo, link.dir || '')).json.version || null; } catch (e) { out.repoError = e.message; }
  }
  out.latest = [out.local, out.repo].filter(Boolean).sort((a, b) => semverCmp(b, a))[0] || null;
  return out;
}

function renameManifest(json, name) {
  const old = json.name;
  json.name = name;
  const act = json.action || json.browser_action;
  if (act && typeof act.default_title === 'string') act.default_title = old && act.default_title.includes(old) ? act.default_title.split(old).join(name) : name;
  return old;
}
function iconBytes(assets, size, nativeImage) {
  if (assets.png[size]) return Buffer.from(assets.png[size]);
  return nativeImage.createFromBuffer(Buffer.from(assets.png[128])).resize({ width: size, height: size, quality: 'best' }).toPNG();
}

// One commit with the new name in manifest.json and every icon it lists. Skips the commit if nothing changed.
async function pushRepo(token, link, spec, assets, nativeImage) {
  if (!token) throw new Error('Add a GitHub token in Settings to push to GitHub.');
  const repo = link.repo, dir = link.dir || '';
  const info = await gh(token, 'GET', '/repos/' + repo);
  const branch = info.default_branch;
  const ref = await gh(token, 'GET', '/repos/' + repo + '/git/ref/heads/' + encodeURIComponent(branch));
  const head = await gh(token, 'GET', '/repos/' + repo + '/git/commits/' + ref.object.sha);
  const m = await repoManifest(token, repo, dir, branch);
  if (/^__MSG_/.test(m.json.name || '')) throw new Error('The extension in ' + repo + ' takes its name from a translation file.');
  const oldName = renameManifest(m.json, spec.name);
  const indent = (m.text.match(/\n([ \t]+)"/) || [, '  '])[1];
  const tree = [{ path: joinRepo(dir, 'manifest.json'), mode: '100644', type: 'blob', content: JSON.stringify(m.json, null, indent) + '\n' }];
  for (const { size, rel } of manifestIcons(m.json)) {
    const blob = await gh(token, 'POST', '/repos/' + repo + '/git/blobs', { content: iconBytes(assets, size, nativeImage).toString('base64'), encoding: 'base64' });
    tree.push({ path: joinRepo(dir, rel), mode: '100644', type: 'blob', sha: blob.sha });
  }
  const t = await gh(token, 'POST', '/repos/' + repo + '/git/trees', { base_tree: head.tree.sha, tree });
  if (t.sha === head.tree.sha) return { message: 'GitHub (' + repo + ') already has this name and icon.', url: null };
  const msg = (oldName !== spec.name ? 'Rename to ' + spec.name + ' and update icons' : 'Update icons') + ' (App Icon Kit)';
  const c = await gh(token, 'POST', '/repos/' + repo + '/git/commits', { message: msg, tree: t.sha, parents: [head.sha] });
  await gh(token, 'PATCH', '/repos/' + repo + '/git/refs/heads/' + encodeURIComponent(branch), { sha: c.sha });
  return { message: 'Pushed to GitHub: ' + repo + ' (' + branch + ').', url: 'https://github.com/' + repo + '/commit/' + c.sha };
}

async function checkToken(token) {
  const u = await gh(token, 'GET', '/user');
  return u.login;
}

async function readManifest(folder) {
  const file = path.join(folder, 'manifest.json');
  const text = await fsp.readFile(file, 'utf8');
  const json = JSON.parse(text.replace(/^\uFEFF/, ''));
  return { file, text, json };
}

// The icon files a manifest points to, as { size, rel }.
function manifestIcons(m) {
  const out = new Map();
  const add = (obj) => { if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) if (/^\d+$/.test(k) && typeof v === 'string') out.set(v + '|' + k, { size: Number(k), rel: v }); };
  add(m.icons);
  const act = m.action || m.browser_action;
  if (act) { if (typeof act.default_icon === 'string') out.set(act.default_icon + '|32', { size: 32, rel: act.default_icon }); else add(act.default_icon); }
  return [...out.values()];
}

// Keep a file inside its folder (no ../ tricks from a manifest).
function inside(folder, rel) {
  const p = path.resolve(folder, rel);
  const root = path.resolve(folder) + path.sep;
  if (!p.startsWith(root)) throw new Error('Icon path leaves the extension folder: ' + rel);
  return p;
}

async function inspect(id, link, userData) {
  if (!link) return { linked: false };
  if (link.kind === 'brand') {
    const info = BRAND_APPS[id];
    if (!info) return { linked: false };
    let current = null;
    try { current = JSON.parse(await fsp.readFile(path.join(brandDir(userData), id + '.json'), 'utf8')).name; } catch { /* not applied yet */ }
    return { linked: true, kind: 'brand', where: info.label + ' (reads it from App Icon Kit)' + (link.folder ? ' · installed in ' + link.folder : ''), appName: current, when: info.when, repo: link.repo || null };
  }
  if (link.kind === 'chrome') {
    if (!fs.existsSync(path.join(link.folder || '', 'manifest.json'))) return { linked: true, kind: 'chrome', where: link.folder, missing: true };
    const m = await readManifest(link.folder);
    return { linked: true, kind: 'chrome', where: link.folder, appName: m.json.name, icons: manifestIcons(m.json).length, repo: link.repo || null,
      when: 'Then open chrome://extensions and click the reload arrow on the extension.' };
  }
  return { linked: false };
}

// assets: { png: {size: Uint8Array} for the extension tile, tile256: Uint8Array, ico: Uint8Array }
function inspectName(id, spec) { return (BRAND_APPS[id] && BRAND_APPS[id].label) || spec.name; }

async function apply(id, link, spec, assets, userData, nativeImage, ctx) {
  if (!link) throw new Error('This app is not linked to anything.');
  if (link.kind === 'brand') {
    if (!BRAND_APPS[id]) throw new Error('Unknown app.');
    const dir = brandDir(userData);
    await fsp.mkdir(dir, { recursive: true });
    const png = path.join(dir, id + '.png'), ico = path.join(dir, id + '.ico');
    await fsp.writeFile(png, Buffer.from(assets.tile256));
    await fsp.writeFile(ico, Buffer.from(assets.ico));
    const body = { id, name: spec.name, version: spec.version, accent: spec.accent, glyph: spec.glyph, png, ico, updated: Date.now(), by: 'App Icon Kit' };
    const tmp = path.join(dir, id + '.json.tmp');
    await fsp.writeFile(tmp, JSON.stringify(body, null, 2), 'utf8');
    await fsp.rename(tmp, path.join(dir, id + '.json'));
    const out = { message: 'Saved for ' + spec.name + '. ' + BRAND_APPS[id].when };
    // 1.6.0: the Windows side too — the .exe's own icon and file name, the folder's .ico, shortcuts.
    const self = id === 'app-icon-kit';
    const folder = self ? (ctx && ctx.selfExe ? path.dirname(ctx.selfExe) : null) : link.folder;
    if (folder && fs.existsSync(folder)) {
      const sig = crypto.createHash('sha1').update(spec.name + '\0').update(Buffer.from(assets.ico)).digest('hex');
      const stamp = path.join(dir, id + '.exe.json');
      let last = null;
      try { last = JSON.parse(await fsp.readFile(stamp, 'utf8')); } catch { /* never done */ }
      const want = path.join(folder, exe.fileNameFor(spec.name) + '.exe');
      if (last && last.sig === sig && fs.existsSync(want)) return out;
      try {
        const r = await exe.applyExe({ folder, exePath: self ? ctx.selfExe : null, name: spec.name, ico: assets.ico, self,
          extraDirs: [folder, ...((ctx && ctx.shortcutDirs) || [])], appLabel: inspectName(id, spec) });
        await fsp.writeFile(stamp, JSON.stringify({ sig, exe: r.exe || want, at: Date.now() }), 'utf8');
        out.message += ' ' + r.message;
        if (r.restart) out.restart = true;
      } catch (e) {
        out.message += ' The .exe was not changed: ' + e.message;
        out.warn = true;
      }
    }
    return out;
  }
  if (link.kind === 'chrome') {
    const m = await readManifest(link.folder);
    if (/^__MSG_/.test(m.json.name || '')) throw new Error('This extension takes its name from a translation file, so it can\'t be renamed here.');
    renameManifest(m.json, spec.name);
    let written = 0;
    for (const { size, rel } of manifestIcons(m.json)) {
      const file = inside(link.folder, rel);
      const bytes = iconBytes(assets, size, nativeImage);
      await fsp.mkdir(path.dirname(file), { recursive: true });
      await fsp.writeFile(file, Buffer.from(bytes));
      written++;
    }
    const indent = (m.text.match(/\n([ \t]+)"/) || [, '  '])[1];
    const tmp = m.file + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(m.json, null, indent) + '\n', 'utf8');
    await fsp.rename(tmp, m.file);
    return { message: 'Updated manifest.json and ' + written + ' icon file' + (written === 1 ? '' : 's') + ' in ' + path.basename(link.folder) + '. Open chrome://extensions and click the reload arrow on ' + spec.name + '.' };
  }
  throw new Error('Unknown link.');
}

async function pickFolder(folder) {
  if (!fs.existsSync(path.join(folder, 'manifest.json'))) throw new Error('That folder has no manifest.json. Pick the folder you load in chrome://extensions (the one with manifest.json in it).');
  const m = await readManifest(folder);
  return { link: { kind: 'chrome', folder }, appName: m.json.name, version: m.json.version || null };
}

module.exports = { BRAND_FOLDERS, BRAND_APPS, KNOWN_REPOS, defaultLink, upgradeLink, versions, pushRepo, checkToken, semverCmp, inspect, apply, pickFolder, manifestIcons, brandDir };
