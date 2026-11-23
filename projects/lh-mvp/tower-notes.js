window.Wiring = window.Wiring || {};

// Notes, labels and open items of the tower and the site, shown in the 3D view's notes panel and
// the Open items section. Numbers come from site.js, towerParams and towerSight.
Wiring.towerNotes = (function () {
  'use strict';

  const S = Wiring.site;
  const P = Wiring.towerParams;
  const V = Wiring.towerSight;
  const dz = P.dz;
  const f0 = (v) => String(Math.round(v));
  const f1 = (v) => String(Math.round(v * 10) / 10);

  // Metal tube mass and inertia about the axis (aluminium 2700 kg/m3 assumed).
  const U = P.tube;
  const ring = (ro, ri, len) => {
    const m = Math.PI * (ro * ro - ri * ri) * len * 1e-9 * 2700;
    return { m, J: m * ((ro * ro + ri * ri) * 1e-6) / 2 };
  };
  const wall = ring(U.rOut, U.rOut - U.wall, U.y1 - U.y0 - U.base);
  const base = ring(U.rOut, 30, U.base);
  const tube = { m: wall.m + base.m, J: wall.J + base.J };
  // Head: mesh estimate of the tower sketch (its parts table, 14 head parts).
  const head = { m: 11.5, J: 0.50 };

  // Lowest lens height of the on-axis PoC chain with the motor above the reserve.
  const onAxis = S.reserve + (S.lensHeight - P.motorBottom);

  const sight = `Display only: the tower faces away from the box, so the box does not limit its height (user 2026-11-23). ${V.blocked.length
    ? `At the lens height the box, its sun shield or the probe cover ${f0(V.width)} deg of a full turn (head angle ${V.blocked.map(([a, b]) => `${V.headAngle(a)} to ${V.headAngle(b)} deg`).join(', ')}).`
    : `At the lens height nothing reaches into the lens's field: the highest obstacle (${V.tallest.label}, top at Y ${f0(V.tallest.top)}) is ${V.tallest.margin} mm under it.`}`;

  const notes = [
    { title: 'What is drawn', items: [`The camera tower sketch of 2026-11-23 beside this box, at its real place: the box ${S.box.gap} mm from the tower shell, hose and conduit between their stubs. PoC parts come from the PoC STEP (cad/TOWER_LH-POC-ASSY3), lifted ${P.chainLift} mm; new parts are simple solids. The PoC 400 x 400 frame is replaced by a round double-walled shell with two decks at the PoC plate heights (layer PoC frame).`] },
    { title: 'User decisions of 2026-11-23', items: [
      'Stationary shell, rotating head: the head caps the shell top with a skirt (labyrinth).',
      `Travel +-${P.travel} deg: limit switches at the end of travel, cable loop for 360 deg (${P.loop.turns} turns).`,
      'Rotating tube and structure in metal (thermal expansion): aluminium drawn, material open.',
      `Lens height (optical axis at the window) 800-1200 mm, the lower the better: drawn at ${S.lensHeight} mm.`,
      `Bottom reserve against water from below: nothing open, no entry and no electrical part below ${S.reserve} mm (working assumption, to confirm).`,
      'No off-axis drive and no belt: the tower is not lowered at the cost of complexity; the lens height stays at the on-axis minimum.',
      'The tower faces away from the box; the sight line is shown for information only.',
      'Tower cables go straight to the -KF2 board through the conduit; only the outside probe A1 has an M12 socket at the box wall.',
      'The climate unit blows freely into the box; a booster fan (-KF2 X21) at the hose stub carries the cold air into the tower and keeps it at overpressure.'
    ] },
    { title: 'Air loop', items: [`The climate unit blows freely into the box. The booster fan -GQ1 at the hose stub draws through a duct whose mouth faces the unit's cold outlet with an open gap (${S.duct.gap} mm assumed) and pushes the air through the insulated hose into the tower: riser, 360 deg channel in the stationary top cap, head floor, plenum, flat nozzle, the air curtain up the inner surface of the pane. Back down the tube past lens and camera, out at the tube base, past the bottom deck into the motor space, through the cable conduit (open inside at both ends) into the box and up to the unit intake.`] },
    { title: 'Main dimensions', items: [
      `Shell D${P.shell.rIn * 2} clear inside, D${P.shell.rOut * 2} outside, Y ${P.shell.y0}..${f0(P.shell.y1)}; head to Y ${f0(P.head.top)} (skirt D${(P.head.skirtR + 2) * 2}).`,
      `Window: one pane ${P.win.paneHalf * 2} x ${P.win.paneHalf * 2} x ${P.win.paneT}, clear ${P.win.clearHalf * 2} x ${P.win.clearHalf * 2}, centre at Y ${S.lensHeight}.`,
      `Hose ID ${S.ports.hose.id} / OD ${S.ports.hose.od}: box Y ${S.ports.hose.boxY}, tower Y ${S.ports.hose.towerY}. Conduit ID ${S.ports.conduit.id} / OD ${S.ports.conduit.od}: box Y ${S.ports.conduit.boxY}, tower Y ${S.ports.conduit.towerY}.`,
      `Box bottom at Y ${S.box.base} (flood gap), top at Y ${S.box.y1}, sun shield roof at Y ${S.box.y1 + 42}.`,
      `Head about ${f1(head.m)} kg, J about ${f1(head.J)} kgm2 (sketch mesh estimate); metal tube about ${f1(tube.m)} kg, J about ${(Math.round(tube.J * 1000) / 1000)} kgm2 (aluminium, ${U.wall} mm wall, ${U.base} mm base disc, assumed); the PoC printed tube was about 0.03 kgm2. Camera, lens, mirror and platform are not included.`
    ] },
    { title: 'Lens height and the drive chain', items: [
      `On-axis PoC chain (motor below the gearbox, camera and 600 mm lens looking up into the mirror): ${f0(S.lensHeight - P.motorBottom)} mm from the motor bottom to the lens axis, so the lowest lens height with the motor above the reserve is about ${f0(onAxis)} mm (drawn ${S.lensHeight}). It stays there (user 2026-11-23).`
    ] },
    { title: 'Sight line', items: [sight] },
    { title: 'Open questions', kind: 'question', items: [
      'Air into the rotating head: is the labyrinth channel with some leakage acceptable, or should the supply cross the rotation in a sealed rotary joint?',
      'Tube material and wall (aluminium 3 mm drawn); the head adds about 11.5 kg and 0.5 kgm2, which lowers the torsional resonance.',
      `Bottom reserve: is ${S.reserve} mm with no openings, entries or electrical parts below it right?`,
      'Sun shield on the box door side: left out, because it would cover the door.',
      'Booster fan type and size, and the open gap between its duct mouth and the unit outlet.'
    ] },
    { title: 'Not known, drawn as assumed', items: [
      'ZXS20 gearbox and its cast-iron adapter: no STEP, drawn from the webshop drawing.',
      'Motor connector direction (turned towards the conduit), tube base openings, limit cam and switch positions.',
      'Climate unit air openings on the cabinet side and its outside grilles.',
      'The newer PoC STEP lacks the tube, camera, lens, bearing and mirror; these come from the older export (its spacer overlaps the older tube base disc by 5.5 mm).'
    ] }
  ];

  const hoseMid = S.run('hose')[2];
  const conduitMid = S.run('conduit')[2];
  const labels = [
    { text: 'Rotating head', sub: 'caps the shell, rain skirt', at: [2, 1170 + dz, 207] },
    { text: 'Window: one pane + air curtain', sub: `lens height ${S.lensHeight}`, at: [2, S.lensHeight - 35, -212] },
    { text: '45 deg mirror (PoC)', at: [2, 1110 + dz, -12] },
    { text: 'FE 600 mm lens (PoC)', at: [2, 950 + dz, 60] },
    { text: 'Metal tube, rotating', sub: 'aluminium assumed', at: [2, 790 + dz, 104] },
    { text: 'Cable loop', sub: `+-${P.travel} deg`, at: [12, P.loop.y, -142] },
    { text: 'Stationary shell', sub: 'double wall, 30 mm insulation', at: [2, 520, -207] },
    { text: 'A6M60 + ZXS20 (PoC)', at: [2, 250 + dz, -28] },
    { text: 'Supply hose', sub: `ID ${S.ports.hose.id}, OD ${S.ports.hose.od}`, at: [0, hoseMid[1] + 60, hoseMid[2]] },
    { text: 'Return conduit', sub: `ID ${S.ports.conduit.id}, OD ${S.ports.conduit.od}`, at: [0, conduitMid[1] - 50, conduitMid[2]] },
    { text: `Bottom reserve ${S.reserve} mm`, sub: 'no openings or electrics below', at: [0, S.reserve, -260] },
    { text: 'Base frame + cradle', at: [S.box.d / 2, S.box.base - 30, S.box.z1 + 150] }
  ];

  const openItems = notes.find((n) => n.kind === 'question').items.map((text) => ({ topic: 'Camera tower', text }));

  return { notes, labels, openItems, tube, head, onAxis };
})();
