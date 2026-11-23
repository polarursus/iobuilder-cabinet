window.Wiring = window.Wiring || {};

// Air loop of the unit, drawn just in front of the section plane (X = 4): climate unit outlet,
// cold-air duct in the box, hose, fan GQ1, riser, 360 deg channel in the top cap, head floor,
// plenum and flat nozzle across the pane; back down the tube past lens and camera, out at the
// tube base into the motor space, through the conduit into the box and up to the unit intake.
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
  const nozzleY = yc - P.win.sleeveIn + 4;
  // Return opening of the climate unit (placeholder, cabinet.js EC1-ret).
  const unitIn = B.base + A.bottom + A.h - 55;
  const unitZ = B.z1 + A.d / 2;

  const channel = Array.from({ length: 25 }, (_, i) => {
    const [x, z] = P.at(178, (180 * i) / 24);
    return [x, 872 + dz, z];
  });
  return [
    { kind: 'supply', heads: [0.08, 0.32, 0.55, 0.8, 1], legs: [
      { pts: [[X, hY, unitZ], [X, hY, B.z1 + 16], [X, hY, B.z0 + 6]] },
      { curve: S.run('hose').map((p) => [X, p[1], p[2]]), samples: 10 },
      { pts: [[X, sY, 230], [X, sY, 178], [X, sY + 30, 178], [X, 600 + dz, 178], [X, 870 + dz, 178]] }
    ] },
    { kind: 'supply', thin: true, heads: [0.5, 1], legs: [{ pts: channel }] },
    { kind: 'supply', heads: [0.25, 0.75, 1], legs: [{ pts: [[X, 872 + dz, -178], [X, 900 + dz, -170], [X, 905 + dz, -140], [X, 930 + dz, -128], [X, nozzleY - 8, -128], [X, nozzleY, -140], [X, nozzleY, -196], [X, nozzleY + 14, -203], [X, yc + 90, -203]] }] },
    { kind: 'return', heads: [0.2, 0.45, 0.62, 0.8, 1], legs: [{ pts: [
      [X, yc + 92, -185], [X, yc + 80, -150], [X, 1080 + dz, -110], [X, 1000 + dz, -93], [X, 700 + dz, -93], [X, 470 + dz, -93], [X, 430 + dz, -130], [X, 420 + dz, -150],
      [X, 330 + dz, -150], [X, 260 + dz, -140], [X, rY - 15, -80], [X, rY - 18, 60], [X, rY - 8, 150], [X, rY, 186], [X, rY, 240]
    ] }] },
    { kind: 'return', heads: [0.6, 1], legs: [{ curve: S.run('conduit').map((p) => [X, p[1], p[2]]), samples: 10, reverse: true, dy: 12 }, { pts: [[X, cY + 12, B.z0 + 46]] }] },
    { kind: 'return', heads: [0.5, 1], legs: [{ pts: [[80, cY + 12, B.z0 + 56], [80, (cY + unitIn) / 2, B.z0 + 136], [80, unitIn - 10, B.z1 - 124], [40, unitIn, B.z1 + 16], [X, unitIn, B.z1 + 116]] }] },
    { kind: 'unit', thin: true, heads: [1], legs: [{ pts: [[X, unitIn, B.z1 + 126], [X, unitIn, B.z1 + 226], [X, hY, B.z1 + 226], [X, hY, B.z1 + 136]] }] }
  ];
})();
