// A helical cable band round the camera tube (user 2026-12-13: the cable travels in height too):
// the band rises along a stationary helical ramp (a spiral staircase shelf of pitch p) in the
// annulus between the camera tube and the main tube, its clips sliding on the ramp, from a clamp
// at the main tube's wall at the ramp's foot (where the cables come in from the box) to a clamp on
// the camera tube past the ramp's top, which turns with the head. Each turn of the band runs in
// its own turn of the ramp, so no turn lies on another; turning the head winds the helix up or
// down and it breathes in radius. rod3d.js solves the band's shape from the home position out to
// each end of the travel; the swing of the curvature (in the cable's own frame) per point gives
// the bending strain range, the swing of the twist rate the shear.
//   design: { turns (of the ramp), p (pitch, mm), rMid (start shape's radius half way, mm), dphiT
//     (deg: the tube clamp's angle past the ramp's top at home), dzT (mm: its height above the
//     band's level at the ramp's top), aB, aT (deg: the wall clamp turns the band inwards off the
//     tangent by aB, the tube clamp leads it inwards by aT), rIn, rOut (the band centre's limits),
//     hMin, hMax (its height above the ramp), EI, GJ (N mm2), q (N/mm), spine (optional: a spring
//     wire the cables are clipped to, formed to the plain band's shape at home: { EI, GJ, q, d
//     (wire, mm), E } }
//   sweep(design, { travel, check, step }) -> { frames: [{ deg, pts, rMin, wall, tube, pen,
//     endErr, tw }], ok, reached, L, n, rMin, dk (per joint), dkMax, dtw (twist rate swing,
//     rad/mm), dkBound }
'use strict';
const R = require('./rod3d.js');

const TAU = 2 * Math.PI;
const D2R = Math.PI / 180;

function clamps(d, deg) {
  const hBase = d.hMin + 1;
  const rB = d.rOut;
  const beta = Math.atan2(d.p, TAU * rB);
  const aB = d.aB * D2R;
  const p0 = [rB, 0, hBase];
  const eP0 = [0, 1, 0];
  const eR0 = [1, 0, 0];
  const ts = [Math.cos(beta) * (Math.cos(aB) * eP0[0] - Math.sin(aB) * eR0[0]), Math.cos(beta) * (Math.cos(aB) * eP0[1] - Math.sin(aB) * eR0[1]), Math.sin(beta)];
  const phiT = TAU * d.turns + d.dphiT * D2R + deg * D2R;
  const rT = d.rIn;
  const zT = d.p * d.turns + hBase + d.dzT;
  const p1 = [rT * Math.cos(phiT), rT * Math.sin(phiT), zT];
  const eP = [-Math.sin(phiT), Math.cos(phiT), 0];
  const eR = [Math.cos(phiT), Math.sin(phiT), 0];
  const aT = d.aT * D2R;
  const te = [Math.cos(aT) * eP[0] - Math.sin(aT) * eR[0], Math.cos(aT) * eP[1] - Math.sin(aT) * eR[1], 0];
  return { p0, ts, p1, te, phiT, zT, hBase };
}

// The start shape at home: radius from the wall clamp through rMid to the tube clamp (a quadratic
// in the angle), height on the channel's middle along the ramp, then straight up to the tube
// clamp's height; resampled to n equal segments. Gives the band's length.
const shapeCache = new Map();
function shape(d) {
  const key = JSON.stringify(d);
  if (shapeCache.has(key)) return shapeCache.get(key);
  const C = clamps(d, 0);
  const phiEnd = TAU * d.turns;
  const total = C.phiT;
  const rB = d.rOut;
  const rT = d.rIn;
  const c = 2 * d.rMid - 0.5 * (rB + rT);
  const hMid = (d.hMin + d.hMax) / 2;
  const M = 4000;
  const dense = [];
  for (let i = 0; i <= M; i++) {
    const u = i / M;
    const phi = total * u;
    const r = (1 - u) * (1 - u) * rB + 2 * u * (1 - u) * c + u * u * rT;
    let z;
    if (phi <= phiEnd) z = (d.p * phi) / TAU + C.hBase + (hMid - C.hBase) * Math.min(1, phi / 0.5);
    else z = d.p * d.turns + hMid + (C.zT - (d.p * d.turns + hMid)) * ((phi - phiEnd) / Math.max(1e-9, total - phiEnd));
    dense.push([r * Math.cos(phi), r * Math.sin(phi), z]);
  }
  dense[0] = C.p0.slice();
  dense[M] = C.p1.slice();
  const cum = [0];
  for (let i = 1; i <= M; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1], dense[i][2] - dense[i - 1][2]));
  const L = cum[M];
  const n = Math.max(40, Math.ceil(L / 8));
  const pts = [];
  let j = 1;
  for (let i = 0; i <= n; i++) {
    const sv = (L * i) / n;
    while (j < M && cum[j] < sv) j++;
    const f = (sv - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    pts.push(dense[j - 1].map((v, k) => v + f * (dense[j][k] - v)));
  }
  const guess = new Float64Array(2 * n);
  let aPrev = null;
  for (let i = 0; i < n; i++) {
    const e = pts[i + 1].map((v, k) => v - pts[i][k]);
    const l = Math.hypot(e[0], e[1], e[2]);
    let a = Math.atan2(e[1], e[0]);
    if (aPrev !== null) { while (a - aPrev > Math.PI) a -= TAU; while (a - aPrev < -Math.PI) a += TAU; }
    aPrev = a;
    guess[i] = a;
    guess[n + i] = Math.asin(Math.max(-1, Math.min(1, e[2] / l)));
  }
  const out = { L, n, guess, phiEnd };
  shapeCache.set(key, out);
  return out;
}

