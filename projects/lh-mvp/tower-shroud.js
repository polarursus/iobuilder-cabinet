window.Wiring = window.Wiring || {};

// Optics shroud (user 2026-12-12 and 2026-12-13): a black PPS-CF print round the light path from
// the lens front up to the mirror and from the mirror to the window block, against stray light and
// reflections. It is clamped on the lens: a split collar on the fixed front barrel of the FE 600 mm
// GM (behind its hood bayonet), tightened by one M3 screw on the window side, its inside lined
// with 1 mm EPDM foam tape. Its top lies almost on the mirror: a rim runs under the mirror's whole
// edge, 2 mm inside the outline, so the mirror rests on it should its bond let go, and no light
// passes between the shroud and the mirror. Gills (slots with a slat outside each) let the head air
// through the side plates, the top and the bottom; the slat overlaps a slot by more than
// gap x slot / wall, so no straight line passes.
//
// Surface (user 2026-12-13: no flock, a matt black 2K paint): the walls along the beam carry saw
// teeth 1 mm deep at a 2.5 mm pitch whose steep faces look at the window, so light grazing a wall
// meets a face nearly square on and the sloped faces the mirror and the lens see lie in their
// shadow; the half tube under the mirror carries rings whose knife edges keep its wall hidden from
// the lens; the edges in the light are knife edges stepped back on the side away from the lens
// (the rim, the half tube's foot, the window-side ends); inside corners along the beam are filled
// with 3 mm 45 deg fillets (r 2 in the print). Printed with the beam axis vertical the layer lines
// also run across the beam. These details are drawn but left out of the air model (sim: false):
// at a 5 or 8 mm cell they would only fill the air.
//
// Chain frame (the prims add the lift P.dz to y). Mirror face from the scan (cad/TOWER_OPTICS_SCAN,
// mirror lowered 48 mm onto mount 3): the plane y = 1054.1 - 0.9967 z; seen along the lens axis its
// outline is a circle r 68.7 about x -0.8, z -2.5, and the scanned face stands up to 1.0 mm in
// front of the plane near its edge (the scan's edge noise about as much). The rim's top is drawn
// 2.8 mm under the plane (2 mm normal to it): 1 to 3 mm from the scanned face; the collar's height
// on the lens sets the real gap on assembly (a 0.5 mm shim on the rim, slide up to the mirror,
// clamp, take the shim out). Lens front from the scan: barrel r 82.1..82.8 at Y 944..962, a step to
// r 84 at Y 964, the hood bayonet r 80.8 up to Y 982. The collar and the skirt need mount 3's rib
// relief deepened from r 86 to r 91 over Y 936..988 (Calc/tower-2026-12-13/trim.py, T_RELIEF_R).
Wiring.towerShroud = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const yn = (v) => v + P.dz;
  const r1 = (v) => Math.round(v * 10) / 10;

  const M = { y0: 1054.1, k: 0.9967, cx: -0.8, cz: -2.5, r: 68.7 };
  const plane = (z) => M.y0 - M.k * z;
  const SLOPE = Math.atan(M.k) * 180 / Math.PI;
  const GAP = 2.8;
  const RIM = { edge: M.r - 2, step: 1, rOut: M.r + 0.4, t: 2, flange: 78 };
  const COLLAR = { rIn: 84, rOut: 87.5, y0: 944, y1: 962, split: 1.5, tab: [86, 97], tabX: [1.5, 7.5] };
  const SKIRT = { rIn: 85.5, rOut: 88, top: 978, deck: [984, 986] };
  const SIDE = { x: 76, t: 2.5, z0: -148, step: -30, end: 62, low: 978, high: 985 };
  const TOP = { y: [1128, 1130.5], z1: -74.9 };
  const GILL = { slot: 4, gap: 3, slat: 2, over: 5 };
  const TOOTH = { depth: 1, pitch: 2.5, from: -146 };
  const RINGS = { y0: 990, pitch: 5, h: 1 };
  const CHAMFER = { leg: 3, end: 1.25 };
  const HALF = SIDE.t / 2;

  // Top height of a ring about the mirror centre whose top follows the plane GAP under it: the
  // ring's y1 at its slope reference radius `at` (assembly-geom slopeTop, phi 180: the top falls
  // towards +z).
  const topAt = (at) => plane(M.cz) + M.k * at - GAP;
  const topLocal = (zl) => plane(M.cz) - GAP - M.k * zl;
  const centred = (ring) => ({ ring, move: [M.cx, 0, M.cz] });
  const sloped = (rIn, rOut, y0, y1, phi, whole) => centred(Object.assign({ rIn, rOut, y0: yn(y0), y1: yn(y1), slope: { deg: SLOPE, phi: 180, at: rOut, whole: !!whole } }, phi ? { phi } : {}));

  // A gill: a slot through a plate and a slat outside it, held by two end walls; the air turns
  // round the slat. axis: the plate's normal ('x' or 'y'); out: +1 or -1 the outer side; face:
  // the plate's outer face; along: [a0, a1] the slot's length (z for the side plates, x for the
  // top and bottom), across: [b0, b1] its width (y for the side plates, z for the others).
  function gill(axis, out, face, along, across) {
    const o0 = face + out * GILL.gap;
    const o1 = o0 + out * GILL.slat;
    const [n0, n1] = [Math.min(face, o1), Math.max(face, o1)];
    const [s0, s1] = [Math.min(o0, o1), Math.max(o0, o1)];
    const b = [across[0] - GILL.over, across[1] + GILL.over];
    const a = [along[0] - 2, along[1] + 2];
    if (axis === 'x') {
      return [
        { box: [s0, s1, yn(b[0]), yn(b[1]), a[0], a[1]], sim: false },
        { box: [n0, n1, yn(b[0]), yn(b[1]), a[0] - 2, a[0]], sim: false },
        { box: [n0, n1, yn(b[0]), yn(b[1]), a[1], a[1] + 2], sim: false }
      ];
    }
    return [
      { box: [a[0], a[1], yn(s0), yn(s1), b[0], b[1]], sim: false },
      { box: [a[0] - 2, a[0], yn(n0), yn(n1), b[0], b[1]], sim: false },
      { box: [a[1], a[1] + 2, yn(n0), yn(n1), b[0], b[1]], sim: false }
    ];
  }
  const rect = ([u0, u1], [v0, v1]) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

  // Saw teeth along z from za to zb on a wall face at `base`, their tips `dir` x depth off it:
  // [z, v] points (v across the wall), each tooth's steep face at its -z end (towards the window).
  function teeth(za, zb, base, dir) {
    const n = Math.floor((zb - za) / TOOTH.pitch);
    const pts = [[za, base - dir * 0.3]];
    for (let k = 0; k < n; k++) {
      const z = za + k * TOOTH.pitch;
      pts.push([z, base + dir * TOOTH.depth], [z + TOOTH.pitch, base]);
    }
    pts.push([za + n * TOOTH.pitch, base - dir * 0.3]);
    return pts.map(([z, v]) => [r1(z), r1(v)]);
  }
  // Free spans of [a, b] between slots (each slot widened by 1 mm).
  const between = (a, b, slots) => {
    const out = [];
    let at = a;
    slots.slice().sort((p, q) => p[0] - q[0]).forEach(([s0, s1]) => {
      if (s0 - 1 > at) out.push([at, s0 - 1]);
      at = Math.max(at, s1 + 1);
    });
    if (b > at) out.push([at, b]);
    return out;
  };

  const SIDE_SLOTS = [[992, 996], [1104, 1108]];
  const SIDE_ALONG = [-135, -45];
  const TOP_SLOTS = [[-140, -136], [-122, -118], [-104, -100]];
  const BOTTOM_SLOTS = [[-136, -132], [-118, -114]];
  const ACROSS_X = [-60, 60];
  const TEETH_END = { side: -80, top: -80, bottom: -88 };

  function prims() {
    const out = [];
    const xo = SIDE.x + SIDE.t;
    // Collar, split on the window side, with its two screw tabs.
    out.push({ ring: { rIn: COLLAR.rIn, rOut: COLLAR.rOut, y0: yn(COLLAR.y0), y1: yn(COLLAR.y1), cuts: [{ y0: yn(COLLAR.y0), y1: yn(COLLAR.y1), phi: 180, half: COLLAR.split }] } });
    [1, -1].forEach((s) => out.push({ box: [s > 0 ? COLLAR.tabX[0] : -COLLAR.tabX[1], s > 0 ? COLLAR.tabX[1] : -COLLAR.tabX[0], yn(COLLAR.y0 + 2), yn(COLLAR.y1 - 2), -COLLAR.tab[1], -COLLAR.tab[0]] }));
    // Skirt round the hood bayonet up to the bottom plate; on the mirror side up to the deck.
    out.push({ ring: { rIn: COLLAR.rIn, rOut: SKIRT.rOut, y0: yn(COLLAR.y1), y1: yn(COLLAR.y1 + 1.5) } });
    out.push({ ring: { rIn: SKIRT.rIn, rOut: SKIRT.rOut, y0: yn(COLLAR.y1), y1: yn(SKIRT.top) } });
    out.push({ ring: { rIn: SKIRT.rIn, rOut: SKIRT.rOut, y0: yn(SKIRT.top), y1: yn(SKIRT.deck[1]), phi: [-90, 180] } });
    // Deck over the lens front on the mirror side, 2 mm over the bayonet, about the mirror centre:
    // its inner edge is the half tube's foot, a knife edge stepped back above.
    const dMid = (SKIRT.deck[0] + SKIRT.deck[1]) / 2;
    out.push(centred({ rIn: RIM.edge, rOut: SKIRT.rOut, y0: yn(SKIRT.deck[0]), y1: yn(dMid), phi: [-90, 180] }));
    out.push(centred({ rIn: RIM.edge + RIM.step, rOut: SKIRT.rOut, y0: yn(dMid), y1: yn(SKIRT.deck[1]), phi: [-90, 180] }));
    // Half tube under the mirror's lower half, its top along the plane, set back behind the knife
    // edges of its rings; each ring only where the tube stands above it.
    const wall = RIM.rOut;
    out.push(sloped(RIM.edge + RIM.step, wall, SKIRT.deck[0], topAt(wall), [-90, 180]));
    for (let y = RINGS.y0; y + RINGS.h < topLocal(0) - RIM.t; y += RINGS.pitch) {
      const zl = (topLocal(0) - y - RINGS.h - RIM.t) / M.k;
      const c = Math.min(1, zl / (RIM.edge + RIM.step));
      const a = Math.round(Math.acos(c) * 180 / Math.PI);
      const ring = { rIn: RIM.edge, rOut: RIM.edge + RIM.step + 0.2, y0: yn(y), y1: yn(y + RINGS.h) };
      const arcs = a <= 0 ? [[-90, 180]] : a < 90 ? [[a, 90 - a], [-90, 90 - a]] : [];
      arcs.forEach((phi) => out.push(Object.assign(centred(Object.assign({ phi }, ring)), { sim: false })));
    }
    // Rim all round, its knife edge below (towards the lens), stepped back above; the flange from
    // the rim out to the side plates and the top on the window half.
    const top = topAt(wall);
    out.push(sloped(RIM.edge, wall, top - RIM.t, top - RIM.t / 2, null, true));
    out.push(sloped(RIM.edge + RIM.step, wall, top - RIM.t / 2, top, null, true));
    out.push(sloped(wall, RIM.flange, topAt(RIM.flange) - RIM.t, topAt(RIM.flange), [90, 180], true));
    // Side plates; at the window-side end the inner half reaches 1.25 mm further than the outer
    // (the end's step on the side away from the lens); gills through them.
    const zTop = (plane(0) - GAP - TOP.y[1]) / M.k;
    const sideOutline = (z0) => [[z0, SIDE.low], [SIDE.step, SIDE.low], [SIDE.step, SIDE.high], [SIDE.end, SIDE.high], [SIDE.end, r1(plane(SIDE.end) - GAP)], [r1(zTop), TOP.y[1]], [z0, TOP.y[1]]]
      .map(([z, y]) => [z, yn(y)]);
    const sideHoles = SIDE_SLOTS.map((ys) => rect(SIDE_ALONG, ys.map(yn)));
    [-1, 1].forEach((sgn) => {
      out.push({ plate: { axis: 'x', at: sgn > 0 ? SIDE.x : -xo, t: SIDE.t, outline: sideOutline(SIDE.z0 + CHAMFER.end), holes: sideHoles } });
      out.push({ plate: { axis: 'x', at: sgn > 0 ? SIDE.x : -SIDE.x - HALF, t: HALF, outline: rect([SIDE.z0, SIDE.z0 + CHAMFER.end], [SIDE.low, TOP.y[1]].map(yn)) }, sim: false });
      SIDE_SLOTS.forEach((ys) => out.push(...gill('x', sgn, sgn * xo, SIDE_ALONG, ys)));
      // Saw teeth on the inner face, in bands between the gill slots.
      between(SIDE.low + 2.5, TOP.y[0], SIDE_SLOTS).forEach(([y0, y1]) => {
        const pts = teeth(TOOTH.from, TEETH_END.side, sgn * SIDE.x, -sgn).map(([z, x]) => [x, z]);
        out.push({ plate: { axis: 'y', at: yn(y0), t: y1 - y0, outline: pts }, sim: false });
      });
      // Fillets in the corners with the top and the bottom.
      const fx = sgn * SIDE.x;
      const leg = -sgn * CHAMFER.leg;
      out.push({ plate: { axis: 'z', at: SIDE.z0, t: TEETH_END.top - SIDE.z0, outline: [[fx, yn(TOP.y[0])], [fx + leg, yn(TOP.y[0])], [fx, yn(TOP.y[0] - CHAMFER.leg)]] }, sim: false });
      out.push({ plate: { axis: 'z', at: SIDE.z0, t: TEETH_END.bottom - SIDE.z0, outline: [[fx, yn(SIDE.low + 2.5)], [fx + leg, yn(SIDE.low + 2.5)], [fx, yn(SIDE.low + 2.5 + CHAMFER.leg)]] }, sim: false });
    });
    // Top over the reflected beam (its end stepped as the side plates'), with gills and saw teeth
    // on its underside.
    const topHoles = TOP_SLOTS.map((zs) => rect(ACROSS_X, zs));
    out.push({ plate: { axis: 'y', at: yn(TOP.y[0]), t: SIDE.t, outline: rect([-xo, xo], [SIDE.z0 + CHAMFER.end, TOP.z1]), holes: topHoles } });
    out.push({ plate: { axis: 'y', at: yn(TOP.y[0]), t: HALF, outline: rect([-xo, xo], [SIDE.z0, SIDE.z0 + CHAMFER.end]) }, sim: false });
    TOP_SLOTS.forEach((zs) => out.push(...gill('y', 1, TOP.y[1], ACROSS_X, zs)));
    between(TOOTH.from, TEETH_END.top, TOP_SLOTS).forEach(([za, zb]) => {
      out.push({ plate: { axis: 'x', at: -SIDE.x, t: 2 * SIDE.x, outline: teeth(za, zb, TOP.y[0], -1).map(([z, y]) => [z, yn(y)]) }, sim: false });
    });
    // Bottom round the lens on the window side, meeting the skirt (its end stepped), with gills
    // and saw teeth on its top.
    const rB = SKIRT.rIn;
    const zB = -Math.sqrt(rB * rB - xo * xo);
    const arc = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.asin(xo / rB) * (1 - i / 8);
      arc.push([r1(rB * Math.sin(a)), r1(-rB * Math.cos(a))]);
    }
    const bottomOutline = (z0) => [[-xo, z0], [xo, z0], [xo, r1(zB)], ...arc, [-xo, r1(zB)]];
    const bottomHoles = BOTTOM_SLOTS.map((zs) => rect(ACROSS_X, zs));
    out.push({ plate: { axis: 'y', at: yn(SIDE.low), t: SIDE.t, outline: bottomOutline(SIDE.z0 + CHAMFER.end), holes: bottomHoles } });
    out.push({ plate: { axis: 'y', at: yn(SIDE.low + HALF), t: HALF, outline: rect([-xo, xo], [SIDE.z0, SIDE.z0 + CHAMFER.end]) }, sim: false });
    BOTTOM_SLOTS.forEach((zs) => out.push(...gill('y', -1, SIDE.low, ACROSS_X, zs)));
    between(TOOTH.from, TEETH_END.bottom, BOTTOM_SLOTS).forEach(([za, zb]) => {
      out.push({ plate: { axis: 'x', at: -SIDE.x, t: 2 * SIDE.x, outline: teeth(za, zb, SIDE.low + 2.5, 1).map(([z, y]) => [z, yn(y)]) }, sim: false });
    });
    return out;
  }

  const gillArea = SIDE_SLOTS.length * 2 * (SIDE_ALONG[1] - SIDE_ALONG[0]) * GILL.slot + (TOP_SLOTS.length + BOTTOM_SLOTS.length) * (ACROSS_X[1] - ACROSS_X[0]) * GILL.slot;

  function part(Yrange) {
    return {
      id: 'optics-shroud', group: 'head', moves: 'rotating', material: 'pps-black', colour: '#1c1d20', kicker: 'Optics shroud',
      label: 'Optics shroud (PPS print, matt black 2K paint) clamped on the lens, its rim under the mirror edge, with gills and saw-toothed walls',
      dims: `split collar r ${COLLAR.rIn}..${COLLAR.rOut} on the lens front barrel (${Yrange(COLLAR.y0, COLLAR.y1)}, 1 mm EPDM liner, one M3 screw on the window side); skirt and deck round the hood bayonet (deck ${Yrange(SKIRT.deck[0], SKIRT.deck[1])}, 2 mm over it); rim and half tube about the mirror centre (x ${M.cx}, z ${M.cz}), their knife edges at r ${r1(RIM.edge)} (2 mm inside the mirror's edge), the rim's top 2 mm (normal) under the face plane (1..3 mm from the scanned face; set to 0.5 mm on assembly); rings every ${RINGS.pitch} mm in the half tube; side plates x +-${SIDE.x}..${SIDE.x + SIDE.t}, top ${Yrange(TOP.y[0], TOP.y[1])} and bottom ${Yrange(SIDE.low, SIDE.low + 2.5)} to z ${SIDE.z0} (2 mm short of the window block), their faces along the beam saw-toothed ${TOOTH.depth} mm deep at ${TOOTH.pitch} mm, steep faces to the window; ${SIDE_SLOTS.length * 2 + TOP_SLOTS.length + BOTTOM_SLOTS.length} gills of ${GILL.slot} mm slots with slats ${GILL.gap} mm outside overlapping ${GILL.over} mm (no straight line through; ${Math.round(gillArea / 100) * 100} mm2); fillets in the corners along the beam; printed with the beam axis vertical (layer lines across the beam); the rim hides about 5 % of the mirror at its edge; mount 3's rib relief deepened to r 91 for the collar and the skirt`,
      prims: prims()
    };
  }

  return { part, M, plane, GAP };
})();
