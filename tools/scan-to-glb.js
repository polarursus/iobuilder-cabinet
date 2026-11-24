#!/usr/bin/env node
'use strict';

// Places a cleaned and decimated scan (binary STL from tools/scan-clean.py) by a fit matrix and
// writes it as a GLB with smooth normals, then records it in cad/models.json:
//   node tools/scan-to-glb.js <scan.stl> <fit.json> <cad-relative out.glb> "<source note>" [--key k]
//     [--split-y Y | --split-attr] [--colours #a,#b | --colour #c]
// fit.json holds { matrix: 4 x 4 row-major, scan frame to site frame, residual }, or such an
// entry under --key. With --split-y the triangles whose centroid lies above Y take the first
// colour, the others the second. With --split-attr the STL attribute of each triangle picks its
// colour (tools/scan-fill-face.js marks a rebuilt face with 1); each colour group is welded on
// its own, so its normals do not blend into the next group's.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const CAD = path.join(ROOT, 'cad');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const [src, fitFile, outRel, sourceNote] = args;
const fitAll = JSON.parse(fs.readFileSync(fitFile, 'utf8'));
const fit = opt('--key') ? fitAll[opt('--key')] : fitAll;
const M = fit.matrix;
const splitAttr = args.includes('--split-attr');
const splitY = opt('--split-y') === null ? null : Number(opt('--split-y'));
const colours = (opt('--colours') || opt('--colour') || '#cfd6dc').split(',');
const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const rgb = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));

const buf = fs.readFileSync(src);
const n = buf.readUInt32LE(80);
// weld identical positions (Blender writes shared vertices bit-identical), place each vertex
const key = new Map();
const pos = [];
const tri = new Uint32Array(3 * n);
const attrOf = (t) => (splitAttr ? Math.min(buf.readUInt16LE(84 + 50 * t + 48), colours.length - 1) : 0);
for (let t = 0; t < n; t++) {
  for (let k = 0; k < 3; k++) {
    const o = 84 + 50 * t + 12 + 12 * k;
    const x = buf.readFloatLE(o), y = buf.readFloatLE(o + 4), z = buf.readFloatLE(o + 8);
    const s = `${attrOf(t)}:${x},${y},${z}`;
    let i = key.get(s);
    if (i === undefined) {
      i = pos.length / 3;
      key.set(s, i);
      pos.push(M[0][0] * x + M[0][1] * y + M[0][2] * z + M[0][3], M[1][0] * x + M[1][1] * y + M[1][2] * z + M[1][3], M[2][0] * x + M[2][1] * y + M[2][2] * z + M[2][3]);
    }
    tri[3 * t + k] = i;
  }
}
const P = new Float32Array(pos);
const N = new Float32Array(P.length);
for (let t = 0; t < n; t++) {
  const [a, b, c] = [tri[3 * t], tri[3 * t + 1], tri[3 * t + 2]];
  const e1 = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]];
  const e2 = [P[3 * c] - P[3 * a], P[3 * c + 1] - P[3 * a + 1], P[3 * c + 2] - P[3 * a + 2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[3 * v + k] += cr[k];
}
for (let i = 0; i < N.length; i += 3) {
  const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
  N[i] /= l; N[i + 1] /= l; N[i + 2] /= l;
}
// primitives: one per colour group
const groups = colours.map(() => []);
for (let t = 0; t < n; t++) {
  let g = attrOf(t);
  if (splitY !== null && colours.length > 1) g = (P[3 * tri[3 * t] + 1] + P[3 * tri[3 * t + 1] + 1] + P[3 * tri[3 * t + 2] + 1]) / 3 > splitY ? 0 : 1;
  groups[g].push(tri[3 * t], tri[3 * t + 1], tri[3 * t + 2]);
}

const chunks = [];
let offset = 0;
const views = [];
const accessors = [];
const addView = (typed, target) => {
  const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  const pad = (4 - (b.length % 4)) % 4;
  views.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target });
  chunks.push(b, Buffer.alloc(pad));
  offset += b.length + pad;
  return views.length - 1;
};
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < P.length; i++) { min[i % 3] = Math.min(min[i % 3], P[i]); max[i % 3] = Math.max(max[i % 3], P[i]); }
accessors.push({ bufferView: addView(P, 34962), componentType: 5126, count: P.length / 3, type: 'VEC3', min, max });
accessors.push({ bufferView: addView(N, 34962), componentType: 5126, count: N.length / 3, type: 'VEC3' });
const primitives = [];
const materials = [];
groups.forEach((g, i) => {
  if (!g.length) return;
  accessors.push({ bufferView: addView(new Uint32Array(g), 34963), componentType: 5125, count: g.length, type: 'SCALAR' });
  materials.push({ name: `scan-${i}`, pbrMetallicRoughness: { baseColorFactor: [...rgb(colours[i]), 1], metallicFactor: 0, roughnessFactor: 0.6 }, doubleSided: true });
  primitives.push({ attributes: { POSITION: 0, NORMAL: 1 }, indices: accessors.length - 1, material: materials.length - 1 });
});
const name = path.basename(outRel, '.glb');
const gltf = { asset: { version: '2.0', generator: 'iobuilder-cabinet scan-to-glb' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }], meshes: [{ name, primitives }], materials, accessors, bufferViews: views, buffers: [{ byteLength: offset }] };
const json = Buffer.from(JSON.stringify(gltf));
const jsonChunk = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const bin = Buffer.concat(chunks);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0);
head.writeUInt32LE(2, 4);
head.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + bin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
const glb = Buffer.concat([head, ch(jsonChunk.length, 0x4e4f534a), jsonChunk, ch(bin.length, 0x004e4942), bin]);
const outAbs = path.join(CAD, outRel);
fs.mkdirSync(path.dirname(outAbs), { recursive: true });
fs.writeFileSync(outAbs, glb);

// index entry: the source is a note (the scan stays outside cad/), so tools/step-to-glb.js keeps it
const indexFile = path.join(CAD, 'models.json');
const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
index.files[outRel] = {
  source: sourceNote, hash: crypto.createHash('sha256').update(glb).digest('hex'), bytes: glb.length, triangles: n,
  min, max, fit: fit.residual
};
index.files = Object.fromEntries(Object.keys(index.files).sort().map((k) => [k, index.files[k]]));
fs.writeFileSync(indexFile, `${JSON.stringify(index, null, 1)}\n`);
console.log(`${outRel}: ${n} triangles, ${(glb.length / 1048576).toFixed(1)} MB, Y ${min[1].toFixed(1)}..${max[1].toFixed(1)}`);
