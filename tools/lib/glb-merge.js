'use strict';

// Merges every triangle primitive of a binary glTF into one primitive per material, with the
// node transforms baked in, so a viewer draws a few large meshes instead of tens of thousands of
// small ones (kicad-cli writes one primitive per track, pad and via). Keeps the material
// definitions (factors only; textures are dropped) and POSITION and NORMAL only. With
// --srgb-colours the base colour factors are taken as sRGB values and written linear, as glTF
// defines them: kicad-cli writes the BOARD's own sRGB colours (mask 20, 51, 36) straight into
// the factor, so every viewer showed the board washed out, while the component models' factors
// are already linear. --srgb-mesh=<regex> limits the conversion to the materials of the meshes
// whose names match (kicad-cli names the board's meshes <board>_copper, _pad, _soldermask, ...).
// --skip-node=<regex> leaves out every node whose name matches, with its children (a stand-in
// board, or parts of a vendor model that are not in the assembly). --set=<regex>=<json> sets
// the material of the matching meshes: { rgb: [r, g, b] sRGB 0..255, alpha, metallic,
// roughness } (an alpha of 1 makes it opaque); kicad-cli draws the silkscreen 90 % opaque, so a
// viewer sorts it under the mask and the white reads green, and it draws every pad as tin.
//   node tools/lib/glb-merge.js in.glb out.glb [--srgb-colours] [--srgb-mesh=^kf2_] [--skip-node=re]
//   require(...).merge(buffer, { srgbColours, srgbMesh: RegExp, skipNode: RegExp }) -> buffer

const fs = require('fs');

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const READERS = {
  5120: (b, o) => b.readInt8(o), 5121: (b, o) => b.readUInt8(o), 5122: (b, o) => b.readInt16LE(o),
  5123: (b, o) => b.readUInt16LE(o), 5125: (b, o) => b.readUInt32LE(o), 5126: (b, o) => b.readFloatLE(o)
};
const SIZES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function parse(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a binary glTF');
  let off = 12;
  let json = null;
  let bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
    else if (type === 0x004e4942) bin = data;
    off += 8 + len;
  }
  return { json, bin };
}

function readAccessor(g, bin, index) {
  const a = g.accessors[index];
  const view = g.bufferViews[a.bufferView];
  const n = COMPONENTS[a.type];
  const size = SIZES[a.componentType];
  const stride = view.byteStride || n * size;
  const base = (view.byteOffset || 0) + (a.byteOffset || 0);
  const read = READERS[a.componentType];
  const out = new Float64Array(a.count * n);
  for (let i = 0; i < a.count; i++) {
    for (let k = 0; k < n; k++) out[i * n + k] = read(bin, base + i * stride + k * size);
  }
  return out;
}

// Column-major 4 x 4 helpers.
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function local(node) {
  if (node.matrix) return node.matrix.slice();
  const [tx, ty, tz] = node.translation || [0, 0, 0];
  const [x, y, z, w] = node.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale || [1, 1, 1];
  const r = [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1
  ];
  for (let k = 0; k < 3; k++) { r[k] *= sx; r[4 + k] *= sy; r[8 + k] *= sz; }
  r[12] = tx; r[13] = ty; r[14] = tz;
  return r;
}
// Normal matrix: the inverse transpose of the upper 3 x 3 (up to a positive factor), as rows.
function normalMatrix(m) {
  const r = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]];
  const cof = (i, j) => {
    const [a, b] = [0, 1, 2].filter((k) => k !== i);
    const [c, d] = [0, 1, 2].filter((k) => k !== j);
    const v = r[a][c] * r[b][d] - r[a][d] * r[b][c];
    return (i + j) % 2 ? -v : v;
  };
  const det = r[0][0] * cof(0, 0) + r[0][1] * cof(0, 1) + r[0][2] * cof(0, 2);
  const sign = det < 0 ? -1 : 1;
  return [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => sign * cof(i, j)));
}

