// Embeds the AiUsb icon + version info into the Windows .exe without wine/rcedit.
const path = require('path');
const fs = require('fs');
module.exports = async (ctx) => {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const R = ResEdit.default || ResEdit;
  const pngToIco = (await import('png-to-ico')).default;
  const exe = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`);
  const ico = await pngToIco(path.join(__dirname, 'icon-256.png'));
  const data = fs.readFileSync(exe);
  const pe = R.NtExecutable.from(data, { ignoreCert: true });
  const res = R.NtExecutableResource.from(pe);
  const iconFile = R.Data.IconFile.from(ico);
  const groups = R.Resource.IconGroupEntry.fromEntries(res.entries);
  const gid = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, lang, iconFile.icons.map((i) => i.data));
  const vi = R.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const v = ctx.packager.appInfo.version.split('.').map(Number);
    vi.setFileVersion(...v, 0); vi.setProductVersion(...v, 0);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'AiUsb', FileDescription: 'AiUsb', CompanyName: 'AiUsb', OriginalFilename: 'AiUsb.exe', InternalName: 'AiUsb' });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
};
