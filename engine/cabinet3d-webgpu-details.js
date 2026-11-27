window.Wiring = window.Wiring || {};

// The shape details of material-details.js in TSL for the WebGPU node materials (same constants,
// same order): the primitive's own frame comes from the geometry's attributes (aPrimLocal,
// aPrimLo, aPrimHi, aPrimKind; lengths in mm).
//   wear  powder coat with soft edge wear: thinner, greyer and a little rougher within a few
//         millimetres of an edge, patchy along it
//   foam  K-Flex lining: on its cut faces the closed cells (2D Voronoi about 0.7 mm across, the
//         walls lighter than the hollows) and the self-adhesive layer along the back; on the
//         inner skin the 50 mm joint tape over the seams with its edge and the seam itself
//   create(flags) -> { colour(node) -> node, rough(node) -> node } or null
Wiring.cabinet3dWebgpuDetails = (function () {
  'use strict';

  const G = () => window.THREE_GPU;

  function hash3(T, p) {
    return T.fract(T.sin(T.dot(p, T.vec3(17.1, 113.7, 41.3))).mul(43758.5453));
  }

  function noise3(T, p) {
    const i = T.floor(p);
    const f0 = T.fract(p);
    const f = f0.mul(f0).mul(T.float(3).sub(f0.mul(2)));
    const h = (x, y, z) => hash3(T, i.add(T.vec3(x, y, z)));
    const lo = T.mix(T.mix(h(0, 0, 0), h(1, 0, 0), f.x), T.mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y);
    const hi = T.mix(T.mix(h(0, 0, 1), h(1, 0, 1), f.x), T.mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y);
    return T.mix(lo, hi, f.z);
  }

  // nearest and second nearest distance to the cell points around p (mdCells)
  function cells(T, p) {
    const i = T.floor(p);
    const f = T.fract(p);
    let d1 = T.float(8);
    let d2 = T.float(8);
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        const g = T.vec2(x, y);
        const ig = i.add(g);
        const o = T.vec2(hash3(T, T.vec3(ig, 1)), hash3(T, T.vec3(ig, 7)));
        const d = T.length(g.add(o).sub(f));
        d2 = T.min(d2, T.max(d1, d));
        d1 = T.min(d1, d);
      }
    }
    return { d1, d2 };
  }

  function create(flags) {
    if (!flags || (!flags.wear && !flags.foam) || !G()) return null;
    const T = G().TSL;
    const local = T.attribute('aPrimLocal', 'vec3');
    const lo = T.attribute('aPrimLo', 'vec3');
    const hi = T.attribute('aPrimHi', 'vec3');
    const kind = T.attribute('aPrimKind', 'vec2');
    const on = kind.x.greaterThan(0.5);
    const ring = kind.x.greaterThan(1.5);
    // the point in the primitive's own measure (a ring by radius and height), its distances to
    // the bounds per axis and the second smallest of them (small near an edge)
    const q = T.select(ring, T.vec3(T.length(local.xz), local.y, 0), local);
    const d0 = T.max(T.min(q.sub(lo), hi.sub(q)), T.vec3(0));
    const dist = T.vec3(d0.x, d0.y, T.select(ring, T.float(1e6), d0.z));
    const edge = dist.x.add(dist.y).add(dist.z).sub(T.min(dist.x, T.min(dist.y, dist.z))).sub(T.max(dist.x, T.max(dist.y, dist.z)));
    const zero = T.float(0);

    let wear = zero;
    if (flags.wear) {
      const patchy = T.smoothstep(0.35, 0.75, noise3(T, local.mul(0.06))).mul(0.7).add(noise3(T, local.mul(0.5)).mul(0.3));
      wear = T.select(on, T.float(1).sub(T.smoothstep(0.4, 4.5, edge)).mul(patchy), zero);
    }

    let foam = null;
    if (flags.foam) {
      const ext = hi.sub(lo);
      const wallHi = T.select(kind.y.lessThan(0), zero, T.float(1));
      const tube = ring.and(ext.x.lessThan(ext.y));
      const bx = ext.x.lessThanEqual(ext.y).and(ext.x.lessThanEqual(ext.z));
      const by = ext.y.lessThanEqual(ext.z);
      const radial = T.normalize(T.vec3(local.x, 0, local.z).add(1e-6));
      const ax = T.vec3(1, 0, 0);
      const ay = T.vec3(0, 1, 0);
      const az = T.vec3(0, 0, 1);
      // the thin direction, the place across the thickness (0 at the back) and, on a sheet, the
      // distances to its edges in its own plane
      const thinBox = T.select(bx, ax, T.select(by, ay, az));
      const thin = T.select(ring, T.select(tube, radial, ay), thinBox);
      const across = (axis) => T.mix(T.dot(q, axis).sub(T.dot(lo, axis)), T.dot(hi, axis).sub(T.dot(q, axis)), wallHi).div(T.max(T.dot(ext, axis), 1e-3));
      const acrossRing = T.select(tube, hi.x.sub(q.x).div(T.max(ext.x, 1e-3)), across(ay));
      const acr = T.select(ring, acrossRing, across(thinBox));
      const inPlane = T.select(bx, dist.yz, T.select(by, dist.xz, dist.xy));
      const nL = T.normalize(T.cross(T.dFdx(local), T.dFdy(local)));
      const cut = T.select(on, T.float(1).sub(T.smoothstep(0.3, 0.6, T.abs(T.dot(nL, thin)))), zero);
      const an = T.abs(nL);
      const p2 = T.select(an.x.greaterThan(0.5), local.yz, T.select(an.y.greaterThan(0.5), local.xz, local.xy));
      const c = cells(T, p2.div(0.7));
      const wall = T.float(1).sub(T.smoothstep(0, 0.18, c.d2.sub(c.d1)));
      const cutColour = T.mix(T.vec3(0.035, 0.036, 0.04), T.vec3(0.12, 0.122, 0.13), wall);
      const glue = cut.mul(T.float(1).sub(T.smoothstep(0.02, 0.045, acr)));
      const seam = T.select(ring, T.select(tube, T.abs(T.atan(local.x, local.z)).mul(q.x), T.float(1e6)), T.min(inPlane.x, inPlane.y));
      const inner = T.select(on, T.step(0.5, acr), zero);
      const open = T.float(1).sub(cut);
      const tape = open.mul(inner).mul(T.float(1).sub(T.smoothstep(24, 25.5, seam)));
      const tapeEdge = tape.mul(T.smoothstep(23.2, 24.6, seam));
      const joint = open.mul(inner).mul(T.float(1).sub(T.smoothstep(0.2, 0.7, seam)));
      foam = { cut, cutColour, glue, tape, tapeEdge, joint };
    }

    function colour(c0) {
      let c = c0;
      if (flags.wear) c = T.mix(c, c.mul(T.vec3(0.78, 0.77, 0.74)), wear);
      if (foam) {
        c = T.mix(c, foam.cutColour, foam.cut);
        c = T.mix(c, T.vec3(0.34, 0.35, 0.36), foam.glue);
        c = T.mix(c, T.vec3(0.075, 0.076, 0.082), foam.tape);
        c = c.mul(T.float(1).sub(foam.tapeEdge.mul(0.35)).sub(foam.joint.mul(0.5)));
      }
      return c;
    }

    function rough(r0) {
      let r = r0;
      if (flags.wear) r = r.add(wear.mul(0.18)).clamp(0.03, 1);
      if (foam) r = T.mix(T.mix(T.mix(r, T.float(0.95), foam.cut), T.float(0.38), foam.glue), T.float(0.5), foam.tape);
      return r;
    }

    return { colour, rough };
  }

  return { create };
})();
