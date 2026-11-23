window.Wiring = window.Wiring || {};

// Placement layout of the MVP electrical box in millimetres (project.js layout: 'placement'): the
// enclosure, the mounting plate, rails, wire ducts and every part of the box are placed; no
// conductor is routed, so the terminal blocks carry no clamp mapping yet. Plate coordinates start
// at the top left corner of the mounting plate; enclosure coordinates (walls, door, outside, air
// ducts) at the top left corner of the front view, z from the back wall towards the door.
// Sources and placeholders: projects/lh-mvp/DECISIONS.md, "Cabinet placement of 2026-11-23".
Wiring.cabinet = (function () {
  'use strict';

  // Terminal blocks of one designation in a row, closed by its end plate.
  const block = (ref, types, end) => types.map((part) => ({ ref, part })).concat(end ? [{ ref, part: end }] : []);
  const size = (ref, label) => Object.assign({ ref, label }, Wiring.parts.sizeOf(ref));
  // A device with no chosen part: a box of assumed size, marked as placeholder.
  const placeholder = (ref, label, w, h, d, railAt, what) => ({ ref, label, w, h, d, railAt, note: `placeholder, ${w} x ${h} x ${d} mm assumed: ${what}` });
  // NSYAEFPFSC wall lug (74 x 42 mm, 12 mm off the wall) on a corner of the back.
  const lug = (ref, x, y, label) => ({ ref, context: true, title: 'NSYAEFPFSC wall lug (sun shield fixing)', x, y, w: 42, h: 74, z: -12, d: 12, label, note: 'factory rear lug of the S3D; the sun shield is fixed to the four lugs, no new holes in the box' });
  // Front-mount M12 socket of the -KF2 field cables (Phoenix SACC-E-M12FS, M16 thread, 0.5 m leads).
  const m12 = (ref, wall, at, what) => Object.assign({ ref, group: 'connector', label: ref, tag: what, wall, w: 20, h: 20, round: true, note: `M12 A-coded socket, ${what}` }, at);

  return {
    enclosure: {
      h: 1200, w: 600, d: 400,
      mounting: 'wall',
      material: 'steel',
      k: 5.5,
      part: 'Schneider Spacial S3D NSYS3D12640P, steel, plain door, 1200 x 600 x 400 mm (H x W x D), IP66, IK10, with mounting plate NSYMM126 (working assumption, proposed by Claude)'
    },
    // NSYMM126: 1150 x 550 x 1.8 mm with 12 mm folded edges, on the four M8 backstuds, centred
    // (catalogue: plate B-50 x A-50). Its offset from the back wall is assumed, to measure.
    plate: { w: 550, h: 1150, x: 25, y: 25, standoff: 15 },
    // Door lock rods (3 mm double bar), gasket and the gutter-shaped front frame: assumed.
    doorClearance: 25,
    railHeight: 7.5,
    cableBend: 60,
    reserveTarget: 0.2,
    stockLengths: { rail: 2000, duct: 2000 },

    parts: Wiring.parts.catalogue([
      'TB-2.5', 'TB-2.5-N', 'TB-PE', 'TB-2.5-Q', 'TB-2.5-Q-N', 'TB-PE-Q', 'TB-DIODE-V3',
      'END-PLATE', 'END-PLATE-Q', 'END-PLATE-V3', 'END-STOP', 'STANDOFF'
    ]),

    // Wire ducts 40 x 60 (size to confirm with the conductor count): D1 along the top, V1 down the
    // left side, V2 between the board column and the -KF5 / drive column, D4 under -KF2, D6 and
    // D7 between the rail rows, D8 above the cold-air duct at the plate bottom.
    ducts: [
      { id: 'D1', x: 0, y: 0, w: 550, h: 40, size: '40 x 60' },
      { id: 'V1', x: 0, y: 40, w: 40, h: 960, size: '40 x 60' },
      { id: 'V2', x: 390, y: 40, w: 40, h: 520, size: '40 x 60' },
      { id: 'D4', x: 40, y: 270, w: 350, h: 40, size: '40 x 60' },
      { id: 'D6', x: 40, y: 560, w: 510, h: 40, size: '40 x 60' },
      { id: 'D7', x: 40, y: 800, w: 510, h: 40, size: '40 x 60' },
      { id: 'D8', x: 45, y: 1000, w: 485, h: 40, size: '40 x 60' }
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
        id: 'R2', title: '24 V supply, 24 V distribution, brake, limit switch and safety chain terminals, brake relay, Ethernet switch, 5G modem', x: 45, y: 425, length: 340, zone: [310, 560],
        items: [
          { part: 'END-STOP' },
          size('TB1', 'TB1 24 V 240 W'),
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
        id: 'R3', title: 'Main switch, SPD, energy meter, RCCB, MCBs, N distribution, drive contactor', x: 45, y: 700, length: 500, zone: [600, 800],
        items: [
          { part: 'END-STOP' },
          placeholder('QB1', 'QB1 main switch', 36, 90, 70, 45, '2-pole switch-disconnector, lockable, type open'),
          placeholder('FA1', 'FA1 SPD', 36, 90, 70, 45, 'type 2 SPD 1+N, type open'),
          placeholder('PG1', 'PG1 energy meter', 36, 90, 70, 45, 'single-phase Modbus energy meter (2 modules), type open'),
          size('FB1', 'FB1 RCCB type F'),
          size('FC1', 'FC1'),
          size('FC2', 'FC2'),
          size('FC3', 'FC3 spare'),
          size('FC4', 'FC4'),
          size('FC5', 'FC5'),
          size('FC6', 'FC6 spare'),
          { gap: 3 },
          ...block('XD9', ['TB-2.5-Q-N', 'TB-2.5-Q-N'], 'END-PLATE-Q'),
          { gap: 5 },
          size('QA1', 'QA1 drive contactor'),
          { part: 'END-STOP' }
        ]
      },
      {
        id: 'R4', title: 'Incoming supply, PE and outgoing 230 V terminals; reserve', x: 45, y: 920, length: 500, zone: [840, 1000],
        items: [
          { part: 'END-STOP' },
          ...block('XD1', ['TB-2.5', 'TB-2.5-N', 'TB-PE'], 'END-PLATE'),
          ...block('XE1', ['TB-PE-Q', 'TB-PE-Q', 'TB-PE-Q'], 'END-PLATE-Q'),
          ...block('XD2', ['TB-2.5', 'TB-2.5-N', 'TB-PE', 'TB-2.5', 'TB-2.5-N', 'TB-PE'], 'END-PLATE'),
          { part: 'END-STOP' }
        ]
      }
    ],

    // Devices fixed on the plate. -KF2 stands on 10 x M4 x 10 mm standoffs at its mounting holes
    // (kf2-board.json, board y turned to plate y); -KF1 on 5 x M2.5 x 25 mm standoffs on -KF2,
    // its box from the underside of its heatsink (18.35 mm above the plate) to its tallest part
    // (65.98 mm). Drive clearances as in the A6 manual 2.2.
    free: [
      {
        ref: 'KF2', label: 'KF2 control board', x: 80, y: 60, w: 270, h: 180, d: 13.1, raise: 10,
        standoffs: { d: 8.1, at: [[7, 173], [263, 173], [263, 7], [7, 17], [119.81, 173], [158.04, 7], [222, 80], [7, 116], [114, 114], [172, 74]] }
      },
      {
        ref: 'KF1', label: 'KF1 UP Squared 7100', x: 82, y: 84.4, w: 90, h: 85.6, d: 47.63, raise: 18.35,
        where: 'stacked on -KF2, on 25 mm standoffs',
        note: 'board 85.6 x 90 mm turned 90 deg, I/O edge (DC jack, USB, HDMI, 2x GbE) to the left: keep room for the patch plugs towards V1',
        standoffs: { d: 5.8, from: 11.6, to: 36.6, on: 'KF2', at: [[3.5, 4.1], [3.5, 80.1], [37.5, 4.1], [86.5, 4.1], [86.5, 62.1]] }
      },
      {
        ref: 'TA1', label: 'TA1 servo drive', x: 480, y: 340, w: 40, h: 170, d: 150, clearance: { t: 50, b: 50, l: 20, r: 20 }, cableBend: true
      },
      {
        ref: 'GQ2', label: 'GQ2 box fan 1', group: 'cooling', x: 447, y: 232, w: 92, h: 25, d: 92, raise: 25,
        where: 'on a bracket under -KF5, blowing up along it',
        note: 'placeholder, 92 x 92 x 25 mm 4-wire fan assumed: -KF2 X20, box circulation across -KF5 (0.5-0.8 m/s needed; not in data.js yet)'
      },
      {
        ref: 'C2', label: 'C2 NTC', group: 'field', x: 362, y: 70, w: 8, h: 8, d: 20, raise: 60,
        where: 'on a holder in the air of the hot zone near -KF5 and -KF1',
        note: 'NTC 10k temperature point (2026-11-23); position to tune'
      }
    ],

    fixings: [],

    // Door items: x, y = centre of the front; dia = round front; depth = reach into the box.
    door: [
      { ref: 'SF1', x: 470, y: 250, dia: 40, depth: 50, note: 'emergency stop on the door, upper right (placement proposal)' }
    ],

    // Outside the box, as context: the factory rear lugs, the own base frame with the cradle of
    // the climate unit, the own sun shield 40 mm off the box (30-50 mm), the hose and the conduit
    // to the camera tower about 200 mm to the right, and the outside probe.
    outside: [
      lug('lug1', 0, 0, true),
      lug('lug2', 558, 0, false),
      lug('lug3', 0, 1126, false),
      lug('lug4', 558, 1126, false),
      { ref: 'frame', context: true, style: 'ghost', title: 'base frame (own design, galvanised; height open)', x: -340, y: 1200, w: 990, h: 500, z: -60, d: 520, note: 'carries the box and the climate unit cradle; its height and footprint are open' },
      { ref: 'cradle', context: true, title: 'climate unit cradle (part of the base frame)', x: -320, y: 1160, w: 315, h: 40, z: 20, d: 360, note: 'carries the 27 kg of -EC1 from below' },
      { ref: 'shield-top', context: true, fill: '#f2f2ef', title: 'sun shield, white aluminium (own design)', x: -345, y: -43, w: 1000, h: 3, z: -45, d: 490, note: '40 mm above the box and the climate unit; fixed to the rear lugs' },
      { ref: 'shield-back', context: true, fill: '#f2f2ef', title: 'sun shield, back', label: false, x: -5, y: -40, w: 645, h: 1240, z: -43, d: 3, note: 'on the four rear lugs' },
      { ref: 'shield-right', context: true, fill: '#f2f2ef', style: 'ghost', title: 'sun shield, tower side', label: false, x: 640, y: -40, w: 3, h: 1240, z: -43, d: 488, note: 'cut-outs for the hose and the conduit' },
      { ref: 'hose', context: true, fill: '#6fa8dc', title: 'air hose to the tower (DN100 placeholder)', x: 660, y: 1045, w: 140, h: 130, z: 30, d: 130, note: 'cold air from -EC1 to the camera tower; diameter open' },
      { ref: 'conduit', context: true, fill: '#b9b4a8', title: 'cable conduit to the tower (DN100 placeholder)', x: 660, y: 80, w: 140, h: 140, z: 120, d: 140, note: 'cables to the tower; also the return air; open inside at both ends, sealed to the outside' },
      { ref: 'tower', context: true, style: 'ghost', title: 'camera tower side, about 200 mm from the box (outline open)', x: 800, y: -100, w: 4, h: 1400, z: -100, d: 600 },
      { ref: 'A1', context: true, fill: '#e6dfd1', title: 'A1 outside T/RH probe in a radiation shield (position open)', x: 470, y: 1240, w: 90, h: 110, z: 440, d: 90, note: 'data.js -BT5; shaded side, away from the climate unit exhaust; cable through W-X44' }
    ],

    // Wall items (engine/cabinet3d.js layoutWalls): side walls z = edge from the back wall, y = top
    // edge, w along the depth; top and bottom x, z = centre, w across the width, h along the depth.
    // in / out = reach into the box / out of it from the outer face; inside = on the inner face.
    // The S3D side panel is flat over C-23 = 377 mm of the depth (catalogue "areas without
    // cut-outs"); -EC1 is centred on it.
    walls: [
      { ref: 'EC1', wall: 'left', z: 36, y: 575, w: 305, h: 585, in: 2, out: 305, tag: 'Seifert OC 8708YF, 27 kg', note: 'outside on the left wall, away from the tower; cut-outs from its drawing (missing)' },
      { ref: 'EC1-ret', label: 'EC1 return air in', tag: 'placeholder', wall: 'left', inside: true, z: 90, y: 600, w: 200, h: 100, in: 3, out: 0, fill: '#e8a87c', note: 'placeholder: position and size from the cut-out drawing (missing)' },
      { ref: 'EC1-cold', label: 'EC1 cold air out', tag: 'placeholder', wall: 'left', inside: true, z: 90, y: 1040, w: 200, h: 100, in: 3, out: 0, fill: '#6fa8dc', note: 'placeholder: position and size from the cut-out drawing (missing)' },
      { ref: 'GQ3', group: 'cooling', label: 'GQ3 box fan 2', tag: 'X22', wall: 'left', inside: true, z: 150, y: 180, w: 92, h: 92, in: 25, out: 0, note: 'placeholder, 92 x 92 x 25 mm 4-wire fan assumed: -KF2 X22, box circulation of the hot top zone (not in data.js yet)' },
      { ref: 'conduit-flange', label: 'conduit flange', tag: 'DN100 placeholder', wall: 'right', z: 120, y: 80, w: 140, h: 140, in: 10, out: 60, note: 'cables and the return air from the tower' },
      m12('W-X10', 'right', { inside: true, z: 70, y: 225, in: 35, out: 0 }, 'camera 1, 12 V'),
      m12('W-X13', 'right', { inside: true, z: 120, y: 225, in: 35, out: 0 }, 'camera 2 (optional)'),
      m12('W-X21', 'right', { inside: true, z: 170, y: 225, in: 35, out: 0 }, 'tower fan'),
      m12('W-X41', 'right', { inside: true, z: 220, y: 225, in: 35, out: 0 }, 'tower RS-485 bus 2'),
      m12('W-X45', 'right', { inside: true, z: 270, y: 225, in: 35, out: 0 }, 'tower NTC T4'),
      { ref: 'hose-flange', label: 'air hose flange', tag: 'DN100 placeholder', wall: 'right', z: 30, y: 1045, w: 130, h: 130, in: 10, out: 60, note: 'cold air to the tower' },
      { ref: 'C1', group: 'field', label: 'C1 NTC', tag: 'cold air', wall: 'right', inside: true, z: 170, y: 1100, w: 10, h: 10, in: 40, out: 0, note: 'NTC 10k temperature point in the cold air going into the hose (2026-11-23)' },
      { ref: 'BG3', wall: 'top', inside: true, x: 545, z: 355, w: 30, h: 40, in: 60, out: 0, note: 'door switch at the top of the frame, lock side (placement proposal)' },
      { ref: 'glands', label: 'cable gland plate', tag: 'S3D standard, size assumed', wall: 'bottom', x: 300, z: 200, w: 495, h: 220, in: 2, out: 2, note: 'factory gland plate in the bottom; 495 x 220 mm assumed' },
      { ref: 'WD1', label: '-WD1 gland', tag: 'M20', wall: 'bottom', x: 120, z: 270, w: 28, h: 28, round: true, in: 15, out: 25, note: 'supply cable gland, M20 placeholder (cable size open)' },
      m12('W-X44', 'bottom', { x: 200, z: 270, in: 35, out: 20 }, 'outside probe A1'),
      m12('W-X46', 'bottom', { x: 240, z: 270, in: 35, out: 20 }, 'outside NTC A2 (optional)'),
      { ref: 'vent', label: 'membrane vent', tag: 'IP66, M12 placeholder', wall: 'bottom', x: 480, z: 270, w: 24, h: 24, round: true, in: 10, out: 15, note: 'pressure compensation: keeps the box at ambient, so the tower runs at slight overpressure' },
      { ref: 'BL1', wall: 'bottom', inside: true, x: 420, z: 330, w: 40, h: 40, in: 15, out: 0, note: 'water leak sensor on the floor (placeholder size)' }
    ],

    // Cold air from the -EC1 outlet to the hose flange: a hood over the outlet, a run along the
    // plate bottom behind the rising cables, and a transition to the flange. Path OPEN.
    airDucts: [
      { ref: 'cold-duct', title: 'cold-air duct to the hose (path OPEN)', x: 3, y: 1030, w: 67, h: 140, z: 15, d: 285, note: 'hood over the -EC1 cold outlet (placeholder position)' },
      { ref: 'cold-duct', label: false, x: 70, y: 1068, w: 490, h: 102, z: 15, d: 120, note: 'run along the plate bottom, 102 x 120 mm; cables from the gland plate rise in front of it' },
      { ref: 'cold-duct', label: false, x: 560, y: 1045, w: 40, h: 125, z: 15, d: 160, note: 'transition to the hose flange' }
    ],

    panels: [],
    top: [],
    fuses: [],
    supplies: [],
    losses: [],
    thermal: null
  };
})();
