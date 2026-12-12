#!/usr/bin/env node
// Layout study of the lh-mvp electrical box (tools/boxgen/): a genetic search over the layout
// variants of layout.js, each solved in the box-only model (model.js, eval.js: the summer peak
// and the winter night with the heater on, the tower lumped) and scored by score.js. Run it
// without arguments for the menu; the last choices are offered again (projects/lh-mvp/boxgen/
// out/.last.json). Flags for scripted use: --check (the drawn layout through the box model),
// --run with --minutes 300 --jobs 10 --threads 2 --pop 40 --seed 1 [--seed-from <run id>: start
// from the best layouts of an earlier run that pass today's rules, solved again], --resume <run id>,
// --best [run id], --verify [run id] with --pick 1,2,3 --cell 5 --coarse 8 --jobs 6 --threads 4.
// Runs go to projects/lh-mvp/boxgen/out/<run id>/ (gitignored): state.json every two minutes
// (resumable), log.txt, best.json (the ten best feasible layouts). The search is steady-state:
// many small solver jobs (the box grid gains little from more than two threads each) and no
// generation barrier. Verify takes the best layout of the chosen structural families (column
// sides, block order, box fans, baffle, return duct; listed best first) into the coupled study
// (projects/lh-mvp/tower-sim.js with --option boxVariant, solved as the study is: a coarse pass,
// then the fine grid) for the summer peak and the winter night with -EB3 held on, in
// <run id>/coupled-<n>/, and compares them with the study's runs of the drawn layout
// (coupled.json); --out <name> writes <name>-<n>/ and <name>.json instead.
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const SP = require('./lib/sim-project.js');
const L = require('./boxgen/layout.js');
const E = require('./boxgen/eval.js');
const S = require('./boxgen/score.js');
const { spawnSync } = require('child_process');
const { mulberry32 } = require('./fitgen/ga.js');
const SR = require('./sim-run.js');

