// Fingerprints of a flow and heat study, so that a run can tell whether it still fits the model:
//   geometry(cfg, parts, cadDir)  what the voxel grid is built from, without the cell size: the
//                                 sim config's envelope, materials, steps, zones, patches,
//                                 contacts and grid planes, the site parts the steps take (their
//                                 primitives, model file and lift), the bytes of every model file
//                                 used and the sources of the voxeliser. The 8 mm and the fine grid
//                                 of one export share it.
//   model(run, geometry)          the geometry plus the run without its outside conditions: loads,
//                                 links, vents, leak, transfer and the other solver inputs that do
//                                 not come from the environment.
// Both are 16 hex digits of a SHA-1. Functions in the config count by their source text.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const sha = (text) => crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);
const stable = (value) => JSON.stringify(value, (k, v) => {
  if (typeof v === 'function') return `fn:${v.toString()}`;
  if (v && typeof v === 'object' && !Array.isArray(v)) return Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]]));
  return v;
});
const fileHash = (file) => (fs.existsSync(file) ? crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex') : 'missing');

const TOOLS = ['sim-grid.js', 'glb-voxel.js', 'voxel-prims.js'].map((f) => path.join(__dirname, f));

function geometry(cfg, parts, cadDir) {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const used = [];
  const files = new Set();
  cfg.steps.forEach((step) => {
    if (!step.part || step.paint) return;
    const p = byId.get(step.part);
    if (!p) return;
    used.push({ id: p.id, prims: p.prims || null, model: p.model ? p.model.file : null, lift: p.lift || 0 });
    if (p.model) files.add(step.model || p.model.file);
  });
  const grid = Object.assign({}, cfg.grid);
  delete grid.h;
  return sha(stable({
    envelope: cfg.envelope, materials: cfg.materials, steps: cfg.steps, zones: cfg.zones, patches: cfg.patches, contacts: cfg.contacts, grid,
    parts: used, files: [...files].sort().map((f) => [f, fileHash(path.join(cadDir, f))]), tools: TOOLS.map(fileHash)
  }));
}

// The fields of a run that come from the outside environment or only name it.
const CLIMATE = ['id', 'title', 'case', 'arrangement', 'joint', 'coupled', 'ambient', 'sun', 'dew', 'env', 'site', 'regime', 'variant', 'model'];

function model(run, geo) {
  const rest = Object.fromEntries(Object.entries(run).filter(([k]) => !CLIMATE.includes(k)));
  if (rest.supply) rest.supply = Object.assign({}, rest.supply, { T: undefined });
  return sha(stable({ geometry: geo, run: rest }));
}

module.exports = { geometry, model };
