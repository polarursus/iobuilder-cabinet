#!/usr/bin/env node
'use strict';

// Converts every STEP / IGES file under cad/ into a binary glTF (.glb) next to it and writes
// cad/models.json, the index the 3D view reads. A STEP that a split.json claims is cut into one
// model per part instead (tools/step-split.js). A file is converted again only when its
// content, its split or the tessellation settings change; a model whose source is not in cad/
// keeps its entry while its .glb is there. Usage: node tools/step-to-glb.js [--force]

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const split = require('./step-split.js');

const ROOT = path.resolve(__dirname, '..');
const CAD = path.join(ROOT, 'cad');
const INDEX = path.join(CAD, 'models.json');
const OCCT = path.join(ROOT, 'vendor', 'occt-import-js-0.0.23', 'occt-import-js.js');
// Chord error 0.2 % of the model size and 0.5 rad between facets: smooth enough at cabinet
// scale and keeps the largest model (the drive) at a few MB.
const PARAMS = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.002, angularDeflection: 0.5 };
const SETTINGS = JSON.stringify({ format: 1, PARAMS });
const DEFAULT_COLOR = [0.72, 0.74, 0.77];
const SOURCE = /\.(stp|step|igs|iges)$/i;

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function findSources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return findSources(p);
    return e.isFile() && SOURCE.test(e.name) ? [p] : [];
  });
}

// Triangles grouped by colour: brep face colour, else mesh colour, else neutral grey.
function colourGroups(meshes) {
  const groups = new Map();
  meshes.forEach((mesh) => {
    const pos = mesh.attributes.position.array;
    const nor = mesh.attributes.normal ? mesh.attributes.normal.array : null;
    const idx = mesh.index.array;
    const faceColour = new Array(idx.length / 3).fill(null);
    (mesh.brep_faces || []).forEach((f) => {
      if (f.color) for (let t = f.first; t <= f.last; t++) faceColour[t] = f.color;
    });
    for (let t = 0; t < idx.length / 3; t++) {
      const c = faceColour[t] || mesh.color || DEFAULT_COLOR;
      const key = c.map((v) => Math.round(v * 255)).join(',');
      if (!groups.has(key)) groups.set(key, { colour: c, pos: [], nor: [], idx: [], map: null });
      const g = groups.get(key);
      if (g.mesh !== mesh) {
        g.mesh = mesh;
        g.map = new Map();
      }
      for (let k = 0; k < 3; k++) {
        const v = idx[t * 3 + k];
        let n = g.map.get(v);
        if (n === undefined) {
          n = g.pos.length / 3;
          g.map.set(v, n);
          g.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          if (nor) g.nor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
        }
        g.idx.push(n);
      }
    }
  });
  return [...groups.values()].map((g) => ({ colour: g.colour, pos: g.pos, nor: g.nor.length === g.pos.length ? g.nor : null, idx: g.idx }));
}

// Minimal glTF 2.0 binary writer: one mesh, one primitive per colour.
function writeGlb(groups, name) {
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
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const primitives = groups.map((g, i) => {
    const pos = new Float32Array(g.pos);
    const gmin = [Infinity, Infinity, Infinity];
    const gmax = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < pos.length; k++) {
      gmin[k % 3] = Math.min(gmin[k % 3], pos[k]);
      gmax[k % 3] = Math.max(gmax[k % 3], pos[k]);
    }
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], gmin[k]);
      max[k] = Math.max(max[k], gmax[k]);
    }
    const attributes = {};
    accessors.push({ bufferView: add(pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min: gmin, max: gmax });
    attributes.POSITION = accessors.length - 1;
    if (g.nor) {
      accessors.push({ bufferView: add(new Float32Array(g.nor), 34962), componentType: 5126, count: g.nor.length / 3, type: 'VEC3' });
      attributes.NORMAL = accessors.length - 1;
    }
    const wide = pos.length / 3 > 65535;
    const idx = wide ? new Uint32Array(g.idx) : new Uint16Array(g.idx);
    accessors.push({ bufferView: add(idx, 34963), componentType: wide ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
    return { attributes, indices: accessors.length - 1, material: i };
  });
  const gltf = {
    asset: { version: '2.0', generator: 'poc-wiring step-to-glb' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives }],
    materials: groups.map((g) => ({ pbrMetallicRoughness: { baseColorFactor: [...g.colour, 1], metallicFactor: 0, roughnessFactor: 0.8 } })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }]
  };
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonChunk = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + bin.length, 8);
  const chunkHead = (len, type) => {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(len, 0);
    b.writeUInt32LE(type, 4);
    return b;
  };
  const glb = Buffer.concat([header, chunkHead(jsonChunk.length, 0x4e4f534a), jsonChunk, chunkHead(bin.length, 0x004e4942), bin]);
  return { glb, min, max, triangles: groups.reduce((a, g) => a + g.idx.length / 3, 0) };
}

function readIndex() {
  try {
    const doc = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
    return doc && typeof doc.files === 'object' ? doc : { files: {} };
  } catch (err) {
    return { files: {} };
  }
}

