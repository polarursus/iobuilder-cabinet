window.Wiring = window.Wiring || {};

// Air loop of the unit, drawn just in front of the section plane (X = 4): climate unit outlet,
// cold-air duct in the box, hose, fan GQ1, riser, channel in the top cap, up through the arc slot
// of the head floor into the ring plenum, round it to the front, up the riser box and out of the
// flat nozzle across the pane (the bypass holes let the rest into the head at the back); back
// down the tube past lens and camera, out at the tube base into the motor space, through the
// conduit into the box and up to the unit intake.
// After Tower/src/annotations.js of the tower sketch (2026-11-23), heights from site.js.
Wiring.towerAir = (function () {
  'use strict';

  const S = Wiring.site;
  const P = Wiring.towerParams;
  const B = S.box;
  const A = S.ac;
  const X = 4;
  const dz = P.dz;
  const hY = S.ports.hose.boxY;
  const cY = S.ports.conduit.boxY;
  const sY = P.ports.supply.y;
  const rY = P.ports.ret.y;
  const yc = P.win.yc;
  const nozzleY = yc - P.win.clearHalf - 2 - P.feed.nozzleH / 2;
  const slotY = yc - P.win.clearHalf - 2;
  const ringR = (P.feed.ring.rIn + P.feed.ring.rOut) / 2;
  const ringY = P.head.wallY0 + P.feed.ring.h / 2;
  const paneIn = P.win.paneZ + P.win.paneT;
  // Return opening of the climate unit (placeholder, cabinet.js EC1-ret).
  const unitIn = B.base + A.bottom + A.h - 55;
  const unitZ = B.z1 + A.d / 2;

  const ring = Array.from({ length: 25 }, (_, i) => {
    const [x, z] = P.at(ringR, (180 * i) / 24);
    return [x, ringY, z];
  });
  return [
    { kind: 'supply', heads: [0.08, 0.32, 0.55, 0.8, 1], legs: [
      { pts: [[X, hY, unitZ], [X, hY, B.z1 + 16], [X, hY, B.z0 + 6]] },
      { curve: S.run('hose').map((p) => [X, p[1], p[2]]), samples: 10 },
      { pts: [[X, sY, 230], [X, sY, 178], [X, sY + 30, 178], [X, 600 + dz, 178], [X, 870 + dz, 178], [X, ringY - 10, 184], [X, ringY, ringR]] }
    ] },
    { kind: 'supply', thin: true, heads: [0.5, 1], legs: [{ pts: ring }] },
    { kind: 'supply', thin: true, heads: [1], legs: [{ pts: [[X, ringY + 20, ringR], [X, ringY + 60, ringR - 20]] }] },
    { kind: 'supply', heads: [0.25, 0.75, 1], legs: [{ pts: [[X, ringY, -ringR], [X, ringY + 40, -ringR + 6], [X, yc - P.win.frameHalf - 6, -162], [X, nozzleY, -162], [X, nozzleY, paneIn + 3], [X, slotY + 10, paneIn + 3], [X, yc + P.win.clearHalf, paneIn + 3]] }] },
    { kind: 'return', heads: [0.2, 0.45, 0.62, 0.8, 1], legs: [{ pts: [
      [X, yc + 92, -157], [X, yc + 80, -135], [X, 1080 + dz, -110], [X, 1000 + dz, -93], [X, 700 + dz, -93], [X, 470 + dz, -93], [X, 430 + dz, -130], [X, 420 + dz, -150],
      [X, 330 + dz, -150], [X, 260 + dz, -140], [X, rY - 15, -80], [X, rY - 18, 60], [X, rY - 8, 150], [X, rY, 186], [X, rY, 240]
    ] }] },
    { kind: 'return', heads: [0.6, 1], legs: [{ curve: S.run('conduit').map((p) => [X, p[1], p[2]]), samples: 10, reverse: true, dy: 12 }, { pts: [[X, cY + 12, B.z0 + 46]] }] },
    { kind: 'return', heads: [0.5, 1], legs: [{ pts: [[80, cY + 12, B.z0 + 56], [80, (cY + unitIn) / 2, B.z0 + 136], [80, unitIn - 10, B.z1 - 124], [40, unitIn, B.z1 + 16], [X, unitIn, B.z1 + 116]] }] },
    { kind: 'unit', thin: true, heads: [1], legs: [{ pts: [[X, unitIn, B.z1 + 126], [X, unitIn, B.z1 + 226], [X, hY, B.z1 + 226], [X, hY, B.z1 + 136]] }] }
  ];
})();
