// Planar elastica of a cable band in a flat annular cassette (a clock spring): the band's
// centreline is a chain of n equal segments of length ds = L / n, given by the segment angles;
// its bending energy is EI/2 * sum (dtheta)^2 / ds. The inner end is clamped on the hub that
// turns with the head (centreline radius rIn, at angle phiIn, leaving along the hub), the outer
// end on the standing wall (centreline radius rOut, at angle phiOut, arriving along the wall).
// Stiff penalties keep the end on its clamp, the band between the hub and the wall and its turns
// at least the band's thickness t apart (turns lie on each other, as in a clock spring). The
// equilibrium is the minimum of the energy (a formed band bends from its natural curvature), found
// by a quasi-Newton (L-BFGS) descent. Lengths in
// mm, angles in radians, EI = 1 (the shape does not depend on the stiffness; forces scale with it).
//   solve(spec, start) -> { theta, pts, kappa (signed, 1/mm, at the n + 1 nodes: the hub clamp,
//     the joints, the wall clamp), rMin, energy, hub, wall (nodes on them), pen (largest
//     penetration of the hub, the wall or another turn, mm), endErr (mm) }
//     spec: { L, n, rIn, rOut, phiIn, phiOut, t, dirIn (+1: the band leaves the hub turning with
//             the angle), dirOut (+1: it meets the wall turning the same way), aIn, aOut (rad: the
//             clamps turn the band off the tangent towards the outside by these), sweep (optional:
//             the angle the start spiral turns through from the hub clamp to the wall clamp), k0
//             (optional: the band's natural curvature at the n + 1 nodes, a band formed to a
//             spiral; else straight), theta0 (optional: the start shape's segment angles) }
//     start: theta of a neighbouring solution (continuation) or null (a spiral guess)
'use strict';

const TAU = 2 * Math.PI;
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const axpy = (a, x, y) => { for (let i = 0; i < y.length; i++) y[i] += a * x[i]; };

function nodes(theta, p0, ds) {
  const n = theta.length;
  const X = new Float64Array(n + 1);
  const Y = new Float64Array(n + 1);
  X[0] = p0[0];
  Y[0] = p0[1];
  for (let i = 0; i < n; i++) { X[i + 1] = X[i] + ds * Math.cos(theta[i]); Y[i + 1] = Y[i] + ds * Math.sin(theta[i]); }
  return { X, Y };
}

// Pairs of nodes on different turns closer than t: a uniform hash of cell t.
function selfPairs(X, Y, t, skip, fn) {
  const cells = new Map();
  const n = X.length;
  for (let k = 0; k < n; k++) {
    const key = `${Math.floor(X[k] / t)},${Math.floor(Y[k] / t)}`;
    let a = cells.get(key);
    if (!a) cells.set(key, (a = []));
    a.push(k);
  }
  for (let k = 0; k < n; k++) {
    const cx = Math.floor(X[k] / t);
    const cy = Math.floor(Y[k] / t);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const a = cells.get(`${cx + dx},${cy + dy}`);
      if (!a) continue;
      for (const j of a) {
        if (j < k + skip) continue;
        const ex = X[j] - X[k];
        const ey = Y[j] - Y[k];
        const d = Math.hypot(ex, ey);
        if (d < t) fn(k, j, d, ex, ey);
      }
    }
  }
}

