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

  // Terminal blocks of one designation in a row, closed by its end plate.
  const block = (ref, types, end) => types.map((part) => ({ ref, part })).concat(end ? [{ ref, part: end }] : []);
  const size = (ref, label) => Object.assign({ ref, label }, Wiring.parts.sizeOf(ref));
  // A device with no chosen part: a box of assumed size, marked as placeholder.
  const placeholder = (ref, label, w, h, d, railAt, what) => ({ ref, label, w, h, d, railAt, note: `placeholder, ${w} x ${h} x ${d} mm assumed: ${what}` });
  // NSYAEFPFSC wall lug (74 x 42 mm, 12 mm off the wall) on a corner of the back.
  const lug = (ref, x, y, label) => ({ ref, context: true, title: 'NSYAEFPFSC rear lug', x, y, w: 42, h: 74, z: -12, d: 12, label, note: 'factory rear lug of the S3D; the sun shield is fixed to the four lugs, no new holes in the box' });
  // Front-mount M12 socket of a -KF2 field cable (Phoenix SACC-E-M12FS, M16 thread, 0.5 m leads).
  const m12 = (ref, wall, at, what) => Object.assign({ ref, group: 'connector', label: ref, tag: what, wall, w: 20, h: 20, round: true, note: `M12 A-coded socket, ${what}` }, at);
  // Round stub of a site.js port in the tower-facing wall (right wall), its axis on the box mid
  // depth: z = edge from the back wall, y = top edge in the drawing.
  const stub = (ref, port, label, tag, inside) => ({
    ref, label, tag, wall: 'right', round: true, w: port.stubOut * 2, h: port.stubOut * 2,
    z: S.encZ(0) - port.stubOut, y: S.encY(port.boxY) - port.stubOut, in: inside, out: S.stubs ? B.z0 - S.stubs.box : 30,
    note: `stub D${port.stubOut * 2} for the ${port.id} / ${port.od} mm run at Y ${port.boxY} (site.js)`
  });

  return {
    enclosure: {
      h: B.h, w: B.w, d: B.d,
      mounting: 'wall',
      material: 'steel',
      k: 5.5,
      part: 'Schneider Spacial S3D NSYS3D8640P, steel, plain door, 800 x 600 x 400 mm (H x W x D), IP66, IK10, with mounting plate NSYMM86 (proposed by Claude from the user request of 2026-11-23: height set by the climate unit)'
    },
    // NSYMM86: 750 x 550 mm by the S3D rule (plate B-50 x A-50), on the four M8 backstuds,
    // centred. Its offset from the back wall is assumed, to measure.
    plate: { w: 550, h: 750, x: 25, y: 25, standoff: 15 },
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
      'TB-2.5', 'TB-2.5-N', 'TB-PE', 'TB-2.5-Q', 'TB-2.5-Q-N', 'TB-PE-Q', 'TB-DIODE-V3',
      'END-PLATE', 'END-PLATE-Q', 'END-PLATE-V3', 'END-STOP', 'STANDOFF'
    ]),

    // Wire ducts 40 x 60 (size to confirm with the conductor count): D1 along the top, V1 down the
    // left side, V2 between the board column and the -KF5 / drive column, D4 under -KF2, D6 above
    // the mains rail. The cables from the gland plate rise straight to R3.
    ducts: [
      { id: 'D1', x: 0, y: 0, w: 550, h: 40, size: '40 x 60' },
      { id: 'V1', x: 0, y: 40, w: 40, h: 710, size: '40 x 60' },
      { id: 'V2', x: 390, y: 40, w: 40, h: 510, size: '40 x 60' },
      { id: 'D4', x: 40, y: 270, w: 350, h: 40, size: '40 x 60' },
      { id: 'D6', x: 40, y: 550, w: 510, h: 40, size: '40 x 60' }
    ],

    // y = rail centre line; zone = free height between the ducts (or parts) above and below.
    rails: [
      {
        id: 'R1', title: 'Image processing computer', x: 440, y: 140, length: 106, zone: [40, 230],
        items: [
          { part: 'END-STOP' },
          size('KF5', 'KF5 iEP-6020E'),
          { part: 'END-STOP' }
        ]
      },
      {
        id: 'R2', title: '24 V supply, 24 V distribution, brake, limit switch and safety chain terminals, brake relay, Ethernet switch, 5G modem', x: 45, y: 425, length: 340, zone: [310, 550],
        items: [
          { part: 'END-STOP' },
          size('TB1', 'TB1 24 V 480 W'),
          { gap: 15 },
          ...block('XD3', ['TB-2.5-Q', 'TB-2.5-Q', 'TB-2.5-Q', 'TB-2.5-Q'], 'END-PLATE-Q'),
          ...block('XD4', ['TB-2.5', 'TB-2.5'], 'END-PLATE'),
          ...block('RA1', ['TB-DIODE-V3'], 'END-PLATE-V3'),
          { gap: 2 },
          size('KF3', 'KF3'),
          { gap: 4 },
          ...block('XD5', ['TB-2.5', 'TB-2.5', 'TB-2.5', 'TB-2.5', 'TB-2.5', 'TB-2.5'], 'END-PLATE'),
          ...block('XD6', ['TB-2.5', 'TB-2.5', 'TB-2.5', 'TB-2.5'], 'END-PLATE'),
          { part: 'END-STOP' },
          { gap: 10 },
          placeholder('KF4', 'KF4 switch', 25, 100, 90, 50, 'small unmanaged industrial 5-port switch, type open'),
          { gap: 5 },
          placeholder('TF1', 'TF1 5G modem', 50, 120, 100, 60, 'dual-SIM 5G router on a DIN bracket, supplier open (may be LH; may be replaced by the 5G SKU of -KF5)')
        ]
      },
      {
        id: 'R3', title: 'Incoming supply, main switch, SPD, energy meter, RCCB, MCBs, N distribution, 12 V supply, drive contactor, PE and outgoing 230 V terminals', x: 45, y: 670, length: 500, zone: [590, 750],
        items: [
          { part: 'END-STOP' },
          ...block('XD1', ['TB-2.5', 'TB-2.5-N', 'TB-PE'], 'END-PLATE'),
          { gap: 3 },
          placeholder('QB1', 'QB1 main switch', 36, 90, 70, 45, '2-pole switch-disconnector, lockable, type open'),
          placeholder('FA1', 'FA1 SPD', 36, 90, 70, 45, 'type 2 SPD 1+N, type open'),
          placeholder('PG1', 'PG1 energy meter', 36, 90, 70, 45, 'single-phase Modbus energy meter (2 modules), type open'),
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
          size('TB2', 'TB2 12 V 120 W'),
          { gap: 5 },
          size('QA1', 'QA1 drive contactor'),
          { gap: 3 },
          ...block('XE1', ['TB-PE-Q', 'TB-PE-Q', 'TB-PE-Q'], 'END-PLATE-Q'),
          ...block('XD2', ['TB-2.5', 'TB-2.5-N', 'TB-PE', 'TB-2.5', 'TB-2.5-N', 'TB-PE'], 'END-PLATE'),
          { part: 'END-STOP' }
        ]
      }
    ],

    // Devices fixed on the plate. -KF2 (rev 0.2, 240 x 152 mm) stands on 7 x M4 x 10 mm
    // standoffs at its mounting holes H1-H7 (kf2-board.json, board y turned to plate y); -KF1 on 5 x M2.5 x 25 mm standoffs on -KF2,
    // its box from the underside of its heatsink (18.35 mm above the plate) to its tallest part
    // (65.98 mm). Drive clearances as in the A6 manual 2.2.
    free: [
      {
        ref: 'KF2', label: 'KF2 control board', x: 80, y: 60, w: 240, h: 152, d: 13.1, raise: 10,
        standoffs: { d: 8.1, at: [[5.5, 146.5], [234.5, 146.5], [234.5, 5.5], [5.5, 5.5], [50, 44], [151, 103], [100, 92]] }
      },
      {
        ref: 'KF1', label: 'KF1 UP Squared 7100', x: 91.4, y: 71.4, w: 90, h: 85.6, d: 47.63, raise: 18.35,
        where: 'stacked on -KF2, on 25 mm standoffs',
        note: 'board 85.6 x 90 mm turned 90 deg, I/O edge (DC jack, USB, HDMI, 2x GbE) to the left: keep room for the patch plugs towards V1',
        standoffs: { d: 5.8, from: 11.6, to: 36.6, on: 'KF2', at: [[3.5, 4.1], [3.5, 80.1], [37.5, 4.1], [86.5, 4.1], [86.5, 62.1]] }
      },
      {
        ref: 'TA1', label: 'TA1 servo drive', x: 480, y: 330, w: 40, h: 170, d: 150, clearance: { t: 50, b: 50, l: 20, r: 20 }, cableBend: true
      },
      {
        ref: 'GQ2', label: 'GQ2 box fan 1', group: 'cooling', x: 447, y: 232, w: 92, h: 25, d: 92, raise: 25,
        where: 'on a bracket under -KF5, blowing up along it',
        note: 'placeholder, 92 x 92 x 25 mm 4-wire fan assumed: -KF2 X20, box circulation across -KF5 (0.5-0.8 m/s needed)'
      },
      {
        ref: 'BT6', label: 'BT6 NTC1', group: 'field', x: 362, y: 70, w: 8, h: 8, d: 20, raise: 60,
        where: 'on a holder in the air of the hot zone near -KF5 and -KF1',
        note: 'NTC1, 10k temperature point on -KF2 X45.1/2; position to tune'
      }
    ],

    fixings: [],

    // Door items: x, y = centre of the front; dia = round front; depth = reach into the box.
    door: [
      { ref: 'SF1', x: 470, y: 200, dia: 40, depth: 50, note: 'emergency stop on the door, upper right (placement proposal)' }
    ],

    // The factory rear lugs (the sun shield hangs on them); the base frame, the sun shield, the
    // probe mast, the hose, the conduit and the tower are in the site assembly (surroundings.js).
    outside: [
      lug('lug1', 0, 0, true),
      lug('lug2', B.w - 42, 0, false),
      lug('lug3', 0, B.h - 74, false),
      lug('lug4', B.w - 42, B.h - 74, false)
    ],

    // Wall items (engine/cabinet3d.js layoutWalls): side walls z = edge from the back wall, y = top
    // edge, w along the depth; top and bottom x, z = centre, w across the width, h along the depth.
    // in / out = reach into the box / out of it from the outer face; inside = on the inner face.
    // The S3D side panel is flat over C-23 = 377 mm of the depth (catalogue "areas without
    // cut-outs"); -EC1 is centred on it.
    walls: [
      { ref: 'EC1', wall: 'left', z: A.zEnc, y: S.encY(B.base + A.bottom + A.h), w: A.w, h: A.h, in: 2, out: A.d, tag: 'OC 8708YF', note: `outside on the left wall, away from the tower, ${A.bottom} mm above the box bottom on the cradle; cut-outs from its drawing (missing)` },
      { ref: 'EC1-ret', label: 'EC1 return air in', tag: 'placeholder', wall: 'left', inside: true, z: S.encZ(-100), y: S.encY(B.base + A.bottom + A.h - 20), w: 200, h: 70, in: 3, out: 0, fill: '#e8a87c', note: 'placeholder: position and size from the cut-out drawing (missing)' },
      { ref: 'EC1-cold', label: 'EC1 cold air out', tag: 'placeholder', wall: 'left', inside: true, z: S.encZ(-S.duct.w / 2), y: S.encY(hose.boxY + S.duct.h / 2), w: S.duct.w, h: S.duct.h, in: 3, out: 0, fill: '#6fa8dc', note: 'placeholder: at the hose height so the duct runs straight; position and size from the cut-out drawing (missing)' },
      { ref: 'GQ3', group: 'cooling', label: 'GQ3 box fan 2', tag: 'X22', wall: 'left', inside: true, z: 40, y: 50, w: 92, h: 92, in: 25, out: 0, note: 'placeholder, 92 x 92 x 25 mm 4-wire fan assumed: -KF2 X22, box circulation of the hot top zone' },
      stub('hose-flange', hose, 'air hose stub', 'cold air to the tower', 2),
      stub('conduit-flange', conduit, 'conduit stub', 'cables and return air', 46),
      // Booster fan -GQ1 against the hose stub (-KF2 X21): it takes the cold air through the duct
      // from in front of the unit's outlet into the hose. Inline fan about D100 assumed.
      { ref: 'GQ1', wall: 'right', inside: true, round: true, z: S.encZ(0) - S.booster.d / 2, y: S.encY(hose.boxY) - S.booster.d / 2, w: S.booster.d, h: S.booster.d, in: S.booster.l, out: 0, tag: 'booster, X21', note: `placeholder, inline fan D${S.booster.d} x ${S.booster.l} mm assumed, at the hose stub` },
      { ref: 'BT7', group: 'field', label: 'BT7 NTC2', tag: 'NTC2, cold outlet', wall: 'left', inside: true, z: S.encZ(70), y: S.encY(hose.boxY + 30), w: 10, h: 10, in: 25, out: 0, note: 'NTC2, 10k temperature point at the climate unit cold outlet (-KF2 X45.3/4)' },
      { ref: 'BG3', tag: '', wall: 'top', inside: true, x: 545, z: 355, w: 30, h: 40, in: 60, out: 0, note: 'door switch at the top of the frame, lock side (placement proposal)' },
      { ref: 'glands', label: 'cable gland plate', tag: 'S3D standard, size assumed', wall: 'bottom', x: 300, z: 200, w: 495, h: 220, in: 2, out: 2, note: 'factory gland plate in the bottom; 495 x 220 mm assumed; the box bottom is the top of the flood gap' },
      { ref: 'WD1', label: '-WD1 gland', tag: 'M20', wall: 'bottom', x: 120, z: 270, w: 28, h: 28, round: true, in: 15, out: 25, note: 'supply cable gland, M20 placeholder (cable size open)' },
      // The only M12 socket at the box wall: -XF1 (W-X47) of the outside probe A1 on -KF2 X47;
      // tower lines plug straight onto -KF2 through the conduit (user 2026-11-23).
      m12('XF1', 'bottom', { x: 200, z: 270, in: 35, out: 20 }, 'W-X47, outside probe A1'),
      { ref: 'vent', label: 'membrane vent', tag: 'IP66, M12 placeholder', wall: 'bottom', x: 480, z: 270, w: 24, h: 24, round: true, in: 10, out: 15, note: 'pressure compensation: keeps the box at ambient, so the tower runs at slight overpressure' },
      { ref: 'BL1', tag: 'X32', wall: 'bottom', inside: true, x: 420, z: 330, w: 40, h: 40, in: 15, out: 0, note: 'water leak sensor on the floor, -KF2 X32 (placeholder size)' }
    ],

    // Suction duct of the booster on the hose axis (site.js duct): its mouth faces the -EC1 cold
    // outlet with an open gap, so the unit blows freely into the box; it ends at the booster.
    // Path OPEN: the outlet position comes with the cut-out drawing.
    airDucts: [
      { ref: 'cold-duct', title: 'booster suction duct (path OPEN)', x: S.duct.gap, y: S.encY(hose.boxY + S.duct.h / 2), w: B.w - S.duct.gap - S.booster.l, h: S.duct.h, z: S.encZ(-S.duct.w / 2), d: S.duct.w, note: `${S.duct.w} x ${S.duct.h} mm on the hose axis; mouth ${S.duct.gap} mm from the unit outlet (open gap, assumed), into the booster -GQ1` }
    ],

    panels: [],
    top: [],
    fuses: [],
    supplies: [],
    losses: [],
    thermal: null
  };
})();
