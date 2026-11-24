// Solid voxels of a converted CAD model (binary glTF from tools/step-to-glb.js) on a regular
// grid: the triangles are sampled at a third of the cell size and every cell holding a sample
// is surface; the cells reachable from the margin of the part's box without crossing the
// surface are outside; all the others are solid. Overlapping bodies and open seams smaller
// than a cell do not matter. Positions are in the model's frame (mm), moved up by lift.
// A scan with openings larger than a cell (an unscanned lens front, part of a barrel) floods
// inside; opts.slices (0, 1 or 2: an axis) floods each layer across that axis from its own
// border instead, so a body whose every cross-section is closed comes out solid.
//   cells(file, grid, lift, opts) -> Int32Array of flat cell indices (i + nx * (j + ny * k))
//   grid: { nx, ny, nz, h, origin: [x0, y0, z0] }
'use strict';

const fs = require('fs');

function readGlb(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a binary glTF`);
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.slice(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = b.slice(binStart, binStart + b.readUInt32LE(20 + jsonLen));
  return { json, bin };
}

function accessor(g, idx) {
  const a = g.json.accessors[idx];
  const v = g.json.bufferViews[a.bufferView];
  const off = (v.byteOffset || 0) + (a.byteOffset || 0);
  const comps = { SCALAR: 1, VEC3: 3 }[a.type];
  const count = a.count * comps;
  const buf = g.bin.buffer.slice(g.bin.byteOffset + off, g.bin.byteOffset + off + count * ({ 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType]));
  if (a.componentType === 5126) return new Float32Array(buf);
  if (a.componentType === 5125) return new Uint32Array(buf);
  if (a.componentType === 5123) return new Uint16Array(buf);
  return new Uint8Array(buf);
}

// Triangles of every mesh of the scene nodes; a node translation is applied (the converter
// writes none, models from elsewhere may).
function triangles(file) {
  const g = readGlb(file);
  const out = [];
  (g.json.nodes || []).forEach((node) => {
    if (node.mesh === undefined) return;
    if (node.matrix || node.rotation || node.scale) throw new Error(`${file}: node transforms other than translation are not supported`);
    const t = node.translation || [0, 0, 0];
    g.json.meshes[node.mesh].primitives.forEach((p) => {
      const pos = accessor(g, p.attributes.POSITION);
      const idx = p.indices === undefined ? null : accessor(g, p.indices);
      const n = idx ? idx.length : pos.length / 3;
      for (let i = 0; i + 2 < n; i += 3) {
        const tri = [0, 1, 2].map((q) => {
          const v = idx ? idx[i + q] : i + q;
          return [pos[3 * v] + t[0], pos[3 * v + 1] + t[1], pos[3 * v + 2] + t[2]];
        });
        out.push(tri);
      }
    });
  });
  return out;
}

function cells(file, grid, lift, opts) {
  const tris = triangles(file);
  const dy = lift || 0;
  const { nx, ny, nz, h, origin } = grid;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  tris.forEach((t) => t.forEach((p) => {
    p[1] += dy;
    for (let k = 0; k < 3; k++) {
      if (p[k] < min[k]) min[k] = p[k];
      if (p[k] > max[k]) max[k] = p[k];
    }
  }));
  const dims = [nx, ny, nz];
  const lo = [0, 1, 2].map((k) => Math.max(0, Math.floor((min[k] - origin[k]) / h) - 1));
  const hi = [0, 1, 2].map((k) => Math.min(dims[k] - 1, Math.floor((max[k] - origin[k]) / h) + 1));
  const L = [0, 1, 2].map((k) => hi[k] - lo[k] + 1);
  if (L.some((v) => v <= 0)) return new Int32Array(0);
  const mark = new Uint8Array(L[0] * L[1] * L[2]);
  const at = (i, j, k) => i + L[0] * (j + L[1] * k);
  const put = (p) => {
    const i = Math.floor((p[0] - origin[0]) / h) - lo[0];
    const j = Math.floor((p[1] - origin[1]) / h) - lo[1];
    const k = Math.floor((p[2] - origin[2]) / h) - lo[2];
    if (i >= 0 && j >= 0 && k >= 0 && i < L[0] && j < L[1] && k < L[2]) mark[at(i, j, k)] = 1;
  };
  const step = h / 3;
  tris.forEach(([a, b, c]) => {
    const e = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
    const n = Math.max(1, Math.ceil(e / step));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; i + j <= n; j++) {
        const u = i / n;
        const v = j / n;
        const w = 1 - u - v;
        put([w * a[0] + u * b[0] + v * c[0], w * a[1] + u * b[1] + v * c[1], w * a[2] + u * b[2] + v * c[2]]);
      }
    }
  });
  // Outside: flood from the margin through cells without surface (6-connected), or with
  // opts.slices only within each layer across that axis (4-connected, from the layer's border).
  const queue = new Int32Array(mark.length);
  let qh = 0;
  let qt = 0;
  const seed = (i, j, k) => {
    const c = at(i, j, k);
    if (mark[c] === 0) {
      mark[c] = 2;
      queue[qt++] = c;
    }
  };
  const axis = opts && [0, 1, 2].includes(opts.slices) ? opts.slices : -1;
  const edge = (i, j, k) => [i, j, k].some((v, a) => a !== axis && (v === 0 || v === L[a] - 1));
  for (let k = 0; k < L[2]; k++) for (let j = 0; j < L[1]; j++) for (let i = 0; i < L[0]; i++) {
    if (edge(i, j, k)) seed(i, j, k);
  }
  const sx = 1;
  const sy = L[0];
  const sz = L[0] * L[1];
  while (qh < qt) {
    const c = queue[qh++];
    const i = c % L[0];
    const j = Math.floor(c / L[0]) % L[1];
    const k = Math.floor(c / sz);
    if (axis !== 0 && i > 0 && mark[c - sx] === 0) { mark[c - sx] = 2; queue[qt++] = c - sx; }
    if (axis !== 0 && i < L[0] - 1 && mark[c + sx] === 0) { mark[c + sx] = 2; queue[qt++] = c + sx; }
    if (axis !== 1 && j > 0 && mark[c - sy] === 0) { mark[c - sy] = 2; queue[qt++] = c - sy; }
    if (axis !== 1 && j < L[1] - 1 && mark[c + sy] === 0) { mark[c + sy] = 2; queue[qt++] = c + sy; }
    if (axis !== 2 && k > 0 && mark[c - sz] === 0) { mark[c - sz] = 2; queue[qt++] = c - sz; }
    if (axis !== 2 && k < L[2] - 1 && mark[c + sz] === 0) { mark[c + sz] = 2; queue[qt++] = c + sz; }
  }
  const out = [];
  for (let k = 0; k < L[2]; k++) for (let j = 0; j < L[1]; j++) for (let i = 0; i < L[0]; i++) {
    if (mark[at(i, j, k)] !== 2) out.push((i + lo[0]) + nx * ((j + lo[1]) + ny * (k + lo[2])));
  }
  return Int32Array.from(out);
}

module.exports = { cells, triangles };
