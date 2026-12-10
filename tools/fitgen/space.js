// Free space for ducts in an assembly where one group of parts turns about the Y axis against
// the other (a camera head on a fixed tower). Two frames: 'stationary' and 'rotating'. In its own
// frame a part stands still; the parts of the other frame sweep through it over the travel
// (+-travelDeg about Y). A duct of a frame may touch the parts of its own frame and keeps a
// clearance to the swept parts of the other.
//   grid: { nx, ny, nz, h, origin: [x0, y0, z0] }, flat index i + nx * (j + ny * k), mm.
//   occ:  { stationary: Uint8Array, rotating: Uint8Array } solid cells (1) on that grid.
//   envelope: { stationary: [{ y0, y1, rMax, phi? }], rotating: [...] } the bore each frame's ducts
//             stay in; seeds: { stationary: [[x, y, z]], rotating: [...] } points of the air
//             spaces a duct may use (a flood from them, so cavities without access stay out).
// The rotating parts are swept on a cylindrical grid (dr = h, dphi = cylDeg) by a dilation along
// phi; distances are exact Euclidean on the Cartesian grid (Felzenszwalb-Huttenlocher), in mm,
// capped at 255.
'use strict';

const fs = require('fs');
const path = require('path');

const FRAMES = ['stationary', 'rotating'];
const D2R = Math.PI / 180;

function cylGrid(grid, cylDeg) {
  const rMax = Math.hypot(Math.max(Math.abs(grid.origin[0]), Math.abs(grid.origin[0] + grid.nx * grid.h)), Math.max(Math.abs(grid.origin[2]), Math.abs(grid.origin[2] + grid.nz * grid.h)));
  const dr = grid.h;
  return { dr, nr: Math.ceil(rMax / dr) + 1, nphi: Math.round(360 / cylDeg), dphi: cylDeg };
}

// Every cylindrical cell an occupied Cartesian cell overlaps (its xz square by its corners).
function cylFromCart(occ, grid, cyl) {
  const { nx, ny, nz, h, origin } = grid;
  const out = new Uint8Array(cyl.nr * cyl.nphi * ny);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const x0 = origin[0] + i * h;
      const z0 = origin[2] + k * h;
      const cx = [x0, x0 + h, x0, x0 + h];
      const cz = [z0, z0, z0 + h, z0 + h];
      const rs = cx.map((x, c) => Math.hypot(x, cz[c]));
      let r0 = Math.min(...rs);
      const r1 = Math.max(...rs);
      if (x0 <= 0 && x0 + h >= 0 && z0 <= 0 && z0 + h >= 0) r0 = 0;
      const phis = cx.map((x, c) => (Math.atan2(x, cz[c]) / D2R + 360) % 360);
      let p0 = Math.min(...phis);
      let p1 = Math.max(...phis);
      if (p1 - p0 > 180) {
        const wrapped = phis.map((p) => (p > 180 ? p - 360 : p));
        p0 = Math.min(...wrapped);
        p1 = Math.max(...wrapped);
      }
      if (r0 === 0) { p0 = 0; p1 = 360 - 1e-9; }
      const ir0 = Math.floor(r0 / cyl.dr);
      const ir1 = Math.min(cyl.nr - 1, Math.floor(r1 / cyl.dr));
      const ip0 = Math.floor(p0 / cyl.dphi);
      const ip1 = Math.floor(p1 / cyl.dphi);
      for (let j = 0; j < ny; j++) {
        if (!occ[i + nx * (j + ny * k)]) continue;
        for (let ir = ir0; ir <= ir1; ir++) {
          const row = (j * cyl.nr + ir) * cyl.nphi;
          for (let ip = ip0; ip <= ip1; ip++) out[row + ((ip % cyl.nphi) + cyl.nphi) % cyl.nphi] = 1;
        }
      }
    }
  }
  return out;
}

