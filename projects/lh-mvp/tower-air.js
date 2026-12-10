window.Wiring = window.Wiring || {};

// Air loop of the unit, drawn just in front of the section plane (X = 4), along the air path of
// the user's tower assembly 4: climate unit outlet, cold-air duct in the box, hose, up into the
// tower's inlet stub, up the inline duct, the middle line and the Y branch on the box side of the
// main tube wall, round both ways in the ring channel to the window side, up the mirror line and
// across the pane; back down the rotating tube past lens and camera, out of its lower arched
// openings into the annulus, out of the return stub, through the conduit into the box and up to
// the unit intake. Heights from site.js and towerParams.
Wiring.towerAir = (function () {
  'use strict';

  const S = Wiring.site;
  const P = Wiring.towerParams;
  const B = S.box;
  const A = S.ac;
  const X = 4;
  const hY = S.ports.hose.boxY;
  const cY = S.ports.conduit.boxY;
  const sp = P.ports.supply;
  const rp = P.ports.ret;
  const D = P.duct;
  const yc = P.win.yc;
  const paneIn = P.win.paneZ + P.win.paneT;
  // Duct centres: the wall duct about 150 mm from the axis on the box side, the ring channel at
  // r 160, the mirror line about 150 mm from the axis on the window side.
  const wallZ = 150;
  const ringR = (D.ring.rIn + D.ring.rOut) / 2;
  const ringY = (D.ring.y0 + D.ring.y1) / 2;
  const mirrorZ = -150;
  // Intake and cold outlet of the climate unit (centres of its cut-outs, site.js ac.cut) and the
  // booster duct's riser in front of the outlet (cabinet.js cold-duct-riser).
  const mid = ([lo, hi]) => B.base + A.bottom + (lo + hi) / 2;
  const unitIn = mid(A.cut.ret);
  const unitOut = mid(A.cut.cold);
  const unitZ = B.z1 + A.d / 2;
  const riserZ = B.z1 - S.duct.gap - S.duct.riser.d / 2;

  const ring = (from, to) => Array.from({ length: 25 }, (_, i) => {
    const [x, z] = P.at(ringR, from + ((to - from) * i) / 24);
    return [x, ringY, z];
  });
  return [
    { kind: 'supply', heads: [0.08, 0.32, 0.55, 0.8, 1], legs: [
      { pts: [[X, unitOut, unitZ], [X, unitOut, B.z1 + 16], [X, unitOut, riserZ], [X, hY, riserZ], [X, hY, B.z0 + 6]] },
      { curve: S.run('hose').map((p) => [X, p[1], p[2]]), samples: 10 },
      { pts: [[X, sp.y, sp.end], [X, sp.y, wallZ + 10], [X, sp.y + 40, wallZ], [X, D.wall[1].y1 - 10, wallZ], [X, ringY, ringR]] }
    ] },
    { kind: 'supply', thin: true, heads: [0.5, 1], legs: [{ pts: ring(0, 180) }] },
    { kind: 'supply', thin: true, heads: [0.5, 1], legs: [{ pts: ring(0, -180) }] },
    { kind: 'supply', heads: [0.3, 0.7, 1], legs: [{ pts: [[X, ringY, -ringR], [X, D.mirrorLine.y0 + 20, mirrorZ], [X, D.mirrorLine.y1 - 10, mirrorZ], [X, yc - P.win.clearHalf, paneIn + 3], [X, yc + P.win.clearHalf, paneIn + 3]] }] },
    { kind: 'return', heads: [0.2, 0.45, 0.62, 0.8, 1], legs: [{ pts: [
      [X, yc + 92, paneIn + 10], [X, yc + 80, paneIn + 30], [X, yc - 30, -60], [X, 1000 + P.dz, 80], [X, 700 + P.dz, 90], [X, 520 + P.dz, 92],
      [X, rp.y + 20, 115], [X, rp.y, 140], [X, rp.y, P.shell.rIn], [X, rp.y, rp.end + 10]
    ] }] },
    { kind: 'return', heads: [0.6, 1], legs: [{ curve: S.run('conduit').map((p) => [X, p[1], p[2]]), samples: 10, reverse: true, dy: 12 }, { pts: [[X, cY + 12, B.z0 + 46]] }] },
    { kind: 'return', heads: [0.5, 1], legs: [{ pts: [[80, cY + 12, B.z0 + 56], [80, (cY + unitIn) / 2, B.z0 + 136], [80, unitIn - 10, B.z1 - 124], [40, unitIn, B.z1 + 16], [X, unitIn, B.z1 + 116]] }] },
    { kind: 'unit', thin: true, heads: [1], legs: [{ pts: [[X, unitIn, B.z1 + 126], [X, unitIn, B.z1 + 226], [X, unitOut, B.z1 + 226], [X, unitOut, B.z1 + 136]] }] }
  ];
})();
