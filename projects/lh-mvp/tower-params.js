window.Wiring = window.Wiring || {};

// Main dimensions of the MVP camera tower sketch (mm, site frame of site.js), after the tower
// sketch of 2026-11-23 (LH/Engineering/MVP/Tower/src/tower-params.js) with the user decisions of
// the same day: stationary shell with a rotating head, +-90 deg of travel, metal, the optical
// axis at the window at site.lensHeight, nothing open or electrical below site.reserve; no
// service door: the tower is a stack of metal tubes slid on from above, each upper tube over the
// lower one, the head tube hanging over the shell tube as a skirt.
// The PoC drive and optics stand where the PoC model has them, lifted 375 mm (chainLift); the
// heights that follow the drive chain move with dz when the lens height changes.
Wiring.towerParams = (function () {
  'use strict';

  const S = Wiring.site;
  // Tube wall (aluminium assumed) and the closed-cell foam lining glued inside every tube.
  const sheet = 2;
  const insul = 32;
  // Lens height of the PoC chain as converted (window centre 1095 mm); dz moves the chain.
  const chainLens = 1095;
  const dz = S.lensHeight - chainLens;
  const up = (y) => y + dz;
  // Clear radius inside the lining at the decks, radial fit of a screwed overlap (EPDM band in
  // it) and the radial gap between the rotating skirt and the shell tube.
  const clear = 190;
  const fit = 2;
  const gap = 8;
  const tube = (rIn) => ({ rIn, rOut: rIn + sheet, lin: rIn - insul });
  // Window of a square pane of the side (mm) at the lens height yc: clear aperture inside the
  // 4 mm bezel lip, a 20 mm frame border, the pocket 12 mm beyond the clear aperture (the beam
  // widens about 1 mm to the tube skin), the insulated sleeve just inside the pane edge.
  function winOf(yc, side) {
    const paneHalf = side / 2;
    const lip = 4;
    const clearHalf = paneHalf - lip;
    const frameHalf = paneHalf + 20;
    return {
      yc, side, lip, clearHalf, paneHalf, paneT: 8, paneZ: -186,
      frameHalf, frameZ0: -200, frameZ1: -172, seatZ: -186,
      sleeveIn: clearHalf + 2, sleeveOut: clearHalf + 22, sleeveZ0: -172, sleeveZ1: -122,
      cutY0: yc - frameHalf - 4, cutY1: yc + frameHalf + 2, cutHalf: frameHalf + 2, pocketHalf: clearHalf + 12
    };
  }

  // Base tube: fixed on the plinth spigot, carries the hose and conduit stubs. Shell tube: slid
  // over the base tube top, removable after the head. Head tube: rotating, over the shell tube.
  const base = Object.assign(tube(clear + insul), { y0: 20, y1: 470, screwY: 60 });
  const shellTube = Object.assign(tube(base.rOut + fit), { y0: 410, y1: up(881), screwY: 440 });
  const headTube = tube(shellTube.rOut + gap);
  const rIn = clear;
  const rOut = base.rOut;

  const P = {
    sheet, insul, fit, gap, dz, chainLift: 375 + dz,
    plinth: { plate: 520, plateT: 12, ringR: base.rIn - fit, ringT: 3, top: 100 },
    // shell: the clear inside and the outside at the ports (base tube), read by the port stubs.
    shell: { rIn, rOut, y0: base.y0, y1: shellTube.y1 },
    base, shellTube,
    screws: { n: 6, phi0: 30, d: 6 },
    floorTop: 134,
    // The 360 deg channel uses the whole top cap: 23 mm wide, 28 mm deep (a 2 mm floor and an
    // outer wall of 2 mm); the platform inside and the shell lining outside leave no more.
    topCap: { rIn: 166, rOut: shellTube.lin - 1, y0: up(851), y1: up(881), chIn: 168, chOut: shellTube.lin - 3, chBottom: up(853) },
    // Decks at the PoC plate heights.
    deck: { r: 188, t: 10, bottomY: up(352.7), topY: up(840.7), bottomHole: 37.5, topHole: 114 },
    posts: { r: 172, d: 25, phis: [45, -45, 135, -135] },
    ports: {
      supply: { y: S.ports.hose.towerY, rIn: S.ports.hose.stubIn, rStub: S.ports.hose.stubOut, rHoseOut: S.ports.hose.od / 2 },
      ret: { y: S.ports.conduit.towerY, rIn: S.ports.conduit.stubIn, rStub: S.ports.conduit.stubOut, rConduitOut: S.ports.conduit.od / 2 }
    },
    // Head: floor ring with an upturned rim on the PoC platform; the head tube is screwed to the
    // rim and hangs over the shell tube top as a skirt (skirtY0); a lid is pressed on its top.
    // The tube is cut at the roof slope, high over the window (phi 180), so rain runs off at the
    // back; top, tubeTop, lidRim and innerTop are the heights at the window edge of the lid.
    head: {
      floorY: up(885.7), floorT: 4, floorRin: 166, floorRout: headTube.rIn - 1, rimT: 2, rimTop: up(905),
      rIn: headTube.rIn, rOut: headTube.rOut, lin: headTube.lin, skirtY0: up(781),
      wallY0: up(889.7), innerTop: up(1225), tubeTop: up(1257), top: up(1259), lidRim: up(1239), screwY: up(897),
      roof: { deg: 7, phi: 180 }
    },
    // Window recessed into the head tube: nothing on the rotating head stands out of the tube
    // (unfenced operation). The pocket (pocketHalf) runs from the tube surface back to the
    // bezel plane frameZ0; its top wall is the rain hood, its sill drains outwards.
    // The pane is a 6.6 x 6.6 in square camera filter glass (user 2026-11-23) held by a 4 mm
    // bezel lip per side; frame, pocket, sleeve and the lining cut follow its size.
    win: winOf(S.lensHeight, 6.6 * 25.4),
    // Metal tube in one piece (replaces the printed PoC tube): aluminium assumed, 3 mm wall.
    // Outside D200, the bore of the 61840 bearing: the PoC tube runs D203 and steps to a D200
    // journal from Y 839 through the bearing's inner ring (Y 842.7..866.7) into the platform.
    // From the PoC tube (2026-10-12 export, poc-tube meshes): its top, its base disc (12 mm,
    // D11 centre hole, on the spacer over the gearbox output) and its arched cut-outs, two rows
    // of five; the joint between the printed halves and its flange are not taken. An opening is
    // a radial cut w wide across (mm) with semicircular ends of radius w / 2; phi of its middle.
    tube: {
      rOut: 100, wall: 3, y0: up(400.7), y1: up(883.7), base: 12, hole: 11,
      arches: {
        rows: [[up(437), up(621)], [up(647), up(831)]],
        openings: [{ phi: 0, w: 69.4 }, { phi: 68.9, w: 105.3 }, { phi: 142.9, w: 105.3 }, { phi: 217, w: 105.3 }, { phi: 291.1, w: 105.3 }],
        step: 4
      }
    },
    // Travel +-90 deg (user 2026-11-23): the cable loop takes a full turn, plenty for half a
    // turn of travel; the limit switches trip 5 deg beyond each end of travel.
    travel: 90,
    // Working sector of the camera: 180 deg centred on home, facing away from the box (user
    // 2026-11-23); the sight display and the Motion sweep cover it.
    sector: 180,
    loop: { y: up(700), rIn: 118, rOut: 155, turns: 1, fixedPhi: -38 },
    limits: { camPhi: -70, over: 5 },
    // Supply riser from just under the supply port into the top cap channel, 56 deg wide.
    riser: { rIn: 168, rOut: 188, half: 28, y0: S.ports.hose.towerY - 50, y1: up(853) },
    // Air-curtain feed (2026-11-23, sized for a 92 mm high-pressure booster): an arc slot in the
    // head floor over the channel, centred on the back of the head and 200 deg long, so it lies
    // over the riser top at every head angle of the +-90 deg travel (about 2000 mm2 over the
    // riser); above it a ring plenum on the head floor along the lining takes the air round to
    // the front, where a riser box feeds the nozzle under the clear aperture; holes in the
    // plenum top at the back let the rest of the flow into the head (bypass). Head frame: phi 0
    // is the back of the head, 180 the window.
    feed: {
      floorSlot: { rIn: 179, rOut: 190, phi: [-100, 200], spokes: [-75, -25, 25, 75], spokeW: 10 },
      ring: { rIn: 178, rOut: 203, h: 80, t: 2 },
      bypass: { phi: [-40, 80], holes: 26, d: 8 },
      rise: { half: 50, z0: -172, z1: -152 },
      slotT: 8, nozzleH: 14
    },
    // Bonding (EMC, user 2026-11-23): braids across the screwed joints of the tubes, a braid from
    // the head along the cable loop to a 6 mm2 bond point at the tower base for the conductor
    // to the cabinet.
    bond: { joints: [120, 240], headJoints: [60, 300], point: { phi: -22, y: 255 }, braidR: 3, wallR: 160, tubeR: 104, loopDy: 12, headPhi: -100 },
    // Lowest point of the drive chain: the A6M60 motor hangs below the gearbox.
    motorBottom: up(202.5)
  };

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
