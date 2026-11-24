window.Wiring = window.Wiring || {};

// Roof forms of the buildings of a site, measured from a surface model (tools/building-heights.js
// writes them per OpenStreetMap way id; osm-build.js draws them, arrival-occlusion.js tests the
// line of sight against them; also run in Node). A building's frame is the minimum-area rectangle
// of its outline (obb): centre c, unit axes u (the longer side) and v, half sizes L and W, both
// axes turned so the outline's first vertex lies on their positive side. A measured shape keeps
// the frame's axes relative to the outline's first edge (ua deg, vs = +-1), so the engine finds
// the same frame in any site frame (frameOf). Heights in metres above the building's base:
//   flat      { h }
//   gable     { h (eaves), ridge, along: 'major' | 'minor' (the ridge's direction), k (slope) }
//   sawtooth  { low, high, along: 'major' | 'minor' (the profile's direction, rows across it),
//               period m, phase m (a steep face's position along it), face: 1 (rising along the
//               axis, steep face facing +) | -1 }
//   dome      { h (rim), rise }  a spherical cap over the outline's mean circle
//   levels    { levels: [m, ...] lowest first, cell m, nx, ny, grid: rows of level digits ('.'
//             outside) joined by '/', row 0 at -W, column 0 at -L }: a complex of parts at
//             different heights; the outline stands at the lowest level, the parts above it;
//             open: the lowest level is ground inside the outline (no outline drawn, parts only)
//   obb(ring) -> frame; frameOf(ring, shape) -> the shape's frame; heightAt(shape, ob, ring, x,
//   z, unit) -> m; top(shape) -> m (the highest point); wall(shape) -> m (the outline's walls);
//   blocks(shape, ob, unit) -> [{ a: [a0, a1], b: [b0, b1], y0, y1 }] m: the parts above the
//   lowest level of a levels shape, merged into rectangles of the frame;
//   faces(shape, ob, unit) -> { roof: [x, y, z, ...] triangles (y in m above the base, plan in
//   the ring's units), glass: [...] (the steep glazed faces), ends: [...] (gable and row ends) }
//   or null when the form is drawn flat (an outline too far from its rectangle)
// unit: the ring's units per metre (osm-build.js gives mm, the tool m).
Wiring.buildingRoof = (function () {
  'use strict';

  // fill of the rectangle below which a gable or sawtooth is drawn flat at its mean height
  const FILL = 0.85;

  function hull(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    p.forEach((q) => {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
      lower.push(q);
    });
    const upper = [];
    p.slice().reverse().forEach((q) => {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
      upper.push(q);
    });
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }

  function ringArea(ring) {
    let s = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) / 2;
  }

  function obb(ring) {
    const h = hull(ring);
    let best = null;
    for (let i = 0; i < h.length; i++) {
      const a = h[i];
      const b = h[(i + 1) % h.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-9) continue;
      const e = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const n = [-e[1], e[0]];
      let s0 = Infinity;
      let s1 = -Infinity;
      let w0 = Infinity;
      let w1 = -Infinity;
      h.forEach((p) => {
        const s = p[0] * e[0] + p[1] * e[1];
        const w = p[0] * n[0] + p[1] * n[1];
        s0 = Math.min(s0, s);
        s1 = Math.max(s1, s);
        w0 = Math.min(w0, w);
        w1 = Math.max(w1, w);
      });
      const area = (s1 - s0) * (w1 - w0);
      if (!best || area < best.area) best = { area, e, n, s: [s0, s1], w: [w0, w1] };
    }
    if (!best) return null;
    const cs = (best.s[0] + best.s[1]) / 2;
    const cw = (best.w[0] + best.w[1]) / 2;
    const c = [best.e[0] * cs + best.n[0] * cw, best.e[1] * cs + best.n[1] * cw];
    let u = best.e;
    let v = best.n;
    let L = (best.s[1] - best.s[0]) / 2;
    let W = (best.w[1] - best.w[0]) / 2;
    if (W > L) {
      [u, v] = [v, u];
      [L, W] = [W, L];
    }
    const r0 = [ring[0][0] - c[0], ring[0][1] - c[1]];
    if (r0[0] * u[0] + r0[1] * u[1] < 0) u = [-u[0], -u[1]];
    if (r0[0] * v[0] + r0[1] * v[1] < 0) v = [-v[0], -v[1]];
    // the axes relative to the outline's first edge
    const e0 = edge(ring);
    const ua = (Math.atan2(e0[0] * u[1] - e0[1] * u[0], e0[0] * u[0] + e0[1] * u[1]) * 180) / Math.PI;
    const vs = u[0] * v[1] - u[1] * v[0] >= 0 ? 1 : -1;
    return { c, u, v, L, W, ua, vs, fill: ringArea(ring) / Math.max(1e-9, 4 * L * W) };
  }

  function edge(ring) {
    for (let i = 1; i < ring.length; i++) {
      const d = [ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]];
      const l = Math.hypot(d[0], d[1]);
      if (l > 1e-9) return [d[0] / l, d[1] / l];
    }
    return [1, 0];
  }

  // the frame along given axes: centre and half sizes from the outline's extent
  function along(ring, u, v) {
    let s0 = Infinity;
    let s1 = -Infinity;
    let w0 = Infinity;
    let w1 = -Infinity;
    ring.forEach((p) => {
      const s = p[0] * u[0] + p[1] * u[1];
      const w = p[0] * v[0] + p[1] * v[1];
      s0 = Math.min(s0, s);
      s1 = Math.max(s1, s);
      w0 = Math.min(w0, w);
      w1 = Math.max(w1, w);
    });
    const cs = (s0 + s1) / 2;
    const cw = (w0 + w1) / 2;
    const L = (s1 - s0) / 2;
    const W = (w1 - w0) / 2;
    return { c: [u[0] * cs + v[0] * cw, u[1] * cs + v[1] * cw], u, v, L, W, fill: ringArea(ring) / Math.max(1e-9, 4 * L * W) };
  }

  // the frame a measured shape was made in (its ua and vs), else the outline's own
  function frameOf(ring, shape) {
    if (!shape || shape.ua === undefined) return obb(ring);
    const e0 = edge(ring);
    const r = (shape.ua * Math.PI) / 180;
    const u = [e0[0] * Math.cos(r) - e0[1] * Math.sin(r), e0[0] * Math.sin(r) + e0[1] * Math.cos(r)];
    const v = shape.vs > 0 ? [-u[1], u[0]] : [u[1], -u[0]];
    return Object.assign(along(ring, u, v), { ua: shape.ua, vs: shape.vs });
  }

  // the level index of a levels shape at frame coordinates (m), or -1 outside its grid
  function levelAt(shape, ob, s, w, k) {
    const i = Math.floor((s + ob.L / k) / shape.cell);
    const j = Math.floor((w + ob.W / k) / shape.cell);
    if (i < 0 || j < 0 || i >= shape.nx || j >= shape.ny) return -1;
    const ch = rowsOf(shape)[j].charCodeAt(i) - 48;
    return ch >= 0 && ch <= 9 ? ch : -1;
  }
  const rowsOf = (shape) => shape.rows || (shape.rows = shape.grid.split('/'));

  // coordinates of a plan point in the building frame (the ring's units)
  const local = (ob, x, z) => [(x - ob.c[0]) * ob.u[0] + (z - ob.c[1]) * ob.u[1], (x - ob.c[0]) * ob.v[0] + (z - ob.c[1]) * ob.v[1]];

  function circle(ring) {
    const c = ring.reduce((m, [x, z]) => [m[0] + x / ring.length, m[1] + z / ring.length], [0, 0]);
    const r = ring.reduce((m, [x, z]) => m + Math.hypot(x - c[0], z - c[1]), 0) / ring.length;
    return { c, r };
  }

  // the ring's units per metre: osm-build gives mm, the tool m
  function heightAt(shape, ob, ring, x, z, unit) {
    const k = unit || 1;
    if (!shape) return 0;
    if (shape.kind === 'gable' && ob) {
      const [s, w] = local(ob, x, z);
      const across = (shape.along === 'major' ? w : s) / k;
      return Math.max(shape.h, shape.ridge - shape.k * Math.abs(across));
    }
    if (shape.kind === 'sawtooth' && ob) {
      const [s, w] = local(ob, x, z);
      const a = (shape.along === 'major' ? s : w) / k;
      const f = (((a - shape.phase) / shape.period) % 1 + 1) % 1;
      return shape.low + (shape.high - shape.low) * (shape.face > 0 ? f : 1 - f);
    }
    if (shape.kind === 'levels' && ob) {
      const [s, w] = local(ob, x, z);
      const l = levelAt(shape, ob, s / k, w / k, k);
      return l <= 0 && shape.open ? 0 : shape.levels[l < 0 ? 0 : l];
    }
    if (shape.kind === 'dome' && shape.rise > 0) {
      const ci = circle(ring);
      const r = ci.r / k;
      const d = Math.hypot(x - ci.c[0], z - ci.c[1]) / k;
      const R = (r * r + shape.rise * shape.rise) / (2 * shape.rise);
      return shape.h + Math.max(0, Math.sqrt(Math.max(0, R * R - d * d)) - (R - shape.rise));
    }
    return shape.h;
  }

  function top(shape) {
    if (!shape) return 0;
    if (shape.kind === 'gable') return shape.ridge;
    if (shape.kind === 'sawtooth') return shape.high;
    if (shape.kind === 'dome') return shape.h + (shape.rise || 0);
    if (shape.kind === 'levels') return Math.max(...shape.levels);
    return shape.h;
  }

  // the wall height under the roof: the eaves, the rows' low edge, the rim, the lowest level
  const wall = (shape) => (shape.kind === 'sawtooth' ? shape.low : shape.kind === 'levels' ? (shape.open ? 0 : shape.levels[0]) : shape.h);

  // The parts of a levels shape above its lowest level as rectangles of the frame (m): cells of
  // one level merged along rows, then rows with the same run merged across.
  function blocks(shape, ob, unit) {
    if (!shape || shape.kind !== 'levels' || !ob) return [];
    const k = unit || 1;
    const rows = rowsOf(shape);
    const C = shape.cell;
    const L = ob.L / k;
    const Wd = ob.W / k;
    const runs = [];
    rows.forEach((row, j) => {
      let i = 0;
      while (i < shape.nx) {
        const l = row.charCodeAt(i) - 48;
        if (!(l > 0 && l <= 9)) {
          i++;
          continue;
        }
        let e = i;
        while (e + 1 < shape.nx && row.charCodeAt(e + 1) - 48 === l) e++;
        runs.push({ l, i0: i, i1: e, j0: j, j1: j });
        i = e + 1;
      }
    });
    const open = new Map();
    const out = [];
    runs.forEach((r) => {
      const key = `${r.l}:${r.i0}:${r.i1}`;
      const prev = open.get(key);
      if (prev && prev.j1 === r.j0 - 1) prev.j1 = r.j0;
      else {
        const b = Object.assign({}, r);
        open.set(key, b);
        out.push(b);
      }
    });
    return out.map((r) => ({
      a: [-L + r.i0 * C, Math.min(L, -L + (r.i1 + 1) * C)], b: [-Wd + r.j0 * C, Math.min(Wd, -Wd + (r.j1 + 1) * C)],
      y0: shape.open ? 0 : shape.levels[0], y1: shape.levels[r.l]
    }));
  }

  // Roof triangles of a gable or sawtooth over the building's rectangle (ring units; y in m above
  // the base, the caller scales). Every face is wound to look outwards (up for the roof).
  function faces(shape, ob, unit) {
    const k = unit || 1;
    if (!ob || ob.fill < FILL || (shape.kind !== 'gable' && shape.kind !== 'sawtooth')) return null;
    const roof = [];
    const glass = [];
    const ends = [];
    // the rectangle in (a, b): a along the shape's axis, b across it
    const major = shape.along === 'major';
    const A = (major ? ob.L : ob.W) / k;
    const B = (major ? ob.W : ob.L) / k;
    const ax = major ? ob.u : ob.v;
    const bx = major ? ob.v : ob.u;
    const P = (a, b, y) => [ob.c[0] + (ax[0] * a + bx[0] * b) * k, y, ob.c[1] + (ax[1] * a + bx[1] * b) * k];
    // a triangle, turned so its normal points along want (plan direction or up)
    const tri = (out, p, q, r, want) => {
      const ux = q[0] - p[0];
      const uy = q[1] - p[1];
      const uz = q[2] - p[2];
      const vx = r[0] - p[0];
      const vy = r[1] - p[1];
      const vz = r[2] - p[2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const ok = n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0;
      (ok ? [p, q, r] : [p, r, q]).forEach((v) => out.push(v[0], v[1], v[2]));
    };
    const quad = (out, p, q, r, s, want) => {
      tri(out, p, q, r, want);
      tri(out, p, r, s, want);
    };
    const up = [0, 1, 0];
    const dir = (a, b) => [ax[0] * a + bx[0] * b, 0, ax[1] * a + bx[1] * b];
    if (shape.kind === 'gable') {
      // ridge along a at b = 0, eaves at b = +-B
      const h = shape.h;
      const r = Math.min(shape.ridge, h + shape.k * B);
      quad(roof, P(-A, -B, h), P(A, -B, h), P(A, 0, r), P(-A, 0, r), up);
      quad(roof, P(-A, 0, r), P(A, 0, r), P(A, B, h), P(-A, B, h), up);
      [-1, 1].forEach((sg) => tri(ends, P(sg * A, -B, h), P(sg * A, 0, r), P(sg * A, B, h), dir(sg, 0)));
      return { roof, glass, ends };
    }
    // sawtooth: rows across a, the profile low to high over each period, a steep glazed face
    const lo = shape.low;
    const hi = shape.high;
    const yAt = (a) => heightAt(shape, ob, null, ...P(a, 0, 0).filter((v, i) => i !== 1), k);
    const facesAt = [];
    const first = shape.phase + Math.floor((-A - shape.phase) / shape.period) * shape.period;
    for (let f = first; f <= A + 1e-6; f += shape.period) if (f > -A + 1e-6 && f < A - 1e-6) facesAt.push(f);
    const cuts = [-A].concat(facesAt, [A]);
    for (let i = 1; i < cuts.length; i++) {
      const a0 = cuts[i - 1];
      const a1 = cuts[i];
      const eps = Math.min(1e-3, (a1 - a0) / 4);
      const y0 = yAt(a0 + eps);
      const y1 = yAt(a1 - eps);
      quad(roof, P(a0, -B, y0), P(a1, -B, y1), P(a1, B, y1), P(a0, B, y0), up);
      // row ends at b = +-B, down to the wall top
      [-1, 1].forEach((sg) => quad(ends, P(a0, sg * B, lo), P(a1, sg * B, lo), P(a1, sg * B, y1), P(a0, sg * B, y0), dir(0, sg)));
    }
    // the steep faces: from the profile's top down to its foot, facing along the axis
    facesAt.forEach((f) => quad(glass, P(f, -B, lo), P(f, B, lo), P(f, B, hi), P(f, -B, hi), dir(shape.face, 0)));
    // the two outer ends of the profile along a, down to the wall top
    [-A, A].forEach((a) => {
      const y = yAt(a + (a < 0 ? 1e-3 : -1e-3));
      if (y - lo > 1e-3) quad(ends, P(a, -B, lo), P(a, B, lo), P(a, B, y), P(a, -B, y), dir(Math.sign(a), 0));
    });
    return { roof, glass, ends };
  }

  return { obb, frameOf, heightAt, top, wall, faces, blocks, FILL };
})();
