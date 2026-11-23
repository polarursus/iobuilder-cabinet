window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Sight line of the camera at the lens height and the sector of the +-180 deg turn that the
// box, its sun shield, the climate unit or the outside probe block. An obstacle blocks where it
// reaches into the lens's vertical field (half angle from the 24 mm sensor height and the 600 mm
// focal length) over its distance from the window; its angular width grows by the horizontal half
// field. Angles: phi from +Z towards +X (site frame); head angle = phi - 180 (0 = home).
Wiring.towerSight = (function () {
  'use strict';

  const S = Wiring.site;
  const P = Wiring.towerParams;
  const B = S.box;
  const A = S.ac;
  const hx = B.d / 2;
  const lens = S.lensHeight;
  const focal = 600;
  const halfV = Math.atan(12 / focal) * 180 / Math.PI;
  const halfH = Math.atan(18 / focal) * 180 / Math.PI;
  const winR = -P.win.paneZ;
  const deg = (r) => r * 180 / Math.PI;

  const acZ1 = B.z1 + A.d;
  const cx = A.zEnc + A.w / 2 - B.d / 2;
  const rect = (label, x0, x1, z0, z1, top) => ({ label, top, pts: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] });
  const obstacles = [
    rect('box', -hx, hx, B.z0, B.z1, B.y1),
    rect('sun shield roof', -hx - 92, hx + 92, B.z0 - 92, acZ1 + 50, B.y1 + 42),
    rect('sun shield, tower side', -hx - 42, hx, B.z0 - 42, B.z0 - 40, B.y1),
    rect('sun shield, back', -hx - 42, -hx - 40, B.z0, B.z1, B.y1),
    rect('climate unit', cx - A.w / 2, cx + A.w / 2, B.z1, acZ1, B.base + A.bottom + A.h),
    rect('outside probe shield', -hx - 160, -hx - 40, B.z0 - 14, B.z0 + 106, S.lensHeight - 150)
  ];

  const results = obstacles.map((o) => {
    const near = Math.min(...o.pts.map(([x, z]) => Math.hypot(x, z))) - winR;
    const limit = lens - Math.max(0, near) * Math.tan(halfV * Math.PI / 180);
    const phis = o.pts.map(([x, z]) => deg(Math.atan2(x, z)));
    return { label: o.label, top: o.top, margin: Math.round(lens - o.top), blocks: o.top > limit, from: Math.min(...phis) - halfH, to: Math.max(...phis) + halfH };
  });
  const blocked = results.filter((r) => r.blocks).map((r) => [r.from, r.to]).sort((a, b) => a[0] - b[0])
    .reduce((acc, r) => {
      const last = acc[acc.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else acc.push(r.slice());
      return acc;
    }, []);
  const width = blocked.reduce((s, [a, b]) => s + b - a, 0);
  const headAngle = (phi) => {
    let t = phi - 180;
    while (t <= -180) t += 360;
    while (t > 180) t -= 360;
    return Math.round(t * 10) / 10;
  };
  const tallest = results.reduce((a, r) => (r.top > a.top ? r : a), results[0]);

  // Display: the plane of the sight line over the working sector (green where free, red where
  // blocked) and the line in the home direction, which turns with the head.
  const sector = [180 - P.sector / 2, 180 + P.sector / 2];
  const inSector = (ranges) => ranges.flatMap(([a, b]) => [-360, 0, 360].map((k) => [Math.max(a + k, sector[0]), Math.min(b + k, sector[1])])).filter(([a, b]) => b - a > 0.01);
  const rings = (ranges, colour, alpha) => inSector(ranges).map(([a, b]) => ({ ring: { rIn: P.head.rOut + 8, rOut: 1600, y0: lens - 0.5, y1: lens + 0.5, phi: [a, b - a] }, colour, alpha }));
  const blockedInSector = inSector(blocked);
  const freeRanges = [];
  let cursor = blocked.length ? blocked[0][1] : 0;
  const end = blocked.length ? blocked[0][0] + 360 : 360;
  blocked.slice(1).forEach(([a, b]) => {
    freeRanges.push([cursor, a]);
    cursor = b;
  });
  freeRanges.push([cursor, end]);

  const parts = [{
    id: 'site-sight', label: `Field of view at the lens height (${lens} mm), ${P.sector} deg working sector`, group: 'sight', moves: '', layer: 'sight', colour: '#2e9d5b', edges: false, kicker: 'Sight line', frame: false,
    dims: blockedInSector.length ? `blocked in the sector: head angle ${blockedInSector.map(([a, b]) => `${headAngle(a)}..${headAngle(b)}`).join(', ')}` : `nothing blocks the ${P.sector} deg sector; the highest obstacle (${tallest.label}, Y ${tallest.top}) is ${tallest.margin} mm under the lens height and behind the tower`,
    prims: [
      ...rings(freeRanges, '#2e9d5b', 0.06),
      ...rings(blocked, '#d64545', 0.35)
    ]
  }, {
    id: 'site-sight-line', label: 'Sight line of the camera (turns with the head)', group: 'sight', moves: 'rotating', layer: 'sight', colour: '#2e9d5b', edges: false, kicker: 'Sight line', frame: false,
    dims: `from the window at Y ${lens}, home direction away from the box`,
    prims: [{ cyl: { r: 3, a: [0, lens, -winR], b: [0, lens, -1600] } }]
  }];

  return { parts, blocked, blockedInSector, width, results, tallest, halfV, halfH, headAngle };
})();
Wiring.siteParts.sight = Wiring.towerSight.parts;
