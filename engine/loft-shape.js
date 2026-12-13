// Loft primitive of the site assembly, shared by the 3D view (assembly-geom.js) and the voxel
// tools (tools/lib/voxel-prims.js): a wall about an axis along z whose section changes with z.
//   loft { sections: [{ z, c: [cx, cy], rIn, rOut }], span: [a0, a1], holes: [{ z0, z1, a0, a1 }], step }
// A section gives the wall's inner and outer radius about its centre c (x, y) at n angles (a
// number for a round wall); angle a in degrees about the centre, 0 towards +y, 90 towards +x
// (x = cx + r sin a, y = cy + r cos a), the n angles evenly over the full turn, or over span
// [a0, a1] (a1 > a0) for a partial wall with end faces. Between sections the centre and the radii
// are linear in z. A hole takes the wall out over its z range and angle range (a1 > a0). The 3D
// view tessellates the wall in steps of `step` mm along z (default 2).
// Clips (any primitive's `clip`, applied in the assembly frame after rotY and move) keep what lies
// on one side: { plane: [nx, ny, nz, d] } keeps nx x + ny y + nz z <= d, { cylY: [cx, cz, r] }
// keeps what lies outside the vertical cylinder of radius r about (cx, cz), { cylZ: [cx, cy, r] }
// what lies outside the cylinder along z about (cx, cy); a clipped solid is left open at the cut.
(function (root) {
  'use strict';

  const D2R = Math.PI / 180;
  const norm = (a) => ((a % 360) + 360) % 360;
  const listOf = (v, n) => (Array.isArray(v) ? v : new Array(n).fill(v));

  function prepare(s) {
    const lens = s.sections.flatMap((q) => [q.rIn, q.rOut]).filter(Array.isArray).map((a) => a.length);
    const n = s.n || (lens.length ? Math.max(...lens) : (s.span ? Math.max(4, Math.ceil((s.span[1] - s.span[0]) / 3) + 1) : 120));
    const span = s.span ? [s.span[0], s.span[1]] : null;
    const secs = s.sections.map((q) => ({ z: q.z, c: q.c || [0, 0], rIn: listOf(q.rIn, n), rOut: listOf(q.rOut, n) })).sort((a, b) => a.z - b.z);
    const angles = [];
    for (let i = 0; i < n; i++) angles.push(span ? span[0] + (i * (span[1] - span[0])) / (n - 1) : (i * 360) / n);
    return { n, span, secs, angles, holes: s.holes || [], step: s.step || 2 };
  }

  function at(L, z) {
    const S = L.secs;
    if (z <= S[0].z) return S[0];
    if (z >= S[S.length - 1].z) return S[S.length - 1];
    let k = 0;
    while (k < S.length - 2 && z > S[k + 1].z) k++;
    const a = S[k];
    const b = S[k + 1];
    const t = (z - a.z) / (b.z - a.z || 1);
    const mix = (p, q) => p + t * (q - p);
    return { z, c: [mix(a.c[0], b.c[0]), mix(a.c[1], b.c[1])], rIn: a.rIn.map((v, i) => mix(v, b.rIn[i])), rOut: a.rOut.map((v, i) => mix(v, b.rOut[i])) };
  }

  // The wall's radii at angle a in a section, or null outside a span.
  function radii(L, sec, a) {
    let f;
    let i0;
    let i1;
    if (L.span) {
      const rel = norm(a - L.span[0]);
      const len = L.span[1] - L.span[0];
      if (rel > len + 1e-9) return null;
      f = (rel / len) * (L.n - 1);
      i0 = Math.min(L.n - 2, Math.floor(f));
      i1 = i0 + 1;
    } else {
      f = (norm(a) / 360) * L.n;
      i0 = Math.floor(f) % L.n;
      i1 = (i0 + 1) % L.n;
    }
    const w = f - Math.floor(f);
    return [sec.rIn[i0] + w * (sec.rIn[i1] - sec.rIn[i0]), sec.rOut[i0] + w * (sec.rOut[i1] - sec.rOut[i0])];
  }

  const inHole = (L, z, a) => L.holes.some((h) => z >= h.z0 && z <= h.z1 && norm(a - h.a0) <= h.a1 - h.a0);

  // Clip value of a point: <= 0 is kept.
  function clipValue(c, p) {
    if (c.plane) return c.plane[0] * p[0] + c.plane[1] * p[1] + c.plane[2] * p[2] - c.plane[3];
    if (c.cylY) return c.cylY[2] - Math.hypot(p[0] - c.cylY[0], p[2] - c.cylY[1]);
    if (c.cylZ) return c.cylZ[2] - Math.hypot(p[0] - c.cylZ[0], p[1] - c.cylZ[1]);
    return -1;
  }
  const keptBy = (clips, x, y, z) => clips.every((c) => clipValue(c, [x, y, z]) <= 0);

  // Inside test for a voxel grid; a wall thinner than minT is widened about its middle to minT.
  function inside(L, x, y, z, minT) {
    const S = L.secs;
    if (z < S[0].z || z > S[S.length - 1].z) return false;
    const sec = at(L, z);
    const dx = x - sec.c[0];
    const dy = y - sec.c[1];
    const a = Math.atan2(dx, dy) / D2R;
    const r = radii(L, sec, a);
    if (!r) return false;
    let [rIn, rOut] = r;
    if (minT && rOut - rIn < minT) {
      const mid = (rIn + rOut) / 2;
      rIn = mid - minT / 2;
      rOut = mid + minT / 2;
    }
    const rho = Math.hypot(dx, dy);
    if (rho < rIn || rho > rOut) return false;
    return !inHole(L, z, a);
  }

  function thinnest(L) {
    return Math.min(...L.secs.flatMap((s) => s.rOut.map((v, i) => v - s.rIn[i])));
  }

  function bounds(L) {
    const min = [Infinity, Infinity, L.secs[0].z];
    const max = [-Infinity, -Infinity, L.secs[L.secs.length - 1].z];
    L.secs.forEach((s) => {
      const r = Math.max(...s.rOut);
      min[0] = Math.min(min[0], s.c[0] - r);
      max[0] = Math.max(max[0], s.c[0] + r);
      min[1] = Math.min(min[1], s.c[1] - r);
      max[1] = Math.max(max[1], s.c[1] + r);
    });
    return { min, max };
  }

  // Sutherland-Hodgman against one clip; the crossing is interpolated linearly, close enough on
  // the fine tessellation for a curved clip.
  function clipPolygon(poly, c) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const fp = clipValue(c, p);
      const fq = clipValue(c, q);
      if (fp <= 0) out.push(p);
      if ((fp <= 0) !== (fq <= 0)) {
        const t = fp / (fp - fq);
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])]);
      }
    }
    return out;
  }

  // Triangles (a flat array of x, y, z per vertex) cut by the clips.
  function clipTriangles(pos, clips) {
    const out = [];
    for (let t = 0; t + 8 < pos.length; t += 9) {
      let poly = [[pos[t], pos[t + 1], pos[t + 2]], [pos[t + 3], pos[t + 4], pos[t + 5]], [pos[t + 6], pos[t + 7], pos[t + 8]]];
      for (const c of clips) {
        poly = clipPolygon(poly, c);
        if (poly.length < 3) break;
      }
      if (poly.length < 3) continue;
      for (let k = 1; k + 1 < poly.length; k++) out.push(...poly[0], ...poly[k], ...poly[k + 1]);
    }
    return out;
  }

  // Triangles of the wall (a flat array of x, y, z per vertex).
  function triangles(L) {
    const S = L.secs;
    const z0 = S[0].z;
    const z1 = S[S.length - 1].z;
    const zs = new Set(S.map((s) => s.z));
    for (let z = z0; z < z1; z += L.step) zs.add(Math.round(z * 1000) / 1000);
    L.holes.forEach((h) => [h.z0, h.z1].forEach((z) => { if (z > z0 && z < z1) zs.add(z); }));
    const levels = [...zs].sort((a, b) => a - b).map((z) => at(L, z));
    const n = L.n;
    const pairs = L.span ? n - 1 : n;
    const ang = (i) => (L.span ? L.angles[i] : L.angles[i % n] + (i >= n ? 360 : 0));
    const pt = (lv, i, r) => {
      const a = ang(i) * D2R;
      return [lv.c[0] + r * Math.sin(a), lv.c[1] + r * Math.cos(a), lv.z];
    };
    const rIn = (lv, i) => lv.rIn[i % n];
    const rOut = (lv, i) => lv.rOut[i % n];
    const hole = (j, i) => {
      if (j < 0 || j >= levels.length - 1 || (L.span && (i < 0 || i >= pairs))) return false;
      const ii = ((i % n) + n) % n;
      const zc = (levels[j].z + levels[j + 1].z) / 2;
      const ac = (ang(ii) + ang(ii + 1)) / 2;
      return inHole(L, zc, ac);
    };
    const out = [];
    const quad = (a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let j = 0; j + 1 < levels.length; j++) {
      const A = levels[j];
      const B = levels[j + 1];
      for (let i = 0; i < pairs; i++) {
        const k = i + 1;
        if (hole(j, i)) {
          // Faces round the opening where its neighbour is wall.
          if (!hole(j, i - 1) && (!L.span || i > 0)) quad(pt(A, i, rIn(A, i)), pt(A, i, rOut(A, i)), pt(B, i, rOut(B, i)), pt(B, i, rIn(B, i)));
          if (!hole(j, i + 1) && (!L.span || k < pairs)) quad(pt(A, k, rIn(A, k)), pt(B, k, rIn(B, k)), pt(B, k, rOut(B, k)), pt(A, k, rOut(A, k)));
          if (j > 0 && !hole(j - 1, i)) quad(pt(A, i, rIn(A, i)), pt(A, k, rIn(A, k)), pt(A, k, rOut(A, k)), pt(A, i, rOut(A, i)));
          if (j + 2 < levels.length && !hole(j + 1, i)) quad(pt(B, i, rIn(B, i)), pt(B, i, rOut(B, i)), pt(B, k, rOut(B, k)), pt(B, k, rIn(B, k)));
          continue;
        }
        quad(pt(A, i, rOut(A, i)), pt(A, k, rOut(A, k)), pt(B, k, rOut(B, k)), pt(B, i, rOut(B, i)));
        quad(pt(A, i, rIn(A, i)), pt(B, i, rIn(B, i)), pt(B, k, rIn(B, k)), pt(A, k, rIn(A, k)));
      }
      if (L.span) {
        quad(pt(A, 0, rIn(A, 0)), pt(A, 0, rOut(A, 0)), pt(B, 0, rOut(B, 0)), pt(B, 0, rIn(B, 0)));
        quad(pt(A, n - 1, rIn(A, n - 1)), pt(B, n - 1, rIn(B, n - 1)), pt(B, n - 1, rOut(B, n - 1)), pt(A, n - 1, rOut(A, n - 1)));
      }
    }
    [[levels[0], 1], [levels[levels.length - 1], -1]].forEach(([lv]) => {
      for (let i = 0; i < pairs; i++) quad(pt(lv, i, rIn(lv, i)), pt(lv, i + 1, rIn(lv, i + 1)), pt(lv, i + 1, rOut(lv, i + 1)), pt(lv, i, rOut(lv, i)));
    });
    return out;
  }

  // Radius of a rounded rectangle (half sides hx along x, hy along y, corner radius rc) about its
  // centre at angle a (the section angle convention above), for a section's rIn or rOut list;
  // squareR the rounded square.
  function rectR(hx, hy, rc, a) {
    const dx = Math.sin(a * D2R);
    const dy = Math.cos(a * D2R);
    const sdf = (t) => {
      const qx = Math.abs(t * dx) - (hx - rc);
      const qy = Math.abs(t * dy) - (hy - rc);
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc;
    };
    let lo = 0;
    let hi = 2 * Math.max(hx, hy);
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (sdf(mid) > 0) hi = mid;
      else lo = mid;
    }
    return lo;
  }
  const squareR = (h, rc, a) => rectR(h, h, rc, a);

  const api = { prepare, at, radii, inside, bounds, thinnest, triangles, clipValue, keptBy, clipTriangles, squareR, rectR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) {
    root.Wiring = root.Wiring || {};
    root.Wiring.loftShape = api;
  }
})(typeof window !== 'undefined' ? window : null);
