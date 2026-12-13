#!/usr/bin/env node
// Genetic runs on the lh-mvp optics shroud (projects/lh-mvp/shroudgen/problems.js): the gills
// and the vertical leg's bore for the window curtain's air (air.js, a one-plenum network, fast),
// then the horizontal leg, the saw teeth and the half tube's rings for the light scattered onto
// the lens front (optics.js, rays through the drawn geometry, in worker threads). Each run writes
// its history and best design to projects/lh-mvp/shroudgen/out/<time>-<study>/ (gitignored);
// the best options go into tower-shroud.js DEFAULTS by hand, after a look.
// With no arguments it asks (and remembers the last answers in out/last.json); flags for
// scripts: --study air|optics|both --pop 32 --gens 20 --workers 16 --rays 10000 --seed 1
//   --finish bare|paint --check 40000 (rays per sun direction for the final check of the best)
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { Worker } = require('worker_threads');

const ROOT = path.resolve(__dirname, '..');
const GEN = path.join(ROOT, 'projects/lh-mvp/shroudgen');
const OUT = path.join(GEN, 'out');
const { evolve } = require('./lib/ga-batch.js');
const SP = require('./lib/sim-project.js');
const { AIR, OPTICS } = require(path.join(GEN, 'problems.js'));

const DEFAULTS = { study: 'both', pop: 32, gens: 20, workers: Math.max(1, Math.min(16, os.cpus().length - 2)), rays: 10000, seed: 1, finish: 'bare', check: 40000 };

function parse(argv) {
  const o = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    if (k === 'yes') continue;
    if (!(k in DEFAULTS)) throw new Error(`unknown flag --${k}`);
    o[k] = typeof DEFAULTS[k] === 'number' ? Number(argv[++i]) : argv[++i];
  }
  return o;
}

async function ask(last) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const q = (t) => new Promise((res) => rl.question(t, res));
  const o = Object.assign({}, DEFAULTS, last);
  console.log('Studies: 1 air (gills)  2 optics (reflections)  3 both, air first');
  const s = (await q(`Study [${o.study}]: `)).trim();
  if (s) o.study = { 1: 'air', 2: 'optics', 3: 'both' }[s] || s;
  for (const k of ['pop', 'gens', 'workers', 'rays', 'seed', 'check']) {
    const v = (await q(`${k} [${o[k]}]: `)).trim();
    if (v) o[k] = Number(v);
  }
  const f = (await q(`finish of the shroud (bare, paint) [${o.finish}]: `)).trim();
  if (f) o.finish = f;
  rl.close();
  return o;
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

// A pool of optics workers: score(opts list) -> results in order.
function pool(n) {
  const workers = Array.from({ length: n }, () => new Worker(path.join(GEN, 'worker.js')));
  let next = 0;
  const waiting = new Map();
  workers.forEach((w) => w.on('message', (m) => {
    const cb = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.ok) cb.res(m.r);
    else cb.rej(new Error(m.error));
  }));
  const run = (w, opts) => new Promise((res, rej) => {
    const id = next++;
    waiting.set(id, { res, rej });
    w.postMessage({ id, opts });
  });
  async function score(list) {
    const out = new Array(list.length);
    let i = 0;
    await Promise.all(workers.map(async (w) => {
      while (i < list.length) {
        const k = i++;
        out[k] = await run(w, list[k]);
      }
    }));
    return out;
  }
  return { score, close: () => Promise.all(workers.map((w) => w.terminate())) };
}

async function runAir(o, S, dir) {
  const log = [];
  const res = await evolve({
    genes: AIR.genes, pop: Math.max(o.pop, 60), generations: Math.max(o.gens, 60), seed: o.seed,
    evaluate: async (xs) => xs.map((x) => AIR.score(S, x).f),
    onGeneration: (g, best) => {
      const r = AIR.score(S, best.x);
      const line = `air gen ${g}: score ${best.f.toFixed(4)}, back pressure ${r.p.toFixed(2)} Pa, flushing ${r.flush.toFixed(3)}, gills ${r.opts.gills.length} (${Math.round(r.area)} mm2), vleg r ${r.opts.vleg.rIn}`;
      log.push(line);
      if (g % 10 === 0) console.log(line);
    }
  });
  const best = AIR.score(S, res.best.x);
  fs.writeFileSync(path.join(dir, 'air.json'), JSON.stringify({ best, x: res.best.x, history: res.history, log }, null, 1));
  console.log(log[log.length - 1]);
  best.outlets.forEach((q) => console.log(`  ${q.kind}${q.g ? ` z ${q.g.z0}..${q.g.z0 + q.g.w} a ${q.g.a0}..${q.g.a1}` : ''}: ${q.m3h.toFixed(1)} m3/h`));
  return best.opts;
}

