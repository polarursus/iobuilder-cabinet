window.Wiring = window.Wiring || {};

// Placement layout of the MVP electrical box in millimetres (project.js layout: 'placement'): the
// enclosure, the mounting plate, rails, wire ducts and every part of the box are placed; no
// conductor is routed, so the terminal blocks carry no clamp mapping yet. Plate coordinates start
// at the top left corner of the mounting plate; enclosure coordinates (walls, door, outside, air
// ducts) at the top left corner of the front view, z from the back wall towards the door. The box
// size, the climate unit and the hose and conduit stubs come from site.js (the interface with the
// camera tower). Sources and placeholders: projects/lh-mvp/DECISIONS.md, "Cabinet placement".
Wiring.cabinet = (function () {
  'use strict';

  const S = Wiring.site;
  const B = S.box;
  const A = S.ac;
  const hose = S.ports.hose;
  const conduit = S.ports.conduit;
  // Booster -GQ1: one ebm-papst 4114 N/2H8PU (IP54), 119 x 119 x 38 mm, M4 holes on 104.8 mm (ebm-papst
  // web data sheet: 24 V, 11 000 1/min, 120 W, 570 m3/h free, 1250 Pa shut-off), for the loop
  // sized as a whole for 120 m3/h (user 2026-12-14: a bigger fan, Calc/airflow-2026-12-14).
  const booster = { size: 119, depth: 38, pitch: 104.8 };
  const BH = booster.size / 2;
  const BP = booster.pitch / 2;
  // Box lining (user 2026-11-23): closed-cell elastomeric foam, 20 mm on the side walls, the top,
  // the bottom and the door, 10 mm on the back wall behind the mounting plate; fire rated
  // (user 2026-12-12): Kaiflex KKplus s1, EN 13501-1 B-s1,d0. The side walls are
  // flat over the first 377 mm of the depth; the front frame beyond (z 377-400) carries the door
  // seal on its land, and its clear opening is taken as 20 mm in from the box outline (assumed,
  // to measure). Rim strips 10 mm thick line the inner edges of that frame opening on the hinge
  // side, the top and the bottom up to 3 mm short of the door; the lock side and the corners the
  // lock bar reaches stay bare. The door piece fits inside the strips with 5 mm play and stops 5 mm
  // short of the lock bar path (x 540-575 on the door, assumed).
  const LINING = 20;
  const LINING_BACK = 10;
  const FLAT = 377;
  const RIM = 10;
  const PLAY = 5;
  const LOCK_BAR = 540;
  const LINING_FILL = '#5b6168';
  // Climate unit openings in the left wall, from the unit's cut-out drawing (site.js ac.cut):
  // z, y = the edges from the back wall and the box top, w along the depth, h the height.
  const cutOf = ([lo, hi]) => ({ z: A.zEnc + (A.w - A.cut.w) / 2, y: S.encY(B.base + A.bottom + hi), w: A.cut.w, h: hi - lo });
  const UNIT_RET = cutOf(A.cut.ret);
  const UNIT_COLD = cutOf(A.cut.cold);
  // The lining is cut once round both openings: the 50 mm of wall between them is less than
  // the two margins.
  const UNIT_BOTH = { z: UNIT_RET.z, y: UNIT_RET.y, w: UNIT_RET.w, h: UNIT_COLD.y + UNIT_COLD.h - UNIT_RET.y };
  // Lining cut-outs round the unit openings, stepped to flare towards the box: the wall layer
  // (the first 10 mm of the foam) keeps 30 mm round the opening, the face layer 45 mm. Above the
  // return opening the margin is 20 mm in both layers: the unit's top edge outside limits it
  // there (above it the wall is not shaded by the unit).
  const CUT_WALL = 30;
  const CUT_FACE = 45;
  const CUT_RET_TOP = 20;
  // Mounting plate NSYMM86 on the backstuds (offset from the back wall assumed, to measure).
  const PLATE = { w: 550, h: 750, x: 25, y: 25, standoff: 15 };
  // Hose stub: a PPS bulkhead (site.js hose.bulkhead): threaded body through the wall hole,
  // flange outside on an EPDM gasket, round nut inside.
  const BULK = hose.bulkhead;
  // Booster stack on the hose stub, from the bare right wall inwards (2026-11-24 draft): a PPS
  // seat plate clamped to the wall by the bulkhead nut, four posts of the seat at the fan's
  // 82.5 mm holes beside the nut, a silicone gasket on the nut face, the fan, a gasket, the
  // filter holder's transition from the fan face to the filter's frame.
  const STACK = { seat: 6, seatSize: 150, gasket: 2, transition: 35, wall: 2, post: 7 };
  const NUT_X0 = B.w - STACK.seat - BULK.nutT;
  const FAN1_X1 = NUT_X0 - STACK.gasket;
  const FAN1_X0 = FAN1_X1 - booster.depth;
  const HOSE_Y = S.encY(hose.boxY);
  const HOSE_Z = S.encZ(hose.x || 0);
  // Cold air baffle: from the left lining 150 mm into the box.
  const BAFFLE_W = 150;
  // Cold air deflector plates (trial), enclosure boxes [x0, x1, y0, y1, z0, z1] with y up from
  // the box bottom.
  const DEFLECT = [];
  // Tower return path (air only, 120 m3/h): a printed foot over the DN 100 return stub low on the
  // right wall, a flat printed duct straight up the right lining in the 46 mm between the drive
  // and the lining, behind the booster stack and in front of V3, and a printed head at 690-750 mm
  // over the box bottom open towards the unit side: the return air comes in under the box top at
  // the right and sweeps along the top to the unit's intake (DECISIONS box-return-duct), while
  // the return stays under the hose (box-stub-order). The duct's air 42 x 139 mm (about a DN 86).
  const COND_Y = S.encY(conduit.boxY);
  const RET = { x0: 533, x1: B.w - LINING - 2, head: { y0: B.h - 750, y1: B.h - 690 }, foot: { z0: 145, z1: 255, below: 56, above: 56 }, up: { z0: 76, z1: 219 }, wall: 2 };
  // Air boxes (x, y from the top, z) of the printed return fittings.
  const RET_AIR = {
    foot: [RET.x0, RET.x1, COND_Y - RET.foot.above, COND_Y + RET.foot.below, RET.foot.z0, RET.foot.z1],
    up: [RET.x0, RET.x1, RET.head.y1, COND_Y - RET.foot.above, RET.up.z0, RET.up.z1],
    head: [RET.x0, RET.x1, RET.head.y0, RET.head.y1, RET.up.z0, RET.up.z1]
  };
  // Booster filter (user 2026-12-13: a cylindrical filter, so it does not throttle the fan):
  // Philips FY0611/30 NanoProtect HEPA (the Air Purifier 600 Series' filter), 166 mm across and
  // 154 mm long (Philips data sheet); its bore is not published (D100 drawn as a placeholder, to
  // measure on the filter). It lies along the box width, coaxial with the fan, its closed end
  // towards the climate unit: the box air goes in round its mantle and out through its bore into
  // the fan. It hangs on a printed funnel (PC/ABS FR V0; user 2026-12-13: a funnel mount on the
  // fan): a 92 mm square plate on the fan's inlet face with a D88 opening (four M4 screws through
  // the fan into the seat posts), a neck that turns from the fan's square to round within the
  // fan's outline while it runs beside the return hose, a cone that widens at 45 deg past the
  // hose to a cup the filter's open end sits in (its rim locates the filter, a closed-cell foam
  // ring on the cup floor seals its end face), and a spider in the neck holding an M6 tie rod
  // that runs through the bore to a printed end cap with a wing nut. Inside, the air from the
  // bore narrows smoothly to the fan.
  const CYL = { d: 166, len: 154, bore: 100, capT: 5, cap: 172 };
  const FUN = { plate: 4, wall: 2, coneWall: 3.5, rc: 5, clear: 4, cup: 12, cupWall: 2, gasket: 3, seal: 70, neck: 60, fanOpen: 57 };
  FUN.rCup = CYL.d / 2 + 1 + FUN.cupWall;
  const FUN_X1 = FAN1_X0 - STACK.gasket;
  const NECK_X0 = RET.x0 - FUN.clear;
  const CONE_X0 = NECK_X0 - (FUN.rCup - FUN.neck);
  const FUN_X0 = CONE_X0 - FUN.cup;
  const CYL_X1 = CONE_X0 - FUN.gasket;
  const CYL_X0 = CYL_X1 - CYL.len;
  const CAP_X0 = CYL_X0 - CYL.capT;
  // The funnel as drawn: a loft along the box width (enclosure x) about the fan axis, sections
  // at enclosure x (radii about the axis; the fan end a rounded square), the foam ring and the
  // spider; and its radius profile for the air model (the outside of its wall).
  const FUN_C = [B.h - HOSE_Y, HOSE_Z];
  const funnelPrims = () => {
    const n = 120;
    const ang = Array.from({ length: n }, (_, i) => (i * 360) / n);
    const square = (h, rc) => ang.map((a) => Math.round(Wiring.loftShape.squareR(h, rc, a) * 100) / 100);
    const rCupIn = FUN.rCup - FUN.cupWall;
    const along = { rotY: 90, move: [0, FUN_C[0], FUN_C[1]] };
    const hub = 6;
    const spokes = [0, 120, 240].map((a) => {
      const u = Math.sin(a * Math.PI / 180);
      const v = Math.cos(a * Math.PI / 180);
      return { cyl: { r: 2, a: [NECK_X0 + 8, FUN_C[0] + hub * v, FUN_C[1] - hub * u], b: [NECK_X0 + 8, FUN_C[0] + (FUN.neck - 3) * v, FUN_C[1] - (FUN.neck - 3) * u] } };
    });
    return [
      Object.assign({ loft: { n, sections: [
        { z: FUN_X0, rIn: rCupIn, rOut: FUN.rCup },
        { z: CONE_X0 - 1, rIn: rCupIn, rOut: FUN.rCup },
        { z: CONE_X0, rIn: FUN.rCup - FUN.coneWall, rOut: FUN.rCup },
        { z: NECK_X0, rIn: FUN.neck - FUN.coneWall, rOut: FUN.neck },
        { z: FUN_X1 - FUN.plate, rIn: FUN.fanOpen, rOut: square(FUN.neck, FUN.rc) },
        { z: FUN_X1, rIn: FUN.fanOpen, rOut: square(FUN.neck, FUN.rc) }
      ] } }, along),
      Object.assign({ loft: { sections: [CYL_X1, CONE_X0].map((z) => ({ z, rIn: FUN.seal, rOut: rCupIn })) }, material: 'foam-black' }, along),
      { cyl: { r: hub, a: [NECK_X0 + 2, FUN_C[0], FUN_C[1]], b: [NECK_X0 + 14, FUN_C[0], FUN_C[1]] } },
      ...spokes
    ];
  };
  const FUN_PROFILE = { axis: 'x', c: FUN_C, r: [[FUN_X0, FUN.rCup], [CONE_X0, FUN.rCup], [NECK_X0, FUN.neck], [FUN_X1, FUN.neck]] };
  // Dehumidifier -EC2 (ELMEKO MSE 20) and its drain, enclosure frame (y up from the box bottom):
  // upright on a bent bracket along the left lining, low in the front corner under the climate
  // unit's cold outlet, its outlet towards the box middle; its manual asks for the hose nipple
  // down and 80 mm free over it (intake) and in front of it (outlet). The condensate falls all
  // the way to the drain in the gland plate, which stands 14 mm clear of the base frame's beam.
  const DEHUM = { x: [24, 91], y: [130, 254], z: [290, 354] };
  const DRAIN = { x: 88, z: 290 };
  // Overheat thermostat -FT1 of -EB3 on the heater's own rail, 37 mm beside the heater.
  const LIMIT = { x: [360, 393], y: [112, 172], z: [275, 316] };
  const upBox = (ref, label, b, extra) => encBox(ref, label, b.x, [B.h - b.y[1], B.h - b.y[0]], b.z, extra);
  const round = (r) => ({ y: [HOSE_Y - r, HOSE_Y + r], z: [HOSE_Z - r, HOSE_Z + r] });

  // Terminal blocks of one designation in a row, closed by its end plate.
  const block = (ref, types, end) => types.map((part) => ({ ref, part })).concat(end ? [{ ref, part: end }] : []);
  const size = (ref, label) => Object.assign({ ref, label }, Wiring.parts.sizeOf(ref));
  // A device with no chosen part: a box of assumed size, marked as placeholder.
  const placeholder = (ref, label, w, h, d, railAt, what) => ({ ref, label, w, h, d, railAt, note: `placeholder, ${w} x ${h} x ${d} mm assumed: ${what}` });
  // NSYAEFPFSC wall lug (74 x 42 mm, 12 mm off the wall) on a corner of the back.
  const lug = (ref, x, y, label) => ({ ref, context: true, title: 'NSYAEFPFSC rear lug', x, y, w: 42, h: 74, z: -12, d: 12, label, note: 'factory rear lug of the S3D; the sun shield is fixed to the four lugs, no new holes in the box' });
  // Front-mount M12 socket of a -KF2 field cable (Phoenix SACC-E-M12FS, M16 thread, 0.5 m leads).
  // Round stub of a site.js port in the tower-facing wall (right wall), its axis on the box mid
  // depth: z = edge from the back wall, y = top edge in the drawing.
  const stub = (ref, port, label, tag, inside) => ({
    ref, label, tag, wall: 'right', round: true, w: port.stubOut * 2, h: port.stubOut * 2,
    z: S.encZ(0) - port.stubOut, y: S.encY(port.boxY) - port.stubOut, in: inside, out: S.stubs ? B.z0 - S.stubs.box : 30,
    note: `stub D${port.stubOut * 2} for the ${port.id} / ${port.od} mm run at Y ${port.boxY} (site.js)`
  });

  // A box given by its enclosure coordinates (x from the left wall, y from the box top, z from
  // the back wall) as a part fixed on the mounting plate (plate x, y and the raise above it).
  const encBox = (ref, label, [x0, x1], [y0, y1], [z0, z1], extra) => Object.assign({
    ref, label, x: x0 - PLATE.x, y: y0 - PLATE.y, w: x1 - x0, h: y1 - y0, raise: z0 - PLATE.standoff, d: z1 - z0
  }, extra || {});
  // Opening round a unit opening with a margin (top: the margin above it), in side wall terms.
  const cutAround = (o, margin, top) => ({ z0: o.z - margin, z1: o.z + o.w + margin, y0: o.y - top, y1: o.y + o.h + margin });
  // One layer of side wall lining (x, w across the wall) over the flat part of the wall, with
  // rectangular holes (z0, z1 along the depth, y0, y1 from the box top; holes apart in height);
  // strips under 3 mm left beside a hole are dropped.
  const sideLayer = (x, w, holes, note) => {
    const out = [];
    const band = (y0, y1, spans) => spans.forEach(([z0, z1]) => {
      if (y1 > y0 && z1 - z0 >= 3) out.push({ ref: 'lining', label: false, fill: LINING_FILL, x, y: y0, w, h: y1 - y0, z: z0, d: z1 - z0, note });
    });
    let y = 0;
    holes.slice().sort((a, b) => a.y0 - b.y0).forEach((h) => {
      band(y, h.y0, [[LINING_BACK, FLAT]]);
      band(h.y0, h.y1, [[LINING_BACK, h.z0], [h.z1, FLAT]]);
      y = h.y1;
    });
    band(y, B.h, [[LINING_BACK, FLAT]]);
    return out;
  };

  return {
    enclosure: {
      h: B.h, w: B.w, d: B.d,
      mounting: 'wall',
      material: 'steel',
      k: 5.5,
      part: 'Schneider Spacial S3D NSYS3D8640P, steel, plain door, 800 x 600 x 400 mm (H x W x D), IP66, IK10, with mounting plate NSYMM86 (proposed by Claude from the user request of 2026-11-23, its height set by the OC 8708 then; the 830 mm OC 5708 hangs 40 mm below it on the cradle)'
    },
    // NSYMM86: 750 x 550 mm by the S3D rule (plate B-50 x A-50), on the four M8 backstuds,
    // centred. Its offset from the back wall is assumed, to measure.
    plate: PLATE,
    // Door lock rods (3 mm double bar), gasket and the gutter-shaped front frame: assumed.
    doorClearance: 25,
    // The door is hinged on the climate unit side (left, assumed; the hinge side is open) and is
    // drawn open to 90 deg (Open door toggle).
    doorSwing: { hinge: 'left', angle: 90 },
    railHeight: 7.5,
    cableBend: 60,
    reserveTarget: 0.2,
    stockLengths: { rail: 2000, duct: 2000 },

    parts: Wiring.parts.catalogue([
      'TB-2.5', 'TB-2.5-N', 'TB-PE', 'TB-2.5-Q', 'TB-2.5-Q-N', 'TB-PE-Q', 'TB-DIODE-V3', 'TB-FUSE-WSI',
      'END-PLATE', 'END-PLATE-Q', 'END-PLATE-V3', 'END-STOP', 'STANDOFF'
    ]),

    // Wire ducts 40 x 60 (size to confirm with the conductor count): D1 along the top, V2 down
    // the left side in the free zone in front of the climate unit's openings (flat on the plate,
    // nothing else stands there: user 2026-12-12), D4 between -KF2 and the supply row, V3 down the
    // right side, D6 above the mains rail and V1 beside the mains rail from the gland plate up to
    // D6. carries: the circuits each duct
    // takes (EMC segregation; not read by the engine). 230 V stays in D6; the conduit enters low on
    // the right wall into the return duct's foot, and the cables leave the foot at its back,
    // where V3 meets D6: the braided signal bundle up V3 and along D1 to -KF2, -KF1, -KF5 and
    // down V2, the motor cable along D6 to -TA1, apart from the signals.
    ducts: [
      { id: 'D1', x: 0, y: 0, w: 550, h: 40, size: '40 x 60', carries: 'the braided tower signal bundle from V3 to -KF2, -KF1, -KF5 and V2; network' },
      { id: 'V1', x: 0, y: 590, w: 40, h: 160, size: '40 x 60', carries: 'the -TF1 antenna leads and the signal lamp cable -WG39 from the gland plate up to D6 (then along the top of D6, outside it, to -TF1); no 230 V' },
      { id: 'V2', x: 40, y: 40, w: 40, h: 510, size: '40 x 60', carries: 'the -KF1 network and DC plugs (its I/O edge faces V2), signals and DC from D1 and D4 to the left end of R2; no 230 V, no motor cable' },
      { id: 'D4', x: 80, y: 310, w: 430, h: 40, size: '40 x 60', carries: 'between the top row (-TF1, -XD3, -KF5, the drive) and the middle row (-KF2 with -KF1, the supplies): 24 V and 12 V DC, signals, the -TF1 network' },
      { id: 'V3', x: 510, y: 40, w: 40, h: 510, size: '40 x 60', carries: 'the braided tower signal bundle from the return duct foot up to D1, -KF5 and drive I/O, EtherCAT, 24 V and 12 V DC to -KF5 and the drive electronics, the booster lead from D1 to -GQ1; no motor cable, no 230 V' },
      { id: 'D6', x: 40, y: 550, w: 510, h: 40, size: '40 x 60', carries: '230 V of R3 and the drive feed, the motor cable -WD2 from the return duct foot to -TA1' }
    ],

    // y = rail centre line; zone = free height between the ducts (or parts) above and below.
    rails: [
      {
        id: 'R1', title: 'Image processing computer', x: 334, y: 137, length: 93, zone: [40, 243],
        items: [
          { part: 'END-STOP' },
          size('KF5', 'KF5 iEP-6020E'),
          { part: 'END-STOP' }
        ]
      },
      {
        id: 'R4', title: '5G router, 24 V distribution, overheat thermostat', x: 100, y: 163, length: 230, zone: [40, 310],
        items: [
          // -TF1 upright (user 2026-11-25: the antennas could not be plugged in when it lay along
          // the rail): the 130.4 mm width along the rail, the 103.4 mm length upright, the
          // Ethernet and power front up towards D1, the antenna sockets down towards D4; its sides
          // carry no sockets. In the top row with the drive and -KF5 (user 2026-12-12: the board
          // and the industrial PC in the middle row).
          placeholder('TF1', 'TF1 5G router', 130.4, 103.4, 42.6, 51.7, 'Teltonika RUTC50 (130.4 x 42.6 x 103.4 mm, W x H x D, Teltonika wiki) on its DIN rail kit, bottom face to the rail, upright: Ethernet and power front up, antenna sockets down; the kit and its position on the bottom are assumed (centred), the kit depth is not published'),
          { gap: 5 },
          { part: 'END-STOP' },
          // Fuse terminals FC7 and FC8 of the emergency stop chain and the limit switches, fed
          // straight from -TB1 (user 2026-12-23: no safety function on the control board).
          { ref: 'XD3', part: 'TB-FUSE-WSI', term: 'FC7 (L+ in)', clamps: ['IN7', 'FC7'] },
          { ref: 'XD3', part: 'TB-FUSE-WSI', term: 'FC8', clamps: ['IN8', 'FC8'] },
          ...block('XD3', ['TB-2.5-Q', 'TB-2.5-Q', 'TB-2.5-Q', 'TB-2.5-Q'], 'END-PLATE-Q'),
          { part: 'END-STOP' },
          // Overheat thermostat of the climate unit (user 2026-12-16), in the warm air of the top
          // row that the unit takes in; only 24 V on it, its contactor -QA2 is on R3.
          { gap: 5 },
          size('FT2', 'FT2 thermostat 55 C'),
          { part: 'END-STOP' }
        ]
      },
      {
        id: 'R2', title: '24 V and 12 V supplies', x: 412, y: 450, length: 98, zone: [350, 550],
        items: [
          // The supplies in the middle row right of -KF2, where the plume of the heater -EB3 below
          // rises (they take 85 C). -TB2 beside -TB1 (user 2026-11-25: "move the 12 V power supply
          // up one"), 5 mm apart (Mean Well side clearance; both run far below full load).
          { part: 'END-STOP' },
          size('TB2', 'TB2 12 V 120 W'),
          { gap: 5 },
          size('TB1', 'TB1 24 V 480 W'),
          { part: 'END-STOP' }
        ]
      },
      {
        id: 'R3', title: 'Incoming supply, SPD, energy meter, RCCB, MCBs, N distribution, drive and climate unit contactors, PE and outgoing 230 V terminals, limit switch terminals', x: 45, y: 670, length: 500, zone: [590, 750],
        items: [
          { part: 'END-STOP' },
          ...block('XD1', ['TB-2.5', 'TB-2.5-N', 'TB-PE'], 'END-PLATE'),
          { gap: 3 },
          size('FA1', 'FA1 SPD'),
          size('PG1', 'PG1 energy meter'),
          size('FB1', 'FB1 RCCB type F'),
          size('FC1', 'FC1'),
          size('FC2', 'FC2'),
          size('FC3', 'FC3'),
          size('FC4', 'FC4'),
          size('FC5', 'FC5'),
          size('FC6', 'FC6 spare'),
          { gap: 3 },
          ...block('XD9', ['TB-2.5-Q-N', 'TB-2.5-Q-N'], 'END-PLATE-Q'),
          { gap: 5 },
          size('QA1', 'QA1 drive contactor'),
          { gap: 5 },
          size('QA2', 'QA2 climate unit contactor'),
          { gap: 3 },
          ...block('XE1', ['TB-PE-Q', 'TB-PE-Q', 'TB-PE-Q'], 'END-PLATE-Q'),
          ...block('XD2', ['TB-2.5', 'TB-2.5-N', 'TB-PE', 'TB-2.5', 'TB-2.5-N', 'TB-PE'], 'END-PLATE'),
          { part: 'END-STOP' },
          // The 24 V limit switch terminals at the right end, apart from the 230 V ones, beside
          // the conduit that brings the limit switch cables (moved from R2 for -TF1).
          { gap: 10 },
          ...block('XD5', ['TB-2.5', 'TB-2.5', 'TB-2.5', 'TB-2.5', 'TB-2.5', 'TB-2.5'], 'END-PLATE'),
          { part: 'END-STOP' },
          // Level relay of the leak sensor -BL1 (its probe lies on the box floor), with the 24 V
          // terminals and near the floor (user 2026-11-25).
          { gap: 5 },
          placeholder('BL1', 'BL1 leak relay', 17.6, 90, 64, 45, 'ELKO EP HRH-5 level relay, 1 module (90 x 17.6 x 64 mm assumed from the ELKO 1-module housing)')
        ]
      }
    ],

    // Devices fixed on the plate. -KF2 (rev 0.3, 270 x 152 mm, notched left edge) stands on
    // 9 x M4 x 20 mm standoffs at its mounting holes H1-H9 (kf2-board.json, board y turned to
    // plate y: plate y = 152 - board y); its box runs from the board underside to its tallest
    // part (13.3 mm, rev 0.3 STEP). -KF1 hangs upside down on -KF2 (heatsink towards the door) on
    // 4 x M2.5 x 11 mm standoffs from the -KF2 top (21.6 mm) to its component side (32.6 mm):
    // its body box from its lowest part over -KF2 (CN8, 23.8 mm) to the heatsink top (52.4 mm),
    // and its I/O band through the notch from 4.8 mm (15.2 mm below the -KF2 bottom) to the
    // component side, from the DC jack face (6.9 mm left of the -KF2 edge) to the RJ45 backs
    // (board x 28.5). Drive clearances of the drawn A6 (its manual 2.2).
    free: [
      {
        ref: 'KF2', label: 'KF2 control board', x: 138, y: 388, w: 270, h: 152, d: 13.3, raise: 20,
        where: 'on 9 x M4 x 20 mm standoffs on the mounting plate (each an RF bond to the plate)',
        note: 'rev 0.4: every standoff is a plated hole of its own (CHASSIS_Hn) on bare plate metal, with a 4.7 nF 1 kV capacitor to M beside it; H5 also takes the bus 3 shield (X42.5). Phoenix SKS 8-D shield clamps on the bare plate beside the board near X49 (right edge, CAN cable -WG40); its shield is earthed at this end only (placement proposal)',
        standoffs: { d: 8.1, at: [[5.5, 146.5], [264.5, 146.5], [264.5, 5.5], [5.5, 5.5], [96, 34], [162, 90], [8.5, 126.5], [79, 104], [217, 119]] }
      },
      {
        ref: 'KF1', label: 'KF1 UP Squared TWL', x: 138, y: 399.4, w: 90, h: 85.6, d: 28.6, raise: 23.8,
        where: 'upside down on -KF2, heatsink towards the door, on 4 x M2.5 x 11 mm standoffs',
        note: 'board 85.6 x 90 mm, CN8 straight into the -KF2 J1 socket; I/O edge (DC jack, USB, HDMI, 2x GbE) to the left through the notch: angled RJ45 and DC plugs towards V2 (USB and HDMI for service only)',
        standoffs: { d: 5.8, from: 21.6, to: 32.6, on: 'KF2', at: [[3.5, 5.5], [37.5, 81.5], [86.5, 81.5], [86.5, 23.5]] }
      },
      {
        ref: 'KF1', label: 'KF1 I/O band', x: 131.1, y: 408.25, w: 35.4, h: 70.75, d: 27.8, raise: 4.8,
        where: 'UP I/O connectors through the notch in the -KF2 left edge, down to 15.2 mm below the -KF2 bottom',
        note: 'DC jack face 6.9 mm, RJ45, USB and HDMI faces 1.3 mm left of the -KF2 edge (UP STEP): 51 mm and 56.7 mm to duct V2 for the plugs'
      },
      {
        ref: 'TA1', label: 'TA1 servo drive', x: 447, y: 90, w: 40, h: 170, d: 150, clearance: { t: 50, b: 50, l: 20, r: 20 }, cableBend: true,
        note: 'at the right of the top row, beside V3 (user 2026-12-13: the drive beside -KF5 and near the wall, so its panel keys stay reachable beside the booster filter); whole conductive bottom on the bare galvanised plate (A6 manual 3.4.3); two Phoenix SKS 8-D shield clamps on the bare plate under it, in its bottom clearance, for the motor cable -WD2 and the encoder cable -WG1 (placement proposal)'
      },
      // Booster stack on the hose stub (user 2026-11-24 draft), from the wall inwards: the seat
      // (four heat-set M4 inserts on 82.5 mm), gaskets, the fan, the funnel with the cylindrical
      // filter.
      encBox('GQ1-seat', 'GQ1 seat (PPS)', [B.w - STACK.seat, B.w], [HOSE_Y - STACK.seatSize / 2, HOSE_Y + STACK.seatSize / 2], [HOSE_Z - STACK.seatSize / 2, HOSE_Z + STACK.seatSize / 2], { where: 'on the bare right wall, clamped by the bulkhead nut', note: `PPS print, ${STACK.seatSize} x ${STACK.seatSize} x ${STACK.seat} mm plate with a D${BULK.hole} hole for the bulkhead` }),
      encBox('hose-nut', 'hose bulkhead nut (PPS)', [NUT_X0, B.w - STACK.seat], [HOSE_Y - BULK.nutD / 2, HOSE_Y + BULK.nutD / 2], [HOSE_Z - BULK.nutD / 2, HOSE_Z + BULK.nutD / 2], { where: 'on the bulkhead thread inside, clamping the booster seat', note: `round PPS nut D${BULK.nutD} x ${BULK.nutT} mm on the ${BULK.thread} thread (square envelope drawn)` }),
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => encBox('GQ1-seat', 'GQ1 seat (PPS)', [FAN1_X1, B.w - STACK.seat], [HOSE_Y + a * BP - STACK.post / 2, HOSE_Y + a * BP + STACK.post / 2], [HOSE_Z + b * BP - STACK.post / 2, HOSE_Z + b * BP + STACK.post / 2], { where: 'post of the seat at a fan hole', note: `PPS post ${STACK.post} mm with a heat-set M4 insert, ${B.w - STACK.seat - FAN1_X1} mm tall` })),
      encBox('GQ1-gasket', 'GQ1 gasket', [FAN1_X1, NUT_X0], [HOSE_Y - BH, HOSE_Y + BH], [HOSE_Z - BH, HOSE_Z + BH], { where: 'between the bulkhead nut and the fan', note: '2 mm silicone gasket' }),
      encBox('GQ1', 'GQ1 booster', [FAN1_X0, FAN1_X1], [HOSE_Y - BH, HOSE_Y + BH], [HOSE_Z - BH, HOSE_Z + BH], { group: 'cooling', where: 'on the hose stub seat, on four M4 screws through its flange into the seat posts', note: 'ebm-papst 4114 N/2H8PU (IP54; user 2026-12-14: a bigger fan for 120 m3/h, fixed), 119 x 119 x 38 mm, 24 V (16-30 V), PWM and tach, 470 uF across its supply leads (data sheet); 1340 Pa shut-off and 565 m3/h free at full speed (11 000 1/min, up to 147.5 W; data sheet 4114 N/2H8P); about 60 % speed (about 25 W) for 120 m3/h; L10 55 000 h at 40 C; M4 holes on 104.8 mm' }),
      encBox('GQ1-gasket', 'GQ1 gasket', [FAN1_X0 - STACK.gasket, FAN1_X0], [HOSE_Y - BH, HOSE_Y + BH], [HOSE_Z - BH, HOSE_Z + BH], { where: 'between the fan and the filter funnel', note: '2 mm silicone gasket' }),
      encBox('GQ1-funnel', 'GQ1 filter funnel (PC/ABS FR)', [FUN_X0, FUN_X1], round(FUN.rCup).y, round(FUN.rCup).z, { prims: funnelPrims(), profile: FUN_PROFILE, where: 'on the fan inlet face, the filter in its cup', note: `PC/ABS FR V0 print, ${FUN_X1 - FUN_X0} mm long: ${booster.size} x ${booster.size} x ${FUN.plate} mm plate on the fan face (D${2 * FUN.fanOpen} opening, holes on the fan's ${booster.pitch} mm M4 screws), neck ${FUN_X1 - FUN.plate - NECK_X0} mm from the fan's square to D${2 * FUN.neck} (${FUN.clear} mm clear of the return duct), cone ${NECK_X0 - CONE_X0} mm at 45 deg to D${2 * FUN.rCup}, cup ${FUN.cup} mm deep with a D${2 * (FUN.rCup - FUN.cupWall)} bore over the filter's end, a ${FUN.gasket} mm closed-cell foam ring D${2 * FUN.seal}/D${2 * (FUN.rCup - FUN.cupWall)} on the cup floor, a three-spoke spider with an M6 nut for the filter tie rod` }),
      encBox('GQ1-filter', 'GQ1 booster filter', [CYL_X0, CYL_X1], round(CYL.d / 2).y, round(CYL.d / 2).z, { shape: 'cylinder', axis: 'x', where: 'in the funnel cup, along the box width towards the climate unit', note: `Philips FY0611/30 NanoProtect HEPA filter (Air Purifier 600 Series; user 2026-12-13: cylindrical, so it does not throttle the fan): D${CYL.d} x ${CYL.len} mm (Philips data sheet), bore D${CYL.bore} placeholder (to measure); the loop air to the tower goes in round its mantle; its pressure drop is not published (about 30 Pa at 34 m3/h estimated, so about 105 Pa at the 120 m3/h of the loop sized in 2026-12-14; to measure; at 3.5 times the old flow it loads about 3.5 times faster)` }),
      encBox('GQ1-cap', 'GQ1 filter end cap (PC/ABS FR)', [CAP_X0, CYL_X0], round(CYL.cap / 2).y, round(CYL.cap / 2).z, { shape: 'cylinder', axis: 'x', where: 'on the free end of the filter', note: `PC/ABS FR V0 print: D${CYL.cap} x ${CYL.capT} mm disc with a foam gasket ring, held by the M6 A2 tie rod through the filter bore and a wing nut (tool-free filter change from the door side)` }),
      upBox('EC2', 'EC2 dehumidifier', DEHUM, {
        group: 'cooling', where: 'upright on a bent bracket along the left wall lining, four M4 screws',
        note: 'ELMEKO MSE 20, 24 V DC 30 W, 64 x 124 x 67 mm, 0.32 kg; hose nipple down, 80 mm free above and in front (manual); 114 mm under the cold outlet of the climate unit; the dehumidifier runs by its own humidity control (on at 55 %, off at 35 % RH)'
      }),
      upBox('EC2-bracket', 'EC2 bracket', { x: [22, 60], y: [0, 254], z: [290, 354] }, {
        fill: '#b9bec4', where: 'on the box bottom in front of the gland plate, through the floor lining',
        prims: [{ box: [22, 24, 0, 130, 312, 354] }, { box: [22, 24, 130, 254, 290, 354] }, { box: [24, 60, 0, 2, 312, 354] }],
        note: 'bent sheet steel 2 mm, own part, fixed as the heater bracket; no hole in the side wall of the box'
      }),
      upBox('EC2-hose', 'EC2 condensate hose', { x: [51, 94], y: [15, 130], z: [284, 328] }, {
        fill: '#dfe6ea', where: 'from the nipple of -EC2 down to the drain in the gland plate',
        prims: [{ tube: { points: [[57, 130, 322], [57, 92, 320], [73, 50, 304], [DRAIN.x, 15, DRAIN.z]], r: 5, curve: true } }],
        note: 'silicone hose supplied with the MSE 20 (1 m, cut to about 0.13 m), falling all the way; diameter assumed'
      }),
      upBox('FT1', 'FT1 overheat thermostat', LIMIT, {
        group: 'protection', where: 'on the rail of the heater bracket, 37 mm beside -EB3',
        note: 'STEGO KTO 111 (NC, 0 to +60 C, 10 A 250 V AC), 60 x 33 x 41 mm, dial at +45 C: cuts the line to -EB3 when the air beside it gets too warm, apart from the heater\'s own thermostat and cut-out; its dial is reached from the door'
      }),
      upBox('FT1-rail', 'FT1 rail', { x: [355, 430], y: [125, 160], z: [267.5, 275] }, {
        fill: '#b9bec4', where: 'the heater bracket rail, 75 mm longer to the left',
        note: 'TS 35 x 7.5 rail of the -EB3 bracket, about 210 mm in all'
      }),
      {
        ref: 'BT6', label: 'BT6 NTC1', group: 'field', x: 325, y: 48, w: 8, h: 8, d: 20, raise: 60,
        where: 'on a holder in the air of the hot zone near -KF5 under D1',
        note: 'NTC1, 10k temperature point on -KF2 X45.1/2; position to tune'
      }
    ],

    // M5 rivet nuts in the mounting plate for printed mounts (7 mm holes, plate coordinates):
    // none since the box fans went (layout study 2026-12-11).
    fixings: [],

    // Door items: x, y = centre of the front; dia = round front; depth = reach into the box.
    door: [
      // Emergency stop through the door, its red head and yellow NOT-HALT legend plate outside,
      // 800 mm above the ground (EN ISO 13850: reachable from the standing area in front of the
      // door, which no shield covers); its contact blocks reach 35 mm into the box.
      { ref: 'SF1', x: 470, y: 200, dia: 60, depth: 35, out: 47, note: 'emergency stop on the door, upper right, 800 mm above the ground: Schneider XB5AS8444 head out of the door with the D60 NOT-HALT legend plate ZBY9220 (as the PoC)' },
      // Main switch through the door beside it (user 2026-12-15: both on the electric cabinet),
      // operated and locked off from outside, its handle 800 mm above the ground (EN 60204-1
      // 5.3.4: 0.6 to 1.9 m). Its incoming terminals on the door stay live when it is off.
      { ref: 'QB1', x: 350, y: 200, w: 60, h: 74, depth: 60, out: 35, note: 'main switch on the door, 800 mm above the ground: Schneider TeSys Vario VCF0, 3-pole 25 A, red / yellow handle, IP65 at the front, 1-3 padlocks at OFF; its terminals behind the door need their covers (incoming side live at OFF); depth and handle reach placeholders' },
      // Markings on the door (CE technical file 11, warnings): ISO 7010 W012 electrical hazard on
      // the box, the rating plate with the CE marking.
      { ref: 'sign-W012', decal: true, face: { kind: 'sign', sign: 'ISO_7010_W012' }, title: 'ISO 7010 W012 electrical hazard', x: 300, y: 95, w: 100, h: 88, fill: '#f2c200', note: 'yellow triangle with the lightning sign, 100 mm side, on the door top centre' },
      { ref: 'rating-plate', decal: true, face: { kind: 'plate', title: 'Typenschild / Rating plate', ce: true, fields: ['Hersteller / Manufacturer', 'Bezeichnung / Designation', 'Typ / Type', 'Serien-Nr. / Serial no.', 'Baujahr / Year', 'Versorgung / Supply', 'Volllaststrom / Full-load current', 'Kurzschluss / SCCR', 'Schutzart / IP', 'Umgebung / Ambient', 'Masse / Mass', 'Dokumentation / Documents'] }, title: 'Rating plate with the CE marking (German / English)', x: 300, y: 655, w: 105, h: 74, fill: '#e3e6ea', note: 'manufacturer, designation, type, serial number, year, CE, supply, full-load current, short-circuit rating, IP, ambient range, mass, documents (CE technical file 11.3)' }
    ],

    // The factory rear lugs (the sun shield hangs on them); the base frame, the sun shield, the
    // probe mast, the hose, the conduit and the tower are in the site assembly (surroundings.js).
    outside: [
      lug('lug1', 0, 0, true),
      lug('lug2', B.w - 42, 0, false),
      lug('lug3', 0, B.h - 74, false),
      lug('lug4', B.w - 42, B.h - 74, false),
      // The outdoor 5G antenna of -TF1, its ground plate and leads are site parts on the sun
      // shield roof (site-context.js).
    ],

    // Wall items (engine/cabinet3d.js layoutWalls): side walls z = edge from the back wall, y = top
    // edge, w along the depth; top and bottom x, z = centre, w across the width, h along the depth.
    // in / out = reach into the box / out of it from the outer face; inside = on the inner face.
    // The S3D side panel is flat over C-23 = 377 mm of the depth (catalogue "areas without
    // cut-outs"); -EC1 is centred on it.
    walls: [
      { ref: 'EC1', wall: 'left', z: A.zEnc, y: S.encY(B.base + A.bottom + A.h), w: A.w, h: A.h, in: 2, out: A.d, tag: 'OC 5708 570801201', note: `outside on the left wall, away from the tower, its top ${A.top} mm under the box top, ${-A.bottom} mm below the box bottom on the cradle; cut-outs and fixing holes from its drawing (8 x 6.5 mm, the lowest pair on the cradle)` },
      { ref: 'EC1-ret', label: 'EC1 return air in', tag: '265 x 180', wall: 'left', inside: true, z: UNIT_RET.z, y: UNIT_RET.y, w: UNIT_RET.w, h: UNIT_RET.h, in: 3, out: 0, fill: '#e8a87c', note: 'cut-out 265 x 180 mm for the unit intake (its two fans), from the cut-out drawing' },
      { ref: 'EC1-cold', label: 'EC1 cold air out', tag: '265 x 160', wall: 'left', inside: true, z: UNIT_COLD.z, y: UNIT_COLD.y, w: UNIT_COLD.w, h: UNIT_COLD.h, in: 3, out: 0, fill: '#6fa8dc', note: 'cut-out 265 x 160 mm for the unit cold outlet, 50 mm under the intake, from the cut-out drawing' },
      // Hose bulkhead: the D89 hole in the wall, the threaded body from the nut out to the hose, and
      // the flange outside on its EPDM gasket.
      { ref: 'hose-hole', label: 'hose bulkhead hole', tag: `D${BULK.hole}`, wall: 'right', round: true, z: HOSE_Z - BULK.hole / 2, y: HOSE_Y - BULK.hole / 2, w: BULK.hole, h: BULK.hole, in: 0, out: 1.5, note: `D${BULK.hole} hole in the right wall for the ${BULK.thread} bulkhead (site.js)` },
      { ref: 'hose-flange', label: 'air hose bulkhead (PPS)', tag: BULK.thread, wall: 'right', round: true, z: HOSE_Z - (BULK.hole - 1) / 2, y: HOSE_Y - (BULK.hole - 1) / 2, w: BULK.hole - 1, h: BULK.hole - 1, in: STACK.seat + BULK.nutT, out: B.z0 - S.stubs.box, note: `PPS bulkhead ${BULK.thread} for the ${hose.id} / ${hose.od} mm hose at Y ${hose.boxY} (site.js): through the seat and the nut inside, ${B.z0 - S.stubs.box} mm out to the hose` },
      { ref: 'hose-bulkhead-flange', label: 'hose bulkhead flange', tag: `D${BULK.flangeD}`, wall: 'right', round: true, z: HOSE_Z - BULK.flangeD / 2, y: HOSE_Y - BULK.flangeD / 2, w: BULK.flangeD, h: BULK.flangeD, in: 0, out: BULK.flangeT, note: `PPS flange D${BULK.flangeD} x ${BULK.flangeT} mm outside on an EPDM gasket` },
      stub('conduit-flange', conduit, 'return stub', 'return air', 46),
      // EMC bond of the tower cables at the conduit entry: the tinned copper braid sleeve over the
      // signal bundle is clamped 360 deg on bare wall metal behind the return duct's foot, where
      // the cables leave it, and the earth stud -XE2 under the clamp takes PE from -XE1 and the
      // 6 mm2 bonding conductor to the tower frame.
      { ref: 'braid-bond', label: 'braid sleeve bond', tag: 'SK 35-D', wall: 'right', inside: true, z: 95, y: COND_Y - 15, w: 35, h: 30, in: 20, out: 0, fill: '#c9a227', note: 'Phoenix SK 35-D shield clamp on bare metal of the right wall (paint removed), behind the return duct foot: 360 deg contact of the braid sleeve over the tower signal bundle where it leaves the foot (placement proposal)' },
      { ref: 'XE2', tag: 'M6, tower bond', wall: 'right', inside: true, round: true, z: 102.5, y: COND_Y + 30, w: 20, h: 20, in: 25, out: 0, note: 'M6 earth stud on bare metal under the braid clamp, behind and below the return duct foot: PE from -XE1 (wire 77) and the 6 mm2 bonding conductor to the tower frame (wire 78) (placement proposal)' },
      { ref: 'BT7', group: 'field', label: 'BT7 NTC2', tag: 'NTC2, cold outlet', wall: 'left', inside: true, z: S.encZ(70), y: UNIT_COLD.y + UNIT_COLD.h / 2 - 5, w: 10, h: 10, in: 25, out: 0, note: 'NTC2, 10k temperature point in the climate unit cold outlet, at its mid height (-KF2 X45.3/4)' },
      { ref: 'BG3', tag: 'X31', wall: 'top', inside: true, x: 545, z: 355, w: 30, h: 40, in: 60, out: 0, note: 'door contact at the top of the frame, lock side: intrusion signal only, NC to -KF2 DI2 (placement proposal; size from the former safety switch)' },
      { ref: 'glands', label: 'cable gland plate', tag: 'S3D standard, size assumed', wall: 'bottom', x: 300, z: 200, w: 495, h: 220, in: 2, out: 2, note: 'factory gland plate in the bottom; 495 x 220 mm assumed; the box bottom is the top of the flood gap' },
      { ref: 'WD1', label: '-WD1 gland', tag: 'M20', wall: 'bottom', x: 120, z: 270, w: 28, h: 28, round: true, in: 15, out: 25, note: 'supply cable gland, M20 placeholder (cable size open)' },
      // No M12 socket at the box wall: tower lines plug straight onto -KF2 through the conduit
      // (user 2026-11-23) and there is no outside probe (user 2026-12-10: weather service).
      // Breather (user 2026-11-23): two STEGO DA 084 pressure compensation devices side by side in
      // the gland plate, clear of the glands, the leak sensor and the heater; together they keep
      // the box within a few Pa of the outside air. The first keeps the ref 'vent' the air study
      // reads (tower-sim.js).
      { ref: 'vent', label: 'breather 1', tag: 'STEGO DA 084', wall: 'bottom', x: 280, z: 240, w: 65.5, h: 65.5, round: true, in: 15, out: 15.5, note: 'STEGO DA 084 (08400.0-02-9002, pack of 2), M40 x 1.5, cut-out 40.5 mm, hood 65.5 mm, IP55 installed vertically, IP54 otherwise: pressure reference of the box (about 40 l/min at 5 Pa needed; free area not published)' },
      { ref: 'vent-2', label: 'breather 2', tag: 'STEGO DA 084', wall: 'bottom', x: 350, z: 240, w: 65.5, h: 65.5, round: true, in: 15, out: 15.5, note: 'second STEGO DA 084 of the pack, beside the first: doubles the free area' },
      // Antenna entry of -TF1 (user 2026-12-15): the antenna's own four leads come in through four
      // M16 glands in the gland plate, in a row in front of -RF1, and meet 1 m SMA extension
      // leads inside the box on their way to the antenna sockets of -TF1 (the route up from V1 is
      // open), away from the motor cable and the drive. The floor lining is cut out round them.
      // The signal lamp cable -WG39 (user 2026-12-11): in one bundle with the antenna leads
      // outside, through a gland of its own beside the antenna glands.
      { ref: 'WG39', label: '-WG39 gland', tag: 'M16', wall: 'bottom', x: 86, z: 245, w: 22, h: 22, round: true, in: 12, out: 20, note: 'signal lamp cable gland, M16 x 1.5 polyamide, IP68, for the 4-core lamp cable (about D6, type open)' },
      ...[75, 103, 131, 159].map((x, i) => ({
        ref: `ant-${i + 1}`, label: `antenna lead gland ${i + 1}`, tag: 'M16', wall: 'bottom', x, z: 200, w: 22, h: 22, round: true, in: 12, out: 20,
        note: 'M16 x 1.5 polyamide gland, IP68, 4.5-10 mm, for one lead of the outdoor antenna; inside, a 1 m SMA extension lead to -TF1'
      })),
      // Drain of the box (user 2026-12-15: pressure compensation that lets water off, with the
      // dehumidifier draining into it): the floor lining is cut out round it.
      { ref: 'drain', label: 'box drain', tag: 'OF-M20-BA', wall: 'bottom', x: DRAIN.x, z: DRAIN.z, w: 28, h: 28, round: true, in: 15, out: 20, note: 'ELMEKO OUT-FIT OF-M20-BA, M20 x 1.5, from below, with the hose connection of -EC2; lets off the condensate and the water on the floor; outline assumed (the maker gives only the thread)' },
      { ref: 'BL1', tag: 'X32', wall: 'bottom', inside: true, x: 370, z: 330, w: 40, h: 40, in: 15, out: 0, note: 'water leak sensor on the floor, -KF2 X32 (placeholder size)' },
      // Cabinet heater -EB3 (user 2026-11-23): STEGO CR 027 (165 x 128 x 100 mm) on a short TS 35
      // rail on an angle bracket fixed through the floor lining to the box bottom in front of the
      // gland plate, airflow upwards; the box is its envelope from the bare floor: bracket and
      // rail z 265-275, body z 275-375 and 60-225 mm above the box bottom (a 40 mm air inlet gap
      // over the 20 mm floor lining). Front right, in front of the terminals and the contactor:
      // the main switch and the MCBs stay free to reach (a rule of the layout search), and the
      // outlet blows up along the right end of the supply row (-TB1, -TB2, -XD3: 85 C parts), V3
      // and the return duct, clear of the drive, -KF5 and -TF1 (layout study 2026-12-11).
      { ref: 'EB3', label: 'EB3 cabinet heater', tag: 'CR 027, reserve at 12 C', wall: 'bottom', inside: true, x: 494, z: 320, w: 128, h: 110, in: 225, out: 0, fill: '#e8a87c', note: 'STEGO CR 027 PTC fan heater with its own thermostat (dial at +12 C: a reserve below the 20 C of the climate unit), on -FC6; body x 430-558, z 275-375, 60-225 mm above the box bottom; 5 mm from the door lining in front, which carries aluminium foil over its face there; its plume rises along -TB1, -TB2, V3 and the insulated return duct (flame retardant ASA, UL 94 V-0)' },
      // Mains EMC filter -RF1 on the inner face of the gland plate beside the -WD1 gland, its metal
      // case screwed on bare metal (Schaffner FN2090-16-06: 113.5 x 57.5 x 45.4 mm).
      { ref: 'RF1', tag: 'EMC filter 16 A', wall: 'bottom', inside: true, x: 120, z: 150, w: 113.5, h: 57.5, in: 45.4, out: 0, note: 'Schaffner FN2090-16-06 on the gland plate next to the mains gland, case on bare metal; line wires from -QB1 and load wires to -PG1/-FB1 leave on opposite sides (placement proposal)' },
      // Earth braids of the enclosure parts (Schneider Spacial accessories): door to body on the hinge
      // side at the factory M6 studs, gland plate to body, mounting plate to body.
      { ref: 'braid-door', label: 'door earth braid', tag: 'NSYEB156D6', wall: 'left', inside: true, z: 345, y: 90, w: 30, h: 27, in: 10, out: 0, fill: '#c9a227', note: 'Schneider NSYEB156D6 earth braid 6 mm2, 150 mm, M6 eyelets: door to body at the factory M6 studs on the hinge side (placement proposal)' },
      { ref: 'braid-plate', label: 'mounting plate earth braid', tag: 'NSYEB2025D8', wall: 'back', x: 562, y: 770, w: 27, h: 20, in: 15, out: 0, fill: '#c9a227', note: 'Schneider NSYEB2025D8 earth braid 25 mm2, 200 mm, M8 eyelets: mounting plate to body at the lower right backstud (placement proposal)' },
      { ref: 'braid-gland', label: 'gland plate earth braid', tag: 'NSYEB156D6', wall: 'bottom', inside: true, x: 560, z: 120, w: 27, h: 30, in: 10, out: 0, fill: '#c9a227', note: 'Schneider NSYEB156D6 earth braid 6 mm2, 150 mm: gland plate to body (placement proposal)' }
    ],

    // Air path fittings (printed, PC/ABS FR V0; drawn solid in the colour of their path) and the
    // flexible aluminium hose between them: the return's foot over the conduit stub and its head
    // under the box top, open towards the unit side. The booster takes the box air through its
    // cylindrical filter (devices above).
    airDucts: [
      // Baffle between the unit's cold outlet and its intake 50 mm above it (2026-12-10): without it
      // most of the cold air went straight back into the intake; under it the cold air spreads
      // into the box, over it the intake takes the warm air from the top.
      { ref: 'cold-baffle', title: 'cold air baffle (PC/ABS FR print)', x: LINING, y: B.h - 545, w: BAFFLE_W, h: 5, z: 80, d: 246, note: '5 mm plate from the left lining 150 mm into the box at 540..545 mm over the box bottom, between the cold outlet (top 528) and the intake (bottom 578); (the layout study found the box much warmer round -KF2 without it)' },
      ...DEFLECT.map((b, i) => ({ ref: `cold-deflector-${i + 1}`, solid: true, title: 'cold air deflector (trial)', x: b[0], y: B.h - b[3], w: b[1] - b[0], h: b[3] - b[2], z: b[4], d: b[5] - b[4], note: 'plate that leads the unit\'s cold air to the booster filter (trial)' })),
      { ref: 'ret-duct-foot', solid: true, title: 'tower return foot (PC/ABS FR print)', x: RET_AIR.foot[0], y: RET_AIR.foot[2], w: RET_AIR.foot[1] - RET_AIR.foot[0], h: RET_AIR.foot[3] - RET_AIR.foot[2], z: RET_AIR.foot[4], d: RET_AIR.foot[5] - RET_AIR.foot[4], note: `boot over the DN 100 return stub through the right lining, its air ${RET.x1 - RET.x0} x ${RET.foot.z1 - RET.foot.z0} mm, open into the flat duct above; screwed to the stub flange` },
      { ref: 'ret-duct-up', solid: true, title: 'tower return duct (PC/ABS FR print)', x: RET_AIR.up[0], y: RET_AIR.up[2], w: RET_AIR.up[1] - RET_AIR.up[0], h: RET_AIR.up[3] - RET_AIR.up[2], z: RET_AIR.up[4], d: RET_AIR.up[5] - RET_AIR.up[4], note: `flat duct ${RET.x1 - RET.x0} x ${RET.up.z1 - RET.up.z0} mm (${RET.wall} mm walls) straight up the right lining from the foot to the head, ${RET_AIR.up[3] - RET_AIR.up[2]} mm, in pieces with slip joints; between the drive and the lining, behind the booster stack, in front of V3` },
      { ref: 'ret-duct-top', solid: true, title: 'tower return head (PC/ABS FR print)', x: RET_AIR.head[0], y: RET_AIR.head[2], w: RET_AIR.head[1] - RET_AIR.head[0], h: RET_AIR.head[3] - RET_AIR.head[2], z: RET_AIR.head[4], d: RET_AIR.head[5] - RET_AIR.head[4], note: `closed at the top, the flat duct below, open over its ${RET.head.y1 - RET.head.y0} mm height towards the unit side: the return air blows along the top, over -KF5, -KF1 and -KF2, to the unit's intake` }
    ],
    // Flexible aluminium ventilation hose (semi-rigid, non-combustible), clamped on the printed
    // spigots with worm-drive clips; not insulated inside the box (user 2026-12-12).
    hoses: [
    ],

    // Lining pieces (engine/cabinet3d.js layoutAir), enclosure coordinates. The cut-outs round
    // the climate unit's openings are drawn (stepped). Cut-outs, not drawn: the door braid stud
    // (left wall; -BT7 stands in the outlet cut-out); the hose and conduit stubs, the -GQ1 seat,
    // the braid sleeve bond and -XE2 (right wall; the return duct foot covers the stub); -BG3 (top); the glands, the breathers
    // (open through the lining), the drain, -RF1, -BL1, the gland plate braid, the -EB3 and -EC2
    // brackets
    // (bottom); the backstuds and the plate braid (back); -SF1 (door).
    lining: [
      { ref: 'lining', title: 'box lining 20 mm', fill: LINING_FILL, x: B.w - LINING, y: 0, w: LINING, h: B.h, z: LINING_BACK, d: FLAT - LINING_BACK, note: 'Kaiflex KKplus s1 self-adhesive 19 mm (EN 13501-1 B-s1,d0), right wall' },
      ...sideLayer(0, LINING / 2, [cutAround(UNIT_BOTH, CUT_WALL, CUT_RET_TOP)], 'left wall, wall layer, cut out round the unit openings'),
      ...sideLayer(LINING / 2, LINING / 2, [cutAround(UNIT_BOTH, CUT_FACE, CUT_RET_TOP)], 'left wall, face layer, cut out wider round the unit openings'),
      { ref: 'lining', label: false, fill: LINING_FILL, x: LINING, y: 0, w: B.w - 2 * LINING, h: LINING, z: LINING_BACK, d: FLAT - LINING_BACK, note: 'top' },
      { ref: 'lining', label: false, fill: LINING_FILL, x: LINING, y: B.h - LINING, w: B.w - 2 * LINING, h: LINING, z: LINING_BACK, d: FLAT - LINING_BACK, note: 'bottom, over the gland plate' },
      { ref: 'lining', label: false, fill: LINING_FILL, x: 0, y: 0, w: B.w, h: B.h, z: 0, d: LINING_BACK, note: 'back wall, 10 mm behind the mounting plate (plate offset 15 mm assumed)' },
      // Rim strips on the inner edges of the front frame opening, z 377-397.
      { ref: 'lining', label: false, fill: LINING_FILL, x: LINING, y: LINING, w: RIM, h: B.h - 2 * LINING, z: FLAT, d: B.d - FLAT - 3, note: 'rim strip, hinge side of the frame opening' },
      { ref: 'lining', label: false, fill: LINING_FILL, x: LINING + RIM, y: LINING, w: LOCK_BAR - PLAY - (LINING + RIM), h: RIM, z: FLAT, d: B.d - FLAT - 3, note: 'rim strip, top of the frame opening, up to the lock bar path' },
      { ref: 'lining', label: false, fill: LINING_FILL, x: LINING + RIM, y: B.h - LINING - RIM, w: LOCK_BAR - PLAY - (LINING + RIM), h: RIM, z: FLAT, d: B.d - FLAT - 3, note: 'rim strip, bottom of the frame opening, up to the lock bar path' },
      { ref: 'lining', label: false, fill: LINING_FILL, on: 'door', x: LINING + RIM + PLAY, y: LINING + RIM + PLAY, w: LOCK_BAR - PLAY - (LINING + RIM + PLAY), h: B.h - 2 * (LINING + RIM + PLAY), z: B.d - LINING, d: LINING, note: 'door, inside the rim strips with 5 mm play and 5 mm short of the lock bar; self-adhesive aluminium foil over its face in front of -EB3 (placeholder until the STEGO clearances are read)' }
    ],

    panels: [],
    // No device on the box top: the signal lamps -PF2..-PF4 sit in the sun shield roof beside the
    // antenna (site-context.js).
    top: [],
    // Warning labels inside the box (CE technical file 11.3, EN 60204-1 5.3.5, 6.2.4 and 16.2),
    // ISO 7010 signs from vendor/signs: at = the centre of the label's back in the enclosure frame
    // (x from the left, y up from the bottom, z from the back wall), facing the door.
    decals: [
      { ref: 'label-XD1', title: 'Warning: parts before the main switch stay live (ISO 7010 W012)', at: [150, 205, 78], w: 80, h: 32, where: 'on the cover of duct D6 above -XD1',
        face: { kind: 'label', sign: 'ISO_7010_W012', lines: ['Teile vor dem Hauptschalter', 'stehen unter Spannung'] }, note: 'EN 60204-1 5.3.5: the incoming terminals stay live with -QB1 off, and so do the wires to -QB1 on the door' },
      { ref: 'label-TA1', title: 'Warning: drive DC bus discharge time (ISO 7010 W012)', at: [492, 560, 166], w: 34, h: 52, where: 'on the front of -TA1',
        face: { kind: 'label', sign: 'ISO_7010_W012', lines: ['Entladezeit', '10 min'] }, note: 'EN 60204-1 6.2.4; 10 min as in the PoC drive manual (A6); the EL8 figure to confirm' },
      { ref: 'label-EB3', title: 'Warning: hot surface (ISO 7010 W017)', at: [494, 175, 375], w: 50, h: 44, where: 'on the front of the reserve heater -EB3',
        face: { kind: 'sign', sign: 'ISO_7010_W017' } }
    ],
    // 5 x 20 mm glass fuses: FC7 and FC8 in the fuse terminals of -XD3, the rest on -KF2
    // (Littelfuse 218 time-lag in holders); the other -KF2 branches have resettable PTCs. The engine adds one spare per rating to the material list.
    fuses: [
      { ref: 'FC7', rating: 'T1A', circuit: 'emergency stop contacts, STO, coils of -QA1 and -QA2 (-XD3 S1)' },
      { ref: 'FC8', rating: 'T0.5A', circuit: 'limit switches -BG1, -BG2 (-XD3 S2)' },
      { ref: 'KF2-F03', rating: 'T5A', circuit: '-KF5 24 V (X12)' },
      { ref: 'KF2-F08', rating: 'T8A', circuit: 'booster fan -GQ1 24 V (X21)' },
      { ref: 'KF2-F11', rating: 'T2A', circuit: 'dehumidifier -EC2 (X16)' },
      { ref: 'KF2-F13', rating: 'T5A', circuit: 'PC -KF1 12 V (X14)' },
      { ref: 'KF2-F14', rating: 'T3.15A', circuit: 'camera supply 12 V (X10)' },
      { ref: 'KF2-F15', rating: 'T3.15A', circuit: 'spare 12 V (X13)' }
    ],
    supplies: [],
    losses: [],
    thermal: null
  };
})();
