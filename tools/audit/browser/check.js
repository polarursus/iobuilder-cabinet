// GET-only dump of the wiring model: node check.js <base> <out.json>
const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const [base, out] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
  await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await page.goto(`${base}/wiring.html#wires`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.Wiring && Wiring.cabinetLengths && Wiring.model, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const dump = await page.evaluate(async () => {
    const st = (await (await fetch('/api/state')).json()).state;
    const L = Wiring.cabinetLengths.lengths();
    const m = Wiring.model.build(Wiring.data, Wiring.sheets, st, { lengths: L });
    const mat = Wiring.materials.compute(m, Wiring.cabinetCalc.compute(Wiring.cabinet), Wiring.cabinet, st);
    const bom = Wiring.bom.build(m, mat, st.bom);
    const rows = (bom.rows || bom.items || []).map((r) => ({ key: r.key, item: r.item, spec: r.spec, qty: r.qty, autoQty: r.autoQty, status: r.status }));
    return {
      conductors: L ? [...L.conductors.entries()] : null,
      cables: L ? [...L.cables.entries()] : null,
      warnings: m.warnings,
      links: m.links.map((l) => ({ id: l.id, type: l.type, from: l.fromName, to: l.toName, mm2: l.mm2, color: l.color, length: l.length, status: l.status, route: l.routeLength, ferrules: l.ferrules })),
      ferrules: m.ferrules,
      stock: mat.wires,
      markers: mat.markers,
      bomRows: rows,
      bomKeys: Object.keys(bom)
    };
  });
  dump.errors = errors;
  fs.writeFileSync(out, JSON.stringify(dump, null, 1));
  console.log(`conductors ${dump.conductors && dump.conductors.length}, links ${dump.links.length}, bom ${dump.bomRows.length}, warnings ${dump.warnings.length}, errors ${errors.length}`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
