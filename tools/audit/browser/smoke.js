// Read-only (non-GET aborted): visits every section and sheet, collects page and console errors,
// and saves the A4 print of the wire list.
const { chromium } = require('playwright-core');
const [base, out] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${page.url().split('#')[1]}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(`${page.url().split('#')[1]}: ${m.text()}`); });
  await page.route('**/*', (r) => (r.request().method() !== 'GET' ? r.abort() : r.continue()));
  await page.goto(`${base}/wiring.html#wires`, { waitUntil: 'networkidle' });
  await wait(1200);
  const hashes = ['schematic', 'checklist', 'wires', 'cables', 'devices', 'material', 'bom', 'cabinet', 'thermal', 'open'];
  for (let i = 1; i <= 8; i++) hashes.push(`sheet-${i}`);
  hashes.push('3d');
  const seen = {};
  for (const h of hashes) {
    await page.evaluate((x) => { location.hash = x; }, h);
    await wait(h === '3d' ? 8000 : h === 'schematic' ? 3000 : 1200);
    seen[h] = await page.evaluate(() => document.documentElement.dataset.shown || '');
  }
  await page.evaluate(() => { location.hash = 'wires'; });
  await wait(1200);
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: `${out}/wires.pdf`, preferCSSPageSize: true, printBackground: true });
  await page.emulateMedia({ media: 'screen' });
  const sch = await page.evaluate(() => [...document.querySelectorAll('.sch-page text')].map((e) => e.textContent).filter((t) => /H07V-K|H05V-K/.test(t)).slice(0, 30));
  console.log(JSON.stringify({ seen, errors, schWireRows: sch }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
