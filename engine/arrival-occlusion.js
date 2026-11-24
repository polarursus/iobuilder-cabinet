window.Wiring = window.Wiring || {};

// Line-of-sight tests for the arrival (arrival-sim.js run option `occluded`): from the lens to a
// tyre, against the buildings (prisms on their outline, osm-build.js solids; a measured roof form,
// building-roof.js, sampled every 2 m along the sight), the parked aircraft
// and the arriving one (boxes for the fuselage, the engines and the gear legs with their wheels,
// in the aircraft frame of the type) and the terrain (sampled along the sight every 4 m). Plan mm.
//   create({ buildings, stands: [{ at, dir }], height(x, z), aircraft: { wheelbase, track } })
//     -> occluded(from [x, y, z], to [x, y, z], pose { nose, heading } of the arriving aircraft,
//        opts { noBuildings })
//        -> null or { kind: 'building' | 'aircraft' | 'terrain', id, name, height (m, the roof
//           where the sight meets it), measured }
Wiring.arrivalOcclusion = (function () {
  'use strict';

  const MM = 1000;
  // Boxes of an A320-like airliner in its frame (m): x forward from the nose gear, y up, z right:
  // [x0, x1, z0, z1, y0, y1]
  function bodyBoxes(wheelbase, track) {
    const mx = -wheelbase;
    const half = track / 2;
    return [
      [-32.2, 5.4, -2.0, 2.0, 1.25, 5.4],
      [mx + 1.5, mx + 6.2, -6.9, -4.6, 0.55, 2.7],
      [mx + 1.5, mx + 6.2, 4.6, 6.9, 0.55, 2.7],
      [-0.5, 0.5, -0.45, 0.45, 0, 1.3],
      [mx - 0.7, mx + 0.7, -half - 0.65, -half + 0.65, 0, 1.4],
      [mx - 0.7, mx + 0.7, half - 0.65, half + 0.65, 0, 1.4]
    ];
  }

  // the part [t0, t1] of the segment inside an axis-aligned box (slab method), or null
  function segBox(p, d, lo, hi) {
    let t0 = 0;
    let t1 = 1;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-9) {
        if (p[k] < lo[k] || p[k] > hi[k]) return null;
        continue;
      }
      let a = (lo[k] - p[k]) / d[k];
      let b = (hi[k] - p[k]) / d[k];
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, b);
      if (t0 > t1) return null;
    }
    return [t0, t1];
  }

  function create(o) {
    const H = o.height || (() => 0);
    const B = (o.buildings || []).filter(Boolean);
    const boxes = bodyBoxes(o.aircraft.wheelbase || 12.64, o.aircraft.track || 7.59);
    const S = Wiring.osmSite;
    // an aircraft at a pose: its boxes against the segment, in the aircraft frame
    function hitsAircraft(p, q, nose, heading) {
      const f = heading;
      const r = [-f[1], f[0]];
      const g = H(nose[0], nose[1]);
      const local = (v) => {
        const dx = v[0] - nose[0];
        const dz = v[2] - nose[1];
        return [(dx * f[0] + dz * f[1]) / MM, (v[1] - g) / MM, (dx * r[0] + dz * r[1]) / MM];
      };
      const a = local(p);
      const b = local(q);
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      return boxes.some((bx) => segBox(a, d, [bx[0], bx[4], bx[2]], [bx[1], bx[5], bx[3]]));
    }
    function hitsBuilding(p, q, bld) {
      const xs = [p[0], q[0]];
      const zs = [p[2], q[2]];
      if (Math.max(...xs) < bld.b[0] || Math.min(...xs) > bld.b[2] || Math.max(...zs) < bld.b[1] || Math.min(...zs) > bld.b[3]) return null;
      // parameters where the plan segment crosses the outline, then each inside stretch's heights
      const ts = [0, 1];
      const ring = bld.ring;
      const dx = q[0] - p[0];
      const dz = q[2] - p[2];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        const ex = c[0] - a[0];
        const ez = c[1] - a[1];
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((a[0] - p[0]) * ez - (a[1] - p[2]) * ex) / den;
        const u = ((a[0] - p[0]) * dz - (a[1] - p[2]) * dx) / den;
        if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
      }
      ts.sort((x, y) => x - y);
      for (let i = 1; i < ts.length; i++) {
        const tm = (ts[i - 1] + ts[i]) / 2;
        if (!S.inRing([p[0] + dx * tm, p[2] + dz * tm], ring)) continue;
        const y0 = p[1] + (q[1] - p[1]) * ts[i - 1];
        const y1 = p[1] + (q[1] - p[1]) * ts[i];
        if (Math.max(y0, y1) < bld.bottom || Math.min(y0, y1) > bld.top) continue;
        if (!bld.roofAt) return { roof: bld.top };
        // a shaped roof (gable, dome, a complex's parts): the sight against the roof every 2 m
        const len = Math.hypot(dx, dz) * (ts[i] - ts[i - 1]);
        const n = Math.max(2, Math.ceil(len / (2 * MM)));
        for (let k = 0; k <= n; k++) {
          const t = ts[i - 1] + ((ts[i] - ts[i - 1]) * k) / n;
          const x = p[0] + dx * t;
          const z = p[2] + dz * t;
          const y = p[1] + (q[1] - p[1]) * t;
          const roof = bld.roofAt(x, z);
          if (y >= bld.bottom && y <= roof) return { roof };
        }
      }
      return null;
    }
    function hitsTerrain(p, q) {
      const len = Math.hypot(q[0] - p[0], q[2] - p[2]);
      const n = Math.max(2, Math.ceil(len / (4 * MM)));
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const x = p[0] + (q[0] - p[0]) * t;
        const z = p[2] + (q[2] - p[2]) * t;
        if (p[1] + (q[1] - p[1]) * t < H(x, z) - 20) return true;
      }
      return false;
    }
    return function occluded(p, q, pose, opts) {
      const skip = opts || {};
      if (!skip.noBuildings) {
        for (const bld of B) {
          const hit = hitsBuilding(p, q, bld);
          if (hit) return { kind: 'building', id: bld.id, name: bld.name, height: (hit.roof - bld.bottom) / MM, measured: !!bld.measured };
        }
      }
      for (const st of o.stands || []) {
        if (Math.hypot(st.at[0] - q[0], st.at[1] - q[2]) > Math.hypot(p[0] - q[0], p[2] - q[2]) + 50 * MM) continue;
        if (hitsAircraft(p, q, st.at, st.dir)) return { kind: 'aircraft', id: st.id };
      }
      if (pose && hitsAircraft(p, q, pose.nose, pose.heading)) return { kind: 'aircraft', id: 'arriving' };
      if (hitsTerrain(p, q)) return { kind: 'terrain' };
      return null;
    };
  }

  return { create, bodyBoxes };
})();
