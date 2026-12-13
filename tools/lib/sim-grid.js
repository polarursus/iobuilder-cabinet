// Voxel grid of a site assembly for the native flow and heat solver (tools/sim/): material,
// part and zone per cell, from the assembly parts (engine/assembly-geom.js specs or converted
// models) and the project's simulation config (projects/<id>/*-sim.js: envelope, materials,
// steps, zones, patches). Cells are cubes of h mm; cell (i, j, k) is flat index
// i + nx * (j + ny * k) with its centre at origin + (i + 0.5, j + 0.5, k + 0.5) h.
'use strict';

const path = require('path');
const prims = require('./voxel-prims');
const glb = require('./glb-voxel');

const FACE_DIRS = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];

function makeGrid(cfg, h) {
  const origin = [0, 1, 2].map((k) => {
    const a = cfg.grid.align[k];
    return a - h * Math.ceil((a - cfg.grid.min[k]) / h);
  });
  const dims = [0, 1, 2].map((k) => Math.ceil((cfg.grid.max[k] - origin[k]) / h));
  return { h, origin, nx: dims[0], ny: dims[1], nz: dims[2], n: dims[0] * dims[1] * dims[2] };
}

// Calls fn(c) for every cell whose centre is inside one of the specs (thin walls inflated to
// minT, see voxel-prims.js); returns the smallest wall scale used.
function eachInside(grid, specs, minT, fn) {
  const { h, origin, nx, ny, nz } = grid;
  let scale = 1;
  specs.forEach((spec) => {
    const t = prims.compile(spec, minT);
    if (!t) return;
    scale = Math.min(scale, t.scale);
    const lo = [0, 1, 2].map((k) => Math.max(0, Math.floor((t.bounds.min[k] - origin[k]) / h - 0.5)));
    const hi = [nx, ny, nz].map((n, k) => Math.min(n - 1, Math.ceil((t.bounds.max[k] - origin[k]) / h - 0.5)));
    for (let k = lo[2]; k <= hi[2]; k++) {
      const z = origin[2] + (k + 0.5) * h;
      for (let j = lo[1]; j <= hi[1]; j++) {
        const y = origin[1] + (j + 0.5) * h;
        for (let i = lo[0]; i <= hi[0]; i++) {
          const x = origin[0] + (i + 0.5) * h;
          if (t.inside(x, y, z)) fn(i + nx * (j + ny * k));
        }
      }
    }
  });
  return scale;
}

