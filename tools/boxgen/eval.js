// One layout variant through the native solver: the box-only grid (model.js, voxelised by
// tools/lib/sim-grid.js), its runs, the solver for each run, and the numbers the score reads
// (link temperatures and flows, the air next to the devices, the spread of the air temperature
// in the device layer in front of the mounting plate).
//   evaluate(W, v, dir, { cell, threads, maxIter }) -> Promise<{ runs: { <case>: digest }, grid }>
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const G = require('../lib/sim-grid.js');
const M = require('./model.js');

const ROOT = path.resolve(__dirname, '..', '..');
const BIN = path.join(ROOT, 'tools', 'sim', 'build', 'iobsim');

function cellPatches(res, cfg) {
  const out = {};
  Object.entries(cfg.patches.cells || {}).forEach(([key, spec]) => {
    const cells = [];
    const g = res.grid;
    const b = spec.air.box;
    for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const q = [g.origin[0] + (i + 0.5) * g.h, g.origin[1] + (j + 0.5) * g.h, g.origin[2] + (k + 0.5) * g.h];
      if (q[0] < b[0] || q[0] > b[1] || q[1] < b[2] || q[1] > b[3] || q[2] < b[4] || q[2] > b[5]) continue;
      const c = i + g.nx * (j + g.ny * k);
      if (res.kindOf(res.mat[c]) === 'fluid') cells.push(c);
    }
    if (!cells.length) throw new Error(`boxgen: cell patch ${key} has no air cell`);
    out[key] = cells;
  });
  return out;
}

function writeGrid(dir, res, cfg) {
  const { grid } = res;
  const head = Buffer.alloc(20);
  head.write('IOBSIMG1', 0, 'ascii');
  head.writeUInt32LE(grid.nx, 8);
  head.writeUInt32LE(grid.ny, 12);
  head.writeUInt32LE(grid.nz, 16);
  fs.writeFileSync(path.join(dir, 'grid.bin'), Buffer.concat([head, Buffer.from(res.mat.buffer), Buffer.from(res.part.buffer), Buffer.from(res.zone.buffer)]));
  const idx = (id) => res.parts.findIndex((p) => p.id === id);
  const map = (o) => Object.fromEntries(Object.entries(o).map(([k, id]) => [k, idx(id)]));
  const desc = {
    format: 'IOBSIMG1', bin: 'grid.bin', geometry: null,
    grid: { nx: grid.nx, ny: grid.ny, nz: grid.nz, h: grid.h, origin: grid.origin },
    materials: res.materials, parts: res.parts, zones: res.zones, contacts: res.contacts,
    patches: {
      ports: {}, leak: { cells: [] }, transfer: { take: [], slot: [], bypass: [] },
      faces: Object.fromEntries(Object.entries(res.patches.faces).map(([k, p]) => [k, p.faces])),
      cells: cellPatches(res, cfg)
    },
    report: { parts: map(cfg.report.parts), airAround: map(cfg.report.airAround), pane: Object.assign({}, cfg.report.pane, { part: idx(cfg.report.pane.part) }) },
    counts: res.counts, log: res.log
  };
  fs.writeFileSync(path.join(dir, 'grid.json'), JSON.stringify(desc));
  return desc;
}

function solve(args) {
  return new Promise((resolve) => {
    const child = spawn(BIN, args, { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => resolve({ code, err }));
  });
}

// Spread of the air temperature in the device layer (enclosure z below layerZ: from the plate
// to the front of the deepest devices) from the run's 3D field.
function spread(stem, res, W, layerZ) {
  const fj = JSON.parse(fs.readFileSync(`${stem}.field.json`, 'utf8'));
  const bin = fs.readFileSync(`${stem}.field.bin`);
  const g = res.grid;
  const nb = (g.n + 7) >> 3;
  const tLo = fj.tLo !== undefined ? fj.tLo : fj.t[0];
  const tHi = fj.tHi !== undefined ? fj.tHi : fj.t[1];
  const B = W.site.box;
  const xMax = layerZ - B.d / 2;
  const ts = [];
  let o = nb;
  for (let c = 0; c < g.n; c++) {
    if (!(bin[c >> 3] & (1 << (c & 7)))) continue;
    const i = c % g.nx;
    const x = g.origin[0] + (i + 0.5) * g.h;
    if (x < xMax) ts.push(tLo + (bin[o] / 255) * (tHi - tLo));
    o += 4;
  }
  ts.sort((a, b) => a - b);
  const mean = ts.reduce((s, t) => s + t, 0) / ts.length;
  const sd = Math.sqrt(ts.reduce((s, t) => s + (t - mean) * (t - mean), 0) / ts.length);
  const p = (q) => ts[Math.min(ts.length - 1, Math.floor(q * ts.length))];
  return { mean, sd, p05: p(0.05), p95: p(0.95), cells: ts.length };
}

function digest(s, sp) {
  const L = Object.fromEntries((s.links || []).map((l) => [l.name, l]));
  return {
    converged: s.converged, iterations: s.iterations, seconds: s.seconds,
    tower: L.tower ? { m3h: L.tower.m3h, tIntake: L.tower.tA, tReturn: L.tower.tIn } : null,
    unit: L['climate unit'] ? { coolW: L['climate unit'].coolW, heatW: L['climate unit'].heatW, tIntake: L['climate unit'].tA } : null,
    heater: L['-EB3'] ? { tOut: L['-EB3'].tIn, heatW: L['-EB3'].heatW } : null,
    air: s.airAround || {}, airMax: s.airAroundMax || {}, box: s.zones && s.zones.box, spread: sp
  };
}

async function evaluate(W, v, dir, opts) {
  const o = Object.assign({ cell: 10, threads: 5, maxIter: 700, minIter: 200, layerZ: 200 }, opts || {});
  fs.mkdirSync(dir, { recursive: true });
  const cfg = M.config(W, v);
  const res = G.build({ cfg, parts: W.surroundings.parts, h: o.cell, cadDir: path.join(ROOT, 'cad') });
  writeGrid(dir, res, cfg);
  const runs = M.runs(W, v);
  fs.writeFileSync(path.join(dir, 'runs.json'), JSON.stringify({ project: 'lh-mvp', runs }));
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ threads: o.threads, maxIter: o.maxIter, minIter: o.minIter, report: 50, writeState: false }));
  const out = { grid: { nx: res.grid.nx, ny: res.grid.ny, nz: res.grid.nz, air: res.counts.air || 0 }, runs: {} };
  for (const r of runs) {
    const stem = path.join(dir, r.id);
    const { code, err } = await solve(['run', path.join(dir, 'grid.json'), path.join(dir, 'runs.json'), r.id, stem, path.join(dir, 'settings.json')]);
    if (code === 1 || !fs.existsSync(`${stem}.json`)) throw new Error(`boxgen: solver failed on ${r.id}: ${err.trim().slice(0, 300)}`);
    const s = JSON.parse(fs.readFileSync(`${stem}.json`, 'utf8'));
    out.runs[r.id.split('.')[0]] = digest(s, spread(stem, res, W, o.layerZ));
  }
  return out;
}

module.exports = { evaluate };
