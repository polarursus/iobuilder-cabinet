window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Around the electrical box (the box itself and its content are cabinet.js): the galvanised base
// frame with the climate unit cradle, the white sun shield on the rear lugs, and the hose and
// conduit between the box and tower stubs (site.js). After
// Tower/src/parts-box.js and parts-links.js of the tower sketch (2026-11-23).
Wiring.siteParts.context = (function () {
  'use strict';

  const S = Wiring.site;
  const B = S.box;
  const A = S.ac;
  const hx = B.d / 2;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'box', moves: 'stationary', kicker: 'Site, beside the box' }, p));

  // Base frame on four legs (user 2026-12-10): 60 x 60 legs and top beams under the box (its top
  // at the box bottom, the flood gap), each leg on a foot plate held on four M12 rods by locked
  // nut pairs under and over it (site.js anchor.frame); the climate unit's cradle is cantilevered
  // from the far legs. Threaded rods and nuts drawn as round bars (nuts as their across-flats
  // circle).
  const AF = S.anchor.frame;
  const AT = S.anchor.tower;
  const footTop = AF.gap + AF.plateT;
  const sq = (x, z, y0, y1, s = 60) => ({ box: [x - s / 2, x + s / 2, y0, y1, z - s / 2, z + s / 2] });
  const rodSet = (A, x, z, y0, y1) => {
    const out = [{ cyl: { r: A.rod / 2, a: [x, 0, z], b: [x, y1 + A.washer + 2 * A.nutH + 6, z] } }];
    const nut = (ya, yb) => out.push({ cyl: { r: A.nutAF / 2, a: [x, ya, z], b: [x, yb, z] } });
    nut(y0 - 2 * A.nutH, y0 - A.nutH);
    nut(y0 - A.nutH, y0);
    out.push({ cyl: { r: A.nutAF / 2 + 3, a: [x, y1, z], b: [x, y1 + A.washer, z] } });
    nut(y1 + A.washer, y1 + A.washer + A.nutH);
    nut(y1 + A.washer + A.nutH, y1 + A.washer + 2 * A.nutH);
    return out;
  };
  const legsZ = [B.z0 + 30, B.z1 - 30];
  const legsX = [-hx + 30, hx - 30];
  const frame = [];
  const feet = [];
  const rods = [];
  legsX.forEach((x) => legsZ.forEach((z) => {
    frame.push(sq(x, z, footTop, B.base - 60));
    feet.push({ box: [x - AF.plate / 2, x + AF.plate / 2, AF.gap, footTop, z - AF.plate / 2, z + AF.plate / 2] });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([i, k]) => rods.push(...rodSet(AF, x + i * AF.pitch / 2, z + k * AF.pitch / 2, AF.gap, footTop)));
  }));
  legsX.forEach((x) => frame.push({ box: [x - 30, x + 30, B.base - 60, B.base, B.z0, B.z1] }));
  legsZ.forEach((z) => frame.push({ box: [-hx, hx, B.base - 60, B.base, z - 30, z + 30] }));
  add({ id: 'site-base-frame', material: 'galvanised', label: 'Galvanised base frame on four legs', colour: '#a9afb4', dims: `60x60 SHS, top at Y ${B.base} (flood gap under the box); legs on ${AF.plate} x ${AF.plate} x ${AF.plateT} foot plates at Y ${AF.gap}..${footTop}`, prims: frame.concat(feet) });
  add({
    id: 'site-anchors', material: 'galvanised', label: 'Anchors: threaded rods with locked nut pairs under and over the plates', colour: '#8e959c',
    dims: `base frame: 16 x M${AF.rod} rods, four per foot plate on a ${AF.pitch} mm square (holes D${AF.rod + 2}), the plates ${AF.gap} mm over the ground on the lower nuts; tower: 4 x M${AT.rod} rods in the base plate's D24 corner holes (+-188, +-188), the plate ${AT.gap} mm over the ground; the gaps grouted. Rods set in the ground with chemical anchors (embedment open)`,
    prims: rods.concat(...AT.holes.map(([u, v]) => rodSet(AT, v, u, AT.gap, AT.gap + 15)))
  });

  // The climate unit hangs below the box bottom: its shelf rests on two arms cantilevered from the
  // far legs under it (no legs of its own), and the unit's lowest pair of fixing holes (25 mm
  // over its bottom) lands on the outer face of the frame's far top beam.
  const acZ1 = B.z1 + A.d;
  const shelf = B.base + A.bottom;
  const armTop = Math.min(B.base, shelf - 8);
  const cradle = [];
  legsX.forEach((x) => cradle.push({ box: [x - 30, x + 30, armTop - 60, armTop, B.z1, acZ1 + 20] }));
  cradle.push({ box: [-hx, hx, shelf - 8, shelf, B.z1, acZ1 + 10] });
  add({ id: 'site-ac-cradle', material: 'galvanised', label: 'Cradle for the climate unit, cantilevered from the base frame', colour: '#a9afb4', dims: `two 60 x 60 arms from the far legs, shelf at Y ${shelf}`, prims: cradle });

  // Sun shield 40 mm off the box: roof (also over the unit), back, tower side with the hose and
  // conduit holes. No shield on the door side: it would cover the door (open item). Every free
  // edge is flanged 12 mm towards the box (user 2026-12-11); the antenna and lamp bundle runs
  // inside the flanges, 18 mm off the back wall.
  const gap = 40;
  const FL = 12;
  const t = 2;
  const so = gap + t;
  const over = 50;
  const sy0 = B.base + 50;
  const circle = Wiring.towerParams.circle;
  const hp = S.ports.hose;
  const cp = S.ports.conduit;
  // The antenna (below) and, beside it over the box top near the far wall, the three signal
  // lamps -PF2..-PF4 (user 2026-12-11: single lamps as in the PoC): bodies in D22.5 holes of the
  // shield roof, nuts and terminals in the 40 mm gap under it.
  const ant = { x: -100, z: B.z1 + 120, r: 85 };
  const lampZ = B.z1 - 35;
  const lamps = [['PF2', 'red', '#d8322b', -140], ['PF3', 'amber', '#f2a21b', -100], ['PF4', 'green', '#2fa25a', -60]];
  const yb = B.y1 + gap;
  const X0 = -hx - so - over;
  const X1 = hx + so + over;
  const Z0 = B.z0 - so - over;
  const Z1 = acZ1 + over;
  const bx = -hx - gap;
  const sz = B.z0 - gap;
  add({
    id: 'site-sun-shield', material: 'powder', label: 'White sun shield, 40 mm off the box', colour: '#ffffff', alpha: 0.75, dims: `${t} mm Al, ${gap} mm air gap, on the four rear lugs NSYAEFPFSC; free edges flanged ${FL} mm towards the box; three D22.5 lamp holes in the roof`,
    prims: [
      { plate: { outline: [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]], holes: lamps.map(([, , , x]) => circle(x, lampZ, 11.25, 24)), axis: 'y', at: yb, t } },
      { box: [X0, X0 + t, yb - FL, yb, Z0, Z1] }, { box: [X1 - t, X1, yb - FL, yb, Z0, Z1] },
      { box: [X0, X1, yb - FL, yb, Z0, Z0 + t] }, { box: [X0, X1, yb - FL, yb, Z1 - t, Z1] },
      { box: [-hx - so, bx, sy0, B.y1, B.z0, B.z1] },
      { box: [bx, bx + FL, sy0, sy0 + t, B.z0, B.z1] }, { box: [bx, bx + FL, B.y1 - t, B.y1, B.z0, B.z1] },
      { box: [bx, bx + FL, sy0, B.y1, B.z0, B.z0 + t] }, { box: [bx, bx + FL, sy0, B.y1, B.z1 - t, B.z1] },
      { plate: { outline: [[-hx - so, sy0], [hx, sy0], [hx, B.y1], [-hx - so, B.y1]], holes: [circle(0, hp.boxY, hp.stubOut + 22, 36), circle(0, cp.boxY, cp.stubOut + 12, 32)], axis: 'z', at: B.z0 - so, t } },
      { box: [-hx - so, hx, sy0, sy0 + t, sz, sz + FL] }, { box: [-hx - so, hx, B.y1 - t, B.y1, sz, sz + FL] },
      { box: [hx - t, hx, sy0, B.y1, sz, sz + FL] }, { box: [-hx - so, -hx - so + t, sy0, B.y1, sz, sz + FL] }
    ]
  });

  // Outdoor 5G antenna of the router -TF1 (Poynting MIMO-4-4 V2, about D170 x 69, white) on its
  // 220 x 220 x 3 aluminium ground plate on the sun shield roof above the climate unit, outboard
  // of the far wall (cabinet.js had it as a plain box). The puck is a lathed low dome. Its four
  // 2 m leads run as one bundle along the roof to its back edge, over it, in under the roof to
  // the far end of the back wall, down in the shaded gap behind the box, under the base frame
  // beams (their bottom is 60 mm under the box) and up to the SMA bulkheads in the gland plate.
  const roofTop = B.y1 + so;
  const dome = (cx, y0, cz, profile, n) => {
    const points = [];
    profile.forEach(([r, dy]) => {
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        points.push([cx + r * Math.sin(a), y0 + dy, cz + r * Math.cos(a)]);
      }
    });
    const faces = [];
    for (let k = 0; k + 1 < profile.length; k++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        faces.push([k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i]);
      }
    }
    return { mesh: { points, faces } };
  };
  const puck = [[ant.r, 0], [ant.r, 18], [ant.r - 2, 28], [ant.r - 7, 40], [ant.r - 17, 52], [ant.r - 33, 61], [ant.r - 55, 67], [ant.r - 75, 69], [0, 69]];
  add({
    id: 'site-5g-antenna', material: 'plastic-white', label: '-TF1 outdoor 5G antenna Poynting MIMO-4-4 V2 on the sun shield roof', colour: '#eceeea',
    dims: `D${2 * ant.r} x 69 puck at Y ${roofTop + 3}..${roofTop + 72}, 4x4 MIMO 617-6000 MHz, 6 dBi, IP69K; on its 220 x 220 x 3 aluminium ground plate bolted through the shield roof`,
    prims: [dome(ant.x, roofTop + 3, ant.z, puck, 48), { cyl: { r: ant.r, a: [ant.x, roofTop + 3, ant.z], b: [ant.x, roofTop + 4, ant.z] } }]
  });
  add({
    id: 'site-5g-antenna-plate', material: 'aluminium', label: 'Antenna ground plate 220 x 220 x 3 (aluminium)', colour: '#c7ccd1',
    dims: `on the sun shield roof, Y ${roofTop}..${roofTop + 3}, bolted through the roof (own part)`,
    prims: [{ box: [ant.x - 110, ant.x + 110, roofTop, roofTop + 3, ant.z - 110, ant.z + 110] }]
  });
  const lead = [
    [ant.x - ant.r, roofTop + 9, ant.z], [-hx - so - over, roofTop + 9, ant.z], [-hx - so - over - 12, roofTop - 4, ant.z],
    [-hx - so - over - 12, B.y1 + 14, ant.z], [-hx - 18, B.y1 + 14, ant.z], [-hx - 18, B.y1 + 14, B.z1 - 75],
    [-hx - 18, B.base - 70, B.z1 - 75], [8, B.base - 70, B.z1 - 75], [8, B.base - 4, B.z1 - 75]
  ];
  add({
    id: 'site-5g-antenna-leads', material: 'fan-black', label: '-TF1 antenna leads, 4 x 2 m RTK-031 with SMA plugs', colour: '#2b2e33',
    dims: 'over the roof edge, in the shaded gap behind the box and under it to the four SMA bulkheads in the gland plate, a drip loop below them',
    prims: [{ tube: { points: lead, r: 6 } }]
  });
  lamps.forEach(([ref, colour, lens, x]) => add({
    id: `site-lamp-${ref}`, material: 'fan-black', label: `-${ref} signal lamp ${colour} (AUSPICIOUS L22, D22.5 LED, 24 V DC, IP65) in the sun shield roof`, colour: '#2b2e33',
    dims: `D29 bezel and domed lens 10 mm over the roof at Y ${roofTop}, D22.5 body 35 mm into the gap under it; beside the antenna, over the box top ${B.z1 - lampZ} mm from the far wall`,
    prims: [
      { cyl: { r: 14.5, a: [x, roofTop, lampZ], b: [x, roofTop + 3, lampZ] } },
      { cyl: { r: 11, a: [x, roofTop + 3, lampZ], b: [x, roofTop + 10, lampZ] }, colour: lens, material: 'plastic' },
      { cyl: { r: 11.25, a: [x, yb - 35, lampZ], b: [x, yb, lampZ] } }
    ]
  }));
  // Signal lamp cable -WG39: from the lamps' terminals in the gap along the far wall to the
  // antenna bundle, with it down the back and under the base frame, then to its own gland
  // beside the antenna bulkheads (cabinet.js).
  const lampCable = [
    [-60, B.y1 + 9, lampZ], [-60, B.y1 + 9, lampZ - 17], [-hx - 18, B.y1 + 9, lampZ - 17], [-hx - 18, B.y1 + 24, B.z1 - 64],
    [-hx - 18, B.base - 70, B.z1 - 64], [45, B.base - 70, B.z1 - 64], [45, B.base - 70, B.z1 - 75], [45, B.base - 4, B.z1 - 75]
  ];
  add({
    id: 'site-lamp-cable', material: 'fan-black', label: '-WG39 signal lamp cable, 4 x 0.5 mm2, in the antenna lead bundle', colour: '#2b2e33',
    dims: 'from the lamps in the gap under the shield roof to the antenna bundle behind the box, with it under the base frame, up into its M16 gland in the gland plate beside the antenna bulkheads',
    prims: [{ tube: { points: lampCable, r: 3.5 } }]
  });

  // Markings on the tower (CE technical file 11): ISO 7010 W018 automatic start-up on both sides
  // of the main tube, the removal warning under it on the door side, the masses for lifting on
  // the main tube and the head. Thin patches on the tube surfaces; phi 90 = +x (door side).
  const R = S.mi.tubeR;
  const patch = (r, y0, y1, phiMid, width) => {
    const len = (width / r) * 180 / Math.PI;
    return { ring: { rIn: r, rOut: r + 0.6, y0, y1, phi: [phiMid - len / 2, len] } };
  };
  add({ id: 'sign-W018', face: { kind: 'warning', symbol: 'auto-start' }, material: 'paint-yellow', label: 'ISO 7010 W018 automatic start-up (both sides of the main tube)', colour: '#f2c200', dims: '100 mm signs at Y 470..570, door side and back', prims: [patch(R, 470, 570, 90, 100), patch(R, 470, 570, 270, 100)] });
  add({ id: 'sign-tower-removal', face: { kind: 'label', title: 'WARNUNG', lines: ['Vor dem Abnehmen von Kopf oder Rohr:', 'Hauptschalter aus und abschlie\u00dfen'] }, material: 'plastic-white', label: 'Warning: Vor dem Abnehmen von Kopf oder Rohr: Hauptschalter aus und abschliessen', colour: '#eceeea', dims: '150 x 55 mm label at Y 400..455, door side', prims: [patch(R, 400, 455, 90, 150)] });
  add({ id: 'sign-tube-mass', face: { kind: 'label', lines: ['ca. 51 kg'] }, material: 'plastic-white', label: 'Mass label: main tube about 51 kg', colour: '#eceeea', dims: '60 x 25 mm at Y 360..385, door side', prims: [patch(R, 360, 385, 90, 60)] });
  add({ id: 'sign-head-mass', group: 'head', moves: 'rotating', face: { kind: 'label', lines: ['ca. 30 kg'] }, material: 'plastic-white', label: 'Mass label: head about 30 kg (cover tube, roof, window, skirt, floor, mirror and mount)', colour: '#eceeea', dims: '60 x 25 mm at Y 700..725 on the head tube', prims: [patch(S.mi.headR, 700, 725, 90, 60)] });

  // Footprint: the plan outline of the whole unit (tower head with its lid, box with the sun
  // shield, climate unit and cradle) on the ground, as a band and a faint fill.
  // The new tower: its base plate and the circle its rain hood sweeps.
  const plate = S.mi.plate;
  const lidR = S.mi.hoodR;
  const fx0 = Math.min(-plate / 2, -lidR, -hx - so - over);
  const fx1 = Math.max(plate / 2, lidR, hx + so + over);
  const fz0 = Math.min(-plate / 2, -lidR);
  const fz1 = Math.max(plate / 2, acZ1 + over, acZ1 + 20);
  const band = 8;
  const fw = Math.round(fx1 - fx0);
  const fl = Math.round(fz1 - fz0);
  const footprint = { x0: fx0, x1: fx1, z0: fz0, z1: fz1, w: fw, l: fl, area: (fw * fl) / 1e6 };
  add({
    id: 'site-footprint', label: 'Footprint of the unit (plan outline)', colour: '#2f78b7', layer: 'footprint', edges: false, kicker: 'Site',
    dims: `${fw} x ${fl} mm = ${footprint.area.toFixed(2)} m2 (tower, box with the sun shield, climate unit); on the ground: tower base plate ${plate} x ${plate}, base frame foot plates 140 x 140`,
    prims: [
      { box: [fx0, fx1, 0, 1, fz0, fz0 + band] }, { box: [fx0, fx1, 0, 1, fz1 - band, fz1] },
      { box: [fx0, fx0 + band, 0, 1, fz0, fz1] }, { box: [fx1 - band, fx1, 0, 1, fz0, fz1] },
      { box: [fx0, fx1, 0, 0.5, fz0, fz1], alpha: 0.1 }
    ]
  });
  Wiring.siteFootprint = footprint;

  // Two people for scale (user 2026-12-11): a man of 178 cm and a woman of 165 cm, average
  // build (the Central European adult means), standing side by side on the ground behind the
  // unit (back side, out of the camera's sight and clear of the door) and facing it. Plain stand-ins from body proportions of the height H: an elliptical loft for the
  // trunk and neck (half-widths across the shoulders and front to back), an ellipsoid head,
  // round limbs, box feet. Their own layer; they do not frame the view.
  const loft = (cx, cz, rings, n) => {
    const points = [];
    rings.forEach(([y, side, front]) => {
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        points.push([cx + front * Math.sin(a), y, cz + side * Math.cos(a)]);
      }
    });
    const faces = [];
    for (let k = 0; k + 1 < rings.length; k++) {
      for (let i = 0; i < n; i++) faces.push([k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i]);
    }
    const last = rings.length - 1;
    points.push([cx, rings[0][0], cz], [cx, rings[last][0], cz]);
    for (let i = 0; i < n; i++) {
      faces.push([points.length - 2, (i + 1) % n, i]);
      faces.push([points.length - 1, last * n + i, last * n + (i + 1) % n]);
    }
    return { mesh: { points, faces } };
  };
  const ellipsoid = (cx, cy, cz, side, front, up) => loft(cx, cz, Array.from({ length: 11 }, (_, k) => {
    const t = -Math.PI / 2 + (Math.PI * k) / 10;
    const c = Math.max(0.02, Math.cos(t));
    return [cy + up * Math.sin(t), side * c, front * c];
  }), 20);
  // b: build in mm at height H; the figure is built facing -x at the origin, then turned by deg
  // about the vertical and set at (x, z).
  const person = (id, label, colour, at, deg, H, b) => {
    const x = 0;
    const z = 0;
    const y = (f) => f * H;
    const limb = (pts, r) => ({ tube: { points: pts, r, curve: true } });
    const prims = [
      loft(x, z, [[y(0.47), b.hip * 0.8, b.hipF * 0.9], [y(0.53), b.hip, b.hipF], [y(0.61), b.waist, b.waistF], [y(0.72), b.chest, b.chestF], [y(0.76), b.chest + 8, b.chestF - 4], [y(0.805), b.shoulder, b.chestF - 22], [y(0.83), b.shoulder * 0.55, b.chestF * 0.5], [y(0.845), b.neck, b.neck * 0.95], [y(0.875), b.neck * 0.92, b.neck * 0.9]], 24),
      ellipsoid(x - 6, y(0.935), z, b.head[0], b.head[1], b.head[2])
    ];
    [-1, 1].forEach((s) => {
      const hz = z + s * b.legGap;
      prims.push(limb([[x, y(0.5), hz], [x - 3, y(0.39), hz + s * 2], [x - 6, y(0.285), hz + s * 4]], b.thigh));
      prims.push(limb([[x - 6, y(0.285), hz + s * 4], [x - 2, y(0.16), hz + s * 6], [x, y(0.045), hz + s * 8]], b.calf));
      prims.push({ box: [x - b.foot + 40, x + 40, 0, y(0.045), hz + s * 8 - b.footW / 2, hz + s * 8 + b.footW / 2] });
      const az = z + s * (b.shoulder - b.arm);
      prims.push(limb([[x, y(0.805), az], [x + 2, y(0.71), az + s * 6], [x + 4, y(0.62), az + s * 12]], b.arm));
      prims.push(limb([[x + 4, y(0.62), az + s * 12], [x - 1, y(0.55), az + s * 15], [x - 6, y(0.485), az + s * 18]], b.arm * 0.8));
      prims.push(limb([[x - 6, y(0.485), az + s * 18], [x - 10, y(0.40), az + s * 18]], b.hand));
    });
    const placed = prims.map((p) => Object.assign({}, p, { rotY: deg, move: [at[0], 0, at[1]] }));
    add({ id, label, material: 'plastic', colour, layer: 'people', frame: false, edges: false, kicker: 'Scale', dims: `${(H / 10).toFixed(0)} cm tall, ${2 * b.shoulder} mm across the shoulders`, prims: placed });
  };
  person('site-person-man', 'Man of average height and build (178 cm), for scale', '#8f9aa6', [fx0 - 380, (B.z0 + B.z1) / 2 - 300], 180, 1780,
    { hip: 175, hipF: 115, waist: 150, waistF: 110, chest: 170, chestF: 125, shoulder: 220, neck: 62, head: [78, 98, 116], legGap: 92, thigh: 72, calf: 52, foot: 270, footW: 100, arm: 46, hand: 36 });
  person('site-person-woman', 'Woman of average height and build (165 cm), for scale', '#a39a91', [fx0 - 380, (B.z0 + B.z1) / 2 + 300], 180, 1650,
    { hip: 185, hipF: 118, waist: 135, waistF: 98, chest: 160, chestF: 128, shoulder: 190, neck: 54, head: [72, 92, 108], legGap: 88, thigh: 70, calf: 48, foot: 240, footW: 90, arm: 38, hand: 32 });


  // Hose and conduit between the box stubs and the tower stubs (site.js run).
  const conduitRun = S.run('conduit');
  parts.push({ id: 'link-supply-hose', material: 'epdm', label: 'Supply hose, flexible, insulated', group: 'link', moves: 'stationary', kicker: 'Box to tower', colour: '#30405a', dims: `ID ${hp.id}, OD ${hp.od}, box Y ${hp.boxY} to tower Y ${hp.towerY}`, prims: [{ tube: { r: hp.od / 2, curve: true, points: S.run('hose') } }] });
  parts.push({ id: 'link-return-conduit', material: 'plastic-dark', label: 'Return conduit: cables + return air', group: 'link', moves: 'stationary', kicker: 'Box to tower', colour: '#1f2023', dims: `ID ${cp.id}, OD ${cp.od}, open inside at both ends, box Y ${cp.boxY} to tower Y ${cp.towerY}`, prims: [{ tube: { r: cp.od / 2, curve: true, points: conduitRun } }] });
  parts.push({ id: 'link-conduit-cables', label: 'Cables in the conduit', group: 'link', moves: 'stationary', kicker: 'Box to tower', colour: '#d0782b', dims: 'about 9 cables', prims: [{ tube: { r: 11, curve: true, points: conduitRun.map((p) => [p[0], p[1] - 13, p[2]]) } }] });
  return parts;
})();
