// AiUsb — main process
// 1) lists USB drives, 2) formats the chosen one to exFAT,
// 3) installs a portable local-AI kit on it: llama.cpp engine (Windows / macOS),
//    chosen GGUF models (Qwen, Gemma, Llama…), a liquid-glass chat UI and one-click launchers.
const { app, BrowserWindow, ipcMain, nativeTheme, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');
const MODELS = require('./models');

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';
const DEMO = process.env.AIUSB_DEMO === '1' || (!isMac && !isWin && !process.env.AIUSB_SELFTEST);
const LLAMA_PINNED = 'b13000'; // known-good release, used if the GitHub API is unavailable
const UA = { 'User-Agent': 'AiUsb/1.0' };
let win;

// ---------------------------------------------------------------- helpers
function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 32 * 1024 * 1024, windowsHide: true, ...opts }, (err, stdout, stderr) => {
      if (err) return reject(new Error((stderr || err.message || '').toString().trim()));
      resolve(stdout.toString());
    });
  });
}
function runInput(cmd, args, input) {
  return new Promise((resolve, reject) => {
    const p = execFile(cmd, args, { maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error((stderr || err.message).toString().trim()));
      resolve(stdout.toString());
    });
    p.stdin.end(input);
  });
}
const plist = (xml) => runInput('/usr/bin/plutil', ['-convert', 'json', '-o', '-', '-'], xml).then(JSON.parse);
const ps = (script) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const send = (ch, data) => win && !win.isDestroyed() && win.webContents.send(ch, data);
const cleanLabel = (l) => (String(l || 'AIUSB').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 11) || 'AIUSB');

// ---------------------------------------------------------------- drives
const demoDrives = [
  { id: 'disk4', name: 'Kingston DataTraveler Exodia', vendor: 'Kingston', size: 64023257088, mounts: ['KINGSTON'], mountPath: '', fs: 'FAT32' },
  { id: 'disk5', name: 'SanDisk Ultra Flair', vendor: 'SanDisk', size: 128043712512, mounts: ['SANDISK'], mountPath: '', fs: 'NTFS' },
  { id: 'disk6', name: 'Samsung BAR Plus', vendor: 'Samsung', size: 256060514304, mounts: ['BAR PLUS'], mountPath: '', fs: 'exFAT' },
  { id: 'disk7', name: 'Goodram UME3', vendor: 'Goodram', size: 32015679488, mounts: ['GOODRAM'], mountPath: '', fs: 'FAT32' },
];

async function listMac() {
  const list = await plist(await run('/usr/sbin/diskutil', ['list', '-plist', 'external', 'physical']));
  const out = [];
  for (const id of list.WholeDisks || []) {
    try {
      const info = await plist(await run('/usr/sbin/diskutil', ['info', '-plist', id]));
      if (info.Internal) continue;
      const entry = (list.AllDisksAndPartitions || []).find((d) => d.DeviceIdentifier === id) || {};
      const parts = (entry.Partitions || []).filter((p) => !/EFI/i.test(p.Content || ''));
      out.push({
        id,
        name: (info.MediaName || 'USB Drive').replace(/\s+Media$/i, '').trim(),
        vendor: '',
        size: info.TotalSize || info.Size || 0,
        mounts: parts.map((p) => p.VolumeName).filter(Boolean),
        mountPath: (parts.find((p) => p.MountPoint) || {}).MountPoint || '',
        fs: (parts[0] && parts[0].Content) || '',
      });
    } catch (_) { /* skip */ }
  }
  return out;
}

async function listWin() {
  const raw = (await ps(`
$ErrorActionPreference='SilentlyContinue'
$d = Get-Disk | Where-Object { $_.BusType -eq 'USB' -and -not $_.IsSystem -and -not $_.IsBoot } | ForEach-Object {
  $parts = Get-Partition -DiskNumber $_.Number
  [pscustomobject]@{
    id = [string]$_.Number; name = $_.FriendlyName; vendor = $_.Manufacturer; size = [int64]$_.Size
    mounts = @($parts | Where-Object DriveLetter | ForEach-Object { "$($_.DriveLetter):" })
    fs = (@($parts | Get-Volume | ForEach-Object FileSystem) -join ', ')
  }
}
@($d) | ConvertTo-Json -Depth 4 -Compress`)).trim();
  if (!raw) return [];
  const data = JSON.parse(raw);
  return (Array.isArray(data) ? data : [data]).map((d) => {
    const mounts = [].concat(d.mounts || []);
    return { ...d, mounts, mountPath: mounts[0] ? mounts[0] + '\\' : '' };
  });
}

