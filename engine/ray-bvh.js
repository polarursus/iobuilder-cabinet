// Bounding volume hierarchy over triangles for ray casting, without three.js (the page's sun rays,
// engine/cabinet3d-light.js, and the Node tools, tools/lib/ray-bvh.js): median split on the
// longest axis of the centroid bounds, leaves of up to 4 triangles, a stack walk nearest first,
// Moeller-Trumbore on both faces.
//   const bvh = build(pos)          pos: flat [x, y, z] per vertex, 9 per triangle
//   bvh.cast(o, d, tMax) -> { t, tri, n: [nx, ny, nz] (unit, the triangle's own) } or null
(function (root) {
  'use strict';

  const LEAF = 4;

  function build(pos) {
    const nTri = Math.floor(pos.length / 9);
    const P = Float64Array.from(pos);
    const cen = new Float64Array(nTri * 3);
    const lo = new Float64Array(nTri * 3);
    const hi = new Float64Array(nTri * 3);
    for (let t = 0; t < nTri; t++) {
      for (let k = 0; k < 3; k++) {
        const a = P[9 * t + k];
        const b = P[9 * t + 3 + k];
        const c = P[9 * t + 6 + k];
        lo[3 * t + k] = Math.min(a, b, c);
        hi[3 * t + k] = Math.max(a, b, c);
        cen[3 * t + k] = (a + b + c) / 3;
      }
    }
    const order = new Uint32Array(nTri);
    for (let i = 0; i < nTri; i++) order[i] = i;
    // Nodes: bounds (6), then left child or first triangle, then -1 or count (leaf marked by count).
    const boxes = [];
    const links = [];
    function node(start, end) {
      const id = links.length / 2;
      links.push(0, 0);
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      const cb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = start; i < end; i++) {
        const t = order[i];
        for (let k = 0; k < 3; k++) {
          b[k] = Math.min(b[k], lo[3 * t + k]);
          b[3 + k] = Math.max(b[3 + k], hi[3 * t + k]);
          cb[k] = Math.min(cb[k], cen[3 * t + k]);
          cb[3 + k] = Math.max(cb[3 + k], cen[3 * t + k]);
        }
      }
      boxes.push(...b);
      if (end - start <= LEAF) {
        links[2 * id] = start;
        links[2 * id + 1] = -(end - start);
        return id;
      }
      const ext = [cb[3] - cb[0], cb[4] - cb[1], cb[5] - cb[2]];
      const axis = ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : ext[1] >= ext[2] ? 1 : 2;
      const mid = (start + end) >> 1;
      // nth_element by quickselect on the centroid along the axis.
      let l = start;
      let r = end - 1;
      while (l < r) {
        const pv = cen[3 * order[(l + r) >> 1] + axis];
        let i = l;
        let j = r;
        while (i <= j) {
          while (cen[3 * order[i] + axis] < pv) i++;
          while (cen[3 * order[j] + axis] > pv) j--;
          if (i <= j) {
            const tmp = order[i];
            order[i] = order[j];
            order[j] = tmp;
            i++;
            j--;
          }
        }
        if (mid <= j) r = j;
        else if (mid >= i) l = i;
        else break;
      }
      const left = node(start, mid);
      const right = node(mid, end);
      links[2 * id] = left;
      links[2 * id + 1] = right;
      return id;
    }
    if (nTri) node(0, nTri);
    const B = Float64Array.from(boxes);
    const Lk = Int32Array.from(links);
    const stack = new Int32Array(128);

    function slab(id, ox, oy, oz, ix, iy, iz, tMax) {
      const o = 6 * id;
      let t0 = (B[o] - ox) * ix;
      let t1 = (B[o + 3] - ox) * ix;
      let tn = Math.min(t0, t1);
      let tf = Math.max(t0, t1);
      t0 = (B[o + 1] - oy) * iy;
      t1 = (B[o + 4] - oy) * iy;
      tn = Math.max(tn, Math.min(t0, t1));
      tf = Math.min(tf, Math.max(t0, t1));
      t0 = (B[o + 2] - oz) * iz;
      t1 = (B[o + 5] - oz) * iz;
      tn = Math.max(tn, Math.min(t0, t1));
      tf = Math.min(tf, Math.max(t0, t1));
      return tf >= Math.max(tn, 0) && tn < tMax ? tn : Infinity;
    }

    function cast(o, d, tMax) {
      if (!nTri) return null;
      const [ox, oy, oz] = o;
      const [dx, dy, dz] = d;
      const ix = 1 / dx;
      const iy = 1 / dy;
      const iz = 1 / dz;
      let best = tMax === undefined ? Infinity : tMax;
      let hit = -1;
      let sp = 0;
      if (slab(0, ox, oy, oz, ix, iy, iz, best) === Infinity) return null;
      stack[sp++] = 0;
      while (sp) {
        const id = stack[--sp];
        const a = Lk[2 * id];
        const b = Lk[2 * id + 1];
        if (b <= 0) {
          for (let i = a; i < a - b; i++) {
            const t = order[i];
            const q = 9 * t;
            const e1x = P[q + 3] - P[q];
            const e1y = P[q + 4] - P[q + 1];
            const e1z = P[q + 5] - P[q + 2];
            const e2x = P[q + 6] - P[q];
            const e2y = P[q + 7] - P[q + 1];
            const e2z = P[q + 8] - P[q + 2];
            const px = dy * e2z - dz * e2y;
            const py = dz * e2x - dx * e2z;
            const pz = dx * e2y - dy * e2x;
            const det = e1x * px + e1y * py + e1z * pz;
            if (det > -1e-12 && det < 1e-12) continue;
            const inv = 1 / det;
            const sx = ox - P[q];
            const sy = oy - P[q + 1];
            const sz = oz - P[q + 2];
            const u = (sx * px + sy * py + sz * pz) * inv;
            if (u < 0 || u > 1) continue;
            const qx = sy * e1z - sz * e1y;
            const qy = sz * e1x - sx * e1z;
            const qz = sx * e1y - sy * e1x;
            const v = (dx * qx + dy * qy + dz * qz) * inv;
            if (v < 0 || u + v > 1) continue;
            const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
            if (tt > 1e-6 && tt < best) {
              best = tt;
              hit = t;
            }
          }
          continue;
        }
        const ta = slab(a, ox, oy, oz, ix, iy, iz, best);
        const tb = slab(b, ox, oy, oz, ix, iy, iz, best);
        if (ta < tb) {
          if (tb !== Infinity) stack[sp++] = b;
          stack[sp++] = a;
        } else {
          if (ta !== Infinity) stack[sp++] = a;
          if (tb !== Infinity) stack[sp++] = b;
        }
      }
      if (hit < 0) return null;
      const q = 9 * hit;
      const e1 = [P[q + 3] - P[q], P[q + 4] - P[q + 1], P[q + 5] - P[q + 2]];
      const e2 = [P[q + 6] - P[q], P[q + 7] - P[q + 1], P[q + 8] - P[q + 2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      return { t: best, tri: hit, n: [n[0] / len, n[1] / len, n[2] / len] };
    }

    return { cast, triangles: nTri };
  }

  const api = { build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) {
    root.Wiring = root.Wiring || {};
    root.Wiring.rayBvh = api;
  }
})(typeof window !== 'undefined' ? window : null);
