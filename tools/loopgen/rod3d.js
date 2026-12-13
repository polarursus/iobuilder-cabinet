// Spatial elastic rod of a cable band (z up): a chain of n equal segments of length ds = L / n,
// each segment's direction t_i given by an azimuth a_i and an elevation b_i, so the band keeps its
// length. Energies (N mm): bending EI (1 - t . t') 2 / ds at every joint (the two clamp tangents
// included), twist GJ / (2 L) (Tw - tw0)^2 with Tw the angle from the clamp-to-clamp parallel
// transport of the start clamp's normal to the end clamp's normal (an isotropic rod with no
// natural twist spreads its twist evenly; tw0 its value when installed at home), weight q per mm,
// and stiff penalties for the end clamp's position, the radial walls (rIn <= r <= rOut) and a
// helical channel: a ramp of pitch p rising with the angle round the axis, the band's centre kept
// between hMin and hMax above the ramp under it and below the next turn of the ramp; past the
// ramp's end (phi > phiEnd) only the ramp's last turn below. Minimised by L-BFGS.
//   solve(spec, start) -> { vars, pts, kappa: [[k1, k2] per joint, in the material frame],
//     tw (rad), rMin, pen (mm), endErr (mm), wall, tube (nodes on the walls) }
//   spec: { n, L, p0, p1, ts, te (unit clamp tangents), EI, GJ, q, tw0 (or null: no twist
//     energy), rIn, rOut, p, hMin, hMax, phi0, phiEnd, guess (vars), form (optional: a spine
//     formed to the designed shape, { EI, cn: [], cz: [] } its stiffness and its curvature per
//     joint towards the axis and upwards, EI ds ((c . n - cn)^2 + (c_z - cz)^2) per joint) }
'use strict';
const { lbfgs } = require('./lbfgs.js');

const TAU = 2 * Math.PI;
const UP = [0, 0, 1];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// The clamp's material normal: up, square to the tangent.
const normalOf = (t) => norm(sub(UP, scale(t, dot3(UP, t))));

function tangents(vars, n) {
  const T = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = vars[i];
    const b = vars[n + i];
    T[i] = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
  }
  return T;
}

// Parallel transport of d from u to v (the smallest rotation taking u to v).
function transport(d, u, v) {
  const c = dot3(u, v);
  const k = cross(u, v);
  const s = Math.hypot(k[0], k[1], k[2]);
  if (s < 1e-12) return d;
  const ax = scale(k, 1 / s);
  const kd = cross(ax, d);
  const along = dot3(ax, d) * (1 - c);
  return [d[0] * c + kd[0] * s + ax[0] * along, d[1] * c + kd[1] * s + ax[1] * along, d[2] * c + kd[2] * s + ax[2] * along];
}

// The twist angle (rad) between the transported start normal and the end clamp's normal, and the
// transported normal at every joint (for the material frame).
function twistOf(J) {
  let d = normalOf(J[0]);
  const frames = [d];
  for (let j = 0; j + 1 < J.length; j++) {
    d = transport(d, J[j], J[j + 1]);
    frames.push(d);
  }
  const te = J[J.length - 1];
  const de = normalOf(te);
  const tw = Math.atan2(dot3(cross(d, de), te), dot3(d, de));
  return { tw, frames };
}

const unwrapNear = (v, ref) => { while (v - ref > Math.PI) v -= TAU; while (v - ref < -Math.PI) v += TAU; return v; };

