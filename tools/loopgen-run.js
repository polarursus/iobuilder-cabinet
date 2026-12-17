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
// --seed --lengths 800,1000,1200,1500 --space now|free|belt|belt-lined|belt-cut|gearbox|gearbox-140|gearbox-140-chain|gearbox-140-cps --form 0|1; --check <hubR> <wallR> <L> <w> <aIn> <aOut>
// [form] (one design, every frame); --publish-chain [run] [L] (the cable chain of projects/lh-mvp/cable-chain.js
// on the published band, or with the winding and clamps of a --space gearbox-140-chain run, to
// cassette-chain.js; a gearbox-140-cps run's CPS015.15.R38 to cassette-chain-cps.js); --helix with --pop --gens --jobs --seed (the band along a
// helical ramp round the camera tube, tools/loopgen/helix.js); --alternatives (the loop shapes that roll through a U, in the spaces they would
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
const HX = require('./loopgen/helix.js');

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
  belt: { hubR: [104, 112], wallR: [140, 168], aIn: [-10, 80], aOut: [-10, 80] },
  // The belt with the clips' bumpers (3 mm a side) in the band's thickness (12.5 mm) and the main
  // tube's 19 mm lining (its face at r 155): kept (wall face r 154 or less) or cut out at the
  // belt's height (wall face r 168 or less) (user 2026-12-13).
  'belt-lined': { hubR: [104, 106], wallR: [135, 154], aIn: [-10, 80], aOut: [-10, 80], t: 12.5 },
  'belt-cut': { hubR: [104, 106], wallR: [150, 168], aIn: [-10, 80], aOut: [-10, 80], t: 12.5 },
  // Round the gearbox (user 2026-12-14: the cables round the gearbox, the limit sensors and the
  // end stops moved out of the gap): a hub ring hanging from the base disc round the gearbox (r 59),
  // its face at r 62 or more, the wall at the main tube's lining (face r 155), the band 12.5 mm
  // thick with the clips; between the motor deck (top chain 363.9) and the disc (401.7).
  gearbox: { hubR: [62, 72], wallR: [140, 154], aIn: [-10, 80], aOut: [-10, 80], t: 12.5 },
  // the tray's wall pulled in to r 140 or less, so the return collector passes it inside the
  // lining as a flat wide duct (user 2026-12-14); the hub ring (3 mm) 2.5 mm clear of the gearbox
  'gearbox-140': { hubR: [64.5, 72], wallR: [130, 140], aIn: [-10, 80], aOut: [-10, 80], t: 12.5 },
  // the cable chain (cable-chain.js) in the built tray of the published gearbox-140 band (hub
  // face r 64.5, wall face r 135.5): only the winding and the clamp angles move, the band is the
  // chain's contact thickness and its joints stay within the link's stops over +-check
  'gearbox-140-chain': { hubR: [64.5, 64.5], wallR: [135.5, 135.5], aIn: [-10, 80], aOut: [-10, 80], chain: 'printed' },
  // the same with the bought CPS015.15.R38 (cable-chain-cps.js): no bend back past straight
  'gearbox-140-cps': { hubR: [64.5, 64.5], wallR: [135.5, 135.5], aIn: [-10, 80], aOut: [-10, 80], chain: 'cps015' }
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
const CHAIN = require('./loopgen/chain.js');
// the chain's stops, deg (reverse negative), and the margin its joints keep from them
// a joint may stand straight against a chain's straight stop, but not bend back past it
const chainStops = (id) => {
  const c = CHAIN.chainOf(id);
  return { lo: -c.LINK.reverseDeg, hi: c.stopDeg, t: c.tContact, margin: { lo: c.LINK.reverseDeg ? 0.5 : 0, hi: 0.5 } };
};
const genes = () => [
  { name: 'hubR', lo: SPACE.hubR[0], hi: SPACE.hubR[1] },
  { name: 'wallR', lo: SPACE.wallR[0], hi: SPACE.wallR[1] },
  { name: 'w', lo: 0, hi: 1 },
  { name: 'aIn', lo: SPACE.aIn[0], hi: SPACE.aIn[1] },
  { name: 'aOut', lo: SPACE.aOut[0], hi: SPACE.aOut[1] }
].concat(FORM ? [{ name: 'form', lo: 0, hi: 1 }] : []);
const decode = (x, L) => Object.assign({ hubR: Math.round(x[0] * 2) / 2, wallR: Math.round(x[1] * 2) / 2, L, w: Math.round(x[2] * 100) / 100, aIn: Math.round(x[3]), aOut: Math.round(x[4]), t: SPACE.chain ? chainStops(SPACE.chain).t : SPACE.t || T }, x.length > 5 ? { form: Math.round(x[5] * 100) / 100 } : {}, SPACE.chain ? { chain: SPACE.chain } : {});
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

