// A flat cable cassette (clock spring) for the turning head: the cables stand stacked on edge as
// one band in the annulus between a hub that turns with the head and a standing wall; the band's
// inner end is clamped on the hub, its outer end on the wall. sweep() solves the band's shape
// (elastica.js) from the middle of the travel out to each end in steps, each from the step
// before, and reads per material point of the band how far its curvature swings over the travel.
// That swing sets the bending strain range at a cable's surface, (d / 2) * dkappa, the driver of
// fatigue; no band shape can swing less than its average, travel / L (the hub end's tangent
// turns with the hub), which a spread spiral reaches and a loop that rolls through a U does not.
//   design: { hubR, wallR (the surfaces, mm), L (mm), w (where the middle of the travel sits between
//             the band wound out on the wall (0) and wound in on the hub (1): the angle the band
//             turns round the axis from the hub clamp to the wall clamp is L / rOut + w * (L / rIn -
//             L / rOut), which places the wall clamp), aIn, aOut (deg: the hub and the wall clamp
//             turn the band off the tangent towards the outside by these), t (band thickness, mm),
//             form (0..1, optional: the band formed to its home spiral, as a heat-set coiled cable
//             or a formed carrier strip the cables are clipped to; 0 or none: straight cables) }
//   sweep(design, { travel (deg), check (deg: solved this far for margin), step (deg), n (default
//             one node per 6 mm, so that crossing turns meet a node) }) -> { frames: [{ deg, pts,
//             kappa, rMin, hub, wall, pen, endErr }], ok (every frame to +-check), reached (deg: the
//             turn both ways that still solves), rMin, dk (per
//             node over +-travel), dkMax, dkBound, torque (N mm per N mm2 of EI) }
//   capacity(design, opts) -> { lo, hi }: the turn (deg) at which the band locks on the hub or the
//             wall or stops solving, searched past the travel
'use strict';
const E = require('./elastica.js');

const D2R = Math.PI / 180;

