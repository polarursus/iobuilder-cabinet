// Builds the printable schematic set (the Schematic section of wiring.html) in Node.js and
// checks it: page list, conductor coverage of data.js, the self-check (unplaced conductor
// ends, unknown pins, rail potentials, conductors of different nets on top of each other or
// ending on each other, conductors through symbols) and a geometry check of the texts on every
// page (overlapping texts, texts on conductors or symbols, texts outside the drawing area).
// Usage: node tools/schematic-check.js [--svg <dir>] [--json]   (exit code 1 on an error)
'use strict';

const fs = require('fs');
const path = require('path');

const modules = require('./lib/modules.js');
global.window = global;
[
  'data.js', 'sheets.js', 'cabinet.js', 'sheet-frame.js', 'model.js', 'cabinet-calc.js', 'materials.js', 'bom-defaults.js', 'bom.js',
  'cabinet-ends.js', 'schematic-text.js', 'schematic-svg.js', 'schematic-symbols.js', 'schematic-symbols-devices.js',
  'schematic-frame.js', 'schematic-netlist.js', 'schematic-router.js', 'schematic-circuit.js', 'schematic-annot.js',
  'schematic-table.js', 'schematic-terminals.js', 'schematic-lists.js', 'schematic-pages.js', 'schematic.js'
].forEach((f) => require(modules.path(f)));
const W = global.Wiring;

const overlaps = (a, b, pad) => a.x1 < b.x2 - pad && b.x1 < a.x2 - pad && a.y1 < b.y2 - pad && b.y1 < a.y2 - pad;
const segHits = (s, b) => s.x1 <= b.x2 && s.x2 >= b.x1 && s.y1 <= b.y2 && s.y2 >= b.y1;

function frameText(p) {
  const F = W.schematicFrame;
  const box = W.schematicSvg.textBox(p);
  return box.y1 >= F.AREA.y + F.AREA.h || box.y2 <= F.AREA.y || box.x2 <= F.AREA.x || box.x1 >= F.AREA.x + F.AREA.w;
}

function geometry(page) {
  const issues = [];
  const texts = page.prims.filter((p) => p.t === 'text' && !frameText(p)).map((p) => ({ p, box: W.schematicSvg.textBox(p) }));
  const F = W.schematicFrame;
  for (let i = 0; i < texts.length; i++) {
    const a = texts[i];
    if (a.box.x1 < F.AREA.x - 0.01 || a.box.x2 > F.AREA.x + F.AREA.w + 0.01 || a.box.y1 < F.AREA.y - 0.01 || a.box.y2 > F.AREA.y + F.AREA.h + 0.01) {
      issues.push(`text outside the drawing area: '${a.p.text}'`);
    }
    for (let j = i + 1; j < texts.length; j++) {
      if (overlaps(a.box, texts[j].box, 0.05)) issues.push(`texts overlap: '${a.p.text}' / '${texts[j].p.text}'`);
    }
  }
  if (page.geometry) {
    texts.forEach(({ p, box }) => {
      page.geometry.segs.forEach((s) => {
        if (segHits(s, box)) issues.push(`text on a conductor: '${p.text}' (${s.kind} ${s.tag})`);
      });
      if (p.own === 'sym') return;
      page.geometry.solids.forEach((b) => {
        if (overlaps(box, b, 0.1)) issues.push(`text on a symbol: '${p.text}'`);
      });
    });
  }
  return [...new Set(issues)];
}

function main() {
  const args = process.argv.slice(2);
  const svgDir = args.includes('--svg') ? args[args.indexOf('--svg') + 1] : null;
  const asJson = args.includes('--json');
  const result = W.schematic.build();
  const check = result.check;
  const geo = result.pages.map((p) => ({ number: p.number, title: p.title, issues: geometry(p) }));
  if (svgDir) {
    fs.mkdirSync(svgDir, { recursive: true });
    result.pages.forEach((p) => fs.writeFileSync(path.join(svgDir, `page-${String(p.number).padStart(2, '0')}.svg`), p.svg));
  }
  const geoCount = geo.reduce((a, g) => a + g.issues.length, 0);
  if (asJson) {
    console.log(JSON.stringify({ check, geometry: geo }, null, 1));
  } else {
    console.log('pages:');
    result.pages.forEach((p) => console.log(`  ${String(p.number).padStart(2)}  ${p.kind.padEnd(9)} ${p.title}`));
    console.log(`coverage (placed / in data.js): wires ${check.coverage.wires}, cable cores ${check.coverage.cores}, bundle cables ${check.coverage.bundles}`);
    console.log(`unplaced conductor ends: ${check.missing.length ? `\n    ${check.missing.join('\n    ')}` : 'none'}`);
    console.log(`devices with conductors but no symbol: ${check.devicesNotDrawn.length ? check.devicesNotDrawn.join(', ') : 'none'}`);
    console.log(`errors: ${check.errors.length ? `\n    ${check.errors.join('\n    ')}` : 'none'}`);
    console.log(`warnings: ${check.warnings.length ? `\n    ${check.warnings.join('\n    ')}` : 'none'}`);
    console.log(`geometry: ${geoCount ? '' : 'no overlaps'}`);
    geo.filter((g) => g.issues.length).forEach((g) => console.log(`  page ${g.number} ${g.title}:\n    ${g.issues.join('\n    ')}`));
  }
  process.exitCode = check.ok ? 0 : 1;
}

main();
