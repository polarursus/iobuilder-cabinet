#!/usr/bin/env node
'use strict';

// Lists a GLB that was not converted from a STEP under cad/ (a manufacturer's glTF reduced by
// tools/glb-reduce.py, for example) in cad/models.json:
//   node tools/model-index.js <cad-relative file.glb> "<source note>" ['<extra JSON fields>']
// The entry carries the source note (not a path under cad/, so tools/step-to-glb.js keeps it
// while the .glb is there), the GLB's sha256 and size, its triangles and its extent in the
// model frame (node transforms applied), plus the extra fields.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CAD = path.resolve(__dirname, '..', 'cad');
const [rel, note, extraArg] = process.argv.slice(2);
const buf = fs.readFileSync(path.join(CAD, rel));
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString());
const binStart = 20 + jsonLen + 8;
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

function read(index) {
  const a = gltf.accessors[index];
  const view = gltf.bufferViews[a.bufferView];
  const T = TYPES[a.componentType];
  const k = COMPONENTS[a.type];
  const start = binStart + (view.byteOffset || 0) + (a.byteOffset || 0);
  const stride = view.byteStride || k * T.BYTES_PER_ELEMENT;
  const out = new T(a.count * k);
  for (let i = 0; i < a.count; i++) {
    const s = buf.slice(start + i * stride, start + i * stride + k * T.BYTES_PER_ELEMENT);
    out.set(new T(s.buffer.slice(s.byteOffset, s.byteOffset + s.length)), i * k);
  }
  return out;
}

// column-major 4 x 4 matrices
const multiply = (A, B) => {
  const C = new Array(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) C[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k];
  return C;
};
function local(node) {
  if (node.matrix) return node.matrix;
  const [tx, ty, tz] = node.translation || [0, 0, 0];
  const [x, y, z, w] = node.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale || [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1
  ];
}

const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
let triangles = 0;
function walk(index, parent) {
  const node = gltf.nodes[index];
  const M = multiply(parent, local(node));
  if (node.mesh !== undefined) {
    gltf.meshes[node.mesh].primitives.forEach((p) => {
      const P = read(p.attributes.POSITION);
      triangles += (p.indices !== undefined ? gltf.accessors[p.indices].count : P.length / 3) / 3;
      for (let i = 0; i < P.length; i += 3) {
        for (let r = 0; r < 3; r++) {
          const v = M[r] * P[i] + M[4 + r] * P[i + 1] + M[8 + r] * P[i + 2] + M[12 + r];
          min[r] = Math.min(min[r], v);
          max[r] = Math.max(max[r], v);
        }
      }
    });
  }
  (node.children || []).forEach((c) => walk(c, M));
}
gltf.scenes[gltf.scene || 0].nodes.forEach((n) => walk(n, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));

const indexFile = path.join(CAD, 'models.json');
const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
index.files[rel] = Object.assign({
  source: note, hash: crypto.createHash('sha256').update(buf).digest('hex'), bytes: buf.length, triangles, min, max
}, extraArg ? JSON.parse(extraArg) : {});
index.files = Object.fromEntries(Object.keys(index.files).sort().map((k) => [k, index.files[k]]));
fs.writeFileSync(indexFile, `${JSON.stringify(index, null, 1)}\n`);
console.log(`${rel}: ${triangles} triangles, ${(buf.length / 1048576).toFixed(1)} MB, extent ${max.map((v, i) => (v - min[i]).toFixed(1)).join(' x ')} mm`);