function energyGrad(theta, S, w) {
  const n = theta.length;
  const ds = S.ds;
  const g = new Float64Array(n);
  let E = 0;
  const k0 = S.k0;
  const bend = (a, b, i, j, q) => {
    const d = b - a - (k0 ? k0[q] * ds : 0);
    E += (d * d) / ds;
    const gd = (2 * d) / ds;
    if (i >= 0) g[i] -= gd;
    if (j >= 0) g[j] += gd;
  };
  bend(S.tIn, theta[0], -1, 0, 0);
  for (let i = 0; i + 1 < n; i++) bend(theta[i], theta[i + 1], i, i + 1, i + 1);
  bend(theta[n - 1], S.tOut, n - 1, -1, n);
  const { X, Y } = nodes(theta, S.p0, ds);
  const FX = new Float64Array(n + 1);
  const FY = new Float64Array(n + 1);
  const ex = X[n] - S.p1[0];
  const ey = Y[n] - S.p1[1];
  E += w.end * (ex * ex + ey * ey);
  FX[n] += 2 * w.end * ex;
  FY[n] += 2 * w.end * ey;
  for (let k = 1; k < n; k++) {
    const r = Math.hypot(X[k], Y[k]);
    let f = 0;
    if (r < S.rIn) f = r - S.rIn;
    else if (r > S.rOut) f = r - S.rOut;
    if (f !== 0) {
      E += w.contact * f * f;
      FX[k] += (2 * w.contact * f * X[k]) / r;
      FY[k] += (2 * w.contact * f * Y[k]) / r;
    }
  }
  selfPairs(X, Y, S.t, S.skip, (k, j, d, dx, dy) => {
    const f = S.t - d;
    E += w.contact * f * f;
    const c = (-2 * w.contact * f) / Math.max(d, 1e-9);
    FX[j] += c * dx;
    FY[j] += c * dy;
    FX[k] -= c * dx;
    FY[k] -= c * dy;
  });
  let ax = 0;
  let ay = 0;
  for (let j = n - 1; j >= 0; j--) {
    ax += FX[j + 1];
    ay += FY[j + 1];
    g[j] += ds * (-ax * Math.sin(theta[j]) + ay * Math.cos(theta[j]));
  }
  return { E, g };
}

function lbfgs(f, x0, iters, m = 8) {
  let x = Float64Array.from(x0);
  let { E, g } = f(x);
  const S = [];
  const Yv = [];
  for (let it = 0; it < iters; it++) {
    const q = Float64Array.from(g);
    const alpha = [];
    for (let k = S.length - 1; k >= 0; k--) {
      const a = dot(S[k], q) / dot(Yv[k], S[k]);
      alpha[k] = a;
      axpy(-a, Yv[k], q);
    }
    if (S.length) {
      const gamma = dot(S[S.length - 1], Yv[S.length - 1]) / dot(Yv[S.length - 1], Yv[S.length - 1]);
      for (let i = 0; i < q.length; i++) q[i] *= gamma;
    } else {
      const gn = Math.sqrt(dot(g, g)) || 1;
      for (let i = 0; i < q.length; i++) q[i] *= 0.01 / gn;
    }
    for (let k = 0; k < S.length; k++) {
      const b = dot(Yv[k], q) / dot(Yv[k], S[k]);
      axpy(alpha[k] - b, S[k], q);
    }
    if (dot(g, q) <= 0) { S.length = 0; Yv.length = 0; continue; }
    let step = 1;
    let xn = null;
    let r = null;
    for (let ls = 0; ls < 40; ls++) {
      xn = Float64Array.from(x);
      axpy(-step, q, xn);
      r = f(xn);
      if (r.E <= E - 1e-4 * step * dot(g, q)) break;
      step *= 0.5;
      r = null;
    }
    if (!r) break;
    const s = new Float64Array(x.length);
    const y = new Float64Array(x.length);
    for (let i = 0; i < x.length; i++) { s[i] = xn[i] - x[i]; y[i] = r.g[i] - g[i]; }
    if (dot(s, y) > 1e-14) { S.push(s); Yv.push(y); if (S.length > m) { S.shift(); Yv.shift(); } }
    const dE = E - r.E;
    x = xn;
    E = r.E;
    g = r.g;
    if (it > 10 && dE < 1e-11 * Math.max(1, Math.abs(E))) break;
  }
  return x;
}

function clampState(spec) {
  const p0 = [spec.rIn * Math.cos(spec.phiIn), spec.rIn * Math.sin(spec.phiIn)];
  const p1 = [spec.rOut * Math.cos(spec.phiOut), spec.rOut * Math.sin(spec.phiOut)];
  const sIn = spec.dirIn > 0 ? 1 : -1;
  const sOut = (spec.dirOut || 1) * sIn;
  const tIn = spec.phiIn + sIn * (Math.PI / 2 - (spec.aIn || 0));
  const tOut = spec.phiOut + sOut * (Math.PI / 2 - (spec.aOut || 0));
  return { p0, p1, tIn, tOut };
}

