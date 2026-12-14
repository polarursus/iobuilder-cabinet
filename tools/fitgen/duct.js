// Ducts as swept sections: a branch is a spine (a centripetal Catmull-Rom curve through its
// points) carrying a superellipse section (half-widths a across, b along the section's normal,
// exponent n: 2 = ellipse, large = rectangle) that changes along it, with a wall. The section's
// normal follows a hint: 'radial' (away from the Y axis, so a duct in an annulus keeps its
// depth radial), 'up' (+Y) or a fixed vector. Several branches join by a smooth union.
//   branch({ points, sections: [{ at, a, b, n }], wall, normal, across, bend, ends: ['open'|'closed', ...], samples })
//   bend: true bends the section round the Y axis where the spine runs near vertical (a flat duct
//     in an annular slot: its width a along the arc about the axis, its depth b radial), blended
//     out where the spine leans past 40 deg from vertical, straight where it runs level.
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
  // Section frame: the hint projected across the tangent where it stands clear of it, else the
  // previous frame carried along (parallel transport), blended in between, so the section does
  // not flip where the spine runs along the hint (a radial stub with a radial hint).
  // Where the hint starts out along the spine (a stub along the hint), the frame is seeded from
  // the first sample where the hint stands clear, so the section keeps its orientation there.
  let prev = null;
  for (let i = 0; i < pts.length && !prev; i++) {
    const t = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
    const hint = normalHint(spec.normal || 'radial', pts[i]);
    const hp = sub(hint, t.map((v) => v * dot(hint, t)));
    if (Math.hypot(...hp) > 0.6) prev = norm(hp);
  }
  const samples = pts.map((p, i) => {
    const t = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
    // spec.across: the section's width (a) kept along that direction (a nozzle turning in one
    // plane keeps its slot level).
    if (spec.across) {
      const nvA = norm(cross(spec.across, t));
      const secA = sectionAt(spec.sections, L > 0 ? len[i] / L : 0);
      return { p, s: len[i], t, nv: nvA, bv: cross(t, nvA), a: secA.a, b: secA.b, n: secA.n };
    }
    const hint = normalHint(spec.normal || 'radial', p);
    const hp = sub(hint, t.map((v) => v * dot(hint, t)));
    const m = Math.hypot(...hp);
    let carried = prev ? sub(prev, t.map((v) => v * dot(prev, t))) : null;
    if (!carried || Math.hypot(...carried) < 1e-6) carried = Math.abs(t[1]) < 0.9 ? cross(t, [0, 1, 0]) : cross(t, [1, 0, 0]);
    carried = norm(carried);
    const w = Math.max(0, Math.min(1, (m - 0.25) / 0.35));
    let nv = m > 1e-6 ? hp.map((v, j) => (w * v) / m + (1 - w) * carried[j]) : carried;
    if (Math.hypot(...nv) < 1e-6) nv = carried;
    nv = norm(nv);
    prev = nv;
    const sec = sectionAt(spec.sections, L > 0 ? len[i] / L : 0);
    return { p, s: len[i], t, nv, bv: cross(t, nv), a: sec.a, b: sec.b, n: sec.n };
  });
  if (spec.bend) samples.forEach((q) => { q.bw = Math.max(0, Math.min(1, (Math.abs(q.t[1]) - 0.75) / 0.15)); });
  return { samples, length: L, wall: spec.wall, ends: spec.ends || ['open', 'open'] };
}

