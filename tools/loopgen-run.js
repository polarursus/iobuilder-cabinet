#!/usr/bin/env node
// Cable loop study of the lh-mvp tower (tools/loopgen/): the cables that cross the head's turn
// stand stacked on edge as one flat band in a cassette between the MI motor deck and the
// rotating tube's base disc, a spiral from a hub on the disc to a wall on the deck. A genetic
// search per band length (tools/lib/ga-batch.js, designs solved in worker threads) sets the hub
// and wall radii, where the middle of the travel sits in the winding and the two clamp angles for
// the smallest swing of curvature over the travel at any point of the band, the band solving to
// +-check. The swing sets the cables' bending strain range, (d / 2) * dkappa; its floor for a band
// of length L is (d / 2) * travel / L. Run without arguments for the menu (the last choices are
// offered again, projects/lh-mvp/loopgen/out/.last.json). Flags: --run with --pop --gens --jobs
// --seed --lengths 800,1000,1200,1500 --space now|free|belt --form 0|1; --check <hubR> <wallR> <L> <w> <aIn> <aOut>
// [form] (one design, every frame); --alternatives (the loop shapes that roll through a U, in the spaces they would
// have); --publish <run id> <L> writes the chosen length's design and its frames to
// projects/lh-mvp/cassette.js (Wiring.cableCassette, committed: the view draws the band from it).
// Runs go to projects/lh-mvp/loopgen/out/<run id>/ (gitignored): log.txt and best.json (per length
// the best design, its summary and its frames for the view).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { Worker } = require('worker_threads');
const GA = require('./lib/ga-batch.js');
const C = require('./loopgen/cassette.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'projects', 'lh-mvp', 'loopgen', 'out');
const LAST = path.join(OUT, '.last.json');
const DEFAULTS = { pop: 24, gens: 12, jobs: Math.max(1, Math.min(6, os.cpus().length - 2)), seed: 1, lengths: '800,1000,1200,1500', space: 'now', form: 0 };
const MOTION = { travel: 95, check: 110, step: 5 };
// Free space between the motor deck (top 363.9) and the base disc (underside 401.7), chain frame,
// from the 2 mm scan of 2026-12-13: the gearbox inside r 59, the return collector from r 107 at
// phi -25..25 deg, the MI limit sensors at r 51..109 in four places (to move for the cassette) and
// the MI cable bracket (left out with its channel). The hub is a ring hanging from the disc round
// the gearbox, its face at r 64 or more; the wall a ring on the deck inside the collector, its
// face at r 103 or less (space 'now'). Space 'free': the return collector moved out of the gap
// (the return opening higher), the wall then up to r 168 inside the main tube's bore (r 172) on
// a floor ring that overhangs the deck (r 130).
// Space 'belt' (user 2026-12-13): a belt round the rotating tube where the cables come in from
// the box, a drum clamped on the tube (outer face r 101.5) as the hub, its face at r 104 or more,
// the main tube's bore (r 172) as the wall, its face at r 168 or less, Y 412..640 (only the return
// collector stands there, in the box side's 60 deg, and has to leave that height). The camera
// tube may have a cut-out anywhere (user 2026-12-13) and the outer end leaves through the main
// tube's wall, so both ends may leave their clamps steeply (up to 80 deg off the tangent).
const CLAMP = [-10, 40];
const SPACES = {
  now: { hubR: [64, 80], wallR: [88, 103], aIn: CLAMP, aOut: CLAMP },
  free: { hubR: [64, 90], wallR: [120, 168], aIn: CLAMP, aOut: CLAMP },
  belt: { hubR: [104, 112], wallR: [140, 168], aIn: [-10, 80], aOut: [-10, 80] }
};
let SPACE = SPACES.now;
// --form 1: the band may be formed to its home spiral (a gene 0..1, cassette.js form).
let FORM = false;
// Cables crossing the turn, stacked on edge (outer diameters: the USB to be measured on the
// chosen type, the trunk is not chosen yet); the band's thickness is the thickest one.
const CABLES = [
  { id: 'USB 3.2 Gen 1 A to C (EFB EBUSBC-USBC5GAK.2, diameter to measure)', d: 4.5 },
  { id: 'trunk 24 V + CAN, 4 cores (not chosen; typical diameter)', d: 6.5 }
];
const T = Math.max(...CABLES.map((c) => c.d));
const genes = () => [
  { name: 'hubR', lo: SPACE.hubR[0], hi: SPACE.hubR[1] },
  { name: 'wallR', lo: SPACE.wallR[0], hi: SPACE.wallR[1] },
  { name: 'w', lo: 0, hi: 1 },
  { name: 'aIn', lo: SPACE.aIn[0], hi: SPACE.aIn[1] },
  { name: 'aOut', lo: SPACE.aOut[0], hi: SPACE.aOut[1] }
].concat(FORM ? [{ name: 'form', lo: 0, hi: 1 }] : []);
const decode = (x, L) => Object.assign({ hubR: Math.round(x[0] * 2) / 2, wallR: Math.round(x[1] * 2) / 2, L, w: Math.round(x[2] * 100) / 100, aIn: Math.round(x[3]), aOut: Math.round(x[4]), t: T }, x.length > 5 ? { form: Math.round(x[5] * 100) / 100 } : {});
const strain = (dk, d) => 100 * (d / 2) * dk;

function pool(jobs) {
  const workers = Array.from({ length: jobs }, () => new Worker(path.join(__dirname, 'loopgen', 'worker.js')));
  const idle = workers.slice();
  const queue = [];
  const wait = new Map();
  let seq = 0;
  const next = () => {
    while (idle.length && queue.length) {
      const w = idle.pop();
      const job = queue.shift();
      const id = ++seq;
      wait.set(id, job.done);
      w.postMessage({ id, design: job.design, opts: MOTION });
    }
  };
  workers.forEach((w) => w.on('message', ({ id, r }) => {
    const done = wait.get(id);
    wait.delete(id);
    idle.push(w);
    done(r);
    next();
  }));
  return {
    run: (design) => new Promise((done) => { queue.push({ design, done }); next(); }),
    close: () => Promise.all(workers.map((w) => w.terminate()))
  };
}

const fitness = (r) => (r.ok ? strain(r.dkMax, T) : 100 + (MOTION.check - (r.reached || 0)));

function describe(d, r) {
  if (!r) return 'not solved';
  const head = `hub r ${d.hubR}, wall r ${d.wallR}, band ${d.L} mm, winding ${d.w}, clamps ${d.aIn}/${d.aOut} deg${d.form ? `, formed ${d.form}` : ''}`;
  if (!r.ok) return `${head}: locks or stops solving at ${r.reached} deg`;
  return `${head}: strain range ${CABLES.map((c) => `${strain(r.dkMax, c.d).toFixed(2)} %`).join(' / ')} (floor ${CABLES.map((c) => `${strain(r.dkBound, c.d).toFixed(2)} %`).join(' / ')}), smallest radius ${r.rMin.toFixed(0)} mm, on the hub up to ${r.hubMax} nodes, on the wall ${r.wallMax}`;
}

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').slice(0, 13);

async function run(o) {
  const id = stamp();
  const dir = path.join(OUT, id);
  fs.mkdirSync(dir, { recursive: true });
  const log = (line) => { console.log(line); fs.appendFileSync(path.join(dir, 'log.txt'), `${line}\n`); };
  const lengths = String(o.lengths).split(',').map(Number).filter((v) => v > 0);
  SPACE = SPACES[o.space] || SPACES.now;
  FORM = String(o.form) === '1';
  log(`run ${id}: pop ${o.pop}, ${o.gens} generations, ${o.jobs} workers, seed ${o.seed}, travel +-${MOTION.travel} deg solved to +-${MOTION.check}, band ${T} mm thick, lengths ${lengths.join(', ')} mm, space ${o.space} (hub face r ${SPACE.hubR.join('..')}, wall face r ${SPACE.wallR.join('..')}, clamps ${SPACE.aIn.join('..')} / ${SPACE.aOut.join('..')} deg)`);
  log(`cables: ${CABLES.map((c) => `${c.id} d ${c.d} mm`).join('; ')}; strain ranges below in that order`);
  const P = pool(o.jobs);
  const out = { id, motion: MOTION, cables: CABLES, space: o.space, bounds: SPACE, lengths: [] };
  for (const L of lengths) {
    const cache = new Map();
    const key = (x) => JSON.stringify(decode(x, L));
    const evaluate = async (xs) => {
      const res = await Promise.all(xs.map((x) => {
        const k = key(x);
        if (!cache.has(k)) cache.set(k, P.run(decode(x, L)).then((r) => { cache.set(k, Promise.resolve(r)); cache.get(k).value = r; return r; }));
        return cache.get(k);
      }));
      return res.map(fitness);
    };
    let best = null;
    await GA.evolve({
      genes: genes(), evaluate, pop: o.pop, generations: o.gens, seed: o.seed,
      start: [[SPACE.hubR[0], SPACE.wallR[1], 0.4, 0, 0], [SPACE.hubR[0] + 6, SPACE.wallR[1] - 3, 0.4, 0, 5], [SPACE.hubR[0] + 2, SPACE.wallR[1] - 7, 0.35, 0, 15]].map((x) => (FORM ? x.concat([0.8]) : x)),
      onGeneration: (g, b) => {
        best = b;
        if ((g + 1) % 4 === 0 || g + 1 === o.gens) {
          const r = cache.get(key(b.x)).value;
          log(`  L ${L}, generation ${g + 1}: ${describe(decode(b.x, L), r)}`);
        }
      }
    });
    const d = decode(best.x, L);
    const r = cache.get(key(best.x)).value;
    log(`L ${L} best: ${describe(d, r)}`);
    const full = C.sweep(d, MOTION);
    out.lengths.push({ L, design: d, summary: r, frames: full.frames.map((f) => ({ deg: f.deg, rMin: f.rMin, hub: f.hub, wall: f.wall, pts: f.pts.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]) })), dk: full.dk });
    fs.writeFileSync(path.join(dir, 'best.json'), JSON.stringify(out));
  }
  await P.close();
  log(`written ${path.relative(ROOT, path.join(dir, 'best.json'))}`);
}

