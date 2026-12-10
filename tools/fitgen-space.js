#!/usr/bin/env node
// Free-space map of a project's tower for the evolved air fittings (tools/fitgen/space.js):
// voxelises the parts that stay (projects/<id>/fittings/config.js), sweeps the other frame over
// the travel, writes projects/<id>/fittings/out/space/ and review sections (PNG).
//   node tools/fitgen-space.js --project lh-mvp
'use strict';

const path = require('path');
const SP = require('./lib/sim-project.js');
const GV = require('./lib/glb-voxel.js');
const VP = require('./lib/voxel-prims.js');
const PNG = require('./lib/png.js');
const { buildSpace, FRAMES } = require('./fitgen/space.js');

function args(argv) {
  const o = { project: 'lh-mvp' };
  for (let i = 2; i < argv.length; i++) if (argv[i] === '--project') o.project = argv[++i];
  return o;
}

function occupancy(W, cfg, grid) {
  const P = W.towerParams;
  const all = {};
  Object.values(W.siteParts).forEach((list) => {
    const arr = typeof list === 'function' ? list() : list;
    if (Array.isArray(arr)) arr.forEach((p) => { all[p.id] = p; });
  });
  const occ = {};
  const { nx, ny, nz, h, origin } = grid;
  FRAMES.forEach((f) => {
    occ[f] = new Uint8Array(nx * ny * nz);
    cfg.keep[f].forEach((id) => {
      const p = all[id];
      if (!p) throw new Error(`part ${id} not found`);
      const shift = (p.lift || 0) - P.dz;
      let n = 0;
      if (p.model) {
        const cells = GV.cells(path.join(SP.ROOT, 'cad', p.model.file), grid, shift, cfg.slices[id] !== undefined ? { slices: cfg.slices[id] } : undefined);
        cells.forEach((c) => { occ[f][c] = 1; });
        n = cells.length;
      } else {
        (p.prims || []).forEach((spec) => {
          const c = VP.compile(spec, h);
          if (!c) return;
          const lo = [0, 1, 2].map((k) => Math.max(0, Math.floor((c.bounds.min[k] + (k === 1 ? shift : 0) - origin[k]) / h)));
          const hi = [0, 1, 2].map((k) => Math.min([nx, ny, nz][k] - 1, Math.floor((c.bounds.max[k] + (k === 1 ? shift : 0) - origin[k]) / h)));
          for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
            const x = origin[0] + (i + 0.5) * h;
            const y = origin[1] + (j + 0.5) * h - shift;
            const z = origin[2] + (k + 0.5) * h;
            if (c.inside(x, y, z)) { occ[f][i + nx * (j + ny * k)] = 1; n++; }
          }
        });
      }
      console.log(`  ${f} ${id}: ${n} cells`);
    });
    ((cfg.keepout || {})[f] || []).forEach((spec, i) => {
      const c = VP.compile(spec, h);
      let n = 0;
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i2 = 0; i2 < nx; i2++) {
        const x = origin[0] + (i2 + 0.5) * h;
        const y = origin[1] + (j + 0.5) * h;
        const z = origin[2] + (k + 0.5) * h;
        if (x < c.bounds.min[0] - h || x > c.bounds.max[0] + h || y < c.bounds.min[1] - h || y > c.bounds.max[1] + h || z < c.bounds.min[2] - h || z > c.bounds.max[2] + h) continue;
        if (c.inside(x, y, z)) { occ[f][i2 + nx * (j + ny * k)] = 1; n++; }
      }
      console.log(`  ${f} keep-out ${i}: ${n} cells`);
    });
  });
  return occ;
}

// Review sections: free (white), own parts (dark), the other frame's swept parts (orange),
// within the clearance of them (yellow), outside the reachable bore (light grey).
function section(space, frame, file, axis, at) {
  const g = space.grid;
  const u = axis === 'y' ? [0, 2] : axis === 'x' ? [2, 1] : [0, 1];
  const dims = [g.nx, g.ny, g.nz];
  const W = dims[u[0]];
  const H = dims[u[1]];
  const rgb = new Uint8Array(W * H * 3);
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
    const p = [0, 0, 0];
    const ax = { x: 0, y: 1, z: 2 }[axis];
    p[ax] = at;
    p[u[0]] = g.origin[u[0]] + (a + 0.5) * g.h;
    p[u[1]] = g.origin[u[1]] + ((u[1] === 1 ? H - 1 - b : b) + 0.5) * g.h;
    const d = space.dist(frame, p[0], p[1], p[2]);
    let c = [235, 235, 235];
    if (d.same === 0) c = [60, 60, 70];
    else if (d.other === 0) c = [230, 130, 40];
    else if (!d.inside) c = [200, 200, 200];
    else if (d.other < space.meta.clearance) c = [245, 215, 60];
    else c = [255, 255, 255];
    rgb.set(c, (b * W + a) * 3);
  }
  PNG.write(file, W, H, rgb);
}

function main() {
  const o = args(process.argv);
  const entry = SP.registry().projects.find((p) => p.id === o.project);
  const cfg = require(path.join(SP.ROOT, 'projects', o.project, 'fittings', 'config.js'));
  const W = SP.loadProject(entry);
  const h = cfg.h;
  const grid = { h, origin: [cfg.box.x[0], cfg.box.y[0], cfg.box.z[0]], nx: Math.ceil((cfg.box.x[1] - cfg.box.x[0]) / h), ny: Math.ceil((cfg.box.y[1] - cfg.box.y[0]) / h), nz: Math.ceil((cfg.box.z[1] - cfg.box.z[0]) / h) };
  console.log(`grid ${grid.nx} x ${grid.ny} x ${grid.nz} at ${h} mm`);
  const occ = occupancy(W, cfg, grid);
  const t0 = Date.now();
  const space = buildSpace({ grid, occ, travelDeg: cfg.travelDeg, clearance: cfg.clearance, envelope: cfg.envelope, seeds: cfg.seeds });
  const out = path.join(SP.ROOT, 'projects', o.project, 'fittings', 'out', 'space');
  space.save(out);
  FRAMES.forEach((f) => {
    let n = 0;
    space.fields[f].inside.forEach((v, c) => { if (v && space.fields[f].other[c] >= cfg.clearance) n++; });
    console.log(`${f}: ${(n * h * h * h / 1e6).toFixed(2)} l free with ${cfg.clearance} mm clearance`);
    section(space, f, path.join(out, `${f}-x0.png`), 'x', 0);
    section(space, f, path.join(out, `${f}-z0.png`), 'z', 0);
  });
  [300, 455, 623.7, 760, 820, 890, 960].forEach((y) => FRAMES.forEach((f) => section(space, f, path.join(out, `${f}-y${Math.round(y)}.png`), 'y', y)));
  console.log(`space built in ${((Date.now() - t0) / 1000).toFixed(1)} s, written to ${path.relative(SP.ROOT, out)}`);
}

main();
