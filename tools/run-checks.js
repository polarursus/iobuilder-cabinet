#!/usr/bin/env node
// Runs the headless checks of tools/checks/list.js in Node.js for every project of
// projects/registry.js (the checks its entry lists, with CABINET_PROJECT set to its folder) and
// compares each output with its golden copy in tools/golden/<project>/. A check passes when its
// output, stderr and exit code are the same as the golden ones; a check's own exit code 1 (it
// found errors) is reported, and stays a pass while the golden run had the same errors.
// Usage: node tools/run-checks.js                       all projects, compared with golden
//        node tools/run-checks.js --project lh-poc      one project (a,b for several)
//        node tools/run-checks.js --only a,b            some of the checks
//        node tools/run-checks.js --update-golden       write the outputs as the new golden ones
// Exit code: 0 all same as golden, 1 a check differs or failed to run, 2 no golden yet.
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { CHECKS } = require('./checks/list.js');
const { diffLines } = require('./checks/text-diff.js');

const ROOT = path.resolve(__dirname, '..');
const GOLDEN_ROOT = path.join(__dirname, 'golden');
const TIMEOUT_MS = 300000;

function readRegistry() {
  global.window = global;
  require(path.join(ROOT, 'projects', 'registry.js'));
  return global.Wiring.projectRegistry;
}

function option(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] || '' : null;
}

function run(check, project) {
  const t0 = Date.now();
  const env = Object.assign({}, process.env, { CABINET_PROJECT: `projects/${project}` });
  const res = spawnSync(process.execPath, [check.script, ...check.args], { cwd: ROOT, env, encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 256 * 1024 * 1024 });
  const ms = Date.now() - t0;
  if (res.error) return { ms, failed: `could not run: ${res.error.message}` };
  let out = res.stdout || '';
  if (check.normalize) out = check.normalize(out);
  if (check.json) {
    try {
      out = `${JSON.stringify(JSON.parse(out), null, 1)}\n`;
    } catch (err) {
      return { ms, exit: res.status, stderr: res.stderr || '', failed: `output is not JSON: ${err.message}` };
    }
  }
  let headline = null;
  try {
    headline = check.headline(out);
  } catch (err) {
    return { ms, exit: res.status, stderr: res.stderr || '', out, failed: `headline: ${err.message}` };
  }
  return { ms, exit: res.status, stderr: res.stderr || '', out, headline };
}

const goldenFile = (dir, check) => path.join(dir, `${check.name}.${check.json ? 'json' : 'txt'}`);

function formatHeadline(h) {
  if (!h) return '';
  return Object.entries(h).map(([k, v]) => {
    if (Array.isArray(v)) return `${k} [${v.join('; ')}]`;
    if (v && typeof v === 'object') return `${k} ${Object.entries(v).map(([a, b]) => `${a} ${b}`).join(', ')}`;
    return `${k} ${v}`;
  }).join(', ');
}

function readSummary(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return null;
  }
}

