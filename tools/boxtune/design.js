// Designs of the box tuning study (tools/boxtune-run.js): the drawn lh-mvp box with every
// component where it is drawn; only the tower return hose's route with its head, and up to three
// printable deflector plates, change. Enclosure frame: x from the left wall, y up from the box
// bottom, z from the back wall (the layout items' boxes).
//   hose   vertical up the right column (as drawn) with its head at headY (the head's top), or,
//          when run passes RUN_MIN, on along the top in front of the top row at yRun and depth
//          runZ to a head further towards the climate unit (its mouth always towards the unit)
//   vanes  a plate 3 mm thick standing off a lining face (left, right, top, floor or door) by
//          depth, len long along one of the face's two directions
//   GENES                 [{ name, lo, hi }]
//   decode(x)             -> { hose: { kind, headY, yRun, runZ, xEnd }, vanes: [{ surf, box }] }
//   build(base, d)        -> { items, checks: { overlaps, overlapCm3, vaneCm2, vanes, hoseM } }
//   baseItems(W)          the drawn layout items (as the air model takes them)
'use strict';

const T = 3;
const RUN_MIN = 0.15;
// Lining faces: the axis of the normal, the face position, the side the plate stands into, and
// the ranges of the face's two directions (u, v).
const SURF = [
  { id: 'left', n: 0, at: 20, dir: 1, axes: [1, 2], u: [30, 770], v: [20, 370] },
  { id: 'right', n: 0, at: 580, dir: -1, axes: [1, 2], u: [30, 770], v: [20, 370] },
  { id: 'top', n: 1, at: 780, dir: -1, axes: [0, 2], u: [30, 570], v: [20, 370] },
  { id: 'floor', n: 1, at: 20, dir: 1, axes: [0, 2], u: [30, 570], v: [20, 370] },
  { id: 'door', n: 2, at: 377, dir: -1, axes: [0, 1], u: [30, 570], v: [30, 770] }
];
const VANES = 3;
// The hose as drawn: x, z of the vertical run, the foot's top, the bore and outer radius, and the
// head's size along x, y, z. The run along the top clears the drive's top (685) and the top
// lining (780); its depth from in front of the top row to short of the door lining.
const HOSE = { x: 547, z: 190, footTop: 315, rOut: 33, head: [64, 60, 66], headX: [514, 578] };
const RUN = { y: [721, 744], z: [200, 340], xEnd: [480, 90], turn: 45 };
// The door's -SF1 reaches 35 mm into the box (cabinet.js door).
const DOOR_KEEP = [[440, 500, 570, 630, 360, 400]];

const GENES = [
  { name: 'headY', lo: 450, hi: 775 },
  { name: 'run', lo: 0, hi: 1 },
  { name: 'yRun', lo: RUN.y[0], hi: RUN.y[1] },
  { name: 'runZ', lo: RUN.z[0], hi: RUN.z[1] }
];
for (let k = 0; k < VANES; k++) {
  GENES.push(
    { name: `v${k}on`, lo: 0, hi: 1 }, { name: `v${k}surf`, lo: 0, hi: SURF.length - 1e-6 },
    { name: `v${k}u`, lo: 0, hi: 1 }, { name: `v${k}v`, lo: 0, hi: 1 }, { name: `v${k}orient`, lo: 0, hi: 1 },
    { name: `v${k}depth`, lo: 20, hi: 120 }, { name: `v${k}len`, lo: 40, hi: 160 }
  );
}

const r1 = (v) => Math.round(v);
const mix = (a, t) => a[0] + (a[1] - a[0]) * t;

function decode(x) {
  const g = Object.fromEntries(GENES.map((G, i) => [G.name, x[i]]));
  const hose = g.run < RUN_MIN
    ? { kind: 'vertical', headY: r1(g.headY) }
    : { kind: 'run', yRun: r1(g.yRun), runZ: r1(g.runZ), xEnd: r1(mix(RUN.xEnd, (g.run - RUN_MIN) / (1 - RUN_MIN))) };
  const vanes = [];
  for (let k = 0; k < VANES; k++) {
    if (g[`v${k}on`] < 0.5) continue;
    const S = SURF[Math.floor(g[`v${k}surf`])];
    const c = [0, 0, 0];
    c[S.axes[0]] = r1(mix(S.u, g[`v${k}u`]));
    c[S.axes[1]] = r1(mix(S.v, g[`v${k}v`]));
    const along = S.axes[g[`v${k}orient`] < 0.5 ? 0 : 1];
    const across = S.axes[g[`v${k}orient`] < 0.5 ? 1 : 0];
    const depth = r1(g[`v${k}depth`]);
    const len = r1(g[`v${k}len`]);
    const b = [0, 0, 0, 0, 0, 0];
    b[2 * S.n] = S.dir > 0 ? S.at : S.at - depth;
    b[2 * S.n + 1] = S.dir > 0 ? S.at + depth : S.at;
    b[2 * along] = c[along] - len / 2;
    b[2 * along + 1] = c[along] + len / 2;
    b[2 * across] = c[across] - T / 2;
    b[2 * across + 1] = c[across] + T / 2;
    vanes.push({ surf: S.id, depth, len, plane: 'xyz'[S.n] + 'xyz'[along], box: b });
  }
  return { hose, vanes };
}