function merge(buf, opts) {
  const options = opts || {};
  const { json: g, bin } = parse(buf);
  const groups = new Map();
  const group = (mat) => {
    if (!groups.has(mat)) groups.set(mat, { pos: [], nor: [], idx: [], hasNormals: true });
    return groups.get(mat);
  };
  function visit(nodeIndex, parent) {
    const node = g.nodes[nodeIndex];
    if (options.skipNode && options.skipNode.test(node.name || '')) return;
    const m = multiply(parent, local(node));
    if (node.mesh !== undefined) {
      const nm = normalMatrix(m);
      g.meshes[node.mesh].primitives.forEach((p) => {
        if (p.mode !== undefined && p.mode !== 4) return;
        const pos = readAccessor(g, bin, p.attributes.POSITION);
        const nor = p.attributes.NORMAL !== undefined ? readAccessor(g, bin, p.attributes.NORMAL) : null;
        const idx = p.indices !== undefined ? readAccessor(g, bin, p.indices) : Float64Array.from({ length: pos.length / 3 }, (_, i) => i);
        const out = group(p.material === undefined ? -1 : p.material);
        const first = out.pos.length / 3;
        for (let v = 0; v < pos.length / 3; v++) {
          const x = pos[v * 3];
          const y = pos[v * 3 + 1];
          const z = pos[v * 3 + 2];
          out.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
          if (nor) {
            const nx = nor[v * 3];
            const ny = nor[v * 3 + 1];
            const nz = nor[v * 3 + 2];
            const ox = nm[0] * nx + nm[1] * ny + nm[2] * nz;
            const oy = nm[3] * nx + nm[4] * ny + nm[5] * nz;
            const oz = nm[6] * nx + nm[7] * ny + nm[8] * nz;
            const l = Math.hypot(ox, oy, oz) || 1;
            out.nor.push(ox / l, oy / l, oz / l);
          }
        }
        if (!nor) out.hasNormals = false;
        idx.forEach((i) => out.idx.push(first + i));
      });
    }
    (node.children || []).forEach((c) => visit(c, m));
  }
  const scene = g.scenes[g.scene || 0];
  scene.nodes.forEach((n) => visit(n, IDENTITY));
  // Materials whose colours are sRGB values: every one, or those of the matching meshes.
  let srgb = null;
  if (options.srgbColours) {
    srgb = new Set();
    g.meshes.forEach((mesh) => {
      if (options.srgbMesh && !options.srgbMesh.test(mesh.name || '')) return;
      mesh.primitives.forEach((p) => { if (p.material !== undefined) srgb.add(p.material); });
    });
  }
  // Material settings for the materials of the matching meshes.
  const sets = new Map();
  (options.set || []).forEach(({ re, value }) => {
    g.meshes.forEach((mesh) => {
      if (!re.test(mesh.name || '')) return;
      mesh.primitives.forEach((p) => { if (p.material !== undefined) sets.set(p.material, Object.assign({}, sets.get(p.material), value)); });
    });
  });
  return write([...groups.entries()], g.materials || [], srgb, sets);
}

// sRGB value to linear (the IEC 61966-2-1 curve).
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