// Section coordinates (u across, v along the normal) of q about the section centre c, bent
// round the Y axis by the weight w: u along the arc at the centre's radius, v radial.
function bentUV(c, q, bv, nv, u, v, w) {
  const rc = Math.hypot(c[0], c[2]);
  if (w <= 0 || rc < 20) return [u, v];
  const pc = Math.atan2(c[0], c[2]);
  let dp = Math.atan2(q[0], q[2]) - pc;
  while (dp > Math.PI) dp -= 2 * Math.PI;
  while (dp < -Math.PI) dp += 2 * Math.PI;
  const eP = [Math.cos(pc), 0, -Math.sin(pc)];
  const eR = [Math.sin(pc), 0, Math.cos(pc)];
  const su = Math.sign(dot(bv, eP)) || 1;
  const sv = Math.sign(dot(nv, eR)) || 1;
  const ub = su * rc * dp;
  const vb = sv * (Math.hypot(q[0], q[2]) - rc);
  return [u + w * (ub - u), v + w * (vb - v)];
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
    const flat = [0, 1, 2].map((j) => sample.p[j] + u * sample.bv[j] + v * sample.nv[j]);
    const rc = Math.hypot(sample.p[0], sample.p[2]);
    if (!sample.bw || rc < 20) { out.push(flat); continue; }
    // bent: u along the arc about the Y axis, v radial (see bentUV)
    const pc = Math.atan2(sample.p[0], sample.p[2]);
    const su = Math.sign(dot(sample.bv, [Math.cos(pc), 0, -Math.sin(pc)])) || 1;
    const sv = Math.sign(dot(sample.nv, [Math.sin(pc), 0, Math.cos(pc)])) || 1;
    const ph = pc + (su * u) / rc;
    const r = rc + sv * v;
    const bent = [r * Math.sin(ph), sample.p[1], r * Math.cos(ph)];
    out.push(flat.map((x, j) => x + sample.bw * (bent[j] - x)));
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
  const [u, v] = bentUV(c, q, bv, nv, dot(d, bv), dot(d, nv), lerp(A.bw || 0, B.bw || 0));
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
  // opts.grid: a given grid (to join the branches with other features on it).
  const origin = opts.grid ? opts.grid.origin : lo.map((v) => Math.floor((v - margin) / h) * h);
  const dims = opts.grid ? [opts.grid.nx, opts.grid.ny, opts.grid.nz] : hi.map((v, j) => Math.ceil((v + margin - origin[j]) / h) + 1);
  const [nx, ny, nz] = dims;
  const grid = opts.grid || { nx, ny, nz, h, origin };
  const BIG = 1e6;
  const air = new Float32Array(nx * ny * nz).fill(BIG);
  const outer = new Float32Array(nx * ny * nz).fill(BIG);
  branches.forEach((br) => {
    const bAir = new Float32Array(nx * ny * nz).fill(BIG);
    const bOut = new Float32Array(nx * ny * nz).fill(BIG);
    // Distance to the spine of the segment that set the cell (the nearest one wins).
    const bSpine = new Float32Array(nx * ny * nz).fill(BIG);
    const S = br.samples;
    const first = S[0];
    const last = S[S.length - 1];
    // A cell takes the section of the segment whose spine passes nearest to it (within a sweep
    // this is the cross-section the cell lies in; joints and bends need no caps). At the branch's
    // ends an open end lets the air out past the end plane (the wall stops there), a closed end
    // keeps the wall across it.
    const airOff = [br.ends[0] === 'closed' ? 0 : h + 1, br.ends[1] === 'closed' ? 0 : h + 1];
    const wallOff = [br.ends[0] === 'closed' ? br.wall : 0, br.ends[1] === 'closed' ? br.wall : 0];
    for (let i = 0; i + 1 < S.length; i++) {
      const isFirst = i === 0;
      const isLast = i + 2 === S.length;
      const A = S[i];
      const B = S[i + 1];
      const ab = sub(B.p, A.p);
      const segL = Math.hypot(ab[0], ab[1], ab[2]);
      if (segL < 1e-9) continue;
      const e = ab.map((v) => v / segL);
      // The section and its frame change along the segment, so neighbouring segments meet
      // without a step.
      const nvA = A.nv;
      const bvA = A.bv;
      const dnv = [0, 1, 2].map((j) => B.nv[j] - A.nv[j]);
      const dbv = [0, 1, 2].map((j) => B.bv[j] - A.bv[j]);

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
            // The frame turns from one end's to the other's along the segment.
            const f = t / segL;
            const bx = bvA[0] + dbv[0] * f;
            const by = bvA[1] + dbv[1] * f;
            const bz = bvA[2] + dbv[2] * f;
            const nx2 = nvA[0] + dnv[0] * f;
            const ny2 = nvA[1] + dnv[1] * f;
            const nz2 = nvA[2] + dnv[2] * f;
            const lb = Math.hypot(bx, by, bz) || 1;
            const ln = Math.hypot(nx2, ny2, nz2) || 1;
            const u = (px * bx + py * by + pz * bz) / lb;
            const v = (px * nx2 + py * ny2 + pz * nz2) / ln;
            const c = ii + nx * (jj + ny * k);
            const spine = Math.hypot(px, py, pz);
            if (spine >= bSpine[c]) continue;
            bSpine[c] = spine;
            const rho = Math.hypot(u, v);
            const sa = A.a + (B.a - A.a) * f;
            const sb = A.b + (B.b - A.b) * f;
            const sn = A.n + (B.n - A.n) * f;
            const d = rho - radiusToward(sa, sb, sn, u, v);
            // The outer face is the section grown by the wall on both half-widths, so a flat wide
            // section keeps the wall's thickness on its long sides too.
            let dAir = d;
            let dOut = rho - radiusToward(sa + br.wall, sb + br.wall, sn, u, v);
            if (isFirst && along < 0) { dAir = Math.max(dAir, -along - airOff[0]); dOut = Math.max(dOut, -along - wallOff[0]); }
            if (isLast && along > segL) { dAir = Math.max(dAir, along - segL - airOff[1]); dOut = Math.max(dOut, along - segL - wallOff[1]); }
            bAir[c] = dAir;
            bOut[c] = dOut;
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
