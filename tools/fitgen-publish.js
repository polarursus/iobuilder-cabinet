#!/usr/bin/env node
// Publishes a project's best evolved fittings (tools/fitgen-run.js, projects/<id>/fittings/out/
// <problem>/best.txt) to the 3D view: decimates their GLBs into cad/TOWER_FITGEN/ (Blender,
// tools/glb-reduce.py), lists them in
// cad/models.json (tools/model-index.js) and writes projects/<id>/fitgen.js (Wiring.fitgenParts:
// id, problem, design, frame, file, bbox in the chain frame, the design's losses).
//   node tools/fitgen-publish.js --project lh-mvp
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const project = process.argv.includes('--project') ? process.argv[process.argv.indexOf('--project') + 1] : 'lh-mvp';
const out = path.join(ROOT, 'projects', project, 'fittings', 'out');
const dirRel = 'TOWER_FITGEN';
const TRIANGLES = 40000;
fs.mkdirSync(path.join(ROOT, 'cad', dirRel), { recursive: true });

function glbBounds(file) {
  const b = fs.readFileSync(file);
  const json = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  const a = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
  return [a.min.map((v) => +v.toFixed(1)), a.max.map((v) => +v.toFixed(1))];
}

const parts = [];
['supply', 'head', 'return'].forEach((problem) => {
  const bestFile = path.join(out, problem, 'best.txt');
  if (!fs.existsSync(bestFile)) return;
  const tag = fs.readFileSync(bestFile, 'utf8').trim();
  const dir = path.join(out, problem, tag);
  const best = JSON.parse(fs.readFileSync(path.join(dir, 'best.json'), 'utf8'));
  fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).forEach((f) => {
    const id = f.replace('.glb', '');
    const rel = `${dirRel}/${f}`;
    // The 1 mm surface net is far too dense for the view: decimated to about TRIANGLES.
    execFileSync('/opt/blender/blender', ['-b', '--factory-startup', '--python', path.join(ROOT, 'tools', 'glb-reduce.py'), '--', path.join(dir, f), path.join(ROOT, 'cad', rel), String(TRIANGLES)], { stdio: 'ignore' });
    execFileSync('node', [path.join(ROOT, 'tools', 'model-index.js'), rel, `evolved air fitting ${tag} (tools/fitgen-run.js, ${project})`], { stdio: 'inherit' });
    const frame = problem === 'head' ? 'rotating' : 'stationary';
    parts.push({ id, problem, design: tag, frame, file: rel, bbox: glbBounds(path.join(ROOT, 'cad', rel)), q: best.q, dp: best.report.dp, report: best.report.parts[id] || {} });
  });
});

const header = `window.Wiring = window.Wiring || {};

// The evolved air fittings of the tower (written by tools/fitgen-publish.js from the designs of
// tools/fitgen-run.js; do not edit): GLBs in cad/${dirRel}/ in the chain frame of the new tower
// (lift Wiring.towerParams.dz), the design's pressure drop at its flow q (m3/h).
`;
const body = `Wiring.fitgenParts = ${JSON.stringify(parts.map(({ report, ...p }) => Object.assign(p, { pieces: report.pieces, length: report.length })), null, 1)};\n`;
fs.writeFileSync(path.join(ROOT, 'projects', project, 'fitgen.js'), header + body);
console.log(`${parts.length} parts published to cad/${dirRel} and projects/${project}/fitgen.js`);