function write(groups, materials, srgb, sets) {
  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];
  const add = (typed, target) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    chunks.push(bytes, Buffer.alloc(pad));
    offset += bytes.length + pad;
    return bufferViews.length - 1;
  };
  const usedMaterials = [];
  const primitives = groups.filter(([, gr]) => gr.idx.length).map(([mat, gr]) => {
    const pos = new Float32Array(gr.pos);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < pos.length; k++) {
      min[k % 3] = Math.min(min[k % 3], pos[k]);
      max[k % 3] = Math.max(max[k % 3], pos[k]);
    }
    const attributes = {};
    accessors.push({ bufferView: add(pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max });
    attributes.POSITION = accessors.length - 1;
    if (gr.hasNormals && gr.nor.length === gr.pos.length) {
      accessors.push({ bufferView: add(new Float32Array(gr.nor), 34962), componentType: 5126, count: gr.nor.length / 3, type: 'VEC3' });
      attributes.NORMAL = accessors.length - 1;
    }
    const idx = new Uint32Array(gr.idx);
    accessors.push({ bufferView: add(idx, 34963), componentType: 5125, count: idx.length, type: 'SCALAR' });
    const prim = { attributes, indices: accessors.length - 1 };
    if (mat >= 0) {
      const src = Object.assign({}, materials[mat]);
      if (src.pbrMetallicRoughness) {
        src.pbrMetallicRoughness = Object.assign({}, src.pbrMetallicRoughness);
        delete src.pbrMetallicRoughness.baseColorTexture;
        delete src.pbrMetallicRoughness.metallicRoughnessTexture;
        const f = src.pbrMetallicRoughness.baseColorFactor;
        if (srgb && srgb.has(mat) && Array.isArray(f)) src.pbrMetallicRoughness.baseColorFactor = [toLinear(f[0]), toLinear(f[1]), toLinear(f[2]), f[3] === undefined ? 1 : f[3]];
      }
      const v = sets && sets.get(mat);
      if (v) {
        const pbr = src.pbrMetallicRoughness = Object.assign({ baseColorFactor: [1, 1, 1, 1] }, src.pbrMetallicRoughness);
        const c = pbr.baseColorFactor.slice();
        if (v.rgb) [0, 1, 2].forEach((k) => { c[k] = toLinear(v.rgb[k] / 255); });
        if (v.alpha !== undefined) c[3] = v.alpha;
        pbr.baseColorFactor = c;
        if (v.metallic !== undefined) pbr.metallicFactor = v.metallic;
        if (v.roughness !== undefined) pbr.roughnessFactor = v.roughness;
        if (c[3] >= 1) delete src.alphaMode;
      }
      ['normalTexture', 'occlusionTexture', 'emissiveTexture'].forEach((k) => delete src[k]);
      usedMaterials.push(src);
      prim.material = usedMaterials.length - 1;
    }
    return prim;
  });
  const gltf = {
    asset: { version: '2.0', generator: 'iobuilder-cabinet glb-merge' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'merged' }],
    meshes: [{ name: 'merged', primitives }],
    materials: usedMaterials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }]
  };
  const jsonBuf = Buffer.from(JSON.stringify(gltf));
  const jsonChunk = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const binChunk = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
  const ch = (len, type) => {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(len, 0);
    b.writeUInt32LE(type, 4);
    return b;
  };
  return Buffer.concat([head, ch(jsonChunk.length, 0x4e4f534a), jsonChunk, ch(binChunk.length, 0x004e4942), binChunk]);
}

module.exports = { merge };

if (require.main === module) {
  const [src, dst] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const srgbColours = process.argv.includes('--srgb-colours');
  const meshArg = process.argv.find((a) => a.startsWith('--srgb-mesh='));
  const srgbMesh = meshArg ? new RegExp(meshArg.slice('--srgb-mesh='.length)) : null;
  const skipArg = process.argv.find((a) => a.startsWith('--skip-node='));
  const skipNode = skipArg ? new RegExp(skipArg.slice('--skip-node='.length)) : null;
  const set = process.argv.filter((a) => a.startsWith('--set=')).map((a) => {
    const body = a.slice('--set='.length);
    const at = body.indexOf('={');
    return { re: new RegExp(body.slice(0, at)), value: JSON.parse(body.slice(at + 1)) };
  });
  if (!src || !dst) {
    console.error('usage: node tools/lib/glb-merge.js in.glb out.glb');
    process.exit(2);
  }
  const before = parse(fs.readFileSync(src)).json;
  const out = merge(fs.readFileSync(src), { srgbColours, srgbMesh, skipNode, set });
  fs.writeFileSync(dst, out);
  const after = parse(out).json;
  const count = (j) => j.meshes.reduce((s, m) => s + m.primitives.length, 0);
  console.log(`${src}: ${count(before)} primitives -> ${count(after)}, ${(out.length / 1e6).toFixed(1)} MB`);
}