const listDrives = () => (DEMO ? demoDrives : isMac ? listMac() : listWin());

// ---------------------------------------------------------------- format
async function formatMac(id, label, scheme) {
  if (!/^disk\d+$/.test(id)) throw new Error('Nieprawidłowy identyfikator dysku');
  const info = await plist(await run('/usr/sbin/diskutil', ['info', '-plist', id]));
  if (info.Internal) throw new Error('Odmowa: to jest dysk wewnętrzny');
  await run('/usr/sbin/diskutil', ['eraseDisk', 'ExFAT', label, scheme === 'GPT' ? 'GPTFormat' : 'MBRFormat', `/dev/${id}`]);
  for (let i = 0; i < 20; i++) {
    const l = await plist(await run('/usr/sbin/diskutil', ['list', '-plist', id]));
    const e = (l.AllDisksAndPartitions || []).find((d) => d.DeviceIdentifier === id) || {};
    const p = (e.Partitions || []).find((x) => x.MountPoint && !/EFI/i.test(x.Content || ''));
    if (p) return p.MountPoint;
    await sleep(500);
  }
  throw new Error('Pendrive sformatowany, ale nie został zamontowany');
}

async function formatWin(id, label, scheme) {
  if (!/^\d+$/.test(id)) throw new Error('Nieprawidłowy numer dysku');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiusb-'));
  const scriptPath = path.join(dir, 'format.ps1');
  const outPath = path.join(dir, 'result.txt');
  const q = (s) => s.replace(/'/g, "''");
  fs.writeFileSync(scriptPath, '﻿' + `
$out = '${q(outPath)}'
try {
  $ErrorActionPreference='Stop'
  $disk = Get-Disk -Number ${id}
  if ($disk.BusType -ne 'USB' -or $disk.IsSystem -or $disk.IsBoot) { throw 'Odmowa: to nie jest dysk USB' }
  if ($disk.IsOffline) { Set-Disk -Number ${id} -IsOffline $false }
  if ($disk.IsReadOnly) { Set-Disk -Number ${id} -IsReadOnly $false }
  if ($disk.PartitionStyle -ne 'RAW') { Clear-Disk -Number ${id} -RemoveData -RemoveOEM -Confirm:$false }
  Initialize-Disk -Number ${id} -PartitionStyle ${scheme === 'GPT' ? 'GPT' : 'MBR'} -ErrorAction SilentlyContinue
  $p = New-Partition -DiskNumber ${id} -UseMaximumSize -AssignDriveLetter
  Format-Volume -Partition $p -FileSystem exFAT -NewFileSystemLabel '${q(label)}' -Confirm:$false -Force | Out-Null
  $p = Get-Partition -DiskNumber ${id} -PartitionNumber $p.PartitionNumber
  Set-Content -Path $out -Value ("ok|" + $p.DriveLetter) -Encoding UTF8
} catch {
  Set-Content -Path $out -Value $_.Exception.Message -Encoding UTF8
}`, 'utf8');
  try {
    // Administrator rights (UAC) are requested only for the format itself
    await ps(`Start-Process -FilePath powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','"${q(scriptPath)}"')`);
  } catch (_) {
    throw new Error('Brak zgody administratora (UAC) — formatowanie anulowane');
  }
  const res = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8').replace(/^﻿/, '').trim() : 'Formatowanie przerwane';
  fs.rmSync(dir, { recursive: true, force: true });
  if (!res.startsWith('ok|')) throw new Error(res);
  const letter = res.split('|')[1];
  if (!letter) throw new Error('Nie przydzielono litery dysku');
  return `${letter}:\\`;
}

// ---------------------------------------------------------------- downloads
async function download(url, dest, onProgress, signal) {
  const part = dest + '.part';
  let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
  const headers = { ...UA };
  if (have) headers.Range = `bytes=${have}-`;
  const res = await fetch(url, { headers, redirect: 'follow', signal });
  if (res.status === 416) { fs.rmSync(part, { force: true }); return download(url, dest, onProgress, signal); }
  if (!res.ok && res.status !== 206) throw new Error(`Pobieranie nie powiodło się (${res.status}): ${url}`);
  if (res.status === 200) have = 0;
  const total = have + Number(res.headers.get('content-length') || 0);
  const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
  let done = have, last = 0;
  try {
    for await (const chunk of res.body) {
      if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
      done += chunk.length;
      const now = Date.now();
      if (now - last > 200) { last = now; onProgress(done, total); }
    }
  } finally {
    await new Promise((r) => out.end(r));
  }
  onProgress(done, total);
  fs.renameSync(part, dest);
}

async function resolveModelFile(m) {
  try {
    const r = await fetch(`https://huggingface.co/api/models/${m.repo}`, { headers: UA });
    if (!r.ok) return m.file;
    const files = ((await r.json()).siblings || []).map((s) => s.rfilename);
    if (files.includes(m.file)) return m.file;
    return files.find((f) => /q4_k_m\.gguf$/i.test(f) && !/mmproj/i.test(f)) || m.file;
  } catch (_) { return m.file; }
}

async function resolveEngine(platforms) {
  const want = [];
  if (platforms.includes('mac')) want.push({ key: 'macos-arm64', kind: 'mac', re: /bin-macos-arm64\.(tar\.gz|zip)$/ });
  if (platforms.includes('win')) want.push({ key: 'windows-x64', kind: 'win-cpu', re: /bin-win-cpu-x64\.zip$/ }, { key: 'windows-x64', kind: 'win-vulkan', re: /bin-win-vulkan-x64\.zip$/ });
  let assets = null;
  try {
    const r = await fetch('https://api.github.com/repos/ggml-org/llama.cpp/releases/latest', { headers: UA });
    if (r.ok) assets = (await r.json()).assets.map((a) => ({ name: a.name, url: a.browser_download_url }));
  } catch (_) { /* fall back to pinned */ }
  const pinned = { mac: 'bin-macos-arm64.tar.gz', 'win-cpu': 'bin-win-cpu-x64.zip', 'win-vulkan': 'bin-win-vulkan-x64.zip' };
  return want.map((w) => {
    const a = assets && assets.find((x) => w.re.test(x.name));
    if (a) return { ...w, ...a };
    const name = `llama-${LLAMA_PINNED}-${pinned[w.kind]}`;
    return { ...w, name, url: `https://github.com/ggml-org/llama.cpp/releases/download/${LLAMA_PINNED}/${name}` };
  });
}

async function extract(archive, dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (archive.endsWith('.zip')) await require('extract-zip')(archive, { dir });
  else await require('tar').x({ file: archive, cwd: dir });
}
// Find the folder holding llama-server inside an extracted archive
function findBin(dir, exe) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isFile() && e.name === exe) return dir;
    if (e.isDirectory()) { const r = findBin(p, exe); if (r) return r; }
  }
  return null;
}