async function runOptics(o, fixed, dir) {
  const P = pool(o.workers);
  const log = [];
  const cache = new Map();
  const scoreAll = async (xs) => {
    const todo = xs.map((x) => OPTICS.decode(x, fixed)).map((d, i) => ({ d, key: JSON.stringify(d), i }));
    const fresh = todo.filter((t) => !cache.has(t.key));
    const rs = await P.score(fresh.map((t) => ({ design: t.d, rays: o.rays, finish: o.finish })));
    fresh.forEach((t, k) => cache.set(t.key, rs[k]));
    return todo.map((t) => cache.get(t.key).score + OPTICS.penalty(xs[t.i]));
  };
  const start = [[75, -95, 1, 2.5, 5]];
  const res = await evolve({
    genes: OPTICS.genes, pop: o.pop, generations: o.gens, seed: o.seed, start, evaluate: scoreAll,
    onGeneration: (g, best) => {
      const d = OPTICS.decode(best.x, fixed);
      const r = cache.get(JSON.stringify(d));
      const line = `optics gen ${g}: score ${best.f.toFixed(0)} (scattered ${r.scat.toFixed(0)} ppm, within 10 deg ${r.near.toFixed(0)}, direct ${r.direct.toFixed(0)}), leg r ${d.leg.rIn} morph ${d.leg.morph}, teeth ${d.tooth.depth} at ${d.tooth.pitch}, rings ${d.rings.pitch}`;
      log.push(line);
      console.log(line);
    }
  });
  const bestD = OPTICS.decode(res.best.x, fixed);
  // Final check with more rays, against the start design, bare and painted.
  const checks = await P.score([
    { design: bestD, rays: o.check, finish: 'bare' }, { design: bestD, rays: o.check, finish: 'paint' },
    { design: fixed, rays: o.check, finish: 'bare' }, { design: fixed, rays: o.check, finish: 'paint' },
    { design: bestD, rays: o.check, finish: 'paint', windowFinish: 'anodised' }
  ]);
  await P.close();
  const names = ['best, bare', 'best, painted', 'start, bare', 'start, painted', 'best, painted, window anodised'];
  const table = checks.map((r, i) => ({ name: names[i], score: r.score, scat: r.scat, near: r.near, direct: r.direct }));
  fs.writeFileSync(path.join(dir, 'optics.json'), JSON.stringify({ best: bestD, x: res.best.x, history: res.history, log, checks: table }, null, 1));
  table.forEach((t) => console.log(`  ${t.name}: score ${t.score.toFixed(0)}, scattered ${t.scat.toFixed(0)} ppm, within 10 deg ${t.near.toFixed(0)}, direct ${t.direct.toFixed(0)}`));
  return bestD;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const lastFile = path.join(OUT, 'last.json');
  const last = fs.existsSync(lastFile) ? JSON.parse(fs.readFileSync(lastFile, 'utf8')) : {};
  const o = process.argv.length > 2 ? Object.assign({}, DEFAULTS, last, parse(process.argv)) : await ask(last);
  fs.writeFileSync(lastFile, JSON.stringify(o, null, 1));
  const dir = path.join(OUT, `${stamp()}-${o.study}`);
  fs.mkdirSync(dir, { recursive: true });
  const W = SP.loadProject(SP.registry().projects.find((p) => p.id === 'lh-mvp'), {});
  const S = W.towerShroud;
  let fixed = { vleg: S.DEFAULTS.vleg, gills: S.DEFAULTS.gills };
  if (o.study === 'air' || o.study === 'both') fixed = await runAir(o, S, dir);
  if (o.study === 'optics' || o.study === 'both') fixed = await runOptics(o, fixed, dir);
  fs.writeFileSync(path.join(dir, 'best.json'), JSON.stringify(fixed, null, 1));
  console.log(`best design: ${path.relative(ROOT, path.join(dir, 'best.json'))}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