// Runs the checks of one project; returns { count, bad, ms }.
function runProject(project, checks, update) {
  const dir = path.join(GOLDEN_ROOT, project);
  const summaryFile = path.join(dir, 'summary.json');
  const summary = readSummary(summaryFile);
  console.log(`== ${project}`);
  if (!update && !summary) {
    console.log(`no golden outputs in ${path.relative(ROOT, dir)}; run with --update-golden on a verified state first`);
    return { count: 0, bad: 0, ms: 0, missing: true };
  }
  const results = checks.map((check) => Object.assign({ check }, run(check, project)));
  let bad = 0;
  console.log(`${'check'.padEnd(16)} ${'exit'.padStart(4)}  ${'golden'.padEnd(8)} headline`);
  results.forEach((r) => {
    const g = summary && summary.checks ? summary.checks[r.check.name] : null;
    let verdict;
    let detail = [];
    if (r.failed) {
      verdict = 'FAILED';
      detail.push(r.failed);
    } else if (update) {
      verdict = 'written';
    } else if (!g || !fs.existsSync(goldenFile(dir, r.check))) {
      verdict = 'NO GOLD';
    } else {
      const gold = fs.readFileSync(goldenFile(dir, r.check), 'utf8');
      if (gold !== r.out) detail = detail.concat(['output differs from golden:'], diffLines(gold, r.out, 20).map((l) => `  ${l}`));
      if (g.exit !== r.exit) detail.push(`exit code ${r.exit}, golden ${g.exit}`);
      if ((g.stderr || '') !== r.stderr) detail.push('stderr differs from golden:', ...diffLines(g.stderr || '', r.stderr, 10).map((l) => `  ${l}`));
      verdict = detail.length ? 'DIFFERS' : 'same';
    }
    if (verdict !== 'same' && verdict !== 'written') bad++;
    console.log(`${r.check.name.padEnd(16)} ${String(r.exit === undefined ? '-' : r.exit).padStart(4)}  ${verdict.padEnd(8)} ${formatHeadline(r.headline)}`);
    detail.forEach((l) => console.log(`    ${l}`));
    if (r.stderr && verdict !== 'DIFFERS') console.log(`    stderr: ${r.stderr.trim().split('\n').slice(0, 3).join(' | ')}`);
  });

  if (update) {
    const ok = results.filter((r) => !r.failed);
    fs.mkdirSync(dir, { recursive: true });
    const next = { checks: Object.assign({}, summary && summary.checks) };
    ok.forEach((r) => {
      fs.writeFileSync(goldenFile(dir, r.check), r.out);
      next.checks[r.check.name] = { title: r.check.title, script: r.check.script, args: r.check.args, exit: r.exit, stderr: r.stderr, headline: r.headline };
    });
    const ordered = { checks: {} };
    CHECKS.forEach((c) => { if (next.checks[c.name]) ordered.checks[c.name] = next.checks[c.name]; });
    fs.writeFileSync(summaryFile, `${JSON.stringify(ordered, null, 1)}\n`);
    console.log(`golden outputs written for ${ok.length} check(s) in ${path.relative(ROOT, dir)}`);
  }
  return { count: results.length, bad, ms: results.reduce((a, r) => a + (r.ms || 0), 0) };
}

function main() {
  const args = process.argv.slice(2);
  const update = args.includes('--update-golden');
  const only = option(args, '--only');
  const names = only ? only.split(',').filter(Boolean) : null;
  const unknown = (names || []).filter((n) => !CHECKS.some((c) => c.name === n));
  if (unknown.length) {
    console.error(`unknown check(s): ${unknown.join(', ')}; known: ${CHECKS.map((c) => c.name).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const registry = readRegistry();
  const asked = option(args, '--project');
  const ids = asked ? asked.split(',').filter(Boolean) : registry.projects.map((p) => p.id);
  const unknownProjects = ids.filter((id) => !registry.projects.some((p) => p.id === id));
  if (unknownProjects.length) {
    console.error(`unknown project(s): ${unknownProjects.join(', ')}; known: ${registry.projects.map((p) => p.id).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  let count = 0;
  let bad = 0;
  let ms = 0;
  let missing = 0;
  ids.forEach((id) => {
    const entry = registry.projects.find((p) => p.id === id);
    const checks = CHECKS.filter((c) => (entry.checks || []).includes(c.name) && (!names || names.includes(c.name)));
    const r = runProject(id, checks, update);
    count += r.count;
    bad += r.bad;
    ms += r.ms;
    if (r.missing) missing++;
  });
  console.log(`${ids.length} project(s), ${count} check(s) in ${(ms / 1000).toFixed(1)} s; ${bad ? `${bad} not as golden` : missing ? `${missing} project(s) without golden` : update ? 'golden updated' : 'all as golden'}`);
  process.exitCode = bad ? 1 : missing ? 2 : 0;
}

main();
