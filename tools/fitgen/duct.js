// Ducts as swept sections: a branch is a spine (a centripetal Catmull-Rom curve through its
// points) carrying a superellipse section (half-widths a across, b along the section's normal,
// exponent n: 2 = ellipse, large = rectangle) that changes along it, with a wall. The section's
// normal follows a hint: 'radial' (away from the Y axis, so a duct in an annulus keeps its
// depth radial), 'up' (+Y) or a fixed vector. Several branches join by a smooth union.
//   branch({ points, sections: [{ at, a, b, n }], wall, normal, ends: ['open'|'closed', ...], samples })
//   field(branches, { h, margin, blend }) -> { grid, air, outer } distance-like fields (mm,
//     negative inside) on a grid; the wall material is max(outer, -air).
'use strict';

const { catmullRom } = require('../lib/voxel-prims.js');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function sectionAt(sections, u) {
  const s = sections.slice().sort((p, q) => p.at - q.at);
  if (u <= s[0].at) return s[0];
  for (let i = 1; i < s.length; i++) {
    if (u <= s[i].at) {
      const t = (u - s[i - 1].at) / (s[i].at - s[i - 1].at || 1);
      const m = (k) => s[i - 1][k] + (s[i][k] - s[i - 1][k]) * t;
      return { a: m('a'), b: m('b'), n: m('n') };
    }
  }
  return s[s.length - 1];
}

function normalHint(hint, p) {
  if (hint === 'up') return [0, 1, 0];
  if (Array.isArray(hint)) return norm(hint);
  const r = Math.hypot(p[0], p[2]);
  return r > 1e-6 ? [p[0] / r, 0, p[2] / r] : [1, 0, 0];
}

// Samples along the spine with arc length s, tangent t, section normal nv, binormal bv, a, b, n.
function branch(spec) {
  const pts = spec.points.length > 2 ? catmullRom(spec.points, spec.samples || 24) : spec.points.slice();
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(...sub(pts[i], pts[i - 1])));
  const L = len[len.length - 1];
  const samples = pts.map((p, i) => {
    const t = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
    let nv = normalHint(spec.normal || 'radial', p);
    nv = sub(nv, t.map((v) => v * dot(nv, t)));
    if (Math.hypot(...nv) < 1e-6) nv = Math.abs(t[1]) < 0.9 ? cross(t, [0, 1, 0]) : cross(t, [1, 0, 0]);
    nv = norm(nv);
    const sec = sectionAt(spec.sections, L > 0 ? len[i] / L : 0);
    return { p, s: len[i], t, nv, bv: cross(t, nv), a: sec.a, b: sec.b, n: sec.n };
  });
  return { samples, length: L, wall: spec.wall, ends: spec.ends || ['open', 'open'] };
}

// Radius of the superellipse (half-widths a along the binormal, b along the normal) towards
// the direction (u, v).
function radiusToward(a, b, n, u, v) {
  const r = Math.hypot(u, v);
  if (r < 1e-9) return Math.min(a, b);
  const c = Math.abs(u) / r;
  const s = Math.abs(v) / r;
  return 1 / Math.pow(Math.pow(c / a, n) + Math.pow(s / b, n), 1 / n);
}

// Points on the section outline at a sample, grown by offset (mm), k points.
function outline(sample, offset, k) {
  const out = [];
  for (let i = 0; i < k; i++) {
    const th = (2 * Math.PI * i) / k;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const u = Math.sign(c) * Math.pow(Math.abs(c), 2 / sample.n) * (sample.a + offset);
    const v = Math.sign(s) * Math.pow(Math.abs(s), 2 / sample.n) * (sample.b + offset);
    out.push([0, 1, 2].map((j) => sample.p[j] + u * sample.bv[j] + v * sample.nv[j]));
  }
  return out;
}

// Signed distance-like value of q to one segment's section sweep (negative inside; radial
// across the section), and the clamped position t along the segment.
function segmentDistance(A, B, q) {
  const ab = sub(B.p, A.p);
  const l2 = dot(ab, ab) || 1;
  const t = Math.max(0, Math.min(1, dot(sub(q, A.p), ab) / l2));
  const lerp = (x, y) => x + (y - x) * t;
  const c = [0, 1, 2].map((j) => lerp(A.p[j], B.p[j]));
  const nv = norm([0, 1, 2].map((j) => lerp(A.nv[j], B.nv[j])));
  const bv = norm([0, 1, 2].map((j) => lerp(A.bv[j], B.bv[j])));
  const d = sub(q, c);
  const u = dot(d, bv);
  const v = dot(d, nv);
  const r = radiusToward(lerp(A.a, B.a), lerp(A.b, B.b), lerp(A.n, B.n), u, v);
  // Past the segment's ends the sweep stops at the end planes (flat caps; the union of the
  // short segments closes the joints).
  const along = dot(sub(q, A.p), ab) / Math.sqrt(l2);
  const beyond = t === 0 ? -along : t === 1 ? along - Math.sqrt(l2) : -Infinity;
  return { d: Math.max(Math.hypot(u, v) - r, beyond), t };
}

function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

