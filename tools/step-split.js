'use strict';

// Splits STEP assemblies into one model per part, for tools/step-to-glb.js. A folder under cad/
// may hold a split.json that names its STEP sources and lists the parts to cut from them:
//   sources     { key: file name in the folder }
//   transforms  { key: { axes, offset } }: axes = the source axis that becomes each output
//               axis ('-' flips it), offset added after; the output frame is the assembly frame
//               the project places the parts in
//   parts       [{ id, source, meshes: 'all' | [index, ...] | [[first, last], ...],
//                  transform, colour: [r, g, b] (0..1, optional) }]
// Mesh indices are the order of occt-import-js meshes in the source. Each part is written as
// <folder>/<id>.glb in the assembly frame; a source listed in a split.json is not converted
// whole.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const AXES = { x: 0, y: 1, z: 2 };

function readSplits(cad) {
  const out = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile() && e.name === 'split.json') out.push({ dir, spec: JSON.parse(fs.readFileSync(p, 'utf8')) });
  });
  walk(cad);
  return out;
}

// Source paths (absolute) that a split.json claims.
function claimedSources(splits) {
  return new Set(splits.flatMap((s) => Object.values(s.spec.sources || {}).map((f) => path.join(s.dir, f))));
}

function mapper(t) {
  const axes = (t && t.axes) || ['x', 'y', 'z'];
  const off = (t && t.offset) || [0, 0, 0];
  const pick = axes.map((a) => ({ i: AXES[a.replace('-', '')], s: a.startsWith('-') ? -1 : 1 }));
  if (pick.some((p) => p.i === undefined)) throw new Error(`axes ${JSON.stringify(axes)} are not x, y, z`);
  return {
    point: (v, k) => pick.map((p, j) => p.s * v[k + p.i] + off[j]),
    normal: (v, k) => pick.map((p) => p.s * v[k + p.i])
  };
}

function meshList(sel, count) {
  if (sel === 'all') return Array.from({ length: count }, (_, i) => i);
  return sel.flatMap((m) => (Array.isArray(m) ? Array.from({ length: m[1] - m[0] + 1 }, (_, i) => m[0] + i) : [m]));
}

// Triangles of the chosen meshes in the assembly frame, grouped by colour (part colour, else
// face colour, else mesh colour, else grey), in the shape writeGlb of step-to-glb.js takes.
function partGroups(meshes, part, transform, defaultColour) {
  const map = mapper(transform);
  const groups = new Map();
  meshList(part.meshes, meshes.length).forEach((id) => {
    const mesh = meshes[id];
    if (!mesh) throw new Error(`${part.id}: mesh ${id} is not in the source (${meshes.length} meshes)`);
    const pos = mesh.attributes.position.array;
    const nor = mesh.attributes.normal ? mesh.attributes.normal.array : null;
    const idx = mesh.index.array;
    const faceColour = new Array(idx.length / 3).fill(null);
    (mesh.brep_faces || []).forEach((f) => {
      if (f.color) for (let t = f.first; t <= f.last; t++) faceColour[t] = f.color;
    });
    const local = new Map();
    for (let t = 0; t < idx.length / 3; t++) {
      const c = part.colour || faceColour[t] || mesh.color || defaultColour;
      const key = c.map((v) => Math.round(v * 255)).join(',');
      if (!groups.has(key)) groups.set(key, { colour: c, pos: [], nor: [], idx: [] });
      const g = groups.get(key);
      for (let k = 0; k < 3; k++) {
        const v = idx[t * 3 + k];
        const lk = `${key}|${v}`;
        let n = local.get(lk);
        if (n === undefined) {
          n = g.pos.length / 3;
          local.set(lk, n);
          g.pos.push(...map.point(pos, v * 3));
          if (nor) g.nor.push(...map.normal(nor, v * 3));
        }
        g.idx.push(n);
      }
    }
  });
  return [...groups.values()].map((g) => ({ colour: g.colour, pos: g.pos, nor: g.nor.length === g.pos.length ? g.nor : null, idx: g.idx }));
}

function partHash(sourceData, part, transform, settings) {
  return crypto.createHash('sha256').update(sourceData).update(JSON.stringify({ part, transform, settings })).digest('hex');
}

module.exports = { readSplits, claimedSources, partGroups, partHash };