const boxOf = (it) => [it.box.min[0], it.box.max[0], it.box.min[1], it.box.max[1], it.box.min[2], it.box.max[2]];
const toItemBox = (b) => ({ min: [b[0], b[2], b[4]], max: [b[1], b[3], b[5]] });

function baseItems(W) {
  const model = W.cabinet3d.layout(W.cabinet, W.cabinetCalc.compute(W.cabinet), W.data.devices);
  return model.items.filter((it) => it.box && it.section !== 'site' && it.section !== 'wires');
}

// The hose's centreline and its head's air box for a design.
function hoseGeom(h) {
  const p0 = [HOSE.x, HOSE.footTop, HOSE.z];
  if (h.kind === 'vertical') {
    const y0 = h.headY - HOSE.head[1];
    return { points: [p0, [HOSE.x, y0, HOSE.z]], head: [HOSE.headX[0], HOSE.headX[1], y0, h.headY, HOSE.z - HOSE.head[2] / 2, HOSE.z + HOSE.head[2] / 2] };
  }
  const points = [p0, [HOSE.x, h.yRun, HOSE.z], [HOSE.x - RUN.turn, h.yRun, h.runZ], [h.xEnd, h.yRun, h.runZ]];
  return { points, head: [h.xEnd - HOSE.head[0], h.xEnd, h.yRun - HOSE.rOut, h.yRun + HOSE.rOut, h.runZ - HOSE.rOut, h.runZ + HOSE.rOut] };
}

const lengthOf = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(...p.map((v, k) => v - pts[i][k])), 0);

// Overlap (mm, per axis) of two boxes, or null.
function overlap(a, b) {
  const o = [0, 1, 2].map((k) => Math.min(a[2 * k + 1], b[2 * k + 1]) - Math.max(a[2 * k], b[2 * k]));
  return o.every((v) => v > 0.5) ? o : null;
}
// Closest distance from a segment to a box (sampled every 4 mm).
function segBox(a, b, box) {
  const n = Math.max(1, Math.ceil(Math.hypot(...b.map((v, k) => v - a[k])) / 4));
  let d = Infinity;
  for (let i = 0; i <= n; i++) {
    const p = a.map((v, k) => v + ((b[k] - v) * i) / n);
    const q = [0, 1, 2].map((k) => Math.max(box[2 * k] - p[k], 0, p[k] - box[2 * k + 1]));
    d = Math.min(d, Math.hypot(...q));
  }
  return d;
}

const RET_REFS = ['ret-hose', 'ret-duct-top'];
// The hose starts in the return foot over the conduit stub.
const HOSE_JOINS = ['ret-duct-foot', 'conduit-flange'];
const SKIP = (it) => !it.ref || /^label|^lining$/.test(it.ref) || it.section === 'door' || it.section === 'outside' || RET_REFS.includes(it.ref);
// Boxes of an item for the checks: a part with a radius profile (the booster funnel) by the boxes
// round its steps, any other by its box.
function solidBoxes(it) {
  const P = it.profile;
  if (!P) return [boxOf(it)];
  const [cy, cz] = P.c;
  const out = [];
  for (let i = 0; i + 1 < P.r.length; i++) {
    const [xa, ra] = P.r[i];
    const [xb, rb] = P.r[i + 1];
    const n = ra === rb ? 1 : Math.ceil(Math.abs(xb - xa) / 6);
    for (let k = 0; k < n; k++) {
      const r = Math.max(ra + ((rb - ra) * k) / n, ra + ((rb - ra) * (k + 1)) / n);
      const x0 = xa + ((xb - xa) * k) / n;
      const x1 = xa + ((xb - xa) * (k + 1)) / n;
      out.push([Math.min(x0, x1), Math.max(x0, x1), cy - r, cy + r, cz - r, cz + r]);
    }
  }
  return out;
}

