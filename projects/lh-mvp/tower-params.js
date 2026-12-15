window.Wiring = window.Wiring || {};

// Main dimensions of the MVP camera tower (mm, site frame of site.js). The tube sizes, heights,
// joints and the air path are the user's tower assembly 4 (LHP_ASSY_4_261208, 2026-12-08,
// cad/TOWER_LHP-ASSY4, placed 356 mm up where its copy of the PoC drive meets the drawn one): a
// stationary main tube with a closed bottom on a base, a rotating top cover hanging over it as a
// skirt, the supply duct up the inside of the main tube wall into a ring channel under the
// rotating head and a duct up to the window. Kept from the earlier sketch (user decisions of
// 2026-11-23 to 2026-12-08): +-90 deg of travel, the optical axis at the window at
// site.lensHeight, nothing open or electrical below site.reserve, the 6.6 in NiSi pane in its
// recessed metal frame, the rotating metal tube (D204, D200 journal) on the 61840, and the
// 19 mm lining wherever no duct lies against the wall.
// The PoC drive and optics stand where the PoC model has them, lifted 375 mm (chainLift); the
// heights that follow the drive chain move with dz when the lens height changes.
Wiring.towerParams = (function () {
  'use strict';

  const S = Wiring.site;
  // Sheet parts (decks, floors, lids) and the 19 mm Kaiflex KKplus s1 lining (EN 13501-1 B-s1,d0) glued inside the tubes.
  const sheet = 2;
  const insul = 19;
  // Lens height of the drive chain as converted: the window centre of the new tower (MI 24678,
  // 1071.7 mm) in the frame it shares with assembly 4 (same 61840 and main tube bottom). dz moves
  // the chain and every part converted in that frame (the new tower, the assembly 4 parts, the
  // scans) down onto the ground with the new tower's base plate.
  const chainLens = S.mi.lens;
  const dz = Math.round((S.lensHeight - chainLens) * 10) / 10;
  const up = (y) => y + dz;
  // A round tube: outside diameter and wall; rIn, rOut and the lining face lin.
  const steelTube = (od, wall) => ({ od, wall, rOut: od / 2, rIn: od / 2 - wall, lin: od / 2 - wall - insul });
  // Radial gap between the top cover's skirt ring and the main tube: assembly 4 draws the ring
  // on the main tube (no gap); the running clearance is open.
  const gap = 0;

  // Main tube (assembly 4): 374 x 2.0, Y 243.7..851.7, closed 2 mm bottom; it carries the supply
  // inlet and the return stub towards the box. Base ("talp", user 2026-12-08: added for now): a
  // bought steel tube 355.6 x 4.0 on the plinth plate, angle lugs at both ends; the main tube's
  // bottom stands on it, screwed down into the upper lugs (placeholder).
  const body = Object.assign(steelTube(374, 2.0), { y0: up(243.7), y1: up(851.7), bottomT: 2, frameR: 150 });
  // The base tube ends under the new tower's base plate (Y 218.7).
  const base = Object.assign(steelTube(355.6, 4.0), { y0: 12, y1: 218.7 });
  // Top cover (assembly 4): 404 x 2.0 from Y 799.9 over the main tube top, a 5 mm ring in its
  // bottom (r 187..200) on the main tube, the roof cut at 21.7 deg, high over the window.
  const headTube = steelTube(404, 2.0);

  const P = {
    sheet, insul, gap, dz, chainLift: 375 + dz,
    plinth: { plate: 520, plateT: 12, top: body.y0, base, lugs: { n: 6, phi0: 30, w: 40, t: 4, r: base.rIn, h: 40 } },
    // shell: the lining face and the outside of the main tube, read by the port stubs.
    shell: { rIn: body.lin, rOut: body.rOut, y0: body.y0, y1: body.y1 },
    body,
    screws: { n: 6, phi0: 30, d: 6 },
    // Top of the lining on the main tube's closed bottom.
    floorTop: body.y0 + body.bottomT + insul,
    // Top base (assembly 4, stationary): the plate in the main tube top that carries the 61840
    // housing and the ring channel; replaces the top deck.
    topBase: { y0: up(841.7), y1: up(851.7), rOut: 185 },
    // Bottom deck at the PoC plate height (gearbox mount, to redo with the drive); the posts run
    // from the floor lining to the top base.
    deck: { r: body.frameR, t: 10, bottomY: up(352.7), topY: up(841.7), bottomHole: 37.5 },
    // Posts at +-70 and +-135 deg, clear of the supply duct on the box side.
    posts: { r: 130, d: 16, phis: [70, -70, 135, -135] },
    // Tower ends of the hose and the conduit (assembly 4): the supply inlet stub D100 x 2 of the
    // inline duct, 25.2 mm out of the main tube; the return stub D80 x 2 of the main tube, 13 mm
    // out, open into the motor space.
    ports: {
      supply: { y: S.ports.hose.towerY, rIn: S.ports.hose.tower.stubIn, rStub: S.ports.hose.tower.stubOut, end: S.ports.hose.tower.end },
      ret: { y: S.ports.conduit.towerY, rIn: S.ports.conduit.tower.stubIn, rStub: S.ports.conduit.tower.stubOut, end: S.ports.conduit.tower.end, inner: 165 }
    },
    // Supply duct of assembly 4 (blue ASA prints, cad/TOWER_LHP-ASSY4): the inline duct from the
    // inlet stub up the box side of the main tube wall, the middle line, the Y branch splitting
    // it in two up to the top base, the ring channel (top pipe line, r 135..185) on the top base
    // round to the window side, and the mirror line (rotating) up to the window. Where the duct
    // lies against a wall (half-angle about phi 0 on the box side, or about the window in the
    // head) the lining is cut: the inline and the middle line are 179 mm across, the Y branch
    // 243 mm, the mirror line 275 mm.
    duct: {
      wall: [{ y0: up(510.7), y1: up(776.7), phi: 30 }, { y0: up(776.7), y1: up(851.7), phi: 42 }],
      ring: { rIn: 135, rOut: 185, y0: up(851.7), y1: up(889.7) },
      mirrorLine: { y0: up(889.7), y1: up(1044.4), phi: 50 }
    },
    // Head: the top cover hangs over the main tube top as a skirt with its ring on the main tube;
    // a floor ring (placeholder: assembly 4 draws no carrier for the cover) on the top holder
    // above the ring channel, cut at the window side for the mirror line, carries the cover on an
    // aluminium rim ring; a flat lid on the sloped cut. top, tubeTop and innerTop are the heights
    // at the window edge.
    head: {
      floorY: up(889.7), floorT: 4, floorRin: 140, floorRout: headTube.rIn - 1, rimT: 9, rimTop: up(913.7),
      rIn: headTube.rIn, rOut: headTube.rOut, lin: headTube.lin, od: headTube.od, wall: headTube.wall, skirtY0: up(799.9),
      skirtRing: { rIn: 187, h: 5 },
      wallY0: up(893.7), innerTop: up(1302.7 - 10), tubeTop: up(1302.7), top: up(1304.7), lidT: 2, screwY: up(903.7),
      // The roof lining is 10 mm: the mirror's back edge stands 11 mm under the 2 mm roof.
      roofInsul: 10,
      roof: { deg: 21.67, phi: 180 }
    },
    // Window recessed into the top cover: nothing on the rotating head stands out of the tube
    // (unfenced operation). The pocket (pocketHalf, aluminium plates) runs from the tube surface back
    // to the bezel plane frameZ0, set so the frame corners stay inside the tube; its top wall is
    // the rain hood, its sill drains outwards. The pane is a 6.6 x 6.6 in square camera filter
    // glass (user 2026-11-23, NiSi, 2026-12-08: assembly 4's 6 in filter tray is not taken)
    // held by a 4 mm bezel lip per side.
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
    // sides, clear of the supply duct (phi 0) and the posts.
    limits: { camPhi: 180, over: 5 },
    // Bonding (EMC, user 2026-11-23): braids across the head's screwed joint, a braid from the
    // head inside the rotating tube and along the cable loop to a 6 mm2 bond point at the tower
    // base for the conductor to the cabinet.
    bond: { headJoints: [60, 300], point: { phi: -22, y: up(275) }, braidR: 3, tubeR: 93, loopDy: 8, headPhi: -100 },
    // Lowest point of the drive chain: the A6M60 motor hangs below the gearbox (PoC drive; it
    // reaches below the main tube's bottom until the drive is redone).
    motorBottom: up(202.5)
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
  // Front pane: NiSi Cinema 6.6 x 6.6 in explosion-proof protector filter NIC-66-EXP (user
  // 2026-12-15); 4 mm is the plain filter's thickness, the one with the film is to confirm.
  P.win = winOf(S.lensHeight, 6.6 * 25.4, 4, headTube.rOut);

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
