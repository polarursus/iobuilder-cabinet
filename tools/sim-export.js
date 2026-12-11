#!/usr/bin/env node
// Geometry and case export for the native flow and heat solver (tools/sim/). For a project with
// "sim" in projects/registry.js ({ config, dir }): loads the project files and its simulation
// config, voxelizes the site assembly at the cell size and writes into the sim folder
//   grid-<h>mm.bin   "IOBSIMG1", uint32 nx ny nz, then uint8 material, part and zone per cell
//   grid-<h>mm.json  grid, materials, parts, zones, contacts, patches, report items
//   runs.json        the runs of the study (outside conditions, flow, loads, hydraulics)
// and with --png review images of the materials on the slice planes.
//   node tools/sim-export.js [--project lh-mvp] [--cell 4] [--png]
// What-if geometry: --option key=value (repeatable, Wiring.siteSimOptions of the config) with
// --tag name writes grid-<h>mm-<name>.* only (runs.json stays). --dir <folder> writes the grid
// and runs.json there instead of the project's sim folder (a what-if study of its own).
'use strict';

const fs = require('fs');
const path = require('path');

const SP = require('./lib/sim-project.js');
const FP = require('./lib/sim-geometry.js');

const ROOT = SP.ROOT;

function args(argv) {
  const o = { project: null, cell: 4, png: false, options: {}, tag: '', dir: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--project') o.project = argv[++i];
    else if (argv[i] === '--cell') o.cell = Number(argv[++i]);
    else if (argv[i] === '--png') o.png = true;
    else if (argv[i] === '--tag') o.tag = argv[++i];
    else if (argv[i] === '--dir') o.dir = path.resolve(argv[++i]);
    else if (argv[i] === '--option') {
      const [k, v] = argv[++i].split('=');
      o.options[k] = Number.isFinite(Number(v)) ? Number(v) : v;
    }
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  return o;
}

function loadProject(entry, options) {
  const W = SP.loadProject(entry, options);
  if (!W.surroundings) throw new Error(`project ${entry.id} has no site assembly (Wiring.surroundings)`);
  return W;
}

function writeGrid(dir, h, res, cfg, tag, geometry) {
  const { grid } = res;
  const stem = `grid-${h}mm${tag ? `-${tag}` : ''}`;
  const head = Buffer.alloc(20);
  head.write('IOBSIMG1', 0, 'ascii');
  head.writeUInt32LE(grid.nx, 8);
  head.writeUInt32LE(grid.ny, 12);
  head.writeUInt32LE(grid.nz, 16);
  fs.writeFileSync(path.join(dir, `${stem}.bin`), Buffer.concat([head, Buffer.from(res.mat.buffer), Buffer.from(res.part.buffer), Buffer.from(res.zone.buffer)]));
  const partIdx = (id) => res.parts.findIndex((p) => p.id === id);
  const desc = {
    format: 'IOBSIMG1', bin: `${stem}.bin`, geometry,
    grid: { nx: grid.nx, ny: grid.ny, nz: grid.nz, h: grid.h, origin: grid.origin },
    materials: res.materials,
    parts: res.parts,
    zones: res.zones,
    contacts: res.contacts,
    patches: {
      ports: Object.fromEntries(Object.entries(res.patches.ports).map(([k, p]) => [k, { title: p.title, faces: p.faces, area: p.area }])),
      leak: res.patches.leak,
      transfer: res.patches.transfer,
      faces: Object.fromEntries(Object.entries(res.patches.faces || {}).map(([k, p]) => [k, p.faces])),
      cells: Object.fromEntries(Object.entries(res.patches.cells || {}).map(([k, p]) => [k, p.cells]))
    },
    report: {
      parts: Object.fromEntries(Object.entries(cfg.report.parts).map(([k, id]) => [k, partIdx(id)])),
      airAround: Object.fromEntries(Object.entries(cfg.report.airAround || {}).map(([k, id]) => [k, partIdx(id)])),
      pane: Object.assign({}, cfg.report.pane, { part: partIdx(cfg.report.pane.part) }),
      curtain: cfg.report.curtain
    },
    counts: res.counts,
    log: res.log
  };
  fs.writeFileSync(path.join(dir, `${stem}.json`), JSON.stringify(desc));
  return stem;
}

// Review images: materials on the slice planes, one pixel per cell, 2x enlarged.
function writePngs(dir, h, res, cfg, tag) {
  const png = require('./lib/png.js');
  const { grid, mat } = res;
  const colour = (m) => {
    const b = res.materials[m].base;
    const table = { outside: [255, 255, 255], pocket: [210, 230, 255], plinth: [120, 120, 120], port: [255, 0, 255], air: [180, 220, 250], aluminium: [140, 140, 150], steel: [90, 90, 100], foam: [235, 215, 140], cap: [210, 210, 180], epdm: [40, 40, 40], gap: [200, 240, 200], glass: [60, 200, 230], plastic: [150, 100, 200], duct: [100, 160, 220], cable: [210, 120, 40], sensor: [255, 150, 30], electronics: [90, 120, 100], heater: [170, 60, 40], motor: [60, 60, 70], gearbox: [80, 85, 95], camera: [30, 30, 35], lens: [220, 220, 200], mirror: [200, 230, 250], printed: [50, 55, 60], platform: [120, 150, 190], shaded: [235, 235, 235], whiteSteel: [215, 215, 222], boxSteel: [170, 175, 180], plate: [150, 160, 150], device: [70, 110, 90], wireDuct: [190, 190, 200] };
    return table[b] || [255, 0, 0];
  };
  const S = 2;
  const out = path.join(dir, `review-${h}mm${tag ? `-${tag}` : ''}`);
  fs.mkdirSync(out, { recursive: true });
  const plane = (axis, at) => {
    const k = Math.floor((at - grid.origin[axis]) / h);
    const dims = [grid.nx, grid.ny, grid.nz];
    const [a, b] = axis === 1 ? [0, 2] : [axis === 0 ? 2 : 0, 1];
    const W = dims[a] * S;
    const Hh = dims[b] * S;
    const rgb = new Uint8Array(W * Hh * 3);
    for (let vb = 0; vb < dims[b]; vb++) for (let va = 0; va < dims[a]; va++) {
      const ijk = [0, 0, 0];
      ijk[axis] = k;
      ijk[a] = va;
      ijk[b] = vb;
      const c = ijk[0] + grid.nx * (ijk[1] + grid.ny * ijk[2]);
      const col = colour(mat[c]);
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const px = va * S + sx;
        const py = (axis === 1 ? vb : dims[b] - 1 - vb) * S + sy;
        rgb.set(col, (py * W + px) * 3);
      }
    }
    png.write(path.join(out, `${'xyz'[axis]}${Math.round(at)}.png`), W, Hh, rgb);
  };
  ['x', 'y', 'z'].forEach((key, axis) => cfg.slices[key].forEach((at) => plane(axis, at)));
  return out;
}

