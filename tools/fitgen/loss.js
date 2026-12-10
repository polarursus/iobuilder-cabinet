// One-dimensional pressure loss of a duct branch (tools/fitgen/duct.js) at a flow: friction
// (Darcy, laminar or Swamee-Jain with the wall roughness), bends from the spine's turning
// (Idelchik's smooth bend, scaled by the turned angle), area changes (Borda-Carnot for an
// expansion scaled by the diffuser angle (Gibson), a small loss for a contraction) and the
// kinetic energy at an outlet. Splits share the pressure drop: splitFlow finds the flows.
// Units: SI inside (Pa, m3/s), mm and m3/h at the interface.
'use strict';

const AIR = { rho: 1.15, mu: 1.86e-5 };
const ROUGH = 0.05e-3;

function gammaLn(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  let s = 1.000000000190015;
  for (let j = 0; j < 6; j++) s += c[j] / ++y;
  return -t + Math.log((2.5066282746310005 * s) / x);
}

// Superellipse |u/a|^n + |v/b|^n <= 1: area and perimeter (mm2, mm).
function sectionArea(a, b, n) {
  return 4 * a * b * Math.exp(2 * gammaLn(1 + 1 / n) - gammaLn(1 + 2 / n));
}

function sectionPerimeter(a, b, n, k) {
  const m = k || 64;
  let p = 0;
  let prev = null;
  for (let i = 0; i <= m; i++) {
    const th = (Math.PI / 2) * (i / m);
    const pt = [a * Math.pow(Math.cos(th), 2 / n), b * Math.pow(Math.sin(th), 2 / n)];
    if (prev) p += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
    prev = pt;
  }
  return 4 * p;
}

function darcy(re, dh) {
  if (re < 1) return 0;
  const lam = 64 / re;
  const turb = 0.25 / Math.pow(Math.log10(ROUGH / (3.7 * dh) + 5.74 / Math.pow(re, 0.9)), 2);
  if (re <= 2300) return lam;
  if (re >= 4000) return turb;
  const w = (re - 2300) / 1700;
  return lam * (1 - w) + turb * w;
}

// Idelchik: a smooth 90 deg bend, by its centreline radius over the hydraulic diameter; no
// more than a sharp mitred elbow (about 1.2) however tight.
function bend90(rOverD) {
  if (rOverD >= 1) return 0.21 / Math.sqrt(rOverD);
  return Math.min(1.2, 0.21 / Math.pow(Math.max(rOverD, 0.05), 2.5));
}

// opts: { friction, bends, area, exit } (each default true), kInlet (default 0).
function branchLoss(br, qM3h, opts) {
  const o = Object.assign({ friction: true, bends: true, area: true, exit: true, kInlet: 0 }, opts || {});
  const q = qM3h / 3600;
  const S = br.samples;
  const geo = S.map((s) => {
    const A = sectionArea(s.a, s.b, s.n) * 1e-6;
    const P = sectionPerimeter(s.a, s.b, s.n) * 1e-3;
    return { A, dh: (4 * A) / P, v: q / A };
  });
  const dyn = (v) => 0.5 * AIR.rho * v * v;
  const parts = { inlet: o.kInlet * dyn(geo[0].v), friction: 0, bends: 0, area: 0, exit: 0 };
  let run = null;
  const closeRun = () => {
    if (run.dir > 0) {
      const half = Math.atan(Math.abs(Math.sqrt(run.A1 / Math.PI) - Math.sqrt(run.A0 / Math.PI)) / Math.max(run.L, 1e-9));
      const k = half < 22.5 * Math.PI / 180 ? Math.min(1, 2.6 * Math.sin(half)) : 1;
      parts.area += k * Math.pow(1 - run.A0 / run.A1, 2) * dyn(run.v0);
    } else {
      parts.area += 0.05 * (1 - run.A1 / run.A0) * dyn(run.v1);
    }
  };
  for (let i = 0; i + 1 < S.length; i++) {
    const g0 = geo[i];
    const g1 = geo[i + 1];
    const ds = Math.hypot(S[i + 1].p[0] - S[i].p[0], S[i + 1].p[1] - S[i].p[1], S[i + 1].p[2] - S[i].p[2]) * 1e-3;
    if (ds <= 0) continue;
    const v = (g0.v + g1.v) / 2;
    const dh = (g0.dh + g1.dh) / 2;
    if (o.friction) parts.friction += darcy((AIR.rho * v * dh) / AIR.mu, dh) * (ds / dh) * dyn(v);
    if (o.bends && i > 0) {
      const t0 = S[i - 1].t;
      const t1 = S[i + 1].t;
      const c = Math.max(-1, Math.min(1, t0[0] * t1[0] + t0[1] * t1[1] + t0[2] * t1[2]));
      const turn = Math.acos(c) / 2;
      if (turn > 1e-6) {
        const R = ds / Math.max(turn, 1e-9);
        parts.bends += (turn / (Math.PI / 2)) * bend90(R / dh) * dyn(v);
      }
    }
    if (o.area) {
      // A run of widening (or narrowing) segments counts as one diffuser (or nozzle).
      const dir = g1.A > g0.A * 1.0001 ? 1 : g1.A < g0.A * 0.9999 ? -1 : 0;
      if (run && dir !== run.dir) { closeRun(); run = null; }
      if (dir && !run) run = { dir, A0: g0.A, v0: g0.v, L: 0 };
      if (run) { run.A1 = g1.A; run.v1 = g1.v; run.L += ds; }
    }
  }
  if (run) closeRun();
  if (o.exit) parts.exit = dyn(geo[geo.length - 1].v);
  const dp = parts.inlet + parts.friction + parts.bends + parts.area + parts.exit;
  return { dp, parts, vMax: Math.max(...geo.map((g) => g.v)), aMin: Math.min(...geo.map((g) => g.A)) * 1e6 };
}

// Sharp-edged orifice of area mm2 with discharge coefficient cd.
function orificeLoss(qM3h, areaMm2, cd) {
  const v = qM3h / 3600 / (areaMm2 * 1e-6);
  return (0.5 * AIR.rho * v * v) / Math.pow(cd || 0.65, 2);
}

// Flows through parallel paths with a common pressure drop: dps are functions q (m3/h) -> Pa,
// increasing; returns the flows (m3/h) adding up to qTotal.
function splitFlow(dps, qTotal) {
  const flowAt = (f, p) => {
    let lo = 0;
    let hi = qTotal;
    for (let i = 0; i < 50; i++) {
      const m = (lo + hi) / 2;
      if (f(m) < p) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  };
  let pLo = 0;
  let pHi = Math.max(...dps.map((f) => f(qTotal)));
  for (let i = 0; i < 50; i++) {
    const p = (pLo + pHi) / 2;
    const sum = dps.reduce((s, f) => s + flowAt(f, p), 0);
    if (sum < qTotal) pLo = p; else pHi = p;
  }
  const p = (pLo + pHi) / 2;
  return { q: dps.map((f) => flowAt(f, p)), dp: p };
}

module.exports = { AIR, ROUGH, sectionArea, sectionPerimeter, darcy, bend90, branchLoss, orificeLoss, splitFlow };
