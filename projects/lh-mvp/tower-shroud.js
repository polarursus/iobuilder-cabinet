window.Wiring = window.Wiring || {};

// Optics shroud (user 2026-12-12 and 2026-12-13): a black PPS-CF print round the light path from
// the lens front up to the mirror and from the mirror to the window, against stray light and
// reflections. It is an elbow: a vertical leg round the lens axis from just over the lens front up
// to the mirror, the mirror as the mitre, and a horizontal leg round the reflected beam that
// starts round and turns gradually into the window's square aperture (user 2026-12-13: start from
// the cylinder, pass gradually into the window's geometry), ending on a foam gasket on the window
// clamp frame. It is fixed to the mirror mount (mount 3), not to the lens: two tabs to the mount's
// side walls (M3, heat-set inserts in the tabs, holes to drill in the mount), and it rests on the
// gasket at the window. A rim runs under the mirror's whole edge so the mirror rests on it should
// its bond let go: 5 mm in at the mirror's top and bottom, where the 3:2 or 4:3 frame leaves room,
// 2 mm at its sides. Gills (slots with a hood over each) let the air the window curtain blows into
// the leg out; the hood overlaps a slot by more than gap x slot / wall, so no straight line passes.
//
// Against reflections: the horizontal leg's inner wall carries saw teeth 1 mm deep at a 2.5 mm
// pitch whose steep faces look at the window; the vertical half tube under the mirror carries rings
// whose knife edges hide its wall from the lens; the rim and the half tube's foot are knife edges
// stepped back on the side away from the lens. Details below the air model's cell are drawn only
// (sim: false).
//
// Chain frame (the prims add the lift P.dz to y). Mirror face from the scan (cad/TOWER_OPTICS_SCAN,
// mirror lowered 48 mm onto mount 3): the plane y = 1054.1 - 0.9967 z; seen along the lens axis its
// outline is a circle r 68.7 about x -0.8, z -2.5 (the beam reflected towards -z: a circle r 68.7
// about x -0.8, y 1056.6), the face up to 1 mm proud of the plane at the edge. Everything under the
// mirror stays 2.8 mm (2 mm normal) under the plane: 1 to 3 mm from the scanned face. The window
// (Calc/window-2026-12-11/window_block.py): the clamp frame's aperture 160 x 160 mm, R4 corners,
// about x 0, y 1056.7, its inner face at z -162.5. Lens front from the scan: r 83.4 at Y 964..968,
// the hood bayonet r 80.8 up to Y 982. Mount 3's rib passes the lens at r 86 on the mirror side.
Wiring.towerShroud = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const yn = (v) => v + P.dz;
  const r1 = (v) => Math.round(v * 10) / 10;
  const D2R = Math.PI / 180;

  const M = { y0: 1054.1, k: 0.9967, cx: -0.8, cz: -2.5, r: 68.7 };
  const plane = (z) => M.y0 - M.k * z;
  const SLOPE = Math.atan(M.k) / D2R;
  const GAP = 2.8;
  const BEAM = { x: -0.8, y: 1056.6 };
  const WIN = { x: 0, y: 1056.7, half: 80, rc: 4, face: -162.5, gasket: 3 };
  const T = { rIn: 75, t: 2.5, z0: 40, morph: -95, n: 180 };
  const Z_END = WIN.face + WIN.gasket;
  const VLEG = { rIn: 85.5, rOut: 88, y0: 984, y1: 1145, skirt: 966, open: 40 };
  const RIM = { edge: M.r - 2, step: 1, rOut: M.r + 0.4, t: 2, flange: 86, top: 5, side: 2 };
  const DECK = { y: [984, 986], rOut: 77, side: [75.5, 86] };
  const RINGS = { y0: 990, pitch: 5, h: 1 };
  const TOOTH = { depth: 1, pitch: 2.5, from: -157, to: -80 };
  const GILL = { slot: 4, gap: 3, hood: 2, over: 5, end: 2 };
  const TABS = { z: [50, 58], y: [988, 995], x: [68, 82.5] };

  // Clips in the assembly frame (y with the lift).
  const PLANE = { plane: [0, 1, M.k, yn(M.y0 - GAP)] };
  const VBORE = { cylY: [0, 0, VLEG.rIn] };
  const HBORE = { cylZ: [BEAM.x, yn(BEAM.y), T.rIn] };

  // Gills: slot z0 (4 mm along z), angles a0..a1 about the beam (0 at the top, 90 towards +x).
  const GILLS = [
    { z0: -130, a0: 50, a1: 80 }, { z0: -130, a0: 280, a1: 310 },
    { z0: -112, a0: 50, a1: 80 }, { z0: -112, a0: 280, a1: 310 }
  ];

  // Top height of a ring about the mirror centre whose top follows the plane GAP under it (the
  // ring's y1 at its slope reference radius `at`; assembly-geom slopeTop, phi 180).
  const topAt = (at) => plane(M.cz) + M.k * at - GAP;
  const topLocal = (zl) => plane(M.cz) - GAP - M.k * zl;
  const centred = (ring) => ({ ring, move: [M.cx, 0, M.cz] });
  const sloped = (rIn, rOut, y0, y1, phi, whole) => centred(Object.assign({ rIn, rOut, y0: yn(y0), y1: yn(y1), slope: { deg: SLOPE, phi: 180, at: rOut, whole: !!whole } }, phi ? { phi } : {}));

  // Radius of a rounded square (half side h, corner radius rc) about its centre at angle a.
  function squareR(h, rc, a) {
    const dx = Math.sin(a * D2R);
    const dy = Math.cos(a * D2R);
    const sdf = (t) => {
      const qx = Math.abs(t * dx) - (h - rc);
      const qy = Math.abs(t * dy) - (h - rc);
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc;
    };
    let lo = 0;
    let hi = 2 * h;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (sdf(mid) > 0) hi = mid;
      else lo = mid;
    }
    return lo;
  }
  const ANG = Array.from({ length: T.n }, (_, i) => (i * 360) / T.n);
  const square = (h, rc) => ANG.map((a) => Math.round(squareR(h, rc, a) * 100) / 100);
  const listOf = (v) => (Array.isArray(v) ? v : ANG.map(() => v));

  // The horizontal leg: round from the elbow to the morph start, then to the window's square.
  const LEG = {
    sections: [
      { z: Z_END, c: [WIN.x, yn(WIN.y)], rIn: square(WIN.half, WIN.rc), rOut: square(WIN.half + T.t, WIN.rc + T.t) },
      { z: T.morph, c: [BEAM.x, yn(BEAM.y)], rIn: listOf(T.rIn), rOut: listOf(T.rIn + T.t) },
      { z: T.z0, c: [BEAM.x, yn(BEAM.y)], rIn: listOf(T.rIn), rOut: listOf(T.rIn + T.t) }
    ]
  };

  // The leg's centre and radii at z (the loft's own linear interpolation).
  function legAt(z) {
    const S = LEG.sections;
    let k = 0;
    while (k < S.length - 2 && z > S[k + 1].z) k++;
    const a = S[k];
    const b = S[k + 1];
    const t = Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z)));
    const mix = (p, q) => p.map((v, i) => v + t * (q[i] - v));
    return { c: [a.c[0] + t * (b.c[0] - a.c[0]), a.c[1] + t * (b.c[1] - a.c[1])], rIn: mix(a.rIn, b.rIn), rOut: mix(a.rOut, b.rOut) };
  }
  const radiusAt = (list, a) => {
    const f = ((((a % 360) + 360) % 360) / 360) * T.n;
    const i0 = Math.floor(f) % T.n;
    const w = f - Math.floor(f);
    return list[i0] + w * (list[(i0 + 1) % T.n] - list[i0]);
  };
  // A partial loft over angles a0..a1 riding on the leg's outer wall at dIn..dOut, z0 to z1.
  function onLeg(z0, z1, a0, a1, dIn, dOut) {
    const n = Math.max(4, Math.ceil((a1 - a0) / 2) + 1);
    const angs = Array.from({ length: n }, (_, i) => a0 + ((a1 - a0) * i) / (n - 1));
    const sec = (z) => {
      const L = legAt(z);
      return { z, c: L.c, rIn: angs.map((a) => r1(radiusAt(L.rOut, a) + dIn)), rOut: angs.map((a) => r1(radiusAt(L.rOut, a) + dOut)) };
    };
    return { loft: { sections: [sec(z0), sec(z1)], span: [a0, a1] }, clip: [PLANE, VBORE], sim: false };
  }

  function prims() {
    const out = [];
    const holes = GILLS.map((g) => ({ z0: g.z0, z1: g.z0 + GILL.slot, a0: g.a0, a1: g.a1 }));
    // Vertical leg round the lens axis, cut by the mirror plane and where the horizontal leg's bore
    // passes; below it a skirt round the lens front where mount 3 leaves room.
    out.push({ ring: { rIn: VLEG.rIn, rOut: VLEG.rOut, y0: yn(VLEG.y0), y1: yn(VLEG.y1), step: 2 }, clip: [PLANE, HBORE] });
    out.push({ ring: { rIn: VLEG.rIn, rOut: VLEG.rOut, y0: yn(VLEG.skirt), y1: yn(VLEG.y0), phi: [VLEG.open, 360 - 2 * VLEG.open], step: 2 }, clip: [HBORE] });
    // Deck over the lens front on the mirror side, its inner edge the half tube's foot (a knife
    // edge stepped back above).
    const dMid = (DECK.y[0] + DECK.y[1]) / 2;
    out.push(centred({ rIn: RIM.edge, rOut: DECK.rOut, y0: yn(DECK.y[0]), y1: yn(dMid), phi: [-90, 180] }));
    out.push(centred({ rIn: RIM.edge + RIM.step, rOut: DECK.rOut, y0: yn(dMid), y1: yn(DECK.y[1]), phi: [-90, 180] }));
    // Beside mount 3's rib (which stands at r 79 over the deck) the deck reaches out to the
    // vertical leg.
    [[VLEG.open, 90 - VLEG.open], [270, 90 - VLEG.open]].forEach((phi) => out.push({ ring: { rIn: DECK.side[0], rOut: DECK.side[1], y0: yn(DECK.y[0]), y1: yn(DECK.y[1]), phi } }));
    // Half tube under the mirror's lower half, its top along the plane, behind the knife edges of
    // its rings; each ring only where the tube stands above it.
    const wall = RIM.rOut;
    out.push(sloped(RIM.edge + RIM.step, wall, DECK.y[0], topAt(wall), [-90, 180]));
    for (let y = RINGS.y0; y + RINGS.h < topLocal(0) - RIM.t; y += RINGS.pitch) {
      const zl = (topLocal(0) - y - RINGS.h - RIM.t) / M.k;
      const c = Math.min(1, zl / (RIM.edge + RIM.step));
      const a = Math.round(Math.acos(c) / D2R);
      const ring = { rIn: RIM.edge, rOut: RIM.edge + RIM.step + 0.2, y0: yn(y), y1: yn(y + RINGS.h) };
      const arcs = a <= 0 ? [[-90, 180]] : a < 90 ? [[a, 90 - a], [-90, 90 - a]] : [];
      arcs.forEach((phi) => out.push(Object.assign(centred(Object.assign({ phi }, ring)), { sim: false })));
    }
    // Rim all round under the mirror's edge, in 15 deg arcs: 5 mm in at the mirror's top and
    // bottom (phi 180 and 0 about the mirror centre), 2 mm at its sides; its knife edge below,
    // stepped back above.
    const top = topAt(wall);
    for (let p = 0; p < 360; p += 15) {
      const mid = (p + 7.5) * D2R;
      const ov = RIM.side + (RIM.top - RIM.side) * Math.cos(mid) ** 2;
      const rIn = r1(M.r - ov);
      out.push(sloped(rIn, wall, top - RIM.t, top - RIM.t / 2, [p, 15], true));
      out.push(sloped(rIn + RIM.step, wall, top - RIM.t / 2, top, [p, 15], true));
    }
    // Flange under the plane from the rim out to the vertical leg, where it stands over the lens.
    out.push(sloped(wall, RIM.flange, topAt(RIM.flange) - RIM.t, topAt(RIM.flange), [VLEG.open, 360 - 2 * VLEG.open], true));
    // Horizontal leg with the gill slots, cut by the plane and the vertical leg's bore.
    out.push({ loft: Object.assign({ holes }, LEG), clip: [PLANE, VBORE] });
    // Saw teeth on its inner wall, each following the leg's section.
    for (let z = TOOTH.from; z + TOOTH.pitch <= TOOTH.to + 1e-6; z += TOOTH.pitch) {
      const A = legAt(z);
      const B = legAt(z + TOOTH.pitch);
      out.push({
        loft: {
          sections: [
            { z, c: A.c, rIn: A.rIn.map((r) => r1(r - TOOTH.depth)), rOut: A.rIn.map((r) => r1(r + 0.3)) },
            { z: z + TOOTH.pitch, c: B.c, rIn: B.rIn.map((r) => r1(r)), rOut: B.rIn.map((r) => r1(r + 0.3)) }
          ],
          holes,
          step: TOOTH.pitch
        },
        clip: [PLANE, VBORE],
        sim: false
      });
    }
    // Hoods over the gills, open along z, closed at their angular ends.
    GILLS.forEach((g) => {
      const z0 = g.z0 - GILL.over;
      const z1 = g.z0 + GILL.slot + GILL.over;
      out.push(onLeg(z0, z1, g.a0 - 4, g.a1 + 4, GILL.gap, GILL.gap + GILL.hood));
      out.push(onLeg(z0, z1, g.a0 - 4 - GILL.end, g.a0 - 4, -0.3, GILL.gap + GILL.hood));
      out.push(onLeg(z0, z1, g.a1 + 4, g.a1 + 4 + GILL.end, -0.3, GILL.gap + GILL.hood));
    });
    // Foam gasket between the leg's end and the window clamp frame.
    out.push({ loft: { sections: [Z_END - WIN.gasket, Z_END].map((z) => ({ z, c: [WIN.x, yn(WIN.y)], rIn: square(WIN.half, WIN.rc), rOut: square(WIN.half + T.t, WIN.rc + T.t) })) }, material: 'foam-black' });
    // Tabs to mount 3's side walls.
    [1, -1].forEach((s) => out.push({ box: [s > 0 ? TABS.x[0] : -TABS.x[1], s > 0 ? TABS.x[1] : -TABS.x[0], yn(TABS.y[0]), yn(TABS.y[1]), TABS.z[0], TABS.z[1]] }));
    return out;
  }

  const gillArea = GILLS.reduce((s, g) => s + GILL.slot * (g.a1 - g.a0) * D2R * (T.rIn + T.t), 0);

  function part(Yrange) {
    return {
      id: 'optics-shroud', group: 'head', moves: 'rotating', material: 'pps-black', colour: '#1c1d20', kicker: 'Optics shroud',
      label: 'Optics shroud (PPS print): an elbow round the light path, fixed to mount 3, its rim under the mirror edge, the horizontal leg passing into the window aperture',
      dims: `vertical leg r ${VLEG.rIn}..${VLEG.rOut} round the lens axis (${Yrange(VLEG.y0, VLEG.y1)}, cut by the mirror plane; a skirt down to Y ${r1(VLEG.skirt + P.dz)} away from mount 3's rib); horizontal leg r ${T.rIn}..${T.rIn + T.t} round the reflected beam, round to z ${T.morph}, then to the window's ${2 * WIN.half} mm square (R${WIN.rc}) at z ${Z_END}, on a ${WIN.gasket} mm EPDM foam gasket on the clamp frame; rim under the mirror edge, its knife edge 5 mm in at the top and bottom and 2 mm at the sides, its top 2 mm (normal) under the face plane (1..3 mm from the scanned face); rings every ${RINGS.pitch} mm in the half tube; saw teeth ${TOOTH.depth} mm at ${TOOTH.pitch} mm in the horizontal leg, steep faces to the window; ${GILLS.length} gills (${GILL.slot} mm slots, hoods ${GILL.gap} mm out overlapping ${GILL.over} mm; ${Math.round(gillArea / 100) * 100} mm2), placeholders for the genetic run; two tabs to mount 3's side walls (M3, holes to drill in the mount)`,
      prims: prims()
    };
  }

  return { part, M, plane, GAP, LEG, GILLS, legAt };
})();