function build(opts) {
  const { cfg, parts, h, cadDir } = opts;
  const grid = makeGrid(cfg, h);
  const minT = 1.05 * h;
  const { n, nx, ny } = grid;
  const mat = new Uint8Array(n);
  const part = new Uint8Array(n);
  // Material list: the config materials, plus a variant per thin-wall scale (k times scale).
  const materials = [];
  const matIndex = new Map();
  const matId = (name, scale) => {
    const s = Math.round((scale || 1) * 100) / 100;
    const key = s < 1 ? `${name}*${s}` : name;
    if (!matIndex.has(key)) {
      const base = cfg.materials[name];
      if (!base) throw new Error(`sim grid: unknown material ${name}`);
      const m = Object.assign({ name: key, base: name, kind: base.kind || 'solid' }, base);
      if (s < 1 && m.k !== undefined) m.k = base.k * s;
      matIndex.set(key, materials.length);
      materials.push(m);
      if (materials.length > 250) throw new Error('sim grid: more than 250 materials');
    }
    return matIndex.get(key);
  };
  const OUT = matId('outside');
  const AIR = matId('air');
  mat.fill(OUT);
  const partList = [{ id: '', label: 'none' }];
  const partIndex = new Map([['', 0]]);
  const partId = (id, label) => {
    if (!partIndex.has(id)) {
      partIndex.set(id, partList.length);
      partList.push({ id, label: label || id });
    }
    return partIndex.get(id);
  };
  const byId = new Map(parts.map((p) => [p.id, p]));
  const kindOf = (m) => materials[m].kind;

  eachInside(grid, cfg.envelope, 0, (c) => { mat[c] = AIR; });

  const log = [];
  cfg.steps.forEach((step) => {
    if (step.part && !step.paint && !step.shell) {
      // A site part: its model (step.model: another file, such as a light copy; step.fill: the
      // voxeliser's options) or its primitives (step.materialOf: sim material by the
      // primitive's own material, else step.material); step.clip keeps only the cells whose
      // centre lies in that box; step.id and step.label name the result as its own part.
      const p = byId.get(step.part);
      if (!p) {
        log.push(`WARNING: no site part ${step.part}, skipped`);
        return;
      }
      const pid = partId(step.id || p.id, step.label || p.label);
      const keep = step.clip ? (c) => {
        const i = c % grid.nx;
        const j = Math.floor(c / grid.nx) % grid.ny;
        const k = Math.floor(c / (grid.nx * grid.ny));
        const x = grid.origin[0] + (i + 0.5) * grid.h;
        const y = grid.origin[1] + (j + 0.5) * grid.h;
        const z = grid.origin[2] + (k + 0.5) * grid.h;
        const b = step.clip;
        return x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && z >= b[4] && z <= b[5];
      } : () => true;
      let count = 0;
      if (p.model) {
        const ids = glb.cells(path.join(cadDir, step.model || p.model.file), grid, p.lift || 0, step.fill);
        const m = matId(step.material);
        ids.forEach((c) => { if (keep(c)) { mat[c] = m; part[c] = pid; count++; } });
      } else {
        // One material variant per primitive, after its own wall scale; primitives marked
        // sim: false (details below the cell size) are drawn only.
        (p.prims || []).filter((spec) => spec.sim !== false).forEach((spec) => {
          const t = prims.compile(spec, minT);
          const own = step.materialOf && spec.material ? step.materialOf[spec.material] : null;
          const m = matId(own || step.material, t ? t.scale : 1);
          eachInside(grid, [spec], minT, (c) => { if (keep(c)) { mat[c] = m; part[c] = pid; count++; } });
        });
      }
      log.push(`${step.id || p.id}: ${count} cells ${step.material}${step.materialOf ? ` (${Object.entries(step.materialOf).map(([a, b]) => `${a} as ${b}`).join(', ')})` : ''}`);
    } else if (step.paint) {
      const pid = partId(step.part || `sim:${step.label}`, step.label);
      let count = 0;
      step.paint.forEach((spec) => {
        const t = prims.compile(spec, minT);
        const m = matId(step.material, t ? t.scale : 1);
        eachInside(grid, [spec], minT, (c) => { mat[c] = m; part[c] = pid; count++; });
      });
      log.push(`${step.label}: ${count} cells ${step.material}`);
    } else if (step.shell) {
      // Thin ducts from their air (closed models, step.shell: files under cad/ in the frame of
      // site part step.part): the cells of the joined air become air, the cells round it (26
      // neighbours) the duct's wall, a closed layer at any cell size, its conductivity scaled
      // by the real wall over the cell (step.wall mm); step.open (prims) keeps the open ends free.
      const p = byId.get(step.part);
      if (!p) {
        log.push(`WARNING: no site part ${step.part}, skipped`);
        return;
      }
      const pid = partId(step.id || p.id, step.label || p.label);
      const inAir = new Uint8Array(n);
      const airCells = [];
      step.shell.forEach((file) => glb.cells(path.join(cadDir, file), grid, p.lift || 0).forEach((c) => { if (!inAir[c]) { inAir[c] = 1; airCells.push(c); } }));
      const m = matId(step.material, Math.min(1, (step.wall || 2) / h));
      const nxy = grid.nx * grid.ny;
      // Open ends (step.open, prims): no wall there.
      const open = new Uint8Array(n);
      if (step.open) eachInside(grid, step.open, 0, (c) => { open[c] = 1; });
      let walls = 0;
      airCells.forEach((c) => {
        const i = c % grid.nx;
        const j = Math.floor(c / grid.nx) % grid.ny;
        const k = Math.floor(c / nxy);
        for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          const jj = j + dj;
          const kk = k + dk;
          if (ii < 0 || jj < 0 || kk < 0 || ii >= grid.nx || jj >= grid.ny || kk >= grid.nz) continue;
          const nb = ii + grid.nx * (jj + grid.ny * kk);
          if (!inAir[nb] && !open[nb] && part[nb] !== pid) { mat[nb] = m; part[nb] = pid; walls++; }
        }
      });
      airCells.forEach((c) => { mat[c] = AIR; part[c] = 0; });
      log.push(`${step.id || p.id}: ${walls} wall cells ${step.material}, ${airCells.length} air cells inside`);
    } else if (step.carve) {
      let count = 0;
      eachInside(grid, step.carve, 0, (c) => { mat[c] = AIR; part[c] = 0; count++; });
      log.push(`${step.label}: ${count} cells air`);
    } else if (step.outside) {
      const m = matId(step.material);
      let count = 0;
      eachInside(grid, step.outside, 0, (c) => { if (mat[c] === AIR) { mat[c] = m; count++; } });
      log.push(`outside ${step.material}: ${count} cells`);
    } else if (step.force) {
      const m = matId(step.material);
      const only = step.only ? new Set(step.only) : null;
      let count = 0;
      eachInside(grid, step.force, 0, (c) => {
        if (only && !only.has(materials[mat[c]].base)) return;
        mat[c] = m;
        part[c] = 0;
        count++;
      });
      log.push(`force ${step.material}: ${count} cells`);
    }
  });

  const centre = (c) => {
    const i = c % nx;
    const j = Math.floor(c / nx) % ny;
    const k = Math.floor(c / (nx * ny));
    return [grid.origin[0] + (i + 0.5) * h, grid.origin[1] + (j + 0.5) * h, grid.origin[2] + (k + 0.5) * h];
  };
  const cellAt = (p) => {
    const ijk = [0, 1, 2].map((k) => Math.floor((p[k] - grid.origin[k]) / h));
    return ijk[0] + nx * (ijk[1] + ny * ijk[2]);
  };
  const neighbour = (c, f) => {
    const i = c % nx;
    const j = Math.floor(c / nx) % ny;
    const k = Math.floor(c / (nx * ny));
    const d = FACE_DIRS[f];
    const a = i + d[0];
    const b = j + d[1];
    const e = k + d[2];
    if (a < 0 || b < 0 || e < 0 || a >= nx || b >= ny || e >= grid.nz) return -1;
    return a + nx * (b + ny * e);
  };

  // Port faces: the faces along the port axis between the stub air and a port cell, at the
  // port's end plane.
  const ports = {};
  Object.entries(cfg.patches.ports).forEach(([key, p]) => {
    const faces = [];
    const dirPos = 2 * p.axis + 1;
    for (let c = 0; c < n; c++) {
      if (kindOf(mat[c]) !== 'fluid') continue;
      const q = centre(c);
      if (Math.abs(q[p.axis] - p.at[p.axis]) > 1.5 * h) continue;
      const off = [0, 1, 2].filter((k) => k !== p.axis).map((k) => q[k] - p.at[k]);
      if (Math.hypot(off[0], off[1]) > p.r + h) continue;
      const nb = neighbour(c, dirPos);
      if (nb >= 0 && materials[mat[nb]].exposure === 'adiabatic') faces.push(c * 6 + dirPos);
    }
    if (!faces.length) throw new Error(`sim grid: port ${key} has no face`);
    ports[key] = { faces, title: p.title, area: faces.length * h * h * 1e-6 };
  });

  // Face patches (cfg.patches.faces): the faces between air cells inside the region `air` and
  // the non-air cell next to them in direction dir, or in any of several directions (the ends of
  // lumped links), or the faces of a port (`port`). Patches of one group (default: their own
  // name) share an air component.
  const facePatches = {};
  Object.entries((cfg.patches && cfg.patches.faces) || {}).forEach(([key, spec]) => {
    if (spec.port) {
      if (!ports[spec.port]) throw new Error(`sim grid: face patch ${key}: no port ${spec.port}`);
      facePatches[key] = { faces: ports[spec.port].faces, title: spec.title || ports[spec.port].title, port: spec.port };
      return;
    }
    const faces = [];
    const dirs = [].concat(spec.dir);
    eachInside(grid, [].concat(spec.air), 0, (c) => {
      if (kindOf(mat[c]) !== 'fluid') return;
      dirs.forEach((dir) => {
        const nb = neighbour(c, dir);
        if (nb >= 0 && kindOf(mat[nb]) !== 'fluid') faces.push(c * 6 + dir);
      });
    });
    if (!faces.length) throw new Error(`sim grid: face patch ${key} has no face`);
    facePatches[key] = { faces, title: spec.title || key, group: spec.group || key, area: faces.length * h * h * 1e-6 };
  });

  // Air components by face connectivity; the zone with component takes the component of that
  // port. Air connected to no port is still air (gap material).
  const comp = new Int32Array(n).fill(-1);
  const flood = (seeds, id) => {
    const queue = new Int32Array(n);
    let qh = 0;
    let qt = 0;
    seeds.forEach((c) => { if (comp[c] < 0) { comp[c] = id; queue[qt++] = c; } });
    while (qh < qt) {
      const c = queue[qh++];
      for (let f = 0; f < 6; f++) {
        const nb = neighbour(c, f);
        if (nb >= 0 && comp[nb] < 0 && kindOf(mat[nb]) === 'fluid') { comp[nb] = id; queue[qt++] = nb; }
      }
    }
    return qt;
  };
  const portKeys = Object.keys(ports);
  const compSize = {};
  portKeys.forEach((key, idx) => {
    const seeds = ports[key].faces.map((f) => Math.floor(f / 6));
    if (comp[seeds[0]] >= 0) throw new Error(`sim grid: ports ${portKeys[comp[seeds[0]]]} and ${key} are joined through the voxels (a leak in the geometry)`);
    compSize[key] = flood(seeds, idx);
  });
  const groups = [];
  Object.entries(facePatches).forEach(([key, fp]) => {
    if (fp.port) return;
    let id = portKeys.length + groups.indexOf(fp.group);
    if (id < portKeys.length) {
      groups.push(fp.group);
      id = portKeys.length + groups.length - 1;
    }
    const seeds = fp.faces.map((f) => Math.floor(f / 6));
    const other = seeds.find((c) => comp[c] >= 0 && comp[c] !== id);
    if (other !== undefined) throw new Error(`sim grid: face patch ${key} is joined through the voxels to the air of ${comp[other] < portKeys.length ? portKeys[comp[other]] : groups[comp[other] - portKeys.length]} (a leak in the geometry)`);
    const size = flood(seeds, id);
    compSize[fp.group] = (compSize[fp.group] || 0) + size;
  });
  const GAP = matId('gap');
  let trapped = 0;
  for (let c = 0; c < n; c++) {
    if (kindOf(mat[c]) === 'fluid' && comp[c] < 0) {
      mat[c] = GAP;
      trapped++;
    }
  }
  log.push(`air by port: ${Object.entries(compSize).map(([k, v]) => `${k} ${v}`).join(', ')}; trapped air pockets made still air: ${trapped} cells`);

  // Air facing outside (would be an open hole in the skin): reported.
  // Such cells become still air: the skin is closed by the next solid layer.
  const open = [];
  for (let c = 0; c < n; c++) {
    if (kindOf(mat[c]) !== 'fluid') continue;
    for (let f = 0; f < 6; f++) {
      const nb = neighbour(c, f);
      if (nb < 0 || (kindOf(mat[nb]) === 'outside' && materials[mat[nb]].exposure !== 'adiabatic')) {
        open.push(c);
        break;
      }
    }
  }
  if (open.length) log.push(`WARNING: ${open.length} air cells open to the outside, made still air: ${open.slice(0, 6).map((c) => `(${centre(c).map(Math.round).join(', ')})`).join(' ')}`);
  open.forEach((c) => { mat[c] = GAP; });

  const zone = new Uint8Array(n);
  const zoneList = [{ id: '', title: 'solid' }].concat(cfg.zones.map((z) => ({ id: z.id, title: z.title })));
  for (let c = 0; c < n; c++) {
    if (kindOf(mat[c]) !== 'fluid') continue;
    const q = centre(c);
    for (let zi = 0; zi < cfg.zones.length; zi++) {
      const z = cfg.zones[zi];
      const hit = z.component ? comp[c] === portKeys.indexOf(z.component) : z.test(q[0], q[1], q[2]);
      if (hit) { zone[c] = zi + 1; break; }
    }
  }

  // Contacts between parts (by index).
  const contacts = (cfg.contacts || []).filter(([a, b]) => partIndex.has(a) && partIndex.has(b)).map(([a, b, r]) => [partIndex.get(a), partIndex.get(b), r]);

  const counts = {};
  for (let c = 0; c < n; c++) {
    const b = materials[mat[c]].base;
    counts[b] = (counts[b] || 0) + 1;
  }

  return {
    grid, mat, part, zone, materials, parts: partList, zones: zoneList, contacts,
    patches: { ports, faces: facePatches },
    counts, log, centre, cellAt, neighbour, kindOf, zoneIdOf: (id) => zoneList.findIndex((z) => z.id === id)
  };
}

