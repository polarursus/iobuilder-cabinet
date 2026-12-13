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
//             turn the band off the tangent towards the outside by these), t (band thickness, mm) }
//   sweep(design, { travel (deg), check (deg: solved this far for margin), step (deg), n (default
//             one node per 6 mm, so that crossing turns meet a node) }) -> { frames: [{ deg, pts,
//             kappa, rMin, hub, wall, pen, endErr }], ok (every frame to +-check), rMin, dk (per
//             node over +-travel), dkMax, dkBound, torque (N mm per N mm2 of EI) }
//   capacity(design, opts) -> { lo, hi }: the turn (deg) at which the band locks on the hub or the
//             wall or stops solving, searched past the travel
'use strict';
const E = require('./elastica.js');

const D2R = Math.PI / 180;

function specOf(d, deg, n) {
  const rIn = d.hubR + d.t / 2;
  const rOut = d.wallR - d.t / 2;
  const sweep = d.L / rOut + d.w * (d.L / rIn - d.L / rOut);
  return { L: d.L, n, rIn, rOut, phiIn: deg * D2R, phiOut: sweep, t: d.t, dirIn: 1, dirOut: 1, aIn: (d.aIn || 0) * D2R, aOut: (d.aOut || 0) * D2R, sweep: deg === 0 ? sweep : null };
}
const good = (r, n) => r.endErr < 0.5 && r.pen < 0.6 && r.hub < 0.6 * n && r.wall < 0.6 * n;

function sweep(design, opts) {
  const o = Object.assign({ travel: 95, step: 5 }, opts || {});
  o.check = Math.max(o.check || o.travel, o.travel);
  o.n = o.n || Math.ceil(design.L / 6);
  const frames = [];
  const centre = E.solve(specOf(design, 0, o.n), null);
  const keep = (deg, r) => frames.push({ deg, pts: r.pts, kappa: r.kappa, rMin: r.rMin, energy: r.energy, hub: r.hub, wall: r.wall, pen: r.pen, endErr: r.endErr });
  keep(0, centre);
  for (const sign of [1, -1]) {
    let prev = centre.theta;
    for (let a = o.step; a <= o.check + 1e-9; a += o.step) {
      const r = E.solve(specOf(design, sign * a, o.n), prev);
      prev = r.theta;
      keep(sign * a, r);
      if (!good(r, o.n)) break;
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
  return { frames, ok: ok && frames.length === 1 + 2 * Math.round(o.check / o.step), n: o.n, rMin: Math.min(...inTravel.map((f) => f.rMin)), dk, dkMax, dkBound: (2 * o.travel * D2R) / design.L, torque };
}

function capacity(design, opts) {
  const o = Object.assign({ step: 5, max: 240 }, opts || {});
  o.n = o.n || Math.ceil(design.L / 6);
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

module.exports = { sweep, capacity, specOf };