const OUT = path.join(SP.ROOT, 'projects', 'lh-mvp', 'boxgen', 'out');
const LAST = path.join(OUT, '.last.json');
const DEFAULTS = { minutes: 300, jobs: 10, threads: 2, pop: 40, seed: 1 };
const VERIFY = { pick: '1,2,3', cell: 5, coarse: 8, jobs: 6, threads: 4 };
const VERIFY_CASES = ['summer-peak.coupled', 'winter-night.coupled.eb3-on'];
const STUDY = path.join(SP.ROOT, 'projects', 'lh-mvp', 'sim');

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check' || a === '--run' || a === '--yes') o[a.slice(2)] = true;
    else if (a === '--resume') o.resume = argv[++i];
    else if (a === '--best' || a === '--verify') o[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    else if (a === '--pick') o.pick = argv[++i];
    else if (a === '--out') o.out = argv[++i];
    else if (a === '--seed-from') o.seedFrom = argv[++i];
    else if (['--minutes', '--jobs', '--threads', '--pop', '--seed', '--cell', '--coarse'].includes(a)) o[a.slice(2)] = Number(argv[++i]);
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

// Feasible starting layouts: the best of an earlier run that pass today's rules (up to half),
// then rejection sampling, the rest random.
function seeds(W, n, rnd, from) {
  const out = [];
  if (from) {
    const old = JSON.parse(fs.readFileSync(path.join(OUT, from, 'state.json'), 'utf8'));
    // An old layout that breaks only today's heater rule comes back with the heater moved along
    // the floor to the first place that passes. The best of each structural family first, then
    // the rest by score.
    const hi = L.GENES.findIndex((g) => g.key === 'heaterX');
    const keys = new Set();
    const fams = new Set();
    const ranked = Object.entries(old.cache).filter(([, e]) => e.feasible).sort((a, b) => a[1].score - b[1].score).map(([key]) => key.split(',').map(Number));
    [true, false].forEach((firstOfFamily) => ranked.forEach((x) => {
      if (out.length >= n / 2 || (firstOfFamily && fams.has(familyOf(x)))) return;
      const tries = [x].concat([0.95, 0.85, 0.75].map((h) => x.map((v, i) => (i === hi ? h : v))));
      const ok = tries.find((t) => !L.variant(W, t).checks.overlaps.length);
      if (!ok || keys.has(keyOf(ok))) return;
      keys.add(keyOf(ok));
      fams.add(familyOf(x));
      out.push(ok);
    }));
  }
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
  log(dir, `run ${id}: pop ${opts.pop}, ${opts.jobs} jobs x ${opts.threads} threads, ${opts.minutes} min${resumeId ? ` (resumed after ${st.evals} layouts)` : ''}${opts.seedFrom && !resumeId ? `, seeded from ${opts.seedFrom}` : ''}`);
  const start = st.pop.length ? [] : seeds(W, opts.pop, rnd, opts.seedFrom);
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

// Structural family of a layout: the gene switches that change what is built.
const SWITCHES = [
  ['mirror', 'narrow column on the unit side', 'wide column on the unit side'],
  ['boardTop', 'supply row low, board above', 'board low, supply row above'],
  ['iepTop', '-KF5 above the drive', 'drive above -KF5'],
  ['fan2', '-GQ2', null], ['fan3', '-GQ3', null],
  ['baffle', 'baffle', 'no baffle'],
  ['retDuct', 'return duct', 'return straight in']
];
function familyOf(x) {
  const g = Object.fromEntries(L.GENES.map((gn, i) => [gn.key, x[i] >= 0.5]));
  const words = SWITCHES.map(([k, on, off]) => (g[k] ? on : off)).filter(Boolean);
  if (!g.fan2 && !g.fan3) words.splice(3, 0, 'no box fan');
  return words.join(', ');
}
function families(st) {
  const seen = new Map();
  Object.entries(st.cache).filter(([, e]) => e.feasible).sort((a, b) => a[1].score - b[1].score).forEach(([key, e]) => {
    const x = key.split(',').map(Number);
    const f = familyOf(x);
    if (!seen.has(f)) seen.set(f, { family: f, key, x, score: e.score, count: 0 });
    seen.get(f).count++;
  });
  return [...seen.values()];
}
function runDir(id) {
  const runs = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((d) => fs.existsSync(path.join(OUT, d, 'state.json'))).sort() : [];
  const pick = id === true || !id ? runs[runs.length - 1] : id;
  if (!pick) throw new Error('no run yet');
  return path.join(OUT, pick);
}

function exportCoupled(dir, variantPath, h) {
  const r = spawnSync('node', ['tools/sim-export.js', '--project', 'lh-mvp', '--cell', String(h), '--dir', dir, '--option', `boxVariant=${variantPath}`], { cwd: SP.ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`sim-export (${h} mm) failed: ${(r.stderr || r.stdout).trim().slice(-400)}`);
}

// The numbers compared between a variant's coupled run and the study's drawn layout; ret: the
// return duct's air boxes (enclosure frame), left out of the device layer's spread.
function coupledDigest(stem, W, ret = []) {
  const s = JSON.parse(fs.readFileSync(`${stem}.json`, 'utf8'));
  const g = JSON.parse(fs.readFileSync(path.join(path.dirname(stem), `grid-${s.cellMm}mm.json`), 'utf8')).grid;
  const link = (n) => (s.links || []).find((l) => l.name === n) || {};
  const pick = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, Math.round(v * 10) / 10]));
  return {
    converged: s.converged, iterations: s.iterations, geometry: s.geometry,
    hose: { m3h: link('hose').m3h, tTaken: link('hose').tA }, ret: { m3h: link('conduit').m3h, tIn: link('conduit').tIn },
    unit: { coolW: link('climate unit').coolW, heatW: link('climate unit').heatW }, heater: { tOut: link('-EB3').tIn, heatW: link('-EB3').heatW },
    zones: Object.fromEntries(Object.entries(s.zones || {}).map(([k, z]) => [k, { mean: Math.round(z.mean * 10) / 10, max: Math.round(z.max * 10) / 10 }])),
    air: pick(s.airAround), airMax: pick(s.airAroundMax),
    parts: Object.fromEntries(Object.entries(s.parts || {}).map(([k, p]) => [k, Math.round(p.max * 10) / 10])),
    spread: E.fieldSpread(stem, g, E.deviceLayer(W, 200), ret.map((b) => E.encToSite(W, b)))
  };
}

