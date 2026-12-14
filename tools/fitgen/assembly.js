// Printable pieces of a duct (tools/fitgen/duct.js branch specs): a branch cut at given arc
// lengths into pieces joined by slip joints (the upstream piece runs on as a spigot L mm into
// a sleeve on the downstream one, gap mm all round), and mounting posts (a pad on the duct's
// outer wall with a standoff along a direction to the fixing surface, a screw hole through it).
//   pieces(spec, cuts, { L, gap }) -> [{ spec, sleeve }] branch specs of the pieces and their
//     sleeves (or null for the first piece)
//   post(at, dir, length, { r, hole, depth }) -> SDF of a standoff from point at along dir (unit)
'use strict';

const { branch } = require('./duct.js');
const { tag } = require('./features.js');

// The full branch's samples with their sections, as the points and sections of a branch spec
// over the arc length window [s0, s1].
function window(full, s0, s1, grow) {
  const S = full.samples;
  const lerp = (a, b, t) => a + (b - a) * t;
  const at = (s) => {
    let i = 0;
    while (i + 2 < S.length && S[i + 1].s < s) i++;
    const A = S[i];
    const B = S[i + 1];
    const t = Math.max(0, Math.min(1, (s - A.s) / ((B.s - A.s) || 1)));
    return { p: A.p.map((v, k) => lerp(v, B.p[k], t)), a: lerp(A.a, B.a, t), b: lerp(A.b, B.b, t), n: lerp(A.n, B.n, t) };
  };
  const list = [at(s0)].concat(S.filter((q) => q.s > s0 + 0.5 && q.s < s1 - 0.5), [at(s1)]);
  const len = s1 - s0;
  let acc = 0;
  return {
    points: list.map((q) => q.p),
    sections: list.map((q, i) => {
      if (i > 0) acc += Math.hypot(q.p[0] - list[i - 1].p[0], q.p[1] - list[i - 1].p[1], q.p[2] - list[i - 1].p[2]);
      return { at: Math.min(1, acc / (len || 1)), a: q.a + (grow || 0), b: q.b + (grow || 0), n: q.n };
    })
  };
}

// spec: a branch spec; cuts: arc lengths (mm) where the pieces meet.
function pieces(spec, cuts, opts) {
  const o = Object.assign({ L: 12, gap: 0.3 }, opts || {});
  const full = branch(spec);
  const bounds = [0].concat(cuts.slice().sort((a, b) => a - b), [full.length]);
  const out = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    const s0 = bounds[k];
    const s1 = k + 2 < bounds.length ? Math.min(full.length, bounds[k + 1] + o.L) : bounds[k + 1];
    const w = window(full, s0, s1, 0);
    const piece = Object.assign({}, spec, { points: w.points, sections: w.sections, samples: 1, ends: [k === 0 ? spec.ends[0] : 'open', k + 2 < bounds.length ? 'open' : spec.ends[1]] });
    let sleeve = null;
    if (k > 0) {
      const sw = window(full, s0, Math.min(full.length, s0 + o.L), spec.wall + o.gap);
      // Its inner end closed: the sleeve's air stops there and its wall runs on as a shoulder
      // round the piece's own duct (an open end let the air on past it and cut the duct's wall
      // off the sleeve).
      sleeve = Object.assign({}, spec, { points: sw.points, sections: sw.sections, samples: 1, ends: ['open', 'closed'] });
    }
    out.push({ spec: piece, sleeve, from: s0, to: s1 });
  }
  return { full, pieces: out };
}

// A standoff from point at along dir (unit), length mm, radius r, with a blind hole of radius
// hole and depth depth from its far end (a heat-set insert for a screw from the far side): SDF
// of the solid with the hole taken out.
function post(at, dir, length, opts) {
  const o = Object.assign({ r: 5, hole: 2.8, depth: 9 }, opts || {});
  const seg = (x, y, z) => {
    const q = [x - at[0], y - at[1], z - at[2]];
    const t = Math.max(0, Math.min(length, q[0] * dir[0] + q[1] * dir[1] + q[2] * dir[2]));
    const d = Math.hypot(q[0] - dir[0] * t, q[1] - dir[1] * t, q[2] - dir[2] * t);
    const along = q[0] * dir[0] + q[1] * dir[1] + q[2] * dir[2];
    return { d, along };
  };
  return tag((x, y, z) => {
    const s = seg(x, y, z);
    const body = Math.max(s.d - o.r, -s.along, s.along - length);
    const hole = Math.max(s.d - o.hole, length - o.depth - s.along, s.along - length - 1);
    return Math.max(body, -hole);
  }, { op: 'post', at, dir, length, r: o.r, hole: o.hole, depth: o.depth });
}

module.exports = { pieces, post, window };
