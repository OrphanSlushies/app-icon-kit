// Sets icon and version info on the Windows exe.
const fs = require('fs');
const ResEdit = require('resedit');
const PELibrary = require('pe-library');
const [exePath, icoPath, version, NAME] = process.argv.slice(2);
const exe = PELibrary.NtExecutable.from(fs.readFileSync(exePath));
const res = PELibrary.NtExecutableResource.from(exe);
// icon
const ico = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const gid = groups.length ? groups[0].id : 1, lang = groups.length ? groups[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, lang, ico.icons.map((i) => i.data));
// version info
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
const [a, b, c] = version.split('.').map(Number);
vi.setFileVersion(a, b, c, 0, 1033); vi.setProductVersion(a, b, c, 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  FileDescription: NAME, ProductName: NAME, InternalName: NAME,
  OriginalFilename: NAME + '.exe', CompanyName: 'OrphanSlushies', LegalCopyright: '',
  FileVersion: version, ProductVersion: version,
});
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('patched', NAME, version);
