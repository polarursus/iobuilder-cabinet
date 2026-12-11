#!/usr/bin/env node
// Evolves a project's air fittings (projects/<id>/fittings/problems.js) against its free-space
// map (node tools/fitgen-space.js first) and writes per problem and seed the best design, its
// report, the GA history and the wall meshes (GLB and STL) to projects/<id>/fittings/out/.
// With no arguments it asks (and remembers the last answers in out/last.json); flags for
// scripts: --project lh-mvp --problem supply|head|return|all --q 40 --pop 60 --gens 150
//   --seeds 3 --share 0.35 --mesh 1 (cell mm, 0 = no mesh); --remesh 1 only meshes the best
//   designs again (after a change of the duct geometry)
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const ROOT = path.resolve(__dirname, '..');
const { Space } = require('./fitgen/space.js');
const { evolve } = require('./fitgen/ga.js');
const { field, wallField } = require('./fitgen/duct.js');
const { surfaceNets, writeGlb, writeStl } = require('./fitgen/mesh.js');

const COLOUR = { stationary: '#2f6db5', rotating: '#2f6db5', return: '#c0392b' };
const DEFAULTS = { project: 'lh-mvp', problem: 'all', q: 40, pop: 60, gens: 150, seeds: 3, share: 0.35, mesh: 1, remesh: 0 };

function parse(argv) {
  const o = {};
  for (let i = 2; i < argv.length; i += 2) {
    const k = argv[i].replace(/^--/, '');
    if (!(k in DEFAULTS)) throw new Error(`unknown flag --${k}`);
    o[k] = typeof DEFAULTS[k] === 'number' ? Number(argv[i + 1]) : argv[i + 1];
  }
  return o;
}

async function ask(last) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const q = (t) => new Promise((res) => rl.question(t, res));
  const o = Object.assign({}, DEFAULTS, last);
  console.log('Problems: 1 supply  2 head  3 return  4 all  5 supply2');
  const p = (await q(`Problem [${o.problem}]: `)).trim();
  if (p) o.problem = { 1: 'supply', 2: 'head', 3: 'return', 4: 'all', 5: 'supply2' }[p] || p;
  for (const k of ['q', 'pop', 'gens', 'seeds', 'share', 'mesh']) {
    const v = (await q(`${k} [${o[k]}]: `)).trim();
    if (v) o[k] = Number(v);
  }
  rl.close();
  return o;
}

// The wall of each part (GLB for the view, STL for printing) and its air (GLB, for the air
// model's lumped duct blocks).
function meshes(parts, dir, h, colour) {
  parts.forEach((p) => {
    const f = field([p.br], { h, blend: 0 });
    const m = surfaceNets(wallField(f), f.grid);
    writeGlb(m, path.join(dir, `${p.id}.glb`), colour, p.id);
    writeStl(m, path.join(dir, `${p.id}.stl`));
    writeGlb(surfaceNets(f.air, f.grid), path.join(dir, 'air', `${p.id}-air.glb`), '#9fc5e8', `${p.id}-air`);
  });
}

async function main() {
  const outRoot = (proj) => path.join(ROOT, 'projects', proj, 'fittings', 'out');
  const flags = parse(process.argv);
  let o;
  if (process.argv.length > 2) o = Object.assign({}, DEFAULTS, flags);
  else {
    const lastFile = path.join(outRoot(DEFAULTS.project), 'last.json');
    const last = fs.existsSync(lastFile) ? JSON.parse(fs.readFileSync(lastFile, 'utf8')) : {};
    o = await ask(last);
    fs.writeFileSync(lastFile, JSON.stringify(o, null, 1));
  }
  const out = outRoot(o.project);
  const space = Space.load(path.join(out, 'space'));
  const problems = require(path.join(ROOT, 'projects', o.project, 'fittings', 'problems.js'));
  const ids = o.problem === 'all' ? ['supply', 'head', 'return'] : [o.problem];
  for (const id of ids) {
    const pb = problems[id];
    if (o.remesh) {
      const tag = fs.readFileSync(path.join(out, id, 'best.txt'), 'utf8').trim();
      const b = JSON.parse(fs.readFileSync(path.join(out, id, tag, 'best.json'), 'utf8'));
      meshes(pb.build(pb.genes.map((g) => b.genes[g.id]), b.side), path.join(out, id, tag), o.mesh || 1, id === 'return' ? COLOUR.return : COLOUR[pb.frame]);
      console.log(`${id}: ${tag} meshed again`);
      continue;
    }
    const sides = id === 'supply' ? [1, -1] : [1];
    let best = null;
    for (const side of sides) {
      for (let seed = 1; seed <= o.seeds; seed++) {
        const ctx = { q: o.q, space, side, cameraShare: o.share };
        const t0 = Date.now();
        const r = evolve({ genes: pb.genes, fitness: (x) => pb.evaluate(x, ctx).f, pop: o.pop, generations: o.gens, seed: seed + (side < 0 ? 100 : 0) });
        const ev = pb.evaluate(r.best.x, ctx);
        const tag = `${id}${side < 0 ? '-left' : ''}-s${seed}`;
        const dir = path.join(out, id, tag);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'best.json'), JSON.stringify({ problem: id, side, seed, q: o.q, f: r.best.f, genes: Object.fromEntries(pb.genes.map((g, i) => [g.id, +r.best.x[i].toFixed(3)])), report: ev.report, history: r.history.map((v) => +v.toFixed(2)) }, null, 1));
        console.log(`${tag}: f ${r.best.f.toFixed(1)}, dp ${ev.report.dp} Pa, penalty ${ev.report.penalty} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
        if (!best || r.best.f < best.f) best = { f: r.best.f, x: r.best.x, side, tag, dir };
      }
    }
    if (o.mesh > 0) {
      const parts = pb.build(best.x, best.side);
      meshes(parts, best.dir, o.mesh, id === 'return' ? COLOUR.return : COLOUR[pb.frame]);
    }
    fs.writeFileSync(path.join(out, id, 'best.txt'), `${best.tag}\n`);
    console.log(`${id}: best ${best.tag} (f ${best.f.toFixed(1)}), meshes in ${path.relative(ROOT, best.dir)}`);
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
