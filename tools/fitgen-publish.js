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
    const airSrc = path.join(dir, 'air', `${id}-air.glb`);
    if (fs.existsSync(airSrc)) {
      const airRel = `${dirRel}/air/${id}-air.glb`;
      fs.mkdirSync(path.join(ROOT, 'cad', dirRel, 'air'), { recursive: true });
      execFileSync('/opt/blender/blender', ['-b', '--factory-startup', '--python', path.join(ROOT, 'tools', 'glb-reduce.py'), '--', airSrc, path.join(ROOT, 'cad', airRel), String(TRIANGLES / 2)], { stdio: 'ignore' });
      execFileSync('node', [path.join(ROOT, 'tools', 'model-index.js'), airRel, `air inside the evolved fitting ${tag} (tools/fitgen-run.js, ${project}; air model only)`], { stdio: 'inherit' });
    }
    const frame = problem === 'head' ? 'rotating' : 'stationary';
    parts.push({ id, problem, design: tag, frame, file: rel, bbox: glbBounds(path.join(ROOT, 'cad', rel)), q: best.q, dp: best.report.dp, report: best.report.parts[id] || {} });
  });
});

// The parts through the bearing platform (projects/<id>/fittings/transfer.js): decimated into
// cad/TOWER_FITGEN/xfer/.
const xfer = [];
const xdir = path.join(out, 'transfer');
if (fs.existsSync(path.join(xdir, 'parts.json'))) {
  fs.mkdirSync(path.join(ROOT, 'cad', dirRel, 'xfer'), { recursive: true });
  JSON.parse(fs.readFileSync(path.join(xdir, 'parts.json'), 'utf8')).forEach((p) => {
    const rel = `${dirRel}/xfer/${p.id}.glb`;
    execFileSync('/opt/blender/blender', ['-b', '--factory-startup', '--python', path.join(ROOT, 'tools', 'glb-reduce.py'), '--', path.join(xdir, `${p.id}.glb`), path.join(ROOT, 'cad', rel), String(p.id.includes('air') ? 60000 : 120000)], { stdio: 'ignore' });
    execFileSync('node', [path.join(ROOT, 'tools', 'model-index.js'), rel, `${p.note} (fittings/transfer.js, ${project})`], { stdio: 'inherit' });
    xfer.push(Object.assign({}, p, { file: rel, bbox: glbBounds(path.join(ROOT, 'cad', rel)) }));
  });
}

// The printable pieces (projects/<id>/fittings/assemble.js): decimated into
// cad/TOWER_FITGEN/pieces/; the holes Metal Industry drills with them.
const pieces = [];
let holes = [];
const pdir = path.join(out, 'assembly');
if (fs.existsSync(path.join(pdir, 'parts.json'))) {
  fs.mkdirSync(path.join(ROOT, 'cad', dirRel, 'pieces'), { recursive: true });
  JSON.parse(fs.readFileSync(path.join(pdir, 'parts.json'), 'utf8')).forEach((p) => {
    const rel = `${dirRel}/pieces/${p.id}.glb`;
    // Thin walls (the pane nozzle's slot) fall apart under a hard cut: keep at least 40 % of a
    // piece's triangles.
    const srcTris = (() => { const g = fs.readFileSync(path.join(pdir, `${p.id}.glb`)); const j = JSON.parse(g.slice(20, 20 + g.readUInt32LE(12)).toString('utf8')); return j.accessors[j.meshes[0].primitives[0].indices].count / 3; })();
    const budget = p.id.includes('air') ? 60000 : Math.max(100000, Math.round(srcTris * 0.4));
    execFileSync('/opt/blender/blender', ['-b', '--factory-startup', '--python', path.join(ROOT, 'tools', 'glb-reduce.py'), '--', path.join(pdir, `${p.id}.glb`), path.join(ROOT, 'cad', rel), String(budget)], { stdio: 'ignore' });
    execFileSync('node', [path.join(ROOT, 'tools', 'model-index.js'), rel, `${p.note} (fittings/assemble.js, ${project})`], { stdio: 'inherit' });
    pieces.push(Object.assign({}, p, { file: rel, bbox: glbBounds(path.join(ROOT, 'cad', rel)) }));
  });
  holes = JSON.parse(fs.readFileSync(path.join(pdir, 'holes.json'), 'utf8'));
}

const header = `window.Wiring = window.Wiring || {};

// The evolved air fittings of the tower (written by tools/fitgen-publish.js from the designs of
// tools/fitgen-run.js; do not edit): GLBs in cad/${dirRel}/ in the chain frame of the new tower
// (lift Wiring.towerParams.dz), the design's pressure drop at its flow q (m3/h).
`;
// The head's lumped law for the air model (tower-sim.js): the drop from the manifold's top
// through the kidneys, the gallery and the nozzle at the head's home angle, the camera branch's
// share, where the slot and the camera branch end.
const law = {};
const headTag = fs.existsSync(path.join(out, 'head', 'best.txt')) && fs.readFileSync(path.join(out, 'head', 'best.txt'), 'utf8').trim();
const supplyTag = fs.existsSync(path.join(out, 'supply', 'best.txt')) && fs.readFileSync(path.join(out, 'supply', 'best.txt'), 'utf8').trim();
if (headTag) {
  const hb = JSON.parse(fs.readFileSync(path.join(out, 'head', headTag, 'best.json'), 'utf8'));
  const home = hb.report.perTheta.find((t) => t.theta === 0);
  const g = hb.genes;
  law.head = { design: headTag, q: hb.q, dpHome: home.dp, transfer: home.transfer, cameraShare: home.cameraShare, slot: hb.report.slot, camera: { phi: +(g.phc + g.d4).toFixed(1), y: g.yo, r: 83, half: g.ac } };
}
const returnTag = fs.existsSync(path.join(out, 'return', 'best.txt')) && fs.readFileSync(path.join(out, 'return', 'best.txt'), 'utf8').trim();
if (returnTag) {
  const rb = JSON.parse(fs.readFileSync(path.join(out, 'return', returnTag, 'best.json'), 'utf8'));
  const g = rb.genes;
  const D = Math.PI / 180;
  // The bell mouth at the bottom: centre (chain frame) and the outer half-extent.
  law.return = { design: returnTag, inlet: [+(g.rs * Math.sin(g.ps * D)).toFixed(1), g.ys, +(g.rs * Math.cos(g.ps * D)).toFixed(1)], half: +(Math.max(g.a1 + 6, g.b1 + 4) + 2).toFixed(1) };
}
if (supplyTag) {
  const sb = JSON.parse(fs.readFileSync(path.join(out, 'supply', supplyTag, 'best.json'), 'utf8'));
  law.kidneys = { q: sb.q, dp: sb.report.kidneys };
}
const body = `Wiring.fitgenParts = ${JSON.stringify(parts.map(({ report, ...p }) => Object.assign(p, { pieces: report.pieces, length: report.length })), null, 1)};\nWiring.fitgenLaw = ${JSON.stringify(law, null, 1)};\nWiring.fitgenTransfer = ${JSON.stringify(xfer, null, 1)};\nWiring.fitgenPieces = ${JSON.stringify(pieces, null, 1)};\nWiring.fitgenHoles = ${JSON.stringify(holes, null, 1)};\n`;
fs.writeFileSync(path.join(ROOT, 'projects', project, 'fitgen.js'), header + body);
console.log(`${parts.length} parts published to cad/${dirRel} and projects/${project}/fitgen.js`);
