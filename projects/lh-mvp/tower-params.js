window.Wiring = window.Wiring || {};

// Main dimensions of the MVP camera tower sketch (mm, site frame of site.js), after the tower
// sketch of 2026-11-23 (LH/Engineering/MVP/Tower/src/tower-params.js) with the user decisions of
// the same day: stationary shell with a rotating head, +-180 deg of travel, a metal tube, the
// optical axis at the window at site.lensHeight, nothing open or electrical below site.reserve.
// The PoC drive and optics stand where the PoC model has them, lifted 375 mm (chainLift); the
// heights that follow the drive chain move with dz when the lens height changes.
Wiring.towerParams = (function () {
  'use strict';

  const S = Wiring.site;
  const sheet = 2;
  const insul = 30;
  // Lens height of the PoC chain as converted (window centre 1095 mm); dz moves the chain.
  const chainLens = 1095;
  const dz = S.lensHeight - chainLens;
  const up = (y) => y + dz;
  const rIn = 190;
  const rOut = rIn + sheet + insul + sheet;

  const P = {
    sheet, insul, dz, chainLift: 375 + dz,
    plinth: { plate: 520, plateT: 12, ringR: 200, ringT: 6, top: 100 },
    shell: { rIn, rOut, y0: 100, y1: up(881) },
    floorTop: 134,
    topCap: { rIn: 166, y0: up(851), y1: up(881), chIn: 168, chOut: 188, chBottom: up(861) },
    // Service door, its sill above the reserve.
    door: { phiA: 48, phiB: 132, y0: Math.max(160, S.reserve + 10), y1: up(760) },
    // Decks at the PoC plate heights.
    deck: { r: 188, t: 10, bottomY: up(352.7), topY: up(840.7), bottomHole: 37.5, topHole: 114 },
    posts: { r: 172, d: 25, phis: [45, -45, 135, -135] },
    ports: {
      supply: { y: S.ports.hose.towerY, rIn: S.ports.hose.stubIn, rStub: S.ports.hose.stubOut, rHoseOut: S.ports.hose.od / 2 },
      ret: { y: S.ports.conduit.towerY, rIn: S.ports.conduit.stubIn, rStub: S.ports.conduit.stubOut, rConduitOut: S.ports.conduit.od / 2 }
    },
    head: { floorY: up(885.7), floorT: 4, floorRin: 166, floorRout: 230, wallY0: up(889.7), innerTop: up(1225), top: up(1259), skirtR: 228, skirtY0: up(836) },
    win: {
      yc: S.lensHeight, clearHalf: 90, paneHalf: 105, paneT: 8, paneZ: -214,
      frameHalf: 125, frameZ0: -228, frameZ1: -190, seatZ: -214,
      sleeveIn: 100, sleeveOut: 122, sleeveZ0: -190, sleeveZ1: -140,
      cutY0: up(966), cutY1: up(1222), cutHalf: 127,
      lip: { half: 145, y: up(1224), t: 4, z0: -292, drip: 18 }
    },
    // Metal tube (replaces the printed PoC tube): aluminium assumed, the PoC tube's outside and
    // height, wall and base disc thickness assumed.
    tube: { rOut: 111.5, wall: 3, y0: up(383.3), y1: up(883.7), base: 6 },
    // Travel +-180 deg: the cable loop takes a full turn plus margin; the limit switches sit
    // side by side opposite the cam's home position.
    travel: 180,
    loop: { y: up(700), rIn: 118, rOut: 155, turns: 1.5, fixedPhi: -38 },
    limits: { camPhi: -70, gap: 8 },
    // Supply riser from just under the supply port into the top cap channel.
    riser: { rIn: 168, rOut: 188, half: 18, y0: S.ports.hose.towerY - 50, y1: up(861) },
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
