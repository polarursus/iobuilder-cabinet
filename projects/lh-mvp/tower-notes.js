window.Wiring = window.Wiring || {};

// Notes, labels and open items of the tower and the site, shown in the 3D view's notes panel and
// the Open items section. Numbers come from site.js, towerParams and towerSight.
Wiring.towerNotes = (function () {
  'use strict';

  const S = Wiring.site;
  const P = Wiring.towerParams;
  const V = Wiring.towerSight;
  const dz = P.dz;
  const F = Wiring.siteFootprint;
  const f0 = (v) => String(Math.round(v));
  const f1 = (v) => String(Math.round(v * 10) / 10);

  // Metal tube mass and inertia about the axis: the 204 x 2.0 stainless tube to buy (7900 kg/m3)
  // up to the journal step, the turned steel journal ring (7850), aluminium base disc (2700).
  const U = P.tube;
  const ring = (ro, ri, len, rho) => {
    const m = Math.PI * (ro * ro - ri * ri) * len * 1e-9 * (rho || 2700);
    return { m, J: m * ((ro * ro + ri * ri) * 1e-6) / 2 };
  };
  const J = U.journal;
  const full = ring(U.rOut, U.rOut - U.wall, J.y0 - U.y0 - U.base, 7900);
  // The arched openings take their share of the wall away.
  const open = U.arches.rows.reduce((s, [y0, y1]) => s + U.arches.openings.reduce((t, o) => t + o.w * (y1 - y0 - o.w) + Math.PI * o.w * o.w / 4, 0), 0);
  const kept = 1 - open / (2 * Math.PI * (U.rOut - U.wall / 2) * (J.y0 - U.y0 - U.base));
  const wall = { m: full.m * kept, J: full.J * kept };
  const base = ring(U.rOut - U.wall, U.hole, U.base);
  const journal = ring(J.rOut, J.rIn, U.y1 - J.y0, 7850);
  const tube = { m: wall.m + base.m + journal.m, J: wall.J + base.J + journal.J };
  // Head: mesh estimate of the tower sketch (its parts table, 14 head parts), with its double
  // wall, top and skirt ring swapped for the steel head tube and welded lid (7850 kg/m3), the
  // aluminium floor ring, rim and skirt ring (2700) and the lining (elastomer foam
  // 60 kg/m3 assumed).
  const H = P.head;
  const shellRing = (ro, ri, len, rho) => {
    const m = Math.PI * (ro * ro - ri * ri) * len * 1e-9 * rho;
    return { m, J: m * ((ro * ro + ri * ri) * 1e-6) / 2 };
  };
  const sum = (list) => list.reduce((a, b) => ({ m: a.m + b.m, J: a.J + b.J }), { m: 0, J: 0 });
  const sketchHead = sum([
    shellRing(224, 222, 367.3, 2700), shellRing(192, 190, 335.3, 2700), shellRing(192, 0, 2, 2700),
    shellRing(228, 0, 2, 2700), shellRing(230, 228, 49.7, 2700), shellRing(230, 166, 4, 2700),
    shellRing(222, 192, 335.3, 40), shellRing(222, 0, 30, 40)
  ]);
  const stackHead = sum([
    shellRing(H.rOut, H.rIn, H.tubeTop - H.skirtY0, 7850), shellRing(H.rOut, 0, H.lidT, 7850),
    shellRing(H.floorRout, H.floorRin, H.floorT, 2700),
    shellRing(H.floorRout, H.floorRout - H.rimT, H.rimTop - H.floorY - H.floorT, 2700),
    shellRing(H.rIn - 0.3, H.skirtRing.rIn, H.skirtRing.h, 2700),
    shellRing(H.rIn, H.lin, H.innerTop - H.wallY0, 60), shellRing(H.rIn, 0, H.tubeTop - H.innerTop, 60)
  ]);
  const head = { m: 11.5 - sketchHead.m + stackHead.m, J: 0.50 - sketchHead.J + stackHead.J };

  // Stage 1 of the air study (tower-network.js): both arrangements in the four design cases,
  // with a brush seal at the rotating joint; the open joint and the supply floor beside them.
  function airStudy() {
    const N = Wiring.towerNetwork;
    const t = (v) => `${v.toFixed(1)}`;
    const pair = (rs, fn) => rs.map(fn).map(t).join(' / ');
    const open = N.pressure(N.FLOW.m3h);
    const seal = N.pressure(N.FLOW.m3h, { gapH: 0.3 });
    const study = N.study({ seal: true });
    const lines = [
      `Zones well mixed (head, rotating tube, annulus, motor space, riser); ${N.FLOW.m3h} m3/h booster flow; motor ${N.LOADS.motor} W, camera ${N.LOADS.camera} W; supply 22 C in summer, 25 C in winter; ${P.insul} mm lining; single pane. Values below: cold in at the top (as drawn) / cold in at the bottom, with a brush seal at the rotating joint.`
    ];
    study.forEach((s) => {
      const rs = s.results;
      lines.push(`${s.case.title}: inner pane ${pair(rs, (r) => r.T.glassIn)} C (loop dew point ${t(s.case.dpIn)} C), outer pane ${pair(rs, (r) => r.paneOutMargin)} K above the outside dew point, camera body ${pair(rs, (r) => r.T.camera)} C, motor ${pair(rs, (r) => r.T.motorBody)} C, head air ${pair(rs, (r) => r.T.head)} C; the air ${s.case.tAmb > 20 ? 'takes away' : 'brings'} ${pair(rs, (r) => Math.abs(r.gain))} W.`);
    });
    const humid = N.CASES.find((c) => c.id === 'summer-humid');
    const floor = N.supplyFloor(humid, N.ARRANGEMENTS[0], { seal: true });
    const head = study.map((s) => s.results[0].riHead);
    lines.push(`Rotating joint: with the open 4.7 mm head floor gap and the ${P.gap} mm skirt gap about ${Math.round(open.leak * 100)} % of the flow leaves there at ${t(open.p)} Pa, because the return conduit with its cables needs about ${Math.round(seal.p)} Pa for ${N.FLOW.m3h} m3/h; the box would then draw outside air through its seals. A brush seal in the head floor gap brings the leak to about ${Math.round(seal.leak * 100)} % at ${Math.round(seal.p)} Pa, which the booster must deliver.`);
    lines.push(`Buoyancy: in the rotating tube the forced flow wins (Richardson number below ${Math.max(0.1, Math.max(...study.map((s) => s.results[0].riTube))).toFixed(1)}); in the head buoyancy wins (Richardson ${t(Math.min(...head))}..${t(Math.max(...head))}), so the head stratifies and the curtain on the pane needs the 3D check of stage 2.`);
    lines.push(`Result: the arrangement hardly changes the camera and the motor (a few K); it decides the pane. Cold in at the top keeps the pane 5-8 K warmer in winter and fog; in humid summer it cools the pane, which stays 3 K above the outside dew point while the supply is at least ${t(floor)} C. So the drawn arrangement stays, with the supply floor as a control rule, the joint sealed and at least ${N.FLOW.m3h} m3/h through the tube.`);
    return lines;
  }

  // Pressure budget of the air loop at the design flow: the curtain feed (towerNetwork.feed), the
  // return conduit with its cables (stage 1 curve); the riser and the hose come on top.
  function feedNote() {
    const N = Wiring.towerNetwork;
    const f = N.feed();
    const q = N.FLOW.m3h;
    let lo = 0;
    let hi = 1000;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (N.returnFlow(m, N.HYD) * 3600 > q) hi = m; else lo = m;
    }
    const F = P.feed;
    const area = (k) => Math.round(f.areas[k] * 1e6);
    return `Feed for a 92 mm booster: the head floor arc slot (${F.floorSlot.rOut - F.floorSlot.rIn} mm wide, ${F.floorSlot.phi[1]} deg; about ${area('floor')} mm2 over the riser top), the ring plenum (${area('ring')} mm2 each way round), the riser box (${area('rise')} mm2), the ${F.slotT} mm nozzle slot (${area('slot')} mm2) and the bypass (${F.bypass.holes} x D${F.bypass.d}, ${area('bypass')} mm2): at ${q} m3/h about ${f0(f.dp(q))} Pa, ${f0(100 * f.share)} % of the flow to the curtain at ${f1(f.slotV(q))} m/s, the rest through the bypass. The return conduit with its cables needs about ${f0(lo)} Pa; with the riser and the hose the booster has to give about 140-150 Pa at ${q} m3/h. A 92 x 25 mm 24 V high-pressure fan (San Ace 92HV class: 190-280 Pa at zero flow, 165-200 m3/h free) gives about that near a quarter of its free flow; a standard 92 mm fan (40-60 Pa at zero flow) does not. The drawn 3 x D14 holes and 4 mm slot needed about 740 Pa (stage 2).`;
  }

  // Lowest lens height of the on-axis PoC chain with the motor above the reserve.
  const onAxis = S.reserve + (S.lensHeight - P.motorBottom);

  const sight = `Display only, layer Sight line (off at the start): the ${P.sector} deg working sector centred on home, facing away from the box, so the box does not limit its height (user 2026-11-23). ${V.blocked.length
    ? `At the lens height the box, its sun shield or the probe cover ${f0(V.width)} deg of a full turn (head angle ${V.blocked.map(([a, b]) => `${V.headAngle(a)} to ${V.headAngle(b)} deg`).join(', ')}).`
    : `At the lens height nothing reaches into the lens's field: the highest obstacle (${V.tallest.label}, top at Y ${f0(V.tallest.top)}) is ${V.tallest.margin} mm under it.`}`;

  const notes = [
    { title: 'What is drawn', items: [`The camera tower sketch of 2026-11-23 beside this box, at its real place: the box ${S.box.gap} mm from the tower body tube, hose and conduit between their stubs. PoC parts come from the PoC STEP (cad/TOWER_LH-POC-ASSY3), lifted ${P.chainLift} mm; new parts are simple solids. The PoC 400 x 400 frame is replaced by two bought steel tubes with the lining inside (body and head, white powder coat) and an inner frame with two decks at the PoC plate heights (layer PoC frame).`] },
    { title: 'Tube stack and service', items: [
      `Built from below, every tube slid on from above, the upper tube outside the lower one, so no joint faces up: plinth with ${P.plinth.lugs.n} lugs, the body tube ${P.body.od} x ${P.body.wall} steel (hose and conduit stubs) over the lugs, the head tube ${H.od} x ${H.wall} steel with its welded lid; both white powder coat. The head top is cut at ${H.roof.deg} deg, high over the window, so rain runs off at the back, away from the window.`,
      `Static joints: ${P.screws.n} captive M${P.screws.d} screws of the body tube into the tapped lugs; the head tube on its aluminium rim with button-head screws into tapped holes (fixed guards: the screws stay on the tube when it is off). No door, no door switch and no tower closed sensor: the tower opens only with tools, after lockout; the body tube cannot come off while the head is on.`,
      `The head tube hangs ${Math.round(P.body.y1 - H.skirtY0)} mm over the body tube top; a ${H.skirtRing.h} mm aluminium ring in its bottom keeps an ${P.gap} mm gap and gives the skirt a deburred edge. Rain runs off the skirt edge outside the body, and the overpressure air leaks out through this gap, which keeps it dry and free of ice.`,
      'Service: drive off and locked out, unscrew the head and lift it off (window, mirror, camera, PTC); undo the hose and the conduit at the tower stubs, unscrew the body tube and lift it off with two people (cable loop, limit switches, decks, drive) (user 2026-11-24).',
      `The inner frame (floor, posts, decks, top cap, riser) stands on the plinth on its own within r ${P.body.frameR} (the lining face is at r ${P.body.lin}, the rest is room for the tube's tolerance), so the body tube slides over it.`
    ] },
    { title: 'User decisions of 2026-11-23', items: [
      'Stationary shell, rotating head: the head tube itself hangs over the shell tube as a skirt below the rotating platform (no separate ring).',
      'No service door: the tower is a stack of tubes slid on from above and screwed; service by lifting the tubes off.',
      `Travel +-${P.travel} deg (user 2026-11-23; ${P.sector} deg working sector): limit switches ${P.limits.over} deg beyond each end, cable loop of ${P.loop.turns} turn.`,
      'Rotating tube and structure in metal (thermal expansion).',
      `Lens height (optical axis at the window) 800-1200 mm, the lower the better: drawn at ${S.lensHeight} mm.`,
      `Bottom reserve against water from below: nothing open, no entry and no electrical part below ${S.reserve} mm (working assumption, to confirm).`,
      'No off-axis drive and no belt: the tower is not lowered at the cost of complexity; the lens height stays at the on-axis minimum.',
      'The tower faces away from the box; the sight line is shown for information only.',
      'Tower cables go straight to the -KF2 board through the conduit; only the outside probe A1 has an M12 socket at the box wall.',
      'The climate unit blows freely into the box; a booster fan (-KF2 X21) at the hose stub carries the cold air into the tower and keeps it at overpressure.'
    ] },
    { title: 'User decisions of 2026-11-24', items: [
      'Head tube: a bought tube cut at 7 deg with a flat plate welded on as the lid (a hand weld is fine there), white powder coat.',
      'Stationary tubes: the visible outer shell a thin-wall steel tube with white powder coat; a hidden inner layer of spiral duct is allowed (not drawn: with the 19 mm lining it costs one tube size).',
      'Tower lining: 19 mm K-Flex ST, as in the box.',
      'As narrow as possible around the given camera tube (D200) and its 61840 bearing.',
      'Printed parts only where they have nothing to do with the rotation or with holding the camera, optics and mirror: those are metal (user 2026-11-26).'
    ] },
    { title: 'Rotating head without fencing (user 2026-11-23)', items: [
      'Nothing that stabs, cuts or pinches on the rotating part: the window sits in a pocket inside the tube (its top wall is the rain hood, no lip), the head tube screws are low rounded button heads, the lid is welded on and ground flush, the skirt edge is the deburred aluminium ring, corners are rounded.',
      `No closing gap within reach: the aluminium ring in the skirt keeps a constant ${P.gap} mm gap to the body tube (${H.skirtRing.h} mm deep, then the wider skirt annulus), the skirt runs ${Math.round(P.body.y1 - P.head.skirtY0)} mm over the body tube; EN ISO 13857 asks 20 mm of depth for a slot of 6-8 mm (to confirm).`,
      'The head turns within its own cylinder: no part of it sweeps past a fixed object. Keep any other fixed object at head height either away from the head or at least 500 mm from it (EN ISO 13854, body).',
      'Drive measures to settle in the risk assessment: limited speed and torque (force at the head surface, ISO/TS 15066 as a reference), stop on a following error, mechanical end stops beyond the limit switches; STO from the emergency stop and the box door.'
    ] },
    { title: 'Air arrangement study, stage 1: thermal network', items: airStudy() },
    { title: 'Air loop', items: [
      `The climate unit blows freely into the box. The booster fan -GQ1 at the hose stub draws through a duct whose mouth faces the unit's cold outlet with an open gap (${S.duct.gap} mm from the wall, 60 mm from the lining face) and pushes the air through the insulated hose into the tower: up the riser in the annulus beside the rotating tube, out past the top deck and the 61840 housing into the opening of the stationary top cap, up through the arc slot in the head floor (over the riser top at every head angle) into the ring plenum on the head floor, round it to the front, up the riser box to the flat nozzle, the air curtain up the inner surface of the pane; holes in the plenum top at the back let the rest into the head. Back down the tube past lens and camera, out at the tube base, past the bottom deck into the motor space, through the cable conduit (open inside at both ends) into the box and up to the unit intake.`,
      feedNote()
    ] },
    { title: 'Main dimensions', items: [
      `Body tube ${P.body.od} x ${P.body.wall} steel (Y ${P.body.y0}..${f0(P.body.y1)}), head tube ${H.od} x ${H.wall} steel (Y ${f0(H.skirtY0)}..${f0(H.top)}), both white powder coat, ${P.insul} mm K-Flex ST inside; inner frame within r ${P.body.frameR} (lining face r ${P.body.lin}); cable loop under the tube's base disc, riser beside the rotating tube.`,
      `Window: one pane ${P.win.paneHalf * 2} x ${P.win.paneHalf * 2} x ${P.win.paneT}, clear ${P.win.clearHalf * 2} x ${P.win.clearHalf * 2}, centre at Y ${S.lensHeight}.`,
      `Hose ID ${S.ports.hose.id} / OD ${S.ports.hose.od}: box Y ${S.ports.hose.boxY}, tower Y ${S.ports.hose.towerY}. Conduit ID ${S.ports.conduit.id} / OD ${S.ports.conduit.od}: box Y ${S.ports.conduit.boxY}, tower Y ${S.ports.conduit.towerY}.`,
      `Box bottom at Y ${S.box.base} (flood gap), top at Y ${S.box.y1}, sun shield roof at Y ${S.box.y1 + 42}.`,
      `Footprint (plan outline of the whole unit, layer Footprint): ${F.w} x ${F.l} mm = ${F.area.toFixed(2)} m2; on the ground stand the tower plinth ${P.plinth.plate} x ${P.plinth.plate} and the base frame feet.`,
      `Head about ${f1(head.m)} kg, J about ${f1(head.J)} kgm2 (sketch mesh estimate with the steel head tube and lid); rotating tube about ${f1(tube.m)} kg, J about ${(Math.round(tube.J * 1000) / 1000)} kgm2 (204 x 2.0 stainless with the arches, steel journal ring, ${U.base} mm aluminium base disc); the PoC printed tube was about 0.03 kgm2. Camera, lens, mirror and platform are not included.`
    ] },
    { title: 'Lens height and the drive chain', items: [
      `On-axis PoC chain (motor below the gearbox, camera and 600 mm lens looking up into the mirror): ${f0(S.lensHeight - P.motorBottom)} mm from the motor bottom to the lens axis, so the lowest lens height with the motor above the reserve is about ${f0(onAxis)} mm (drawn ${S.lensHeight}). It stays there (user 2026-11-23).`
    ] },
    { title: 'Camera and field of view', items: (() => {
      const C = V.camera;
      const B = V.beam;
      const mm = (a) => a.map((v) => Math.round(2 * v)).join(' x ');
      return [
        `${C.body} (${C.sensor.join(' x ')} mm sensor) with the ${C.lens}: ${C.focal} mm f/${C.fNumber}, field ${(2 * V.halfH).toFixed(2)} x ${(2 * V.halfV).toFixed(2)} deg. The drawn beam starts as the ${C.pupil} mm entrance pupil: ${mm(B.at(5000))} mm at 5 m, ${mm(B.at(10000))} mm at 10 m (layer Sight line).`,
        `Mirror: the PoC mirror (${Math.round(B.mirrorWidth)} mm wide, tested, accepted) clips the ${Math.round(2 * B.atMirror[0])} mm beam across; past it the beam is ${mm(B.atPane)} mm (across x up) at the pane.`,
        (() => {
          const g = (side) => V.glassCheck(side, 4);
          const a = g(167.64);
          const b = g(143.51);
          const pc = (v) => `${Math.round(v * 1000) / 10} %`;
          return `Front glass (square camera filter glass, 4 mm seat per side): 6.6 in (167.6 mm, clear ${Math.round(a.clear)} mm) lets ${pc(a.centre)} of the tested light through in the centre and ${pc(a.corner)} in the corner, so only the mirror limits the beam; 5.65 in (143.5 mm, clear ${Math.round(b.clear)} mm) lets ${pc(b.centre)} / ${pc(b.corner)} through, so it becomes a second stop. A 4 x 5.65 in filter would pass about half. Chosen: 6.6 x 6.6 in (user 2026-11-23), drawn with frame, pocket and sleeve to suit (clear ${Math.round(2 * P.win.clearHalf)} mm).`;
        })(),
        'Drive chain: the teleconverter is already in the PoC stack (user 2026-11-23), so the lens height stays. The a9 III body is about 9 mm deeper than the a7 III of the PoC model (part of it the grip); its back has about 12 mm to the tube base disc, to check on the real body.'
      ];
    })() },
    { title: 'Sight line', items: [sight] },
    { title: 'Open questions', kind: 'question', items: [
      'Rotating joint: brush seal or lip seal in the head floor gap (stage 1: the open joint leaks most of the flow). Booster: a 92 mm high-pressure fan for about 145 Pa at 40 m3/h (check the chosen fan on its curve), or a wider return path (the cable conduit takes about a third of it).',
      'Loop air in winter: with the joint sealed the loop is not refreshed by dry outside air; keep its dew point low (desiccant in the box), else the pane needs about 40 W at -20 C, more than the 15-20 W PTC.',
      `Rotating tube: 204 x 2.0 stainless (bore D200; the PoC's D187 bore is the proven minimum for the camera stack) with a turned steel D200 journal ring, bore D172, for the 61840; price and stock on quote; the head adds about ${f1(head.m)} kg and ${f1(head.J)} kgm2, which lowers the torsional resonance.`,
      `Tube sources: no online price was found for thin-wall steel tube ${P.body.od} x ${P.body.wall} and ${H.od} x ${H.wall} (Timar Vasker lists ${H.od} x 6.3 and 457 x 6.3 line pipe per metre, to order): ask for quotes. A head tube of about 368-381 mm (not an EN size) would bring the head below 400 mm.`,
      'Tube laser: the largest diameter it takes decides whether the body and head tubes, the 7 deg cut and the window pocket opening can be cut in house.',
      `Skirt: is ${Math.round(P.body.y1 - H.skirtY0)} mm overlap with the ${P.gap} mm gap at the ${H.skirtRing.h} mm aluminium ring right for wind-driven rain and ice, and the slot depth for EN ISO 13857?`,
      'A plug at the head floor for the PTC and the window sensors, so the head can be lifted off.',
      `Bottom reserve: is ${S.reserve} mm with no openings, entries or electrical parts below it right?`,
      'Sun shield on the box door side: left out, because it would cover the door.',
      'Booster fan type and size, and the open gap between its duct mouth and the unit outlet.',
      'a9 III body in the PoC camera space: about 9 mm deeper than the a7 III, about 12 mm free above the tube base disc; check on the real body.',
      'Front glass 6.6 x 6.6 in camera filter glass (chosen): thickness, coating and supplier.'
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
    { text: 'Rotating head tube', sub: `${H.od} x ${H.wall} steel, lid welded at ${H.roof.deg} deg`, at: [2, 1150 + dz, H.rOut - 2] },
    { text: 'Skirt', sub: `${Math.round(P.body.y1 - H.skirtY0)} mm over the body, aluminium ring, ${P.gap} mm gap`, at: [2, H.skirtY0 + 15, -(H.rIn - 6)] },
    { text: 'Window in a pocket: one pane + air curtain', sub: `lens height ${S.lensHeight}`, at: [2, S.lensHeight - 35, P.win.frameZ0 - 5] },
    { text: '45 deg mirror (PoC)', at: [2, 1110 + dz, -12] },
    { text: 'FE 600 mm lens (PoC)', at: [2, 950 + dz, 60] },
    { text: 'Metal tube, rotating', sub: '204 x 2.0 stainless to buy', at: [2, 790 + dz, 104] },
    { text: 'Cable loop under the base disc', sub: `+-${P.travel} deg`, at: [2, P.loop.y, -70] },
    { text: 'Body tube, steel', sub: `${P.body.od} x ${P.body.wall}, ${P.insul} mm lining`, at: [2, 600, -(P.body.lin + 2)] },
    { text: 'Body tube on the plinth lugs', sub: 'captive screws', at: [2, P.body.screwY, -(P.body.rOut + 2)] },
    { text: 'Supply riser', sub: 'blue ASA, beside the rotating tube', at: [2, 600, 129] },
    { text: 'A6M60 + ZXS20 (PoC)', at: [2, 250 + dz, -28] },
    { text: 'Supply hose', sub: `ID ${S.ports.hose.id}, OD ${S.ports.hose.od}`, at: [0, hoseMid[1] + 60, hoseMid[2]] },
    { text: 'Return conduit', sub: `ID ${S.ports.conduit.id}, OD ${S.ports.conduit.od}`, at: [0, conduitMid[1] - 50, conduitMid[2]] },
    { text: `Bottom reserve ${S.reserve} mm`, sub: 'no openings or electrics below', at: [0, S.reserve, -260] },
    { text: 'Base frame + cradle', at: [S.box.d / 2, S.box.base - 30, S.box.z1 + 150] },
    { text: 'Footprint', sub: `${F.w} x ${F.l} mm, ${F.area.toFixed(2)} m2`, at: [F.x1, 0, F.z0] }
  ];

  const openItems = notes.find((n) => n.kind === 'question').items.map((text) => ({ topic: 'Camera tower', text }));

  return { notes, labels, openItems, tube, head, onAxis };
})();
