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
  // Site height of a Y value of the frame the new tower was converted in.
  const y = (v) => f1(v + dz);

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
  // Head: the steel top cover and lid (7850 kg/m3), the aluminium floor ring and rim (2700) and
  // the lining (elastomer foam 60 kg/m3 assumed).
  const H = P.head;
  const shellRing = (ro, ri, len, rho) => {
    const m = Math.PI * (ro * ro - ri * ri) * len * 1e-9 * rho;
    return { m, J: m * ((ro * ro + ri * ri) * 1e-6) / 2 };
  };
  const sum = (list) => list.reduce((a, b) => ({ m: a.m + b.m, J: a.J + b.J }), { m: 0, J: 0 });
  const stackHead = sum([
    shellRing(H.rOut, H.rIn, H.tubeTop - H.skirtY0, 7850), shellRing(H.rOut, 0, H.lidT, 7850),
    shellRing(H.rIn, H.skirtRing.rIn, H.skirtRing.h, 7850),
    shellRing(H.floorRout, H.floorRin, H.floorT, 2700),
    shellRing(H.floorRout, H.floorRout - H.rimT, H.rimTop - H.floorY - H.floorT, 2700),
    shellRing(H.rIn, H.lin, H.innerTop - H.wallY0, 60), shellRing(H.rIn, 0, H.tubeTop - H.innerTop, 60)
  ]);
  const head = stackHead;

  // Stage 1 of the air study (tower-network.js): both arrangements in the four design cases,
  // with a brush seal at the rotating joint; the open joint and the supply floor beside them.
  // The network still describes the tower before assembly 4 (its inputs are frozen there).
  function airStudy() {
    const N = Wiring.towerNetwork;
    const t = (v) => `${v.toFixed(1)}`;
    const pair = (rs, fn) => rs.map(fn).map(t).join(' / ');
    const open = N.pressure(N.FLOW.m3h);
    const seal = N.pressure(N.FLOW.m3h, { gapH: 0.3 });
    const study = N.study({ seal: true });
    const lines = [
      `Computed for the tower drawn before assembly 4 (steel body 355.6 x 4 with the riser, the head floor arc slot, ring plenum and nozzle, 8 mm skirt gap, 56 mm conduit): to redo for the assembly 4 air path. Zones well mixed (head, rotating tube, annulus, motor space, riser); ${N.FLOW.m3h} m3/h booster flow; motor ${N.LOADS.motor} W, camera ${N.LOADS.camera} W; supply 22 C in summer, 25 C in winter; 19 mm lining; single pane. Values below: cold in at the top (as drawn then) / cold in at the bottom, with a brush seal at the rotating joint.`
    ];
    study.forEach((s) => {
      const rs = s.results;
      lines.push(`${s.case.title}: inner pane ${pair(rs, (r) => r.T.glassIn)} C (loop dew point ${t(s.case.dpIn)} C), outer pane ${pair(rs, (r) => r.paneOutMargin)} K above the outside dew point, camera body ${pair(rs, (r) => r.T.camera)} C, motor ${pair(rs, (r) => r.T.motorBody)} C, head air ${pair(rs, (r) => r.T.head)} C; the air ${s.case.tAmb > 20 ? 'takes away' : 'brings'} ${pair(rs, (r) => Math.abs(r.gain))} W.`);
    });
    const humid = N.CASES.find((c) => c.id === 'summer-humid');
    const floor = N.supplyFloor(humid, N.ARRANGEMENTS[0], { seal: true });
    const head = study.map((s) => s.results[0].riHead);
    lines.push(`Rotating joint: with the open 4.7 mm head floor gap and the 8 mm skirt gap about ${Math.round(open.leak * 100)} % of the flow left there at ${t(open.p)} Pa, because the return conduit with its cables needed about ${Math.round(seal.p)} Pa for ${N.FLOW.m3h} m3/h. A brush seal brought the leak to about ${Math.round(seal.leak * 100)} % at ${Math.round(seal.p)} Pa.`);
    lines.push(`Buoyancy: in the rotating tube the forced flow wins (Richardson number below ${Math.max(0.1, Math.max(...study.map((s) => s.results[0].riTube))).toFixed(1)}); in the head buoyancy wins (Richardson ${t(Math.min(...head))}..${t(Math.max(...head))}).`);
    lines.push(`Result then: the arrangement hardly changes the camera and the motor (a few K); it decides the pane. Cold in at the top kept the pane 5-8 K warmer in winter and fog; in humid summer the pane stayed 3 K above the outside dew point while the supply was at least ${t(floor)} C. Assembly 4 keeps cold in at the top (at the window).`);
    return lines;
  }

  // Lowest lens height of the on-axis PoC chain with the motor above the reserve.
  const onAxis = S.reserve + (S.lensHeight - P.motorBottom);

  const sight = `Display only, layer Sight line (off at the start): the ${P.sector} deg working sector centred on home, facing away from the box, so the box does not limit its height (user 2026-11-23). ${V.blocked.length
    ? `At the lens height the box, its sun shield or the probe cover ${f0(V.width)} deg of a full turn (head angle ${V.blocked.map(([a, b]) => `${V.headAngle(a)} to ${V.headAngle(b)} deg`).join(', ')}).`
    : `At the lens height nothing reaches into the lens's field: the highest obstacle (${V.tallest.label}, top at Y ${f0(V.tallest.top)}) is ${V.tallest.margin} mm under it.`}`;

  const B = P.body;
  const BS = P.plinth.base;
  const D4 = P.duct;
  const sp = P.ports.supply;
  const rp = P.ports.ret;
  const notes = [
    { title: 'What is drawn', items: [`The camera tower beside this box, at its real place, after the new tower's third iteration of 2026-12-11 (SW-MI-00024678_2026-12-11, SolidWorks, Metal Industry; cad/TOWER_MI-24678; the user: this file is the authority, add what it lacks; against the second iteration: the rotating tube's two side windows at the top closed for the air flow, a cable buffer ring and its bracket, the head no longer turned, the lens support 8.5 mm lower), standing with its ${S.mi.plate} x ${S.mi.plate} base plate on levelling nuts ${S.anchor.tower.gap} mm over the ground (M${S.anchor.tower.rod} rods with locked nut pairs under and over it, the gap grouted; user 2026-12-10), which puts the window centre at Y ${S.lensHeight}. Fitted into it (tower-fit.js, user 2026-12-10): the assembly 4 supply duct (inline duct with its D100 stub in the new supply opening, Y branch, ring channel under the bearing housing; middle line left out, all mapped to the 10 mm wall), the assembly 4 mirror line on the new head floor, the user's mirror mount ST136 mount 3 shortened by 40 mm with a lens relief in its rib, on the head floor (cad/TOWER_MI-24678 mi-mount3), with the scanned mirror on it, a D80 return stub in the new return opening, and the hose and conduit to the new openings. The scanned camera stack stands in the new camera holder (the file's camera is a simple placeholder, layer New tower camera placeholder). Everything drawn before, the plinth and the placeholder base tube and the assembly 4 parts in their own place included, is in the layer Earlier tower (off), with the details still to fit to the new tower: lining, cable loop, bonding, TB3, sensors, window heater. The box stands as before (${S.box.gap} mm from the earlier main tube).`] },
    { title: 'New tower assembled (2026-12-10, measured on the models)', items: [
      `On its levelling nuts: base plate Y ${S.anchor.tower.gap}..${S.anchor.tower.gap + 15}, main tube 368 x 10 Y ${y(243.7)}..${y(843.7)}, 61840 at Y ${y(842.7)}..${y(866.7)}, head floor top Y ${y(881.7)}, window centre Y ${S.lensHeight} (assembly 4 had 1104.5 on its base). The head is a 419 x 5 tube with a 15 deg roof, its top at Y ${y(1199.1)}; the rain hood stands out of it to r ${S.mi.hoodR}.`,
      `Bottom reserve (${S.reserve} mm): on the ground the motor reaches down to Y ${y(266.9)}, the home and limit sensors sit at Y ${y(331.9)}..${y(401.7)} and the cable buffer at Y ${y(278.7)}..${y(318.7)}, below it; both openings towards the box are above it (return D${2 * S.ports.conduit.tower.hole} at Y ${S.ports.conduit.towerY}, supply D${2 * S.ports.hose.tower.hole} at Y ${S.ports.hose.towerY}), so the conduit and the hose run level from the box (user 2026-12-12).`,
      `Mirror and mount 3: the new tower file stood mount 3 35 mm low, its base through the head floor; drawn here shortened by 40 mm (walls and rib cut from below, base plate on the head floor round its opening, inner r 103), so the mirror centre is on the window centre (Y ${S.lensHeight}) and the beam, about 156 mm high at the pane, is centred on it. With the camera 35 mm lower the lens front (r up to 82.9) would reach 3.3 mm into the middle rib (inner face r 79): a relief of r 86 about the axis over Y ${y(938)}..${y(986)}, up to 7 mm deep in the 15 mm rib, leaves 3 mm round the lens front and at least 2.3 mm below it. The mirror's lowest edge is 11.8 mm above the lens. Mount 1.48 kg in aluminium (1.92 before).`,
      `Supply duct: the assembly 4 inline duct, Y branch and ring channel fit only without the middle line and about 12 mm shallower (drawn mapped from the 374 x 2 bore to the 368 x 10 one): inline Y ${y(563.7)}..${y(723.7)} with its D100 stub centred in the D120 opening, Y branch to Y ${y(798.7)}, ring channel Y ${y(798.7)}..${y(836.7)}, 2 mm under the bearing housing, whose two window-side kidney openings let the air up to the head floor's six. The inline duct passes the rotating tube with 3.5 mm; the lens support, 35 mm lower in the second iteration, now reaches r 109 at the duct's height (Y ${y(657.7)}..${y(706.2)}), 4 mm into its inner face (r 105) where it sweeps past. To redraw in CAD; how the ring channel seals against the housing is open.`,
      `Mirror line: lowered 8 mm onto the head floor (Y ${y(881.7)}); its top end (Y ${y(1036.4)}) stands 48 mm above the pane's lower edge and about 18 mm into the bottom of the beam: to reshape for this window.`,
      `Hose and conduit: the hose to a D${2 * S.ports.hose.tower.stubOut} supply stub in a D${2 * S.ports.hose.tower.hole} opening (Y ${S.ports.hose.towerY}, stub end r ${S.ports.hose.tower.end}); the conduit to a D${2 * S.ports.conduit.tower.stubOut} return stub in a D${2 * S.ports.conduit.tower.hole} opening (Y ${S.ports.conduit.towerY}, stub end r ${S.ports.conduit.tower.end}); both openings moved in the main tube (proposal to Metal Industry, user 2026-12-12), the file's D110 and D120 filled; one printed saddle flange round both stubs on EPDM grommets (placeholder).`,
      'Camera: the scanned stack sits in the new camera holder and against the new lens support (contact, no overlap).'
    ] },
    { title: 'Tube stack and service (earlier tower)', items: [
      `From below: plinth plate, the base tube ${BS.od} x ${BS.wall} (placeholder, user 2026-12-08: a base added for now) with ${P.plinth.lugs.n} lugs at each end, the main tube ${B.od} x ${B.wall} with its closed ${B.bottomT} mm bottom (Y ${f1(B.y0)}..${f1(B.y1)}, supply inlet and return stub towards the box) screwed down into the base, the top base in its top; the top cover ${H.od} x ${H.wall} hangs over the main tube top from Y ${f1(H.skirtY0)}, its roof cut at ${H.roof.deg} deg, high over the window, so rain runs off at the back.`,
      `Joints of assembly 4: the top cover's ${H.skirtRing.h} mm ring (r ${H.skirtRing.rIn}..${H.rIn}) sits on the main tube with no gap drawn; the running clearance and the seal there are open. Assembly 4 draws nothing that carries the top cover: a head floor ring on the top holder with an aluminium rim, the cover screwed to the rim (placeholder).`,
      'Service: drive off and locked out, unscrew the top cover and lift it off (window, mirror, camera, PTC); the main tube with the supply duct stays; the inner frame, the cable loop and the drive come out through its top after the top base.',
      `The inner frame (posts on r ${P.posts.r}, bottom deck within r ${B.frameR}) stands on the bottom lining (lining face r ${f1(B.lin)}) and ends under the top base.`
    ] },
    { title: 'User decisions of 2026-12-08', items: [
      'Take over from the tower assembly 4: the air path principle, the air ducts and channels (the runs rise from the box to the tower, which is fine), the heights (with a base added for now), the tube diameters and the joints.',
      'Lining only where no duct lies against the wall.',
      'The front glass stays the NiSi 6.6 x 6.6 in: the window of assembly 4 (a 6 in filter tray) is not taken.',
      'Drive: Leadshine EL8-EC; the gearbox KOFON KBG-MC (20 or 25, open), the motor ELM1H or ELM2H (open).'
    ] },
    { title: 'User decisions of 2026-11-23', items: [
      'Stationary shell, rotating head: the head tube itself hangs over the shell tube as a skirt below the rotating platform (no separate ring).',
      'No service door: the tower is a stack of tubes slid on from above and screwed; service by lifting the tubes off.',
      `Travel +-${P.travel} deg (user 2026-11-23; ${P.sector} deg working sector): limit switches ${P.limits.over} deg beyond each end, cable loop of ${P.loop.turns} turn.`,
      'Rotating tube and structure in metal (thermal expansion).',
      `Lens height (optical axis at the window) 800-1200 mm, the lower the better: drawn at ${S.lensHeight} mm (new tower; assembly 4 had 1104.5).`,
      `Bottom reserve against water from below: nothing open, no entry and no electrical part below ${S.reserve} mm (working assumption, to confirm).`,
      'No off-axis drive and no belt: the tower is not lowered at the cost of complexity; the lens height stays at the on-axis minimum.',
      'The tower faces away from the box; the sight line is shown for information only.',
      'Tower cables go straight to the -KF2 board through the conduit; no M12 socket at the box wall; no outside probe (the weather comes from a service).',
      'The climate unit blows freely into the box; a booster fan (-KF2 X21) at the hose stub carries the cold air into the tower and keeps it at overpressure.'
    ] },
    { title: 'User decisions of 2026-11-24', items: [
      'Head tube: a bought tube cut at an angle with a flat plate welded on as the lid (a hand weld is fine there), white powder coat (the 7 deg of then is 21.7 deg in assembly 4).',
      'Stationary tubes: the visible outer shell a thin-wall steel tube with white powder coat.',
      'Tower lining: 19 mm Kaiflex KKplus s1 (EN 13501-1 B-s1,d0), as in the box.',
      'As narrow as possible around the given camera tube (D200) and its 61840 bearing.',
      'Printed parts only where they have nothing to do with the rotation or with holding the camera, optics and mirror: those are metal (user 2026-11-26).'
    ] },
    { title: 'Rotating head without fencing (user 2026-11-23)', items: [
      'Nothing that stabs, cuts or pinches on the rotating part: the window sits in a pocket inside the tube (its top wall is the rain hood, no lip), the cover screws are low rounded button heads, the lid is welded on and ground flush, corners are rounded.',
      `Closing gap: assembly 4's skirt ring runs on the main tube (no gap drawn, ${Math.round(B.y1 - H.skirtY0)} mm of skirt over the main tube); the running clearance it gets decides the EN ISO 13857 check (20 mm of depth for a slot of 6-8 mm).`,
      'The head turns within its own cylinder: no part of it sweeps past a fixed object. Keep any other fixed object at head height either away from the head or at least 500 mm from it (EN ISO 13854, body).',
      'Drive measures to settle in the risk assessment: limited speed and torque (force at the head surface, ISO/TS 15066 as a reference), stop on a following error, mechanical end stops beyond the limit switches; STO from the emergency stop and the box door.'
    ] },
    { title: 'Air loop (assembly 4)', items: [
      `The climate unit blows freely into the box. The booster fan -GQ1 at the hose stub draws through a duct whose mouth faces the unit's cold outlet with an open gap (${S.duct.gap} mm from the wall, 60 mm from the lining face) and pushes the air through the insulated hose up to the tower's D${2 * sp.rStub} inlet stub at Y ${sp.y}: up the inline duct and the middle line on the box side of the main tube wall, the Y branch splits it in two up to the top base, the ring channel (r ${D4.ring.rIn}..${D4.ring.rOut}, Y ${f1(D4.ring.y0)}..${f1(D4.ring.y1)}) takes it round both ways to the window side, where the rotating mirror line picks it up and blows it up to the window. Back down the rotating tube past lens and camera, out of its arched openings into the annulus, out of the D${2 * rp.rStub} return stub at Y ${rp.y} through the return hose (cables inside) into the box and up to the unit intake.`,
      'Open in assembly 4: the sliding joint between the stationary ring channel and the rotating mirror line, the mirror line\'s top end (drawn for the smaller window, it runs into the NiSi pane\'s pocket and sleeve) and the pressure budget of the new path (the booster was sized for the old riser and nozzle).'
    ] },
    { title: 'Air arrangement study, stage 1: thermal network (before assembly 4)', items: airStudy() },
    { title: 'Main dimensions (earlier tower)', items: [
      `Main tube ${B.od} x ${B.wall} (Y ${f1(B.y0)}..${f1(B.y1)}, closed bottom), top cover ${H.od} x ${H.wall} (Y ${f1(H.skirtY0)}..${f1(H.top)} at the window edge), white powder coat; base tube ${BS.od} x ${BS.wall} (Y ${BS.y0}..${f1(BS.y1)}); ${P.insul} mm Kaiflex KKplus s1 where no duct lies on the wall, ${H.roofInsul} mm under the roof.`,
      `Window: one pane ${P.win.paneHalf * 2} x ${P.win.paneHalf * 2} x ${P.win.paneT}, clear ${P.win.clearHalf * 2} x ${P.win.clearHalf * 2}, centre at Y ${S.lensHeight}.`,
      `Tower stubs (assembly 4): supply D${2 * sp.rStub} x 2 at Y ${sp.y}, ${f1(sp.end - B.rOut)} mm out; return D${2 * rp.rStub} x 2 at Y ${rp.y}, ${f1(rp.end - B.rOut)} mm out. Hose and conduit as drawn so far: hose ID ${S.ports.hose.id} / OD ${S.ports.hose.od} from box Y ${S.ports.hose.boxY}, conduit ID ${S.ports.conduit.id} / OD ${S.ports.conduit.od} from box Y ${S.ports.conduit.boxY} (to resize for the D100 and D80 stubs).`,
      `Box bottom at Y ${S.box.base} (flood gap), top at Y ${S.box.y1}, sun shield roof at Y ${S.box.y1 + 42}.`,
      `Footprint (plan outline of the whole unit, layer Footprint): ${F.w} x ${F.l} mm = ${F.area.toFixed(2)} m2; on the ground stand the tower plinth ${P.plinth.plate} x ${P.plinth.plate} and the base frame feet.`,
      `Rotating tube about ${f1(tube.m)} kg, J about ${(Math.round(tube.J * 1000) / 1000)} kgm2 (204 x 2.0 stainless with the arches, steel journal ring, ${U.base} mm aluminium base disc). Head (top cover, lid, floor, rim, lining) about ${f1(stackHead.m)} kg and ${f1(stackHead.J)} kgm2 without the mirror line, mount, camera, lens and mirror.`
    ] },
    { title: 'Lens height and the drive chain (earlier tower)', items: [
      `Assembly 4 put the window centre at Y 1104.5, the mirror 9.3 mm above the PoC pose on the same drive chain. The main tube's closed bottom (Y ${f1(B.y0)}) leaves ${f0(P.tube.y0 - B.y0 - B.bottomT)} mm under the tube's base disc for the drive: the drawn PoC A6M60 reaches Y ${f1(P.motorBottom)}, below the bottom; a KOFON KBG-MC-20 (41.2 mm) with an ELM1H / ELM2H 400 W (88.8 mm) fits with about 25 mm to spare, a KBG-MC-25 (52 mm) does not without an opening in the bottom.`
    ] },
    { title: 'Camera and field of view', items: (() => {
      const C = V.camera;
      const Bm = V.beam;
      const mm = (a) => a.map((v) => Math.round(2 * v)).join(' x ');
      return [
        `${C.body} (${C.sensor.join(' x ')} mm sensor) with the ${C.lens}: ${C.focal} mm f/${C.fNumber}, field ${(2 * V.halfH).toFixed(2)} x ${(2 * V.halfV).toFixed(2)} deg. The drawn beam starts as the ${C.pupil} mm entrance pupil: ${mm(Bm.at(5000))} mm at 5 m, ${mm(Bm.at(10000))} mm at 10 m (layer Sight line).`,
        `Mirror: the scanned mirror (${Math.round(Bm.mirrorWidth)} mm wide, tested, accepted) clips the ${Math.round(2 * Bm.atMirror[0])} mm beam across; past it the beam is ${mm(Bm.atPane)} mm (across x up) at the pane.`,
        (() => {
          const g = (side) => V.glassCheck(side, 4);
          const a = g(167.64);
          const b = g(143.51);
          const pc = (v) => `${Math.round(v * 1000) / 10} %`;
          return `Front glass (square camera filter glass, 4 mm seat per side): 6.6 in (167.6 mm, clear ${Math.round(a.clear)} mm) lets ${pc(a.centre)} of the tested light through in the centre and ${pc(a.corner)} in the corner, so only the mirror limits the beam; 5.65 in (143.5 mm, clear ${Math.round(b.clear)} mm) lets ${pc(b.centre)} / ${pc(b.corner)} through, so it becomes a second stop. A 4 x 5.65 in filter would pass about half. Chosen: NiSi 6.6 x 6.6 in (user 2026-11-23, again 2026-12-08), drawn with frame, pocket and sleeve to suit (clear ${Math.round(2 * P.win.clearHalf)} mm).`;
        })(),
        'Drive chain: the teleconverter is already in the PoC stack (user 2026-11-23). The a9 III body is about 9 mm deeper than the a7 III of the PoC model (part of it the grip); its back has about 12 mm to the tube base disc, to check on the real body.'
      ];
    })() },
    { title: 'Sight line', items: [sight] },
    { title: 'Open questions', kind: 'question', items: [
      'Mirror mount 3: shortened by 40 mm and relieved round the lens front in this drawing (Calc/tower-2026-12-10/trim.py); the mount\'s designer to take the cut over (walls, rib, base joint, the lens relief).',
      'Supply inline duct: the lens support of the second iteration sweeps 4 mm into it; to redraw (r 112 or more at Y 657..706, or ending lower).',
      `New tower (MI 24678) on the ground: the motor, the limit sensors and the return opening lie in the bottom ${S.reserve} mm, and the conduit falls to the tower: a plinth under the base plate (lens height up by as much), openings and drive higher in the tube, or the reserve dropped?`,
      'New tower (MI 24678): the supply duct redrawn for the 10 mm wall (fitted here without the middle line, about 12 mm shallower), the ring channel sealed against the bearing housing, the mirror line reshaped for the NiSi window; stubs, flanges and seals for the two openings.',
      'New tower (MI 24678): lining, cable loop, bonding, TB3, motor and camera sensors and the window heater to fit again (layer Earlier tower).',
      `Tube sources: ${B.od} x ${B.wall} and ${H.od} x ${H.wall} (assembly 4) are no stock steel sizes and rolling is not one of our processes: which bought tubes, or which sizes instead (355.6 and 406.4 are EN sizes)?`,
      'Top cover carrier: assembly 4 draws none; drawn as a head floor ring on the top holder with a rim (placeholder). The skirt ring on the main tube: running clearance and seal.',
      'Mirror line top end: reshape it for the NiSi 6.6 in pane (it runs into the pocket and the sleeve now) so it blows up the inner pane face from below the clear aperture.',
      'Sliding joint between the ring channel (stationary) and the mirror line (rotating): seal, gap and leak; and the pressure budget of the new path for the booster.',
      'Drive bay: the main tube bottom leaves 155 mm under the tube base disc; KOFON KBG-MC-20 (fits) or -25 (needs an opening into the base), the motor, the bottom deck, TB3 and the cable loop to place again.',
      'Box side: the supply hose to D100 (bulkhead and booster stack) and the return to D80, and their spacing on the box wall; or a 100 / 80 reducer at the box.',
      'Roof lining: the mirror\'s back edge stands 11 mm under the 2 mm roof: 10 mm lining there, or none.',
      'Air study: the 3D runs on file are for the new tower on the ground as drawn on 2026-12-10 (no lining, the fitted supply duct, the feed lumped from the Y branch top) with the climate unit 570801201 and its real cut-outs; the stage 1 network behind the estimates between the runs still describes the tower before assembly 4. Run again after the lining, the duct and the window details are drawn.',
      'Loop flow: with the unit\'s real cold outlet (265 x 160 mm, about 1 m/s) the booster alone drives the loop, 25 m3/h; the earlier 32.5 m3/h came from the placeholder outlet (110 x 70 mm, 300 m3/h) blowing straight into the duct mouth, about +70 Pa at the booster intake. Open: a stronger booster, a hood that takes part of the outlet into the riser, or less resistance in the tower feed.',
      `Bottom reserve: is ${S.reserve} mm with no openings, entries or electrical parts below it right?`,
      'Sun shield on the box door side: left out, because it would cover the door.',
      'a9 III body in the PoC camera space: about 9 mm deeper than the a7 III, about 12 mm free above the tube base disc; check on the real body.',
      'Front glass NiSi 6.6 x 6.6 in (chosen): thickness, coating and supplier.'
    ] },
    { title: 'Not known, drawn as assumed', items: [
      'ZXS20 gearbox and its cast-iron adapter: no STEP, drawn from the webshop drawing.',
      'Motor connector direction, limit cam and switch positions.',
      'Climate unit air openings on the cabinet side and its outside grilles.',
      'The base tube, the head floor ring and rim: placeholders around assembly 4.'
    ] }
  ];

  const hoseMid = S.run('hose')[2];
  const conduitMid = S.run('conduit')[2];
  const labels = [
    { text: 'Top cover, rotating (new tower)', sub: '419 x 5, roof 15 deg', at: [2, 1110 + dz, 207.5] },
    { text: 'Skirt over the main tube top (new tower)', at: [2, 810 + dz, -191] },
    { text: 'Window: NiSi 6.6 in pane (new tower)', sub: `lens height ${S.lensHeight}`, at: [2, S.lensHeight - 35, -222] },
    { text: '45 deg mirror (scan) on mount 3', at: [2, 1072 + dz, -12] },
    { text: 'Mirror mount 3 (user)', sub: 'shortened 40 mm, on the head floor', at: [2, 940 + dz, 125] },
    { text: 'FE 600 mm lens (scan)', at: [2, 915 + dz, 60] },
    { text: 'Rotating tube (new tower)', sub: '203 x 8, machined', at: [2, 790 + dz, 104] },
    { text: 'Main tube (new tower)', sub: '368 x 10, base plate on the ground', at: [2, 600 + dz, -172] },
    { text: 'DN 125 supply stub, curtain branches, bulk spout', sub: 'printed, blue ASA (120 m3/h loop)', at: [2, 700 + dz, 150] },
    { text: 'Manifold (printed)', sub: 'under the bearing housing', at: [2, 818 + dz, -160] },
    { text: 'Annulus baffle ring', sub: '1.5 mm stainless, laser cut', at: [2, 497 + dz, -130] },
    { text: 'DN 100 return stub', sub: 'out of the motor space', at: [2, 309 + dz, 175] },
    { text: 'ELM1H + KBG-HF-25 (new tower)', at: [2, 300 + dz, -34] },
    { text: 'Supply hose', sub: `ID ${S.ports.hose.id}, OD ${S.ports.hose.od}`, at: [0, hoseMid[1] + 60, hoseMid[2]] },
    { text: 'Return hose (air only)', sub: `ID ${S.ports.conduit.id}, OD ${S.ports.conduit.od}`, at: [0, conduitMid[1] - 50, conduitMid[2]] },
    { text: `Bottom reserve ${S.reserve} mm`, sub: 'no openings or electrics below', at: [0, S.reserve, -260] },
    { text: 'Base frame + cradle', at: [S.box.d / 2, S.box.base - 30, S.box.z1 + 150] },
    { text: 'Footprint', sub: `${F.w} x ${F.l} mm, ${F.area.toFixed(2)} m2`, at: [F.x1, 0, F.z0] }
  ];

  const openItems = notes.find((n) => n.kind === 'question').items.map((text) => ({ topic: 'Camera tower', text }));

  return { notes, labels, openItems, tube, head, onAxis };
})();