// Dilation along phi by +-halfDeg (circular), per (y, r) row, with a prefix count.
function sweepPhi(cylOcc, cyl, ny, halfDeg) {
  const n = cyl.nphi;
  const w = Math.ceil(halfDeg / cyl.dphi);
  const out = new Uint8Array(cylOcc.length);
  const pre = new Int32Array(3 * n + 1);
  for (let row = 0; row < ny * cyl.nr; row++) {
    const base = row * n;
    let any = 0;
    for (let p = 0; p < n; p++) any |= cylOcc[base + p];
    if (!any) continue;
    for (let p = 0; p < 3 * n; p++) pre[p + 1] = pre[p] + cylOcc[base + (p % n)];
    for (let p = 0; p < n; p++) {
      const c = p + n;
      if (pre[c + w + 1] - pre[c - w] > 0) out[base + p] = 1;
    }
  }
  return out;
}

function cartFromCyl(cylOcc, cyl, grid) {
  const { nx, ny, nz, h, origin } = grid;
  const out = new Uint8Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + (k + 0.5) * h;
    for (let i = 0; i < nx; i++) {
      const x = origin[0] + (i + 0.5) * h;
      const ir = Math.floor(Math.hypot(x, z) / cyl.dr);
      if (ir >= cyl.nr) continue;
      const ip = Math.floor(((Math.atan2(x, z) / D2R + 360) % 360) / cyl.dphi) % cyl.nphi;
      for (let j = 0; j < ny; j++) {
        if (cylOcc[(j * cyl.nr + ir) * cyl.nphi + ip]) out[i + nx * (j + ny * k)] = 1;
      }
    }
  }
  return out;
}

// 1-D squared distance transform (Felzenszwalb-Huttenlocher) of f into d, length n.
function dt1(f, d, n, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

// Distance in mm from every cell centre to the nearest solid cell centre (0 inside), capped.
function edt(occ, grid, cap) {
  const { nx, ny, nz, h } = grid;
  const INF = 1e20;
  const g = new Float32Array(occ.length);
  for (let c = 0; c < occ.length; c++) g[c] = occ[c] ? 0 : INF;
  const n = Math.max(nx, ny, nz);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const zz = new Float64Array(n + 1);
  const pass = (len, stride, starts) => {
    for (const s of starts) {
      for (let q = 0; q < len; q++) f[q] = g[s + q * stride];
      dt1(f, d, len, v, zz);
      for (let q = 0; q < len; q++) g[s + q * stride] = d[q];
    }
  };
  const startsX = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) startsX.push(nx * (j + ny * k));
  pass(nx, 1, startsX);
  const startsY = [];
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) startsY.push(i + nx * ny * k);
  pass(ny, nx, startsY);
  const startsZ = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) startsZ.push(i + nx * j);
  pass(nz, nx * ny, startsZ);
  const out = new Uint8Array(occ.length);
  const top = cap || 255;
  for (let c = 0; c < occ.length; c++) out[c] = Math.min(top, Math.floor(Math.sqrt(g[c]) * h));
  return out;
}

// Cells reachable from the seeds through passable cells (6-connected).
function flood(passable, grid, seeds) {
  const { nx, ny, nz, h, origin } = grid;
  const seen = new Uint8Array(passable.length);
  const queue = new Int32Array(passable.length);
  let qh = 0;
  let qt = 0;
  for (const p of seeds) {
    const i = Math.floor((p[0] - origin[0]) / h);
    const j = Math.floor((p[1] - origin[1]) / h);
    const k = Math.floor((p[2] - origin[2]) / h);
    const c = i + nx * (j + ny * k);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz || !passable[c]) throw new Error(`seed ${p.join(',')} is not in free space`);
    if (!seen[c]) { seen[c] = 1; queue[qt++] = c; }
  }
  const sy = nx;
  const sz = nx * ny;
  while (qh < qt) {
    const c = queue[qh++];
    const i = c % nx;
    const j = Math.floor(c / nx) % ny;
    const k = Math.floor(c / sz);
    const nb = [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, j > 0 ? c - sy : -1, j < ny - 1 ? c + sy : -1, k > 0 ? c - sz : -1, k < nz - 1 ? c + sz : -1];
    for (const m of nb) {
      if (m >= 0 && !seen[m] && passable[m]) { seen[m] = 1; queue[qt++] = m; }
    }
  }
  return seen;
}

