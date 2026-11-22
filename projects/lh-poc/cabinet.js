window.Wiring = window.Wiring || {};

// Cabinet layout in millimetres. Plate coordinates start at the top left corner of the
// mounting plate; door coordinates start at the top left corner of the closed door.
Wiring.cabinet = {
  enclosure: {
    h: 500, w: 400, d: 240,
    mounting: 'wall',
    material: 'plastic',
    k: 3.5,
    part: 'Mixvill UVPB-50402A, ABS with polycarbonate transparent door, 500 × 400 × 240 mm (H × W × D), IP65, with galvanized mounting plate'
  },
  // Plate size measured on the delivered enclosure; its position is assumed centred.
  plate: { w: 340, h: 450, x: 30, y: 25, standoff: 15 },
  doorClearance: 10,
  railHeight: 7.5,
  cableBend: 60,
  reserveTarget: 0.2,
  stockLengths: { rail: 500, duct: 2000 },

  // Rail terminal blocks; heights and depths are approximate.
  // railAt: distance from the top of the part to the rail centre line, measured on the WAGO
  // models (the clips are off-centre); the 3D view uses the same orientation. WSI 4: width,
  // length and the 32.5 mm TS 35 offset from the Weidmueller datasheet, depth = 54 mm with the
  // rail minus the 7.5 mm rail; the offset is taken from the input (top) end. Viking 3: Legrand
  // gives 46.5 mm height and 71.5 mm depth, taken as depth above the rail and length across
  // it, clip centred. WAGO 2004-1407: 6.2 × 78.7 × 39.5 mm from the WAGO page, railAt scaled
  // from the 2002-1407 model (31 of 70 mm). None of these has a measured model.
  // clamps (TB-* rail items): pin ids of the ref from the top down; 2-conductor, fuse and
  // diode [top, bottom], fuse input on top; 4-conductor [top outer, top inner, bottom inner,
  // bottom outer]; '' = empty; 'extra:<id>' = bomDefaults extra wire, listed at both ends.
  // gap: empty rail in mm; free: true marks it as open rail for later parts (counted as free).
  // jumper (TB-* rail items): keys of the push-in jumpers in the item's jumper slots; each key
  // is on every adjacent item it bridges (2-way: two items), so an item between two jumpers
  // carries both.
  parts: {
    'TB-2.5': { name: 'Through terminal block 2.5 mm², 2 conductors, grey', example: 'WAGO 2002-1201', w: 5.2, h: 49, d: 33, railAt: 20 },
    'TB-2.5-N': { name: 'Through terminal block 2.5 mm², 2 conductors, blue (N)', example: 'WAGO 2002-1204', w: 5.2, h: 49, d: 33, railAt: 20 },
    'TB-2.5-Q': { name: 'Through terminal block 2.5 mm², 4 conductors, grey', example: 'WAGO 2002-1401', w: 5.2, h: 70, d: 33, railAt: 31 },
    'TB-2.5-Q-N': { name: 'Through terminal block 2.5 mm², 4 conductors, blue (N)', example: 'WAGO 2002-1404', w: 5.2, h: 70, d: 33, railAt: 31 },
    'TB-PE': { name: 'Ground terminal block 2.5 mm², 2 conductors', example: 'WAGO 2002-1207', w: 5.2, h: 49, d: 33, railAt: 20 },
    'TB-PE-Q': { name: 'Ground terminal block 2.5 mm², 4 conductors', example: 'WAGO 2002-1407', w: 5.2, h: 70, d: 33, railAt: 31 },
    'TB-FUSE-WSI': { name: 'Fuse terminal block 5 × 20 mm, pivoting holder, screw clamp, max. 6.3 A', example: 'Weidmüller WSI 4 1886580000', w: 8, h: 50.7, d: 46.5, railAt: 32.5 },
    'TB-DIODE-V3': { name: 'Function terminal block with diode 1N4007, screw clamp', example: 'Legrand Viking 3 037154', w: 5, h: 71.5, d: 46.5, railAt: 35.75 },
    'END-PLATE': { name: 'End and intermediate plate 0.8 mm, 2-conductor', example: 'WAGO 2002-1291', w: 0.8, h: 49, d: 33, railAt: 20 },
    'END-PLATE-Q': { name: 'End and intermediate plate 0.8 mm, 4-conductor', example: 'WAGO 2002-1491', w: 0.8, h: 70, d: 33, railAt: 31 },
    'END-PLATE-V3': { name: 'End plate for Viking 3 function blocks, 2 mm', example: 'Legrand 037555', w: 2, h: 71.5, d: 46.5, railAt: 35.75 },
    'END-STOP': { name: 'End stop for TS 35 rail, screwless', example: 'WAGO 249-116', w: 6, h: 44, d: 35, railAt: 21 },
    'TB-PE-4': { name: 'Ground terminal block 4 mm², 4 conductors, contact foot on the rail', example: 'WAGO 2004-1407', w: 6.2, h: 78.7, d: 39.5, railAt: 35 },
    'END-PLATE-PE-4': { name: 'End and intermediate plate 1 mm, 4-conductor 2004', example: 'WAGO 2004-1491', w: 1, h: 78.7, d: 39.5, railAt: 35 },
    'STANDOFF': { name: 'Standoff column M4, hex', example: 'DREMEC 127X50 (8 mm AF, F-F 50 mm) + DZ-M4-KB-1506 (7 mm AF, M-F 15 mm), the brass one screwed straight into the steel one' }
  },

  // D1 runs under the raised PC and R1, over the drive column, and stops 10 mm short of the
  // right plate edge, clear of the fan frame; D2 between R2 and R3; D4 is the only vertical duct,
  // between the drive and the rails, and reaches the plate edge above the cable slot.
  ducts: [
    { id: 'D1', x: 0, y: 115.5, w: 330, h: 25, size: '25 × 60' },
    { id: 'D2', x: 85, y: 276.5, w: 250, h: 25, size: '25 × 60' },
    { id: 'D4', x: 60, y: 140.5, w: 25, h: 309.5, size: '25 × 60' }
  ],

  // y = rail centre line; zone = free height between the ducts (or the plate edge) above and
  // below. R1 runs along the whole top, behind the raised PC between its columns: the take-off
  // terminals of the custom part and the EtherCAT I/O reserve at the left, the fan thermostat
  // right of the PC, 12 mm short of the rail end so the screw tails of the fan stay clear. R2 and R3 start at D4, the terminals the
  // drive and the field cables need first, the supplies and the fuses towards the right. R2
  // sits low enough that its parts under the PC stay below the room kept for the plugs of the
  // PC. R3 has no right end stop, so the 12 V supply keeps the gap to the wall.
  rails: [
    {
      id: 'R1', title: 'Custom part take-off terminals, EtherCAT I/O reserve, fan thermostat', x: 5, y: 63.5, length: 330, zone: [0, 115.5],
      items: [
        { part: 'END-STOP' },
        { ref: 'XD11', part: 'TB-FUSE-WSI', term: 'FC8 +12 V take-off', clamps: ['FC8', 'IN8'] },
        { ref: 'XD11', part: 'TB-FUSE-WSI', term: 'FC9 +24 V take-off', clamps: ['FC9', 'IN9'] },
        { ref: 'XD11', part: 'TB-2.5-Q', term: '34 GND (0 V of both supplies)', clamps: ['GND1', 'GND2', 'G24', 'G12'] },
        { ref: 'XD11', part: 'END-PLATE-Q' },
        { part: 'END-STOP' },
        { reserve: true, label: 'Reserve: EtherCAT I/O (EK1100, EL1008, EL2008, EL9011)', w: 73, h: 100, d: 68 },
        { gap: 43, free: true },
        { gap: 124 },
        { gap: 11, free: true },
        { ref: 'BT1', label: 'BT1', w: 33, h: 60, d: 43, railAt: 30 },
        { gap: 12, free: true }
      ]
    },
    {
      id: 'R2', title: '12 V and 24 V fuse terminals, C and M terminals, limit switch terminals, brake relay, signal lamp terminals, brake, CN1 and STO terminals', x: 85, y: 223.5, length: 250, zone: [140.5, 276.5],
      items: [
        { part: 'END-STOP' },
        { ref: 'XD7', part: 'TB-2.5', term: '1 STO feed to BG3', clamps: ['1a', '1b'] },
        { ref: 'XD7', part: 'TB-2.5', term: '2 STO1 from SF1', clamps: ['2a', '2b'] },
        { ref: 'XD7', part: 'TB-2.5', term: '3 STO feed from BG3 to SF1', clamps: ['3a', '3b'] },
        { ref: 'XD7', part: 'TB-2.5', term: '4 STO2 from SF1', clamps: ['4a', '4b'] },
        { ref: 'XD7', part: 'TB-2.5', term: '5 COM', clamps: ['5b', '5a'] },
        { ref: 'XD7', part: 'TB-2.5', term: '6 +24 V to BG3 1', clamps: ['6b', '6a'] },
        { ref: 'XD7', part: 'TB-2.5', term: '7 DI4 door open', clamps: ['7a', '7b'] },
        { ref: 'XD7', part: 'END-PLATE' },
        { ref: 'XD4', part: 'TB-2.5-Q', term: '8 L+ (FC5) to DO1+ and DO2+', clamps: ['1a', '1b', '', '1'] },
        { ref: 'XD4', part: 'END-PLATE-Q' },
        { ref: 'XD4', part: 'TB-2.5', term: '9 DO1− to the green lamp', clamps: ['2a', '2'] },
        { ref: 'XD4', part: 'TB-2.5', term: '10 DO2− to the red lamp', clamps: ['3a', '3'] },
        { ref: 'XD4', part: 'TB-2.5', term: '11 L+ (FC4) to DO3+', clamps: ['4a', '4'] },
        { ref: 'XD4', part: 'TB-2.5', term: '12 DO3− to KF3 A1', clamps: ['5a', '5'] },
        { ref: 'XD4', part: 'END-PLATE' },
        { ref: 'RA1', part: 'TB-DIODE-V3', term: 'RA1', clamps: ['K', 'A'] },
        { ref: 'RA1', part: 'END-PLATE-V3' },
        { ref: 'XD3', part: 'TB-2.5-Q', term: '13 BK+', clamps: ['1c', '1a', '', '1b'] },
        { ref: 'XD3', part: 'TB-2.5-Q', term: '14 BK−', clamps: ['2a', '', '2c', '2b'] },
        { ref: 'XD10', part: 'TB-2.5-Q', term: '15 RD', clamps: ['RDc', '', 'RD1', ''] },
        { ref: 'XD10', part: 'TB-2.5-Q', term: '16 YE', clamps: ['YEc', '', 'YE1', ''] },
        { ref: 'XD10', part: 'TB-2.5-Q', term: '17 GN', clamps: ['GNc', '', 'GN1', ''] },
        { ref: 'XD10', part: 'TB-2.5-Q', term: '18 M', clamps: ['ML', '', 'M', ''] },
        { ref: 'XD10', part: 'END-PLATE-Q' },
        { gap: 2 },
        { ref: 'KF3', label: 'KF3', w: 6.2, h: 87.8, d: 75.6, railAt: 46.6 },
        { gap: 4 },
        { ref: 'XD8', part: 'TB-2.5-Q', term: '19 + in, BG1, BG2', clamps: ['P1', '', 'P2', 'P3'] },
        { ref: 'XD8', part: 'TB-2.5-Q', term: '20 0 V in, BG1, BG2, COM+', clamps: ['Z1', 'Z4', 'Z2', 'Z3'] },
        { ref: 'XD8', part: 'END-PLATE-Q' },
        { ref: 'XD8', part: 'TB-2.5', term: '21 DI1', clamps: ['D1b', 'D1a'] },
        { ref: 'XD8', part: 'TB-2.5', term: '22 DI2', clamps: ['D2b', 'D2a'] },
        { ref: 'XD8', part: 'END-PLATE' },
        { ref: 'XD2', part: 'TB-FUSE-WSI', term: 'FC4 (L+ in)', clamps: ['IN', 'FC4'] },
        { ref: 'XD2', part: 'TB-FUSE-WSI', term: 'FC5', clamps: ['IN5', 'FC5'] },
        { ref: 'XD2', part: 'TB-2.5-Q', term: '23 C: in (FC4), DO3+, fan, limit switches', clamps: ['C2', 'C3', 'C1', 'CIN'], jumper: ['XD2-C12'] },
        { ref: 'XD2', part: 'TB-2.5-Q', term: '24 C: STO, door switch, KF3, spare', clamps: ['C6', 'C7', 'C4', 'C5'], jumper: ['XD2-C12'] },
        { ref: 'XD2', part: 'END-PLATE-Q' },
        { ref: 'XD2', part: 'TB-2.5-Q', term: '25 M: in, lamps, KF3, brake', clamps: ['M1', 'M3', 'IN0', 'M2'], jumper: ['XD2-M12'] },
        { ref: 'XD2', part: 'TB-2.5-Q', term: '26 M: STO COM, common GND, WG2 shield, to PE', clamps: ['M5', 'M6', 'M4', 'OPE'], jumper: ['XD2-M12', 'XD2-M23'] },
        { ref: 'XD2', part: 'TB-2.5-Q', term: '27 M: fan, limit switches, 2 spare', clamps: ['M8', 'M7', 'M9', 'M10'], jumper: ['XD2-M23'] },
        { ref: 'XD2', part: 'END-PLATE-Q' },
        { ref: 'XD5', part: 'TB-FUSE-WSI', term: 'FC6 (L+ in)', clamps: ['FC6', 'IN'] },
        { ref: 'XD5', part: 'TB-FUSE-WSI', term: 'FC7', clamps: ['FC7', 'IN7'] },
        { ref: 'XD5', part: 'TB-2.5-Q', term: '28 M: in, camera, PC, to the common GND', clamps: ['OPE', 'M2', 'IN0', 'M1'] },
        { ref: 'XD5', part: 'END-PLATE-Q' },
        { part: 'END-STOP' }
      ]
    },
    {
      id: 'R3', title: 'Power supplies, N terminal, breakers, RCCB, PE terminals', x: 85, y: 364.5, length: 250, zone: [301.5, 450],
      items: [
        { part: 'END-STOP' },
        { ref: 'XE2', part: 'TB-PE-4', term: '29 PE (PE in, to XE1, bonding)', clamps: ['c1', 'c2', 'c3', 'c4'] },
        { ref: 'XE2', part: 'END-PLATE-PE-4' },
        { ref: 'XE1', part: 'TB-PE-Q', term: '30 PE: spare, TA1, TB1, TB2', clamps: ['in', 'p2', 'p1', 'p3'], jumper: ['XE1-12'] },
        { ref: 'XE1', part: 'TB-PE-Q', term: '31 PE: spare, 0 V, spare, XE3', clamps: ['p6', 'p5', 'p7', 'p4'], jumper: ['XE1-12', 'XE1-23'] },
        { ref: 'XE1', part: 'TB-PE-Q', term: '32 PE: XE2, spares', clamps: ['p8', 'p9', 'p10', 'p11'], jumper: ['XE1-23'] },
        { ref: 'XE1', part: 'END-PLATE-Q' },
        { part: 'END-STOP' },
        { ref: 'FB1', label: 'FB1 RCCB type F', w: 36, h: 90, d: 70 },
        { ref: 'FC1', label: 'FC1 C6', w: 18, h: 91, d: 78.5 },
        { ref: 'FC2', label: 'FC2 C6', w: 18, h: 91, d: 78.5 },
        { ref: 'FC3', label: 'FC3 C6', w: 18, h: 91, d: 78.5 },
        { gap: 3 },
        { ref: 'XD9', part: 'TB-2.5-Q-N', term: '33 N', clamps: ['in', 'n1', 'n2', 'n3'] },
        { ref: 'XD9', part: 'END-PLATE-Q' },
        { gap: 5 },
        { ref: 'TB1', label: 'TB1 24 V', w: 30, h: 125.2, d: 116, railAt: 60 },
        { gap: 5 },
        { ref: 'TB2', label: 'TB2 12 V', w: 30, h: 125.2, d: 116, railAt: 60 }
      ]
    }
  ],

  // Devices fixed directly on the plate. clearance in mm (drive manual 2.2: 50 above and
  // below, 20 to the sides). raise: height of the underside above the plate, on standoff
  // columns: standoffs.at = column centres from the top left corner of the device (its
  // mounting holes or those of its bracket), standoffs.d = width across the corners of the hex; only the columns stand
  // on the plate, so a raised device may overhang the plate edge inside the enclosure. plugs:
  // room kept below the device for the plugs in its bottom face, before their cables turn.
  free: [
    {
      ref: 'KF1', label: 'KF1 industrial PC', x: 155, y: 7.5, w: 124, h: 124, d: 53.7, raise: 67, plugs: 40,
      standoffs: { d: 9.2, at: [[24.5, 24.5], [99.5, 24.5], [24.5, 99.5], [99.5, 99.5]] }
    },
    {
      ref: 'TA1', label: 'TA1 servo drive', x: 0, y: 190.5, w: 40, h: 170, d: 150, clearance: { t: 50, b: 50, l: 20, r: 20 }, cableBend: true,
      holes: [
        { x: 20, y: 5, thread: 'M4', fix: 'C', transfer: true, use: 'drive -TA1, top (mark)' },
        { x: 20, y: 165, thread: 'M4', fix: 'C', transfer: true, use: 'drive -TA1, bottom (mark)' }
      ]
    },
    { ref: 'XE3', label: 'XE3 PE M6', x: 294, y: 390, w: 15, h: 15, d: 35, holes: [{ x: 7.5, y: 7.5, thread: 'M6', fix: 'D', use: 'plate earth point -XE3' }] }
  ],

  // Strain relief, in plate coordinates. The cables come in through the back-wall slot, pass
  // under the lower plate edge (21 mm to the floor) and lie flat on the plate only about 40 mm
  // above it: the motor and encoder cables come up under the drive straight to its connectors,
  // the others go up into D4 and are tied through its base.
  fixings: [
    { id: 'T1', x: 66.5, y: 405, dia: 5.5, fix: 'E', use: 'tie in D4: -WD4, -WG7, -WG8, -WG15, 77, 78' },
    { id: 'T2', x: 78.5, y: 405, dia: 5.5, fix: 'E', use: 'tie in D4 (with T1)' }
  ],

  // Door items: dia = round front, or w x h for a square front; hole = cut-out diameter.
  // The door is a window, so it stays empty.
  door: [],

  // Devices beside the enclosure, outside it.
  outside: [],

  // Usable bands of the stiffened walls: side walls from the top edge, the top from the left edge.
  wallBands: { side: [90, 410], top: [60, 340] },

  // Wall items. cut = cut-out kind for the drilling plan (drill-plan.js). Side walls are seen from outside: z = distance of the item's edge from the back
  // wall, y = top edge, w along the depth, h height. Back wall items: x, y = centre. Top items:
  // x, z = centre, w across the width, h along the depth. in / out =
  // how far the item reaches into the enclosure / stands out, measured from the outer face and
  // including a 4 mm wall; inside = fixed on the inner face (bracket included).
  walls: [
    { ref: 'outlet', cut: 'FAN92', label: 'outlet grille', wall: 'left', z: 64, y: 90, w: 92, h: 92, in: 6, out: 4, note: 'Ø89 hole, finger guard; high, above the drive' },
    { ref: 'XF1', cut: 'D', label: 'RJ45 (PC)', wall: 'right', z: 100, y: 200, w: 26, h: 31, in: 30, out: 10, note: 'D-size, upright, in the connector panel; label below' },
    { ref: 'XF2', cut: 'D', label: 'USB (PC)', wall: 'right', z: 145, y: 200, w: 26, h: 31, in: 29, out: 10, note: 'D-size, upright, in the connector panel; label below' },
    { ref: 'XF4', cut: 'D', label: 'HDMI (PC)', wall: 'right', z: 190, y: 200, w: 26, h: 31, in: 36, out: 9, note: 'D-size, upright, in the connector panel; label below' },
    { ref: 'XF3', cut: 'D', label: 'RJ45 (user)', wall: 'right', z: 100, y: 255, w: 26, h: 31, in: 30, out: 10, note: 'D-size, upright, in the connector panel; label below; not connected inside' },
    { ref: 'XF5', cut: 'D', label: 'camera USB-C', wall: 'right', z: 145, y: 255, w: 26, h: 31, in: 30, out: 10, note: 'D-size, USB-C socket on both sides, in the connector panel; label below' },
    { ref: 'XF6', cut: 'D', label: 'HDMI (user)', wall: 'right', z: 190, y: 255, w: 26, h: 31, in: 36, out: 9, note: 'D-size, upright, in the connector panel; label below; not connected inside' },
    { ref: 'XD1', cut: 'PART', label: 'mains inlet', wall: 'right', z: 172, y: 329.5, w: 50, h: 65.5, in: 58, out: 10, note: 'C14 inlet, rocker switch, fuse, filter; 50 × 65.5 measured, cut-out to the part' },
    { ref: 'GQ1', cut: 'FAN92', label: 'fan', wall: 'right', z: 64, y: 90, w: 92, h: 92, in: 30, out: 4, note: 'Ø89 hole + 4 screws, guard outside; blows in onto the PC' },
    { ref: 'PF2', cut: 'D22', label: 'red lamp', wall: 'top', x: 185, z: 50, w: 29, h: 29, in: 35, out: 10, round: true, note: 'Ø22.5 hole, 35 mm deep, front Ø29 (check)' },
    { ref: 'PF3', cut: 'D22', label: 'yellow lamp', wall: 'top', x: 220, z: 50, w: 29, h: 29, in: 35, out: 10, round: true, note: 'Ø22.5 hole, 35 mm deep, front Ø29 (check)' },
    { ref: 'PF4', cut: 'D22', label: 'green lamp', wall: 'top', x: 255, z: 50, w: 29, h: 29, in: 35, out: 10, round: true, note: 'Ø22.5 hole, 35 mm deep, front Ø29 (check)' },
    { ref: 'SF1', cut: 'D22', label: 'emergency stop', wall: 'top', x: 310, z: 50, w: 60, h: 60, in: 35, out: 47, round: true, note: 'Ø22.5 hole, Ø60 NOT-HALT legend plate; back right, above the PC' },
    { ref: 'hole', cut: 'SLOT', label: 'cable hole', wall: 'back', x: 140, y: 479, w: 80, h: 30, in: 2, out: 2, note: '80 × 30 slot: motor, encoder, sensors, door switch, camera, bonding wires' }
  ],

  // Printed panels on the side walls: one cut-out in the wall under a 3D-printed plate screwed
  // on from outside, which carries the wall items listed in items in its own holes and closes
  // its spare places with blank plates. z, y, w, h as for the wall items, t = thickness; the
  // items' flanges sit on the panel, so their in / out above include t. opening = the wall
  // cut-out, inset from the panel edges [along the depth, along the height], corners r;
  // screws: fixing holes, [along the depth, down] from the panel corner at z, y, and the screw.
  panels: [
    {
      ref: 'panel', label: 'connector panel', wall: 'right', z: 92, y: 186, w: 132, h: 114, t: 4,
      items: ['XF1', 'XF2', 'XF4', 'XF3', 'XF5', 'XF6'],
      opening: { inset: [6, 13], r: 5 },
      screws: { thread: 'M4', use: 'M4 × 20 through panel and wall', at: [[10, 6], [66, 6], [122, 6], [10, 108], [66, 108], [122, 108]] },
      note: '3D-printed, PETG or ASA; flanges on M3 × 10 with nuts, lock nuts on the M4 inside'
    }
  ],

  // Items on the enclosure top, drawn above the door view; levels from top to bottom.
  top: [],

  fuses: [
    { ref: 'FC4', rating: 'T1A', circuit: 'Control, brake, yellow lamp, STO (-XD2:23, 24)' },
    { ref: 'FC5', rating: 'T0.5A', circuit: 'Red and green lamps' },
    { ref: 'FC6', rating: 'T4A', circuit: 'Industrial PC (12 V)' },
    { ref: 'FC7', rating: 'T2A', circuit: 'Camera (12 V)' },
    { ref: 'FC8', rating: 'T4A', circuit: 'Custom part take-off (12 V)' },
    { ref: 'FC9', rating: 'T3.15A', circuit: 'Custom part take-off (24 V)' },
    { ref: 'XD1', rating: 'T10A', circuit: 'Mains inlet module (holder in -XD1)' }
  ],

  // DC loads per supply and fuse branch; reserve = capacity kept for parts that are not drawn.
  supplies: [
    {
      ref: 'TB1',
      ratedW: 120,
      voltage: 24,
      efficiency: 0.91,
      loads: [
        { branch: 'FC4', fuseA: 1, ref: 'MA1', label: 'Motor holding brake via -KF3 contact 1', w: 7.3 },
        { branch: 'FC4', fuseA: 1, ref: 'KF3', label: 'Brake relay coil through DO3 (Finder 38.51, 10.4 mA)', w: 0.25 },
        { branch: 'FC4', fuseA: 1, ref: 'PF3', label: 'Yellow lamp through DO3, in parallel with the -KF3 coil (about 20 mA)', w: 0.5 },
        { branch: 'FC4', fuseA: 1, ref: 'TA1', label: 'STO inputs 2 × 4 mA, DI4 door signal about 5 mA', w: 0.3 },
        { branch: 'FC4', fuseA: 1, ref: 'XD8', label: 'Limit switches -BG1, -BG2 (about 15 mA each)', w: 0.8 },
        { branch: 'FC4', fuseA: 1, ref: 'GQ1', label: 'Fan 24 V', w: 3 },
        { branch: 'FC5', fuseA: 0.5, ref: 'PF4', label: 'Green lamp through DO1 (about 20 mA)', w: 0.5 },
        { branch: 'FC5', fuseA: 0.5, ref: 'PF2', label: 'Red lamp through DO2 (about 20 mA)', w: 0.5 },
        { branch: 'FC9', fuseA: 3.15, ref: 'reserve', label: 'Custom part, 24 V on FC9 (budget; the EtherCAT I/O shares it later)', w: 55, reserve: true }
      ]
    },
    {
      ref: 'TB2',
      ratedW: 120,
      voltage: 12,
      efficiency: 0.89,
      loads: [
        { branch: 'FC6', fuseA: 4, ref: 'KF1', label: 'MSI Cubi N ADL S (N100), with USB loads (estimate)', w: 30 },
        { branch: 'FC7', fuseA: 2, ref: 'BR1', label: 'Camera through -WD5, limit of the cable (8 V / 2 A)', w: 16 },
        { branch: 'FC8', fuseA: 4, ref: 'reserve', label: 'Custom part, 12 V on FC8 (budget)', w: 36, reserve: true }
      ]
    }
  ],

  // Only what dissipates inside the enclosure; the signal lamps are outside or on the wall.
  losses: [
    { ref: 'TA1', label: 'Servo drive, partial load (estimate)', w: 25 },
    { ref: 'TB1', label: '24 V supply loss at the budgeted load', fromSupply: 'TB1' },
    { ref: 'TB2', label: '12 V supply loss at the budgeted load', fromSupply: 'TB2' },
    { ref: 'reserve', label: 'Reserve: EtherCAT I/O', w: 3 },
    { ref: 'KF3', label: 'Brake relay coil', w: 0.25 },
    { ref: 'KF1', label: 'MSI Cubi N ADL S (N100, 6 W TDP), typical (estimate)', w: 15 },
    { ref: 'FB, FC, XD', label: 'RCCB, breakers, fuses, terminals and wiring', w: 3 }
  ],

  // insideLimit: the lowest rated ambient of the devices inside (the PC, MSI Cubi N ADL S:
  // 0-35 degC), which also caps the room temperatures worth checking.
  thermal: {
    ambient: [20, 25, 30],
    insideLimit: 35,
    limitBy: 'PC -KF1 (0–35 °C)',
    fanDelta: 5,
    fanFactor: 3.1
  }
};
