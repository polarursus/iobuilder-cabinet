window.Wiring = window.Wiring || {};

// Site layout of one MVP unit and the interface between the electrical box and the camera tower:
// one set of numbers that cabinet.js (box side) and the tower files (tower-*.js, site-*.js) both
// read. Sources and choices: projects/lh-mvp/DECISIONS.md, "Tower and site of 2026-11-23".
//
// Site frame: mm, Y up, ground at Y 0, tower axis at x = z = 0. The window looks towards -Z at
// home; the box stands on +Z with its tower-facing wall towards the tower and its door on +X
// (the tower's service side). The engine's enclosure frame: x along the box width from the far
// wall, y up from the box bottom, z from the back wall to the door; the engine draws a site
// point p at rotY(p) + frame.offset in it (enclosure x = 1024 - Z, y = Y - 230, z = X + 200).
Wiring.site = (function () {
  'use strict';

  // Lowest band kept free of openings, entries and electrical parts against water from below
  // (user working assumption of 2026-11-23, to confirm), and the optical axis at the window
  // (user: 800-1200 mm, the lower the better).
  const reserve = 200;
  // The new tower (MI 24678, iteration of 2026-12-10) in the frame its parts were converted in (shared with
  // tower assembly 4 by the 61840): the underside of its 450 x 450 base plate, the window
  // centre and the centres of its two openings towards the box (D120 supply, D110 return,
  // measured on the model). It stands with the base plate on its levelling nuts 40 mm over the
  // ground (anchor.tower.gap; user 2026-12-10: no plinth under it, rods with locked nuts).
  // hoodR: the rain hood's farthest vertex from the axis, the farthest point of the turning head.
  const mi = { floor: 218.7, lens: 1056.7, supplyY: 735, returnY: 309, plate: 450, headR: 209.5, hoodR: 292.5, tubeR: 184 };
  // Anchoring (user 2026-12-10): threaded rods, two nuts locked against each other under and over
  // each base plate. The nuts under it level the plate and hold it off the ground by the gap,
  // which is grouted: the tower's base plate on M20 rods in its four D24 corner holes (gap 40), the
  // base frame's foot plates on M12 rods (gap 30).
  const anchor = {
    tower: { rod: 20, nutH: 16, nutAF: 30, washer: 3, gap: 40, holes: [[188, 188], [-188, 188], [188, -188], [-188, -188]] },
    frame: { rod: 12, nutH: 10, nutAF: 19, washer: 2.5, gap: 30, plate: 140, plateT: 10, pitch: 100 }
  };
  const lensHeight = Math.round((mi.lens - mi.floor + anchor.tower.gap) * 10) / 10;
  const miY = (y) => Math.round((y - mi.floor + anchor.tower.gap) * 10) / 10;

  // Box: Schneider Spacial S3D NSYS3D8640P, 800 x 600 x 400 (H x W x D), its bottom on the base
  // frame at the reserve height (flood gap, IP66 is not immersion-proof).
  // shellOut: outer radius of the stationary main tube (374 x 2.0, tower assembly 4,
  // tower-params.js).
  const tower = { shellOut: 187, axis: [0, 0] };
  const box = { gap: 200, base: reserve, w: 600, h: 800, d: 400 };
  box.z0 = tower.shellOut + box.gap;
  box.z1 = box.z0 + box.w;
  box.y1 = box.base + box.h;

  // Climate unit -EC1, Seifert 570801201 (OC 5708-230V, datasheet and cut-out drawing 2026-12-10),
  // outside on the far wall (enclosure x = 0): 830 x 304 x 270 mm (H x W x D), its edge zEnc
  // from the back wall (centred on the flat 377 mm of the S3D side panel). Its intake must sit as
  // high as it can (manual), so its top stays `top` under the box top; the 800 mm wall is shorter
  // than the unit, so it hangs below the box bottom on the cradle (ac.bottom < 0). Cut-outs from
  // the drawing, heights from the unit bottom: the return intake 265 x 180 at 618-798, the cold
  // outlet 265 x 160 at 408-568, both centred in its width; the lower 408 mm has no opening.
  const ac = { h: 830, w: 304, d: 270, top: 10, zEnc: 36, cut: { w: 265, ret: [618, 798], cold: [408, 568] } };
  ac.bottom = box.h - ac.top - ac.h;

  // Hose (cold supply) and return (air only): box stub height and its site X (0 = the middle of
  // the box depth, the tower axis plane), tower stub height (on the axis plane), sizes. The loop
  // is sized as a whole for 120 m3/h (user 2026-12-14; Calc/airflow-2026-12-14/optimize.js): a
  // DN 125 supply (D127 x 2.5 stub in a D147 opening, as high as the head skirt lets it) and a
  // DN 100 return (D102 x 2.5 stub in a D122 opening) straight out of the motor space, so the
  // air sweeps the whole tower from the top down (user: the return from the motor space, the
  // level runs given up). The warm return stays under the cold supply all the way, at the tower
  // and at the box (DECISIONS box-stub-order), and the two runs never cross; the return rises
  // from the tower to the box. Inside, the evolved ducts take the curtain air up to the manifold,
  // the rest goes into the annulus (fittings/stubs.js holds the same stubs in the chain frame).
  // The box hose stub's axis stands 80 mm from the box mid depth towards the door (x), so the
  // booster stack and the suction path pass in front of the plate; the hose takes the 80 mm in a
  // flat S. The box hose stub is a PPS bulkhead: coarse M130 x 4 thread through a D131 hole,
  // flange outside on an EPDM gasket, a round PPS nut inside that clamps the booster seat against
  // the bare wall.
  const ports = {
    hose: {
      id: 125, od: 155, stubIn: 61, stubOut: 63.5, flange: 82, boxY: 580, x: 80, towerY: miY(mi.supplyY),
      tower: { stubIn: 61, stubOut: 63.5, end: 210, hole: 73.5 },
      bulkhead: { thread: 'M130 x 4', hole: 131, flangeD: 170, flangeT: 6, nutD: 150, nutT: 14, material: 'PPS' }
    },
    // The return carries air only (DN 100, 130 mm over its insulation); the cables to the tower
    // run in their own conduit to the cable entry at phi 85 (tower-loop.js).
    conduit: { id: 100, od: 130, stubIn: 48.5, stubOut: 51, flange: 66, boxY: 430, x: 0, towerY: miY(mi.returnY), tower: { stubIn: 48.5, stubOut: 51, end: 210, hole: 61 } }
  };
  // Stub ends: 30 mm out of the box wall; at the tower each port's own stub end.
  const stubs = { box: box.z0 - 30, tower: { hose: ports.hose.tower.end, conduit: ports.conduit.tower.end } };

  // The flexible run between the stubs (S shape, through these control points), from the box
  // end's X to the tower axis plane.
  function run(key) {
    const p = ports[key];
    const zb = stubs.box;
    const zt = stubs.tower[key];
    const xb = p.x || 0;
    const rise = Math.sign(p.towerY - p.boxY);
    return [[xb, p.boxY, zb], [xb, p.boxY + 6 * rise, zb - 30], [xb / 2, (p.boxY + p.towerY) / 2, (zb + zt) / 2], [0, p.towerY - 6 * rise, zt + 30], [0, p.towerY, zt]];
  }

  // Air in the box (user 2026-11-23): the climate unit blows freely into the box; the booster fan
  // -GQ1 sits against the hose stub and draws through a 110 x 70 mm duct on the hose axis whose
  // mouth faces the unit's cold outlet with an open gap, not sealed to the unit: 80 mm from the
  // bare wall, 60 mm from the face of the 20 mm lining (cabinet.js DUCT_MOUTH). The hose axis
  // (enclosure 500) sits at the top of the unit's outlet (368-528), so the duct's mouth end
  // turns down in a riser (riser.d across the box, riser.w along the depth, set riser.back
  // towards the door) whose open face looks at the whole outlet.
  const duct = { w: 110, h: 70, gap: 80, riser: { d: 70, w: 100, back: 10 } };
  const booster = { d: 110, l: 62 };

  // Site point of an enclosure-frame position and the drawing coordinates cabinet.js uses
  // (y down from the box top, z from the back wall).
  const encY = (siteY) => box.h - (siteY - box.base);
  const encZ = (siteX) => siteX + box.d / 2;

  return {
    reserve, anchor, lensHeight, mi, tower, box, ac, ports, stubs, run, duct, booster, encY, encZ,
    frame: { rotY: -90, offset: [box.z1, -box.base, box.d / 2] }
  };
})();
