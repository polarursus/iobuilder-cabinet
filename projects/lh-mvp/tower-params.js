window.Wiring = window.Wiring || {};

// Main dimensions of the MVP camera tower sketch (mm, site frame of site.js), after the tower
// sketch of 2026-11-23 (LH/Engineering/MVP/Tower/src/tower-params.js) with the user decisions of
// 2026-11-23 and 2026-11-24: stationary body with a rotating head, +-90 deg of travel, the optical
// axis at the window at site.lensHeight, nothing open or electrical below site.reserve; no
// service door: the tower is a stack of bought steel tubes slid on from above, the head tube
// hanging over the body tube as a skirt; the camera tube (D204, D200 journal) and its 61840
// bearing are given and everything else is as narrow as they allow.
// The PoC drive and optics stand where the PoC model has them, lifted 375 mm (chainLift); the
// heights that follow the drive chain move with dz when the lens height changes.
Wiring.towerParams = (function () {
  'use strict';

  const S = Wiring.site;
  // Sheet parts (decks, floors, lids) and the 19 mm K-Flex ST lining glued inside every tube.
  const sheet = 2;
  const insul = 19;
  // Lens height of the PoC chain as converted (window centre 1095 mm); dz moves the chain.
  const chainLens = 1095;
  const dz = S.lensHeight - chainLens;
  const up = (y) => y + dz;
  // A bought round tube: outside diameter and wall; rIn, rOut and the lining face lin.
  const steelTube = (od, wall) => ({ od, wall, rOut: od / 2, rIn: od / 2 - wall, lin: od / 2 - wall - insul });
  // Radial gap between the rotating skirt and the body tube where the aluminium skirt ring closes it.
  const gap = 8;

  // Body: one stationary steel tube 355.6 x 4.0, white powder coat, screwed to the plinth lugs;
  // it carries the hose and conduit stubs and comes off after the head. Its lining face (r 154.8)
  // leaves r 150 for the inner frame against the tube's tolerance. Head: thin steel tube
  // 406.4 x 2.0 (steel on steel keeps the skirt gap over temperature), white powder coat, over the
  // body; an aluminium ring in the skirt bottom closes the 23.4 mm between them to the 8 mm gap and holds
  // the thin tube round there.
  const body = Object.assign(steelTube(355.6, 4.0), { y0: 20, y1: up(881), screwY: 60, frameR: 150 });
  const headTube = steelTube(406.4, 2.0);

  const P = {
    sheet, insul, gap, dz, chainLift: 375 + dz,
    plinth: { plate: 520, plateT: 12, top: 100, lugs: { n: 6, phi0: 30, w: 40, t: 4, r: body.rIn } },
    // shell: the lining face and the outside of the body, read by the port stubs.
    shell: { rIn: body.lin, rOut: body.rOut, y0: body.y0, y1: body.y1 },
    body,
    screws: { n: 6, phi0: 30, d: 6 },
    floorTop: 134,
    // Top cap: a printed ring between the PoC platform (r 163.3) and the body tube, open over the
    // riser top, where the head floor arc slot takes the air in.
    topCap: { rIn: 165, rOut: body.rIn - 0.3, y0: up(851), y1: up(881), chIn: 166, chOut: 172.5, chBottom: up(853) },
    // Decks at the PoC plate heights: the bottom deck inside the frame radius, the top deck just
    // wide enough for the 61840 housing flange (r 152); the riser passes outside it.
    deck: { r: body.frameR, topR: 153, t: 10, bottomY: up(352.7), topY: up(840.7), bottomHole: 37.5, topHole: 114 },
    // Posts at +-70 deg, clear of the riser where it widens to +-60 deg under the top deck.
    posts: { r: 130, d: 16, phis: [70, -70, 135, -135] },
    ports: {
      supply: { y: S.ports.hose.towerY, rIn: S.ports.hose.stubIn, rStub: S.ports.hose.stubOut, rHoseOut: S.ports.hose.od / 2 },
      ret: { y: S.ports.conduit.towerY, rIn: S.ports.conduit.stubIn, rStub: S.ports.conduit.stubOut, rConduitOut: S.ports.conduit.od / 2 }
    },
    // Head: flat floor ring on the PoC platform with an aluminium rim ring; the head tube is screwed to
    // the rim and hangs over the body tube top as a skirt (skirtY0), a 3 mm aluminium ring on clips in its bottom;
    // the tube is cut at the roof slope, high over the window (phi 180), and a flat steel plate
    // is welded on as the lid; top, tubeTop and innerTop are the heights at the window edge.
    head: {
      floorY: up(885.7), floorT: 4, floorRin: 164, floorRout: headTube.rIn - 1, rimT: 9, rimTop: up(905),
      rIn: headTube.rIn, rOut: headTube.rOut, lin: headTube.lin, od: headTube.od, wall: headTube.wall, skirtY0: up(781),
      skirtRing: { rIn: body.rOut + gap, h: 3, clips: 5 },
      wallY0: up(889.7), innerTop: up(1225), tubeTop: up(1257), top: up(1259), lidT: 2, screwY: up(897),
      roof: { deg: 7, phi: 180 }
    },
    // Window recessed into the head tube: nothing on the rotating head stands out of the tube
    // (unfenced operation). The pocket (pocketHalf, aluminium plates) runs from the tube surface back
    // to the bezel plane frameZ0, set so the frame corners stay inside the tube; its top wall is
    // the rain hood, its sill drains outwards. The pane is a 6.6 x 6.6 in square camera filter
    // glass (user 2026-11-23) held by a 4 mm bezel lip per side.
    win: null,
    // Metal tube (replaces the printed PoC tube): a bought 204 x 2.0 stainless tube, bore D200,
    // at least the D187 bore that carries the camera stack in the PoC, up to the journal step at
    // Y 839; there a turned steel journal ring (D200, bore D172: the stack goes in from below
    // through it) runs on through the 61840 inner ring into the platform up to the tube top.
    // From the PoC tube: its top, the journal step, its base disc (12 mm, D11 centre hole, on the
    // spacer over the gearbox output) and its arched cut-outs, two rows of five.
    // An opening is a radial cut w wide across (mm) with semicircular ends of radius w / 2.
    tube: {
      rOut: 102, wall: 2, y0: up(400.7), y1: up(883.7), base: 12, hole: 11,
      journal: { y0: up(839), rOut: 100, rIn: 86 },
      arches: {
        rows: [[up(437), up(621)], [up(647), up(831)]],
        openings: [{ phi: 0, w: 69.4 }, { phi: 68.9, w: 105.3 }, { phi: 142.9, w: 105.3 }, { phi: 217, w: 105.3 }, { phi: 291.1, w: 105.3 }],
        step: 4
      }
    },
    // Travel +-90 deg (user 2026-11-23).
    travel: 90,
    // Working sector of the camera: 180 deg centred on home, facing away from the box.
    sector: 180,
    // Cable loop under the tube's base disc, between the bottom deck and the disc: a flat spiral
    // band of one turn from an aluminium hub on the disc (r loop.rIn) to an aluminium post on the bottom deck
    // (r loop.rOut, fixedPhi); the cables go down through the deck beside the post.
    loop: { y: up(381), h: 26, rIn: 48, rOut: 92, turns: 1, fixedPhi: -38 },
    // Cam at the back of the tube at home; the switches 5 deg beyond each end of travel, at the
    // sides, clear of the riser (phi 0) and the posts.
    limits: { camPhi: 180, over: 5 },
    // Supply riser (blue ASA, printed in parts): from just under the supply port up the annulus
    // beside the rotating tube (40 deg wide), widening under the top deck to 120 deg and stepping
    // out in two steps past the top deck and the 61840 housing into the opening of the top cap
    // under the head floor slot; every joint passes at least the top segment's cross-section.
    // rIn / rOut / half / y0 / y1 describe the top segment (the transfer into the head); segments
    // lists the whole duct from below.
    riser: null,
    // Air-curtain feed: an arc slot in the head floor over the top cap opening, centred on the
    // back of the head and 300 deg long, so it lies over the riser top at every head angle of the
    // +-90 deg travel; above it a ring plenum on the head floor takes the air round to the front,
    // where a riser box feeds the nozzle under the clear aperture; holes in the plenum top at the
    // back let the rest of the flow into the head (bypass). Head frame: phi 0 is the back of the
    // head, 180 the window.
    feed: {
      floorSlot: { rIn: 166, rOut: 172.5, phi: [-150, 300], spokes: [-120, -60, 0, 60, 120], spokeW: 10 },
      ring: { rIn: 160, rOut: 180, h: 95, t: 2 },
      bypass: { phi: [-40, 80], holes: 26, d: 8 },
      rise: null,
      slotT: 8, nozzleH: 14
    },
    // Bonding (EMC, user 2026-11-23): braids across the head's screwed joint, a braid from the
    // head inside the rotating tube and along the cable loop to a 6 mm2 bond point at the tower
    // base for the conductor to the cabinet.
    bond: { headJoints: [60, 300], point: { phi: -22, y: 255 }, braidR: 3, tubeR: 93, loopDy: 8, headPhi: -100 },
    // Lowest point of the drive chain: the A6M60 motor hangs below the gearbox.
    motorBottom: up(202.5)
  };

  const lowY = S.ports.hose.towerY - 50;
  P.riser = {
    rIn: 155, rOut: 172, half: 60, y0: lowY, y1: up(853),
    segments: [
      { rIn: 108, rOut: 150, half: 20, y0: lowY, y1: up(740) },
      { rIn: 108, rOut: 172, half: 60, y0: up(740), y1: up(790) },
      { rIn: 130, rOut: 172, half: 60, y0: up(790), y1: up(810) },
      { rIn: 155, rOut: 172, half: 60, y0: up(810), y1: up(853) }
    ]
  };

  // Window of a square pane of the side and thickness paneT (mm) at the lens height yc in a head
  // tube of outer radius rOut: clear aperture inside the 4 mm bezel lip, a 20 mm frame border,
  // the bezel plane where the frame corners stay 1 mm inside the tube, the pane's outer face
  // 14 mm behind it, the seat as deep as the pane plus 6 mm for the gaskets and the clamp, the
  // pocket 12 mm beyond the clear aperture, the insulated sleeve round the frame back.
  function winOf(yc, side, paneT, rOut) {
    const paneHalf = side / 2;
    const lip = 4;
    const clearHalf = paneHalf - lip;
    const frameHalf = paneHalf + 20;
    const frameZ0 = -Math.floor(Math.sqrt((rOut - 1) ** 2 - frameHalf ** 2) - 1);
    const seatZ = frameZ0 + 14;
    const frameZ1 = seatZ + paneT + 6;
    return {
      yc, side, lip, clearHalf, paneHalf, paneT, paneZ: seatZ,
      frameHalf, frameZ0, frameZ1, seatZ,
      sleeveIn: clearHalf + 2, sleeveOut: clearHalf + 22, sleeveZ0: frameZ1, sleeveZ1: frameZ1 + 30,
      cutY0: yc - frameHalf - 4, cutY1: yc + frameHalf + 2, cutHalf: frameHalf + 2, pocketHalf: clearHalf + 12
    };
  }
  // The PoC's pane (user 2026-11-25): NiSi 6.6 x 6.6 in Pure Clear cinema filter, 4 mm, uncoated.
  P.win = winOf(S.lensHeight, 6.6 * 25.4, 4, headTube.rOut);
  P.feed.rise = { half: 50, z0: P.win.frameZ1, z1: P.win.frameZ1 + 20 };

  // Polar point: phi from +Z towards +X, degrees.
  const at = (r, phi) => [r * Math.sin(phi * Math.PI / 180), r * Math.cos(phi * Math.PI / 180)];
  const circle = (cx, cz, r, n) => Array.from({ length: n || 32 }, (_, i) => {
    const a = (2 * Math.PI * i) / (n || 32);
    return [cx + r * Math.cos(a), cz + r * Math.sin(a)];
  });
  const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  // Half-angle (degrees) a port of radius r opens in a wall of radius R.
  const halfAngle = (r, R) => Math.asin(Math.min(1, r / R)) * 180 / Math.PI;

  return Object.assign(P, { at, circle, rect, halfAngle });
})();
