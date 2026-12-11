#!/usr/bin/env node
// Layout study of the lh-mvp electrical box (tools/boxgen/): a genetic search over the layout
// variants of layout.js, each solved in the box-only model (model.js, eval.js: the summer peak
// and the winter night with the heater on, the tower lumped) and scored by score.js. Run it
// without arguments for the menu; the last choices are offered again (projects/lh-mvp/boxgen/
// out/.last.json). Flags for scripted use: --check (the drawn layout through the box model),
// --run with --minutes 300 --jobs 10 --threads 2 --pop 40 --seed 1, --resume <run id>,
// --best [run id]. Runs go to projects/lh-mvp/boxgen/out/<run id>/ (gitignored): state.json
// every two minutes (resumable), log.txt, best.json (the ten best feasible layouts). The search is
// steady-state: many small solver jobs (the box grid gains little from more than two threads
// each) and no generation barrier.
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const SP = require('./lib/sim-project.js');
const L = require('./boxgen/layout.js');
const E = require('./boxgen/eval.js');
const S = require('./boxgen/score.js');
const { mulberry32 } = require('./fitgen/ga.js');

const OUT = path.join(SP.ROOT, 'projects', 'lh-mvp', 'boxgen', 'out');
const LAST = path.join(OUT, '.last.json');
const DEFAULTS = { minutes: 300, jobs: 10, threads: 2, pop: 40, seed: 1 };

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check' || a === '--run' || a === '--yes') o[a.slice(2)] = true;
    else if (a === '--resume') o.resume = argv[++i];
    else if (a === '--best') o.best = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    else if (['--minutes', '--jobs', '--threads', '--pop', '--seed'].includes(a)) o[a.slice(2)] = Number(argv[++i]);
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

const loadW = () => SP.loadProject(SP.registry().projects.find((p) => p.id === 'lh-mvp'), {});
const keyOf = (x) => x.map((v) => v.toFixed(3)).join(',');
const clamp = (v) => Math.min(1, Math.max(0, v));

function log(dir, line) {
  const text = `${new Date().toISOString().slice(11, 19)} ${line}`;
  console.log(text);
  if (dir) fs.appendFileSync(path.join(dir, 'log.txt'), `${text}\n`);
}

