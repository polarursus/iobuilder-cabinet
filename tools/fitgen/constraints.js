// Penalties of a duct design (tools/fitgen/duct.js branches) against the free space
// (tools/fitgen/space.js) and the printer:
//   clearance: the wall's outer surface stays in the frame's free space with the clearance to
//     the other frame's swept parts (mm of violation, summed over the sampled outline);
//   overhang: a duct printed upright (+Y) cannot be supported inside, so the ceiling of its
//     air (the inner surface facing down more than 50 deg) must bridge at most bridgeMax mm;
//   pieces: a part larger than the printer's cube is split, every joint a leak path;
//   section: no half-width under minHalf mm.
'use strict';

const { outline } = require('./duct.js');

// A downward face prints without support up to 50 deg from vertical (ASA, PPS-CF on the H2D).
const OVERHANG = Math.sin(50 * Math.PI / 180);

// opts: { clearance, step (every n-th sample), k (outline points), skip: [mm at start, mm at end] }
function clearancePenalty(br, frame, space, opts) {
  const o = Object.assign({ clearance: 5, step: 1, k: 16, skip: [0, 0] }, opts || {});
  let penalty = 0;
  let count = 0;
  let worst = 0;
  const S = br.samples;
  for (let i = 0; i < S.length; i += o.step) {
    const s = S[i];
    if (s.s < o.skip[0] || s.s > br.length - o.skip[1]) continue;
    for (const p of outline(s, br.wall, o.k)) {
      const d = space.dist(frame, p[0], p[1], p[2]);
      let v = Math.max(0, o.clearance - d.other);
      if (d.same === 0) v += 4;
      if (!d.inside) v += 4;
      if (v > 0) { penalty += v; count++; worst = Math.max(worst, v); }
    }
  }
  return { penalty, count, worst };
}

// Width (mm) of the inner surface's ceiling at a sample: outline edges whose outward normal
// (from the air into the wall) points up more than 50 deg from the horizontal.
function ceilingWidth(s, k) {
  const pts = outline(s, 0, k);
  let w = 0;
  for (let i = 0; i < k; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % k];
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len = Math.hypot(...e);
    if (len < 1e-9) continue;
    let n = [e[1] * s.t[2] - e[2] * s.t[1], e[2] * s.t[0] - e[0] * s.t[2], e[0] * s.t[1] - e[1] * s.t[0]];
    const mid = [(a[0] + b[0]) / 2 - s.p[0], (a[1] + b[1]) / 2 - s.p[1], (a[2] + b[2]) / 2 - s.p[2]];
    if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = n.map((v) => -v);
    const l = Math.hypot(...n);
    if (n[1] / l > OVERHANG) w += len;
  }
  return w;
}

function overhangPenalty(br, opts) {
  const o = Object.assign({ bridgeMax: 12, k: 32 }, opts || {});
  let penalty = 0;
  let maxCeiling = 0;
  const S = br.samples;
  for (let i = 0; i + 1 < S.length; i++) {
    const w = ceilingWidth(S[i], o.k);
    maxCeiling = Math.max(maxCeiling, w);
    if (w > o.bridgeMax) {
      const ds = Math.hypot(S[i + 1].p[0] - S[i].p[0], S[i + 1].p[1] - S[i].p[1], S[i + 1].p[2] - S[i].p[2]);
      penalty += ((w - o.bridgeMax) * ds) / 100;
    }
  }
  return { penalty, maxCeiling };
}

// Pieces of a branch for a printer cube of side cube (mm): the spine is cut where its running
// bounding box would outgrow the cube; joints carry the section's outer perimeter.
function pieces(br, cube) {
  const S = br.samples;
  const out = [];
  let lo = null;
  let hi = null;
  let start = 0;
  for (let i = 0; i < S.length; i++) {
    const r = Math.max(S[i].a, S[i].b) + br.wall;
    const l2 = S[i].p.map((v) => v - r);
    const h2 = S[i].p.map((v) => v + r);
    const nlo = lo ? lo.map((v, j) => Math.min(v, l2[j])) : l2;
    const nhi = hi ? hi.map((v, j) => Math.max(v, h2[j])) : h2;
    if (lo && nhi.some((v, j) => v - nlo[j] > cube)) {
      out.push({ from: start, to: i, size: hi.map((v, j) => v - lo[j]) });
      start = i;
      lo = l2;
      hi = h2;
    } else {
      lo = nlo;
      hi = nhi;
    }
  }
  out.push({ from: start, to: S.length - 1, size: hi.map((v, j) => v - lo[j]) });
  const joints = out.slice(1).map((p) => {
    const s = S[p.from];
    return 2 * Math.PI * Math.sqrt(((s.a + br.wall) ** 2 + (s.b + br.wall) ** 2) / 2);
  });
  return { pieces: out, joints: joints.length, jointPerimeter: joints.reduce((a, b) => a + b, 0) };
}

function sectionPenalty(br, minHalf) {
  let p = 0;
  br.samples.forEach((s) => { p += Math.max(0, minHalf - s.a) + Math.max(0, minHalf - s.b); });
  return p;
}

module.exports = { clearancePenalty, ceilingWidth, overhangPenalty, pieces, sectionPenalty };
