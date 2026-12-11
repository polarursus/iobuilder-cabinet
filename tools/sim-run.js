#!/usr/bin/env node
// Flow and heat study of a project's site assembly with the native solver (tools/sim/). Run it
// without arguments for the menu; the last choices are offered again (saved in the project's sim
// folder, .last.json). Steps: build the solver (make), export the geometry (tools/sim-export.js),
// validate the solver (de Vahl Davis cavity), run the study or one run (a coarse grid first, then
// the fine grid started from it), collect the results into index.json for the page.
// Flags for scripted use: --build --export --validate --all --run <id> --collect, with
// --project <id> --cell <mm> --coarse <mm> --jobs <n> --yes. At most 16 threads in total.
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BIN = path.join(ROOT, 'tools', 'sim', 'build', 'iobsim');
const MAX_THREADS = 16;

function parseArgs(argv) {
  const o = { steps: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--build', '--export', '--validate', '--all', '--collect'].includes(a)) o.steps.push(a.slice(2));
    else if (a === '--run') o.steps.push(`run:${argv[++i]}`);
    else if (a === '--project') o.project = argv[++i];
    else if (a === '--cell') o.cell = Number(argv[++i]);
    else if (a === '--coarse') o.coarse = Number(argv[++i]);
    else if (a === '--jobs') o.jobs = Number(argv[++i]);
    else if (a === '--yes') o.yes = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

function ask(rl, q) {
  return new Promise((resolve) => rl.question(q, (a) => resolve(a.trim())));
}

function sh(cmd, args, opts) {
  const r = spawnSync(cmd, args, Object.assign({ stdio: 'inherit', cwd: ROOT }, opts || {}));
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`);
}

function build() {
  console.log('Building the solver (make -C tools/sim)');
  sh('make', ['-C', 'tools/sim', `-j${MAX_THREADS}`]);
}

function exportGrid(ctx, cell) {
  sh('node', ['tools/sim-export.js', '--project', ctx.entry.id, '--cell', String(cell)]);
}

function settingsFile(ctx, name, obj) {
  const p = path.join(ctx.dir, 'settings', `${name}.json`);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(obj));
  return p;
}

// One solver process; resolves with its exit code (2 = not converged), streams to the log.
function solve(args, label) {
  return new Promise((resolve) => {
    const child = spawn(BIN, args, { cwd: ROOT });
    let last = '';
    const out = (d) => {
      const lines = String(d).split('\n').filter(Boolean);
      if (lines.length) last = lines[lines.length - 1];
    };
    child.stdout.on('data', out);
    child.stderr.on('data', (d) => process.stderr.write(`[${label}] ${d}`));
    const tick = setInterval(() => { if (last) console.log(`[${label}] ${last.trim()}`); }, 60000);
    child.on('close', (code) => {
      clearInterval(tick);
      console.log(`[${label}] ${last.trim()} (exit ${code})`);
      resolve(code);
    });
  });
}

async function runOne(ctx, id, threads) {
  const coarseDir = path.join(ctx.dir, 'coarse');
  fs.mkdirSync(coarseDir, { recursive: true });
  const t0 = Date.now();
  const cs = settingsFile(ctx, `coarse-${id}`, { threads, maxIter: 1200, minIter: 250, report: 50 });
  const grid = (h) => path.join(ctx.dir, `grid-${h}mm.json`);
  const runs = path.join(ctx.dir, 'runs.json');
  // A converged coarse pass newer than its grid and the runs is used again.
  const stem = path.join(coarseDir, id);
  const newer = (a, b) => fs.existsSync(a) && fs.existsSync(b) && fs.statSync(a).mtimeMs > fs.statSync(b).mtimeMs;
  let reuse = false;
  try {
    reuse = newer(`${stem}.state`, grid(ctx.coarse)) && newer(`${stem}.state`, runs) && JSON.parse(fs.readFileSync(`${stem}.json`, 'utf8')).converged;
  } catch (e) {
    reuse = false;
  }
  if (reuse) {
    console.log(`[${id} ${ctx.coarse} mm] converged pass of ${new Date(fs.statSync(`${stem}.state`).mtimeMs).toISOString()} used again`);
  } else {
    const c1 = await solve(['run', grid(ctx.coarse), runs, id, stem, cs], `${id} ${ctx.coarse} mm`);
    if (c1 === 1) return { id, ok: false };
  }
  if (ctx.cell === ctx.coarse) {
    ['json', 'field.json', 'field.bin', 'log'].forEach((ext) => fs.copyFileSync(path.join(coarseDir, `${id}.${ext}`), path.join(ctx.dir, `${id}.${ext}`)));
  } else {
    // The fine grid starts from the coarse fields (velocities made mass conserving on it) and
    // solves the energy every second iteration.
    // At most 260 iterations: the summary says whether the run met the tolerances, and its
    // history how much the temperatures still moved.
    const fs2 = settingsFile(ctx, `fine-${id}`, {
      threads, maxIter: 260, minIter: 120, report: 25, energyEvery: 2, tMaxIt: 10, pMaxIt: 30,
      tempTol: 0.03, massTol: 0.03, balanceTol: 0.03, initFrom: path.join(coarseDir, `${id}.state`), writeState: false
    });
    const c2 = await solve(['run', grid(ctx.cell), runs, id, path.join(ctx.dir, id), fs2], `${id} ${ctx.cell} mm`);
    if (c2 === 1) return { id, ok: false };
  }
  console.log(`${id}: ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  return { id, ok: true };
}

async function runMany(ctx, ids) {
  const jobs = Math.max(1, Math.min(ctx.jobs, ids.length));
  const threads = ctx.threads || Math.floor(MAX_THREADS / jobs);
  const queue = ids.slice();
  const done = [];
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (queue.length) done.push(await runOne(ctx, queue.shift(), threads));
  }));
  return done;
}

