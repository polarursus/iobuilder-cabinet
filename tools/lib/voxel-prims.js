// Inside tests of the site assembly primitives (engine/assembly-geom.js specs) for a voxel grid,
// without three.js: box, cyl, pipe, ring (phi arc, cuts by angle or straight-sided, slope),
// plate (outline with holes), tube (polyline or centripetal Catmull-Rom) and loft
// (engine/loft-shape.js). A primitive thinner
// than minT across its wall is inflated about its mid-surface to minT, so a thin wall stays
// closed for the cell-centre test (a wall at least one cell thick has a cell centre on every grid
// line that crosses it); the returned scale is t / minT, for the conductivity of the inflated
// wall.
//   const t = compile(spec, minT); t.bounds -> { min, max } (mm); t.inside(x, y, z) -> bool;
//   t.scale -> 1 or the inflation scale.
'use strict';

const LOFT = require('../../engine/loft-shape.js');

const D2R = Math.PI / 180;

function rotYInverse(spec) {
  const a = (spec.rotY || 0) * D2R;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const m = spec.move || [0, 0, 0];
  // assembly-geom: rotateY(a) then translate(move); x' = c x + s z, z' = -s x + c z.
  return (x, y, z) => {
    const px = x - m[0];
    const py = y - m[1];
    const pz = z - m[2];
    return [c * px - s * pz, py, s * px + c * pz];
  };
}

function rotYForward(spec) {
  const a = (spec.rotY || 0) * D2R;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const m = spec.move || [0, 0, 0];
  return (p) => [c * p[0] + s * p[2] + m[0], p[1] + m[1], -s * p[0] + c * p[2] + m[2]];
}

function boundsOf(points) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  points.forEach((p) => p.forEach((v, k) => {
    min[k] = Math.min(min[k], v);
    max[k] = Math.max(max[k], v);
  }));
  return { min, max };
}

const corners = (min, max) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]);

// Angle of a point about the Y axis, degrees in [0, 360): 0 = +z, 90 = +x.
function phiOf(x, z) {
  const p = Math.atan2(x, z) / D2R;
  return p < 0 ? p + 360 : p;
}

// Whether phi lies in [start, start + length] (degrees, any wrap).
function inArc(phi, start, length) {
  if (length >= 360) return true;
  let d = (phi - start) % 360;
  if (d < 0) d += 360;
  return d <= length;
}

// grow: 'lo' keeps hi and grows towards lower values, 'hi' keeps lo, else about the middle.
function inflate(lo, hi, minT, grow) {
  const t = hi - lo;
  if (t >= minT) return { lo, hi, scale: 1 };
  if (grow === 'lo') return { lo: hi - minT, hi, scale: t / minT };
  if (grow === 'hi') return { lo, hi: lo + minT, scale: t / minT };
  const mid = (lo + hi) / 2;
  return { lo: mid - minT / 2, hi: mid + minT / 2, scale: t / minT };
}

function compileBox(b, minT, grow) {
  const xs = inflate(b[0], b[1], minT, grow);
  const ys = inflate(b[2], b[3], minT, grow);
  const zs = inflate(b[4], b[5], minT, grow);
  return {
    local: { min: [xs.lo, ys.lo, zs.lo], max: [xs.hi, ys.hi, zs.hi] },
    inside: (x, y, z) => x >= xs.lo && x <= xs.hi && y >= ys.lo && y <= ys.hi && z >= zs.lo && z <= zs.hi,
    scale: Math.min(xs.scale, ys.scale, zs.scale)
  };
}

// Cylinder or pipe from a to b, radius rOut (hollow from rIn).
function compileAxis(a, b, rOut, rIn, minT) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  const u = d.map((v) => v / len);
  let ro = rOut;
  let ri = rIn || 0;
  let scale = 1;
  if (ri > 0) {
    const r = inflate(ri, ro, minT);
    ri = Math.max(0, r.lo);
    ro = r.hi;
    scale = r.scale;
  } else if (2 * ro < minT) {
    scale = (2 * ro) / minT;
    ro = minT / 2;
  }
  const lenX = inflate(0, len, minT);
  const bb = boundsOf([a, b]);
  return {
    local: { min: bb.min.map((v) => v - ro - minT), max: bb.max.map((v) => v + ro + minT) },
    inside: (x, y, z) => {
      const px = x - a[0];
      const py = y - a[1];
      const pz = z - a[2];
      const t = px * u[0] + py * u[1] + pz * u[2];
      if (t < lenX.lo || t > lenX.hi) return false;
      const qx = px - t * u[0];
      const qy = py - t * u[1];
      const qz = pz - t * u[2];
      const r2 = qx * qx + qy * qy + qz * qz;
      return r2 <= ro * ro && r2 >= ri * ri;
    },
    scale
  };
}