function check(args) {
  const [hubR, wallR, L, w, aIn, aOut, form] = args.map(Number);
  const d = { hubR, wallR, L, w, aIn: aIn || 0, aOut: aOut || 0, t: T, form: form || 0 };
  const s = C.sweep(d, MOTION);
  s.frames.forEach((f) => console.log(`${String(f.deg).padStart(4)} deg: smallest bend radius ${f.rMin.toFixed(1)} mm, nodes on the hub ${f.hub}, on the wall ${f.wall}${f.endErr > 0.5 || f.pen > 0.6 ? ` (end off ${f.endErr.toFixed(1)} mm, overlap ${f.pen.toFixed(1)} mm)` : ''}`));
  const travel = s.frames.filter((f) => Math.abs(f.deg) <= MOTION.travel);
  console.log(describe(d, { ok: s.ok, rMin: s.rMin, dkMax: s.dkMax, dkBound: s.dkBound, hubMax: Math.max(...travel.map((f) => f.hub)), wallMax: Math.max(...travel.map((f) => f.wall)), reached: s.reached }));
}

// Loops that roll through a U: a point of the cable passes from one leg through the U to the
// other leg, so its curvature swings from the leg's to the U's (and through zero where the legs
// bend the other way).
function alternatives() {
  const rows = [
    { what: 'flat U-loop (rotary reverse bend) in the deck-disc gap, r 64..103', R: (103 - 64 - T) / 2, leg: 1 / (64 + T / 2) },
    { what: 'flat U-loop below the deck, r 121..171 outside the posts (a C-shaped sector)', R: (171 - 121 - T) / 2, leg: 1 / (121 + T / 2) },
    { what: 'MI channel r 133..170 x 40 high, the cable turning in the channel', R: (170 - 133 - T) / 2, leg: 0 },
    { what: 'energy chain on edge round the tower below the deck, 110 mm high (chain bend radius about 45)', R: 45, leg: 0 }
  ];
  console.log(`curvature swing a point of the cable passes through, and its strain range (${CABLES.map((c) => c.id.split(' (')[0]).join(' / ')}):`);
  for (const r of rows) {
    const dk = 1 / r.R + r.leg;
    console.log(`  ${r.what}: U radius ${r.R.toFixed(1)} mm, strain range ${CABLES.map((c) => `${strain(dk, c.d).toFixed(1)} %`).join(' / ')}, R/d ${CABLES.map((c) => (r.R / c.d).toFixed(1)).join(' / ')}`);
  }
}

