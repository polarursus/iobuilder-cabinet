// Loads the browser modules of the app in Node.js. A module name resolves to the project folder
// first (the cabinet's own data), then the parts library, then the engine. Requiring this file
// loads the prelude (parts lookup, parts library, project settings) first. The project folder is
// CABINET_PROJECT (relative to the repository) or projects/lh-poc.
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_PROJECT = 'projects/lh-poc';

function projectDir() {
  return path.resolve(ROOT, process.env.CABINET_PROJECT || DEFAULT_PROJECT);
}

// Names of the project files of every registered project (projects/registry.js).
function projectFiles() {
  const text = fs.readFileSync(path.join(ROOT, 'projects', 'registry.js'), 'utf8');
  const registry = JSON.parse(text.slice(text.indexOf('{', text.indexOf('Wiring.projectRegistry')), text.lastIndexOf('}') + 1));
  return new Set(registry.projects.flatMap((p) => p.files || []));
}

// A project file the loaded project does not have resolves to an empty module, as the page
// leaves it out.
function modulePath(name) {
  const dirs = [projectDir(), path.join(ROOT, 'parts'), path.join(ROOT, 'engine')];
  const hit = dirs.map((d) => path.join(d, name)).find((p) => fs.existsSync(p));
  if (hit) return hit;
  if (projectFiles().has(name)) return path.join(__dirname, 'absent.js');
  throw new Error(`module ${name} is in none of ${dirs.map((d) => path.relative(ROOT, d)).join(', ')}`);
}

// Loaded before any other module, in the order of the page: the parts lookup and the settings,
// the parts library, the project's settings, part map, thermal inputs and site layout.
const PRELUDE = [['engine', 'parts-lookup.js'], ['engine', 'settings.js'], ['parts', 'terminals.js'], ['parts', 'devices.js'], ['parts', 'markers.js'],
  ['project', 'project.js'], ['project', 'parts.js'], ['project', 'thermal.js'], ['project', 'site.js']];

function prelude() {
  global.window = global;
  // The loft primitive (engine/loft-shape.js) is a plain module that project files use while they
  // load; set explicitly, as an earlier require (tools/lib/voxel-prims.js) caches it unbound.
  global.Wiring = global.Wiring || {};
  global.Wiring.loftShape = require(path.join(ROOT, 'engine', 'loft-shape.js'));
  PRELUDE.forEach(([dir, name]) => {
    const p = path.join(dir === 'project' ? projectDir() : path.join(ROOT, dir), name);
    if (fs.existsSync(p)) require(p);
  });
}

// Requires the named modules in order, with window bound to the Node.js global object.
function load(names) {
  global.window = global;
  names.forEach((n) => require(modulePath(n)));
  return global.Wiring;
}

prelude();

module.exports = { ROOT, projectDir, modulePath, path: modulePath, load };