async function main() {
  const force = process.argv.includes('--force');
  if (!fs.existsSync(CAD)) {
    console.log('No cad/ folder; nothing to convert.');
    return;
  }
  const splits = split.readSplits(CAD);
  const claimed = split.claimedSources(splits);
  const sources = findSources(CAD).sort().filter((src) => !claimed.has(src));
  const old = readIndex();
  const files = {};
  let occt = null;
  let converted = 0;
  let failed = 0;
  for (const s of splits) {
    const r = await convertSplit(s, old, files, force, async () => { occt = occt || await require(OCCT)(); return occt; });
    converted += r.converted;
    failed += r.failed;
  }
  for (const src of sources) {
    const rel = path.relative(CAD, src).split(path.sep).join('/');
    const out = src.replace(SOURCE, '.glb');
    const outRel = path.relative(CAD, out).split(path.sep).join('/');
    const data = fs.readFileSync(src);
    const hash = sha256(Buffer.concat([data, Buffer.from(SETTINGS)]));
    const prev = old.files[outRel];
    if (!force && prev && prev.hash === hash && fs.existsSync(out)) {
      files[outRel] = prev;
      continue;
    }
    if (!occt) occt = await require(OCCT)();
    const started = Date.now();
    process.stdout.write(`  ${rel} ... `);
    const iges = /\.(igs|iges)$/i.test(src);
    let result;
    try {
      result = iges ? occt.ReadIgesFile(new Uint8Array(data), PARAMS) : occt.ReadStepFile(new Uint8Array(data), PARAMS);
    } catch (err) {
      result = { success: false, error: err.message };
    }
    if (!result || !result.success || !result.meshes || !result.meshes.length) {
      failed++;
      console.log(`failed${result && result.error ? `: ${result.error}` : ''}`);
      continue;
    }
    const { glb, min, max, triangles } = writeGlb(colourGroups(result.meshes), path.basename(src));
    const tmp = `${out}.tmp`;
    fs.writeFileSync(tmp, glb);
    fs.renameSync(tmp, out);
    files[outRel] = { source: rel, hash, bytes: glb.length, triangles, min, max };
    converted++;
    console.log(`${triangles} triangles, ${(glb.length / 1048576).toFixed(1)} MB, ${((Date.now() - started) / 1000).toFixed(1)} s`);
  }
  // A model whose source is not in cad/ (the STEP files are kept outside git) stays listed as
  // long as its .glb is there, so a checkout without the sources still shows every model.
  let kept = 0;
  Object.entries(old.files).forEach(([outRel, entry]) => {
    if (files[outRel] || !entry || !entry.source) return;
    if (fs.existsSync(path.join(CAD, entry.source)) || !fs.existsSync(path.join(CAD, outRel))) return;
    files[outRel] = entry;
    kept++;
  });
  const sorted = Object.fromEntries(Object.keys(files).sort().map((k) => [k, files[k]]));
  // The index is rewritten only when its list changed, so a run that converts nothing leaves the
  // file (and its generated time) as it is.
  if (JSON.stringify(sorted) !== JSON.stringify(old.files)) {
    const doc = { generated: new Date().toISOString(), files: sorted };
    const tmp = `${INDEX}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(doc, null, 1)}\n`);
    fs.renameSync(tmp, INDEX);
  }
  console.log(`${Object.keys(sorted).length} models ready, ${converted} converted${kept ? `, ${kept} kept without their source` : ''}${failed ? `, ${failed} failed` : ''}.`);
  if (failed) process.exitCode = 1;
}

// Parts of one split.json: each source is read once, and only when one of its parts is missing
// or out of date.
async function convertSplit(s, old, files, force, getOcct) {
  const result = { converted: 0, failed: 0 };
  const bySource = new Map();
  (s.spec.parts || []).forEach((part) => {
    if (!bySource.has(part.source)) bySource.set(part.source, []);
    bySource.get(part.source).push(part);
  });
  for (const [key, parts] of bySource) {
    const file = (s.spec.sources || {})[key];
    const src = file && path.join(s.dir, file);
    if (!src || !fs.existsSync(src)) continue;
    const rel = path.relative(CAD, src).split(path.sep).join('/');
    const data = fs.readFileSync(src);
    const todo = [];
    parts.forEach((part) => {
      const transform = (s.spec.transforms || {})[part.transform] || null;
      const out = path.join(s.dir, `${part.id}.glb`);
      const outRel = path.relative(CAD, out).split(path.sep).join('/');
      const hash = split.partHash(data, part, transform, SETTINGS);
      const prev = old.files[outRel];
      if (!force && prev && prev.hash === hash && fs.existsSync(out)) files[outRel] = prev;
      else todo.push({ part, transform, out, outRel, hash });
    });
    if (!todo.length) continue;
    const occt = await getOcct();
    const started = Date.now();
    process.stdout.write(`  ${rel} (${todo.length} parts) ... `);
    let res;
    try {
      res = /\.(igs|iges)$/i.test(src) ? occt.ReadIgesFile(new Uint8Array(data), PARAMS) : occt.ReadStepFile(new Uint8Array(data), PARAMS);
    } catch (err) {
      res = { success: false, error: err.message };
    }
    if (!res || !res.success || !res.meshes || !res.meshes.length) {
      result.failed += todo.length;
      console.log(`failed${res && res.error ? `: ${res.error}` : ''}`);
      continue;
    }
    console.log(`${res.meshes.length} meshes, ${((Date.now() - started) / 1000).toFixed(1)} s`);
    todo.forEach((t) => {
      try {
        const { glb, min, max, triangles } = writeGlb(split.partGroups(res.meshes, t.part, t.transform, DEFAULT_COLOR), t.part.id);
        const tmp = `${t.out}.tmp`;
        fs.writeFileSync(tmp, glb);
        fs.renameSync(tmp, t.out);
        files[t.outRel] = { source: rel, split: t.part.id, hash: t.hash, bytes: glb.length, triangles, min, max };
        result.converted++;
        console.log(`    ${t.part.id}: ${triangles} triangles, ${(glb.length / 1048576).toFixed(1)} MB`);
      } catch (err) {
        result.failed++;
        console.log(`    ${t.part.id}: failed: ${err.message}`);
      }
    });
  }
  return result;
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