// Copies a folder that lives inside the packaged app (app.asar).
// fs.cpSync cannot read from asar archives, so copy file by file.
function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) copyTree(a, b);
    else fs.writeFileSync(b, fs.readFileSync(a));
  }
}

// ---------------------------------------------------------------- install
let abort = null;

async function install(opts) {
  const { drive, label: rawLabel, scheme, format, platforms, models: modelIds } = opts;
  const label = cleanLabel(rawLabel);
  const models = MODELS.filter((m) => modelIds.includes(m.id));
  abort = new AbortController();
  const signal = abort.signal;
  const step = (id, state, extra = {}) => send('install:step', { id, state, ...extra });

  if (DEMO) return demoInstall(step, models, platforms, signal, format);

  // 1. format
  let root = drive.mountPath;
  if (format) {
    step('format', 'run');
    root = isMac ? await formatMac(drive.id, label, scheme) : await formatWin(drive.id, label, scheme);
    step('format', 'done');
  }
  if (!root || !fs.existsSync(root)) throw new Error('Nie znaleziono zamontowanego pendrive’a. Włącz opcję formatowania.');

  const need = models.reduce((s, m) => s + m.size * 1e9, 0) + 200e6;
  const free = (() => { try { const s = fs.statfsSync(root); return s.bavail * s.bsize; } catch (_) { return Infinity; } })();
  if (free < need) throw new Error(`Za mało miejsca: potrzeba ${(need / 1e9).toFixed(1)} GB, wolne ${(free / 1e9).toFixed(1)} GB`);

  const base = path.join(root, 'aiusb');
  for (const d of ['engine', 'models', 'ui']) fs.mkdirSync(path.join(base, d), { recursive: true });

  // 2. engine
  step('engine', 'run');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiusb-engine-'));
  try {
    const parts = await resolveEngine(platforms);
    for (const [i, p] of parts.entries()) {
      if (signal.aborted) throw new Error('Anulowano');
      const arc = path.join(tmp, p.name);
      await download(p.url, arc, (d, t) => step('engine', 'run', { done: d, total: t, sub: `${i + 1}/${parts.length} · ${p.name}` }), signal);
      const ex = path.join(tmp, 'x-' + i);
      await extract(arc, ex);
      const exe = p.key.startsWith('windows') ? 'llama-server.exe' : 'llama-server';
      const src = findBin(ex, exe) || ex; // the vulkan zip holds only ggml-vulkan.dll
      // dereference symlinks: exFAT cannot store them
      const keep = (f) => /^llama-server|\.(dll|dylib|metal)$|^LICENSE/i.test(path.basename(f));
      fs.cpSync(src, path.join(base, 'engine', p.key), { recursive: true, dereference: true, force: true,
        filter: (f) => fs.statSync(f).isDirectory() || keep(f) });
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  step('engine', 'done');

  // 3. models
  for (const m of models) {
    if (signal.aborted) throw new Error('Anulowano');
    step('model:' + m.id, 'run');
    const file = await resolveModelFile(m);
    const dest = path.join(base, 'models', file);
    if (!fs.existsSync(dest)) {
      const url = `https://huggingface.co/${m.repo}/resolve/main/${encodeURIComponent(file)}?download=true`;
      await download(url, dest, (d, t) => step('model:' + m.id, 'run', { done: d, total: t || m.size * 1e9 }), signal);
    }
    step('model:' + m.id, 'done');
  }

  // 4. launchers + chat UI
  step('launch', 'run');
  const kit = path.join(__dirname, 'usb');
  copyTree(path.join(kit, 'ui'), path.join(base, 'ui'));
  for (const f of ['icon.ico', 'icon.png']) fs.writeFileSync(path.join(base, f), fs.readFileSync(path.join(kit, f)));
  if (platforms.includes('mac')) fs.writeFileSync(path.join(root, 'Start AiUsb (Mac).command'), fs.readFileSync(path.join(kit, 'start-mac.command')), { mode: 0o755 });
  if (platforms.includes('win')) {
    fs.writeFileSync(path.join(root, 'Start AiUsb (Windows).bat'), fs.readFileSync(path.join(kit, 'start-win.bat')));
    fs.writeFileSync(path.join(base, 'launch.ps1'), '﻿' + fs.readFileSync(path.join(kit, 'launch.ps1'), 'utf8').replace(/\r?\n/g, '\r\n'));
  }
  fs.writeFileSync(path.join(root, 'Czytaj mnie.txt'), fs.readFileSync(path.join(kit, 'readme.txt'), 'utf8').replace(/\r?\n/g, '\r\n'));
  fs.writeFileSync(path.join(base, 'aiusb.json'), JSON.stringify({ version: app.getVersion(), platforms, models: models.map((m) => m.name), created: new Date().toISOString() }, null, 2));
  if (isMac) { try { await run('/bin/chmod', ['+x', path.join(root, 'Start AiUsb (Mac).command')]); } catch (_) {} }
  step('launch', 'done');
  return { root };
}

async function demoInstall(step, models, platforms, signal, format) {
  const tick = async (id, total, ms) => {
    step(id, 'run');
    for (let d = 0; d <= total; d += total / 25) {
      if (signal.aborted) throw new Error('Anulowano');
      step(id, 'run', { done: d, total }); await sleep(ms / 25);
    }
    step(id, 'done');
  };
  if (format) await tick('format', 1, 900);
  await tick('engine', platforms.length * 38e6, 1200);
  for (const m of models) await tick('model:' + m.id, m.size * 1e9, 1600);
  await tick('launch', 1, 500);
  return { root: '' };
}

// ---------------------------------------------------------------- window
function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 1000, minHeight: 680, show: false, title: 'AiUsb',
    backgroundColor: '#070a1a',
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    titleBarOverlay: isWin ? { color: '#00000000', symbolColor: '#ffffff', height: 44 } : false,
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  nativeTheme.themeSource = 'dark';
  win.loadFile(path.join(__dirname, 'index.html'), { query: { platform: process.platform } });
  win.once('ready-to-show', () => win.show());
}

ipcMain.handle('drives:list', () => listDrives());
ipcMain.handle('models:list', () => MODELS);
ipcMain.handle('install:start', (_e, opts) => install(opts));
ipcMain.handle('install:cancel', () => abort && abort.abort());
ipcMain.handle('app:open', (_e, p) => p && shell.openPath(p));
ipcMain.handle('app:info', () => ({ platform: process.platform, demo: DEMO, version: app.getVersion() }));

app.whenReady().then(() => {
  if (process.env.AIUSB_SELFTEST) { // dev self-test: install into a folder, no format
    return install({ drive: { mountPath: process.env.AIUSB_SELFTEST }, format: false, platforms: ['win', 'mac'], models: [] })
      .then((r) => { console.log('SELFTEST OK', r.root); app.exit(0); }, (e) => { console.error('SELFTEST FAIL', e); app.exit(1); });
  }
  createWindow();
});
app.on('window-all-closed', () => app.quit());