// A spiral from the hub clamp to the wall clamp turning the way the band leaves the hub: of the
// sweeps that reach the wall clamp, the one nearest the middle of L / rOut .. L / rIn; the radius
// grows as u^p with p set so the spiral is L long; resampled to n equal segments.
function guess(spec) {
  const n = spec.n;
  const dir = spec.dirIn > 0 ? 1 : -1;
  let base = (spec.phiOut - spec.phiIn) * dir;
  while (base <= 0) base += TAU;
  const mid = (spec.L / spec.rOut + spec.L / spec.rIn) / 2;
  let sweep = base;
  for (let k = 0; k < 16; k++) if (Math.abs(base + k * TAU - mid) < Math.abs(sweep - mid)) sweep = base + k * TAU;
  if (spec.sweep) sweep = spec.sweep;
  const curve = (p, m) => {
    const pts = [];
    for (let i = 0; i <= m; i++) {
      const u = i / m;
      const a = spec.phiIn + dir * sweep * u;
      const r = spec.rIn + (spec.rOut - spec.rIn) * Math.pow(u, p);
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return pts;
  };
  const len = (pts) => pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0);
  let lo = 0.05;
  let hi = 20;
  for (let it = 0; it < 50; it++) {
    const pm = Math.sqrt(lo * hi);
    if (len(curve(pm, 1500)) > spec.L) lo = pm; else hi = pm;
  }
  const dense = curve(Math.sqrt(lo * hi), 3000);
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = cum[cum.length - 1];
  const pts = [];
  let j = 1;
  for (let i = 0; i <= n; i++) {
    const sv = (total * i) / n;
    while (j < cum.length - 1 && cum[j] < sv) j++;
    const f = (sv - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    pts.push([dense[j - 1][0] + f * (dense[j][0] - dense[j - 1][0]), dense[j - 1][1] + f * (dense[j][1] - dense[j - 1][1])]);
  }
  const theta = new Float64Array(n);
  for (let i = 0; i < n; i++) theta[i] = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
  for (let i = 1; i < n; i++) { while (theta[i] - theta[i - 1] > Math.PI) theta[i] -= TAU; while (theta[i] - theta[i - 1] < -Math.PI) theta[i] += TAU; }
  return theta;
}

const STAGES = [{ end: 1e-2, contact: 1e-1 }, { end: 1e0, contact: 1e1 }, { end: 1e2, contact: 1e3 }];

function solve(spec, start) {
  const C = clampState(spec);
  const n = spec.n;
  const ds = spec.L / n;
  const t = spec.t || 6.5;
  const S = { ds, rIn: spec.rIn, rOut: spec.rOut, p0: C.p0, p1: C.p1, tIn: C.tIn, tOut: C.tOut, t, skip: Math.ceil((2 * t) / ds) + 1, k0: spec.k0 || null };
  let theta = start ? Float64Array.from(start) : spec.theta0 ? Float64Array.from(spec.theta0) : guess(spec);
  while (S.tIn - theta[0] > Math.PI) S.tIn -= TAU;
  while (S.tIn - theta[0] < -Math.PI) S.tIn += TAU;
  while (S.tOut - theta[n - 1] > Math.PI) S.tOut -= TAU;
  while (S.tOut - theta[n - 1] < -Math.PI) S.tOut += TAU;
  for (const w of start ? STAGES.slice(1) : STAGES) theta = lbfgs((x) => energyGrad(x, S, w), theta, 500);
  const { X, Y } = nodes(theta, S.p0, ds);
  const kappa = new Float64Array(n + 1);
  kappa[0] = (theta[0] - S.tIn) / ds;
  for (let i = 1; i < n; i++) kappa[i] = (theta[i] - theta[i - 1]) / ds;
  kappa[n] = (S.tOut - theta[n - 1]) / ds;
  let kmax = 0;
  for (const k of kappa) kmax = Math.max(kmax, Math.abs(k));
  let energy = 0;
  kappa.forEach((k, q) => { const e = k - (S.k0 ? S.k0[q] : 0); energy += 0.5 * e * e * ds; });
  let hub = 0;
  let wall = 0;
  let pen = 0;
  for (let k = 1; k < n; k++) {
    const r = Math.hypot(X[k], Y[k]);
    if (r < S.rIn + 0.5) hub++;
    if (r > S.rOut - 0.5) wall++;
    pen = Math.max(pen, S.rIn - r, r - S.rOut);
  }
  selfPairs(X, Y, t, S.skip, (k, j, d) => { pen = Math.max(pen, t - d); });
  const pts = [];
  for (let k = 0; k <= n; k++) pts.push([X[k], Y[k]]);
  return { theta: Array.from(theta), pts, kappa: Array.from(kappa), rMin: 1 / Math.max(kmax, 1e-12), energy, hub, wall, pen, endErr: Math.hypot(X[n] - S.p1[0], Y[n] - S.p1[1]) };
}

module.exports = { solve, guess, nodes };