// A chain design pays for every degree its joints go past the link's stops (less the margin).
const jointPenalty = (j) => {
  if (!j) return 0;
  const c = chainStops(SPACE.chain);
  return 20 * (Math.max(0, j.hi - (c.hi - c.margin.hi)) + Math.max(0, (c.lo + c.margin.lo) - j.lo));
};
const fitness = (r) => (r.ok ? strain(r.dkMax, T) + jointPenalty(r.joints) : 100 + (MOTION.check - (r.reached || 0)));
// (the strain is the thickest cable's; the band's thickness for the walls and the turns is the space's t)

function describe(d, r) {
  if (!r) return 'not solved';
  const head = `hub r ${d.hubR}, wall r ${d.wallR}, band ${d.L} mm, winding ${d.w}, clamps ${d.aIn}/${d.aOut} deg${d.form ? `, formed ${d.form}` : ''}`;
  if (!r.ok) return `${head}: locks or stops solving at ${r.reached} deg`;
  const j = r.joints ? `, chain joints ${r.joints.lo.toFixed(1)}..${r.joints.hi.toFixed(1)} deg (stops ${chainStops(d.chain).lo}..${chainStops(d.chain).hi.toFixed(1)})` : '';
  return `${head}: strain range ${CABLES.map((c) => `${strain(r.dkMax, c.d).toFixed(2)} %`).join(' / ')} (floor ${CABLES.map((c) => `${strain(r.dkBound, c.d).toFixed(2)} %`).join(' / ')}), smallest radius ${r.rMin.toFixed(0)} mm, on the hub up to ${r.hubMax} nodes, on the wall ${r.wallMax}${j}`;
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
  log(`run ${id}: pop ${o.pop}, ${o.gens} generations, ${o.jobs} workers, seed ${o.seed}, travel +-${MOTION.travel} deg solved to +-${MOTION.check}, band ${SPACE.chain ? `${chainStops(SPACE.chain).t} (the cable chain ${SPACE.chain})` : SPACE.t || T} mm thick, lengths ${lengths.join(', ')} mm, space ${o.space} (hub face r ${SPACE.hubR.join('..')}, wall face r ${SPACE.wallR.join('..')}, clamps ${SPACE.aIn.join('..')} / ${SPACE.aOut.join('..')} deg)`);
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
      start: (SPACE.chain
        ? [[SPACE.hubR[0], SPACE.wallR[0], 0.43, 4, 32], [SPACE.hubR[0], SPACE.wallR[0], 0.4, 4, 32], [SPACE.hubR[0], SPACE.wallR[0], 0.38, 10, 20]]
        : [[SPACE.hubR[0], SPACE.wallR[1], 0.4, 0, 0], [SPACE.hubR[0] + 6, SPACE.wallR[1] - 3, 0.4, 0, 5], [SPACE.hubR[0] + 2, SPACE.wallR[1] - 7, 0.35, 0, 15]]).map((x) => (FORM ? x.concat([0.8]) : x)),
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

// Helix (user 2026-12-13: the cable travels in height too): the band rises along a stationary
// helical ramp round the camera tube, from a clamp at the main tube's wall to one on the camera
// tube past the ramp's top. The band centre stays clear of the camera tube (r 101.5) and the main
// tube's bore (r 172) by the clips' bumpers (4 mm) and half the band; on the ramp it rides 8 mm
// up (the clip's foot and half the band) and at most p - 10 (the ramp above, 3 mm thick, half the
// band, 1 mm). Stiffness and weight of the two cables together, assumed until measured: EI 15000
// N mm2, GJ = EI / 1.3, 0.13 N/m (the shape hardly depends on them: weight is carried by the ramp).
const HELIX = { rIn: 101.5 + 4 + 3.25, rOut: 172 - 4 - 3.25, hMin: 8, EI: 15000, GJ: 15000 / 1.3, q: 0.00013 };
const HGENES = [
  { name: 'turns', lo: 1, hi: 2.5 },
  { name: 'p', lo: 24, hi: 50 },
  { name: 'rMid', lo: HELIX.rIn + 4, hi: HELIX.rOut - 4 },
  { name: 'dphiT', lo: -90, hi: 180 },
  { name: 'dzT', lo: 0, hi: 50 },
  { name: 'aB', lo: -10, hi: 60 },
  { name: 'aT', lo: -20, hi: 80 }
];
const hdecode = (x) => {
  const p = Math.round(x[1]);
  return Object.assign({ kind: 'helix', turns: Math.round(x[0] * 20) / 20, p, rMid: Math.round(x[2]), dphiT: Math.round(x[3]), dzT: Math.round(x[4]), aB: Math.round(x[5]), aT: Math.round(x[6]) }, HELIX, { hMax: p - 10 });
};
function hdescribe(d, r) {
  if (!r) return 'not solved';
  const head = `${d.turns} turns of the ramp at ${d.p} mm pitch, radius ${d.rMid} half way, tube clamp ${d.dphiT} deg past the top and ${d.dzT} mm up, clamps ${d.aB}/${d.aT} deg`;
  if (!r.ok) return `${head}: locks or stops solving at ${r.reached} deg`;
  return `${head}: band ${Math.round(r.L)} mm, strain range ${CABLES.map((c) => `${strain(r.dkMax, c.d).toFixed(2)} %`).join(' / ')} (floor ${CABLES.map((c) => `${strain(r.dkBound, c.d).toFixed(2)} %`).join(' / ')}), twist rate swing ${(r.dtw * 1000).toFixed(2)} rad/m, smallest radius ${r.rMin.toFixed(0)} mm, on the tube up to ${r.tubeMax} nodes, on the wall ${r.wallMax}`;
}

async function runHelix(o) {
  const id = stamp();
  const dir = path.join(OUT, id);
  fs.mkdirSync(dir, { recursive: true });
  const log = (line) => { console.log(line); fs.appendFileSync(path.join(dir, 'log.txt'), `${line}\n`); };
  log(`run ${id} (helix): pop ${o.pop}, ${o.gens} generations, ${o.jobs} workers, seed ${o.seed}, travel +-${MOTION.travel} deg solved to +-${MOTION.check}; band centre r ${HELIX.rIn}..${HELIX.rOut}`);
  const P = pool(o.jobs);
  const cache = new Map();
  const key = (x) => JSON.stringify(hdecode(x));
  const evaluate = async (xs) => {
    const res = await Promise.all(xs.map((x) => {
      const k = key(x);
      if (!cache.has(k)) cache.set(k, P.run(hdecode(x)).then((r) => { cache.set(k, Promise.resolve(r)); cache.get(k).value = r; return r; }));
      return cache.get(k);
    }));
    return res.map((r) => (r.ok ? strain(r.dkMax, T) : 100 + (MOTION.check - (r.reached || 0))));
  };
  let best = null;
  await GA.evolve({
    genes: HGENES, evaluate, pop: o.pop, generations: o.gens, seed: o.seed,
    start: [[1.5, 30, 136, 60, 15, 10, 40], [2, 26, 140, 0, 10, 0, 30], [1.25, 36, 130, 120, 25, 20, 60]],
    onGeneration: (g, b) => {
      best = b;
      if ((g + 1) % 3 === 0 || g + 1 === o.gens) log(`  generation ${g + 1}: ${hdescribe(hdecode(b.x), cache.get(key(b.x)).value)}`);
    }
  });
  const d = hdecode(best.x);
  const r = cache.get(key(best.x)).value;
  log(`best: ${hdescribe(d, r)}`);
  const full = HX.sweep(d, MOTION);
  const out = { id, kind: 'helix', motion: MOTION, cables: CABLES, design: d, summary: r, frames: full.frames.map((f) => ({ deg: f.deg, rMin: f.rMin, tube: f.tube, wall: f.wall, pts: f.pts.map((p) => p.map((v) => Math.round(v * 10) / 10)) })), dk: full.dk };
  fs.writeFileSync(path.join(dir, 'best.json'), JSON.stringify(out));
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
  if (run.kind === 'helix') return publishHelix(run);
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

// The cable chain (projects/lh-mvp/cable-chain.js, an alternative to the clipped band): the
// published band's design with the chain's thickness and the length whose pivot line at home is
// the chain's (links x pitch), solved over the travel, the joint angles against the link's stops,
// written to projects/lh-mvp/cassette-chain.js (drawn by tower-loop.js on the layer Cable chain).
function publishChain(runId, Lrun) {
  const { K } = CHAIN.load();
  if (K.space === 'helix') throw new Error('the chain follows a flat band; the published loop is the helix');
  // the winding and the clamps: a chain run's (--space gearbox-140-chain or gearbox-140-cps) or,
  // for the printed chain, the band's
  let from = K.run;
  let d0 = K.design;
  let id = 'printed';
  if (runId) {
    const run = JSON.parse(fs.readFileSync(path.join(OUT, runId, 'best.json'), 'utf8'));
    const e = Lrun ? run.lengths.find((v) => v.L === Number(Lrun)) : run.lengths[0];
    if (!e || !e.design.chain) throw new Error(`run ${runId} has no chain design${Lrun ? ` of ${Lrun} mm` : ''}`);
    from = run.id;
    d0 = e.design;
    id = e.design.chain === true ? 'printed' : e.design.chain;
  }
  const CH = CHAIN.chainOf(id);
  const OUT_OF = {
    printed: { file: 'cassette-chain.js', name: 'cableCassetteChain', what: 'the cable chain (cable-chain.js)' },
    cps015: { file: 'cassette-chain-cps.js', name: 'cableCassetteChainCps', what: 'the bought cable chain CPS015.15.R38 (cable-chain-cps.js)' }
  }[id];
  const base = Object.assign({}, d0, { t: CH.tContact, form: d0.form || 0 });
  delete base.chain;
  // the links that fit the design's centre line, and the centre line made exactly that long on
  // the pivot line at home
  let L = d0.L;
  let s = C.sweep(Object.assign({}, base, { L }), MOTION);
  const links = CHAIN.linksOf(s.frames, id);
  const length = links * CH.LINK.pitch;
  for (let it = 0; it < 5; it++) {
    const home = s.frames.find((f) => f.deg === 0);
    const len = CH.lengthOf(CH.pivotLine(home.pts));
    if (Math.abs(len - length) < 0.2) break;
    L += length - len;
    s = C.sweep(Object.assign({}, base, { L }), MOTION);
  }
  if (!s.ok) throw new Error(`the chain locks or stops solving at ${s.reached} deg`);
  const joints = { travel: [0, 0], check: [0, 0], endErr: 0 };
  s.frames.forEach((f) => {
    const line = CH.pivotLine(f.pts);
    const pv = CH.pivots(line, links);
    const a = CH.jointAngles(pv);
    const key = Math.abs(f.deg) <= MOTION.travel ? ['travel', 'check'] : ['check'];
    key.forEach((k) => { joints[k][0] = Math.min(joints[k][0], ...a); joints[k][1] = Math.max(joints[k][1], ...a); });
    const end = line[line.length - 1];
    const last = pv[pv.length - 1];
    joints.endErr = Math.max(joints.endErr, Math.hypot(end[0] - last[0], end[1] - last[1]));
  });
  const r1 = (v) => Math.round(v * 10) / 10;
  const frames = s.frames.filter((f) => Math.abs(f.deg) <= MOTION.travel);
  const data = {
    run: `chain-${from}`, band: K.run, space: K.space, design: Object.assign({}, base, { L: r1(L) }), motion: MOTION, cables: K.cables,
    chain: { count: links, pitch: CH.LINK.pitch, t: CH.t, tContact: CH.tContact, h: CH.h, length },
    strain: K.cables.map((c) => ({ id: c.id, d: c.d, range: Math.round(strain(s.dkMax, c.d) * 100) / 100, floor: Math.round(strain(s.dkBound, c.d) * 100) / 100 })),
    rMin: r1(s.rMin),
    joints: { travel: joints.travel.map(r1), check: joints.check.map(r1), stop: [-CH.LINK.reverseDeg, r1(CH.stopDeg)], endErr: r1(joints.endErr) },
    frames: frames.map((f) => ({ deg: f.deg, pts: f.pts.map((p) => p.map(r1)) }))
  };
  const file = path.join(ROOT, 'projects', 'lh-mvp', OUT_OF.file);
  const head = `// Generated by tools/loopgen-run.js --publish-chain: ${OUT_OF.what} on the\n` +
    '// spiral of the cable cassette, with the chain\'s thickness and length, its shape at each turn of\n' +
    '// the head (the band centre line in the cassette plane, mm, the hub clamp at angle 0 at home) and\n' +
    '// its joint angles (deg, positive towards the axis) against the link\'s stops. Do not edit by hand.\n';
  fs.writeFileSync(file, `${head}window.Wiring = window.Wiring || {};\nWiring.${OUT_OF.name} = ${JSON.stringify(data)};\n`);
  console.log(`written ${path.relative(ROOT, file)}: ${links} links of ${CH.LINK.pitch} mm (${CH.t} x ${CH.h} mm, ${CH.tContact} for the contacts), centre line ${r1(L)} mm, ` +
    `smallest bend radius ${r1(s.rMin)} mm, strain range ${data.strain.map((v) => `${v.range} %`).join(' / ')}; joints ${data.joints.travel.join('..')} deg ` +
    `(+-${MOTION.check}: ${data.joints.check.join('..')}) against the stops ${data.joints.stop.join('..')}; last pivot ${data.joints.endErr} mm off the clamp`);
}

function publishHelix(run) {
  const r = run.summary;
  const frames = run.frames.filter((f) => Math.abs(f.deg) <= run.motion.travel);
  const data = {
    run: run.id, space: 'helix', design: run.design, motion: run.motion, cables: run.cables, L: Math.round(r.L),
    strain: run.cables.map((c) => ({ id: c.id, d: c.d, range: Math.round(strain(r.dkMax, c.d) * 100) / 100, floor: Math.round(strain(r.dkBound, c.d) * 100) / 100 })),
    rMin: Math.round(r.rMin * 10) / 10, twistRate: Math.round(r.dtw * 1e5) / 100,
    frames: frames.map((f) => ({ deg: f.deg, pts: f.pts }))
  };
  const file = path.join(ROOT, 'projects', 'lh-mvp', 'cassette.js');
  const head = '// Generated by tools/loopgen-run.js --publish: the cable band of the lh-mvp cable loop along a\n' +
    '// helical ramp round the camera tube (space helix), its design and its shape at each turn of the\n' +
    '// head (points x, y, z in mm: z up from the ramp\'s foot, the wall clamp at angle 0 at home).\n' +
    '// Do not edit by hand.\n';
  fs.writeFileSync(file, `${head}window.Wiring = window.Wiring || {};\nWiring.cableCassette = ${JSON.stringify(data)};\n`);
  console.log(`written ${path.relative(ROOT, file)}: helical band ${data.L} mm, ${frames.length} turns`);
}

async function menu() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((r) => rl.question(q, (a) => r(a.trim())));
  const last = fs.existsSync(LAST) ? JSON.parse(fs.readFileSync(LAST, 'utf8')) : {};
  console.log('Cable loop study (lh-mvp): the cable band in a cassette between the motor deck and the base disc');
  console.log('  1  genetic search per band length');
  console.log('  2  loops through a U, for comparison');
  console.log('  3  genetic search for a helical band on a ramp round the camera tube');
  console.log('  4  the cable chain on the published band (writes cassette-chain.js)');
  const pick = (await ask(`Choice [${last.pick || '1'}]: `)) || last.pick || '1';
  const opts = Object.assign({}, DEFAULTS, last.opts);
  if (pick === '1') for (const k of Object.keys(DEFAULTS)) opts[k] = (await ask(`${k} [${opts[k]}]: `)) || opts[k];
  rl.close();
  ['pop', 'gens', 'jobs', 'seed'].forEach((k) => { opts[k] = Number(opts[k]); });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LAST, JSON.stringify({ pick, opts }));
  if (pick === '2') return alternatives();
  if (pick === '4') return publishChain();
  if (pick === '3') return runHelix(Object.assign({}, opts, { pop: Number(last.hpop || 32), gens: Number(last.hgens || 15) }));
  return run(opts);
}

async function main() {
  const a = process.argv.slice(2);
  fs.mkdirSync(OUT, { recursive: true });
  if (a[0] === '--check') return check(a.slice(1));
  if (a[0] === '--alternatives') return alternatives();
  if (a[0] === '--publish') return publish(a[1], a[2]);
  if (a[0] === '--publish-chain') return publishChain(a[1], a[2]);
  if (a[0] === '--helix') {
    const o = Object.assign({}, DEFAULTS, { pop: 32, gens: 15 });
    for (let i = 1; i < a.length; i += 2) o[a[i].replace(/^--/, '')] = a[i + 1];
    ['pop', 'gens', 'jobs', 'seed'].forEach((k) => { o[k] = Number(o[k]); });
    return runHelix(o);
  }
  if (a[0] === '--run') {
    const o = Object.assign({}, DEFAULTS);
    for (let i = 1; i < a.length; i += 2) o[a[i].replace(/^--/, '')] = a[i + 1];
    ['pop', 'gens', 'jobs', 'seed'].forEach((k) => { o[k] = Number(o[k]); });
    return run(o);
  }
  return menu();
}

main().catch((e) => { console.error(e); process.exit(1); });