async function verify(o) {
  const dir = runDir(o.verify);
  const out = o.out || 'coupled';
  const st = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
  const fams = families(st);
  fams.slice(0, 8).forEach((f, i) => log(null, `${i + 1}. ${f.score.toFixed(2)}  ${f.family} (${f.count} solved)`));
  // A pick is a family's number, optionally with gene overrides: 1:heaterX=0.95:boardX=0.6.
  const picks = String(o.pick || VERIFY.pick).split(',').map((tok) => {
    const [n, ...sets] = tok.trim().split(':');
    const f = fams[Number(n) - 1];
    if (!f || !sets.length) return f;
    const x = f.x.slice();
    sets.forEach((s) => {
      const [k, val] = s.split('=');
      const i = L.GENES.findIndex((g) => g.key === k);
      if (i < 0 || !Number.isFinite(Number(val))) throw new Error(`pick ${tok}: no gene ${k} or no value`);
      x[i] = Number(val);
    });
    const key = keyOf(x);
    return { family: `${f.family}; ${sets.join(', ')}`, key, x, score: st.cache[key] ? st.cache[key].score : NaN, count: 0 };
  }).filter(Boolean);
  const W = loadW();
  const cfg = { cell: o.cell || VERIFY.cell, coarse: o.coarse || VERIFY.coarse, jobs: o.jobs || VERIFY.jobs, threads: o.threads || VERIFY.threads };
  log(dir, `coupled check of ${picks.length} layouts: ${cfg.coarse} then ${cfg.cell} mm, ${cfg.jobs} jobs x ${cfg.threads} threads`);
  const work = [];
  picks.forEach((f, n) => {
    const v = L.variant(W, f.x);
    if (v.checks.overlaps.length) throw new Error(`${f.family}: overlaps ${v.checks.overlaps.join('; ')}`);
    const cdir = path.join(dir, `${out}-${n + 1}`);
    fs.mkdirSync(cdir, { recursive: true });
    const variantPath = path.join(cdir, 'variant.json');
    fs.writeFileSync(variantPath, JSON.stringify({ family: f.family, score: f.score, key: f.key, genes: v.genes, stubs: v.stubs, checks: Object.assign({}, v.checks, { overlaps: undefined }), items: v.items, cold: v.cold, ret: v.ret, fans: v.fans, baffle: v.baffle, heater: v.heater, filter: v.filter, boosters: v.boosters }));
    [...new Set([cfg.coarse, cfg.cell])].forEach((h) => exportCoupled(cdir, variantPath, h));
    log(dir, `${out}-${n + 1}: ${f.family} (${f.score.toFixed(2)}), grids written`);
    VERIFY_CASES.forEach((id) => work.push({ cdir, id }));
  });
  const queue = work.slice();
  await Promise.all(Array.from({ length: Math.min(cfg.jobs, queue.length) }, async () => {
    while (queue.length) {
      const w = queue.shift();
      const [r] = await SR.runMany({ dir: w.cdir, cell: cfg.cell, coarse: cfg.coarse, jobs: 1, threads: cfg.threads }, [w.id]);
      log(dir, `${path.basename(w.cdir)} ${w.id}: ${r.ok ? 'done' : 'FAILED'}`);
    }
  }));
  const res = { drawn: {}, layouts: [] };
  const drawnRet = ['ret-duct-foot', 'ret-duct', 'ret-duct-top'].map((ref) => L.boxOfRef(L.items(W), ref)).filter(Boolean);
  VERIFY_CASES.forEach((id) => { res.drawn[id] = coupledDigest(path.join(STUDY, id), W, drawnRet); });
  picks.forEach((f, n) => {
    const cdir = path.join(dir, `${out}-${n + 1}`);
    const runs = {};
    const ret = L.variant(W, f.x).ret;
    VERIFY_CASES.forEach((id) => { if (fs.existsSync(path.join(cdir, `${id}.json`))) runs[id] = coupledDigest(path.join(cdir, id), W, ret ? ret.body : []); });
    res.layouts.push({ n: n + 1, family: f.family, score: f.score, key: f.key, runs });
  });
  fs.writeFileSync(path.join(dir, `${out}.json`), JSON.stringify(res, null, 1));
  const r1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');
  VERIFY_CASES.forEach((id) => {
    log(dir, id);
    [['drawn', res.drawn[id]]].concat(res.layouts.map((l) => [`${l.n}`, l.runs[id]])).forEach(([name, d]) => {
      if (!d) return;
      log(dir, `  ${name}: box ${r1(d.zones.box.mean)} (max ${r1(d.zones.box.max)}), layer sd ${r1(d.spread.sd)} p05-p95 ${r1(d.spread.p05)}-${r1(d.spread.p95)}, to tower ${r1(d.hose.tTaken)} C ${r1(d.hose.m3h)} m3/h, unit ${r1(d.unit.coolW)} W cool ${r1(d.unit.heatW)} W heat, camera ${r1(d.air.camera)}, devices max ${Object.entries(d.airMax).filter(([k]) => !['camera', 'lens', 'motor'].includes(k)).map(([k, t]) => `${k} ${r1(t)}`).join(' ')}${d.converged ? '' : ' (not converged)'}`);
    });
  });
  log(dir, `comparison: ${path.join(dir, `${out}.json`)}`);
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
  console.log('Box layout study (lh-mvp)\n  1. Check the drawn layout in the box model\n  2. Run the genetic search\n  3. Resume a run\n  4. Show the best layouts of a run\n  5. Check the best layouts in the coupled study');
  const choice = (await ask(`Choice [${last.choice}]: `)) || last.choice;
  const opts = Object.assign({}, DEFAULTS, last.opts);
  if (choice === '2') {
    for (const k of ['minutes', 'jobs', 'threads', 'pop', 'seed']) opts[k] = Number((await ask(`${k} [${opts[k]}]: `)) || opts[k]);
  }
  let resumeId = null;
  if (choice === '3' || choice === '4' || choice === '5') resumeId = (await ask(`run id [${last.run || 'latest'}]: `)) || last.run || true;
  const vopts = Object.assign({}, VERIFY, last.verify);
  if (choice === '5') {
    families(JSON.parse(fs.readFileSync(path.join(runDir(resumeId), 'state.json'), 'utf8'))).slice(0, 8).forEach((f, i) => console.log(`  ${i + 1}. ${f.score.toFixed(2)}  ${f.family}`));
    vopts.pick = (await ask(`families to check [${vopts.pick}]: `)) || vopts.pick;
    for (const k of ['cell', 'coarse', 'jobs', 'threads']) vopts[k] = Number((await ask(`${k} [${vopts[k]}]: `)) || vopts[k]);
  }
  rl.close();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LAST, JSON.stringify({ choice, opts, verify: vopts, run: typeof resumeId === 'string' ? resumeId : last.run }));
  if (choice === '1') return check(opts);
  if (choice === '2') return evolve(opts, null);
  if (choice === '3') return evolve(opts, resumeId);
  if (choice === '4') return showBest(resumeId);
  if (choice === '5') return verify(Object.assign({ verify: resumeId }, vopts));
  return null;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const opts = Object.assign({}, DEFAULTS, Object.fromEntries(Object.entries(o).filter(([k]) => k in DEFAULTS)), o.seedFrom ? { seedFrom: o.seedFrom } : {});
  fs.mkdirSync(OUT, { recursive: true });
  if (o.check) return check(opts);
  if (o.run) return evolve(opts, null);
  if (o.resume) return evolve(opts, o.resume);
  if (o.best) return showBest(o.best);
  if (o.verify) return verify(o);
  return menu();
}

main().catch((err) => {
  console.error(`boxgen-run: ${err.stack || err.message}`);
  process.exit(1);
});
