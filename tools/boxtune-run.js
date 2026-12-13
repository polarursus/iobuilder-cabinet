#!/usr/bin/env node
// Tuning study of the lh-mvp electrical box (tools/boxtune/): a genetic search that keeps every
// component where cabinet.js draws it and varies only the tower return hose's route and head and
// up to three printable deflector plates (design.js), each design solved in the box-only model
// with the drawn geometry and the tower lumped (model.js, through tools/boxgen/eval.js: the summer
// peak, the winter night and the winter night with the heater held on) and scored by score.js. Run it without
// arguments for the menu; the last choices are offered again (projects/lh-mvp/boxtune/out/
// .last.json). Flags for scripted use: --check (the drawn design), --run with --pop 16 --gens 8
// --jobs 6 --threads 3 --cell 8 --max-iter 900 --seed 1 (the search solves the summer peak and the
// winter night), --best [run id], --verify [run id] with --pick 1,2 --cell 8 --threads 4 (the
// best designs and the drawn one again, the heater held on as well), --coupled [run id] with
// --pick 1 --cell 8 --coarse 8 --jobs 3 --threads 6 (the drawn design and the picked ones in the
// coupled study of box and tower, lh-mvp tower-sim.js with --option boxItems: the summer peak and
// the winter night).
// Runs go to projects/lh-mvp/boxtune/out/<run id>/ (gitignored): log.txt, designs.jsonl (every
// design solved or rejected), best.json (the ten best feasible designs).
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');
const SP = require('./lib/sim-project.js');
const GA = require('./lib/ga-batch.js');
const E = require('./boxgen/eval.js');
const D = require('./boxtune/design.js');
const M = require('./boxtune/model.js');
const S = require('./boxtune/score.js');
const SR = require('./sim-run.js');

