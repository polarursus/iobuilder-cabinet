// Meshes of a sampled field (negative inside) by surface nets: one vertex per cell the surface
// crosses (the mean of its edge crossings), one quad per crossed grid edge. Closed and
// consistently wound for a field that is positive on the grid's border. Writers for binary STL
// and binary glTF (GLB, one coloured primitive, per-vertex normals).
//   surfaceNets(values, grid) -> { positions: Float32Array, indices: Uint32Array }
//   grid: { nx, ny, nz, h, origin } with the values at origin + (i, j, k) * h
'use strict';

const fs = require('fs');
const path = require('path');

function surfaceNets(F, grid) {
  const { nx, ny, nz, h, origin } = grid;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const cx = nx - 1;
  const cy = ny - 1;
  const cell = (i, j, k) => i + cx * (j + cy * k);
  const vid = new Int32Array(cx * cy * (nz - 1)).fill(-1);
  const pos = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = F[at(i + corners[c][0], j + corners[c][1], k + corners[c][2])];
      if (v[c] < 0) neg++;
    }
    if (neg === 0 || neg === 8) continue;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let n = 0;
    for (const [a, b] of edges) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += corners[a][0] + (corners[b][0] - corners[a][0]) * t;
      sy += corners[a][1] + (corners[b][1] - corners[a][1]) * t;
      sz += corners[a][2] + (corners[b][2] - corners[a][2]) * t;
      n++;
    }
    vid[cell(i, j, k)] = pos.length / 3;
    pos.push(origin[0] + (i + sx / n) * h, origin[1] + (j + sy / n) * h, origin[2] + (k + sz / n) * h);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const f0 = F[at(i, j, k)] < 0;
    // Edge along +x: the four cells round it in the (y, z) plane, counter-clockwise about +x.
    if (i + 1 < nx && j > 0 && k > 0 && j < ny - 1 && k < nz - 1 && f0 !== (F[at(i + 1, j, k)] < 0)) {
      quad(vid[cell(i, j - 1, k - 1)], vid[cell(i, j, k - 1)], vid[cell(i, j, k)], vid[cell(i, j - 1, k)], !f0);
    }
    if (j + 1 < ny && i > 0 && k > 0 && i < nx - 1 && k < nz - 1 && f0 !== (F[at(i, j + 1, k)] < 0)) {
      quad(vid[cell(i - 1, j, k - 1)], vid[cell(i - 1, j, k)], vid[cell(i, j, k)], vid[cell(i, j, k - 1)], !f0);
    }
    if (k + 1 < nz && i > 0 && j > 0 && i < nx - 1 && j < ny - 1 && f0 !== (F[at(i, j, k + 1)] < 0)) {
      quad(vid[cell(i - 1, j - 1, k)], vid[cell(i, j - 1, k)], vid[cell(i, j, k)], vid[cell(i - 1, j, k)], !f0);
    }
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
}

// The mesh without its loose bits: connected parts (by shared vertices) smaller than minVol
// mm3 are dropped (slivers a cut plane leaves beside a thin wall). Returns the mesh and the
// volumes it dropped.
function dropSmall(m, minVol) {
  const n = m.positions.length / 3;
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const I = m.indices;
  for (let t = 0; t < I.length; t += 3) {
    const r0 = find(I[t]);
    [I[t + 1], I[t + 2]].forEach((v) => { const r = find(v); if (r !== r0) parent[r] = r0; });
  }
  const vol = new Map();
  const P = m.positions;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const v = (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
    const r = find(I[t]);
    vol.set(r, (vol.get(r) || 0) + v);
  }
  const dropped = [...vol].filter(([, v]) => Math.abs(v) < minVol).map(([, v]) => Math.abs(v));
  if (!dropped.length) return { mesh: m, dropped };
  const keep = [];
  for (let t = 0; t < I.length; t += 3) if (Math.abs(vol.get(find(I[t]))) >= minVol) keep.push(I[t], I[t + 1], I[t + 2]);
  return { mesh: { positions: m.positions, indices: Uint32Array.from(keep) }, dropped };
}

function volume(m) {
  const P = m.positions;
  let v = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = 3 * m.indices[t];
    const b = 3 * m.indices[t + 1];
    const c = 3 * m.indices[t + 2];
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return v / 6;
}

function faceNormal(P, a, b, c) {
  const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
  const w = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
}

function writeStl(m, file) {
  const n = m.indices.length / 3;
  const b = Buffer.alloc(84 + 50 * n);
  b.write('iobuilder-cabinet fitgen', 0, 'ascii');
  b.writeUInt32LE(n, 80);
  const P = m.positions;
  for (let t = 0; t < n; t++) {
    const ids = [3 * m.indices[3 * t], 3 * m.indices[3 * t + 1], 3 * m.indices[3 * t + 2]];
    const nv = faceNormal(P, ...ids);
    const l = Math.hypot(...nv) || 1;
    const o = 84 + 50 * t;
    nv.forEach((x, j) => b.writeFloatLE(x / l, o + 4 * j));
    ids.forEach((a, q) => { for (let j = 0; j < 3; j++) b.writeFloatLE(P[a + j], o + 12 + 12 * q + 4 * j); });
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, b);
}

const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

function writeGlb(m, file, colour, name) {
  const P = m.positions;
  const N = new Float32Array(P.length);
  for (let t = 0; t < m.indices.length; t += 3) {
    const ids = [3 * m.indices[t], 3 * m.indices[t + 1], 3 * m.indices[t + 2]];
    const nv = faceNormal(P, ...ids);
    ids.forEach((a) => { for (let j = 0; j < 3; j++) N[a + j] += nv[j]; });
  }
  for (let a = 0; a < N.length; a += 3) {
    const l = Math.hypot(N[a], N[a + 1], N[a + 2]) || 1;
    N[a] /= l; N[a + 1] /= l; N[a + 2] /= l;
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let a = 0; a < P.length; a++) { min[a % 3] = Math.min(min[a % 3], P[a]); max[a % 3] = Math.max(max[a % 3], P[a]); }
  const parts = [P, N, m.indices].map((ta) => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength));
  let offset = 0;
  const views = parts.map((b, i) => { const v = { buffer: 0, byteOffset: offset, byteLength: b.length, target: i < 2 ? 34962 : 34963 }; offset += b.length + ((4 - (b.length % 4)) % 4); return v; });
  const rgb = [1, 3, 5].map((i) => lin(parseInt(colour.slice(i, i + 2), 16) / 255));
  const gltf = {
    asset: { version: '2.0', generator: 'iobuilder-cabinet fitgen' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ name: colour, pbrMetallicRoughness: { baseColorFactor: [...rgb, 1], metallicFactor: 0, roughnessFactor: 0.6 } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: P.length / 3, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: N.length / 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5125, count: m.indices.length, type: 'SCALAR' }
    ],
    bufferViews: views, buffers: [{ byteLength: offset }]
  };
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonChunk = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(parts.flatMap((b) => [b, Buffer.alloc((4 - (b.length % 4)) % 4)]));
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + bin.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([head, ch(jsonChunk.length, 0x4e4f534a), jsonChunk, ch(bin.length, 0x004e4942), bin]));
}

module.exports = { surfaceNets, dropSmall, volume, writeStl, writeGlb };
