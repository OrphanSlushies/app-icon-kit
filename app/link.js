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
const JSZip = require('./ui/jszip.min.js');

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
    const limited = /rate limit/i.test(msg);
    const write = method !== 'GET' && (r.status === 404 || (r.status === 403 && !limited));
    const e = new Error(r.status === 401 ? 'GitHub did not accept the token. It may have expired: add a new one in Settings.'
      : limited ? 'GitHub is limiting requests right now. Try again in an hour' + (token ? '.' : ', or add a token in Settings.')
        : write ? 'The token can read this repo but not change it. Give it "Contents: Read and write" on this repo at github.com/settings/personal-access-tokens.' : msg);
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

/* 1.7.0: find the extension's folder in the repo, and say which part is wrong when something is. */
async function repoInfo(token, repo) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new Error('The GitHub repo should look like owner/repo.');
  try { return await gh(token, 'GET', '/repos/' + repo); } catch (e) {
    if (e.status === 404) throw new Error('GitHub can\'t find the repo ' + repo + '. Check the name' + (token ? ', or, if it is private, give the token access to it.' : '. If it is private, add a token in Settings.'));
    throw e;
  }
}
async function repoTree(token, repo, treeSha) {
  const t = await gh(token, 'GET', '/repos/' + repo + '/git/trees/' + treeSha + '?recursive=1');
  if (t.truncated) throw new Error('The repo ' + repo + ' is too big for the kit to read.');
  return t.tree.filter((x) => x.type === 'blob');
}
async function blobBytes(token, repo, sha) {
  return Buffer.from((await gh(token, 'GET', '/repos/' + repo + '/git/blobs/' + sha)).content, 'base64');
}
const parseJson = (buf) => JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, ''));
// The folder in the settings if it has a manifest.json; else the only one that does; else the one Firefox updates from.
async function pickDir(token, repo, files, wanted) {
  const have = files.filter((f) => /(^|\/)manifest\.json$/.test(f.path) && !/(^|\/)node_modules\//.test(f.path));
  const dirOf = (f) => f.path.replace(/\/?manifest\.json$/, '');
  const hit = have.find((f) => dirOf(f) === (wanted || ''));
  if (hit) return wanted || '';
  const ext = [];
  for (const f of have.slice(0, 20)) {
    try { const j = parseJson(await blobBytes(token, repo, f.sha)); if (j.manifest_version) ext.push({ dir: dirOf(f), json: j }); } catch (e) { if (e.status) throw e; /* not JSON */ }
  }
  if (!ext.length) throw new Error('The repo ' + repo + ' has no extension in it (no manifest.json).');
  if (ext.length === 1) return ext[0].dir;
  const ff = ext.filter((x) => geckoOf(x.json).update_url);
  if (ff.length === 1) return ff[0].dir;
  throw new Error('The repo ' + repo + ' has more than one extension folder: ' + ext.map((x) => x.dir || '(top)').join(', ') + '. Type the right one in the folder box.');
}
function geckoOf(m) { return ((m.browser_specific_settings || m.applications || {}).gecko) || {}; }
async function findDir(token, repo, wanted) {
  const info = await repoInfo(token, repo);
  return pickDir(token, repo, await repoTree(token, repo, encodeURIComponent(info.default_branch)), wanted);
}

async function versions(id, link, selfVersion, token) {
  const out = { local: link ? localVersion(id, link, selfVersion) : null, repo: null, repoError: null };
  if (link && link.repo) {
    try {
      try { out.repo = (await repoManifest(token, link.repo, link.dir || '')).json.version || null; } catch (e) {
        if (e.status !== 404) throw e;
        const dir = await findDir(token, link.repo, link.dir || '');
        out.repo = (await repoManifest(token, link.repo, dir)).json.version || null;
        out.dir = dir;
      }
    } catch (e) { out.repoError = e.message; }
  }
  out.oldCopy = !!(link && link.kind === 'chrome' && !link.skipLocal && out.local && out.repo && semverCmp(out.local, out.repo) < 0);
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
  const repo = link.repo;
  const info = await repoInfo(token, repo);
  const branch = info.default_branch;
  const ref = await gh(token, 'GET', '/repos/' + repo + '/git/ref/heads/' + encodeURIComponent(branch));
  const head = await gh(token, 'GET', '/repos/' + repo + '/git/commits/' + ref.object.sha);
  const dir = await pickDir(token, repo, await repoTree(token, repo, head.tree.sha), link.dir || '');
  const m = await repoManifest(token, repo, dir, branch);
  const later = updatesPath(m.json, repo, branch) ? ' Firefox gets it when you click Publish update.' : '';
  if (/^__MSG_/.test(m.json.name || '')) throw new Error('The extension in ' + repo + ' takes its name from a translation file.');
  const oldName = renameManifest(m.json, spec.name);
  const indent = (m.text.match(/\n([ \t]+)"/) || [, '  '])[1];
  const tree = [{ path: joinRepo(dir, 'manifest.json'), mode: '100644', type: 'blob', content: JSON.stringify(m.json, null, indent) + '\n' }];
  for (const { size, rel } of manifestIcons(m.json)) {
    const blob = await gh(token, 'POST', '/repos/' + repo + '/git/blobs', { content: iconBytes(assets, size, nativeImage).toString('base64'), encoding: 'base64' });
    tree.push({ path: joinRepo(dir, rel), mode: '100644', type: 'blob', sha: blob.sha });
  }
  const t = await gh(token, 'POST', '/repos/' + repo + '/git/trees', { base_tree: head.tree.sha, tree });
  if (t.sha === head.tree.sha) return { message: 'GitHub (' + repo + ') already has this name and icon.', url: null, dir };
  const msg = (oldName !== spec.name ? 'Rename to ' + spec.name + ' and update icons' : 'Update icons') + ' (App Icon Kit)';
  const c = await gh(token, 'POST', '/repos/' + repo + '/git/commits', { message: msg, tree: t.sha, parents: [head.sha] });
  await moveBranch(token, repo, branch, c.sha);
  return { message: 'Pushed to GitHub: ' + repo + ' (' + branch + ').' + later, url: 'https://github.com/' + repo + '/commit/' + c.sha, dir };
}
async function moveBranch(token, repo, branch, sha) {
  try { await gh(token, 'PATCH', '/repos/' + repo + '/git/refs/heads/' + encodeURIComponent(branch), { sha }); } catch (e) {
    if (e.status === 422 || e.status === 409) throw new Error('Someone else changed ' + repo + ' at the same moment, so nothing was changed. Try again.');
    throw e;
  }
}

/* ---------------- 1.7.0: publish a Firefox update ----------------
   Firefox reads updates.json in the repo. Publishing = raise the version, zip the extension folder into an .xpi, add it to
   updates.json with its sha256, all in one commit. Nothing is published unless every step before the last one worked. */
const RAW_LINK = 'https://raw.githubusercontent.com/';
function updatesPath(manifest, repo, branch) {
  const u = String(geckoOf(manifest).update_url || '');
  for (const b of [branch, 'HEAD', 'refs/heads/' + branch]) {
    const base = RAW_LINK + repo + '/' + b + '/';
    if (u.toLowerCase().startsWith(base.toLowerCase())) return decodeURIComponent(u.slice(base.length));
  }
  return null;
}
const nextPatch = (v) => { const p = String(v).split('.').map((n) => parseInt(n, 10) || 0); return [p[0] || 0, p[1] || 0, (p[2] || 0) + 1].join('.'); };
const rxEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sameBytes = (a, b) => a.equals(b) || a.toString('latin1').replace(/\r\n/g, '\n') === b.toString('latin1').replace(/\r\n/g, '\n');

// Other places an extension repeats its version: VERSION = "x" in code, a change log list, "v1.2.3" in the title or badge line of its docs.
function bumpText(rel, text, from, to, note, now) {
  const v = rxEsc(from);
  if (/\.js$/i.test(rel)) {
    text = text.replace(new RegExp('(\\bVERSION\\s*=\\s*["\'])' + v + '(?=["\'])', 'g'), (_m, a) => a + to);
    text = text.replace(new RegExp('(\\bconst \\w*CHANGELOG\\s*=\\s*\\[(\\r?\\n))(?=\\s*\\{\\s*version:\\s*"' + v + '")'), (_m, a, nl) => {
      const f = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(now).map((x) => [x.type, x.value]));
      const date = f.year + '-' + f.month + '-' + f.day + ' ' + f.hour + ':' + f.minute + ' ' + f.dayPeriod + ' ET';
      return a + ['  {', '    version: "' + to + '",', '    date: "' + date + '",', '    issue: ' + JSON.stringify(note) + ',', '    fixed: [', '      ' + JSON.stringify(note) + ',', '    ],', '  },', ''].join(nl);
    });
  } else if (/\.(md|txt)$/i.test(rel)) {
    text = text.replace(new RegExp('^([^\\r\\n]*\\bv)' + v + '(?![\\d.]*\\d)'), (_m, a) => a + to);
    text = text.replace(new RegExp('(\\bcurrently v)' + v + '(?!\\d)', 'g'), (_m, a) => a + to);
  }
  return text;
}

async function planRelease(token, link, spec, assets, nativeImage) {
  if (!token) throw new Error('Add a GitHub token in Settings to publish.');
  const repo = link.repo;
  const info = await repoInfo(token, repo), branch = info.default_branch;
  const ref = await gh(token, 'GET', '/repos/' + repo + '/git/ref/heads/' + encodeURIComponent(branch));
  const head = await gh(token, 'GET', '/repos/' + repo + '/git/commits/' + ref.object.sha);
  const tree = await repoTree(token, repo, head.tree.sha);
  const dir = await pickDir(token, repo, tree, link.dir || '');
  const files = new Map();   // path inside the extension -> { bytes, before }
  const inDir = tree.filter((f) => !dir || f.path.startsWith(dir + '/'));
  if (!dir) throw new Error('The extension is at the top of ' + repo + ', next to its releases. The kit can only publish an extension that has its own folder.');
  await Promise.all(inDir.map(async (f) => { const b = await blobBytes(token, repo, f.sha); files.set(f.path.slice(dir.length + 1), { bytes: b, before: b }); }));
  const mf = files.get('manifest.json');
  const mText = mf.bytes.toString('utf8'), m = parseJson(mf.bytes);
  if (/^__MSG_/.test(m.name || '')) throw new Error('The extension in ' + repo + ' takes its name from a translation file.');
  const upPath = updatesPath(m, repo, branch), addonId = geckoOf(m).id;
  if (!upPath || !addonId) throw new Error('This extension isn\'t set up to get Firefox updates from ' + repo + ' (no update_url in its manifest.json).');
  const upFile = tree.find((f) => f.path === upPath);
  if (!upFile) throw new Error('The repo has no ' + upPath + ', so Firefox can\'t get updates from it.');
  const updates = parseJson(await blobBytes(token, repo, upFile.sha));
  const list = updates.addons && updates.addons[addonId] && updates.addons[addonId].updates;
  if (!Array.isArray(list) || !list.length) throw new Error(upPath + ' has no earlier release of this extension to follow.');
  const last = list.reduce((a, b) => (semverCmp(b.version, a.version) > 0 ? b : a));
  const base = RAW_LINK + repo + '/' + branch + '/';
  const lastPath = String(last.update_link || '').startsWith(base) ? decodeURIComponent(last.update_link.slice(base.length)) : null;
  if (!lastPath || !lastPath.includes(last.version)) throw new Error('The last release in ' + upPath + ' is not a file in ' + repo + ', so the kit doesn\'t know what to call the new one.');

  // the new name and icons, before the version goes up
  const indent = (mText.match(/\n([ \t]+)"/) || [, '  '])[1];
  const renamed = renameManifest(m, spec.name) !== spec.name;
  mf.bytes = Buffer.from(JSON.stringify(m, null, indent) + '\n');
  const iconRel = new Set();
  for (const { size, rel } of manifestIcons(m)) {
    const p = path.posix.normalize(rel.replace(/^\.?\//, ''));
    if (p.startsWith('..')) throw new Error('Icon path leaves the extension folder: ' + rel);
    iconRel.add(p);
    files.set(p, { bytes: iconBytes(assets, size, nativeImage), before: files.has(p) ? files.get(p).before : null });
  }
  // what is different from the package Firefox has now
  const changed = [];
  const lastFile = tree.find((f) => f.path === lastPath);
  if (lastFile) {
    const old = await JSZip.loadAsync(await blobBytes(token, repo, lastFile.sha));
    for (const [rel, f] of files) {
      const o = old.file(rel);
      if (!o) { changed.push(rel); continue; }
      const ob = await o.async('nodebuffer');
      if (rel === 'manifest.json') { if (JSON.stringify(parseJson(ob)) !== JSON.stringify(m)) changed.push(rel); } else if (!sameBytes(ob, f.bytes)) changed.push(rel);
    }
    for (const rel of Object.keys(old.files)) if (!old.files[rel].dir && !files.has(rel)) changed.push(rel);
  }
  const other = changed.filter((r) => r !== 'manifest.json' && !iconRel.has(r));
  const from = m.version, newest = semverCmp(from, last.version) > 0 ? from : last.version;
  return { repo, branch, dir, head, files, manifest: m, indent, updates, list, last, upPath, lastPath, base, from,
    version: nextPatch(newest), renamed, upToDate: !!lastFile && !changed.length, other, iconChanged: changed.some((r) => iconRel.has(r)) };
}

async function releasePlan(token, link, spec, assets, nativeImage) {
  const p = await planRelease(token, link, spec, assets, nativeImage);
  return { repo: p.repo, dir: p.dir, head: p.head.sha, version: p.version, current: p.last.version, upToDate: p.upToDate, other: p.other };
}

async function release(token, link, spec, assets, nativeImage, expect) {
  const p = await planRelease(token, link, spec, assets, nativeImage);
  if (!expect || p.head.sha !== expect.head || p.version !== expect.version) throw new Error('The repo changed since you clicked Publish update, so nothing was published. Click it again.');
  if (p.upToDate) throw new Error('Firefox already has this version.');
  const note = p.iconChanged ? 'New icon.' : p.renamed ? 'New name.' : 'Small update.';
  const now = new Date();
  p.manifest.version = p.version;
  p.files.get('manifest.json').bytes = Buffer.from(JSON.stringify(p.manifest, null, p.indent) + '\n');
  for (const [rel, f] of p.files) {
    if (!/\.(js|md|txt)$/i.test(rel)) continue;
    const text = f.bytes.toString('utf8');
    if (!Buffer.from(text, 'utf8').equals(f.bytes)) continue;   // not plain text: leave it alone
    const next = bumpText(rel, text, p.from, p.version, note, now);
    if (next !== text) f.bytes = Buffer.from(next, 'utf8');
  }
  const zip = new JSZip();
  for (const rel of [...p.files.keys()].sort()) zip.file(rel, p.files.get(rel).bytes, { createFolders: false, date: now });
  const xpi = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
  const xpiPath = p.lastPath.split(p.last.version).join(p.version);
  const entry = { version: p.version, update_link: p.base + enc(xpiPath), update_hash: 'sha256:' + crypto.createHash('sha256').update(xpi).digest('hex') };
  if (p.last.applications) entry.applications = p.last.applications;
  p.list.push(entry);

  const tree = [{ path: p.upPath, mode: '100644', type: 'blob', content: JSON.stringify(p.updates, null, 2) + '\n' }];
  const out = [[xpiPath, xpi]];
  for (const [rel, f] of p.files) if (!f.before || !f.before.equals(f.bytes)) out.push([p.dir + '/' + rel, f.bytes]);
  for (const [file, bytes] of out) {
    const b = await gh(token, 'POST', '/repos/' + p.repo + '/git/blobs', { content: bytes.toString('base64'), encoding: 'base64' });
    tree.push({ path: file, mode: '100644', type: 'blob', sha: b.sha });
  }
  const t = await gh(token, 'POST', '/repos/' + p.repo + '/git/trees', { base_tree: p.head.tree.sha, tree });
  const c = await gh(token, 'POST', '/repos/' + p.repo + '/git/commits', { message: spec.name + ' ' + p.version + ': ' + note.toLowerCase().replace(/\.$/, '') + ' (App Icon Kit)', tree: t.sha, parents: [p.head.sha] });
  await moveBranch(token, p.repo, p.branch, c.sha);
  let saved = null;
  try { saved = await saveLocalPackage(link, p.version, xpi); } catch { /* the release itself worked */ }
  return { version: p.version, dir: p.dir, saved, url: 'https://github.com/' + p.repo + '/commit/' + c.sha,
    message: 'Published ' + spec.name + ' ' + p.version + '. Firefox installs it by itself within a day, or right away with Check for Updates in about:addons.' + (saved ? ' Also saved as ' + path.basename(saved) + ' in ' + path.basename(path.dirname(saved)) + '.' : '') };
}

// Keep a copy next to the earlier packages on this PC (a "rar" or "rars" folder beside the extension folder), named like them.
async function saveLocalPackage(link, version, bytes) {
  if (!link.folder) return null;
  for (const d of ['rars', 'rar']) {
    const dir = path.join(path.dirname(link.folder), d);
    let names; try { names = await fsp.readdir(dir); } catch { continue; }
    const old = names.map((n) => n.match(/^(.*?)(\d+\.\d+\.\d+)\.xpi$/i)).filter(Boolean).sort((a, b) => semverCmp(b[2], a[2]))[0];
    if (!old) continue;
    const file = path.join(dir, old[1] + version + '.xpi');
    await fsp.writeFile(file, bytes, { flag: 'wx' });
    return file;
  }
  return null;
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
  if (link.kind === 'chrome' && link.skipLocal) return { linked: true, kind: 'chrome', where: 'GitHub only' + (link.folder ? ' (the copy in ' + link.folder + ' is left alone)' : ''), appName: null, repo: link.repo || null, when: 'Then click Publish update so Firefox gets it.' };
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
  if (link.kind === 'chrome' && link.skipLocal) {
    if (!link.repo) throw new Error('Type the GitHub repo first (owner/repo).');
    return { message: '' };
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

module.exports = { BRAND_FOLDERS, BRAND_APPS, KNOWN_REPOS, defaultLink, upgradeLink, versions, pushRepo, releasePlan, release, bumpText, checkToken, semverCmp, inspect, apply, pickFolder, manifestIcons, brandDir };