// Fields of the joined branches on a grid of cell size h around them.
function field(branches, opts) {
  const h = opts.h;
  const margin = opts.margin === undefined ? 4 * h + 4 : opts.margin;
  const blend = opts.blend || 0;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  branches.forEach((b) => b.samples.forEach((s) => {
    const r = Math.max(s.a, s.b) + b.wall;
    for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], s.p[j] - r); hi[j] = Math.max(hi[j], s.p[j] + r); }
  }));
  const origin = lo.map((v) => Math.floor((v - margin) / h) * h);
  const dims = hi.map((v, j) => Math.ceil((v + margin - origin[j]) / h) + 1);
  const [nx, ny, nz] = dims;
  const grid = { nx, ny, nz, h, origin };
  const BIG = 1e6;
  const air = new Float32Array(nx * ny * nz).fill(BIG);
  const outer = new Float32Array(nx * ny * nz).fill(BIG);
  branches.forEach((br) => {
    const bAir = new Float32Array(nx * ny * nz).fill(BIG);
    const bOut = new Float32Array(nx * ny * nz).fill(BIG);
    const S = br.samples;
    const first = S[0];
    const last = S[S.length - 1];
    const fc = first.t.map((v) => -v);
    const lt = last.t;
    const endOff = [br.ends[0] === 'closed' ? 0 : h + 1, br.ends[1] === 'closed' ? 0 : h + 1];
    const wallOff = [br.ends[0] === 'closed' ? br.wall : 0, br.ends[1] === 'closed' ? br.wall : 0];
    for (let i = 0; i + 1 < S.length; i++) {
      const A = S[i];
      const B = S[i + 1];
      const ab = sub(B.p, A.p);
      const segL = Math.hypot(ab[0], ab[1], ab[2]);
      if (segL < 1e-9) continue;
      const e = ab.map((v) => v / segL);
      // The segment's own frame and section: the mean of its ends (segments are short).
      const nv = norm([0, 1, 2].map((j) => A.nv[j] + B.nv[j]));
      const bv = norm([0, 1, 2].map((j) => A.bv[j] + B.bv[j]));
      const sa = (A.a + B.a) / 2;
      const sb = (A.b + B.b) / 2;
      const sn = (A.n + B.n) / 2;
      const r = Math.max(A.a, A.b, B.a, B.b) + br.wall + 3 * h;
      const l0 = [0, 1, 2].map((j) => Math.max(0, Math.floor((Math.min(A.p[j], B.p[j]) - r - origin[j]) / h)));
      const l1 = [0, 1, 2].map((j) => Math.min(dims[j] - 1, Math.ceil((Math.max(A.p[j], B.p[j]) + r - origin[j]) / h)));
      for (let k = l0[2]; k <= l1[2]; k++) {
        const qz = origin[2] + k * h;
        for (let jj = l0[1]; jj <= l1[1]; jj++) {
          const qy = origin[1] + jj * h;
          for (let ii = l0[0]; ii <= l1[0]; ii++) {
            const qx = origin[0] + ii * h;
            const dx = qx - A.p[0];
            const dy = qy - A.p[1];
            const dz = qz - A.p[2];
            const along = dx * e[0] + dy * e[1] + dz * e[2];
            const t = along <= 0 ? 0 : along >= segL ? segL : along;
            const px = dx - e[0] * t;
            const py = dy - e[1] * t;
            const pz = dz - e[2] * t;
            const u = px * bv[0] + py * bv[1] + pz * bv[2];
            const v = px * nv[0] + py * nv[1] + pz * nv[2];
            const rho = Math.hypot(u, v);
            let d = rho - radiusToward(sa, sb, sn, u, v);
            if (along < 0) d = Math.max(d, -along);
            else if (along > segL) d = Math.max(d, along - segL);
            // End planes: an open end lets the air out past the plane (the wall stops there);
            // a closed end keeps the wall across it.
            const cs = (qx - first.p[0]) * fc[0] + (qy - first.p[1]) * fc[1] + (qz - first.p[2]) * fc[2];
            const ce = (qx - last.p[0]) * lt[0] + (qy - last.p[1]) * lt[1] + (qz - last.p[2]) * lt[2];
            const dAir = Math.max(d, cs - endOff[0], ce - endOff[1]);
            const dOut = Math.max(d - br.wall, cs - wallOff[0], ce - wallOff[1]);
            const c = ii + nx * (jj + ny * k);
            if (dAir < bAir[c]) bAir[c] = dAir;
            if (dOut < bOut[c]) bOut[c] = dOut;
          }
        }
      }
    }
    for (let c = 0; c < air.length; c++) {
      if (bAir[c] < BIG) air[c] = air[c] >= BIG ? bAir[c] : smin(air[c], bAir[c], blend);
      if (bOut[c] < BIG) outer[c] = outer[c] >= BIG ? bOut[c] : smin(outer[c], bOut[c], blend);
    }
  });
  return { grid, air, outer };
}

// The wall material: negative inside the duct wall.
function wallField(f) {
  const out = new Float32Array(f.air.length);
  for (let c = 0; c < out.length; c++) out[c] = Math.max(f.outer[c], -f.air[c]);
  return out;
}

module.exports = { branch, field, wallField, outline, radiusToward, smin };
