window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Field of view of the camera: the beam it sees (the 150 mm entrance pupil of the 600 mm f/4
// lens widening by the field of the Sony a9 III sensor behind the 1.4x teleconverter, 840 mm),
// drawn from the pane outwards and turning with the head, and the working sector at the lens
// height with the part the box, its sun shield, the climate unit or the outside probe block. An
// obstacle blocks where it reaches into the vertical field over its distance from the window;
// its angular width grows by the horizontal half field. Angles: phi from +Z towards +X (site
// frame); head angle = phi - 180 (0 = home).
Wiring.towerSight = (function () {
  'use strict';

  const S = Wiring.site;
  const P = Wiring.towerParams;
  const B = S.box;
  const A = S.ac;
  const hx = B.d / 2;
  const lens = S.lensHeight;
  // Sony a9 III sensor 35.6 x 23.8 mm; FE 600 mm F4 GM with the 1.4x teleconverter: 840 mm,
  // f/5.6, entrance pupil 600 / 4 = 150 mm (the converter keeps it).
  const camera = { body: 'Sony a9 III', sensor: [35.6, 23.8], lens: 'FE 600 mm F4 GM + 1.4x teleconverter', focal: 840, fNumber: 5.6, pupil: 150, range: 10000 };
  const focal = camera.focal;
  const halfV = Math.atan(camera.sensor[1] / 2 / focal) * 180 / Math.PI;
  const halfH = Math.atan(camera.sensor[0] / 2 / focal) * 180 / Math.PI;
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

  // The beam: half width and height at a path length s (mm) from the entrance pupil, which sits
  // at the lens front; the path runs up to the mirror at the lens height, then out through the
  // pane. The lens front and the mirror width are the 3D scans' (cad/TOWER_OPTICS_SCAN/fit.json):
  // the scanned front ring sits 2.1 mm below the PoC model's; the scanned mirror, placed as in
  // the tower assembly 4 (fit.json mirrorAssy4), is 136.8 mm across against the PoC model's 136.2.
  // The mirror (136 mm wide, tested on the PoC) clips the pupil across; past it the beam keeps
  // that width plus the field. The fold sits on the lens axis (the lens box centre in z).
  const lensTop = 1017.6 + P.dz;
  const mirror = { x0: -69.2, x1: 67.6, z0: -71.4, z1: 93.9 };
  const foldZ = (-81.2 + 105) / 2;
  const toMirror = lens - lensTop;
  const pupilToPane = toMirror + winR + foldZ;
  const tH = Math.tan(halfH * Math.PI / 180);
  const tV = Math.tan(halfV * Math.PI / 180);
  const mirrorHalf = (mirror.x1 - mirror.x0) / 2;
  const at = (s) => [Math.min(camera.pupil / 2 + toMirror * tH, mirrorHalf) + Math.max(0, s - toMirror) * tH, camera.pupil / 2 + s * tV];
  const beam = { at: (d) => at(pupilToPane + d), atPane: at(pupilToPane), atMirror: [camera.pupil / 2 + toMirror * tH, camera.pupil / 2 + toMirror * tV], mirrorWidth: 2 * mirrorHalf, pupilToPane };

  // Share of the light a square front glass (side, seat lip per side, mm) lets through, against
  // the tested set-up with the mirror alone, for the centre and a corner of the image: rays from
  // the pupil disc, clipped by the mirror across and by the clear aperture at the pane.
  function glassCheck(side, lip) {
    const half = side / 2 - lip;
    const share = (fx, fy, glass) => {
      let n = 0;
      let pass = 0;
      const r = camera.pupil / 2;
      for (let i = -r; i <= r; i += 1.5) {
        for (let j = -r; j <= r; j += 1.5) {
          if (i * i + j * j > r * r) continue;
          n++;
          const mx = i + toMirror * fx;
          if (mx < mirror.x0 || mx > mirror.x1) continue;
          if (glass && (Math.abs(i + pupilToPane * fx) > half || Math.abs(j + pupilToPane * fy) > half)) continue;
          pass++;
        }
      }
      return pass / n;
    };
    const ratio = (fx, fy) => share(fx, fy, true) / share(fx, fy, false);
    return { side, clear: 2 * half, centre: ratio(0, 0), corner: ratio(tH, tV) };
  }
  const ends = [0, camera.range].map((d) => {
    const [w, h] = beam.at(d);
    const z = -winR - d;
    return [[-w, lens - h, z], [w, lens - h, z], [w, lens + h, z], [-w, lens + h, z]];
  });
  const frustum = { mesh: { points: ends[0].concat(ends[1]), faces: [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]] } };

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
    id: 'site-sight-line', label: `Field of view: ${camera.body}, ${camera.lens} (${focal} mm f/${camera.fNumber})`, group: 'sight', moves: 'rotating', layer: 'sight', colour: '#2e9d5b', alpha: 0.18, kicker: 'Sight line', frame: false,
    dims: `${(2 * halfH).toFixed(2)} x ${(2 * halfV).toFixed(2)} deg; the beam is ${Math.round(2 * beam.atPane[0])} x ${Math.round(2 * beam.atPane[1])} mm at the pane (clear ${2 * P.win.clearHalf} mm), ${beam.at(5000).map((v) => Math.round(2 * v)).join(' x ')} mm at 5 m, ${beam.at(10000).map((v) => Math.round(2 * v)).join(' x ')} mm at 10 m; turns with the head`,
    prims: [frustum, { cyl: { r: 2, a: [0, lens, -winR], b: [0, lens, -winR - camera.range] }, alpha: 1 }]
  }];

  return { parts, blocked, blockedInSector, width, results, tallest, halfV, halfH, headAngle, camera, beam, glassCheck };
})();
Wiring.siteParts.sight = Wiring.towerSight.parts;
