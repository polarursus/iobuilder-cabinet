#!/usr/bin/env node
// The whole design of a project (the box with every device and the site assembly) as one
// manifest for tools/design-step.py, which writes it as STEP: every part the 3D view draws on
// its default layers, in the 3D view's own places, with the geometry it is drawn from:
//   step   a model's source STEP (cad/<source>, else the read-only PoC archive's cad/), placed
//          by the same rules as the 3D view (engine/cabinet3d-step.js place(), or the site
//          assembly's frame); a split assembly (cad/<dir>/split.json) names its source, the
//          transform into the model's frame and the boxes of the meshes the 3D converter made
//          the part of (occt-import-js, split.json's mesh numbers), which the source's solids
//          are matched to;
//   brep   the printed fittings' exact solids (tools/fitgen-brep.py, the chain frame);
//   glb    a model without a STEP source (a scan, a parametric or downloaded GLB): its
//          triangles, as a faceted solid;
//   prims  a site part drawn from primitives (engine/assembly-geom.js specs);
//   box / cyl  a box item without a model (the 3D view's placeholder);
//   shell  the enclosure's walls and door with their cut-outs.
// Matrices are column-major (as three.js), local -> world, world = the box's enclosure frame;
// `out` takes world into the output frame. Left out: markings (signs, labels, the rating plate),
// clearance zones, and the site layers that are not parts (light, air path, footprint, people).
//   node tools/design-step.js --project lh-mvp --out <folder> [--brep <folder>]
'use strict';

const fs = require('fs');
const path = require('path');
const SP = require('./lib/sim-project.js');

function args(argv) {
  const o = { project: 'lh-mvp', out: null, brep: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--project') o.project = argv[++i];
    else if (argv[i] === '--out') o.out = argv[++i];
    else if (argv[i] === '--brep') o.brep = argv[++i];
  }
  if (!o.out) throw new Error('--out <folder> is required');
  return o;
}

const SKIP_LAYERS = new Set(['light', 'air-path', 'footprint', 'people']);
const STICKER = /^(sign-|label-|rating-plate)/;
// Enclosure entries that are openings in its walls, and what they go through.
const WALL_CUTS = ['hose-hole', 'conduit-flange', 'EC1-ret', 'EC1-cold'];
const GLAND_CUTS = ['WD1', 'WG39', 'vent', 'vent-2', 'ant-1', 'ant-2', 'ant-3', 'ant-4'];
const WALL_T = 1.5;

// Column-major 4x4 helpers.
const mul = (a, b) => {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k];
  return r;
};
// Inverse of a rigid transform (rotation and translation).
const invRigid = (m) => {
  const R = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]];
  const t = [m[12], m[13], m[14]];
  const out = new Array(16).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[j * 4 + i] = R[j][i];
  for (let i = 0; i < 3; i++) out[12 + i] = -(R[0][i] * t[0] + R[1][i] * t[1] + R[2][i] * t[2]);
  out[15] = 1;
  return out;
};

const AXES = ['x', 'y', 'z'];
// engine/cabinet3d-step.js rotation(): axes[i] names the model axis that becomes world axis i.
function rows(axes) {
  return (axes || ['x', 'y', 'z']).map((a) => {
    const m = /^(-?)([xyz])$/.exec(String(a));
    const r = [0, 0, 0];
    r[AXES.indexOf(m[2])] = m[1] ? -1 : 1;
    return r;
  });
}