function compileRing(g, minT, grow) {
  const [start, length] = g.phi || [0, 360];
  const rr = g.rIn > 0 ? inflate(g.rIn, g.rOut, minT, grow) : { lo: 0, hi: g.rOut, scale: 1 };
  const rIn = Math.max(0, rr.lo);
  const rOut = rr.hi;
  const sl = g.slope;
  const tan = sl ? Math.tan(sl.deg * D2R) : 0;
  const ux = sl ? Math.sin(sl.phi * D2R) : 0;
  const uz = sl ? Math.cos(sl.phi * D2R) : 0;
  const at = sl ? (sl.at === undefined ? g.rOut : sl.at) : 0;
  const yy = inflate(g.y0, g.y1, minT, grow);
  const cuts = g.cuts || [];
  // Unsloped height of a point: whole moves the ring down by the drop, else the top falls and
  // the bottom stays (assembly-geom slopeTop).
  const unslope = (x, y, z) => {
    if (!sl) return y;
    const drop = (at - (x * ux + z * uz)) * tan;
    if (sl.whole) return y + drop;
    const span = g.y1 - g.y0;
    const f = span > 0 ? (span - drop) / span : 1;
    return f > 0 ? g.y0 + (y - g.y0) / f : Infinity;
  };
  const maxDrop = sl ? (Math.abs(at) + rOut) * Math.abs(tan) : 0;
  return {
    local: { min: [-rOut, Math.min(yy.lo, g.y0) - maxDrop, -rOut], max: [rOut, yy.hi + maxDrop, rOut] },
    inside: (x, y, z) => {
      const r2 = x * x + z * z;
      if (r2 > rOut * rOut || r2 < rIn * rIn) return false;
      const yu = unslope(x, y, z);
      if (yu < yy.lo || yu > yy.hi) return false;
      const phi = phiOf(x, z);
      if (!inArc(phi, start, length)) return false;
      for (const c of cuts) {
        if (yu < c.y0 || yu > c.y1) continue;
        if (c.half !== undefined) {
          // Straight-sided cut: within half of the plane through the axis towards c.phi.
          const nx = Math.sin(c.phi * D2R);
          const nz = Math.cos(c.phi * D2R);
          if (x * nx + z * nz > 0 && Math.abs(x * nz - z * nx) <= c.half) return false;
        } else if (inArc(phi, c.gap[0], c.gap[1] - c.gap[0])) return false;
      }
      return true;
    },
    scale: Math.min(rr.scale, yy.scale)
  };
}

function inPolygon(u, v, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ui, vi] = poly[i];
    const [uj, vj] = poly[j];
    if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) inside = !inside;
  }
  return inside;
}

function compilePlate(p, minT, grow) {
  const along = inflate(p.at, p.at + p.t, minT, grow);
  const axis = p.axis || 'y';
  const holes = p.holes || [];
  const uvOf = { y: (x, y, z) => [x, z, y], z: (x, y, z) => [x, y, z], x: (x, y, z) => [z, y, x] }[axis];
  const uv = boundsOf(p.outline.map(([u, v]) => [u, v, 0]));
  let local;
  if (axis === 'z') local = { min: [uv.min[0], uv.min[1], along.lo], max: [uv.max[0], uv.max[1], along.hi] };
  else if (axis === 'x') local = { min: [along.lo, uv.min[1], uv.min[0]], max: [along.hi, uv.max[1], uv.max[0]] };
  else local = { min: [uv.min[0], along.lo, uv.min[1]], max: [uv.max[0], along.hi, uv.max[1]] };
  return {
    local,
    inside: (x, y, z) => {
      const [u, v, w] = uvOf(x, y, z);
      if (w < along.lo || w > along.hi) return false;
      if (!inPolygon(u, v, p.outline)) return false;
      return !holes.some((h) => inPolygon(u, v, h));
    },
    scale: along.scale
  };
}