// Cavity validation through the same code path: mean Nusselt number of the hot wall against
// de Vahl Davis (1983).
const DVD = [[1e3, 1.118], [1e4, 2.243], [1e5, 4.519], [1e6, 8.800]];
function validate(ctx) {
  const rows = [];
  DVD.forEach(([ra, ref]) => {
    [32, 64, 128].forEach((cells) => {
      if (ra >= 1e6 && cells < 64) return;
      const set = settingsFile(ctx, 'cavity', { threads: 4, maxIter: 60000, minIter: 400 });
      const r = spawnSync(BIN, ['cavity', String(ra), String(cells), set], { cwd: ROOT, encoding: 'utf8' });
      const line = (r.stdout || '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
      if (!line) throw new Error(`cavity Ra ${ra} failed: ${r.stderr}`);
      const res = JSON.parse(line);
      rows.push(Object.assign(res, { reference: ref, error: res.NuHot / ref - 1 }));
      console.log(`Ra ${ra.toExponential(0)}, ${cells} cells: Nu ${res.NuHot.toFixed(3)} (de Vahl Davis ${ref}), ${((res.NuHot / ref - 1) * 100).toFixed(1)} %, ${res.seconds} s`);
    });
  });
  fs.writeFileSync(path.join(ctx.dir, 'validation.json'), JSON.stringify({ case: 'de Vahl Davis square cavity, Pr 0.71, first-order upwind, laminar, resolved wall conduction', rows }, null, 1));
}

function collect(ctx) {
  const cfg = ctx.W.siteSim;
  const runs = JSON.parse(fs.readFileSync(path.join(ctx.dir, 'runs.json'), 'utf8')).runs;
  const valPath = path.join(ctx.dir, 'validation.json');
  const validation = fs.existsSync(valPath) ? JSON.parse(fs.readFileSync(valPath, 'utf8')) : null;
  const done = runs.filter((r) => fs.existsSync(path.join(ctx.dir, `${r.id}.json`)) && fs.existsSync(path.join(ctx.dir, `${r.id}.field.json`)));
  const summaries = new Map();
  const items = done.map((r) => {
    const summary = JSON.parse(fs.readFileSync(path.join(ctx.dir, `${r.id}.json`), 'utf8'));
    summaries.set(r.id, summary);
    const d = cfg.describe(r, summary);
    return Object.assign({ id: r.id, title: summary.title, group: d.group, label: d.label, line: d.line, converged: summary.converged, cellMm: summary.cellMm, summary: `${r.id}.json`, field: `${r.id}.field.json`, compare: d.compare },
      r.case ? { case: r.case } : {}, r.variant ? { variant: r.variant } : {}, r.env ? { env: r.env } : {}, r.site ? { site: r.site } : {},
      { geometry: summary.geometry || null, model: summary.model || null });
  });
  // The study's model as exported now (grid and runs.json): its geometry, the model of each run
  // (a variant has its own) and of a run at an environment (the cases without a variant); a run
  // computed on another one is stale.
  const gridPath = path.join(ctx.dir, `grid-${ctx.cell}mm.json`);
  const fingerprint = {
    geometry: fs.existsSync(gridPath) ? JSON.parse(fs.readFileSync(gridPath, 'utf8')).geometry || null : null,
    model: (runs.find((r) => !r.variant && r.model) || {}).model || null,
    models: Object.fromEntries(runs.filter((r) => r.model).map((r) => [r.id, r.model]))
  };
  const index = Object.assign({ generated: new Date().toISOString(), fingerprint, runs: items, validation }, cfg.index(items, validation, summaries));
  fs.writeFileSync(path.join(ctx.dir, 'index.json'), JSON.stringify(index, null, 1));
  console.log(`index.json: ${items.length} of ${runs.length} runs`);
}

async function menu(ctx, last) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log(`\nFlow and heat study: ${ctx.entry.title}\n  results in ${path.relative(ROOT, ctx.dir)}/`);
    console.log('  1) Build the solver\n  2) Export the geometry\n  3) Validate the solver (heated cavity)\n  4) Run the whole study\n  5) Run one case\n  6) Collect the results for the page\n  7) All of it: build, export, validate, study, collect\n  0) Quit');
    const choice = (await ask(rl, `Choice [${last.choice || 7}]: `)) || String(last.choice || 7);
    if (choice === '0') return [];
    last.choice = Number(choice);
    const cell = Number((await ask(rl, `Fine cell size, 3-8 mm [${last.cell || 4}]: `)) || last.cell || 4);
    const coarse = Number((await ask(rl, `Coarse cell size for the first pass [${last.coarse || 8}]: `)) || last.coarse || 8);
    const jobs = Number((await ask(rl, `Runs at the same time (16 threads shared) [${last.jobs || 2}]: `)) || last.jobs || 2);
    Object.assign(last, { cell, coarse, jobs });
    Object.assign(ctx, { cell, coarse, jobs });
    let steps = { 1: ['build'], 2: ['export'], 3: ['validate'], 4: ['all', 'collect'], 6: ['collect'], 7: ['build', 'export', 'validate', 'all', 'collect'] }[choice];
    if (choice === '5') {
      const runs = JSON.parse(fs.readFileSync(path.join(ctx.dir, 'runs.json'), 'utf8')).runs;
      runs.forEach((r, i) => console.log(`  ${i + 1}) ${r.id}`));
      const k = Number((await ask(rl, `Run [${last.run || 1}]: `)) || last.run || 1);
      last.run = k;
      steps = [`run:${runs[k - 1].id}`, 'collect'];
    }
    if (!steps) return [];
    if (steps.some((s) => s === 'all' || s.startsWith('run:'))) {
      const yes = await ask(rl, 'This replaces the stored results of those runs. Go on? [y/N] ');
      if (!/^y/i.test(yes)) return [];
    }
    return steps;
  } finally {
    rl.close();
  }
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const reg = require('./lib/sim-project.js').registry();
  const entry = reg.projects.find((p) => p.id === (o.project || 'lh-mvp'));
  if (!entry || !entry.sim) throw new Error(`project ${o.project || 'lh-mvp'} has no "sim" entry in projects/registry.js`);
  const dir = path.join(ROOT, entry.sim.dir);
  fs.mkdirSync(dir, { recursive: true });
  const lastPath = path.join(dir, '.last.json');
  let last = {};
  try {
    last = JSON.parse(fs.readFileSync(lastPath, 'utf8'));
  } catch (e) {
    last = {};
  }
  const W = require('./lib/sim-project.js').loadProject(entry);
  const ctx = { entry, dir, W, cell: o.cell || last.cell || 4, coarse: o.coarse || last.coarse || 8, jobs: o.jobs || last.jobs || 2 };
  let steps = o.steps;
  if (!steps.length) steps = await menu(ctx, last);
  fs.writeFileSync(lastPath, JSON.stringify(last));
  for (const s of steps) {
    if (s === 'build') build();
    else if (s === 'export') [...new Set([ctx.coarse, ctx.cell])].forEach((h) => exportGrid(ctx, h));
    else if (s === 'validate') validate(ctx);
    else if (s === 'all') {
      const runs = JSON.parse(fs.readFileSync(path.join(dir, 'runs.json'), 'utf8')).runs;
      const res = await runMany(ctx, runs.map((r) => r.id));
      res.filter((r) => !r.ok).forEach((r) => console.log(`FAILED: ${r.id}`));
    } else if (s.startsWith('run:')) await runMany(ctx, [s.slice(4)]);
    else if (s === 'collect') collect(ctx);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`sim-run: ${err.message}`);
    process.exit(1);
  });
}

// For other runners (tools/boxgen-run.js): runMany(ctx, ids) with ctx { dir (grid-<h>mm.json,
// runs.json), cell, coarse, jobs, threads? }.
module.exports = { runMany };