const OUT = path.join(SP.ROOT, 'projects', 'lh-mvp', 'boxtune', 'out');
const LAST = path.join(OUT, '.last.json');
const DEFAULTS = { pop: 16, gens: 8, jobs: 6, threads: 3, cell: 8, maxIter: 900, seed: 1 };
const VERIFY = { pick: '1,2', cell: 8, threads: 4, maxIter: 1200, plume: true };
const COUPLED = { pick: '1', cell: 8, coarse: 8, jobs: 3, threads: 6 };
const COUPLED_CASES = ['summer-peak.coupled', 'winter-night.coupled'];
// The drawn design: the hose straight up the right column to its head at 750 mm, no plates.
const DRAWN = D.GENES.map((g) => (g.name === 'headY' ? 750 : g.name === 'run' ? 0 : /on$/.test(g.name) ? 0 : (g.lo + g.hi) / 2));

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check' || a === '--run') o[a.slice(2)] = true;
    else if (a === '--best' || a === '--verify' || a === '--coupled') o[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    else if (a === '--coarse') o.coarse = Number(argv[++i]);
    else if (a === '--pick') o.pick = argv[++i];
    else if (a === '--max-iter') o.maxIter = Number(argv[++i]);
    else if (['--pop', '--gens', '--jobs', '--threads', '--cell', '--seed'].includes(a)) o[a.slice(2)] = Number(argv[++i]);
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

let W = null;
let BASE = null;
function load() {
  if (!W) {
    W = SP.loadProject(SP.registry().projects.find((p) => p.id === 'lh-mvp'), {});
    BASE = D.baseItems(W);
  }
}

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').slice(0, 13);
const log = (dir, line) => {
  const text = `${new Date().toTimeString().slice(0, 8)} ${line}`;
  console.log(text);
  if (dir) fs.appendFileSync(path.join(dir, 'log.txt'), `${text}\n`);
};
const r1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');

function describe(d) {
  const h = d.hose.kind === 'vertical' ? `hose up the right column, head at ${d.hose.headY}` : `hose along the top at ${d.hose.yRun}, depth ${d.hose.runZ}, head at x ${d.hose.xEnd}`;
  const v = d.vanes.map((p) => `${p.surf} ${p.plane} ${p.depth}x${p.len} at [${p.box.map(Math.round).join(' ')}]`);
  return [h].concat(v).join('; ');
}
function digestLine(res) {
  const s = res.runs['summer-peak'];
  const w = res.runs['winter-night'];
  const hot = Object.entries(s.airMax).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${r1(v)}`).join(' ');
  const h = res.runs['winter-plume'];
  const plume = h ? `; heater held on: warmest ${Object.entries(h.airMax).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k} ${r1(v)}`).join(' ')}` : '';
  const conv = [s, w, h].filter(Boolean).every((r) => r.converged);
  return `summer: to tower ${r1(s.tower.tIntake)} C, unit ${r1(s.unit.coolW)} W, layer sd ${r1(s.spread.sd)}, warmest ${hot}; winter: to tower ${r1(w.tower.tIntake)} C, unit heats ${r1(w.unit.heatW)} W${plume}${conv ? '' : ' (not converged)'}`;
}

// One design: built, checked, solved when feasible (with the heater held on as well when
// opts.plume), scored.
async function solveOne(x, dir, opts) {
  const d = D.decode(x);
  const b = D.build(BASE, d);
  b.plume = !!opts.plume;
  if (b.checks.overlaps.length) return { d, checks: b.checks, score: S.score(b.checks, null) };
  const res = await E.evaluate(W, b, dir, { model: M, cell: opts.cell, threads: opts.threads, maxIter: opts.maxIter, minIter: 200 });
  return { d, checks: b.checks, res, score: S.score(b.checks, res) };
}

async function check(opts) {
  load();
  const dir = path.join(OUT, 'check');
  const e = await solveOne(DRAWN, dir, opts);
  log(null, `drawn design: ${describe(e.d)}`);
  log(null, `score ${e.score.total.toFixed(2)} (${Object.entries(e.score.terms).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')})`);
  if (e.res) log(null, digestLine(e.res));
}

async function evolve(opts) {
  load();
  const id = stamp();
  const dir = path.join(OUT, id);
  fs.mkdirSync(dir, { recursive: true });
  log(dir, `run ${id}: pop ${opts.pop}, ${opts.gens} generations, ${opts.jobs} jobs x ${opts.threads} threads, ${opts.cell} mm, ${opts.maxIter} iterations at most, seed ${opts.seed}`);
  const cache = new Map();
  let n = 0;
  const key = (x) => x.map((v) => Math.round(v * 100) / 100).join(',');
  const evaluate = async (xs) => {
    const todo = xs.map((x, i) => ({ x, i, k: key(x) })).filter((t) => !cache.has(t.k));
    const seen = new Set();
    const queue = todo.filter((t) => (seen.has(t.k) ? false : seen.add(t.k)));
    const worker = async () => {
      while (queue.length) {
        const t = queue.shift();
        const wdir = path.join(dir, 'work', String(n++));
        let e;
        try {
          e = await solveOne(t.x, wdir, opts);
        } catch (err) {
          e = { d: D.decode(t.x), checks: {}, score: { total: 200, feasible: false, terms: { error: 1 } }, error: err.message };
        }
        fs.rmSync(wdir, { recursive: true, force: true });
        cache.set(t.k, e);
        fs.appendFileSync(path.join(dir, 'designs.jsonl'), `${JSON.stringify({ x: t.x, design: e.d, score: e.score, overlaps: e.checks.overlaps, runs: e.res && e.res.runs, error: e.error })}\n`);
        if (e.res) log(dir, `  ${e.score.total.toFixed(2)}  ${describe(e.d)}`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(opts.jobs, queue.length) }, worker));
    return xs.map((x) => cache.get(key(x)).score.total);
  };
  const result = await GA.evolve({
    genes: D.GENES, evaluate, pop: opts.pop, generations: opts.gens, seed: opts.seed, start: [DRAWN],
    onGeneration: (g, best, pop) => {
      const e = cache.get(key(best.x));
      log(dir, `generation ${g + 1}: best ${best.f.toFixed(2)}, ${pop.filter((p) => p.f < 100).length}/${pop.length} feasible; ${describe(e.d)}`);
      writeBest(dir, id, cache);
    }
  });
  writeBest(dir, id, cache);
  const e = cache.get(key(result.best.x));
  log(dir, `best ${result.best.f.toFixed(2)}: ${describe(e.d)}`);
  if (e.res) log(dir, digestLine(e.res));
}

function writeBest(dir, id, cache) {
  const drawn = [...cache.values()].find((e) => e.d.vanes.length === 0 && e.d.hose.kind === 'vertical' && e.d.hose.headY === 750);
  const rows = [...cache.entries()].filter(([, e]) => e.score.feasible).sort((a, b) => a[1].score.total - b[1].score.total).slice(0, 10)
    .map(([k, e]) => ({ key: k, score: e.score.total, terms: e.score.terms, design: e.d, summary: describe(e.d), runs: e.res.runs }));
  fs.writeFileSync(path.join(dir, 'best.json'), JSON.stringify({ id, evaluated: cache.size, drawn: drawn ? { score: drawn.score.total, terms: drawn.score.terms, runs: drawn.res && drawn.res.runs } : null, best: rows }, null, 1));
}

const runDir = (id) => {
  const runs = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((d) => fs.existsSync(path.join(OUT, d, 'best.json'))).sort() : [];
  const pick = id === true || !id ? runs[runs.length - 1] : id;
  if (!pick) throw new Error('no run yet');
  return path.join(OUT, pick);
};

function showBest(id) {
  const b = JSON.parse(fs.readFileSync(path.join(runDir(id), 'best.json'), 'utf8'));
  console.log(`run ${b.id}: ${b.evaluated} designs${b.drawn ? `; the drawn one ${b.drawn.score.toFixed(2)}` : ''}`);
  b.best.slice(0, 5).forEach((r, i) => console.log(`${i + 1}. ${r.score.toFixed(2)}  ${r.summary}\n   ${Object.entries(r.terms).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`));
}

// The picked best designs and the drawn one again on a finer grid.
async function verify(id, vopts) {
  load();
  const dir = runDir(id);
  const b = JSON.parse(fs.readFileSync(path.join(dir, 'best.json'), 'utf8'));
  const picks = String(vopts.pick).split(',').map(Number).filter((i) => b.best[i - 1]);
  const list = [['drawn', DRAWN]].concat(picks.map((i) => [`best ${i}`, b.best[i - 1].key.split(',').map(Number)]));
  log(dir, `verify on ${vopts.cell} mm: ${list.map(([n]) => n).join(', ')}`);
  for (const [name, x] of list) {
    const e = await solveOne(x, path.join(dir, `verify-${vopts.cell}mm-${name.replace(' ', '')}`), Object.assign({}, vopts));
    log(dir, `${name}: ${e.score.total.toFixed(2)} (${Object.entries(e.score.terms).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}); ${describe(e.d)}`);
    if (e.res) log(dir, `  ${digestLine(e.res)}`);
  }
}

// The drawn design and the picked best ones in the coupled study of box and tower.
async function coupled(id, copts) {
  load();
  const dir = runDir(id);
  const b = JSON.parse(fs.readFileSync(path.join(dir, 'best.json'), 'utf8'));
  const picks = String(copts.pick).split(',').map(Number).filter((i) => b.best[i - 1]);
  const list = [['drawn', DRAWN]].concat(picks.map((i) => [`best${i}`, b.best[i - 1].key.split(',').map(Number)]));
  log(dir, `coupled check: ${list.map(([n]) => n).join(', ')}; ${copts.coarse} then ${copts.cell} mm, ${copts.jobs} jobs x ${copts.threads} threads`);
  const work = [];
  list.forEach(([name, x]) => {
    const d = D.decode(x);
    const built = D.build(BASE, d);
    if (built.checks.overlaps.length) throw new Error(`${name}: overlaps ${built.checks.overlaps.join('; ')}`);
    const cdir = path.join(dir, `coupled-${name}`);
    fs.mkdirSync(cdir, { recursive: true });
    const itemsPath = path.join(cdir, 'items.json');
    fs.writeFileSync(itemsPath, JSON.stringify(built.items));
    [...new Set([copts.coarse, copts.cell])].forEach((h) => {
      const r = spawnSync('node', ['tools/sim-export.js', '--project', 'lh-mvp', '--cell', String(h), '--dir', cdir, '--option', `boxItems=${itemsPath}`], { cwd: SP.ROOT, encoding: 'utf8' });
      if (r.status !== 0) throw new Error(`sim-export (${h} mm) failed: ${(r.stderr || r.stdout).trim().slice(-400)}`);
    });
    log(dir, `${name}: ${describe(d)}; grids written`);
    COUPLED_CASES.forEach((c) => work.push({ name, cdir, c }));
  });
  await Promise.all(Array.from({ length: Math.min(copts.jobs, work.length) }, async () => {
    while (work.length) {
      const w = work.shift();
      const [r] = await SR.runMany({ dir: w.cdir, cell: copts.cell, coarse: copts.coarse, jobs: 1, threads: copts.threads }, [w.c]);
      log(dir, `${w.name} ${w.c}: ${r.ok ? 'done' : 'FAILED'}`);
    }
  }));
  const res = {};
  COUPLED_CASES.forEach((c) => {
    log(dir, c);
    list.forEach(([name]) => {
      const f = path.join(dir, `coupled-${name}`, `${c}.json`);
      if (!fs.existsSync(f)) return;
      const s = JSON.parse(fs.readFileSync(f, 'utf8'));
      const link = (n) => (s.links || []).find((l) => l.name === n) || {};
      const am = s.airAroundMax || {};
      res[name] = res[name] || {};
      res[name][c] = { converged: s.converged, hose: { m3h: link('hose').m3h, t: link('hose').tA }, unit: { coolW: link('climate unit').coolW, heatW: link('climate unit').heatW }, box: s.zones && s.zones.box, airMax: am, parts: Object.fromEntries(Object.entries(s.parts || {}).map(([k, p]) => [k, p.max])) };
      log(dir, `  ${name}: box ${r1(s.zones.box.mean)} (max ${r1(s.zones.box.max)}), to tower ${r1(link('hose').tA)} C ${r1(link('hose').m3h)} m3/h, unit ${r1(link('climate unit').coolW)} W cool ${r1(link('climate unit').heatW)} W heat, camera ${r1(am.camera)}, lens ${r1(am.lens)}, devices max ${Object.entries(am).filter(([k]) => !['camera', 'lens', 'motor'].includes(k)).map(([k, t]) => `${k} ${r1(t)}`).join(' ')}${s.converged ? '' : ' (not converged)'}`);
    });
  });
  fs.writeFileSync(path.join(dir, 'coupled.json'), JSON.stringify(res, null, 1));
}

async function menu() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((resolve) => rl.question(q, (a) => resolve(a.trim())));
  const last = fs.existsSync(LAST) ? JSON.parse(fs.readFileSync(LAST, 'utf8')) : { choice: '2', opts: DEFAULTS, verify: VERIFY };
  console.log('Box tuning study (lh-mvp): the return hose and deflector plates, the components fixed\n  1. Check the drawn design in the box model\n  2. Run the genetic search\n  3. Show the best designs of a run\n  4. Solve the best designs again on a finer grid\n  5. Check the best designs in the coupled study of box and tower');
  const choice = (await ask(`Choice [${last.choice}]: `)) || last.choice;
  const opts = Object.assign({}, DEFAULTS, last.opts);
  if (choice === '1' || choice === '2') {
    const keys = choice === '1' ? ['cell', 'threads', 'maxIter'] : Object.keys(DEFAULTS);
    for (const k of keys) opts[k] = Number((await ask(`${k} [${opts[k]}]: `)) || opts[k]);
  }
  let id = null;
  if (choice === '3' || choice === '4' || choice === '5') id = (await ask(`run id [${last.run || 'latest'}]: `)) || last.run || true;
  const vopts = Object.assign({}, VERIFY, last.verify);
  const copts = Object.assign({}, COUPLED, last.coupled);
  if (choice === '5') {
    copts.pick = (await ask(`designs to check [${copts.pick}]: `)) || copts.pick;
    for (const k of ['cell', 'coarse', 'jobs', 'threads']) copts[k] = Number((await ask(`${k} [${copts[k]}]: `)) || copts[k]);
  }
  if (choice === '4') {
    vopts.pick = (await ask(`designs to solve again [${vopts.pick}]: `)) || vopts.pick;
    for (const k of ['cell', 'threads', 'maxIter']) vopts[k] = Number((await ask(`${k} [${vopts[k]}]: `)) || vopts[k]);
  }
  rl.close();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LAST, JSON.stringify({ choice, opts, verify: vopts, coupled: copts, run: typeof id === 'string' ? id : last.run }));
  if (choice === '1') return check(opts);
  if (choice === '2') return evolve(opts);
  if (choice === '3') return showBest(id);
  if (choice === '4') return verify(id, vopts);
  if (choice === '5') return coupled(id, copts);
  return null;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const opts = Object.assign({}, DEFAULTS, Object.fromEntries(Object.entries(o).filter(([k]) => k in DEFAULTS)));
  fs.mkdirSync(OUT, { recursive: true });
  if (o.check) return check(opts);
  if (o.run) return evolve(opts);
  if (o.best) return showBest(o.best);
  if (o.verify) return verify(o.verify, Object.assign({}, VERIFY, Object.fromEntries(Object.entries(o).filter(([k]) => k in VERIFY))));
  if (o.coupled) return coupled(o.coupled, Object.assign({}, COUPLED, Object.fromEntries(Object.entries(o).filter(([k]) => k in COUPLED))));
  return menu();
}

main().catch((err) => {
  console.error(`boxtune-run: ${err.stack || err.message}`);
  process.exit(1);
});