// Leak and transfer patches of a built grid (cfg.patches.leak, cfg.patches.transfer).
function addPatches(res, cfg) {
  const { grid, mat, zone, centre, neighbour, kindOf, log } = res;
  const { n, h } = grid;
  // Leak: top-layer cells of the zone inside the radius band (air with no air above).
  const L = cfg.patches.leak;
  const leak = [];
  const lz = res.zoneIdOf(L.zone);
  for (let c = 0; c < n; c++) {
    if (zone[c] !== lz) continue;
    const q = centre(c);
    const r = Math.hypot(q[0], q[2]);
    if (q[1] < L.y0 || q[1] > L.y1 || r < L.rIn || r > L.rOut) continue;
    const up = neighbour(c, 3);
    if (up >= 0 && kindOf(mat[up]) !== 'fluid') leak.push(c);
  }
  if (!leak.length) throw new Error(`sim grid: no leak cell; ${log.join("; ")}`);

  // Transfer: the air cells of the leak zone in the take region (an arc of the channel, or a
  // list of arcs).
  const T = cfg.patches.transfer;
  const takes = [].concat(T.take);
  const take = [];
  for (let c = 0; c < n; c++) {
    if (zone[c] !== lz) continue;
    const q = centre(c);
    const r = Math.hypot(q[0], q[2]);
    const phi = Math.atan2(q[0], q[2]) * 180 / Math.PI;
    if (takes.some((tk) => q[1] >= tk.y0 && q[1] <= tk.y1 && r >= tk.rIn && r <= tk.rOut && phi >= tk.phi[0] && phi <= tk.phi[1])) take.push(c);
  }
  if (!take.length) throw new Error('sim grid: no transfer cell');
  const sl = T.slot;
  const slot = [];
  const dirFace = 2 * sl.axis + (sl.dir > 0 ? 1 : 0);
  for (let c = 0; c < n; c++) {
    if (kindOf(mat[c]) === 'fluid' || kindOf(mat[c]) === 'outside') continue;
    const q = centre(c);
    if (q[0] < sl.x0 || q[0] > sl.x1 || q[2] < sl.z0 || q[2] > sl.z1) continue;
    if (Math.abs(q[1] + h / 2 - sl.y) > h / 2) continue;
    const nb = neighbour(c, dirFace);
    if (nb >= 0 && kindOf(mat[nb]) === 'fluid') slot.push(c * 6 + dirFace);
  }
  if (!slot.length) throw new Error('sim grid: no slot face');
  // Bypass: faces of the feed block in the ring band and arc at the given height with air beyond
  // them: the top faces (face 3, default) or the ones named by B.face (0..5: -x +x -y +y -z +z).
  const bypass = [];
  if (T.bypass) {
    const B = T.bypass;
    const bf = B.face === undefined ? 3 : B.face;
    const off = bf % 2 === 1 ? h / 2 : -h / 2;
    for (let c = 0; c < n; c++) {
      if (kindOf(mat[c]) !== 'solid' || res.materials[mat[c]].base !== 'duct') continue;
      const q = centre(c);
      if (Math.abs(q[1] + off - B.y) > h / 2) continue;
      const r = Math.hypot(q[0], q[2]);
      const phi = Math.atan2(q[0], q[2]) * 180 / Math.PI;
      let d = (phi - B.phi[0]) % 360;
      if (d < 0) d += 360;
      if (r < B.rIn || r > B.rOut || d > B.phi[1]) continue;
      const nb = neighbour(c, bf);
      if (nb >= 0 && kindOf(mat[nb]) === 'fluid') bypass.push(c * 6 + bf);
    }
    if (!bypass.length) throw new Error('sim grid: no bypass face');
  }

  // Cell patches (cfg.patches.cells): the air cells inside a region (vents).
  const cellPatches = {};
  Object.entries(cfg.patches.cells || {}).forEach(([key, spec]) => {
    const cells = [];
    eachInside(grid, [].concat(spec.air), 0, (c) => { if (kindOf(mat[c]) === 'fluid') cells.push(c); });
    if (!cells.length) throw new Error(`sim grid: cell patch ${key} has no air cell`);
    cellPatches[key] = { cells, title: spec.title || key };
  });

  res.patches.cells = cellPatches;
  res.patches.leak = { cells: leak, title: L.title };
  res.patches.transfer = { take, slot, bypass, title: T.title, dir: sl.dir };
  return res;
}

module.exports = { build, addPatches, makeGrid, FACE_DIRS };