function energyGrad(vars, S, w, twSign) {
  const n = S.n;
  const ds = S.ds;
  const T = tangents(vars, n);
  const J = [S.ts].concat(T, [S.te]);
  const gT = T.map(() => [0, 0, 0]);
  let E = 0;
  const X = [S.p0.slice()];
  for (let i = 0; i < n; i++) { const p = X[i]; X.push([p[0] + ds * T[i][0], p[1] + ds * T[i][1], p[2] + ds * T[i][2]]); }
  const F = X.map(() => [0, 0, 0]);
  // a spine formed to the band's designed shape: its curvature (v - u) / ds at each joint held to
  // the designed one in the joint's inward radial and vertical directions
  if (S.form) {
    const Fm = S.form;
    for (let j = 0; j + 1 < J.length; j++) {
      const u = J[j];
      const v = J[j + 1];
      const c = [(v[0] - u[0]) / ds, (v[1] - u[1]) / ds, (v[2] - u[2]) / ds];
      const [x, y] = X[j];
      const r = Math.hypot(x, y);
      const nr = [-x / r, -y / r, 0];
      const en = dot3(c, nr) - Fm.cn[j];
      const ez = c[2] - Fm.cz[j];
      E += Fm.EI * ds * (en * en + ez * ez);
      const gc = [2 * Fm.EI * (en * nr[0]), 2 * Fm.EI * (en * nr[1]), 2 * Fm.EI * ez];
      if (j - 1 >= 0 && j - 1 < n) { const g = gT[j - 1]; g[0] -= gc[0]; g[1] -= gc[1]; g[2] -= gc[2]; }
      if (j < n) { const g = gT[j]; g[0] += gc[0]; g[1] += gc[1]; g[2] += gc[2]; }
      if (j >= 1) {
        const r3 = r * r * r;
        const dnx = [-(y * y) / r3, (x * y) / r3, 0];
        const dny = [(x * y) / r3, -(x * x) / r3, 0];
        F[j][0] += 2 * Fm.EI * ds * en * dot3(c, dnx);
        F[j][1] += 2 * Fm.EI * ds * en * dot3(c, dny);
      }
    }
  }
  // bending
  const cb = (2 * S.EI) / ds;
  for (let j = 0; j + 1 < J.length; j++) {
    const u = J[j];
    const v = J[j + 1];
    E += cb * (1 - dot3(u, v));
    if (j - 1 >= 0 && j - 1 < n) { const g = gT[j - 1]; g[0] -= cb * v[0]; g[1] -= cb * v[1]; g[2] -= cb * v[2]; }
    if (j < n) { const g = gT[j]; g[0] -= cb * u[0]; g[1] -= cb * u[1]; g[2] -= cb * u[2]; }
  }
  // twist (the reference twist's change with the tangents, Bergou et al. 2008)
  if (S.tw0 !== null && S.GJ > 0) {
    const tw = unwrapNear(twistOf(J).tw, S.tw0);
    const dtw = tw - S.tw0;
    E += (S.GJ / (2 * S.L)) * dtw * dtw;
    const c = (S.GJ / S.L) * dtw * twSign;
    for (let j = 0; j + 1 < J.length; j++) {
      const u = J[j];
      const v = J[j + 1];
      const kb = scale(cross(u, v), 2 / (1 + dot3(u, v)));
      if (j - 1 >= 0 && j - 1 < n) { const g = gT[j - 1]; g[0] += c * kb[0] / 2; g[1] += c * kb[1] / 2; g[2] += c * kb[2] / 2; }
      if (j < n) { const g = gT[j]; g[0] += c * kb[0] / 2; g[1] += c * kb[1] / 2; g[2] += c * kb[2] / 2; }
    }
  }
  // weight, the end clamp and the walls
  const wq = S.q * ds;
  for (let k = 1; k <= n; k++) { E += wq * X[k][2]; F[k][2] += wq; }
  const e = sub(X[n], S.p1);
  E += w.end * dot3(e, e);
  F[n][0] += 2 * w.end * e[0]; F[n][1] += 2 * w.end * e[1]; F[n][2] += 2 * w.end * e[2];
  let phiPrev = S.phi0;
  let aPrev = Math.atan2(S.p0[1], S.p0[0]);
  for (let k = 1; k < n; k++) {
    const [x, y, z] = X[k];
    const r2 = x * x + y * y;
    const r = Math.sqrt(r2);
    let f = 0;
    if (r < S.rIn) f = r - S.rIn; else if (r > S.rOut) f = r - S.rOut;
    if (f) { E += w.contact * f * f; F[k][0] += 2 * w.contact * f * x / r; F[k][1] += 2 * w.contact * f * y / r; }
    const a = Math.atan2(y, x);
    const phi = phiPrev + unwrapNear(a - aPrev, 0);
    phiPrev = phi;
    aPrev = a;
    let h = z - (S.p * phi) / TAU;
    let hi = S.hMax;
    if (phi > S.phiEnd) { h += S.p; hi = Infinity; }
    let g = 0;
    if (h < S.hMin) g = h - S.hMin; else if (h > hi) g = h - hi;
    if (g) {
      E += w.contact * g * g;
      const c = 2 * w.contact * g;
      const kp = S.p / TAU / r2;
      F[k][0] += c * kp * y; F[k][1] -= c * kp * x; F[k][2] += c;
    }
  }
  // forces to tangents (node k moves with every segment before it), then to the angles
  let acc = [0, 0, 0];
  for (let i = n - 1; i >= 0; i--) {
    acc = [acc[0] + F[i + 1][0], acc[1] + F[i + 1][1], acc[2] + F[i + 1][2]];
    gT[i][0] += ds * acc[0]; gT[i][1] += ds * acc[1]; gT[i][2] += ds * acc[2];
  }
  const grad = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    const a = vars[i];
    const b = vars[n + i];
    const ta = [-Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a), 0];
    const tb = [-Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b)];
    grad[i] = dot3(gT[i], ta);
    grad[n + i] = dot3(gT[i], tb);
  }
  return { E, g: grad, X };
}

