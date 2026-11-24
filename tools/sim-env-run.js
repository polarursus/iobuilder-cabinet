#!/usr/bin/env node
// One run of a project's air study at an outside environment (Wiring.siteEnv fields), on the
// 8 mm grid: the sim config's runForEnv(env) gives the case, the solver (tools/sim/) solves it
// from the nearest study case's coarse solution, and the run is added to the on-demand index
// <sim dir>/ondemand/index.json (runs.json and the study's index.json stay as they are). The
// progress lines of the solver go to stdout; the last line is 'done <run id>' or 'error <text>'.
// Started by serve.py's job runner (tools/sim_jobs.py); also usable by hand:
//   node tools/sim-env-run.js --project lh-mvp --env '{"dayOfYear":191,...}' --job <id>
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const SP = require('./lib/sim-project.js');
const FP = require('./lib/sim-geometry.js');

const ROOT = SP.ROOT;
const BIN = path.join(ROOT, 'tools', 'sim', 'build', 'iobsim');
const KINDS = ['none', 'drizzle', 'rain', 'snow'];
const RANGES = { dayOfYear: [1, 365], hour: [0, 24], tOut: [-40, 55], rh: [0, 100], cloud: [0, 1], wind: [0, 40], visibility: [0.03, 50] };

function args(argv) {
  const o = { project: 'lh-mvp', env: null, job: null, threads: 8, maxIter: 1200, cell: 8 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--project') o.project = argv[++i];
    else if (a === '--env') o.env = argv[++i];
    else if (a === '--job') o.job = argv[++i];
    else if (a === '--threads') o.threads = Number(argv[++i]);
    else if (a === '--max-iter') o.maxIter = Number(argv[++i]);
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

// A clean env from untrusted JSON: the known fields only, numbers in range.
function cleanEnv(text) {
  const raw = JSON.parse(text);
  const env = {};
  Object.entries(RANGES).forEach(([k, [lo, hi]]) => {
    const v = Number(raw[k]);
    if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`env.${k} must be a number in ${lo}..${hi}`);
    env[k] = v;
  });
  const p = raw.precip || {};
  if (!KINDS.includes(p.kind)) throw new Error(`env.precip.kind must be one of ${KINDS.join(', ')}`);
  const rate = p.kind === 'none' ? 0 : Number(p.rate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 50) throw new Error('env.precip.rate must be a number in 0..50');
  env.precip = { kind: p.kind, rate };
  env.dayOfYear = Math.round(env.dayOfYear);
  return env;
}

// Study case whose coarse solution starts the run: by the unit's regime and the temperature.
function startCase(regime, tOut) {
  if (regime === 'cooling') return tOut >= 38 ? 'summer-peak' : 'summer-humid';
  return tOut <= -10 ? 'winter-night' : 'winter-fog';
}

function main() {
  const o = args(process.argv.slice(2));
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(o.project)) throw new Error('bad project id');
  if (!o.job || !/^[A-Za-z0-9-]{1,40}$/.test(o.job)) throw new Error('bad job id');
  const env = cleanEnv(o.env || '{}');
  const entry = SP.registry().projects.find((p) => p.id === o.project);
  if (!entry || !entry.sim) throw new Error(`project ${o.project} has no "sim" entry`);
  const W = SP.loadProject(entry);
  const cfg = W.siteSim;
  if (!cfg.runForEnv) throw new Error(`${entry.sim.config} has no runForEnv`);
  const simDir = path.join(ROOT, entry.sim.dir);
  const dir = path.join(simDir, 'ondemand');
  fs.mkdirSync(dir, { recursive: true });
  const grid = path.join(simDir, `grid-${o.cell}mm.json`);
  if (!fs.existsSync(grid)) {
    const r = spawnSync('node', [path.join(ROOT, 'tools', 'sim-export.js'), '--project', o.project, '--cell', String(o.cell)], { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) throw new Error('grid export failed');
  }
  const id = `ondemand.${o.job}`;
  const run = cfg.runForEnv(env, id);
  run.model = FP.model(run, JSON.parse(fs.readFileSync(grid, 'utf8')).geometry || null);
  const runsFile = path.join(dir, `${o.job}.runs.json`);
  fs.writeFileSync(runsFile, JSON.stringify({ project: entry.id, runs: [run] }));
  const settings = { threads: o.threads, maxIter: o.maxIter, minIter: 200, report: 25, writeState: false };
  const state = path.join(simDir, 'coarse', `${startCase(run.regime, env.tOut)}.coupled.state`);
  if (fs.existsSync(state)) settings.initFrom = state;
  const setFile = path.join(dir, `${o.job}.settings.json`);
  fs.writeFileSync(setFile, JSON.stringify(settings));
  console.log(`start ${id} regime ${run.regime} max ${o.maxIter}${settings.initFrom ? ` from ${path.basename(state)}` : ''}`);
  const stem = path.join(dir, o.job);
  const child = spawn(BIN, ['run', grid, runsFile, id, stem, setFile], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  const relay = (d) => process.stdout.write(d);
  child.stdout.on('data', relay);
  child.stderr.on('data', relay);
  const stop = () => child.kill('SIGTERM');
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  child.on('close', (code, signal) => {
    if (code !== 0 && code !== 2) {
      // Stopped or failed: nothing of the job stays.
      fs.readdirSync(dir).filter((f) => f.startsWith(`${o.job}.`)).forEach((f) => fs.rmSync(path.join(dir, f), { force: true }));
      console.log(signal ? `error stopped (${signal})` : `error solver exit ${code}`);
      process.exit(1);
    }
    const summary = JSON.parse(fs.readFileSync(`${stem}.json`, 'utf8'));
    const d = cfg.describe(run, summary);
    const indexFile = path.join(dir, 'index.json');
    let index = { runs: [] };
    try {
      index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    } catch (e) {
      index = { runs: [] };
    }
    index.runs = (index.runs || []).filter((r) => r.id !== id).concat([{
      id, title: run.title, group: d.group, label: d.label, line: d.line, converged: summary.converged, cellMm: summary.cellMm,
      summary: `ondemand/${o.job}.json`, field: `ondemand/${o.job}.field.json`, env, site: run.site || null, geometry: summary.geometry || null, model: summary.model || null, regime: run.regime, job: o.job, created: new Date().toISOString()
    }]);
    index.generated = new Date().toISOString();
    const tmp = `${indexFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(index, null, 1));
    fs.renameSync(tmp, indexFile);
    [runsFile, setFile].forEach((f) => fs.rmSync(f, { force: true }));
    console.log(`done ${id}`);
  });
}

try {
  main();
} catch (err) {
  console.log(`error ${err.message}`);
  process.exit(1);
}