function main() {
  const o = args(process.argv.slice(2));
  const reg = SP.registry();
  const entry = reg.projects.find((p) => p.id === (o.project || 'lh-mvp'));
  if (!entry || !entry.sim) throw new Error(`project ${o.project || 'lh-mvp'} has no "sim" entry in projects/registry.js`);
  if (!(o.cell >= 3 && o.cell <= 8)) throw new Error('--cell must be 3..8 mm');
  const W = loadProject(entry, o.options);
  const cfg = W.siteSim;
  const dir = o.dir || path.join(ROOT, entry.sim.dir);
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  const G = require('./lib/sim-grid.js');
  const res = G.build({ cfg, parts: W.surroundings.parts, h: o.cell, cadDir: path.join(ROOT, 'cad') });
  if (o.png) console.log(`review images: ${writePngs(dir, o.cell, res, cfg, o.tag)}`);
  try {
    G.addPatches(res, cfg);
  } catch (err) {
    res.log.forEach((l) => console.log(`  ${l}`));
    throw err;
  }
  const geometry = FP.geometry(cfg, W.surroundings.parts, path.join(ROOT, 'cad'));
  const stem = writeGrid(dir, o.cell, res, cfg, o.tag, geometry);
  res.log.forEach((l) => console.log(`  ${l}`));
  const g = res.grid;
  console.log(`${stem}: ${g.nx} x ${g.ny} x ${g.nz} = ${g.n} cells, ${res.counts.air || 0} air; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  Object.entries(res.patches.ports).forEach(([k, p]) => console.log(`  port ${k}: ${p.faces.length} faces, ${(p.area * 1e6).toFixed(0)} mm2`));
  Object.entries(res.patches.faces || {}).forEach(([k, p]) => console.log(`  faces ${k}: ${p.faces.length} (${(p.faces.length * o.cell * o.cell).toFixed(0)} mm2)`));
  Object.entries(res.patches.cells || {}).forEach(([k, p]) => console.log(`  cells ${k}: ${p.cells.length}`));
  console.log(`  leak cells ${res.patches.leak.cells.length}, transfer cells ${res.patches.transfer.take.length}, slot faces ${res.patches.transfer.slot.length}, bypass faces ${(res.patches.transfer.bypass || []).length}`);
  if (o.tag) return;
  const runs = cfg.runs().map((r) => Object.assign(r, { model: FP.model(r, geometry) }));
  fs.writeFileSync(path.join(dir, 'runs.json'), JSON.stringify({ project: entry.id, runs }, null, 1));
  console.log(`runs.json: ${runs.length} runs`);
}

try {
  main();
} catch (err) {
  console.error(`sim-export: ${err.message}`);
  process.exit(1);
}