// The sign of the twist gradient (+1 or -1), checked once against a finite difference.
let TW_SIGN = null;
function twistSign(S, vars) {
  if (TW_SIGN !== null) return TW_SIGN;
  const w = { end: 0, contact: 0 };
  const S2 = Object.assign({}, S, { EI: 0, q: 0, form: null, tw0: twistOf([S.ts].concat(tangents(vars, S.n), [S.te])).tw + 0.3 });
  const base = energyGrad(vars, S2, w, 1);
  let i = 0;
  for (let k = 1; k < base.g.length; k++) if (Math.abs(base.g[k]) > Math.abs(base.g[i])) i = k;
  const h = 1e-6;
  const v2 = Float64Array.from(vars);
  v2[i] += h;
  const fd = (energyGrad(v2, S2, w, 1).E - base.E) / h;
  TW_SIGN = Math.sign(fd) === Math.sign(base.g[i]) || Math.abs(base.g[i]) < 1e-12 ? 1 : -1;
  return TW_SIGN;
}

const STAGES = [{ end: 1e-1, contact: 1e-1 }, { end: 1e1, contact: 1e1 }, { end: 1e3, contact: 1e3 }];

function solve(spec, start) {
  const n = spec.n;
  const S = Object.assign({ ds: spec.L / n }, spec);
  const k = S.EI / Math.pow(S.ds, 3);
  let vars = Float64Array.from(start || spec.guess);
  const sign = twistSign(S, vars);
  for (const st of start ? STAGES.slice(1) : STAGES) {
    const w = { end: st.end * k, contact: st.contact * k };
    vars = lbfgs((x) => energyGrad(x, S, w, sign), vars, 600);
  }
  return summary(vars, S);
}

function summary(vars, S) {
  const n = S.n;
  const T = tangents(vars, n);
  const J = [S.ts].concat(T, [S.te]);
  const { tw, frames } = twistOf(J);
  const twm = S.tw0 === null ? 0 : unwrapNear(tw, S.tw0) - S.tw0;
  const X = [S.p0.slice()];
  for (let i = 0; i < n; i++) { const p = X[i]; X.push([p[0] + S.ds * T[i][0], p[1] + S.ds * T[i][1], p[2] + S.ds * T[i][2]]); }
  // curvature at every joint in the material frame (the transported normal turned by the share of
  // the elastic twist up to that joint)
  const kappa = [];
  let kmax = 0;
  for (let j = 0; j + 1 < J.length; j++) {
    const u = J[j];
    const v = J[j + 1];
    const kb = scale(cross(u, v), 2 / (1 + dot3(u, v)) / S.ds);
    const d0 = frames[j + 1];
    const t = v;
    const ang = (twm * j) / (J.length - 2);
    const d1 = norm(sub(scale(d0, Math.cos(ang)), scale(cross(d0, t), -Math.sin(ang))));
    const d2 = cross(t, d1);
    kappa.push([dot3(kb, d1), dot3(kb, d2)]);
    kmax = Math.max(kmax, Math.hypot(kb[0], kb[1], kb[2]));
  }
  let pen = 0;
  let wall = 0;
  let tube = 0;
  let phiPrev = S.phi0;
  let aPrev = Math.atan2(S.p0[1], S.p0[0]);
  for (let k = 1; k < n; k++) {
    const [x, y, z] = X[k];
    const r = Math.hypot(x, y);
    if (r > S.rOut - 0.5) wall++;
    if (r < S.rIn + 0.5) tube++;
    pen = Math.max(pen, S.rIn - r, r - S.rOut);
    const a = Math.atan2(y, x);
    const phi = phiPrev + unwrapNear(a - aPrev, 0);
    phiPrev = phi;
    aPrev = a;
    let h = z - (S.p * phi) / TAU;
    let hi = S.hMax;
    if (phi > S.phiEnd) { h += S.p; hi = Infinity; }
    pen = Math.max(pen, S.hMin - h, h - hi);
  }
  return { vars: Array.from(vars), pts: X, kappa, tw: twm, twRaw: tw, rMin: 1 / Math.max(kmax, 1e-12), pen, wall, tube, endErr: Math.hypot(...sub(X[n], S.p1)) };
}

module.exports = { solve, tangents, twistOf, normalOf, energyGrad };