// engine/cabinet3d-step.js place() as a matrix: the model (its GLB box gmin..gmax) fitted to the
// union box of its targets.
function placeMatrix(entry, glbBox, targets) {
  const R = rows(entry.axes);
  const corners = [];
  for (let i = 0; i < 8; i++) corners.push([i & 1 ? glbBox.max[0] : glbBox.min[0], i & 2 ? glbBox.max[1] : glbBox.min[1], i & 4 ? glbBox.max[2] : glbBox.min[2]]);
  const rot = corners.map((p) => R.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]));
  const bmin = [0, 1, 2].map((k) => Math.min(...rot.map((p) => p[k])));
  const bmax = [0, 1, 2].map((k) => Math.max(...rot.map((p) => p[k])));
  const tmin = [0, 1, 2].map((k) => Math.min(...targets.map((t) => t.box.min[k])));
  const tmax = [0, 1, 2].map((k) => Math.max(...targets.map((t) => t.box.max[k])));
  const size = bmax.map((v, k) => v - bmin[k]);
  const want = tmax.map((v, k) => v - tmin[k]);
  const centre = tmax.map((v, k) => (v + tmin[k]) / 2);
  const mid = bmax.map((v, k) => (v + bmin[k]) / 2);
  const scale = [1, 1, 1];
  if (entry.fit === 'stretch') [0, 1, 2].forEach((k) => { if (size[k] > 1e-6) scale[k] = want[k] / size[k]; });
  const pos = [0, 1, 2].map((k) => {
    const row = R[k];
    const j = row.findIndex((v) => v !== 0);
    const anchor = entry.anchor && typeof entry.anchor[AXES[k]] === 'number' ? entry.anchor[AXES[k]] : null;
    return centre[k] - (anchor === null ? mid[k] : row[j] * anchor) * scale[k];
  });
  const mount = targets[0].meta && targets[0].meta.mount;
  if (mount && entry.fit !== 'stretch') {
    const k = AXES.indexOf(mount.axis);
    const row = R[k];
    const j = row.findIndex((v) => v !== 0);
    if (typeof entry.plane === 'number') pos[k] = mount.at - row[j] * entry.plane;
    else if (mount.axis === 'z' && mount.dir > 0) pos[k] = mount.at - bmin[k];
  }
  // world = pos + scale * (R p): columns of R scaled per world row.
  const m = new Array(16).fill(0);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m[c * 4 + r] = scale[r] * R[r][c];
  m[12] = pos[0];
  m[13] = pos[1];
  m[14] = pos[2];
  m[15] = 1;
  return m;
}

// Boxes and volumes of the meshes the 3D converter reads from a STEP file (occt-import-js with
// tools/step-to-glb.js's settings), in its own frame, by mesh index (split.json's numbering).
const OCCT_PARAMS = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.002, angularDeflection: 0.5 };
async function occtMeshes(occt, file) {
  const r = occt.ReadStepFile(new Uint8Array(fs.readFileSync(file)), OCCT_PARAMS);
  return r.meshes.map((m) => {
    const p = m.attributes.position.array;
    const idx = m.index.array;
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < p.length; k += 3) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], p[k + j]); hi[j] = Math.max(hi[j], p[k + j]); }
    let vol = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3;
      const b = idx[t + 1] * 3;
      const c = idx[t + 2] * 3;
      vol += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
    }
    return { lo, hi, vol };
  });
}
const meshList = (sel, count) => (sel === 'all' ? Array.from({ length: count }, (_, i) => i) : sel.flatMap((m) => (Array.isArray(m) ? Array.from({ length: m[1] - m[0] + 1 }, (_, i) => m[0] + i) : [m])));

