// Limited-memory BFGS minimisation with a backtracking (Armijo) line search, shared by the planar
// and the spatial cable band models. f(x) -> { E, g }; stops when a step lowers E by less than a
// relative 1e-11 (after 10 steps) or after iters steps.
'use strict';

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const axpy = (a, x, y) => { for (let i = 0; i < y.length; i++) y[i] += a * x[i]; };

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

module.exports = { lbfgs, dot, axpy };