function publish(runId, L) {
  const src = path.join(OUT, runId, 'best.json');
  const run = JSON.parse(fs.readFileSync(src, 'utf8'));
  const e = run.lengths.find((v) => v.L === Number(L));
  if (!e) throw new Error(`run ${runId} has no band of ${L} mm`);
  const frames = e.frames.filter((f) => Math.abs(f.deg) <= run.motion.travel);
  const data = {
    run: run.id, space: run.space || 'now', design: e.design, motion: run.motion, cables: run.cables,
    strain: run.cables.map((c) => ({ id: c.id, d: c.d, range: Math.round(strain(e.summary.dkMax, c.d) * 100) / 100, floor: Math.round(strain(e.summary.dkBound, c.d) * 100) / 100 })),
    rMin: Math.round(e.summary.rMin * 10) / 10,
    frames: frames.map((f) => ({ deg: f.deg, pts: f.pts }))
  };
  const file = path.join(ROOT, 'projects', 'lh-mvp', 'cassette.js');
  const head = '// Generated by tools/loopgen-run.js --publish: the cable band of the lh-mvp cable cassette (space\n' +
    '// now: between the motor deck and the base disc; belt: round the camera tube), its design and\n' +
    '// its shape at each turn of the head (points in the cassette plane, mm, the hub clamp at angle 0\n' +
    '// at the home position). Do not edit by hand.\n';
  fs.writeFileSync(file, `${head}window.Wiring = window.Wiring || {};\nWiring.cableCassette = ${JSON.stringify(data)};\n`);
  console.log(`written ${path.relative(ROOT, file)}: band ${e.design.L} mm, ${frames.length} turns`);
}

