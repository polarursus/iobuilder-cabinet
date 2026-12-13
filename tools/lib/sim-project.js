// The project registry and a project loaded for the flow and heat study in Node: the engine's
// thermal modules, the project files in registry order, the 3D cabinet layout (for a config
// that puts the box in the model) and the sun position, then the project's sim config (registry "sim": { config }).
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

function registry() {
  const text = fs.readFileSync(path.join(ROOT, 'projects', 'registry.js'), 'utf8');
  return JSON.parse(text.slice(text.indexOf('{', text.indexOf('Wiring.projectRegistry')), text.lastIndexOf('}') + 1));
}

// options: what-if settings for the sim config, read by it as Wiring.siteSimOptions; a
// boxVariant (a tools/boxgen layout variant) or boxItems (a tools/boxtune design's layout items)
// given as a path is read from that JSON file.
function loadProject(entry, options) {
  process.env.CABINET_PROJECT = path.join('projects', entry.id);
  const M = require('./modules.js');
  global.Wiring = global.Wiring || {};
  const o = Object.assign({}, options || {});
  ['boxVariant', 'boxItems'].forEach((k) => {
    if (typeof o[k] === 'string' && o[k]) o[k] = JSON.parse(fs.readFileSync(path.resolve(ROOT, o[k]), 'utf8'));
  });
  global.Wiring.siteSimOptions = o;
  const engine3d = ['shell-sections.js', 'cabinet3d-assembly.js', 'model.js', 'cabinet-calc.js', 'cabinet3d.js', 'sun-position.js'];
  const files = entry.files.filter((f) => !/^(project|parts|site|thermal)\.js$/.test(f));
  const W = M.load(['heat-network.js', 'cfd-props.js'].concat(files, engine3d, [entry.sim.config]));
  if (!W.siteSim) throw new Error(`${entry.sim.config} does not define Wiring.siteSim`);
  return W;
}

module.exports = { ROOT, registry, loadProject };