// A band may hold only a sector: phi [from, to] in degrees (phi 0 = +z, 90 = +x).
function inEnvelope(bands, r, y, phi) {
  return bands.some((b) => y >= b.y0 && y <= b.y1 && r <= b.rMax && (!b.phi || ((phi - b.phi[0]) % 360 + 360) % 360 <= ((b.phi[1] - b.phi[0]) % 360 + 360) % 360));
}

class Space {
  constructor(grid, fields, meta) {
    this.grid = grid;
    this.fields = fields;
    this.meta = meta || {};
  }

  index(x, y, z) {
    const { nx, ny, nz, h, origin } = this.grid;
    const i = Math.floor((x - origin[0]) / h);
    const j = Math.floor((y - origin[1]) / h);
    const k = Math.floor((z - origin[2]) / h);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
    return i + nx * (j + ny * k);
  }

  // Distances (mm) at a point: to the own frame's parts and to the other frame's swept parts;
  // inside: the point lies in the frame's reachable air space.
  dist(frame, x, y, z) {
    const c = this.index(x, y, z);
    const F = this.fields[frame];
    if (c < 0) return { same: 0, other: 0, inside: false };
    return { same: F.same[c], other: F.other[c], inside: F.inside[c] === 1 };
  }

  free(frame, x, y, z, clearance) {
    const d = this.dist(frame, x, y, z);
    return d.inside && d.same > 0 && d.other >= (clearance === undefined ? this.meta.clearance || 0 : clearance);
  }

  save(dir) {
    fs.mkdirSync(dir, { recursive: true });
    const names = [];
    FRAMES.forEach((f) => ['same', 'other', 'inside'].forEach((k) => {
      const name = `${f}-${k}.bin`;
      fs.writeFileSync(path.join(dir, name), Buffer.from(this.fields[f][k].buffer, this.fields[f][k].byteOffset, this.fields[f][k].byteLength));
      names.push(name);
    }));
    fs.writeFileSync(path.join(dir, 'space.json'), JSON.stringify({ grid: this.grid, meta: this.meta, files: names }, null, 1));
  }

  static load(dir) {
    const desc = JSON.parse(fs.readFileSync(path.join(dir, 'space.json'), 'utf8'));
    const fields = {};
    FRAMES.forEach((f) => {
      fields[f] = {};
      ['same', 'other', 'inside'].forEach((k) => {
        fields[f][k] = new Uint8Array(fs.readFileSync(path.join(dir, `${f}-${k}.bin`)));
      });
    });
    return new Space(desc.grid, fields, desc.meta);
  }
}

// opts: { grid, occ, travelDeg, envelope, seeds, clearance, cylDeg (default 0.5) }
function buildSpace(opts) {
  const { grid, occ } = opts;
  const cyl = cylGrid(grid, opts.cylDeg || 0.5);
  const swept = {};
  FRAMES.forEach((f) => {
    swept[f] = cartFromCyl(sweepPhi(cylFromCart(occ[f], grid, cyl), cyl, grid.ny, opts.travelDeg), cyl, grid);
  });
  const fields = {};
  const { nx, ny, nz, h, origin } = grid;
  FRAMES.forEach((f) => {
    const other = f === 'stationary' ? 'rotating' : 'stationary';
    const same = edt(occ[f], grid);
    const oth = edt(swept[other], grid);
    const passable = new Uint8Array(occ[f].length);
    for (let k = 0; k < nz; k++) {
      const z = origin[2] + (k + 0.5) * h;
      for (let i = 0; i < nx; i++) {
        const x = origin[0] + (i + 0.5) * h;
        const r = Math.hypot(x, z);
        const phi = (Math.atan2(x, z) / D2R + 360) % 360;
        for (let j = 0; j < ny; j++) {
          const c = i + nx * (j + ny * k);
          if (same[c] > 0 && oth[c] > 0 && inEnvelope(opts.envelope[f], r, origin[1] + (j + 0.5) * h, phi)) passable[c] = 1;
        }
      }
    }
    fields[f] = { same, other: oth, inside: flood(passable, grid, opts.seeds[f]) };
  });
  return new Space(grid, fields, { travelDeg: opts.travelDeg, clearance: opts.clearance || 0, cylDeg: cyl.dphi });
}

module.exports = { buildSpace, Space, cylGrid, cylFromCart, sweepPhi, cartFromCyl, edt, flood, FRAMES };
