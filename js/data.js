window.Wiring = window.Wiring || {};

// Device designations follow IEC 81346-2:2019 classes (FB residual current protection, FC
// overcurrent protection, TA/TB converters, KF signal processing, PF indicator,
// SF manual control, RA diode, MA motor, BG sensing position, BR sensing radiation (camera),
// GQ fan, XD power connection, XE earthing, XF signal connection, WD power cables, WG signal
// cables). Terminal markings follow EN 60445 (L, N, PE, L+, M).
//
// group = element type (Wiring.model.DEVICE_GROUPS); location = plate (default), door, wall
// (in or on a side or back wall of the enclosure) or outside (the enclosure).
//
// Pin references are "DEVICE.PIN"; the device id never contains a dot, the pin id may.
// Pin sides: l, r, t, b. "at" is the offset along that side in drawing units.
// face: 'top' or 'bottom' = the face of the device box a conductor leaves on the connection
// map and in the 3D view, where the real connector differs from the side rule (l and t up);
// on a wall item it also keeps a conductor from outside on that inner face.
// kind "conn" = factory connector (no ferrule); "stud" = ring lug on a screw or stud (lug =
// thread); default "term" = screw/spring terminal.
// x/y are the positions on the overview sheet; other sheets are positioned in sheets.js.
Wiring.data = {
  meta: {
    title: 'Rotary platform PoC · electrical',
    project: 'Digitize R · PoC skeleton',
    drawingNo: 'IOB-DR-POC-E01',
    revision: '1.0',
    date: '2026-11-17',
    company: 'IO Builder Kft.',
    state: 'DRAFT'
  },

  devices: [
    {
      id: 'XD0', name: 'Mains plug', type: 'CEE 7/7 (Schuko) · 230 V AC 50 Hz', group: 'connector', location: 'outside',
      x: 40, y: 70, w: 150, h: 165,
      part: 'Schuko plug (CEE 7/7, angled), moulded on the ready-made cord -WD1', source: 'comes with -WD1, no separate purchase; plugged into the wall socket', state: 'ordered',
      pins: [
        { id: 'L', side: 'r', at: 90, label: 'L', kind: 'conn' },
        { id: 'N', side: 'r', at: 115, label: 'N', kind: 'conn' },
        { id: 'PE', side: 'r', at: 140, label: 'PE', kind: 'conn' }
      ]
    },
    {
      id: 'XD1', name: 'Mains inlet module', type: 'IEC 60320 C14 inlet with lit rocker switch (2-pole assumed), fuse holder 5 × 20 mm (T10A) and EMI filter · 250 V AC, 10 A · right side wall, front part, below the socket block', group: 'connector', location: 'wall',
      x: 230, y: 70, w: 130, h: 165,
      part: 'IEC320 C14 filter socket with switch and fuse holder, black, 10 A version (AliExpress; no-name, CE and RoHS self-declared); 50 × 65.5 mm (W × H, measured on the part), body 58 mm deep', source: 'daily ON/OFF switch, its lamp shows power on; an appliance switch, not a supply disconnecting device (EN 60204-1 5.3.2 a–d): unplug the C13 cord before work inside; check on the part: switch poles (2-pole L+N assumed), tab width (4.8 or 6.3 mm faston), internal order (inlet, fuse in L, switch, filter assumed)', state: 'ordered',
      pins: [
        { id: 'L.1', side: 'l', at: 90, label: 'L', kind: 'conn' },
        { id: 'N.1', side: 'l', at: 115, label: 'N', kind: 'conn' },
        { id: 'PE.1', side: 'l', at: 140, label: 'PE', kind: 'conn' },
        { id: 'L', side: 'r', at: 90, label: 'L · faston', term: 'L', kind: 'conn' },
        { id: 'N', side: 'r', at: 115, label: 'N · faston', term: 'N', kind: 'conn' },
        { id: 'PE', side: 'r', at: 140, label: 'PE · faston', term: 'PE', kind: 'conn' }
      ]
    },
    {
      id: 'FB1', name: 'RCCB · type F', type: '2-pole 40 A 30 mA type F · Siemens 5SV3314-3', group: 'protection',
      x: 600, y: 60, w: 150, h: 140,
      part: 'Siemens 5SV3314-3 (2-pole, 40 A, 30 mA, type F)', source: 'type F for a single-phase converter L-N (DIN VDE 0100-530:2018-06); documented deviation from the manual (15.1: type B); 36 mm wide', state: 'ordered',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: '2', side: 'r', at: 90, label: '2' },
        { id: 'N2', side: 'r', at: 115, label: 'N', term: 'N (out)' }
      ]
    },
    {
      id: 'XD9', name: 'N distribution', type: 'blue 4-conductor terminal · N from -FB1 to the drive and both supplies', group: 'terminal',
      x: 600, y: 240, w: 130, h: 165,
      part: 'WAGO 2002-1404 (blue) + 2002-1491 end plate', source: 'rail R3; the 1-pole breakers sit in the conductor that the Schuko plug makes L or N, depending on how it is plugged in', state: 'ordered',
      pins: [
        { id: 'in', side: 'l', at: 90, label: '33 · N in', term: '33 (N in)' },
        { id: 'n1', side: 'r', at: 90, label: '33 · TA1', term: '33 (TA1)' },
        { id: 'n2', side: 'r', at: 115, label: '33 · TB1', term: '33 (TB1)' },
        { id: 'n3', side: 'r', at: 140, label: '33 · TB2', term: '33 (TB2)' }
      ]
    },
    {
      id: 'FC1', name: 'MCB · servo drive', type: '1-pole C6 · Schneider Acti9 iC60N A9F04106', group: 'protection',
      x: 800, y: 60, w: 150, h: 140,
      part: 'Schneider Acti9 iC60N A9F04106 (1-pole, C6)', source: 'A6 manual 13.4 names a 6 A breaker (OSMC32N2D6); C6 keeps 6 A; fallback A9F05106 (1P D6) if it trips at switch-on', state: 'ordered',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'FC2', name: 'MCB · 24 V supply', type: '1-pole C6 · Schneider Acti9 iC60N A9F04106', group: 'protection',
      x: 800, y: 250, w: 150, h: 140,
      part: 'Schneider Acti9 iC60N A9F04106 (1-pole, C6)', source: 'feeds -TB1 only', state: 'ordered',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'FC3', name: 'MCB · 12 V supply', type: '1-pole C6 · Schneider Acti9 iC60N A9F04106', group: 'protection',
      x: 800, y: 440, w: 150, h: 140,
      part: 'Schneider Acti9 iC60N A9F04106 (1-pole, C6)', source: 'feeds -TB2 only', state: 'ordered',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'XE1', name: 'PE terminals', type: '4-conductor PE terminal blocks', group: 'terminal',
      x: 240, y: 300, w: 110, h: 390,
      part: 'WAGO 2002-1407, 4-conductor PE (3 pcs) + jumpers', source: 'TOPJOB S push-in, rail R3, next to -XE2', state: 'ordered',
      pins: [
        { id: 'in', side: 'r', at: 90, label: '30 · spare', term: '30 (spare)' },
        { id: 'p1', side: 'r', at: 115, label: '30 · TA1 PE', term: '30 (TA1)' },
        { id: 'p2', side: 'r', at: 140, label: '30 · TB1 PE', term: '30 (TB1)' },
        { id: 'p3', side: 'r', at: 165, label: '30 · TB2 PE', term: '30 (TB2)' },
        { id: 'p4', side: 'r', at: 190, label: '31 · spare', term: '31 (spare)' },
        { id: 'p5', side: 'r', at: 215, label: '31 · 0 V (PELV)', term: '31 (0 V)' },
        { id: 'p6', side: 'r', at: 240, label: '31 · spare', term: '31 (spare)' },
        { id: 'p7', side: 'r', at: 265, label: '31 · plate -XE3', term: '31 (XE3)' },
        { id: 'p8', side: 'r', at: 290, label: '32 · spare (I/O)', term: '32 (spare I/O)' },
        { id: 'p9', side: 'r', at: 315, label: '32 · from -XE2', term: '32 (XE2)' },
        { id: 'p10', side: 'r', at: 340, label: '32 · spare', term: '32 (spare)' },
        { id: 'p11', side: 'r', at: 365, label: '32 · spare', term: '32 (spare)' }
      ]
    },
    {
      id: 'XE2', name: 'PE terminal block, plate', type: '4-conductor ground terminal block 4 mm², contact foot on rail R3 · takes the incoming protective conductor from the mains inlet and the bonding wires of the drive housing, bonded to the mounting plate', group: 'terminal',
      x: 240, y: 700, w: 130, h: 190,
      part: 'WAGO 2004-1407 (TOPJOB S, 4 mm², green-yellow) + 2004-1491 end plate, left end of rail R3 above the cable slot', source: 'one conductor per clamp (EN 60204-1 13.1.1), each removable on its own; the contact foot bonds the block to rail R3, which is screwed to the galvanized plate with a serrated washer under each screw head and nut; the clamps are joined inside the block, not through the rail', state: 'ordered',
      pins: [
        { id: 'c1', side: 'r', at: 90, label: '29 · PE in from -XD1', term: '29' },
        { id: 'c2', side: 'r', at: 115, label: '29 · to -XE1:32', term: '29' },
        { id: 'c3', side: 'r', at: 140, label: '29 · XE5 top plate', term: '29' },
        { id: 'c4', side: 'r', at: 165, label: '29 · XE4 baseplate', term: '29' }
      ]
    },
    {
      id: 'XE3', name: 'Plate earth point', type: 'M6 earth screw on the mounting plate, left of duct D4, left of the cable slot', group: 'terminal',
      x: 600, y: 450, w: 130, h: 120,
      part: 'M6 × 20 screw put in from behind (its head behind the plate, the tail would hit the back wall the other way round), a serrated washer under the head, and on the front a serrated washer, the ring lug of wire 90 and the lock nut, all fitted and tightened on the bench before the plate goes into the enclosure (the head cannot be held afterwards); an earth symbol label (IEC 60417-5019) next to it', source: 'dedicated protective connecting point of the mounting plate (EN 60204-1 8.2.4: no other function, such as fixing a part); wire 90 from -XE1', state: 'proposed',
      pins: [
        { id: 'stud', side: 'l', at: 90, label: 'PE', kind: 'stud', lug: 'M6' }
      ]
    },
    {
      id: 'XE4', name: 'Earth point, baseplate', type: 'M6 earth screw on the anodised aluminium baseplate (10 mm) that carries the motor -MA1', group: 'terminal', location: 'outside',
      x: 400, y: 400, w: 150, h: 120,
      part: 'M6 screw and nut through the plate: anodising removed down to bare metal around the hole (about twice the washer diameter), a serrated washer on the bare aluminium, a steel washer, the yellow M6 ring lug, the nut; a thin film of acid-free contact grease on the bare spot', source: 'bonded to -XE2 by wire 77 (required: the motor and its cable sit on this plate, and it must stay bonded with the motor removed)', state: 'proposed',
      pins: [
        { id: 'stud', side: 'l', at: 90, label: 'PE', kind: 'stud', lug: 'M6' }
      ]
    },
    {
      id: 'XE5', name: 'Earth point, top plate', type: 'M6 earth screw on the anodised aluminium top plate (10 mm) above the four columns', group: 'terminal', location: 'outside',
      x: 400, y: 560, w: 150, h: 120,
      part: 'M6 screw and nut through the plate: anodising removed down to bare metal around the hole (about twice the washer diameter), a serrated washer on the bare aluminium, a steel washer, the yellow M6 ring lug, the nut; a thin film of acid-free contact grease on the bare spot', source: 'bonded to -XE2 by wire 78 (keeps the top plate bonded whatever the column joints measure); the frames and the door above the columns are bonded from this plate with local jumpers', state: 'proposed',
      pins: [
        { id: 'stud', side: 'l', at: 90, label: 'PE', kind: 'stud', lug: 'M6' }
      ]
    },
    {
      id: 'TB1', name: 'Power supply 24 V DC', type: 'Mean Well XDR-120E-24 · 120 W / 5 A', group: 'supply',
      x: 1020, y: 250, w: 170, h: 165,
      part: 'Mean Well XDR-120E-24 (30 × 125.2 × 116 mm; DC output on the top face, AC input and FG at the bottom; DC OK relay contact not used)', source: 'meanwell.hu; budget about 68 W (57 %) with the custom part on FC9, which the EtherCAT I/O shares; overload: constant current at 105–130 % (5.25–6.5 A) without shutdown', state: 'ordered',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L', face: 'bottom' },
        { id: 'N', side: 'l', at: 115, label: 'N', face: 'bottom' },
        { id: 'PE', side: 'l', at: 140, label: 'PE', face: 'bottom' },
        { id: 'VP', side: 'r', at: 90, label: '+V', face: 'top' },
        { id: 'VM', side: 'r', at: 125, label: '−V', face: 'top' }
      ]
    },
    {
      id: 'TB2', name: 'Power supply 12 V DC', type: 'Mean Well XDR-120E-12 · 120 W / 10 A', group: 'supply',
      x: 1020, y: 460, w: 170, h: 165,
      part: 'Mean Well XDR-120E-12 (30 × 125.2 × 116 mm; DC output on the top face, AC input and FG at the bottom; DC OK relay contact not used)', source: 'PC, camera and the custom part on FC8, budget about 82 W (68 %); output adjustable 12–15 V, set to about 13 V; terminals 16–10 AWG (1.5 mm² wires); FG to PE; overload: constant current at 105–130 % (10.5–13 A) without shutdown', state: 'ordered',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L', face: 'bottom' },
        { id: 'N', side: 'l', at: 115, label: 'N', face: 'bottom' },
        { id: 'PE', side: 'l', at: 140, label: 'PE', face: 'bottom' },
        { id: 'VP', side: 'r', at: 90, label: '+V', face: 'top' },
        { id: 'VM', side: 'r', at: 125, label: '−V', face: 'top' }
      ]
    },
    {
      id: 'XD5', name: '12 V distribution', type: 'fuse terminals FC6, FC7 (5×20), M terminal', group: 'terminal',
      x: 760, y: 700, w: 210, h: 220,
      part: 'Weidmüller WSI 4 fuse terminals (2), WAGO 2002-1401 4-conductor (1)', source: 'L+ 12 V lands on the FC6 input and is bridged to the FC7 input with a short wire and on to FC8 on -XD11; the M terminal sends M to the common GND on -XD11, where the 0 V of both supplies is joined; at the right end of R2', state: 'ordered',
      pins: [
        { id: 'IN', side: 'l', at: 90, label: 'L+ in (FC6)', term: 'FC6 in' },
        { id: 'IN7', side: 'l', at: 115, label: 'FC7 in', term: 'FC7 in' },
        { id: 'IN0', side: 'l', at: 140, label: '28 · M in', term: '28 (M in)' },
        { id: 'OPE', side: 'l', at: 165, label: '28 · M to -XD11', term: '28 (to -XD11)' },
        { id: 'FC6', side: 'r', at: 90, label: 'FC6 · T4A · PC', term: 'FC6' },
        { id: 'FC7', side: 'r', at: 115, label: 'FC7 · T2A · camera', term: 'FC7' },
        { id: 'M1', side: 'r', at: 140, label: '28 · M · camera', term: '28 (camera)' },
        { id: 'M2', side: 'r', at: 165, label: '28 · M · PC', term: '28 (PC)' },
        { id: 'W', side: 'r', at: 190, label: 'WD4', kind: 'conn' }
      ]
    },
    {
      id: 'XD11', name: 'Custom part take-off', type: 'fuse terminals FC8 (+12 V) and FC9 (+24 V) (5×20), GND terminal', group: 'terminal',
      x: 760, y: 960, w: 270, h: 220,
      part: 'Weidmüller WSI 4 fuse terminals (2, FC8 and FC9), WAGO 2002-1401 4-conductor (1) + 2002-1491 end plate', source: 'on R1 at the left, between two end stops: the outputs of FC8 (+12 V, T4A) and FC9 (+24 V, T3.15A) and the GND terminal are the take-off points of the custom part; the GND terminal joins the 0 V of both supplies (M from -XD2 and -XD5), which is earthed at -XD2 only', state: 'ordered',
      pins: [
        { id: 'IN8', side: 'l', at: 90, label: 'FC8 in · 12 V', term: 'FC8 in' },
        { id: 'IN9', side: 'l', at: 115, label: 'FC9 in · 24 V', term: 'FC9 in' },
        { id: 'G24', side: 'l', at: 140, label: '34 · GND · M 24 V in', term: '34 (M 24 V)' },
        { id: 'G12', side: 'l', at: 165, label: '34 · GND · M 12 V in', term: '34 (M 12 V)' },
        { id: 'FC8', side: 'r', at: 90, label: 'FC8 T4A · +12 V out', term: 'FC8 (+12 V)' },
        { id: 'FC9', side: 'r', at: 115, label: 'FC9 T3.15A · +24 V out', term: 'FC9 (+24 V)' },
        { id: 'GND1', side: 'r', at: 140, label: '34 · GND · custom', term: '34 (custom 1)' },
        { id: 'GND2', side: 'r', at: 165, label: '34 · GND · custom', term: '34 (custom 2)' }
      ]
    },
    {
      id: 'XD2', name: '24 V distribution', type: 'fuse terminals FC4, FC5 (5×20), L+ (C) and M terminals', group: 'terminal',
      x: 1020, y: 700, w: 210, h: 740,
      part: 'Weidmüller WSI 4 fuse terminals (2), WAGO 2002-1401 4-conductor (5) with 2002-402 jumpers', source: 'L+ lands on the FC4 input and is bridged to the other fuse inputs with short wires; FC4 output to "C in" (-XD2:23) with a short wire; fuses, C and M on R2; M to PE from the M terminals', state: 'ordered',
      pins: [
        { id: 'IN', side: 'l', at: 90, label: 'L+ in (FC4)', term: 'FC4 in' },
        { id: 'IN5', side: 'l', at: 115, label: 'FC5 in', term: 'FC5 in' },
        { id: 'IN0', side: 'l', at: 225, label: '25 · M in', term: '25 (M in)' },
        { id: 'OPE', side: 'l', at: 250, label: '26 · M to PE', term: '26 (PE bond)' },
        { id: 'FC4', side: 'r', at: 90, label: 'FC4 · T1A · control', term: 'FC4' },
        { id: 'CIN', side: 'r', at: 115, label: '23 · C in (from FC4)', term: '23 (C in)' },
        { id: 'FC5', side: 'r', at: 140, label: 'FC5 · T0.5A · lamps', term: 'FC5' },
        { id: 'C1', side: 'r', at: 250, label: '23 · C · DO3+', term: '23 (DO3+)' },
        { id: 'C2', side: 'r', at: 275, label: '23 · C · fan', term: '23 (fan)' },
        { id: 'C3', side: 'r', at: 300, label: '23 · C · limit switches', term: '23 (sensors)' },
        { id: 'C4', side: 'r', at: 325, label: '24 · C · STO', term: '24 (STO)' },
        { id: 'C5', side: 'r', at: 350, label: '24 · C · door switch', term: '24 (door)' },
        { id: 'C6', side: 'r', at: 375, label: '24 · C · KF3', term: '24 (KF3)' },
        { id: 'C7', side: 'r', at: 400, label: '24 · C · spare', term: '24 (spare)' },
        { id: 'M1', side: 'r', at: 485, label: '25 · M · lamps', term: '25 (lamps)' },
        { id: 'M2', side: 'r', at: 510, label: '25 · M · KF3 A2', term: '25 (KF3)' },
        { id: 'M3', side: 'r', at: 535, label: '25 · M · brake', term: '25 (brake)' },
        { id: 'M4', side: 'r', at: 560, label: '26 · M · STO COM', term: '26 (COM)' },
        { id: 'M5', side: 'r', at: 585, label: '26 · M · to the common GND', term: '26 (to -XD11)' },
        { id: 'M6', side: 'r', at: 610, label: '26 · M · -WG2 shield', term: '26 (WG2 shield)' },
        { id: 'M7', side: 'r', at: 635, label: '27 · M · fan', term: '27 (fan)' },
        { id: 'M8', side: 'r', at: 660, label: '27 · M · limit switches', term: '27 (sensors)' },
        { id: 'M9', side: 'r', at: 685, label: '27 · M · spare', term: '27 (spare)' },
        { id: 'M10', side: 'r', at: 710, label: '27 · M · spare', term: '27 (spare)' }
      ]
    },
    {
      id: 'TA1', name: 'Servo drive', type: 'StepperOnline A6-EC400H2B1-M17-STO · 400 W', group: 'drive',
      x: 1300, y: 40, w: 240, h: 650,
      part: 'A6-EC400H2B1-M17-STO (kit)', source: 'StepperOnline', state: 'ordered',
      memo: [
        'Control supply from main circuit',
        '(size A: no L1C/L2C)',
        '',
        'No internal braking resistor',
        '',
        'DO: max. 30 V DC / 50 mA, high-side',
        'DO1 ready (green) · C04.30/31 = 1/0',
        'DO2 fault (red) · C04.32 = 4',
        'DO3 brake · C05.10 = 200 ms',
        'DI4 door open · C04.0C = 0',
        '',
        'CN5 (top): 1 COM · 2 24 V int.',
        '3 STO1 · 4 STO2'
      ],
      memoY: 270,
      pins: [
        { id: 'L1', side: 'l', at: 90, label: 'L1', face: 'bottom' },
        { id: 'L2', side: 'l', at: 115, label: 'L2', face: 'bottom' },
        { id: 'PE', side: 'l', at: 140, label: 'PE · M4', term: 'PE', kind: 'stud', lug: 'M4', face: 'bottom' },
        { id: 'U', side: 'r', at: 90, label: 'U' },
        { id: 'V', side: 'r', at: 115, label: 'V' },
        { id: 'W', side: 'r', at: 140, label: 'W' },
        { id: 'PEM', side: 'r', at: 165, label: 'PE · shield', term: 'PE (motor)' },
        { id: 'CN2', side: 'r', at: 230, label: 'CN2 encoder', term: 'CN2', kind: 'conn' },
        { id: 'CN3', side: 'b', at: 30, label: 'CN3', term: 'CN3 (EtherCAT IN)', kind: 'conn' },
        { id: 'CN1', side: 'b', at: 80, label: 'CN1', term: 'CN1 (I/O)', kind: 'conn' },
        { id: 'STO1', side: 'b', at: 135, label: 'STO1', term: 'CN5.3 (STO1)', face: 'top' },
        { id: 'STO2', side: 'b', at: 175, label: 'STO2', term: 'CN5.4 (STO2)', face: 'top' },
        { id: 'COM', side: 'b', at: 215, label: 'COM', term: 'CN5.1 (COM)', face: 'top' }
      ]
    },
    {
      id: 'MA1', name: 'Servo motor with brake', type: 'A6M60-400H2B1-M17 · brake 24 V / 7.3 W', group: 'field', location: 'outside',
      x: 2150, y: 40, w: 200, h: 330,
      part: 'A6M60-400H2B1-M17 (kit)', source: 'StepperOnline', state: 'ordered',
      memo: ['17-bit absolute', 'brake 1.27 Nm', 'min. 21.6 V at brake'],
      memoY: 262, memoAlign: 'right',
      pins: [
        { id: 'U', side: 'l', at: 90, label: 'U (2)', kind: 'conn' },
        { id: 'V', side: 'l', at: 115, label: 'V (1)', kind: 'conn' },
        { id: 'W', side: 'l', at: 140, label: 'W (3)', kind: 'conn' },
        { id: 'PE', side: 'l', at: 165, label: 'PE (4)', kind: 'conn' },
        { id: 'BKA', side: 'l', at: 215, label: 'BK (A)', term: 'BK A', kind: 'conn' },
        { id: 'BKB', side: 'l', at: 240, label: 'BK (B)', term: 'BK B', kind: 'conn' },
        { id: 'ENC', side: 'l', at: 295, label: 'Encoder', kind: 'conn' }
      ]
    },
    {
      id: 'RA1', name: 'Freewheeling diode', type: 'Legrand Viking 3 037154 · 1N4007, 1 A / 250 V', group: 'relay',
      x: 1600, y: 440, w: 150, h: 140,
      part: 'Legrand 037154 (diode-carrier terminal, screw, 5 mm) + end plate 037555', source: 'cathode K to the +24 V side of the brake (BK+); Legrand does not document the diode direction: check the printed symbol or measure before wiring', state: 'ordered',
      pins: [
        { id: 'K', side: 'r', at: 90, label: 'K · cathode, to BK+', term: 'K (cathode)' },
        { id: 'A', side: 'r', at: 115, label: 'A · anode, to BK−', term: 'A (anode)' }
      ]
    },
    {
      id: 'XD3', name: 'Brake terminals', type: 'BK+ / BK− · 4-conductor, diode on its own clamps', group: 'terminal',
      x: 1800, y: 400, w: 130, h: 190,
      part: 'WAGO 2002-1401, 4-conductor (2 pcs)', source: 'TOPJOB S push-in', state: 'ordered',
      pins: [
        { id: '1a', side: 'l', at: 90, label: '13 · BK+', term: '13' },
        { id: '1c', side: 'l', at: 115, label: '13 · diode K', term: '13 (diode)' },
        { id: '2a', side: 'l', at: 140, label: '14 · BK−', term: '14' },
        { id: '2c', side: 'l', at: 165, label: '14 · diode A', term: '14 (diode)' },
        { id: '1b', side: 'r', at: 90, label: '13', term: '13 (motor)' },
        { id: '2b', side: 'r', at: 140, label: '14', term: '14 (motor)' }
      ]
    },
    {
      id: 'KF3', name: 'Brake relay', type: 'Finder 38.51.7.024.0050 · 24 V DC (19.2–28.8 V, 10.4 mA), 1 CO 6 A, 6.2 mm', group: 'relay',
      x: 1800, y: 640, w: 150, h: 165,
      part: 'Finder 38.51.7.024.0050 (relay 34.51.7.024.0010 on socket 93.01.7.024 with its retaining clip; green LED, freewheeling and reverse-polarity diodes built in, + on A1; box clamps 1 × 2.5 or 2 × 1.5 mm², 0.5 Nm)', source: 'coil switched on its L+ side by DO3 (brake): A1 from DO3− on -XD4:12, A2 straight to M (-XD2:25), the yellow lamp -PF3 in parallel from A1 (wire 93); common 11 from C (-XD2:24, FC4), NO 14 switches the brake, NC 12 free; contacts at the top end, coil at the bottom end', state: 'ordered',
      pins: [
        { id: 'A2', side: 'l', at: 90, label: 'A2', face: 'bottom' },
        { id: '11', side: 'l', at: 115, label: '11' },
        { id: 'A1', side: 'l', at: 140, label: 'A1 · +', term: 'A1', face: 'bottom' },
        { id: '14', side: 'r', at: 90, label: '14', face: 'top' },
        { id: '12', side: 'r', at: 115, label: '12', face: 'top' }
      ]
    },
    {
      id: 'PF2', name: 'Signal lamp red', type: 'AUSPICIOUS L22 · Ø22.5 LED, red, 24 V DC, IP65 · enclosure top, left of the emergency stop', group: 'operator', location: 'wall',
      x: 1800, y: 860, w: 150, h: 140,
      part: 'AUSPICIOUS L22 24VDC R (Ø22.5 mm hole, domed lens)', source: 'Ø22.5 mm hole in the enclosure top, left of the emergency stop (red, yellow, green from the left); lit on a drive fault: DO2 = fault (C04.32 = 4)', state: 'ordered',
      pins: [
        { id: 'X1', side: 'l', at: 90, label: 'X1 · + DO2' },
        { id: 'X2', side: 'l', at: 115, label: 'X2 · − M' }
      ]
    },
    {
      id: 'PF3', name: 'Signal lamp yellow', type: 'AUSPICIOUS L22 · Ø22.5 LED, yellow, 24 V DC, IP65 · enclosure top, left of the emergency stop', group: 'operator', location: 'wall',
      x: 1980, y: 640, w: 150, h: 140,
      part: 'AUSPICIOUS L22 24VDC Y (Ø22.5 mm hole, domed lens)', source: 'Ø22.5 mm hole in the enclosure top, left of the emergency stop (red, yellow, green from the left); lit while the axis is enabled and the brake released: in parallel with the -KF3 coil on DO3', state: 'ordered',
      pins: [
        { id: 'X1', side: 'l', at: 90, label: 'X1 · + DO3' },
        { id: 'X2', side: 'l', at: 115, label: 'X2 · − M' }
      ]
    },
    {
      id: 'PF4', name: 'Signal lamp green', type: 'AUSPICIOUS L22 · Ø22.5 LED, green, 24 V DC, IP65 · enclosure top, left of the emergency stop', group: 'operator', location: 'wall',
      x: 2160, y: 710, w: 150, h: 140,
      part: 'AUSPICIOUS L22 24VDC G (Ø22.5 mm hole, domed lens)', source: 'Ø22.5 mm hole in the enclosure top, left of the emergency stop (red, yellow, green from the left); lit while the drive is ready: DO1 = servo ready (C04.30 = 1)', state: 'ordered',
      pins: [
        { id: 'X1', side: 'l', at: 90, label: 'X1 · + DO1' },
        { id: 'X2', side: 'l', at: 115, label: 'X2 · − M' }
      ]
    },
    {
      id: 'XD10', name: 'Signal lamp terminals', type: 'RD, YE, GN, M · 4-conductor', group: 'terminal',
      x: 1980, y: 820, w: 150, h: 240,
      part: 'WAGO 2002-1401 (4 pcs)', source: 'cores of -WG5 land here; DO2 feeds red, DO3 (with the -KF3 coil) yellow, DO1 green; the lamp returns are chained from lamp to lamp and come back on one core to the M terminal', state: 'ordered',
      pins: [
        { id: 'RDc', side: 'l', at: 90, label: '15 · RD', term: '15 (RD lamp)' },
        { id: 'YEc', side: 'l', at: 115, label: '16 · YE', term: '16 (YE lamp)' },
        { id: 'GNc', side: 'l', at: 140, label: '17 · GN', term: '17 (GN lamp)' },
        { id: 'ML', side: 'l', at: 165, label: '18 · lamps', term: '18 (lamps)' },
        { id: 'RD1', side: 'r', at: 90, label: '15 · DO2', term: '15 (DO2)' },
        { id: 'YE1', side: 'r', at: 115, label: '16 · DO3', term: '16 (DO3)' },
        { id: 'GN1', side: 'r', at: 140, label: '17 · DO1', term: '17 (DO1)' },
        { id: 'M', side: 'r', at: 165, label: '18 · M', term: '18' }
      ]
    },
    {
      id: 'XD4', name: 'CN1 terminals', type: 'cores of -WG2: DO1 green lamp, DO2 red lamp, DO3 brake relay coil and yellow lamp, all switching on the L+ side', group: 'terminal',
      x: 1560, y: 780, w: 190, h: 240,
      part: 'WAGO 2002-1401 (1) + 2002-1201 (4)', source: 'TOPJOB S push-in; every DO is wired high-side (EN 60204-1 9.4.3.1): DO+ on fused L+ (FC5 for DO1 and DO2 on 8, FC4 through -XD2:23 for DO3 on 11), DO− to the lamp or coil, its other end straight to M', state: 'ordered',
      pins: [
        { id: '1a', side: 'l', at: 90, label: '8 · CN1.1 DO1+', term: '8 (DO1+)' },
        { id: '1b', side: 'l', at: 115, label: '8 · CN1.3 DO2+', term: '8 (DO2+)' },
        { id: '2a', side: 'l', at: 140, label: '9 · CN1.6 DO1−', term: '9 (CN1)' },
        { id: '3a', side: 'l', at: 165, label: '10 · CN1.2 DO2−', term: '10 (CN1)' },
        { id: '4a', side: 'l', at: 190, label: '11 · CN1.5 DO3+', term: '11 (CN1)' },
        { id: '5a', side: 'l', at: 215, label: '12 · CN1.4 DO3−', term: '12 (CN1)' },
        { id: '1', side: 'r', at: 90, label: '8 · L+ FC5', term: '8' },
        { id: '2', side: 'r', at: 140, label: '9 · green', term: '9' },
        { id: '3', side: 'r', at: 165, label: '10 · red', term: '10' },
        { id: '4', side: 'r', at: 190, label: '11 · L+ FC4', term: '11' },
        { id: '5', side: 'r', at: 215, label: '12 · KF3 A1', term: '12' }
      ]
    },
    {
      id: 'SF1', name: 'Emergency stop', type: 'Schneider XB5AS8444 · Ø40 mushroom, twist release, 2 NC · enclosure top, back right', group: 'operator', location: 'wall',
      x: 1300, y: 760, w: 170, h: 140,
      part: 'Schneider Harmony XB5AS8444 + ZBY9220 yellow legend plate "NOT-HALT"', source: 'Ø22.5 hole in the enclosure top, back right, 310 mm from the left edge and 50 mm from the back wall, above the PC', state: 'ordered',
      pins: [
        { id: '11', side: 'l', at: 90, label: '11' },
        { id: '21', side: 'l', at: 115, label: '21' },
        { id: '12', side: 'r', at: 90, label: '12' },
        { id: '22', side: 'r', at: 115, label: '22' }
      ]
    },
    {
      id: 'KF1', name: 'Industrial PC', type: 'MSI Cubi N ADL S-225BEU · Intel N100, fanless · IO Builder EtherCAT master', group: 'controller',
      x: 760, y: 1000, w: 210, h: 290,
      part: 'MSI Cubi N ADL S-225BEU-BN100XX (barebone, 124 × 124 × 53.7 mm, VESA 100 kit)', source: 'top right of the mounting plate, on its VESA bracket on four M4 standoff columns (about 67 mm), over duct D1, its top edge 7.5 mm below the top edge of the plate; rear panel (2 × LAN, HDMI, DP, 2 × USB 2.0, DC in) facing down, front panel up and unused; fanless, 0–35 °C; MSI supplies a 19 V / 65 W adapter, here fed from 12 V through FC6 (check on the bench); BIOS set to power on after a power loss', state: 'ordered',
      pins: [
        { id: 'P12', side: 'r', at: 90, label: 'DC in + (jack)', term: 'DC jack +', kind: 'conn' },
        { id: 'M0', side: 'r', at: 115, label: 'DC in − (jack)', term: 'DC jack −', kind: 'conn' },
        { id: 'LAN', side: 'r', at: 140, label: 'LAN1 · EtherCAT', term: 'LAN1', kind: 'conn' },
        { id: 'LAN2', side: 'r', at: 165, label: 'LAN2 · network', term: 'LAN2', kind: 'conn' },
        { id: 'USB1', side: 'r', at: 190, label: 'USB 2.0 (rear)', term: 'USB 1', kind: 'conn' },
        { id: 'USB2', side: 'r', at: 215, label: 'USB 2.0 (rear)', term: 'USB 2', kind: 'conn' },
        { id: 'HDMI', side: 'r', at: 240, label: 'HDMI', term: 'HDMI', kind: 'conn' }
      ]
    },
    {
      id: 'XD7', name: 'STO and door terminals', type: 'STO feed through the door switch, STO1 and STO2 from the emergency stop, COM, door-open signal · between -SF1, -BG3, -WG2 and CN5 of the drive', group: 'terminal',
      x: 1300, y: 940, w: 190, h: 290,
      part: 'WAGO 2002-1201 (7 pcs)', source: 'left end of rail R2, next to duct D4: the wires from -SF1, the cores of -WG15 and M land here, and the 0.5 mm² wires 99–101 go on into the spring terminals of CN5 on the drive', state: 'ordered',
      pins: [
        { id: '1a', side: 'l', at: 90, label: '1 · from -XD2:24', term: '1' },
        { id: '3a', side: 'l', at: 115, label: '3 · to SF1 11', term: '3' },
        { id: '2a', side: 'l', at: 140, label: '2 · STO1 to CN5', term: '2 (CN5)' },
        { id: '4a', side: 'l', at: 165, label: '4 · STO2 to CN5', term: '4 (CN5)' },
        { id: '5a', side: 'l', at: 190, label: '5 · M in', term: '5' },
        { id: '5b', side: 'l', at: 215, label: '5 · COM to CN5', term: '5 (CN5)' },
        { id: '6a', side: 'l', at: 240, label: '6 · +24 V from -XD2:24', term: '6' },
        { id: '7a', side: 'l', at: 265, label: '7 · DI4 to CN1.7', term: '7 (CN1)' },
        { id: '1b', side: 'r', at: 90, label: '1 · BG3 3', term: '1 (BG3)' },
        { id: '2b', side: 'r', at: 115, label: '2 · SF1 12', term: '2 (SF1)' },
        { id: '3b', side: 'r', at: 140, label: '3 · BG3 4', term: '3 (BG3)' },
        { id: '4b', side: 'r', at: 165, label: '4 · SF1 22', term: '4 (SF1)' },
        { id: '6b', side: 'r', at: 190, label: '6 · BG3 1', term: '6 (BG3)' },
        { id: '7b', side: 'r', at: 215, label: '7 · BG3 2', term: '7 (BG3)' }
      ]
    },
    {
      id: 'BT1', name: 'Fan thermostat', type: 'Enclosure thermostat, NO (closes on rise), DIN rail · STEGO KTS 011 type, set to 20 °C', group: 'cooling',
      x: 1560, y: 880, w: 170, h: 140,
      part: 'KTS 011 type thermostat, NO contact, 60 × 33 × 43 mm, on rail R1', source: 'switches the fan -GQ1 on above the set temperature and off again about 7 K below it: set to 20 °C, the fan stops below about 13 °C and the cabinet warms itself, so the PC (0–35 °C) stays above freezing; contact DC 30 W at 24 V, the fan draws 1.1 W; terminal numbers per the delivered part', state: 'ordered',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1 · in' },
        { id: '2', side: 'r', at: 115, label: '2 · to fan' }
      ]
    },
    {
      id: 'GQ1', name: 'Fan', type: 'Sunon MF92252V3 · 24 V DC 92 mm, 67 m³/h, 1.1 W, finger guards', group: 'cooling', location: 'wall',
      x: 1560, y: 1060, w: 170, h: 140,
      part: 'Sunon MF92252V3-1000U-A99 (92 × 92 × 25 mm) in the right side wall, blowing in onto the PC', source: 'keeps the inside within a few K of the room: the PC is rated 0–35 °C (thermal check)', state: 'ordered',
      pins: [
        { id: 'P', side: 'l', at: 90, label: '+', kind: 'conn' },
        { id: 'M', side: 'l', at: 115, label: '−', kind: 'conn' }
      ]
    },
    {
      id: 'XD8', name: 'Limit switch terminals', type: '+24 V, 0 V, DI1, DI2 for -BG1/-BG2', group: 'terminal',
      x: 240, y: 880, w: 230, h: 245,
      part: 'WAGO 2002-1401 (2) + 2002-1201 (2)', source: 'rail R2; sensor cables from the back wall land here; DI and COM+ go on through -WG2', state: 'ordered',
      pins: [
        { id: 'P1', side: 'l', at: 90, label: '19 · + in', term: '19' },
        { id: 'Z1', side: 'l', at: 115, label: '20 · 0 V in', term: '20' },
        { id: 'D1b', side: 'l', at: 140, label: '21 · DI1 · CN1.10', term: '21 (CN1)' },
        { id: 'D2b', side: 'l', at: 165, label: '22 · DI2 · CN1.9', term: '22 (CN1)' },
        { id: 'Z4', side: 'l', at: 190, label: '20 · COM+ · CN1.13', term: '20 (COM+)' },
        { id: 'P2', side: 'r', at: 90, label: '19 · + · BG1', term: '19 (BG1)' },
        { id: 'P3', side: 'r', at: 115, label: '19 · + · BG2', term: '19 (BG2)' },
        { id: 'Z2', side: 'r', at: 140, label: '20 · 0 V · BG1', term: '20 (BG1)' },
        { id: 'Z3', side: 'r', at: 165, label: '20 · 0 V · BG2', term: '20 (BG2)' },
        { id: 'D1a', side: 'r', at: 190, label: '21 · DI1 · BG1', term: '21 (BG1)' },
        { id: 'D2a', side: 'r', at: 215, label: '22 · DI2 · BG2', term: '22 (BG2)' }
      ]
    },
    {
      id: 'BG1', name: 'Limit switch +', type: 'LJ8A3-2-Z/AY · inductive M8, PNP NC, 6–36 V, 2 mm, 1 m cable (part on hand)', group: 'field', location: 'outside',
      x: 540, y: 1180, w: 150, h: 165,
      part: 'LJ8A3-2-Z/AY, M8 × 1 body 51 mm, PNP normally closed, 300 mA, LED', source: 'positive end of travel, drive DI1; output on while no steel is in front of it', state: 'in stock',
      pins: [
        { id: 'BN', side: 'l', at: 90, label: 'BN +', kind: 'conn' },
        { id: 'BU', side: 'l', at: 115, label: 'BU 0 V', kind: 'conn' },
        { id: 'BK', side: 'l', at: 140, label: 'BK out', kind: 'conn' }
      ]
    },
    {
      id: 'BG2', name: 'Limit switch −', type: 'LJ8A3-2-Z/AY · inductive M8, PNP NC, 6–36 V, 2 mm, 1 m cable (part on hand)', group: 'field', location: 'outside',
      x: 540, y: 1350, w: 150, h: 165,
      part: 'LJ8A3-2-Z/AY, M8 × 1 body 51 mm, PNP normally closed, 300 mA, LED', source: 'negative end of travel, drive DI2; output on while no steel is in front of it', state: 'in stock',
      pins: [
        { id: 'BN', side: 'l', at: 90, label: 'BN +', kind: 'conn' },
        { id: 'BU', side: 'l', at: 115, label: 'BU 0 V', kind: 'conn' },
        { id: 'BK', side: 'l', at: 140, label: 'BK out', kind: 'conn' }
      ]
    },
    {
      id: 'BG3', name: 'Door switch', type: 'Moujen ME-8104 · limit switch, roller lever, 1 NO + 1 NC double break, IP65 · drive-housing door', group: 'field', location: 'outside',
      x: 2150, y: 440, w: 170, h: 190,
      part: 'Moujen ME-8104 (28 × 111 × 39.5 mm, zinc base, 2 × Ø4.2 holes 56 mm apart, built-in strain relief for a 4 × 18 AWG cord), no positive opening', source: 'on the frame at the hinged drive-housing door, the closed door presses the roller lever; NO 3-4 (closed while the door is closed) in the common feed of both STO channels ahead of -SF1, NC 1-2 (closed while the door is open) reports the open door to DI4', state: 'ordered',
      pins: [
        { id: '3', side: 'l', at: 90, label: '3 · NO, door closed', term: '3' },
        { id: '4', side: 'l', at: 115, label: '4 · NO, door closed', term: '4' },
        { id: '1', side: 'l', at: 140, label: '1 · NC, door open', term: '1' },
        { id: '2', side: 'l', at: 165, label: '2 · NC, door open', term: '2' }
      ]
    },
    {
      id: 'XF1', name: 'Network socket (PC)', type: 'RJ45 feedthrough, socket both sides (D-size) · right side wall, socket block', group: 'connector', location: 'wall',
      x: 1800, y: 1080, w: 150, h: 120,
      part: 'D-size RJ45 feedthrough, socket both sides (AliExpress; Neutrik D-size format: Ø24 hole, 2 × M3 on 19 × 24 mm)', source: 'fitted, top row at the back; network to PC LAN2', state: 'ordered',
      pins: [
        { id: 'i', side: 'l', at: 90, label: 'inside', kind: 'conn' },
        { id: 'o', side: 'r', at: 90, label: 'outside', kind: 'conn' }
      ]
    },
    {
      id: 'XF2', name: 'USB socket (PC)', type: 'USB 3.0 feedthrough, A socket both sides (D-size) · right side wall, socket block', group: 'connector', location: 'wall',
      x: 1980, y: 1080, w: 150, h: 120,
      part: 'D-size USB 3.0 feedthrough, A socket both sides (AliExpress; Neutrik D-size format: Ø24 hole, 2 × M3 on 19 × 24 mm)', source: 'fitted, top row in the middle; keyboard, mouse, a hub or a stick for the PC', state: 'ordered',
      pins: [
        { id: 'i', side: 'l', at: 90, label: 'inside', kind: 'conn' },
        { id: 'o', side: 'r', at: 90, label: 'outside', kind: 'conn' }
      ]
    },
    {
      id: 'XF3', name: 'Network socket (user)', type: 'RJ45 feedthrough, socket both sides (D-size) · right side wall, socket block', group: 'connector', location: 'wall',
      x: 2160, y: 1080, w: 150, h: 120,
      part: 'D-size RJ45 feedthrough, socket both sides (AliExpress; Neutrik D-size format: Ø24 hole, 2 × M3 on 19 × 24 mm)', source: 'fitted, bottom row at the back; free for the user, not connected inside', state: 'ordered',
      pins: [
        { id: 'i', side: 'l', at: 90, label: 'inside', kind: 'conn' },
        { id: 'o', side: 'r', at: 90, label: 'outside', kind: 'conn' }
      ]
    },
    {
      id: 'XF4', name: 'HDMI socket (PC)', type: 'HDMI feedthrough, socket both sides (D-size) · right side wall, socket block', group: 'connector', location: 'wall',
      x: 1800, y: 1230, w: 150, h: 120,
      part: 'D-size HDMI feedthrough, socket both sides (AliExpress; Neutrik D-size format: Ø24 hole, 2 × M3 on 19 × 24 mm)', source: 'fitted, top row at the front; monitor for the PC', state: 'ordered',
      pins: [
        { id: 'i', side: 'l', at: 90, label: 'inside', kind: 'conn' },
        { id: 'o', side: 'r', at: 90, label: 'outside', kind: 'conn' }
      ]
    },
    {
      id: 'XF5', name: 'Camera USB-C socket', type: 'USB-C feedthrough, socket both sides (D-size) · right side wall, socket block', group: 'connector', location: 'wall',
      x: 1980, y: 1230, w: 150, h: 120,
      part: 'D-size USB-C feedthrough, socket both sides (AliExpress; data rate not stated, check that it carries USB 3 and not only USB 2.0; Neutrik D-size format: Ø24 hole, 2 × M3 on 19 × 24 mm)', source: 'fitted, bottom row in the middle; the camera cable -WG14 comes in through the cable slot and plugs into the inner socket; the external computer plugs into the outer socket', state: 'ordered',
      pins: [
        { id: 'i', side: 'l', at: 90, label: 'inside', kind: 'conn', face: 'top' },
        { id: 'o', side: 'r', at: 90, label: 'outside', kind: 'conn' }
      ]
    },
    {
      id: 'XF6', name: 'HDMI socket (user)', type: 'HDMI feedthrough, socket both sides (D-size) · right side wall, socket block', group: 'connector', location: 'wall',
      x: 2160, y: 1230, w: 150, h: 120,
      part: 'D-size HDMI feedthrough, socket both sides (AliExpress; Neutrik D-size format: Ø24 hole, 2 × M3 on 19 × 24 mm)', source: 'fitted, bottom row at the front; free for the user, not connected inside', state: 'ordered',
      pins: [
        { id: 'i', side: 'l', at: 90, label: 'inside', kind: 'conn' },
        { id: 'o', side: 'r', at: 90, label: 'outside', kind: 'conn' }
      ]
    },
    {
      id: 'XD6', name: 'Camera supply splice', type: 'soldered joint of -WD4 and -WD5, heat-shrink sleeved', group: 'connector', location: 'outside',
      x: 760, y: 1340, w: 190, h: 120,
      part: 'soldered joint, each core in heat-shrink tubing; the D-Tap connectors were cut off', source: 'next to the camera', state: 'ordered',
      pins: [
        { id: 'F', side: 'l', at: 90, label: 'WD4', kind: 'conn' },
        { id: 'M', side: 'r', at: 90, label: 'WD5', kind: 'conn' }
      ]
    },
    {
      id: 'BR1', name: 'Camera', type: 'Sony · NP-FZ100 battery slot', group: 'field', location: 'outside',
      x: 1280, y: 1270, w: 170, h: 140,
      part: 'Sony camera (model open)', source: 'powered through -WD5 instead of the battery', state: 'open',
      pins: [
        { id: 'BAT', side: 'l', at: 90, label: 'NP-FZ100 slot', kind: 'conn' },
        { id: 'USB', side: 'l', at: 115, label: 'USB-C', kind: 'conn' }
      ]
    }
  ],

  // kind: ac | pe | dc | ctl (line weight and grouping). sheet: detail sheet of the wire.
  // color: IEC 60757 code, single-colour wires only (green-yellow for PE is the exception):
  // BK mains L, BU N and every M (0 V of both supplies), GNYE PE, RD 24 V L+ (fused or
  // switched), WH 12 V L+, YE emergency stop and STO chain, GY the switched drive outputs (to the
  // coil of the brake relay and the signal lamps). freeAir: laid outside the wire ducts, straight
  // from terminal to terminal (the 3D view and the cut length follow it).
  wires: [
    { id: '1', sheet: '2', kind: 'ac', from: 'XD1.L', to: 'FB1.1', fn: 'L switched and filtered to the RCCB', mm2: 2.5, color: 'BK', length: 0.7, status: 'estimated', note: 'from the inlet module on the right side wall up into the right end of D2 and along it to the RCCB on R3; insulated faston receptacle at -XD1 (tab width to check)' },
    { id: '2', sheet: '2', kind: 'ac', from: 'XD1.N', to: 'FB1.N', fn: 'N switched and filtered to the RCCB', mm2: 2.5, color: 'BU', length: 0.7, status: 'estimated', note: 'with wire 1 from the inlet module through D2 to the RCCB; insulated faston receptacle at -XD1 (tab width to check)' },
    { id: '38', sheet: '2', kind: 'pe', from: 'XD1.PE', to: 'XE2.c1', fn: 'PE from the mains inlet module', mm2: 2.5, color: 'GNYE', length: 0.85, status: 'estimated', note: 'from the PE tab of -XD1 with wires 1 and 2 into the right end of D2, along it to D4 and down to the top clamp of -XE2 at the left end of R3; insulated faston receptacle at -XD1 (blue, 1.5–2.5 mm²)' },
    { id: '5', sheet: '2', kind: 'ac', from: 'FB1.2', to: 'FC1.1', fn: 'L after RCCB', mm2: 2.5, color: 'BK', length: 0.55, status: 'estimated', note: 'twin ferrule at FC1 with wire 7' },
    { id: '6', sheet: '2', kind: 'ac', from: 'FB1.N2', to: 'XD9.in', fn: 'N after RCCB to the N terminal', mm2: 2.5, color: 'BU', length: 0.7, status: 'estimated' },
    { id: '7', sheet: '2', kind: 'ac', from: 'FC1.1', to: 'FC2.1', fn: 'L link FC1–FC2', mm2: 2.5, color: 'BK', length: 0.07, status: 'estimated', note: 'short wire, twin ferrules' },
    { id: '9', sheet: '2', kind: 'ac', from: 'FC2.1', to: 'FC3.1', fn: 'L link FC2–FC3', mm2: 2.5, color: 'BK', length: 0.07, status: 'estimated', note: 'short wire, twin ferrule at FC2' },
    { id: '11', sheet: '2', kind: 'ac', from: 'FC1.2', to: 'TA1.L1', fn: 'L servo drive', mm2: 1.5, color: 'BK', length: 0.7, status: 'estimated' },
    { id: '12', sheet: '2', kind: 'ac', from: 'XD9.n1', to: 'TA1.L2', fn: 'N servo drive', mm2: 1.5, color: 'BU', length: 0.7, status: 'estimated' },
    { id: '13', sheet: '2', kind: 'ac', from: 'FC2.2', to: 'TB1.L', fn: 'L 24 V supply', mm2: 1.5, color: 'BK', length: 0.35, status: 'estimated', freeAir: true, note: 'laid outside the wire ducts' },
    { id: '14', sheet: '2', kind: 'ac', from: 'XD9.n2', to: 'TB1.N', fn: 'N 24 V supply', mm2: 1.5, color: 'BU', length: 0.35, status: 'estimated', freeAir: true, note: 'laid outside the wire ducts' },
    { id: '15', sheet: '2', kind: 'ac', from: 'FC3.2', to: 'TB2.L', fn: 'L 12 V supply', mm2: 1.5, color: 'BK', length: 0.4, status: 'measured', freeAir: true, note: 'laid outside the wire ducts. Length as cut and fitted (kept when the supplies moved closer together).' },
    { id: '16', sheet: '2', kind: 'ac', from: 'XD9.n3', to: 'TB2.N', fn: 'N 12 V supply', mm2: 1.5, color: 'BU', length: 0.4, status: 'measured', freeAir: true, note: 'laid outside the wire ducts. Length as cut and fitted (kept when the supplies moved closer together).' },
    { id: '17', sheet: '2', kind: 'pe', from: 'XE1.p1', to: 'TA1.PE', fn: 'PE servo drive', mm2: 2.5, color: 'GNYE', length: 0.45, status: 'estimated', note: 'blue M4 ring lug (1.5–2.5 mm², 8 mm wide) at the drive, as the manual\'s TVR2-4; the manual asks for 2.0 mm² when the mains wires are under 1.6 mm²' },
    { id: '18', sheet: '2', kind: 'pe', from: 'XE1.p2', to: 'TB1.PE', fn: 'PE 24 V supply', mm2: 1.5, color: 'GNYE', length: 0.8, status: 'estimated' },
    { id: '89', sheet: '2', kind: 'pe', from: 'XE1.p3', to: 'TB2.PE', fn: 'PE 12 V supply', mm2: 1.5, color: 'GNYE', length: 0.95, status: 'measured', note: 'Length as cut and fitted (kept when the supplies moved closer together).' },
    { id: '90', sheet: '2', kind: 'pe', from: 'XE1.p7', to: 'XE3.stud', fn: 'Mounting plate earth point', mm2: 2.5, color: 'GNYE', length: 0.7, status: 'estimated', note: 'from -XE1 at the left end of R3 through D4 and D2 to its right end and down beside -TB2 to the earth screw right of it, below R3; 2.5 mm² ferrule at -XE1 (WAGO 2002 takes ferrules up to 2.5 mm²), blue M6 ring lug at -XE3' },
    { id: '76', sheet: '2', kind: 'pe', from: 'XE2.c2', to: 'XE1.p9', fn: 'PE from -XE2 to the PE terminals -XE1', mm2: 1.5, color: 'GNYE', length: 0.12, status: 'estimated', note: 'short jumper on R3 from the second clamp from the top of -XE2:29 to the second clamp from the top of -XE1:32, one conductor per clamp; the contact feet of both blocks bond rail R3 and the plate as well' },
    { id: '77', sheet: '2', kind: 'pe', from: 'XE2.c4', to: 'XE4.stud', fn: 'Bonding: baseplate with the motor', mm2: 4, color: 'GNYE', length: 0.85, status: 'estimated', note: 'down from -XE2 through the cable slot; 4 mm² ferrule in its own clamp of -XE2:29, yellow M6 ring lug (4–6 mm²) at -XE4' },
    { id: '78', sheet: '2', kind: 'pe', from: 'XE2.c3', to: 'XE5.stud', fn: 'Bonding: top plate', mm2: 4, color: 'GNYE', length: 1, status: 'estimated', note: 'down from -XE2 through the cable slot; 4 mm² ferrule in its own clamp of -XE2:29, yellow M6 ring lug (4–6 mm²) at -XE5; recommended, so the top plate does not depend on the column joints' },

    { id: '21', sheet: '3', kind: 'dc', from: 'TB1.VP', to: 'XD2.IN', fn: 'L+ 24 V main', mm2: 1.5, color: 'RD', length: 0.9, status: 'estimated', note: 'R3 to R2 through D2, D4 and D1; twin ferrule at FC4 with wire 48' },
    { id: '22', sheet: '3', kind: 'dc', from: 'TB1.VM', to: 'XD2.IN0', fn: 'M 24 V main', mm2: 1.5, color: 'BU', length: 0.3, status: 'measured', note: 'from R3 up into D2 and to a bottom clamp of the M terminal -XD2:25 on R2. Length as cut and fitted (kept when the supplies moved closer together).' },
    { id: '23', sheet: '3', kind: 'pe', from: 'XD2.OPE', to: 'XE1.p5', fn: 'M of both supplies earthed at one point (PELV)', mm2: 1.5, color: 'GNYE', length: 0.6, status: 'estimated', note: 'R2 to -XE1 on R3 through D2' },
    { id: '24', sheet: '3', kind: 'dc', from: 'TB2.VP', to: 'XD5.IN', fn: 'L+ 12 V main', mm2: 1.5, color: 'WH', length: 0.35, status: 'estimated', note: 'from R3 up into D2 and to the bottom (input) clamp of FC6 on R2; twin ferrule at FC6 with wire 50' },
    { id: '25', sheet: '3', kind: 'dc', from: 'TB2.VM', to: 'XD5.IN0', fn: 'M 12 V main', mm2: 1.5, color: 'BU', length: 0.3, status: 'estimated', note: 'from R3 up into D2 and to a bottom clamp of -XD5:28 on R2' },
    { id: '26', sheet: '3', kind: 'dc', from: 'XD5.OPE', to: 'XD11.G12', fn: 'M 12 V to the common GND', mm2: 1.5, color: 'BU', length: 0.65, status: 'estimated', note: 'along D1 to -XD11 on R1; with wire 98 it joins the 0 V of both supplies, which is earthed at -XD2 only (wire 23)' },
    { id: '98', sheet: '3', kind: 'dc', from: 'XD2.M5', to: 'XD11.G24', fn: 'M 24 V to the common GND', mm2: 1.5, color: 'BU', length: 0.65, status: 'estimated', note: 'along D1 to -XD11 on R1' },
    { id: '48', sheet: '3', kind: 'dc', from: 'XD2.IN', to: 'XD2.IN5', fn: 'L+ bridge FC4 input to FC5 input', mm2: 1.5, color: 'RD', length: 0.07, status: 'estimated', note: 'twin ferrules; the WSI 4 clamp takes two 1.5 mm² wires' },
    { id: '49', sheet: '3', kind: 'dc', from: 'XD2.IN5', to: 'XD11.IN9', fn: 'L+ 24 V to FC9, custom part', mm2: 1.5, color: 'RD', length: 0.65, status: 'estimated', note: 'twin ferrule at FC5 with wire 48; up into D1, along it to the left and up into the bottom (input) clamp of FC9 on -XD11' },
    { id: '50', sheet: '3', kind: 'dc', from: 'XD5.IN', to: 'XD5.IN7', fn: 'L+ 12 V bridge FC6 input to FC7 input', mm2: 1.5, color: 'WH', length: 0.07, status: 'estimated', note: 'twin ferrules: at FC6 with wire 24, at FC7 with wire 51' },
    { id: '51', sheet: '3', kind: 'dc', from: 'XD5.IN7', to: 'XD11.IN8', fn: 'L+ 12 V to FC8, custom part', mm2: 1.5, color: 'WH', length: 0.9, status: 'estimated', note: 'twin ferrule at FC7 (bottom input clamp) with wire 50; down into D2, along it to D4, up D4 and along D1 to the bottom (input) clamp of FC8 on -XD11' },
    { id: '52', sheet: '3', kind: 'dc', from: 'XD2.FC4', to: 'XD2.CIN', fn: 'FC4 output to the C terminals', mm2: 1.5, color: 'RD', length: 0.35, status: 'estimated' },
    { id: '36', sheet: '3', kind: 'dc', from: 'XD2.C2', to: 'BT1.1', fn: 'L+ fan thermostat', mm2: 1.5, color: 'RD', length: 0.5, status: 'estimated', note: 'up into D1, along it to the right and up to the thermostat -BT1 at the right end of R1' },
    { id: '43', sheet: '3', kind: 'dc', from: 'XD2.C3', to: 'XD8.P1', fn: 'L+ limit switches', mm2: 1.5, color: 'RD', length: 0.4, status: 'estimated', note: 'along D1 to -XD8' },
    { id: '44', sheet: '3', kind: 'dc', from: 'XD2.M8', to: 'XD8.Z1', fn: 'M limit switches', mm2: 1.5, color: 'BU', length: 0.4, status: 'estimated' },

    { id: '28', sheet: '4', kind: 'ctl', from: 'XD2.C6', to: 'KF3.11', fn: 'L+ brake contact (KF3 contact 1)', mm2: 1.5, color: 'RD', length: 0.4, status: 'estimated' },
    { id: '31', sheet: '4', kind: 'ctl', from: 'KF3.14', to: 'XD3.1a', fn: 'Brake L+ (switched)', mm2: 1.5, color: 'RD', length: 0.35, status: 'estimated' },
    { id: '32', sheet: '4', kind: 'ctl', from: 'XD2.M3', to: 'XD3.2a', fn: 'Brake M', mm2: 1.5, color: 'BU', length: 0.5, status: 'estimated' },
    { id: '33', sheet: '4', kind: 'ctl', from: 'RA1.K', to: 'XD3.1c', fn: 'Diode cathode to BK+', mm2: 1.5, color: 'RD', length: 0.08, status: 'estimated' },
    { id: '34', sheet: '4', kind: 'ctl', from: 'RA1.A', to: 'XD3.2c', fn: 'Diode anode to BK−', mm2: 1.5, color: 'BU', length: 0.09, status: 'estimated' },
    { id: '35', sheet: '4', kind: 'ctl', from: 'XD2.M4', to: 'XD7.5a', fn: 'STO reference ground (M)', mm2: 1.5, color: 'BU', length: 0.5, status: 'estimated', note: 'on to CN5.1 through wire 101; CN5.2 (internal 24 V) stays free' },
    { id: '84', sheet: '4', kind: 'ctl', from: 'XD2.C4', to: 'XD7.1a', fn: 'L+ STO feed to the door switch', mm2: 1, color: 'YE', length: 0.6, status: 'estimated', note: 'along D2 to D4 and up it to -XD7; yellow H05V-K 1 mm²' },
    { id: '85', sheet: '4', kind: 'ctl', from: 'XD7.3a', to: 'SF1.11', fn: 'STO feed, door closed, to the emergency stop', mm2: 1, color: 'YE', length: 0.65, status: 'estimated', note: 'up D4 to D1, along it to the right and up behind the PC to the enclosure top' },
    { id: '86', sheet: '4', kind: 'ctl', from: 'SF1.11', to: 'SF1.21', fn: 'STO feed to the second contact of the emergency stop', mm2: 1, color: 'YE', length: 0.06, status: 'estimated', note: 'short link between the two contact blocks of -SF1' },
    { id: '87', sheet: '4', kind: 'ctl', from: 'SF1.12', to: 'XD7.2b', fn: 'STO channel 1 from the emergency stop', mm2: 1, color: 'YE', length: 0.7, status: 'estimated', note: 'down to D1, along it to D4 and down to -XD7 on R2' },
    { id: '88', sheet: '4', kind: 'ctl', from: 'SF1.22', to: 'XD7.4b', fn: 'STO channel 2 from the emergency stop', mm2: 1, color: 'YE', length: 0.85, status: 'estimated', note: 'down to D1, along it to D4 and down to -XD7 on R2' },
    { id: '99', sheet: '4', kind: 'ctl', from: 'XD7.2a', to: 'TA1.STO1', fn: 'STO channel 1 to the drive', mm2: 0.5, color: 'YE', length: 0.5, status: 'estimated', note: 'up D4 to the drive top, into the spring terminal CN5.3; yellow H05V-K 0.5 mm²' },
    { id: '100', sheet: '4', kind: 'ctl', from: 'XD7.4a', to: 'TA1.STO2', fn: 'STO channel 2 to the drive', mm2: 0.5, color: 'YE', length: 0.5, status: 'estimated', note: 'up D4 to the drive top, into the spring terminal CN5.4; yellow H05V-K 0.5 mm²' },
    { id: '101', sheet: '4', kind: 'ctl', from: 'XD7.5b', to: 'TA1.COM', fn: 'STO reference ground (COM) to the drive', mm2: 0.5, color: 'BU', length: 0.55, status: 'estimated', note: 'up D4 to the drive top, into the spring terminal CN5.1; blue H05V-K 0.5 mm²; CN5.2 stays free' },
    { id: '64', sheet: '4', kind: 'ctl', from: 'XD2.C5', to: 'XD7.6a', fn: '+24 V to the door-open contact -BG3 1-2', mm2: 1.5, color: 'RD', length: 0.5, status: 'estimated', note: 'signal to DI4, outside the safety function' },
    { id: '65', sheet: '4', kind: 'ctl', from: 'XD2.C1', to: 'XD4.4', fn: 'L+ (FC4) to DO3+, brake output', mm2: 1.5, color: 'RD', length: 0.45, status: 'estimated', note: 'along D2 to -XD4' },
    { id: '66', sheet: '4', kind: 'ctl', from: 'XD4.5', to: 'KF3.A1', fn: 'DO3− (switched L+) to the KF3 coil', mm2: 1.5, color: 'GY', length: 0.3, status: 'estimated', note: 'along D2 to the coil terminals at the bottom end of -KF3' },
    { id: '67', sheet: '4', kind: 'ctl', from: 'XD2.M2', to: 'KF3.A2', fn: 'M to the KF3 coil', mm2: 1.5, color: 'BU', length: 0.3, status: 'estimated', note: 'along D2 to the coil terminals at the bottom end of -KF3' },
    { id: '68', sheet: '4', kind: 'ctl', from: 'XD2.FC5', to: 'XD4.1', fn: 'L+ signal lamps (FC5) to DO1+ and DO2+', mm2: 1.5, color: 'RD', length: 0.5, status: 'estimated', note: 'along D2 to -XD4' },
    { id: '91', sheet: '4', kind: 'ctl', from: 'XD4.2', to: 'XD10.GN1', fn: 'DO1− (servo ready) to the green lamp', mm2: 1.5, color: 'GY', length: 0.35, status: 'estimated', note: 'along D2 to -XD10' },
    { id: '92', sheet: '4', kind: 'ctl', from: 'XD4.3', to: 'XD10.RD1', fn: 'DO2− (fault) to the red lamp', mm2: 1.5, color: 'GY', length: 0.35, status: 'estimated', note: 'along D2 to -XD10' },
    { id: '93', sheet: '4', kind: 'ctl', from: 'KF3.A1', to: 'XD10.YE1', fn: 'DO3− (brake released) to the yellow lamp', mm2: 1.5, color: 'GY', length: 0.3, status: 'estimated', note: 'second wire in the A1 box clamp of -KF3 (2 × 1.5 mm²), down to -XD10' },
    { id: '94', sheet: '4', kind: 'ctl', from: 'XD2.M1', to: 'XD10.M', fn: 'M for the signal lamp returns', mm2: 1.5, color: 'BU', length: 0.9, status: 'estimated', note: 'along D1, down D4 and back along D2 to -XD10' },
  ],

  // mode "cores": every core is drawn; mode "bundle": one line, cores only listed.
  // sold "m": bought cut to length (the purchasing list counts metres). freeAir: runs straight
  // through the enclosure, not in the wire ducts (the 3D view and the cut lengths follow it); on
  // a core of a "cores" cable, that core only.
  cables: [
    {
      id: 'WD1', name: 'Mains cord', spec: 'ready-made power cord 3 × 1.0 mm², 3 m, Schuko plug (CEE 7/7, -XD0) to IEC C13 connector, 250 V 10 A', mode: 'cores',
      length: 3, status: 'factory', state: 'ordered', shielded: false, note: 'Bought ready-made, nothing to assemble. 1.0 mm² because 0.75 mm² cords are rated 10 A only up to 2 m. The C13 connector plugs into the inlet module -XD1, the Schuko plug -XD0 into the wall socket; either plug/socket combination (the C13 at -XD1, or the Schuko plug -XD0 at the wall socket) is the supply disconnecting device (EN 60204-1 5.3.2 e); for work inside the cabinet unplug the C13. Test PE continuity from the earth contacts of the plug to -XE1 and the insulation before first use.',
      cores: [
        { core: 'L', fn: 'L', from: 'XD0.L', to: 'XD1.L.1', mm2: 1, color: 'BN', kind: 'ac', sheet: '2' },
        { core: 'N', fn: 'N', from: 'XD0.N', to: 'XD1.N.1', mm2: 1, color: 'BU', kind: 'ac', sheet: '2' },
        { core: 'PE', fn: 'PE', from: 'XD0.PE', to: 'XD1.PE.1', mm2: 1, color: 'GNYE', kind: 'pe', sheet: '2' }
      ]
    },
    {
      id: 'WD2', name: 'Motor power cable with brake cores', spec: 'StepperOnline AS7-C-PWB075-3.0 (in the kit): 4 × 0.5 mm² + 2 × 0.25 mm² assumed (AWG 20 / AWG 24), shielded, 6.5 mm', mode: 'cores',
      length: 3, status: 'factory', state: 'ordered', shielded: true,
      note: 'Shield to the PE terminal of the drive output (-TA1 PE (motor)), as the A6 manual shows; no saddle clamp under the drive, the cable needs none. Motor side: 1 = V, 2 = U, 3 = W, 4 = PE, A/B = brake.',
      cores: [
        { core: 'U', fn: 'Phase U', from: 'TA1.U', to: 'MA1.U', mm2: 0.5, awg: 20, color: 'CORE', kind: 'motor', sheet: '5' },
        { core: 'V', fn: 'Phase V', from: 'TA1.V', to: 'MA1.V', mm2: 0.5, awg: 20, color: 'CORE', kind: 'motor', sheet: '5' },
        { core: 'W', fn: 'Phase W', from: 'TA1.W', to: 'MA1.W', mm2: 0.5, awg: 20, color: 'CORE', kind: 'motor', sheet: '5' },
        { core: 'PE', fn: 'Motor PE', from: 'TA1.PEM', to: 'MA1.PE', mm2: 0.5, awg: 20, color: 'CORE', kind: 'motor', sheet: '5' },
        { core: 'BK+', fn: 'Brake', from: 'XD3.1b', to: 'MA1.BKA', mm2: 0.25, awg: 24, color: 'CORE', kind: 'motor', sheet: '4' },
        { core: 'BK-', fn: 'Brake', from: 'XD3.2b', to: 'MA1.BKB', mm2: 0.25, awg: 24, color: 'CORE', kind: 'motor', sheet: '4' }
      ]
    },
    {
      id: 'WD3', name: 'PC supply cable', spec: 'YSLY-OZ 2 × 0.75 with a DC plug for the lockable jack (5.5 × 2.5 mm assumed, centre +)', mode: 'cores', sold: 'm',
      length: 0.55, status: 'estimated', state: 'ordered', shielded: false,
      note: 'Inside, from -XD5 on R2 to the PC at the top right: core 1 on FC6, core 2 on -XD5:28, both top clamps, so up into D1 and along it, out of it to the DC jack on the rear panel of the PC (facing down). MSI supplies the PC with a 19 V adapter; here it runs on the 12 V of -TB2 (set to about 13 V): check it on the bench before fitting. The 12 V system is PELV (its 0 V joined to the 24 V one at -XD11 and earthed at -XD2), so no PE core. Check the jack size (5.5 × 2.5 mm assumed) on the PC.',
      cores: [
        { core: '1', fn: 'L+ 12 V industrial PC', from: 'XD5.FC6', to: 'KF1.P12', mm2: 0.75, color: 'CORE', kind: 'dc', sheet: '3' },
        { core: '2', fn: 'M 12 V industrial PC', from: 'XD5.M2', to: 'KF1.M0', mm2: 0.75, color: 'CORE', kind: 'dc', sheet: '3' }
      ]
    },
    {
      id: 'WD4', name: 'Camera supply cable', spec: 'YSLY-OZ 2 × 0.75, soldered to -WD5 next to the camera', mode: 'bundle', sheet: '3', sold: 'm',
      from: 'XD5.W', to: 'XD6.F', length: 3, status: 'estimated', state: 'ordered', shielded: false,
      note: 'Length to the camera is open. At 1.5 A, 3 m of 0.75 mm² drops about 0.25 V; -WD5 accepts 8–16.8 V, so -TB2 is set to about 13 V.',
      cores: [
        { core: '+', fn: 'L+ 12 V camera', to: 'XD5.FC7', mm2: 0.75 },
        { core: '−', fn: 'M camera', to: 'XD5.M1', mm2: 0.75 }
      ]
    },
    {
      id: 'WD5', name: 'Camera dummy battery cable', spec: 'ZGCINE DT-FZ100: NP-FZ100 dummy battery cable, D-Tap plug cut off, in 8–16.8 V, out 8 V / 2 A', mode: 'bundle', sheet: '3',
      from: 'XD6.M', to: 'BR1.BAT', length: 0.6, status: 'factory', state: 'ordered', shielded: false,
      note: 'Fixed 0.6 m: its D-Tap plug was cut off and the cores soldered to -WD4 next to the camera (-XD6), each joint in heat-shrink tubing.'
    },
    {
      id: 'WD6', name: 'Fan leads', spec: 'the two bare leads of the fan -GQ1, red + and black −, 310 mm, 0.14 mm² (AWG 26) assumed', mode: 'cores',
      length: 0.31, status: 'factory', state: 'ordered', shielded: false, freeAir: true,
      note: 'Come out of the fan in the right side wall and land without joints, laid in free air: red on terminal 2 of the thermostat -BT1 at the right end of R1, black on a top clamp of -XD2:27 (M); both reach (checked on the part, 2026-11-01), the black one with little to spare, so lay it straight without a loop. The leads are thinner than the 0.25 mm² the terminals take: strip about 12 mm, fold the strands back double over the 6 mm of the ferrule and crimp a 0.25 mm² ferrule over them.',
      cores: [
        { core: 'RD', fn: 'L+ fan, switched by the thermostat', from: 'BT1.2', to: 'GQ1.P', mm2: 0.14, awg: 26, color: 'CORE', kind: 'dc', sheet: '3' },
        { core: 'BK', fn: 'M fan', from: 'XD2.M7', to: 'GQ1.M', mm2: 0.14, awg: 26, color: 'CORE', kind: 'dc', sheet: '3' }
      ]
    },
    {
      id: 'WG1', name: 'Encoder cable with battery box', spec: 'StepperOnline AS7-C-ENC076-BAT-3.0', mode: 'bundle', sheet: '5',
      from: 'MA1.ENC', to: 'TA1.CN2', length: 3, status: 'factory', state: 'ordered', shielded: true,
      note: 'Battery keeps the multi-turn absolute position. Max. 10 m. The shield is carried by the CN2 connector housing; no saddle clamp under the drive, the cable needs none.'
    },
    {
      id: 'WG2', name: 'CN1 I/O cable', spec: 'StepperOnline HDB15-1M: HDB15 male to 15 flying leads and a PE lead with an M3 ring lug, shielded, 15 × 0.14 mm² assumed', mode: 'cores',
      length: 1, status: 'factory', state: 'ordered', shielded: true,
      note: 'Max. 3 m. Core colours by CN1 pin: 1 BK, 2 BN, 3 RD, 4 OG, 5 YE, 6 GN, 7 BU, 8 VT, 9 GY, 10 WH, 11 BK/WH, 12 RD/WH, 13 OG/BK, 14 YE/BK, 15 GN/BK. Core size not stated: 0.14 mm² assumed (also for the ferrules). The shield comes out at the flying-lead end as a PE lead (WG2/PE, 1.5 mm²) and lands on the spare clamp of -XD2:26, the M terminal bonded to PE by wire 23; the drive manual puts the shield on the CN1 connector housing as well (figure 3-1). EN 60204-1 Table 5 asks for at least 0.2 mm² for control cores: if the real cores are thinner, record the lead as the drive maker\'s accessory cable, or make the CN1 lead from 0.25 mm² LiYCY with an HDB15 plug. COM+ to 0 V makes DI1, DI2 and DI4 inputs for PNP (+24 V) signals; CN1.15 (internal 24 V) stays unused. DO1, DO2 and DO3 are wired high-side (EN 60204-1 9.4.3.1): DO1+ and DO2+ on L+ from FC5 (-XD4:8), DO3+ on L+ from FC4 through -XD2:23 (-XD4:11); DO1− to the green lamp (-XD4:9, wire 91), DO2− to the red lamp (-XD4:10, wire 92; DO2 = fault, C04.32 = 4), DO3− to the -KF3 coil and the yellow lamp (-XD4:12), so an earth fault on a switched core can only switch a load off. FC5 (T0.5A) and FC4 (T1A) clear a short from a 0.14 mm² core to M within the core\'s short-circuit withstand (k²S² = 259 A²s); the DO outputs themselves are not short-circuit proof. All other cores are cut back and insulated one by one.',
      cores: [
        { core: '5', fn: 'DO3+ (brake output), L+ from FC4', from: 'TA1.CN1', to: 'XD4.4a', mm2: 0.14, color: 'YE', kind: 'ctl', sheet: '4' },
        { core: '4', fn: 'DO3− to the KF3 coil', from: 'TA1.CN1', to: 'XD4.5a', mm2: 0.14, color: 'OG', kind: 'ctl', sheet: '4' },
        { core: '1', fn: 'DO1+ (servo ready), L+ from FC5', from: 'TA1.CN1', to: 'XD4.1a', mm2: 0.14, color: 'BK', kind: 'ctl', sheet: '4' },
        { core: '6', fn: 'DO1− (servo ready) to the green lamp', from: 'TA1.CN1', to: 'XD4.2a', mm2: 0.14, color: 'GN', kind: 'ctl', sheet: '4' },
        { core: '3', fn: 'DO2+ (fault), on L+ from FC5', from: 'TA1.CN1', to: 'XD4.1b', mm2: 0.14, color: 'RD', kind: 'ctl', sheet: '4' },
        { core: '2', fn: 'DO2− (fault) to the red lamp', from: 'TA1.CN1', to: 'XD4.3a', mm2: 0.14, color: 'BN', kind: 'ctl', sheet: '4' },
        { core: '7', fn: 'DI4 door open', from: 'TA1.CN1', to: 'XD7.7a', mm2: 0.14, color: 'BU', kind: 'ctl', sheet: '4' },
        { core: '10', fn: 'DI1 positive limit', from: 'TA1.CN1', to: 'XD8.D1b', mm2: 0.14, color: 'WH', kind: 'ctl', sheet: '6' },
        { core: '9', fn: 'DI2 negative limit', from: 'TA1.CN1', to: 'XD8.D2b', mm2: 0.14, color: 'GY', kind: 'ctl', sheet: '6' },
        { core: '13', fn: 'COM+ of the DI inputs', from: 'TA1.CN1', to: 'XD8.Z4', mm2: 0.14, color: 'OGBK', kind: 'ctl', sheet: '6' },
        { core: 'PE', fn: 'Shield to -XD2:26 (M, bonded to PE)', from: 'TA1.CN1', to: 'XD2.M6', mm2: 1.5, color: 'CORE', kind: 'pe', sheet: '4' }
      ]
    },
    {
      id: 'WG3', name: 'EtherCAT: PC to drive', spec: 'Cat 8 S/FTP patch cable 0.5 m, RJ45 (Vention, bought)', mode: 'bundle', sheet: '5',
      from: 'KF1.LAN', to: 'TA1.CN3', length: 0.5, status: 'estimated', state: 'ordered', shielded: true, freeAir: true,
      note: 'Inside the enclosure, in free air from the rear panel of the PC (top right, facing down) down and to the left, in front of D1 and the top of the drive, to CN3 on the drive front: about 0.4 m of route, so the 0.5 m patch fits; through D1 and D4 it would need about 0.55 m. Use the RJ45 of the PC nearer the drive for EtherCAT (the master picks the interface by name); lay the cable in before fixing the route. The PC has two Realtek RTL8111H: confirm that the IO Builder EtherCAT master supports them on LAN1. Later EtherCAT I/O goes between the PC and the drive: the 400 W drive takes its control supply from the main circuit, so anything behind it drops out when the drive is switched off.'
    },
    {
      id: 'WG15', name: 'Door switch cable', spec: 'YSLY-JZ 7G0.75 control cable (6 numbered cores + green-yellow), about 2 m', mode: 'cores', sold: 'm',
      length: 2, status: 'estimated', state: 'ordered', shielded: false,
      note: 'From -BG3 on the drive-housing frame through the built-in strain relief of the switch (made for a 4 × 18 AWG cord: check that the 7G0.75 fits it) and the cable slot to -XD7. Cores 1 and 2 carry the common STO feed through the NO contact 3-4; core 6 brings +24 V to 2 of the NC contact 1-2 and core 5 its door-open signal from 1 back to DI4 (the contact has no polarity); cores 3, 4 and the green-yellow core are spare, cut back and insulated. Fix the cable along the frame, away from the door edge and the motor cable -WD2, so a pinched or shorted core can be excluded.',
      cores: [
        { core: '1', fn: 'STO feed to the door switch', from: 'XD7.1b', to: 'BG3.3', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4' },
        { core: '2', fn: 'STO feed back, door closed', from: 'XD7.3b', to: 'BG3.4', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4' },
        { core: '5', fn: 'Door open to DI4', from: 'XD7.7b', to: 'BG3.1', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4' },
        { core: '6', fn: '+24 V to the door-open contact', from: 'XD7.6b', to: 'BG3.2', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4' }
      ]
    },
    {
      id: 'WG7', name: 'Limit switch cable -BG1', spec: 'fixed cable of the sensor, 3 cores BN/BU/BK, 1 m', mode: 'cores',
      length: 1, status: 'factory', state: 'in stock', shielded: false,
      note: 'Comes out of the sensor; enters through the cable slot in the back wall and runs up duct D4 to -XD8 on R2, about 0.3 m inside the cabinet, which leaves about 0.7 m in the drive housing. If that is short, join it in the housing with a 3-pole lever connector (WAGO 221-413) and a 3 × 0.5 mm² cable. Core size not stated by the seller; 0.25 mm² assumed for the ferrules.',
      cores: [
        { core: 'BN', fn: '+24 V', from: 'XD8.P2', to: 'BG1.BN', mm2: 0.25, color: 'CORE', kind: 'ctl', sheet: '6' },
        { core: 'BU', fn: '0 V', from: 'XD8.Z2', to: 'BG1.BU', mm2: 0.25, color: 'CORE', kind: 'ctl', sheet: '6' },
        { core: 'BK', fn: 'switching output', from: 'XD8.D1a', to: 'BG1.BK', mm2: 0.25, color: 'CORE', kind: 'ctl', sheet: '6' }
      ]
    },
    {
      id: 'WG8', name: 'Limit switch cable -BG2', spec: 'fixed cable of the sensor, 3 cores BN/BU/BK, 1 m', mode: 'cores',
      length: 1, status: 'factory', state: 'in stock', shielded: false,
      note: 'Comes out of the sensor; enters through the cable slot in the back wall and runs up duct D4 to -XD8 on R2, about 0.3 m inside the cabinet, which leaves about 0.7 m in the drive housing. If that is short, join it in the housing with a 3-pole lever connector (WAGO 221-413) and a 3 × 0.5 mm² cable. Core size not stated by the seller; 0.25 mm² assumed for the ferrules.',
      cores: [
        { core: 'BN', fn: '+24 V', from: 'XD8.P3', to: 'BG2.BN', mm2: 0.25, color: 'CORE', kind: 'ctl', sheet: '6' },
        { core: 'BU', fn: '0 V', from: 'XD8.Z3', to: 'BG2.BU', mm2: 0.25, color: 'CORE', kind: 'ctl', sheet: '6' },
        { core: 'BK', fn: 'switching output', from: 'XD8.D2a', to: 'BG2.BK', mm2: 0.25, color: 'CORE', kind: 'ctl', sheet: '6' }
      ]
    },
    {
      id: 'WG9', name: 'Network patch, inside', spec: 'Cat 8 S/FTP patch cable 0.5 m', mode: 'bundle', sheet: '6',
      from: 'XF1.i', to: 'KF1.LAN2', length: 0.5, status: 'estimated', state: 'ordered', shielded: true, freeAir: true,
      note: 'From the RJ45 feedthrough in the socket block of the right wall, just below the PC, to LAN2 on its rear panel (facing down), in free air; about 0.25 m of route.'
    },
    {
      id: 'WG10', name: 'USB patch, inside', spec: 'USB 3.0 A male to A male, 0.5 m', mode: 'bundle', sheet: '6',
      from: 'XF2.i', to: 'KF1.USB1', length: 0.5, status: 'estimated', state: 'proposed', shielded: true,
      note: 'To a rear USB 2.0 port of the PC (facing down); USB 2.0 is enough for keyboard, mouse, a hub and a slow stick. The second rear USB 2.0 port and the front ports (facing the top wall) stay free.'
    },
    {
      id: 'WG12', name: 'HDMI patch, inside', spec: 'HDMI cable 0.5 m', mode: 'bundle', sheet: '6',
      from: 'XF4.i', to: 'KF1.HDMI', length: 0.5, status: 'estimated', state: 'ordered', shielded: true, freeAir: true,
      note: 'From the HDMI feedthrough in the socket block of the right wall, just below the PC, to the HDMI port on its rear panel (facing down), in free air; about 0.3 m of route.'
    },
    {
      id: 'WG14', name: 'Camera USB-C cable', spec: 'USB-C male to USB-C male, USB 3.2 Gen 2 (10 Gbit/s), 1.5 m', mode: 'bundle', sheet: '6',
      from: 'XF5.i', to: 'BR1.USB', length: 1.5, status: 'estimated', state: 'proposed', shielded: true,
      note: 'From the camera in the housing behind the cabinet through the cable slot, at the right end of the slot away from the motor cable -WD2, then along the enclosure floor to the right wall and up to the inner socket of -XF5 in the socket block. If the route is 1.2 m or less, take the 1 m version. The passive chain is the computer cable outside (keep it at 1 m or less), -XF5 and this 1.5 m cable, about 2.5 m with two extra mated pairs (the outer and inner sockets of -XF5); the USB-C specification defines no socket-to-socket feedthrough, so the chain is not certified, but the 10 Gbit/s rating leaves margin at 5 Gbit/s. Check at commissioning that the camera links at 5 Gbit/s and does not fall back to 480 Mbit/s; if it does, use the 1 m cable or an active USB 3 cable on the computer side. If the camera turns, leave a loop for the rotation.'
    },
    {
      id: 'WG5', name: 'Signal lamp cable', spec: 'YSLY-JZ 7G0.75 control cable (6 numbered cores + green-yellow), about 0.8 m', mode: 'cores', sold: 'm',
      length: 0.85, status: 'estimated', state: 'ordered', shielded: false,
      note: 'Inside the cabinet: from -XD10 on R2 (cores 1–4 on the top outer clamps) up into D1, along it to the right and up behind the PC to the three lamps in the enclosure top, left of the emergency stop; the sheath ends where the cable leaves D1, and the single cores go on to the lamp terminals. Cores 1–3 switch red, yellow and green on L+; core 4 brings the lamp common back to the M terminal -XD10:18 (fed from -XD2:25 by wire 94) from X2 of the red lamp, and X2 is chained on from red to yellow to green with two short pieces of cores 5 and 6, cut off where the sheath ends: twin ferrules 2 × 0.75 on X2 of red and yellow, a single one on green. The green-yellow core is spare, cut back and insulated.',
      cores: [
        { core: '1', fn: 'Red: drive fault (DO2)', from: 'XD10.RDc', to: 'PF2.X1', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4' },
        { core: '2', fn: 'Yellow: axis enabled, brake released (DO3)', from: 'XD10.YEc', to: 'PF3.X1', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4' },
        { core: '3', fn: 'Green: drive ready (DO1)', from: 'XD10.GNc', to: 'PF4.X1', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4' },
        { core: '4', fn: 'Lamp common (M), to the red lamp', from: 'XD10.ML', to: 'PF2.X2', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4' },
        { core: '5', fn: 'Lamp common on from red to yellow', from: 'PF2.X2', to: 'PF3.X2', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4', freeAir: true },
        { core: '6', fn: 'Lamp common on from yellow to green', from: 'PF3.X2', to: 'PF4.X2', mm2: 0.75, color: 'CORE', kind: 'ctl', sheet: '4', freeAir: true }
      ]
    }
  ],

  // A checklist tick saved without 'at' (the terminals it was made for) does not count on these
  // links (model.js checkOf).
  relinked: ['1', '2', 'WG5:4', 'WG5:5', 'WG5:6', 'WG2:1', 'WG2:2', 'WG2:3', 'WG2:4', 'WG2:5', 'WG2:6', 'WG14', 'WG15:1', 'WG15:2', 'WG15:5', 'WG15:6'],

  openItems: [
    { topic: 'Enclosure', text: 'Mixvill UVPB-50402A, plastic, 500 × 400 × 240 mm (H × W × D), transparent door, galvanized mounting plate. The plate measures 340 × 450 mm (W × H, measured on the delivered enclosure) and is assumed centred, 30 mm from the side walls and 25 mm from the top and bottom (check); the inside depth is not published: the layout assumes 215 mm from plate to door, and the drive needs 210 mm (150 + 60 for connectors and cable bend). Measure the depth from the plate to the closed door.' },
    { topic: 'Rail space', text: 'Three rails. R1 (330 mm, along the whole top): at its left end, between two end stops, the take-off terminals of the custom part (-XD11: FC8 +12 V, FC9 +24 V and the GND terminal with its end plate), then the EtherCAT I/O reserve (73 mm: EK1100 44 + EL1008 12 + EL2008 12 + EL9011 5, with end stops of its own when it comes) and about 43 mm free up to the PC; the rail runs on behind the raised PC, between its standoff columns (nothing is mounted there), to the fan thermostat -BT1 (33 mm), 11 mm right of the PC and 12 mm short of the rail end, so the screw tails of the fan stay clear of it. R2 (250 mm, middle, up to the vertical duct D4) carries the fuse terminals FC4–FC7 and every signal terminal: from D4 at the left the STO and door terminals -XD7, the CN1 terminals -XD4, the brake diode -RA1 and the brake terminals -XD3, the signal lamp terminals -XD10, the brake relay -KF3 (Finder, 6.2 mm, 2 mm after -XD10 and 4 mm before -XD8), the limit switch terminals -XD8, the 24 V fuse terminals FC4 and FC5 with the C and M terminals (-XD2) and at the right end the 12 V fuse terminals FC6 (PC) and FC7 (camera) with their M terminal (-XD5); about 14 % (34 mm) free, at the right end. R3 (250 mm, bottom, from D4): at the left, right above the cable slot, the PE terminal block of the plate -XE2 (WAGO 2004-1407) with its end plate and the PE terminals -XE1 with theirs, between two end stops; then the RCCB, the three 1-pole breakers, the N terminal -XD9, the 24 V supply -TB1 5 mm after -XD9 and the 12 V supply -TB2 5 mm after -TB1; about 18 % (45 mm) free, at the right end. R2 and R3 are nearly full; the room to grow is on R1 (about 43 mm beside the EtherCAT I/O reserve, left of the PC, and 23 mm round -BT1), on R2 (34 mm) and at the right end of R3 (45 mm, above the earth screw -XE3); the PC takes plate area that would otherwise be rail. Ducts: D1 (25 × 60) under the PC and R1, from the left plate edge to 10 mm short of the right one, clear of the fan frame, D2 between R2 and R3, D4 vertical between the drive on the left and the rails, from D1 down to the plate edge above the cable slot. The PC stands on four 65 mm standoff columns (about 67 mm with the bracket), its top edge 7.5 mm below the top edge of the plate, and overhangs D1 by 16 mm; R2 (rail centre 223.5 mm from the top edge of the plate) keeps clear of the 40 mm of plug room below the rear panel of the PC: the parts under the PC are -RA1, -XD3, -XD10, -KF3, -XD8 and -XD2; -KF3, the tallest, ends about 5 mm below that room, so dress the PC cables in front of it. The supplies reach about 60 mm above and 65 mm below their rail centre: R3 keeps about 3 mm to D2 above them and 20.5 mm to the plate edge below.' },
    { topic: 'RCCB', text: 'Type F, Siemens 5SV3314-3 (2-pole 40 A 30 mA, 36 mm; Lumenet 1 in stock). Justification: the A6-400EC is a single-phase drive connected L-N with a full-bridge rectifier and no PFC stage (the manual recommends an input choke for the power factor); DIN VDE 0100-530:2018-06 introduced type F for such converters between line and neutral. The manual\'s literal "use a B-type RCD, at least 100 mA per drive" (15.1) is one generic sentence for the whole A6 series, including the 380 V three-phase models: this is a documented deviation. A type B also only works when every RCD upstream is type B, and a Schuko-fed cabinet always sits behind the building\'s own socket RCD. 30 mA is kept because the cabinet is plugged in and used by non-electricians: measure the protective-conductor (leakage) current with a clamp meter at commissioning, rule of thumb at most about 9 mA (30 % of 30 mA). If it trips without a fault: ferrite ring on L/N near the RCD, shorter motor cable, lower carrier frequency (manual 15.1). If the German inspector insists on type B: Schneider A9Z61225 (B-SI 25 A, 73 609 net). Alternative type F: 5SV3312-3 (25 A, 26 841 net, 7–14 days).' },
    { topic: 'Breakers and neutral', text: 'Three 1-pole Acti9 iC60N C6 (A9F04106), kept separate: FC1 servo drive, FC2 24 V supply, FC3 12 V supply. The breakers are 1-pole (TN-S; IEC 60204-1 makes N disconnection mandatory in TN-S only in France and Norway), but the Schuko plug fits either way round, so in half the sockets they sit in the neutral: protection still works (every L-N fault passes them, L-PE faults trip the RCCB), but a breaker switched off never makes its circuit dead; only unplugging the C13 cord does, which is the rule for work inside. The rocker switch of the inlet module -XD1 (2-pole assumed, check) and the RCCB switch L and N together. N goes from the RCCB output to the blue 4-conductor terminal -XD9 on R3 and on to the drive and both supplies. L goes from the RCCB to FC1 and on to FC2 and FC3 with short 2.5 mm² wires (5, 7, 9) in twin ferrules 2 × 2.5 mm², and N from the RCCB to -XD9 is 2.5 mm² as well (wire 6); no comb busbar. Switch the cold cabinet on 5–10 times at commissioning; only if FC1 trips at switch-on, use the 1-pole D6 A9F05106 (4 042 net). The drive PE wire 17 is 2.5 mm² with a blue M4 ring lug at the drive (manual 3.4: 2.0 mm² when the mains wires are under 1.6 mm²).' },
    { topic: 'Mains inlet module', text: 'One panel-mount IEC 60320 C14 inlet module -XD1 with a lit rocker switch, an EMI filter and a 5 × 20 mm fuse holder: ordered on AliExpress (15 USD), no-name, 10 A version, black, 250 V; CE and RoHS self-declared, insulation over 100 MΩ, 2000 V AC for 1 min, 30 N insertion force (figures from the Allegro listing of what is assumed to be the same part, brand USBO there: check on delivery). Measured on the delivered part: 50 mm wide and 65.5 mm high (the listing gave 48 × 58); 58 mm deep behind the panel (listing). The panel cutout is not given: cut it to the part and check it on the part before cutting. Position: right side wall, with the other sockets, in its front part below the connector panel, 172–222 mm from the back wall (18 mm behind the front edge, clear of the door edge) and 329.5–395 mm from the top, inside the usable band of the stiffened wall; the drilling plan locates it by its edges, seen from outside: right edge 172 mm from the back, bottom edge 105 mm from the bottom. Its 54 mm of body inside the wall and the faston receptacles stay in front of the 12 V supply -TB2 (which reaches 139 mm from the back wall) and below the right end of duct D2, which takes wires 1, 2 and 38. To check on the part: the number of switch poles (2-pole, L and N, assumed: the usual design), the tab width (4.8 or 6.3 mm faston) and the internal order (usually inlet, fuse in L, switch, filter, output tabs). Fuse: T10A time-lag, 5 × 20 mm: it rides through the inrush current of the supplies and the drive and lets the C6 breakers downstream trip first on overloads and smaller faults; spare fuses are in the purchasing list. Wiring: the switched, filtered L and N tabs go straight to the RCCB -FB1 (wires 1 and 2, 2.5 mm² like the other mains wires up to the breakers), the PE tab to -XE1 (wire 38). Operation: the rocker is the daily ON/OFF switch and its lamp the power-on indication; it switches everything that can cause motion (drive, both supplies, PC); no automatic restart: the IO Builder master enables the drive only on a new operator command. After switching off wait at least 1 minute before switching on again (A6 manual 3.4). EN 60204-1 5.3.2: the rocker is an appliance switch, not a disconnector of 5.3.2 a–d; the supply disconnecting device is the plug/socket combination (5.3.2 e): the C13 connector of the cord -WD1 at the module, or its Schuko plug at the wall socket. For any work inside the cabinet unplug the C13 cord (sign M006 on the door). The emergency stop is the mushroom -SF1 through STO; the rocker is not an emergency stop.' },
    { topic: 'DC fuses', text: 'Weidmüller WSI 4 fuse terminals (5 × 20 mm, max. 6.3 A), numbered with the active circuits first: FC4 T1A control (C terminals -XD2:23 and 24: the brake relay coil and the yellow lamp through DO3, the brake through -KF3, both STO channels, limit switches, fan, door signal; about 0.5 A, 3 W of it reserved for the fan); FC5 T0.5A red and green lamps through DO2 and DO1 (about 40 mA, 8 % of the rating); FC6 T4A PC (12 V, on -XD5, about 2.3 A at the 30 W budgeted and 13 V); FC7 T2A camera (12 V, on -XD5); FC8 T4A (12 V) and FC9 T3.15A (24 V), moved to -XD11 on R1, are the take-off points of the custom part (see Custom part supply), with fuses already in the purchasing list, budgeted at about 3 A (36 W) and 2.3 A (55 W) continuous, 75 % of their ratings; the EtherCAT I/O, when it comes, shares FC9 or gets a fuse terminal of its own. The brake shares FC4 with the control and STO circuits on purpose: a fault in the brake circuit also drops STO, so the drive never fights a closed brake. If FC4 blows, the brake applies, STO opens and the yellow lamp goes out; the drive leaves the ready state, so green goes out as well. If FC5 blows, red and green go dark and nothing else changes. The fuses protect their conductors together with the current limit of the supplies, and there is no selectivity between the branches: both supplies (Mean Well XDR-120E) hold a constant current of 105–130 % of their rating without shutting down: -TB1 5.25–6.5 A, -TB2 10.5–13 A. A time-lag 5 x 20 fuse needs about 2.1 x its rating to blow within 2 minutes, so -TB1, which holds its limit current, cannot reliably blow FC9 (T3.15A, 1.7–2.1 × its rating, a range with no blowing time in IEC 60127-2), while it blows FC4 (T1A, 5.25–6.5 × its rating) within about 3 s (at most 3 s at 4 × In) and FC5 (T0.5A) within 0.3 s; that is why FC4 is T1A: it keeps a short from a 0.14 mm² core of -WG2 (DO3+, DI4) to M within the core\'s short-circuit withstand (at most about 130 A²s against k²S² = 259 A²s for PVC), which T2A (up to about 420 A²s) did not assure, and -TB2 (5–6.5 × the rating of FC7) blows FC7 (T2A) within about 3 s and FC6 and FC8 (T4A, 2.6–3.25 × their rating) within about 10 s, at most 2 minutes at the low end of the limit. A short on a 24 V branch (for example on the C terminals) can therefore pull the whole 24 V down: the 24 V lamps go dark (the rocker lamp of -XD1 stays on) and the safe state is still reached (STO off, brake applied), while the PC on 12 V keeps running. A short in -WD3, -WD4 or the 12 V of the custom part pulls the 12 V down until FC6, FC7 or FC8 blows, so the PC may reset; a short on the 24 V of the custom part can hold the 24 V in current limit until the short is removed, because FC9 may not blow (safe state as above), so the custom 24 V wiring has to carry the 6.5 A limit current without time limit. If selectivity is wanted, use a supply with a fuse-breaking current reserve or electronic circuit protection on the branches.' },
    { topic: 'Custom part supply', text: 'Take-off points for the custom part on -XD11 at the left end of R1, between two end stops, without new parts: FC8 (+12 V, T4A) and FC9 (+24 V, T3.15A), the two Weidmüller WSI 4 fuse terminals that were spare on R2, and one WAGO 2002-1401 GND terminal with a 2002-1491 end plate, freed on R2 (the third C terminal of -XD2 and the plate between -XD3 and -XD10). Continuous budget: about 3 A (36 W at 12 V) on FC8 and 2.3 A (55 W) on FC9, 75 % of the fuse ratings, the continuous limit fuse makers give at room temperature. The custom cables land on the upper (output) clamps of the fuse terminals, one wire of 0.75–4 mm² each, and on the two free upper clamps GND 1 and GND 2. Size them for the current limit of the supply, because a fuse alone does not protect them: at least 0.75 mm² on FC9 (it may never blow, so the wire must carry 6.5 A without time limit) and at least 1 mm² on FC8 (10.5–13 A until FC8 blows, within about 2 minutes). The fuse inputs come up from D1 into the lower clamps, from the 12 V and 24 V fuse inputs on R2 (wires 51 and 49), and the two lower GND clamps take M from -XD5 and -XD2 (wires 26 and 98). So the GND terminal joins the 0 V of both supplies, earthed at one point by intent: the M-to-PE clamp of -XD2:26 to -XE1:31 (wire 23). The PC may earth the 0 V a second time through the shields of its signal cables (its DC− is usually board ground, and the EtherCAT shield goes to the drive PE): at commissioning, mains unplugged, -WD3 and -WG3 connected, lift wire 23 and the shield lead WG2/PE (it reaches the drive housing through the CN1 connector) and measure from -XD2:26 to -XE1:31. If it reads low, keep wire 23 as the defined bond, which PELV allows (EN 60204-1 6.4.1), and keep -WD3 short so that most of the PC return current stays in it. Load of the supplies with these budgets: -TB1 (120 W) about 68 W (57 %), -TB2 (120 W) about 82 W (68 %). The cables leave through the cable slot with the field cables. A short on the 24 V side can hold the 24 V in current limit until it is removed; the safe state is still reached (STO off, brake applied).' },
    { topic: 'EtherCAT I/O', text: 'Beckhoff EK1100 with EL1008 (8 DI), EL2008 (8 DO) and the EL9011 end cap is not drawn, only reserved: 73 × 100 mm, 68 mm deep, on rail R1 at the top; it sits right of the take-off terminals -XD11, whose FC8 and FC9 were its spare fuse terminals: the I/O shares FC9 (24 V, T3.15A, 55 W budgeted together; Us about 0.12 A for the coupler and two terminals, the rest for the outputs) or gets a fuse terminal of its own; 3 W heat loss; spare clamps on -XD2:26 or 27 (M) and -XE1:32 (PE) are free for it. R1 carries nothing else, so the I/O needs no partition plate there; keep its end cap. In the EtherCAT chain it goes between the PC and the drive: the PC to the coupler on R1 is a short patch in free air, left past the front of D1, the coupler output goes down D4 to CN3. The drive takes its control supply from the main circuit, so anything behind it drops out when the drive is switched off.' },
    { topic: 'Fan', text: 'The enclosure needs no IP rating, so -GQ1 is a plain 24 V DC 92 mm axial fan with a finger guard, in the right side wall, blowing in. It sits high in the usable band of the wall, 90–182 mm from the top and 64–156 mm from the back wall, level with the PC and about 60 mm beside it, so it blows room air straight onto the PC (rated 0–35 °C) and on across the top of the cabinet; the outlet is a Ø89 hole with a finger guard high in the left side wall, above the drive, so the warm air of the drive leaves without passing the PC. Blowing in rather than exhausting gives the PC a direct jet of room air, keeps a slight overpressure, so air leaves through the cable slot and the gaps instead of drawing dust in from the drive housing, and keeps the fan itself in cool air. No filters: dust can get in, clean it now and then. Fed from -XD2:23 (C, FC4) by wire 36 to the thermostat -BT1 at the right end of R1, right of the PC; the leads of the fan (-WD6) land without joints: the red one on -BT1 terminal 2, the black one on -XD2:27 (M); -BT1 (KTS 011 type, NO, set to 20 °C) runs the fan above that and stops it below about 13 °C, so in frost the cabinet warms itself and the PC stays within 0–35 °C; the two bare leads are 310 mm long, 0.14 mm² assumed.' },
    { topic: 'Cable entries', text: 'The field cables -WD2 (motor), -WG1 (encoder, with its plug), -WD4 (camera 12 V), -WG14 (camera USB), -WG7/-WG8 (sensors), -WG15 (door switch) and the bonding wires 77 and 78 come in through one 80 × 30 mm slot at the bottom of the back wall, whose upper 11 mm lie behind the lower edge of the plate (19 mm of it open below that edge) (plate assumed centred: check); the cables come out below the plate edge, where about 21 mm stay free to the enclosure floor, and go up D4, which ends at the plate edge right above the slot, the bonding wires go straight up to the PE terminal block -XE2 at the left end of R3, and -WG14 turns right at the right end of the slot, runs along the enclosure floor to the right wall and up to the inner socket of -XF5 in the socket block; no glands, the enclosure needs no IP rating. Deburr the slot edge (no edge strip). Strain relief: the cables pass under the lower plate edge (21 mm to the floor) and lie flat on the plate only about 40 mm above it, so -WD2 and -WG1 come up under the drive straight to its connectors without a clamp (none was needed), and the others go up into D4 and get a cable tie through its base and the plate (T1, T2). Shields: the motor cable shield goes to the PE terminal of the drive output, the encoder shield through the CN2 connector housing (A6 manual); there is no shield busbar. The manual gives 6.5 mm outside diameter for the motor cable: measure it and its braid before choosing the 8 mm clamp (OBO 1009052, in stock) or the 6 mm one (1009036). The bonding wires land on -XE2, one per clamp, right above the slot. The drive housing with the camera is mounted behind the cabinet on the same back wall, so the slot opens straight into it. Mains, network, USB and HDMI use their sockets in the right side wall; the camera USB leaves through the USB-C socket -XF5 in the same socket block to the external computer.' },
    { topic: 'STO', text: 'CN5 sits on top of the drive: 1 COM (0 V), 2 internal 24 V, 3 STO1, 4 STO2 (A6-EC-STO user guide). Its small spring-terminal connector has no factory cable, so the wires land on the terminals -XD7 at the drive end of rail R2, and the single wires 99 (STO1), 100 (STO2) and 101 (COM), H05V-K 0.5 mm² with 0.5 mm² ferrules at both ends, go on from -XD7 up through D4 into the spring terminals (about 0.25 m of route). A bypass plug or wire jumpers between 2, 3 and 4 of CN5, if the drive came with them, defeat both channels and must never be fitted in the machine. The external 24 V is used (yellow wires): -XD2:24 (C) feeds both channels through the door switch, then the emergency stop splits them: -XD2:24, -XD7:1, -BG3 3-4 (cable -WG15, closed while the door is closed), -XD7:3, -SF1 11-12, -XD7:2, STO1; and from -SF1 11 over the link to -SF1 21-22, -XD7:4, STO2; COM to M on -XD7:5. The same terminal -XD2:24 feeds the door-open contact (DI4, see Door switch); its fourth clamp is spare. Pressing the emergency stop or opening the drive-housing door removes both inputs (stop category 0): the drive leaves the ready state, DO1 drops and the green lamp goes out; check that DO3 drops with it, so the brake applies and the yellow lamp goes out. The brake holds no gravity load (the axis is a rotary table): no safe brake control is needed, STO alone stops the motor (stop category 0, coasting) and the brake then only holds the position. The drive raises EDM (60FDh bit 29) only when both inputs are off; with one channel open (a welded contact, or the -WG15 short described below) PWM is still blocked and the drive shows "sto", which should also drop the ready output (S-RDY), so green goes out: check it at commissioning, together with whether Er48.0 (STO status exception) trips. Let the IO Builder master compare 60FDh bit 27 (STO1) with bit 28 (STO2) and raise a discrepancy alarm, and at commissioning open one channel at -XD7 to see the lamps and Er48.0. CN5.2 must stay free, so two supplies are never joined. Inputs: 24 V ±15 %, 4 mA each, high above 15 V, low below 3 V; the drive blocks PWM within 30 ms after either input drops and shows "sto". No safety relay: accepted for the PoC. The contacts switch the inputs directly, so a short between the channels or from a channel to 24 V is not detected; in -WG15 core 6 carries unswitched +24 V (door signal) next to core 2 (the STO feed behind the door contact), so a short from core 6 to core 2 bridges the door switch: the emergency stop still stops the drive, but the open door no longer does: keep -WG15 fixed and protected. Releasing the emergency stop or closing the door must not start the motor: the IO Builder master enables the drive only on a new operator command. The STO inputs and the EDM state can also be read over EtherCAT (60FDh bits 27–29).' },
    { topic: 'Signal lamps', text: 'Signal lamps instead of a light column, all AUSPICIOUS L22 from HESTORE (Ø22.5 mm hole like the emergency stop, LED, IP65, domed lens): red -PF2, yellow -PF3 and green -PF4 (24 V DC) in a row in the enclosure top, left of the emergency stop and at its depth (50 mm from the back wall, above the PC), red, yellow, green from the left, 35 mm apart; they reach 35 mm below the outer face of the top (measured), like the contact blocks of the emergency stop, and stay behind the PC; the front of the lamps (about Ø29 mm) is taken from typical 22 mm pilot lights; the power-on indication is the lamp in the rocker switch of the mains inlet module -XD1. Each 24 V lamp is switched on its L+ side (+ on X1) by a drive output, its other end goes to M (EN 60204-1 9.4.3.1); no relay is needed: a lamp draws about 20 mA (check on the part), a DO may switch 50 mA. Green -PF4 = drive ready: DO1 = servo ready (C04.30 = 1, C04.31 = 0, conducting while ready); FC5, wire 68, -XD4:8, DO1+ (-WG2 core 1), DO1− (core 6), -XD4:9, wire 91, -XD10:17 (GN). Red -PF2 = drive fault: DO2 = fault (C04.32 = 4, the factory setting; set C04.33 at commissioning so that it conducts on a fault); DO2+ (core 3) on -XD4:8, DO2− (core 2), -XD4:10, wire 92, -XD10:15 (RD). Yellow -PF3 = axis enabled, brake released, motion possible: in parallel with the coil of the brake relay -KF3 on DO3 (wire 93 from -KF3 A1 to -XD10:16 (YE)), so DO3 carries about 10 mA for the coil and 20 mA for the lamp. The cable -WG5 (YSLY-JZ 7G0.75) runs inside the cabinet from -XD10 up into D1 and behind the PC to the lamps in the top; the lamp common is chained from X2 to X2 (red, yellow, green) and comes back on core 4 to the M terminal -XD10:18, fed from -XD2:25 by wire 94. The lamps are indications only, never a safe state: a failed yellow lamp would show an enabled axis as dark, so the manual has the operator check green and yellow at every switch-on (lamp check, M02 D6) and treat the axis as able to move whenever the unit is on; only a disconnected unit is safe. Yellow and green light together while the axis runs: green says the drive is ready, yellow that the axis is energised and can move; EN 60204-1 (10.3.2, Table 4) does not ask the lamps to be exclusive. States: rocker lamp only = cabinet on, drive not ready (starting, no mains, STO); rocker lamp + green = ready, axis disabled, brake applied; rocker lamp + green + yellow = axis enabled, motion possible; red = fault. The rocker lamp lights across the switched L and N inside -XD1, so it is on whenever the rocker is on, ahead of the RCCB. Check its colour on the delivered part: EN 60204-1 Table 4 gives red to emergency, so white or green suits a power-on lamp; a red one is a deviation to note. Commissioning: 1. Rocker of -XD1 on: its lamp lights. 2. FC1 on: green once the drive is ready (U40.05 shows DO1 on). 3. Enable the axis: yellow on as well; disable it: yellow off. 4. Red lights on any fault the drive reports: check it with the one-channel STO test (Er48.0) under STO, and that red stays dark in normal operation. 5. Press the emergency stop: green goes out (S-RDY has to drop in STO), yellow goes out with the brake. 6. Pull FC5: red and green dark, nothing else changes; pull FC4: brake applied, yellow dark. If S-RDY stays on in STO: set DO2 = STO active (C04.32 = 18) and use red for it instead of the fault, or read STO over EtherCAT (60FDh bits 27–29); the IO Builder master also reads the fault code (603Fh) and the statusword. A later DC-UPS must keep the 24 V within 21.6–26.4 V: the brake needs at least 21.6 V and is a 24 V coil, the relay coil is rated up to 28.8 V and the STO inputs up to 27.6 V (24 V ±15 %); a buffer that floats the bus at 27–28.8 V does not fit, choose one that passes the supply voltage to the load.' },
    { topic: 'Emergency stop', text: 'XB5AS8444 (Ø40 mushroom, twist release, 2 NC 11-12 / 21-22) with the German yellow legend plate ZBY9220 "NOT-HALT" (Ø60, ISO 13850 logo; the plate is the yellow background under the Ø40 head, so a 10 mm yellow ring shows around it) in a Ø22.5 hole in the enclosure top, at the back right: 310 mm from the left edge (its legend plate ends at 340 mm, the edge of the usable top) and 50 mm from the back wall (190 mm behind the front face), right above the PC, so its wires drop into the space behind the PC and the PC stays free to reach; check that the button is still easy to reach from where the operator stands. The Schneider model (82 mm overall, as in the datasheet) reaches about 35 mm below the outer face of the top, behind the PC: the contact blocks end about 71 mm from the back wall (vendor STEP), about 10 mm short of the PC, which starts at 82 mm (its underside on the standoff columns); check this on the part. The yellow wires come from -XD7 at the left end of R2 up D4, along D1 to the right and up behind the PC to the button, and go back the same way to -XD7. If someone works at the drive housing itself, a second emergency stop there, in series in both channels (in the common feed like -BG3, or with two NC contacts), is the better answer. The door is a window, so nothing is mounted on it.' },
    { topic: 'Door switch', text: 'The hinged door of the drive housing gets a plain roller-lever limit switch -BG3: Moujen ME-8104 (HESTORE 100.520.58; zinc base with plastic cover, 28 × 111 × 39.5 mm, IP65, 1 NO 3-4 + 1 NC 1-2, double break, silver contacts, 5 A 250 V AC / 0.4 A 115 V DC; roller lever with 20° pre-travel and at least 75° over-travel, so the door position may vary by a few millimetres). It sits on the fixed frame next to the door edge, fixed with 2 M4 screws (holes 56 mm apart) and T-slot nuts, and the closed door presses the roller. The NO 3-4 is closed while the door is closed and lies in the common +24 V feed of both STO channels ahead of the emergency stop: -XD2:24, wire 84, -XD7:1, -WG15 core 1, 3-4, core 2, -XD7:3, wire 85 to -SF1 11 and on wire 86 to -SF1 21; so opening the door removes both STO inputs at once. The NC 1-2 is closed while the door is open and reports it to the drive input DI4 (CN1.7), outside the safety function: +24 V from -XD2:24 through -XD7:6 and core 6 to 2, back from 1 on core 5 to -XD7:7 and on through -WG2 core 7 to CN1.7. Set DI4 to function 0 "no definition" (C04.0C = 0) and read it in 60FDh bit 19; set C04.0D at commissioning so that bit 19 reads 1 with the door open and 0 with it closed. Accepted for the PoC, and what it gives up against a safety switch (Telemecanique XCSPA992 with the XCSZ13 key, about 23 000 HUF net): the switch has no positive opening, so a welded NO contact or a broken spring can keep the STO feed on with the door open; the door channel is single (both STO channels hang on the one contact); a piece of tape or a pressed lever defeats it. The DI4 signal makes such a fault visible: with the door open DI4 must read 1 while the STO inputs read 0; let the IO Builder master raise an alarm when DI4 reports the door open and either STO input (60FDh bits 27 and 28) is still on. The cable -WG15 (YSLY-JZ 7G0.75) enters through the built-in strain relief of the switch, comes in through the cable slot and lands on -XD7:1, 3, 6 and 7. For a machine beyond the PoC, fit a safety switch with positive opening and a coded actuator again (EN ISO 14119).' },
    { topic: 'Protective bonding', text: 'Rule (EN 60204-1:2018 = IEC 60204-1:2016, 8.2): the machine has class I equipment (the motor -MA1), so every conductive structural part of the drive housing belongs to the protective bonding circuit (8.2.1; 8.2.2: such parts shall be connected but shall not be used as protective conductors). A part does not need its own wire, it may be bonded through another part, if the joint conducts reliably and is not impaired by mechanical, chemical or electrochemical influences, and if removing any part for maintenance does not cut off the others (8.2.3). Anodising insulates, so a plain anodised joint does not count; movable or detachable parts are not bonded through hinges or their fixing screws. Plastic feet change nothing: the frame is bonded through its conductor, not through the floor. the door switch -BG3 (24 V PELV, zinc base) is screwed to the bonded frame and needs no conductor of its own; the PELV parts (sensors, camera) need no bonding. What is connected: the motor housing through the PE core of -WD2 (motor plug pin 4 to -TA1 PE (motor)), which is enough for the motor itself; from the cabinet only the two 10 mm aluminium plates of the drive housing get a wire: the baseplate that carries the motor (-XE4, wire 77, required: the motor and its cable sit on it, and it must stay bonded with the motor removed) and the top plate (-XE5, wire 78, so it does not depend on the column joints). The legs, the item frames and the door are bonded from these plates with local green-yellow 4 mm² jumpers: a ring lug on the plate, prepared like -XE4, and on the profile an item Earthing Terminal 8 (0.3.001.81), which item makes for earthing profile constructions and protective circuits: its T-slot nut and its grub screw, driven into the groove base at 6 Nm, cut through the anodising in the groove and on its flanks; the yellow M6 ring lug sits between its washer and the flanged nut (6 Nm), locked with the hex nut. The jumpers are short and both of their ends are in view, so they are identified by their colour and position and carry no wire number (EN 60204-1 13.2.1, 13.2.2); they are not drawn. A joint of the leg frame without a jumper gets an item Potential Equaliser 8 (0.0.265.77): twisted into the groove at 45°, its grub screw bites into both profiles where they meet; it bonds a joint and is not a terminal for a conductor. item sells it, the Automatic-Fastening Set and Contact Pin 8 as ESD and potential-equalisation parts, so such a joint counts only when the test below passes; where one fails, put an Earthing Terminal 8 on each side and a 4 mm² jumper between them. Route -WD2 along bonded parts only. The four columns carry no electrical equipment and no cable: they are bonded through their screw joints, with a serrated washer under each screw head on the plates so the joint cuts through the anodising. The door: a hinge does not bond, so it gets a flexible local jumper across the hinge; the -BG3 body sits on the fixed frame and the door only presses its roller. EMC: seat the motor flange on bare metal (anodising removed on the contact face, or serrated washers under the four flange screws), so the motor housing, the baseplate and wire 77 form one low-impedance reference; the motor cable shield stays on -TA1 PE (motor). Every separate bonding wire is 4 mm² (8.2.2: 2.5 mm² only when mechanically protected). In the cabinet they land on the PE terminal block -XE2, one conductor per clamp (13.1.1: one protective conductor per terminal connecting point), so each can be disconnected on its own and no lugs are stacked on a stud: -XE2 is a WAGO 2004-1407 4-conductor ground terminal block (4 mm²) at the left end of rail R3, right above the cable slot; its four clamps (terminal 29) take, from the top, the incoming protective conductor 38 from -XD1 (2.5 mm²), wire 76 to the second clamp from the top of -XE1:32, the bonding wire 78 and, in the bottom clamp, the bonding wire 77, both with 4 mm² ferrules, one conductor per clamp. The clamps are joined by the internal bar of the block, not through the rail; its contact foot bonds the block to rail R3, which is screwed to the galvanised plate with a serrated washer under each M4 screw head and nut, so the rails bond the plate as well, but only through their fixing screws. The plate therefore has its own protective connecting point -XE3 (8.2.4: a protective connecting point has no other function, such as fixing a part): an M6 × 20 screw through the plate right of the 12 V supply -TB2, below R3, put in from behind (head and a serrated washer behind the plate) with a serrated washer, the ring lug and the lock nut on the front, all fitted on the bench before the plate goes in (the head cannot be held afterwards), an earth symbol label next to it, and wire 90 (2.5 mm², blue M6 ring lug) from -XE1:31. The enclosure is ABS with a polycarbonate door: there is no metal enclosure part to bond. At their far ends the bonding wires get tinned copper ring lugs (yellow, 4–6 mm², M6) with a steel washer between lug and aluminium against electrolytic corrosion (8.2.3); the drive PE wire 17 gets a blue M4 ring lug (1.5–2.5 mm², the TVR2-4 of the manual). Crimp the insulated lugs with a ratchet crimper for 0.5–6 mm² (Adeleq 915-6, HS-30J type). On the anodised plates -XE4 and -XE5 there is no groove: remove the anodising around the hole down to bare metal (about twice the washer diameter), use a tapped M6 hole or a through hole with a nut, put a serrated washer (DIN 6798 A or a contact disc, preferably stainless) on the bare aluminium and a steel or stainless flat washer between it and the tinned lug, so copper never touches aluminium, and a thin film of acid-free contact grease on the bare spot against re-oxidation; the lug goes under its own nut. Earth points are marked with the IEC 60417-5019 symbol (8.2.4). Test (18.2.2, Test 1): low-resistance meter with at least 0.2 A from a separated source of at most 24 V (installation tester to EN 61557-4; not a multimeter and not the earthed 24 V PELV supply), leads nulled. Measure from the PE pin of the inlet module -XD1 to -XE1, -XE2, the mounting plate at -XE3 and at a bare spot in its far corner, -TA1 PE, -TB1 PE, -TB2 PE, the motor housing (a bare flange screw), the baseplate at -XE4 and at its far corner, each column, the top plate, every profile of the leg frame and the door. Expected about 0.02–0.05 Ω (wires 38, 76, 77 and 78 add at most about 11 mΩ, plus the contacts and the jumpers): accept up to about 0.1 Ω and look for a bad joint above that; add about 0.06 Ω for the mains cord (3 m, 1.0 mm²) when measuring from the plug. Move the door while measuring, repeat after the first hours of running and record the values.' },
    { topic: 'Power supply clearances', text: 'Both supplies are Mean Well XDR-120E (30 × 125.2 × 116 mm, convection cooled, full load up to 50 °C, 75 % at 70 °C). Their DIN clip sits near the middle: on the datasheet drawing the rail centre is about 60 mm below the top, so the body reaches about 65 mm below it; check this on the delivered units. Rail R3 at the bottom therefore sits 364.5 mm from the top edge of the plate, with duct D2 ending about 3 mm above the supplies and about 20.5 mm left to the plate edge below them; below the plate edge another 21 mm stay free to the enclosure floor. The DC output terminals are on the top face (wires up into D2), the AC input and FG on the bottom face (wires from the breakers below the rail). -TB2 stands about 75 mm from the side wall, -TB1 has about 5 mm to -TB2 and 5 mm to -XD9; the plate earth screw -XE3 sits right of -TB2, below R3. At the full budgets, about 57 % (24 V) and 68 % (12 V) load, the supplies run cool; keep the duct slots above them open and do not fill those duct sections to the lid.' },
    { topic: 'Industrial PC', text: 'MSI Cubi N ADL S-225BEU-BN100XX, a barebone: RAM (one SO-DIMM slot, max 16 GB) and an M.2 SSD are not included. Intel N100 (4 cores, 6 W TDP), fanless, 2 × GbE Realtek RTL8111H (confirm that the IO Builder EtherCAT master supports it on LAN1), 124 × 124 × 53.7 mm (W × D × H), 0.69 kg, operating 0–35 °C (MSI datasheet). Front panel: audio, 2 × USB 3.2 Gen 2 Type-A, USB-C (DisplayPort Alt mode), power button; rear panel: HDMI 2.1, DP 1.4, 2 × RJ45, 2 × USB 2.0, DC jack, Kensington lock. Power: MSI supplies a 19 V / 65 W adapter; here the PC runs from the 12 V supply -TB2 (set to about 13 V) through FC6 (T4A) on -XD5 and -WD3, as IO Builder confirmed it takes 12 V: check it on the bench before fitting; the 5.5 × 2.5 mm plug is assumed, check the jack. Set the BIOS to power on after a power loss, so the PC starts with the rocker switch of -XD1. Mounting: top right of the mounting plate, on the VESA bracket of the MSI kit, lying flat with the rear panel facing down and the front panel up. The bracket sits on four M4 standoff columns at its 75 × 75 mm holes (assumed: if it has only the 100 × 100 mm holes, the lower columns land on D1 and the PC has to move 12.5 mm higher): each column an M4 × 10 screw from behind the plate, a 50 mm female-female hex standoff (DREMEC 127X50) and a 15 mm brass male-female standoff (DZ-M4-KB-1506) screwed into it, the bracket fixed into its female end with the M4 screws of the kit, 65 mm plus a bracket of about 2 mm (check), so the underside of the PC is about 67 mm off the plate; it overhangs duct D1 by 16 mm and reaches about 121 mm from the plate (215 mm usable). Its top edge sits 7.5 mm below the top edge of the plate, about 28 mm below the top wall: the front-panel ports face that gap and stay unused. Its right side is about 60 mm from the fan in the right wall (see Fan); the drive is on the left, under the outlet. The rear-panel plugs get 40 mm of room below the PC before their cables turn. Ports: EtherCAT on the RJ45 nearer the drive, in free air down-left to CN3 on the drive front (the 0.5 m patch -WG3, about 0.4 m of route; later to the EK1100 on R1), the other RJ45 to the RJ45 feedthrough -XF1, one rear USB 2.0 port to the USB feedthrough -XF2 (enough for keyboard, mouse, a hub and a slow stick), HDMI to the HDMI feedthrough -XF4; the patch cables run in free air to the socket block in the right wall just below the PC, the DC cable comes up out of D1. Fit the cover of D1 before the PC goes on. Price: 104 000 Ft (iPon, ordered).' },
    { topic: 'Camera', text: 'The camera is fed from 12 V through FC7 (T2A), the cable -WD4 and the dummy battery cable -WD5. Budget 16 W, the limit of -WD5 (8 V / 2 A); Sony bodies take about 3–7 W. The 12 V supply -TB2 (Mean Well XDR-120E-12, 120 W) also feeds the PC through FC6 (T4A): set it to about 13 V (range 12–15 V), which covers the drop on -WD4 and one listing\'s 12 V lower limit for the dummy battery and stays well below its 16.8 V maximum. -WD5 is only 0.6 m long, so its joint -XD6 with -WD4 sits next to the camera: the D-Tap connectors were cut off and the cores soldered, each joint in heat-shrink tubing; length and route of -WD4 are open (check for moving parts). Data: the camera connects to an external computer, not to the PC -KF1. -XF5 is a D-size USB-C feedthrough with a USB-C socket on both sides (ordered on AliExpress; its data rate is not stated: check on delivery that it carries USB 3, not only USB 2.0) in the socket block of the right wall. Inside, the camera cable -WG14 (USB-C male to USB-C male, USB 3.2 Gen 2, 1.5 m, to pick on alza.hu) comes from the camera housing behind the cabinet through the cable slot, runs along the enclosure floor to the right wall and up to the inner socket. The external computer plugs into the outer socket with its own USB-C cable (1 m or less, 5 Gbit/s or better). The USB-C specification defines no socket-to-socket feedthrough, so the chain is outside it: computer cable, -XF5 and -WG14 make about 2.5 m passive with two extra mated pairs (the outer and inner sockets of -XF5); check at commissioning that the camera links at 5 Gbit/s, otherwise use a 1 m cable or an active cable on the computer side. USB-C cables sold as USB 2.0 (480 Mbit/s) do not fit. Whether the camera powers itself from the computer port ("USB Power Supply" in the camera menu) is a setting on the computer side.' },
    { topic: 'Limit switches', text: 'Two LJ8A3-2-Z/AY inductive sensors (parts on hand, HESTORE 100.520.70): M8 body, PNP, normally closed, 6–36 V, 2 mm range, fixed 1 m cable. They sit on the drive inputs DI1 (positive limit) and DI2 (negative limit), supplied from -XD2:23 (C, FC4) and -XD2:27 (M) through the terminals -XD8:19–22 on R2; COM+ (CN1.13) goes to 0 V, as the drive manual shows for PNP outputs, and CN1.15 stays free. Normally closed means the input is on while the axis is inside its travel and drops at the limit or on a broken wire. DI1 is forward overtravel (C04.00 = 6) and DI2 reverse overtravel (C04.04 = 7), the defaults; the manual does not define what its "active low / active high" logic (C04.01, C04.05) means, so set it by test at commissioning: with no steel at the sensors ALF2.0/ALF2.1 must be absent and 60FDh bits 1 (forward) and 0 (reverse) must read 0; with steel in front of a sensor, or its cable unplugged, the matching bit must read 1 and the alarm appear. Probably logic 1: the factory default (overtravel on DI1/DI2 with logic 0) only makes sense if 0 means active while the input is energised. The 2 mm range needs a steel target that passes within 1–1.5 mm. The cables come in through the cable slot in the back wall and run up D4 to -XD8 on R2, about 0.3 m inside the cabinet, so the sensors can sit up to about 0.7 m from the slot inside the drive housing.' },
    { topic: 'Sockets', text: 'D-size feedthroughs with a socket on both sides, from AliExpress, in the Neutrik D-size format (Ø24 hole + 2 × M3 on a 19 × 24 mm pattern), about 30–36 mm deep behind the flange (taken from the Neutrik parts). All in the right side wall, so the outside cables arrive on one side (see Wall layout), in a 3D-printed connector panel instead of six separate holes: two rows of three places with about 24 mm under each socket for its label; each place has all four M3 holes of the 19 × 24 mm pattern, so the flange fits whichever diagonal it uses. As built, seen from outside from left (front) to right (back): top row HDMI -XF4, USB -XF2 and RJ45 -XF1, all three patched inside to the PC (HDMI for a monitor; USB 3.0 with an A socket on both sides, keyboard, mouse, a hub or a stick outside and an A-to-A patch inside to a rear USB 2.0 port; RJ45 to LAN2); bottom row HDMI -XF6, the camera USB-C -XF5 and RJ45 -XF3. -XF3 and -XF6 are free for the user and not connected inside. The camera socket -XF5 is a USB-C feedthrough: the external computer plugs into the outer socket, the camera cable -WG14, which comes through the cable slot, into the inner one. The mains inlet is the IEC C14 inlet module -XD1 below the block, in the front part of the same wall (see Mains inlet module), fed by the ready-made C13 to Schuko cord -WD1; switch it off with the rocker before unplugging the cord. Its faston tabs take insulated receptacles for up to 2.5 mm² (4.8 or 6.3 mm: check the tab width). The sockets themselves count as IP20 (no rating stated for the AliExpress parts); D-size covers fit only if the flange really is D-size: check on delivery.' },
    { topic: 'Wall layout', text: 'Usable areas, as the walls are stiffened: on both side walls the middle 320 mm of the height (90–410 mm from the top), on the top the middle 280 mm of the width (60–340 mm from the left edge). Left side wall: only the outlet grille, high (90–182 mm from the top) above the drive. Right side wall, the fan and everything that connects outside: the fan high (90–182 mm from the top, 64–156 mm from the back wall), level with the PC; below it the socket block: one 3D-printed connector panel, 132 × 114 × 4 mm, screwed on from outside with six M4 over a single 120 × 88 mm cut-out (corners R5), 186–300 mm from the top and 92–224 mm from the back wall (right edge 92 mm from the back, bottom edge 200 mm from the bottom, seen from outside); it carries the six D-size sockets in two rows with room for a label under each, 100–216 mm from the back wall: RJ45 -XF1, USB -XF2 and HDMI -XF4 (all to the PC) at 200–231 mm from the top, RJ45 -XF3, the camera USB-C -XF5 and HDMI -XF6 at 255–286 mm, each row listed from the back; below them, in the front part, the mains inlet module -XD1 (C14 inlet, lit rocker switch, fuse and filter; 50 × 65.5 mm, 58 mm deep), 329.5–395 mm from the top and 18 mm behind the front edge. Top: the emergency stop at the back right, 310 mm from the left edge and 50 mm from the back wall, above the PC, and left of it the three signal lamps red, yellow, green. Back wall, shared with the drive housing behind the cabinet: one cable slot at the bottom, below D4, partly behind the lower plate edge. The door is a window and carries only the safety signs. Plate: the drive on the left below D1, with D4 beside it, the PC top right on four standoff columns, R1 along the top (the custom part take-off -XD11 and the EtherCAT I/O reserve at the left, the fan thermostat right of the PC), R2 (fuse terminals FC4–FC7 and the signal terminals, the brake relay and the brake diode) in the middle and R3 (PE terminals, RCCB, breakers and supplies) at the bottom, both right of D4.' },
    { topic: 'Motor power cable', text: 'The kit includes -WD2: StepperOnline AS7-C-PWB075-3.0, 3 m, with the brake cores; at the drive end U, V, W, BK+, BK− and PE are flying leads (drawing A3673). The core sizes are not stated: the drawing assumes 4 × 0.5 mm² + 2 × 0.25 mm² (also for the ferrules), check on delivery. The kit also holds the plain encoder cable AS7-C-ENC076-3.0, a spare, because -WG1 is the battery version.' },
    { topic: 'Braking resistor', text: 'Size A drives have no internal braking resistor. One stop feeds back about 5 J, which the DC link (26.29 J) most likely absorbs; if an overvoltage fault appears on emergency stop, fit an external resistor of at least 45 ohm between P and C and set C00.11–C00.13.' },
    { topic: 'Brake timing', text: 'The freewheeling diode slows down brake engagement: raise C05.10 from 100 ms to about 200 ms. The brake holds no gravity load (the axis is a rotary table): it only holds the position at standstill, so the slower engagement and a coasting stop under STO are harmless, and no safe brake control is needed.' },
    { topic: 'Cable separation', text: 'The drive manual asks for 30 cm between 230 V cables (-WD1, -WD2) and signal or encoder cables (-WG1, -WG2, -WG3, -WG7, -WG8, -WG15). Inside the enclosure use separate ducts and cross at right angles. D4 is the only vertical duct: keep the 230 V wires (1 and 2 from the inlet module -XD1 up to D2, FC1 and -XD9 to the drive) to one side of it and the STO, sensor and door switch wires to the other, and run the motor cable from the slot straight to the drive, outside D4. The supplies sit on R3 with the breakers. Their AC input and FG are on the bottom face: L comes from the breaker outputs below R3, N and PE from -XD9 and -XE1 run down beside the supplies, all below the rail and away from the DC side. Their DC outputs on the top face go up into D2, which also carries the DC wires from the bottom of R2: keep any 230 V wire in D2 to its R3 side and the DC wires to the R2 side.' },
    { topic: 'Thermal', text: 'About 63 W stay inside the enclosure with the custom part loaded to its budget (sheet 7): drive 25 W, PC about 15 W (Intel N100), the two supplies about 17 W, the rest small; the thermal page, with its own load assumptions and the custom part also at its budget, gives about 60 W. In the plastic enclosure (k = 3.5 W/m²K) that is about 29 K above the room without a fan, and the PC is rated 0–35 °C, so the fan stays. At 30 °C room it has to move about 32 m³/h to keep 35 °C inside: the Sunon 92 mm fan moves 67 m³/h free-blowing and about 45 m³/h at its operating point with the guards and the outlet, which keeps the PC about 4 K above the room (28.9 °C at 25 °C room on the thermal page), so it stays within its rating up to about 31 °C room (office preset: indoors, no sun); with the custom part idle the margin is about 0.7 K larger. Outdoors in sun at 25 °C (the saved scenario) the PC just reaches its 35 °C limit with the custom part at its full budget (about 34.4 °C with it idle): shade the top and the door, or fit a solar control film, if it stands in the sun. It blows in at the right, level with the PC and right beside it, and the outlet is high on the left. The drive sits on the left, below the outlet, so its warm air leaves without passing the PC; check the PC temperature at commissioning all the same. Below 0 °C room the PC is outside its rating as well, because the fan keeps the inside only a few K above the room: so the thermostat -BT1 stops the fan below about 13 °C: with the custom part idle the inside then runs about 24 K above the room, about +9 °C at −15 °C outside. The drive derates above 45 °C. The fan draws 1.1 W; 3 W are reserved on FC4.' },
    { topic: 'Wire colours', text: 'Single-colour wires only, green-yellow being the exception (EN 60204-1 13.2): black mains L; light blue N and every 0 V (M of both DC supplies); green-yellow PE; red 24 V L+, fused or switched by a relay contact; white 12 V L+; yellow the whole emergency stop and STO chain from the C terminals through -SF1 and -XD7 to CN5 of the drive (wires 84–88, 99 and 100; the cores of -WG15 keep their cable colours); grey the switched outputs of the drive DOs (wires 66, 93, 91 and 92: DO3 to the -KF3 coil and the yellow lamp, DO1 to green, DO2 to red). EN 60204-1 reserves light blue for N where it can be confused, so the wire markers (N, M) and the separate duct routes of the 230 V and DC wires tell them apart. Sizes: the yellow emergency stop and STO wires 84–88 are H05V-K 1 mm² (4 mA, behind T1A), the STO wires 99–101 from -XD7 into the spring terminals of CN5 H05V-K 0.5 mm². Every other single wire is 1.5 mm², including all wires of both supplies (the XDR-120E terminals take 16–10 AWG): the 12 V wires 15, 16, 24, 25, 50 and 51 (the white L+ is H07V-K 1.5 mm² from HESTORE) and the FG wires 18 and 89 (both supplies are class I and earthed). 2.5 mm²: the 230 V wires 1, 2, 5–7 and 9 up to the breakers and -XD9 (1 and 2 from the inlet module -XD1 to the RCCB, 5–7 and 9 from the RCCB on), the incoming PE wire 38 from -XD1 (faston), the drive PE wire 17 (M4 ring lug) and the plate earth wire 90 (M6 ring lug). 4 mm²: the bonding wires 77 and 78 and the local bonding jumpers of the drive housing.' },
    { topic: 'Wire purchase', text: 'Single-core wire and the control cables are bought per metre at ZS-VILL (Budapest, Rákos út 63; all in stock on 2026-10-14): MKH (H07V-K) 1.5 mm² black, blue, red, grey and green-yellow; MKH 2.5 mm² black, blue and green-yellow; MKH 4 mm² green-yellow cut to length (bonding wires 77 and 78, local bonding jumpers); MCSKH (H05V-K) 1 mm² yellow (wires 84–88) and 0.5 mm² yellow and blue (STO wires 99–101); YSLY-OZ 2 × 0.75 for -WD3 and -WD4 and YSLY-JZ 7G0.75 for -WG5 and -WG15. The white H07V-K 1.5 mm² for the 12 V L+ comes from HESTORE (ZS-VILL no longer sells it). Check that their "blue" is light blue (RAL 5015), not dark blue. Lumenet sells wire only in whole 100 m coils, so it stays the source for WAGO, Schneider, Weidmüller and the ferrules.' },
    { topic: 'Terminal blocks', text: 'WAGO TOPJOB S 2002 push-in, 5.2 mm, from Lumenet, plus: the fuse terminals Weidmüller WSI 4 (5 × 20, 6.3 A, screw clamp, 8 mm, sold singly at Lumenet, no end plate needed), the brake diode on a Legrand Viking 3 037154 diode-carrier terminal (screw, 5 mm) with its end plate 037555, the blue 2002-1404 for N, and for the plate PE the WAGO 2004-1407 (TOPJOB S 4 mm², 4 conductors, contact foot on the rail) with its 2004-1491 end plate at the left end of R3. End plates: 2002-1291 for 2-conductor, 2002-1491 for 4-conductor blocks and at every 4-to-2-conductor change, and where an open WAGO side faces a fuse terminal; -XD3 and -XD10 share none, because the closed side of the first -XD10 block covers the open side of the last -XD3 block (both 24 V PELV). Jumpers: 2002-402 on the 5.2 mm C, M and PE groups (5, one of the six bought is spare). The fuse inputs on R2 are bridged with short 1.5 mm² wires in twin ferrules (wires 48 and 50; the WSI 4 clamp takes two 1.5 mm² wires), wires 49 and 51 go on from them to FC9 and FC8 on -XD11, and the FC4 output goes to "C in" (-XD2:23) with wire 52. Dimensions: WSI 4 from the Weidmüller datasheet; for the 037154 Legrand gives 46.5 mm height and 71.5 mm depth without saying which axis is which, the layout takes 71.5 mm across the rail and 46.5 mm above it (to check on the part).' },
    { topic: 'Safety signs', text: 'Fitted: the yellow ISO 7010 signs from HESTORE, W012 50 × 43 mm on the door at its right edge on the side of the mains inlet -XD1, W012 20 × 20 mm inside on the back of -XD1 and on the servo drive -TA1, W024 50 × 43 mm at the pinch points of the drive housing, and the PE symbol IEC 60417-5019 at the earth points; the emergency stop carries the ZBY9220 "NOT-HALT" plate. Kept to a few short text labels, all in German, the language of the place of use (IOB-DR-POC-L01, PNG files for a 203 dpi thermal label printer in the PoC handover folder; the English translation is in the Operating and Safety Manual IOB-DR-POC-M01): on yellow 50 × 30 mm labels N1 GEFAHR (unplug, wait 10 minutes) below the door W012, N2 (operate only from an earthed socket, with the PE symbol IEC 60417-5019) next to -XD1 outside, N3 ("Quetsch-, Schnitt- und Einzugsgefahr durch rotierende Teile. Schwere Verletzungen möglich. Abstand halten. Vor Eingriffen Netzstecker ziehen."; the rotating part turns outside the guards) beside each W024; N5 with a printed W024 ("Schutzabdeckungen nur bei gezogenem Netzstecker entfernen. Betrieb ohne Schutzabdeckungen verboten.") on each removable guard; on a white 50 × 80 mm label N4 HINWEIS (test and development only, constant supervision, not weatherproof, in the shade, max. 30 °C and 80 % relative humidity, non-condensing, do not load the plastic parts) on the door or the frame. The two small W012 inside stay without text: the door label already says to unplug and wait. Thermal labels fade in heat and sunlight: the daily check includes them. W018 (automatic start-up) is not fitted: the yellow lamp shows that motion is possible and the manual names the hazard.' },
    { topic: 'Labels', text: 'Printed on the Avery L6013-8 silver polyester sheets already bought (laser printer, cut to size) unless noted. The emergency stop carries its ZBY9220 "NOT-HALT" plate; the signal lamps, the rocker of -XD1 and the sockets carry no legends (their meaning is given in the manual IOB-DR-POC-M01). Terminal strips: a designation above each group on the rail (-XD2, -XD3, -XD4, -XD5, -XD7, -XD8, -XD9, -XD10, -XD11, -XE1, -XE2, and the diode -RA1); terminal numbers 1–34 on the WAGO blocks from the WMB marker card 1–50 (each number once), numbered through the cabinet along the rails: -XD7 1–7, -XD4 8–12, -XD3 13–14, -XD10 15–18, -XD8 19–22, -XD2 23–27, -XD5 28 (R2, left to right), -XE2 29, -XE1 30–32, -XD9 33 (R3), -XD11 34 (R1); one number per block, its clamps are one potential, and the drawings name a terminal as -XD2:24. The Weidmüller WSI 4 fuse terminals keep their FC designations and the Legrand Viking 3 diode carrier its -RA1, on printed labels. Fuse ratings next to each fuse terminal: "FC4 T1A", "FC5 T0.5A", "FC6 T4A", "FC7 T2A", "FC8 T4A", "FC9 T3.15A", and "T10A" at the inlet module -XD1: a higher rating in FC4 or FC5 defeats the protection of the thin cores. Take-off points on -XD11: "+12 V" at the FC8 output, "+24 V" at the FC9 output, "GND" at the two free clamps. Device designations beside each device: -FB1, -FC1 to -FC3, -TB1, -TB2, -TA1, -KF1, -KF3, -BT1 (with its setting, 20 °C). Protective earth symbol IEC 60417-5019 (HESTORE PROT-EARTH-20X20) at -XE2, -XE3, -XE4 and -XE5. Wire markers at both ends of every wire per the wire list (marker tube by cross-section), cable markers on cable-tie carriers at both ends of every cable. Warning signs: see Safety signs; the rating plate: see Rating plate.' },
    { topic: 'Rating plate', text: 'EN 60204-1 16.4, in German and English, label R1 of IOB-DR-POC-L01 (white 50 × 80 mm thermal label, in German, the IO Builder logo in its header), outside on the unit: Hersteller IO Builder Kft. with full postal address; Bezeichnung Digitize R Proof-of-Concept-Testeinheit; Typ DR-PoC; Serien-Nr. DR-PoC-001; Baujahr 11/2026; Bemessungsspannung 230 V AC, 1/N/PE, 50 Hz; Volllaststrom 5 A (estimate: the drive about 3.2 A at 400 W with power factor 0.6, the two supplies about 0.7 A each; confirmed by measurement in the FAT, item D14); Schutzklasse I; Hauptdokument-Nr. IOB-DR-POC-E01; a field "Auslegungsdauer der Kunststoffteile bis 19.05.2027" (design life of the printed parts: handover on 19.11.2026 plus six months; the unit may stay in use afterwards after an inspection of the printed parts; not a warranty, the PoC carries none; reprint the plate if the handover moves); and the lines "Prototyp für Test und Entwicklung. Kontakt: contact@iobuilder.app" (no CE mark and no statement about it: the missing CE marking is stated in the Order, the manual and the SAT record): the PoC is not CE-marked (Order, Proof of Concept), so the plate carries no CE mark. The short-circuit rating is left off (the breaking capacity of the fuse in the inlet module is not known). Also check: supply terminals marked L, N, PE; reference designations next to every device; wire numbers at both ends; legends on the operator devices and ports. Not legal advice.' },
    { topic: 'Lengths', text: 'All lengths are estimates. Measure once the mounting plate layout is fixed; lengths can be edited in the wire list.' }
  ]
};
