window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Around the electrical box (the box itself and its content are cabinet.js): the galvanised base
// frame with the climate unit cradle, the white sun shield on the rear lugs, the outside T/RH
// probe on its mast, and the hose and conduit between the box and tower stubs (site.js). After
// Tower/src/parts-box.js and parts-links.js of the tower sketch (2026-11-23).
Wiring.siteParts.context = (function () {
  'use strict';

  const S = Wiring.site;
  const B = S.box;
  const A = S.ac;
  const hx = B.d / 2;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'box', moves: 'stationary', kicker: 'Site, beside the box' }, p));

  // Base frame: 60 x 60 legs and top beams under the box (its top at the box bottom, the flood
  // gap), legs and beams under the climate unit with the cradle shelf.
  const sq = (x, z, y0, y1, s = 60) => ({ box: [x - s / 2, x + s / 2, y0, y1, z - s / 2, z + s / 2] });
  const foot = (x, z) => ({ box: [x - 60, x + 60, 0, 8, z - 60, z + 60] });
  const legsZ = [B.z0 + 30, B.z1 - 30];
  const frame = [];
  [-hx + 30, hx - 30].forEach((x) => legsZ.forEach((z) => frame.push(sq(x, z, 0, B.base - 60), foot(x, z))));
  [-hx + 30, hx - 30].forEach((x) => frame.push({ box: [x - 30, x + 30, B.base - 60, B.base, B.z0, B.z1] }));
  legsZ.forEach((z) => frame.push({ box: [-hx, hx, B.base - 60, B.base, z - 30, z + 30] }));
  add({ id: 'site-base-frame', material: 'galvanised', label: 'Galvanised base frame', colour: '#a9afb4', dims: `60x60 SHS, top at Y ${B.base} (flood gap under the box)`, prims: frame });

  // The unit hangs below the box bottom when its shelf is under the frame top: the cradle
  // beams then run under the shelf from the side of the frame legs, and the unit's lowest pair
  // of fixing holes (25 mm over its bottom) lands on the outer face of the frame's top beam.
  const acZ1 = B.z1 + A.d;
  const shelf = B.base + A.bottom;
  const beamTop = Math.min(B.base, shelf - 8);
  const cx = A.zEnc + A.w / 2 - B.d / 2;
  const cradle = [];
  [cx - A.w / 2 + 20, cx + A.w / 2 - 20].forEach((x) => {
    cradle.push({ box: [x - 30, x + 30, beamTop - 60, beamTop, beamTop < B.base ? B.z1 : B.z1 - 30, acZ1 + 20] });
    cradle.push(sq(x, acZ1 - 10, 0, beamTop - 60), foot(x, acZ1 - 10));
    if (shelf - 8 > beamTop) cradle.push({ box: [x - 20, x + 20, beamTop, shelf - 8, acZ1 - 40, acZ1] });
  });
  cradle.push({ box: [cx - A.w / 2 - 10, cx + A.w / 2 + 10, shelf - 8, shelf, B.z1, acZ1 + 10] });
  add({ id: 'site-ac-cradle', material: 'galvanised', label: 'Cradle for the climate unit', colour: '#a9afb4', dims: `shelf at Y ${shelf}`, prims: cradle });

  // Sun shield 40 mm off the box: roof (also over the unit), back, tower side with the hose and
  // conduit holes. No shield on the door side: it would cover the door (open item).
  const gap = 40;
  const t = 2;
  const so = gap + t;
  const over = 50;
  const sy0 = B.base + 50;
  const circle = Wiring.towerParams.circle;
  const hp = S.ports.hose;
  const cp = S.ports.conduit;
  add({
    id: 'site-sun-shield', material: 'powder', label: 'White sun shield, 40 mm off the box', colour: '#ffffff', alpha: 0.75, dims: `${t} mm Al, ${gap} mm air gap, on the four rear lugs NSYAEFPFSC`,
    prims: [
      { box: [-hx - so - over, hx + so + over, B.y1 + gap, B.y1 + so, B.z0 - so - over, acZ1 + over] },
      { box: [-hx - so, -hx - gap, sy0, B.y1, B.z0, B.z1] },
      { plate: { outline: [[-hx - so, sy0], [hx, sy0], [hx, B.y1], [-hx - so, B.y1]], holes: [circle(0, hp.boxY, hp.stubOut + 22, 36), circle(0, cp.boxY, cp.stubOut + 12, 32)], axis: 'z', at: B.z0 - so, t } }
    ]
  });

  // Outside T/RH probe in a radiation shield on a mast at the back corner towards the tower,
  // away from the climate unit, its top below the sight line (towerSight).
  const mx = -hx - 100;
  const mz = B.z0 + 46;
  const top = S.lensHeight - 150;
  const discs = Array.from({ length: 7 }, (_, i) => ({ ring: { rIn: 0, rOut: 60, y0: top - 100 + i * 15, y1: top - 97 + i * 15 }, move: [mx, 0, mz] }));
  add({
    id: 'site-outside-trh', label: 'A1 outside T/RH probe in a radiation shield', colour: '#f4f4f0', kicker: 'Site, beside the box',
    dims: `D120 shield at Y ${top - 100}..${top}, ${Math.round(Math.hypot(mx, mz))} mm from the tower axis; data.js -BT5`,
    prims: [{ cyl: { r: 15, a: [mx, B.base - 90, mz], b: [mx, top - 100, mz] } }, { box: [mx, -hx + 30, B.base - 90, B.base - 60, mz - 15, mz + 15] }, ...discs, { cyl: { r: 6, a: [mx, top - 140, mz], b: [mx, top - 100, mz] } }]
  });

  // Footprint: the plan outline of the whole unit (tower head with its lid, box with the sun
  // shield, climate unit and cradle, outside probe) on the ground, as a band and a faint fill.
  // The new tower: its base plate and the circle its rain hood sweeps.
  const plate = S.mi.plate;
  const lidR = S.mi.hoodR;
  const fx0 = Math.min(-plate / 2, -lidR, -hx - so - over, mx - 60);
  const fx1 = Math.max(plate / 2, lidR, hx + so + over);
  const fz0 = Math.min(-plate / 2, -lidR);
  const fz1 = Math.max(plate / 2, acZ1 + over, acZ1 + 20);
  const band = 8;
  const fw = Math.round(fx1 - fx0);
  const fl = Math.round(fz1 - fz0);
  const footprint = { x0: fx0, x1: fx1, z0: fz0, z1: fz1, w: fw, l: fl, area: (fw * fl) / 1e6 };
  add({
    id: 'site-footprint', label: 'Footprint of the unit (plan outline)', colour: '#2f78b7', layer: 'footprint', edges: false, kicker: 'Site',
    dims: `${fw} x ${fl} mm = ${footprint.area.toFixed(2)} m2 (tower, box with the sun shield, climate unit, outside probe); on the ground: tower base plate ${plate} x ${plate}, base frame feet 120 x 120`,
    prims: [
      { box: [fx0, fx1, 0, 1, fz0, fz0 + band] }, { box: [fx0, fx1, 0, 1, fz1 - band, fz1] },
      { box: [fx0, fx0 + band, 0, 1, fz0, fz1] }, { box: [fx1 - band, fx1, 0, 1, fz0, fz1] },
      { box: [fx0, fx1, 0, 0.5, fz0, fz1], alpha: 0.1 }
    ]
  });
  Wiring.siteFootprint = footprint;

  // Hose and conduit between the box stubs and the tower stubs (site.js run).
  const conduitRun = S.run('conduit');
  parts.push({ id: 'link-supply-hose', material: 'epdm', label: 'Supply hose, flexible, insulated', group: 'link', moves: 'stationary', kicker: 'Box to tower', colour: '#30405a', dims: `ID ${hp.id}, OD ${hp.od}, box Y ${hp.boxY} to tower Y ${hp.towerY}`, prims: [{ tube: { r: hp.od / 2, curve: true, points: S.run('hose') } }] });
  parts.push({ id: 'link-return-conduit', material: 'plastic-dark', label: 'Return conduit: cables + return air', group: 'link', moves: 'stationary', kicker: 'Box to tower', colour: '#1f2023', dims: `ID ${cp.id}, OD ${cp.od}, open inside at both ends, box Y ${cp.boxY} to tower Y ${cp.towerY}`, prims: [{ tube: { r: cp.od / 2, curve: true, points: conduitRun } }] });
  parts.push({ id: 'link-conduit-cables', label: 'Cables in the conduit', group: 'link', moves: 'stationary', kicker: 'Box to tower', colour: '#d0782b', dims: 'about 9 cables', prims: [{ tube: { r: 11, curve: true, points: conduitRun.map((p) => [p[0], p[1] - 13, p[2]]) } }] });
  return parts;
})();
