window.Wiring = window.Wiring || {};

// Optics shroud (user 2026-12-12 and 2026-12-13): a black PPS-CF print, flocked inside, round the
// light path from the lens front up to the mirror and from the mirror to the window block, against
// stray light and reflections. It is clamped on the lens: a split collar on the fixed front barrel
// of the FE 600 mm GM (behind its hood bayonet), tightened by one M3 screw on the window side, its
// inside lined with 1 mm EPDM foam tape. Its top lies almost on the mirror: a rim 2.5 mm wide runs
// under the mirror's whole edge, 2 mm inside the outline, so the mirror rests on it should its bond
// let go, and no light passes between the shroud and the mirror. Gills (slots with a slat outside
// each, no straight line through) let the head air through the side plates, the top and the bottom.
//
// Chain frame (the prims add the lift P.dz to y). Mirror face from the scan (cad/TOWER_OPTICS_SCAN,
// mirror lowered 48 mm onto mount 3): the plane y = 1054.1 - 0.9967 z; seen along the lens axis its
// outline is a circle r 68.7 about x -0.8, z -2.5, and the scanned face stands up to 1.0 mm in
// front of the plane near its edge (the scan's edge noise about as much). The rim's top is drawn
// 2.8 mm under the plane (2 mm normal to it): 1 to 3 mm from the scanned face; the collar's height
// on the lens sets the real gap on assembly (a 0.5 mm shim on the rim, slide up to the mirror,
// clamp, take the shim out). Lens front from the scan: barrel r 82.1..82.8 at Y 944..962, a step to
// r 84 at Y 964, the hood bayonet r 80.8 up to Y 982. The collar and the skirt need mount 3's rib
// relief deepened from r 86 to r 91 over Y 936..988 (Calc/tower-2026-12-10/trim.py, T_RELIEF_R).
Wiring.towerShroud = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const yn = (v) => v + P.dz;
  const r1 = (v) => Math.round(v * 10) / 10;

  const M = { y0: 1054.1, k: 0.9967, cx: -0.8, cz: -2.5, r: 68.7 };
  const plane = (z) => M.y0 - M.k * z;
  const SLOPE = Math.atan(M.k) * 180 / Math.PI;
  const GAP = 2.8;
  const RIM = { rIn: M.r - 2, rOut: M.r + 0.4, t: 2, flange: 78 };
  const COLLAR = { rIn: 84, rOut: 87.5, y0: 944, y1: 962, split: 1.5, tab: [86, 97], tabX: [1.5, 7.5] };
  const SKIRT = { rIn: 85.5, rOut: 88, top: 978, deck: [984, 986] };
  const SIDE = { x: 76, t: 2.5, z0: -148, step: -30, end: 62, low: 978, high: 985 };
  const TOP = { y: [1128, 1130.5], z1: -74.9 };
  const GILL = { slot: 4, gap: 3, slat: 2, over: 3 };

  // Top height of a ring about the mirror centre whose top follows the plane GAP under it: the
  // ring's y1 at its slope reference radius `at` (assembly-geom slopeTop, phi 180: the top falls
  // towards +z).
  const topAt = (at) => plane(M.cz) + M.k * at - GAP;
  const sloped = (rIn, rOut, y0, y1, phi, whole) => ({
    ring: Object.assign({ rIn, rOut, y0: yn(y0), y1: yn(y1), slope: { deg: SLOPE, phi: 180, at: rOut, whole: !!whole } }, phi ? { phi } : {}),
    move: [M.cx, 0, M.cz]
  });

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
        { box: [s0, s1, yn(b[0]), yn(b[1]), a[0], a[1]] },
        { box: [n0, n1, yn(b[0]), yn(b[1]), a[0] - 2, a[0]] },
        { box: [n0, n1, yn(b[0]), yn(b[1]), a[1], a[1] + 2] }
      ];
    }
    return [
      { box: [a[0], a[1], yn(s0), yn(s1), b[0], b[1]] },
      { box: [a[0] - 2, a[0], yn(n0), yn(n1), b[0], b[1]] },
      { box: [a[1], a[1] + 2, yn(n0), yn(n1), b[0], b[1]] }
    ];
  }
  const rect = ([u0, u1], [v0, v1]) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

  const SIDE_SLOTS = [[992, 996], [1104, 1108]];
  const SIDE_ALONG = [-135, -45];
  const TOP_SLOTS = [[-140, -136], [-122, -118], [-104, -100]];
  const BOTTOM_SLOTS = [[-136, -132], [-118, -114]];
  const ACROSS_X = [-60, 60];

  function prims() {
    const out = [];
    // Collar, split on the window side, with its two screw tabs.
    out.push({ ring: { rIn: COLLAR.rIn, rOut: COLLAR.rOut, y0: yn(COLLAR.y0), y1: yn(COLLAR.y1), cuts: [{ y0: yn(COLLAR.y0), y1: yn(COLLAR.y1), phi: 180, half: COLLAR.split }] } });
    [1, -1].forEach((s) => out.push({ box: [s > 0 ? COLLAR.tabX[0] : -COLLAR.tabX[1], s > 0 ? COLLAR.tabX[1] : -COLLAR.tabX[0], yn(COLLAR.y0 + 2), yn(COLLAR.y1 - 2), -COLLAR.tab[1], -COLLAR.tab[0]] }));
    // Skirt round the hood bayonet up to the bottom plate; on the mirror side up to the deck.
    out.push({ ring: { rIn: COLLAR.rIn, rOut: SKIRT.rOut, y0: yn(COLLAR.y1), y1: yn(COLLAR.y1 + 1.5) } });
    out.push({ ring: { rIn: SKIRT.rIn, rOut: SKIRT.rOut, y0: yn(COLLAR.y1), y1: yn(SKIRT.top) } });
    out.push({ ring: { rIn: SKIRT.rIn, rOut: SKIRT.rOut, y0: yn(SKIRT.top), y1: yn(SKIRT.deck[1]), phi: [-90, 180] } });
    // Deck over the lens front on the mirror side, 2 mm over the bayonet.
    out.push({ ring: { rIn: RIM.rIn + 2, rOut: SKIRT.rOut, y0: yn(SKIRT.deck[0]), y1: yn(SKIRT.deck[1]), phi: [-90, 180] } });
    // Half tube under the mirror's lower half, its top along the plane; the rim all round; the
    // flange from the rim out to the side plates and the top on the window half.
    const wall = RIM.rOut;
    out.push(sloped(RIM.rIn, wall, SKIRT.deck[0], topAt(wall), [-90, 180]));
    out.push(sloped(RIM.rIn, wall, topAt(wall) - RIM.t, topAt(wall), null, true));
    out.push(sloped(wall, RIM.flange, topAt(RIM.flange) - RIM.t, topAt(RIM.flange), [90, 180], true));
    // Side plates, their top edge along the plane, with gills.
    const zTop = (plane(0) - GAP - TOP.y[1]) / M.k;
    const sideOutline = [[SIDE.z0, SIDE.low], [SIDE.step, SIDE.low], [SIDE.step, SIDE.high], [SIDE.end, SIDE.high], [SIDE.end, r1(plane(SIDE.end) - GAP)], [r1(zTop), TOP.y[1]], [SIDE.z0, TOP.y[1]]]
      .map(([z, y]) => [z, yn(y)]);
    const sideHoles = SIDE_SLOTS.map((ys) => rect(SIDE_ALONG, ys.map(yn)));
    [-(SIDE.x + SIDE.t), SIDE.x].forEach((at, i) => {
      out.push({ plate: { axis: 'x', at, t: SIDE.t, outline: sideOutline, holes: sideHoles } });
      const sgn = i ? 1 : -1;
      const face = i ? SIDE.x + SIDE.t : -(SIDE.x + SIDE.t);
      SIDE_SLOTS.forEach((ys) => out.push(...gill('x', sgn, face, SIDE_ALONG, ys)));
    });
    // Top over the reflected beam, with gills.
    out.push({ plate: { axis: 'y', at: yn(TOP.y[0]), t: TOP.y[1] - TOP.y[0], outline: rect([-(SIDE.x + SIDE.t), SIDE.x + SIDE.t], [SIDE.z0, TOP.z1]), holes: TOP_SLOTS.map((zs) => rect(ACROSS_X, zs)) } });
    TOP_SLOTS.forEach((zs) => out.push(...gill('y', 1, TOP.y[1], ACROSS_X, zs)));
    // Bottom round the lens on the window side, meeting the skirt, with gills.
    const rB = SKIRT.rIn;
    const zB = -Math.sqrt(rB * rB - (SIDE.x + SIDE.t) ** 2);
    const arc = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.asin((SIDE.x + SIDE.t) / rB) * (1 - i / 8);
      arc.push([r1(rB * Math.sin(a)), r1(-rB * Math.cos(a))]);
    }
    out.push({ plate: { axis: 'y', at: yn(SIDE.low), t: 2.5, outline: [[-(SIDE.x + SIDE.t), SIDE.z0], [SIDE.x + SIDE.t, SIDE.z0], [SIDE.x + SIDE.t, r1(zB)], ...arc, [-(SIDE.x + SIDE.t), r1(zB)]], holes: BOTTOM_SLOTS.map((zs) => rect(ACROSS_X, zs)) } });
    BOTTOM_SLOTS.forEach((zs) => out.push(...gill('y', -1, SIDE.low, ACROSS_X, zs)));
    return out;
  }

  const gillArea = SIDE_SLOTS.length * 2 * (SIDE_ALONG[1] - SIDE_ALONG[0]) * GILL.slot + (TOP_SLOTS.length + BOTTOM_SLOTS.length) * (ACROSS_X[1] - ACROSS_X[0]) * GILL.slot;

  function part(Yrange) {
    return {
      id: 'optics-shroud', group: 'head', moves: 'rotating', material: 'pps-black', colour: '#1c1d20', kicker: 'Optics shroud',
      label: 'Optics shroud (PPS print, flocked inside) clamped on the lens, its rim under the mirror edge, with gills',
      dims: `split collar r ${COLLAR.rIn}..${COLLAR.rOut} on the lens front barrel (${Yrange(COLLAR.y0, COLLAR.y1)}, 1 mm EPDM liner, one M3 screw on the window side); skirt and deck round the hood bayonet (deck ${Yrange(SKIRT.deck[0], SKIRT.deck[1])}, 2 mm over it); rim r ${r1(RIM.rIn)}..${r1(RIM.rOut)} about the mirror centre (x ${M.cx}, z ${M.cz}), 2 mm under the mirror's edge, its top 2 mm (normal) under the face plane (1..3 mm from the scanned face; set to 0.5 mm on assembly), a half tube under the mirror's lower half and a flange to the side plates on the window half; side plates x +-${SIDE.x}..${SIDE.x + SIDE.t}, top ${Yrange(TOP.y[0], TOP.y[1])} and bottom ${Yrange(SIDE.low, SIDE.low + 2.5)} to z ${SIDE.z0} (2 mm short of the window block); ${SIDE_SLOTS.length * 2 + TOP_SLOTS.length + BOTTOM_SLOTS.length} gills of ${GILL.slot} mm slots with slats ${GILL.gap} mm outside (${Math.round(gillArea / 100) * 100} mm2); the rim hides about 5 % of the mirror at its edge; mount 3's rib relief deepened to r 91 for the collar and the skirt`,
      prims: prims()
    };
  }

  return { part, M, plane, GAP };
})();