// Centripetal Catmull-Rom through the points (THREE.CatmullRomCurve3, open), sampled densely.
function catmullRom(points, samples) {
  const P = points;
  const n = P.length;
  const out = [];
  const get = (i) => {
    if (i < 0) return P[0].map((v, k) => 2 * v - P[1][k]);
    if (i >= n) return P[n - 1].map((v, k) => 2 * v - P[n - 2][k]);
    return P[i];
  };
  for (let s = 0; s + 1 < n; s++) {
    const p0 = get(s - 1);
    const p1 = P[s];
    const p2 = P[s + 1];
    const p3 = get(s + 2);
    const dt = (a, b) => Math.max(Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 0.5), 1e-4);
    let dt0 = dt(p0, p1);
    let dt1 = dt(p1, p2);
    let dt2 = dt(p2, p3);
    if (dt1 < 1e-4) dt1 = 1;
    if (dt0 < 1e-4) dt0 = dt1;
    if (dt2 < 1e-4) dt2 = dt1;
    for (let q = 0; q < samples; q++) {
      const t = q / samples;
      out.push([0, 1, 2].map((k) => {
        let t1 = (p1[k] - p0[k]) / dt0 - (p2[k] - p0[k]) / (dt0 + dt1) + (p2[k] - p1[k]) / dt1;
        let t2 = (p2[k] - p1[k]) / dt1 - (p3[k] - p1[k]) / (dt1 + dt2) + (p3[k] - p2[k]) / dt2;
        t1 *= dt1;
        t2 *= dt1;
        const c0 = p1[k];
        const c1 = t1;
        const c2 = -3 * p1[k] + 3 * p2[k] - 2 * t1 - t2;
        const c3 = 2 * p1[k] - 2 * p2[k] + t1 + t2;
        return c0 + c1 * t + c2 * t * t + c3 * t * t * t;
      }));
    }
  }
  out.push(P[n - 1]);
  return out;
}

function compileTube(s, minT) {
  const pts = s.curve ? catmullRom(s.points, 24) : s.points;
  let r = s.r;
  let scale = 1;
  if (2 * r < minT) {
    scale = (2 * r) / minT;
    r = minT / 2;
  }
  const segs = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    if (l2 > 0) segs.push({ a, d, l2 });
  }
  const bb = boundsOf(pts);
  return {
    local: { min: bb.min.map((v) => v - r), max: bb.max.map((v) => v + r) },
    inside: (x, y, z) => {
      for (const g of segs) {
        const px = x - g.a[0];
        const py = y - g.a[1];
        const pz = z - g.a[2];
        let t = (px * g.d[0] + py * g.d[1] + pz * g.d[2]) / g.l2;
        t = Math.max(0, Math.min(1, t));
        const qx = px - t * g.d[0];
        const qy = py - t * g.d[1];
        const qz = pz - t * g.d[2];
        if (qx * qx + qy * qy + qz * qz <= r * r) return true;
      }
      return false;
    },
    scale
  };
}

function compileLoft(s, minT) {
  const L = LOFT.prepare(s);
  const t = LOFT.thinnest(L);
  return { local: LOFT.bounds(L), inside: (x, y, z) => LOFT.inside(L, x, y, z, minT), scale: minT && t < minT ? t / minT : 1 };
}

function compile(spec, minT) {
  const m = minT || 0;
  let c;
  const grow = spec.grow;
  if (spec.box) c = compileBox(spec.box, m, grow);
  else if (spec.cyl) c = compileAxis(spec.cyl.a, spec.cyl.b, spec.cyl.r, 0, m);
  else if (spec.pipe) c = compileAxis(spec.pipe.a, spec.pipe.b, spec.pipe.rOut, spec.pipe.rIn, m);
  else if (spec.ring) c = compileRing(spec.ring, m, grow || spec.ring.grow);
  else if (spec.plate) c = compilePlate(spec.plate, m, grow);
  else if (spec.tube) c = compileTube(spec.tube, m);
  else if (spec.loft) c = compileLoft(spec.loft, m);
  else return null;
  const toLocal = rotYInverse(spec);
  const fwd = rotYForward(spec);
  const bounds = boundsOf(corners(c.local.min, c.local.max).map(fwd));
  const simple = !spec.rotY && !spec.move;
  const own = simple ? c.inside : (x, y, z) => {
    const p = toLocal(x, y, z);
    return c.inside(p[0], p[1], p[2]);
  };
  const clips = spec.clip || [];
  return {
    bounds,
    scale: c.scale,
    inside: clips.length ? (x, y, z) => own(x, y, z) && LOFT.keptBy(clips, x, y, z) : own
  };
}

module.exports = { compile, phiOf, inArc, inPolygon, catmullRom, boundsOf };