// A spring-carried band (d.spring: { ra, rb, turns, tw }): the cables clipped to a flat spiral
// spring formed to an Archimedean spiral from r ra to r rb over the given turns, with terminal
// curves of tw deg each from the hub clamp (rIn, tangential) and to the wall clamp (rOut,
// tangential). At home it lies stress-free in that shape; turning the hub makes the spiral
// breathe (a watch hairspring). Returns the natural shape: L, the wall clamp's angle, the
// segment angles and the natural curvature per node.
const springCache = new Map();
function springShape(d, n) {
  const sp = d.spring;
  const rIn = d.hubR + d.t / 2;
  const rOut = d.wallR - d.t / 2;
  const key = JSON.stringify([sp, rIn, rOut, n]);
  if (springCache.has(key)) return springCache.get(key);
  const tw = sp.tw * D2R;
  const body = 2 * Math.PI * sp.turns;
  const total = tw + body + tw;
  const ease = (u) => (1 - Math.cos(Math.PI * u)) / 2;
  const r = (psi) => {
    if (psi < tw) return rIn + (sp.ra - rIn) * ease(psi / tw);
    if (psi > tw + body) return sp.rb + (rOut - sp.rb) * ease((psi - tw - body) / tw);
    return sp.ra + (sp.rb - sp.ra) * ((psi - tw) / body);
  };
  const M = 6000;
  const dense = [];
  for (let i = 0; i <= M; i++) { const psi = (total * i) / M; const rr = r(psi); dense.push([rr * Math.cos(psi), rr * Math.sin(psi)]); }
  const cum = [0];
  for (let i = 1; i <= M; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const L = cum[M];
  const pts = [];
  let j = 1;
  for (let i = 0; i <= n; i++) {
    const sv = (L * i) / n;
    while (j < M && cum[j] < sv) j++;
    const f = (sv - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    pts.push([dense[j - 1][0] + f * (dense[j][0] - dense[j - 1][0]), dense[j - 1][1] + f * (dense[j][1] - dense[j - 1][1])]);
  }
  const theta = new Float64Array(n);
  for (let i = 0; i < n; i++) theta[i] = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
  for (let i = 1; i < n; i++) { while (theta[i] - theta[i - 1] > Math.PI) theta[i] -= 2 * Math.PI; while (theta[i] - theta[i - 1] < -Math.PI) theta[i] += 2 * Math.PI; }
  const ds = L / n;
  const k0 = new Float64Array(n + 1);
  k0[0] = (theta[0] - Math.PI / 2) / ds;
  for (let i = 1; i < n; i++) k0[i] = (theta[i] - theta[i - 1]) / ds;
  k0[n] = (total + Math.PI / 2 - theta[n - 1]) / ds;
  const out = { L, total, theta, k0 };
  springCache.set(key, out);
  return out;
}

// The band length of a design (a spring-carried band takes it from its spring).
function lengthOf(d, n) {
  return d.spring ? springShape(d, n).L : d.L;
}

function specOf(d, deg, n) {
  if (d.spring) {
    const S = springShape(d, n);
    return { L: S.L, n, rIn: d.hubR + d.t / 2, rOut: d.wallR - d.t / 2, phiIn: deg * D2R, phiOut: S.total, t: d.t, dirIn: 1, dirOut: 1, aIn: 0, aOut: 0, k0: S.k0, theta0: deg === 0 ? Array.from(S.theta, (v) => v + deg * D2R) : null };
  }
  const rIn = d.hubR + d.t / 2;
  const rOut = d.wallR - d.t / 2;
  const sweep = d.L / rOut + d.w * (d.L / rIn - d.L / rOut);
  const spec = { L: d.L, n, rIn, rOut, phiIn: deg * D2R, phiOut: sweep, t: d.t, dirIn: 1, dirOut: 1, aIn: (d.aIn || 0) * D2R, aOut: (d.aOut || 0) * D2R, sweep: deg === 0 ? sweep : null };
  if (d.form) spec.k0 = formed(d, n);
  return spec;
}

// A band formed to the spiral it lies in at home (d.form of the way: 0 straight, 1 fully): its
// natural curvature per node from the start spiral at home, the clamp joints left straight.
const formCache = new Map();
function formed(d, n) {
  const key = JSON.stringify([d.hubR, d.wallR, d.L, d.w, d.t, n]);
  if (!formCache.has(key)) {
    const rIn = d.hubR + d.t / 2;
    const rOut = d.wallR - d.t / 2;
    const sweep = d.L / rOut + d.w * (d.L / rIn - d.L / rOut);
    const th = E.guess({ L: d.L, n, rIn, rOut, phiIn: 0, phiOut: sweep, dirIn: 1, sweep });
    const ds = d.L / n;
    const k = new Float64Array(n + 1);
    for (let i = 1; i < n; i++) k[i] = (th[i] - th[i - 1]) / ds;
    k[0] = k[1];
    k[n] = k[n - 1];
    formCache.set(key, k);
  }
  return formCache.get(key).map((v) => v * d.form);
}
const good = (r, n) => r.endErr < 0.5 && r.pen < 0.6 && r.hub < 0.6 * n && r.wall < 0.6 * n;

function sweep(design, opts) {
  const o = Object.assign({ travel: 95, step: 5 }, opts || {});
  o.check = Math.max(o.check || o.travel, o.travel);
  o.n = o.n || Math.ceil(lengthOf(design, 2000) / 6);
  const frames = [];
  const centre = E.solve(specOf(design, 0, o.n), null);
  const keep = (deg, r) => frames.push({ deg, pts: r.pts, kappa: r.kappa, rMin: r.rMin, energy: r.energy, hub: r.hub, wall: r.wall, pen: r.pen, endErr: r.endErr });
  keep(0, centre);
  const reach = { hi: 0, lo: 0 };
  for (const sign of [1, -1]) {
    let prev = centre.theta;
    for (let a = o.step; a <= o.check + 1e-9; a += o.step) {
      const r = E.solve(specOf(design, sign * a, o.n), prev);
      prev = r.theta;
      keep(sign * a, r);
      if (!good(r, o.n)) break;
      reach[sign > 0 ? 'hi' : 'lo'] = a;
    }
  }
  frames.sort((a, b) => a.deg - b.deg);
  const ok = frames.every((f) => good(f, o.n));
  const inTravel = frames.filter((f) => Math.abs(f.deg) <= o.travel + 1e-9);
  const dk = [];
  for (let k = 0; k <= o.n; k++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const f of inTravel) { lo = Math.min(lo, f.kappa[k]); hi = Math.max(hi, f.kappa[k]); }
    dk.push(hi - lo);
  }
  const dkMax = Math.max(...dk);
  let torque = 0;
  for (let i = 1; i < frames.length; i++) torque = Math.max(torque, Math.abs(frames[i].energy - frames[i - 1].energy) / ((frames[i].deg - frames[i - 1].deg) * D2R));
  return { frames, ok: ok && frames.length === 1 + 2 * Math.round(o.check / o.step), reached: good(centre, o.n) ? Math.min(reach.hi, reach.lo) : 0, n: o.n, rMin: Math.min(...inTravel.map((f) => f.rMin)), dk, dkMax, dkBound: (2 * o.travel * D2R) / lengthOf(design, o.n), L: lengthOf(design, o.n), torque };
}

function capacity(design, opts) {
  const o = Object.assign({ step: 5, max: 240 }, opts || {});
  o.n = o.n || Math.ceil(lengthOf(design, 2000) / 6);
  const centre = E.solve(specOf(design, 0, o.n), null);
  const out = {};
  for (const sign of [1, -1]) {
    let prev = centre.theta;
    let a = 0;
    for (a = o.step; a <= o.max; a += o.step) {
      const r = E.solve(specOf(design, sign * a, o.n), prev);
      if (!good(r, o.n)) break;
      prev = r.theta;
    }
    out[sign > 0 ? 'hi' : 'lo'] = sign * (a - o.step);
  }
  return out;
}

module.exports = { sweep, capacity, specOf, springShape, lengthOf };