async function check(o) {
  const W = loadW();
  const dir = path.join(OUT, 'check');
  const t0 = Date.now();
  const res = await E.evaluate(W, L.baseline(W), dir, { threads: o.threads, maxIter: 400 });
  const r = (v) => Math.round(v * 10) / 10;
  Object.entries(res.runs).forEach(([k, d]) => log(null, `${k}: box air ${r(d.box.mean)} C (max ${r(d.box.max)}), tower intake ${r(d.tower.tIntake)} C at ${r(d.tower.m3h)} m3/h, return ${r(d.tower.tReturn)} C, unit cools ${r(d.unit.coolW)} W, layer sd ${r(d.spread.sd)} K; devices ${Object.entries(d.airMax).map(([n, t]) => `${n} ${r(t)}`).join(', ')}`));
  log(null, `drawn layout through the box model: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// Feasible starting layouts by rejection sampling, the rest random.
function seeds(W, n, rnd) {
  const out = [];
  for (let i = 0; i < 40000 && out.length < n; i++) {
    const x = L.GENES.map(() => rnd());
    if (!L.variant(W, x).checks.overlaps.length) out.push(x);
  }
  while (out.length < n) out.push(L.GENES.map(() => rnd()));
  return out;
}

function offspring(pop, n, rnd, sigma) {
  const pick = () => {
    let best = null;
    for (let i = 0; i < 3; i++) {
      const c = pop[Math.floor(rnd() * pop.length)];
      if (!best || c.score < best.score) best = c;
    }
    return best;
  };
  const kids = [];
  while (kids.length < n) {
    const a = pick().x;
    const b = pick().x;
    const x = a.map((va, i) => {
      const lo = Math.min(va, b[i]);
      const hi = Math.max(va, b[i]);
      const d = hi - lo;
      let v = lo - 0.3 * d + rnd() * (1.6 * d);
      if (rnd() < 2 / a.length) {
        const u = Math.max(1e-9, rnd());
        v += sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
      }
      return clamp(v);
    });
    kids.push(x);
  }
  return kids;
}

// Steady-state search: every job takes the next child as soon as it is free (no generation
// waits for its slowest run); a child replaces the worst of the population when it is better.
// The starting population is feasible random layouts.
async function evolve(o, resumeId) {
  const W = loadW();
  const id = resumeId || new Date().toISOString().replace(/[-:]/g, '').slice(0, 13);
  const dir = path.join(OUT, id);
  fs.mkdirSync(dir, { recursive: true });
  const statePath = path.join(dir, 'state.json');
  const st = resumeId ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : { id, opts: o, evals: 0, solved: 0, pop: [], cache: {}, history: [] };
  const opts = st.opts;
  const rnd = mulberry32(opts.seed + 7919 * st.evals);
  const deadline = Date.now() + opts.minutes * 60000;
  log(dir, `run ${id}: pop ${opts.pop}, ${opts.jobs} jobs x ${opts.threads} threads, ${opts.minutes} min${resumeId ? ` (resumed after ${st.evals} layouts)` : ''}`);
  const start = st.pop.length ? [] : seeds(W, opts.pop, rnd);
  let lastSave = Date.now();
  const save = () => {
    fs.writeFileSync(statePath, JSON.stringify(st));
    writeBest(dir, st);
    lastSave = Date.now();
  };
  const evalOne = async (x, wdir) => {
    const key = keyOf(x);
    if (st.cache[key]) return st.cache[key];
    const v = L.variant(W, x);
    let entry;
    if (v.checks.overlaps.length) {
      const sc = S.score(v.checks, null);
      entry = { score: sc.total, feasible: false, terms: sc.terms, overlaps: v.checks.overlaps.slice(0, 6) };
    } else {
      try {
        const res = await E.evaluate(W, v, wdir, { threads: opts.threads, maxIter: 400 });
        const sc = S.score(v.checks, res);
        entry = { score: sc.total, feasible: true, terms: sc.terms, checks: Object.assign({}, v.checks, { overlaps: undefined }), stubs: v.stubs, runs: res.runs };
        st.solved++;
      } catch (err) {
        entry = { score: 90, feasible: false, error: err.message.slice(0, 200) };
      }
    }
    st.cache[key] = entry;
    st.evals++;
    return entry;
  };
  const insert = (x, score) => {
    if (st.pop.some((p) => keyOf(p.x) === keyOf(x))) return;
    if (st.pop.length < opts.pop) st.pop.push({ x, score });
    else if (score < st.pop[st.pop.length - 1].score) st.pop[st.pop.length - 1] = { x, score };
    st.pop.sort((p, q) => p.score - q.score);
  };
  let reported = st.solved;
  await Promise.all(Array.from({ length: opts.jobs }, async (_, j) => {
    const wdir = path.join(dir, `work-${j}`);
    while (Date.now() < deadline) {
      let x;
      if (start.length) x = start.shift();
      else if (st.pop.length < 4) x = L.GENES.map(() => rnd());
      else x = offspring(st.pop, 1, rnd, 0.2 * Math.pow(0.93, st.evals / opts.pop))[0];
      const e = await evalOne(x, wdir);
      insert(x, e.score);
      if (st.solved - reported >= opts.jobs) {
        reported = st.solved;
        const feasible = st.pop.filter((p) => st.cache[keyOf(p.x)].feasible).length;
        st.history.push({ evals: st.evals, solved: st.solved, best: st.pop[0].score, feasible, at: Date.now() });
        log(dir, `${st.solved} solved, ${st.evals} layouts: best ${st.pop[0].score.toFixed(2)}, ${feasible}/${st.pop.length} feasible in the population`);
      }
      if (Date.now() - lastSave > 120000) save();
    }
  }));
  save();
  log(dir, `done: best ${st.pop[0].score.toFixed(2)} after ${st.solved} solved layouts; ${path.join(dir, 'best.json')}`);
}

function writeBest(dir, st) {
  const rows = Object.entries(st.cache).filter(([, e]) => e.feasible).sort((a, b) => a[1].score - b[1].score).slice(0, 10)
    .map(([key, e]) => {
      const x = key.split(',').map(Number);
      return { key, score: e.score, terms: e.terms, genes: Object.fromEntries(L.GENES.map((g, i) => [g.key, x[i]])), stubs: e.stubs, checks: e.checks, runs: e.runs };
    });
  fs.writeFileSync(path.join(dir, 'best.json'), JSON.stringify({ id: st.id, solved: st.solved, evaluated: Object.keys(st.cache).length, best: rows }, null, 1));
}

function showBest(id) {
  const runs = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((d) => fs.existsSync(path.join(OUT, d, 'best.json'))).sort() : [];
  const pick = id === true || !id ? runs[runs.length - 1] : id;
  if (!pick) return console.log('no run yet');
  const b = JSON.parse(fs.readFileSync(path.join(OUT, pick, 'best.json'), 'utf8'));
  console.log(`run ${b.id}: ${b.solved} solved, ${b.evaluated} layouts`);
  b.best.slice(0, 5).forEach((r, i) => console.log(`${i + 1}. ${r.score.toFixed(2)}  ${Object.entries(r.terms).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`));
}

async function menu() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((resolve) => rl.question(q, (a) => resolve(a.trim())));
  const last = fs.existsSync(LAST) ? JSON.parse(fs.readFileSync(LAST, 'utf8')) : { choice: '2', opts: DEFAULTS };
  console.log('Box layout study (lh-mvp)\n  1. Check the drawn layout in the box model\n  2. Run the genetic search\n  3. Resume a run\n  4. Show the best layouts of a run');
  const choice = (await ask(`Choice [${last.choice}]: `)) || last.choice;
  const opts = Object.assign({}, DEFAULTS, last.opts);
  if (choice === '2') {
    for (const k of ['minutes', 'jobs', 'threads', 'pop', 'seed']) opts[k] = Number((await ask(`${k} [${opts[k]}]: `)) || opts[k]);
  }
  let resumeId = null;
  if (choice === '3' || choice === '4') resumeId = (await ask(`run id [${last.run || 'latest'}]: `)) || last.run || true;
  rl.close();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LAST, JSON.stringify({ choice, opts, run: typeof resumeId === 'string' ? resumeId : last.run }));
  if (choice === '1') return check(opts);
  if (choice === '2') return evolve(opts, null);
  if (choice === '3') return evolve(opts, resumeId);
  if (choice === '4') return showBest(resumeId);
  return null;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const opts = Object.assign({}, DEFAULTS, Object.fromEntries(Object.entries(o).filter(([k]) => k in DEFAULTS)));
  fs.mkdirSync(OUT, { recursive: true });
  if (o.check) return check(opts);
  if (o.run) return evolve(opts, null);
  if (o.resume) return evolve(opts, o.resume);
  if (o.best) return showBest(o.best);
  return menu();
}

main().catch((err) => {
  console.error(`boxgen-run: ${err.stack || err.message}`);
  process.exit(1);
});
