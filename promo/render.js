// Renders promo.html to PNG frames: node render.js <outdir> [fps] [onlyTimes...]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const out = process.argv[2] || 'frames', fps = Number(process.argv[3] || 30), only = process.argv.slice(4).map(Number);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, 'promo.html'));
  await p.evaluate(() => document.fonts.ready);
  const dur = await p.evaluate(() => window.DURATION);
  const times = only.length ? only : Array.from({ length: Math.round(dur * fps) }, (_, i) => i / fps);
  for (const [i, t] of times.entries()) {
    await p.evaluate((t) => window.render(t), t);
    await p.screenshot({ path: path.join(out, (only.length ? 't' + t : String(i).padStart(5, '0')) + '.png') });
    if (i % 150 === 0) process.stdout.write(`${i}/${times.length}\n`);
  }
  if (errs.length) console.error('page errors:', errs);
  await b.close();
})();
