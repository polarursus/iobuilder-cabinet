#!/usr/bin/env node
'use strict';

// Moves a placed scan GLB to a new placement without cleaning the scan again: the fit.json entry
// --from placed it, the entry --to places it now, so every vertex goes through
// to * inverse(from) (both rigid, 4 x 4 row-major, scan frame to site frame). Normals turn with
// the rotation part. The cad/models.json entry keeps its source and takes the new hash, size,
// bounds, the residual of the new fit and the note.
//   node tools/glb-move.js <cad-relative .glb> <fit.json> --from <key> --to <key> "<source note>"

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const CAD = path.join(ROOT, 'cad');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const [glbRel, fitFile] = args;
const note = args[args.length - 1];
const fits = JSON.parse(fs.readFileSync(fitFile, 'utf8'));
const from = fits[opt('--from')];
const to = fits[opt('--to')];
if (!from || !to) throw new Error('--from and --to must name entries of the fit file');

const mul = (A, B) => A.map((r) => [0, 1, 2, 3].map((c) => r.reduce((s, v, k) => s + v * B[k][c], 0)));
const invRigid = (M) => {
  const R = [0, 1, 2].map((r) => [0, 1, 2].map((c) => M[c][r]));
  const t = [0, 1, 2].map((r) => -(R[r][0] * M[0][3] + R[r][1] * M[1][3] + R[r][2] * M[2][3]));
  return [[...R[0], t[0]], [...R[1], t[1]], [...R[2], t[2]], [0, 0, 0, 1]];
};
const D = mul(to.matrix, invRigid(from.matrix));

const file = path.join(CAD, glbRel);
const glb = fs.readFileSync(file);
const jsonLen = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.toString('utf8', 20, 20 + jsonLen).trim());
const binStart = 20 + jsonLen + 8;
const bin = Buffer.from(glb.subarray(binStart));
const moved = new Set();
gltf.meshes.forEach((m) => m.primitives.forEach((pr) => {
  [['POSITION', 1], ['NORMAL', 0]].forEach(([attr, w]) => {
    const ai = pr.attributes[attr];
    if (ai === undefined || moved.has(ai)) return;
    moved.add(ai);
    const acc = gltf.accessors[ai];
    const view = gltf.bufferViews[acc.bufferView];
    const off = (view.byteOffset || 0) + (acc.byteOffset || 0);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < acc.count; i++) {
      const o = off + 12 * i;
      const v = [bin.readFloatLE(o), bin.readFloatLE(o + 4), bin.readFloatLE(o + 8)];
      const p = [0, 1, 2].map((r) => D[r][0] * v[0] + D[r][1] * v[1] + D[r][2] * v[2] + w * D[r][3]);
      p.forEach((x, k) => { bin.writeFloatLE(x, o + 4 * k); min[k] = Math.min(min[k], x); max[k] = Math.max(max[k], x); });
    }
    if (attr === 'POSITION') { acc.min = min; acc.max = max; }
  });
}));
const pos = [...moved].map((i) => gltf.accessors[i]).filter((a) => a.min);
const min = [0, 1, 2].map((k) => Math.min(...pos.map((a) => a.min[k])));
const max = [0, 1, 2].map((k) => Math.max(...pos.map((a) => a.max[k])));

const json = Buffer.from(JSON.stringify(gltf));
const jsonChunk = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0);
head.writeUInt32LE(2, 4);
head.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + bin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
const out = Buffer.concat([head, ch(jsonChunk.length, 0x4e4f534a), jsonChunk, ch(bin.length, 0x004e4942), bin]);
fs.writeFileSync(file, out);

const indexFile = path.join(CAD, 'models.json');
const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
const entry = index.files[glbRel] || {};
index.files[glbRel] = Object.assign(entry, {
  source: note, hash: crypto.createHash('sha256').update(out).digest('hex'), bytes: out.length, min, max, fit: to.residual
});
fs.writeFileSync(indexFile, `${JSON.stringify(index, null, 1)}\n`);
console.log(`${glbRel}: moved, Y ${min[1].toFixed(1)}..${max[1].toFixed(1)}`);