async function menu() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((r) => rl.question(q, (a) => r(a.trim())));
  const last = fs.existsSync(LAST) ? JSON.parse(fs.readFileSync(LAST, 'utf8')) : {};
  console.log('Cable loop study (lh-mvp): the cable band in a cassette between the motor deck and the base disc');
  console.log('  1  genetic search per band length');
  console.log('  2  loops through a U, for comparison');
  const pick = (await ask(`Choice [${last.pick || '1'}]: `)) || last.pick || '1';
  const opts = Object.assign({}, DEFAULTS, last.opts);
  if (pick === '1') for (const k of Object.keys(DEFAULTS)) opts[k] = (await ask(`${k} [${opts[k]}]: `)) || opts[k];
  rl.close();
  ['pop', 'gens', 'jobs', 'seed'].forEach((k) => { opts[k] = Number(opts[k]); });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LAST, JSON.stringify({ pick, opts }));
  if (pick === '2') return alternatives();
  return run(opts);
}

async function main() {
  const a = process.argv.slice(2);
  fs.mkdirSync(OUT, { recursive: true });
  if (a[0] === '--check') return check(a.slice(1));
  if (a[0] === '--alternatives') return alternatives();
  if (a[0] === '--publish') return publish(a[1], a[2]);
  if (a[0] === '--run') {
    const o = Object.assign({}, DEFAULTS);
    for (let i = 1; i < a.length; i += 2) o[a[i].replace(/^--/, '')] = a[i + 1];
    ['pop', 'gens', 'jobs', 'seed'].forEach((k) => { o[k] = Number(o[k]); });
    return run(o);
  }
  return menu();
}

main().catch((e) => { console.error(e); process.exit(1); });