// The spine's formed curvature per joint, (v - u) / ds towards the axis and up, of the band's
// shape at home without the spine (the plain band's solved shape: smooth into both clamps).
const formCache = new Map();
function formOf(d) {
  const key = JSON.stringify(d);
  if (formCache.has(key)) return formCache.get(key);
  const Sh = shape(d);
  const C = clamps(d, 0);
  const plain = Object.assign({}, d, { spine: null });
  const free = R.solve(specOf(plain, 0, null), null);
  const home = R.solve(specOf(plain, 0, free.twRaw), free.vars);
  const T = R.tangents(home.vars, Sh.n);
  const J = [C.ts].concat(T, [C.te]);
  const ds = Sh.L / Sh.n;
  const X = [C.p0.slice()];
  for (let i = 0; i < Sh.n; i++) X.push(X[i].map((v, k) => v + ds * T[i][k]));
  const cn = [];
  const cz = [];
  for (let j = 0; j + 1 < J.length; j++) {
    const c = J[j + 1].map((v, k) => (v - J[j][k]) / ds);
    const r = Math.hypot(X[j][0], X[j][1]);
    cn.push((-c[0] * X[j][0] - c[1] * X[j][1]) / r);
    cz.push(c[2]);
  }
  const out = { cn, cz };
  formCache.set(key, out);
  return out;
}

function specOf(d, deg, tw0) {
  const Sh = shape(d);
  const C = clamps(d, deg);
  const sp = d.spine;
  return {
    n: Sh.n, L: Sh.L, p0: C.p0, p1: C.p1, ts: C.ts, te: C.te, EI: d.EI, GJ: d.GJ + (sp ? sp.GJ : 0), q: d.q + (sp ? sp.q : 0), tw0,
    rIn: d.rIn, rOut: d.rOut, p: d.p, hMin: d.hMin, hMax: d.hMax, phi0: 0, phiEnd: Sh.phiEnd, guess: Sh.guess,
    form: sp ? Object.assign({ EI: sp.EI }, formOf(d)) : null
  };
}

const good = (r, n) => r.endErr < 0.5 && r.pen < 0.6 && r.wall < 0.7 * n && r.tube < 0.7 * n;

function sweep(design, opts) {
  const o = Object.assign({ travel: 95, step: 5 }, opts || {});
  o.check = Math.max(o.check || o.travel, o.travel);
  // home: first without twist (to read the twist the band is installed with), then with it
  const free = R.solve(specOf(design, 0, null), null);
  const tw0 = free.twRaw;
  const home = R.solve(specOf(design, 0, tw0), free.vars);
  const n = shape(design).n;
  const frames = [];
  const keep = (deg, r) => frames.push({ deg, pts: r.pts, kappa: r.kappa, rMin: r.rMin, wall: r.wall, tube: r.tube, pen: r.pen, endErr: r.endErr, tw: r.tw });
  keep(0, home);
  const reach = { hi: 0, lo: 0 };
  for (const sign of [1, -1]) {
    let prev = home.vars;
    for (let a = o.step; a <= o.check + 1e-9; a += o.step) {
      const r = R.solve(specOf(design, sign * a, tw0), prev);
      prev = r.vars;
      keep(sign * a, r);
      if (!good(r, n)) break;
      reach[sign > 0 ? 'hi' : 'lo'] = a;
    }
  }
  frames.sort((a, b) => a.deg - b.deg);
  const inTravel = frames.filter((f) => Math.abs(f.deg) <= o.travel + 1e-9);
  const dk = [];
  for (let j = 0; j < home.kappa.length; j++) {
    let lo1 = Infinity, hi1 = -Infinity, lo2 = Infinity, hi2 = -Infinity;
    for (const f of inTravel) { const [k1, k2] = f.kappa[j]; lo1 = Math.min(lo1, k1); hi1 = Math.max(hi1, k1); lo2 = Math.min(lo2, k2); hi2 = Math.max(hi2, k2); }
    dk.push(Math.hypot(hi1 - lo1, hi2 - lo2));
  }
  const L = shape(design).L;
  const tws = inTravel.map((f) => f.tw / L);
  return {
    frames, n, L, ok: good(home, n) && frames.every((f) => good(f, n)) && frames.length === 1 + 2 * Math.round(o.check / o.step),
    reached: good(home, n) ? Math.min(reach.hi, reach.lo) : 0,
    rMin: Math.min(...inTravel.map((f) => f.rMin)), dk, dkMax: Math.max(...dk),
    dtw: Math.max(...tws) - Math.min(...tws), dkBound: (2 * o.travel * D2R) / L
  };
}

module.exports = { sweep, clamps, shape, specOf };