function build(base, d) {
  const g = hoseGeom(d.hose);
  const hoseIt = base.find((it) => it.ref === 'ret-hose');
  const headIt = base.find((it) => it.ref === 'ret-duct-top');
  const rIn = hoseIt.hose.rIn;
  const rOut = hoseIt.hose.rOut;
  const lo = [0, 1, 2].map((k) => Math.min(...g.points.map((p) => p[k])) - rOut);
  const hi = [0, 1, 2].map((k) => Math.max(...g.points.map((p) => p[k])) + rOut);
  const items = base.filter((it) => !RET_REFS.includes(it.ref) && !/^cold-deflector/.test(it.ref || ''));
  items.push(Object.assign({}, hoseIt, { box: { min: lo, max: hi }, prims: [{ tube: { points: g.points, r: rOut } }], hose: { points: g.points, rIn, rOut } }));
  items.push(Object.assign({}, headIt, { box: toItemBox(g.head) }));
  d.vanes.forEach((v, i) => items.push({ section: 'walls', kind: 'vane', ref: `cold-deflector-${i + 1}`, box: toItemBox(v.box), meta: { kind: 'part', ref: `cold-deflector-${i + 1}`, label: `deflector ${i + 1} (${v.surf})` } }));

  // Checks: the hose, its head and the plates against every other item (clearances included,
  // but the drawn hose's own 8 mm into the drive's side clearance), the lining (the box inside),
  // the door's emergency stop, and the plates against each other and the hose.
  const solids = base.filter((it) => !SKIP(it)).flatMap((it) => solidBoxes(it).map((box) => ({ name: `${it.ref}:${it.kind}`, box, clearance: it.kind === 'clearance', joins: HOSE_JOINS.includes(it.ref) })));
  const inner = [20, 580, 20, 780, 10, 377];
  const overlaps = [];
  let cm3 = 0;
  const hit = (what, o) => { overlaps.push(what); cm3 += (o[0] * o[1] * o[2]) / 1000; };
  const segs = g.points.slice(1).map((p, i) => [g.points[i], p]);
  segs.forEach(([a, b], si) => solids.forEach((s) => {
    if ((si === 0 && s.clearance) || s.joins) return;
    const dd = segBox(a, b, s.box);
    if (dd < rOut - 0.5) hit(`hose x ${s.name}`, [rOut - dd, rOut - dd, 10]);
  }));
  segs.forEach(([a, b]) => [0, 1, 2].forEach((k) => {
    const m = Math.min(a[k], b[k]) - rOut;
    const M = Math.max(a[k], b[k]) + rOut;
    if (m < inner[2 * k] - 0.5 || M > inner[2 * k + 1] + 0.5) hit('hose x lining', [Math.max(inner[2 * k] - m, M - inner[2 * k + 1]), 10, 10]);
  }));
  const boxes = [{ name: 'head', box: g.head }].concat(d.vanes.map((v, i) => ({ name: `deflector ${i + 1}`, box: v.box })));
  boxes.forEach((B, bi) => {
    solids.concat(DOOR_KEEP.map((box) => ({ name: 'door -SF1', box }))).forEach((s) => {
      if (B.name === 'head' && d.hose.kind === 'vertical' && s.clearance) return;
      const o = overlap(B.box, s.box);
      if (o) hit(`${B.name} x ${s.name}`, o);
    });
    [0, 1, 2].forEach((k) => {
      const out = Math.max(inner[2 * k] - B.box[2 * k], B.box[2 * k + 1] - inner[2 * k + 1]);
      if (out > 0.5) hit(`${B.name} x lining`, [out, 10, 10]);
    });
    if (bi > 0) {
      segs.forEach(([a, b]) => { const dd = segBox(a, b, B.box); if (dd < rOut - 0.5) hit(`${B.name} x hose`, [rOut - dd, 10, 10]); });
      boxes.slice(bi + 1).forEach((C) => { const o = overlap(B.box, C.box); if (o) hit(`${B.name} x ${C.name}`, o); });
    }
  });
  const vaneCm2 = d.vanes.reduce((s, v) => s + (v.depth * v.len) / 100, 0);
  return { items, checks: { overlaps, overlapCm3: cm3, vaneCm2, vanes: d.vanes.length, hoseM: lengthOf(g.points) / 1000, hose: g } };
}

module.exports = { GENES, RUN_MIN, SURF, decode, build, baseItems, hoseGeom };