async function main() {
  const o = args(process.argv);
  const entry = SP.registry().projects.find((p) => p.id === o.project);
  const W = SP.loadProject(entry, {});
  const ROOT = SP.ROOT;
  // The board attachments (a computer on a board) need the registry and the project id.
  require(path.join(ROOT, 'projects', 'registry.js'));
  W.project = Object.assign({}, W.project, { id: o.project });
  require('./lib/modules.js').load(['cabinet3d-models.js']);
  const ARCHIVE = path.join(ROOT, '..', '..', 'Projects', 'digitizer', 'sites', 'wiring', 'cad');
  const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'cad', 'models.json'), 'utf8')).files;
  const L = W.cabinet3d.layout(W.cabinet, W.cabinetCalc.compute(W.cabinet), W.data.devices);

  // Site parts drawn on the default layers (the parts, not the overlays).
  const S = W.surroundings;
  // a layer that follows another shows with it, one hidden by another hides while that one is on
  const spec = new Map(S.layers.map((l) => [l.key, l]));
  const defaultOn = (key) => {
    const l = spec.get(key);
    if (!l) return false;
    const on = l.follows ? defaultOn(l.follows) : !!l.on;
    return on && ![].concat(l.hiddenBy || []).some(defaultOn);
  };
  const layerOn = new Map(S.layers.map((l) => [l.key, defaultOn(l.key)]));
  const shown = new Set(S.parts.filter((p) => (!p.layer || (layerOn.get(p.layer) && !SKIP_LAYERS.has(p.layer))) && !STICKER.test(p.id)).map((p) => p.id));
  const sitePart = new Map(S.parts.map((p) => [p.id, p]));

  // The split assemblies and their transforms, by model file.
  const splits = {};
  fs.readdirSync(path.join(ROOT, 'cad')).forEach((dir) => {
    const f = path.join(ROOT, 'cad', dir, 'split.json');
    if (!fs.existsSync(f)) return;
    const spec = JSON.parse(fs.readFileSync(f, 'utf8'));
    spec.parts.forEach((p) => {
      const file = `${dir}/${p.id}.glb`;
      splits[file] = { dir, part: p, source: path.join(ROOT, 'cad', dir, spec.sources[p.source]), transform: spec.transforms[p.transform] || null };
    });
  });
  const resolveStep = (glb) => {
    const e = index[glb];
    if (!e || !e.source || !/\.(stp|step)$/i.test(e.source)) return null;
    const own = path.join(ROOT, 'cad', e.source);
    if (fs.existsSync(own)) return own;
    const arc = path.join(ARCHIVE, e.source);
    return fs.existsSync(arc) ? arc : null;
  };
  const brepOf = (glb) => {
    if (!o.brep) return null;
    const m = /^TOWER_FITGEN\/(pieces|xfer)\/(?:xfer-)?(.+)\.glb$/.exec(glb);
    if (!m) return null;
    const f = path.join(o.brep, `${m[1] === 'xfer' ? 'xfer-' : ''}${m[2]}.step`);
    return fs.existsSync(f) ? f : null;
  };

  const parts = [];
  const replaced = new Set();
  const used = new Map();
  const uid = (id) => {
    const n = (used.get(id) || 0) + 1;
    used.set(id, n);
    return n === 1 ? id : `${id}-${n}`;
  };
  const glbBox = (glb) => ({ min: index[glb].min, max: index[glb].max });
  const groupOf = (ref) => {
    const p = sitePart.get(ref);
    if (p) return p.group === 'head' ? 'tower-head' : p.group === 'box' ? 'site' : (p.group || 'site').replace(/^tower$/, 'tower');
    return 'box';
  };
  const modelPart = (id, glb, matrix, extra) => {
    const split = splits[glb];
    const brep = brepOf(glb);
    const step = brep || (split ? split.source : resolveStep(glb));
    const p = { id: uid(id), group: groupOf(extra.ref || id), glb, matrix, material: extra.material };
    if (brep) Object.assign(p, { kind: 'brep', file: brep });
    else if (split && fs.existsSync(split.source)) {
      Object.assign(p, { kind: 'step', file: split.source, split: { part: split.part.id, transform: split.transform, all: split.part.meshes === 'all', meshSel: split.part.meshes } });
    } else if (step) Object.assign(p, { kind: 'step', file: step });
    else Object.assign(p, { kind: 'glb', file: path.join(ROOT, 'cad', glb) });
    parts.push(p);
  };

  // Every model the 3D view places: site models by their frame, device and rail models fitted
  // to their boxes, part models (terminal blocks, jumpers) one per box.
  const items = L.items.filter((it) => it.section !== 'site');
  const solidItem = (it) => it.box && !(it.meta && it.meta.kind === 'clearance') && it.style !== 'dashed';
  W.cabinetModels.forEach((m) => {
    if (!index[m.file]) return;
    if (m.frame) {
      if (sitePart.has(m.ref) && !shown.has(m.ref)) return;
      replaced.add(m.ref);
      modelPart(m.ref, m.file, m.frame, { ref: m.ref, material: m.material });
      return;
    }
    if (m.ref) {
      const targets = items.filter((it) => solidItem(it) && it.meta && it.meta.ref === m.ref && it.meta.kind !== 'part');
      if (!targets.length) return;
      replaced.add(m.ref);
      modelPart(m.ref, m.file, placeMatrix(m, glbBox(m.file), targets), { material: m.material });
      return;
    }
    items.filter((it) => solidItem(it) && it.meta && it.meta.kind === 'part' && it.meta.part === m.part).forEach((t) => {
      t.modelled = true;
      modelPart(m.part, m.file, placeMatrix(m, glbBox(m.file), [t]), { material: m.material });
    });
  });

  // Site parts drawn from primitives, in their own frame.
  L.items.filter((it) => it.section === 'site' && it.prims && shown.has(it.ref) && !replaced.has(it.ref)).forEach((it) => {
    parts.push({ id: uid(it.ref), group: groupOf(it.ref), kind: 'prims', prims: it.prims, matrix: it.frame, material: it.material });
  });

  // The box's own items without a model: placeholders as the 3D view draws them; the
  // enclosure's openings go into its walls instead.
  const world = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const cutOf = (it) => (it.shape === 'cylinder' ? { cyl: { box: it.box, axis: it.axis } } : { box: it.box });
  const wallCuts = [];
  const glandCuts = [];
  items.forEach((it) => {
    const ref = it.ref || (it.meta && it.meta.ref);
    if (WALL_CUTS.includes(ref)) wallCuts.push(cutOf(it));
    if (GLAND_CUTS.includes(ref)) glandCuts.push(cutOf(it));
    if (!solidItem(it) || it.modelled || replaced.has(ref) || STICKER.test(ref || '') || ref === 'hose-hole' || /^EC1-(ret|cold)$/.test(ref || '')) return;
    const id = ref || (it.meta && it.meta.kind) || 'item';
    const p = { id: uid(id), group: 'box', matrix: world, material: it.material };
    if (it.prims) Object.assign(p, { kind: 'prims', prims: it.prims, matrix: it.frame || world });
    else if (it.shape === 'cylinder') Object.assign(p, { kind: 'cyl', box: it.box, axis: it.axis || 'y' });
    else Object.assign(p, { kind: 'box', box: it.box });
    if (ref === 'glands') p.cuts = glandCuts;
    parts.push(p);
  });
  // Gland cuts are filled in after the loop: the plate is listed before its glands.
  parts.filter((p) => p.cuts === glandCuts).forEach((p) => { p.cuts = glandCuts.slice(); });

  // The enclosure: walls and door as plates of WALL_T inside its outer size (frame W x H x D,
  // back at z 0, door at z D; the view draws them without thickness), the gland opening in the
  // bottom, the wall openings cut.
  const F = L.frame;
  const glands = items.find((it) => (it.ref || (it.meta && it.meta.ref)) === 'glands');
  parts.push({
    id: 'enclosure', group: 'box', kind: 'shell', matrix: world, material: 'powder',
    panels: [
      [0, F.W, 0, F.H, 0, WALL_T],
      [0, WALL_T, 0, F.H, 0, F.D],
      [F.W - WALL_T, F.W, 0, F.H, 0, F.D],
      [0, F.W, 0, WALL_T, 0, F.D],
      [0, F.W, F.H - WALL_T, F.H, 0, F.D],
      [0, F.W, 0, F.H, F.D - WALL_T, F.D]
    ],
    cuts: wallCuts.concat(glands ? [{ box: { min: [glands.box.min[0], -1, glands.box.min[2]], max: [glands.box.max[0], WALL_T + 1, glands.box.max[2]] } }] : [])
  });

  // The meshes each split part is made of, as boxes the builder matches the source's solids to.
  const occtFiles = [...new Set(parts.filter((p) => p.split && !p.split.all).map((p) => p.file))];
  if (occtFiles.length) {
    const occt = await require(path.join(ROOT, 'vendor', 'occt-import-js-0.0.23', 'occt-import-js.js'))();
    for (const f of occtFiles) {
      const meshes = await occtMeshes(occt, f);
      parts.filter((p) => p.split && !p.split.all && p.file === f).forEach((p) => {
        p.split.meshes = meshList(p.split.meshSel, meshes.length).map((i) => meshes[i]);
      });
    }
  }

  // Output frame: the frame the site assembly's own models were converted in, taken back out
  // of the box's world, then the project's export frame (registry "step": { frame }).
  const ref = W.cabinetModels.find((m) => m.frame && /^mi-main-tube$/.test(m.ref));
  const stepCfg = entry.step || {};
  const toModel = ref ? invRigid(ref.frame) : world;
  const outFrame = stepCfg.frame ? mul(stepCfg.frame, toModel) : toModel;

  fs.mkdirSync(o.out, { recursive: true });
  fs.writeFileSync(path.join(o.out, 'design.json'), JSON.stringify({ project: o.project, out: outFrame, wallT: WALL_T, parts }));
  const count = {};
  parts.forEach((p) => { count[p.kind] = (count[p.kind] || 0) + 1; });
  console.log(`${parts.length} parts: ${Object.entries(count).map(([k, v]) => `${v} ${k}`).join(', ')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
