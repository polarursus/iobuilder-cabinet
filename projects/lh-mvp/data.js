window.Wiring = window.Wiring || {};

// Digitize R MVP (draft, 2 units): the outdoor electrical box and the rotary housing of one unit.
// Everything is planned: no part is chosen or ordered. The enclosure and the parts are placed
// (cabinet.js, placement layout) but no conductor is routed, so no conductor has a length. Device designations follow IEC 81346-2:2019 (FA overvoltage, FB residual
// current, FC overcurrent protection, QB switching, PG measuring, TA/TB/TF converters, KF
// signal processing, EB heating, EC cooling, GQ fan, RF filter, SF manual control, BG position, BT
// temperature, BL level, BR camera, MA motor, RA diode, XD power and XE earth terminals, XF signal
// sockets, WD power and WG signal cables); terminal markings follow EN 60445 (L, N, PE, L+, M).
// The -KF2 pins are the headers of kf2-board.json rev 0.3. The structure is the one of
// projects/lh-poc/data.js; x/y are the positions on the overview sheet.
Wiring.data = {
  meta: {
    title: 'Digitize R MVP electrical box (draft)',
    project: 'Digitize R MVP, 2 units',
    drawingNo: 'IOB-DR-MVP-E01',
    revision: 'draft',
    date: '2026-11-23',
    company: 'IO Builder Kft.',
    state: 'DRAFT'
  },

  devices: [
    {
      id: 'XD0', name: 'Site supply', type: '230 V AC 50 Hz single-phase, fixed installation; supplied by the site', group: 'connector', location: 'outside',
      x: 40, y: 80, w: 190, h: 190,
      part: 'by the site (not in the scope)', source: 'fixed installation: no plug; the supply cable -WD1 enters through a cable gland', state: 'planned',
      pins: [
        { id: 'L', side: 'r', at: 90, label: 'L' },
        { id: 'N', side: 'r', at: 115, label: 'N' },
        { id: 'PE', side: 'r', at: 140, label: 'PE' }
      ]
    },
    {
      id: 'XD1', name: 'Incoming supply terminals', type: 'L, N, PE terminals behind the cable gland of -WD1', group: 'terminal',
      x: 260, y: 80, w: 190, h: 190,
      part: 'type open', source: 'incoming terminals on DIN rail; the cable gland keeps IP65', state: 'planned',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: 'PE', side: 'l', at: 140, label: 'PE' },
        { id: 'Lo', side: 'r', at: 90, label: 'L (out)' },
        { id: 'No', side: 'r', at: 115, label: 'N (out)' },
        { id: 'PEo', side: 'r', at: 140, label: 'PE (out)' }
      ]
    },
    {
      id: 'QB1', name: 'Main switch', type: '3-pole 25 A switch-disconnector through the box door (L and N switched, the third pole free), red / yellow handle, lockable in the off position (EN 60204-1 5.3)', group: 'protection', location: 'door',
      x: 470, y: 80, w: 190, h: 165,
      part: 'Schneider TeSys Vario VCF0 (user 2026-12-15: a main switch on the electric cabinet, operated and locked from outside)', source: 'supply disconnecting device; handle lockable with 1 to 3 padlocks; 25 A, 20 A enclosed, over the 14.2 A of every load at once', state: 'planned',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1 (L)' },
        { id: '3', side: 'l', at: 115, label: '3 (N)' },
        { id: '2', side: 'r', at: 90, label: '2 (L)' },
        { id: '4', side: 'r', at: 115, label: '4 (N)' }
      ]
    },
    {
      id: 'FA1', name: 'Surge protective device', type: 'type 2 SPD, 1+N, for TN systems', group: 'protection',
      x: 470, y: 300, w: 190, h: 165,
      part: 'Schneider Acti9 iPRD20 1P+N 350 V, A9L20500 (user 2026-11-25)', source: 'after the main switch, before the RCCB', state: 'planned',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: 'PE', side: 'r', at: 90, label: 'PE' }
      ]
    },
    {
      id: 'RF1', name: 'Mains EMC filter', type: 'single-phase two-stage EMC filter 250 V 16 A for the whole box, after the main switch and the SPD, before the energy meter and the RCCB; metal case screwed on bare metal of the gland plate next to the -WD1 gland', group: 'protection', location: 'wall',
      x: 470, y: 520, w: 190, h: 190,
      part: 'Schaffner FN2090-16-06 (proposal; 57.5 x 113.5 x 45.4 mm, 6.3 mm fast-on terminals, leakage current 0.93 mA)', source: 'box loads at 230 V: drive 4.3 A rated input (EL8 manual 1.3), -TB1 up to 2.4 A, -TB2 about 0.4 A, -EC1 3.3 A max (5.3 A start), -EB1 about 1.7 A, the cabinet heater -EB3 2.1-2.4 A (11 A PTC inrush): about 14.2 A with every load on at once (the unit cools and the heaters heat in different seasons, so about 10-11 A in practice), inside its 16 A; the EL8 manual asks for a line filter on the drive input (2.17) without naming one; before the RCCB, so its leakage current does not load -FB1', state: 'planned',
      note: 'Unfiltered wires (79, 80 from -QB1) and filtered wires (6, 9) leave the filter on opposite sides and do not share a duct.',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L line', kind: 'conn' },
        { id: 'N', side: 'l', at: 115, label: 'N line', kind: 'conn' },
        { id: 'PE', side: 'l', at: 140, label: 'PE', kind: 'conn' },
        { id: 'Lo', side: 'r', at: 90, label: 'L load', kind: 'conn' },
        { id: 'No', side: 'r', at: 115, label: 'N load', kind: 'conn' }
      ]
    },
    {
      id: 'PG1', name: 'Energy meter', type: 'single-phase DIN-rail energy meter with Modbus RTU (the power part of the sensor suite)', group: 'protection',
      x: 680, y: 80, w: 190, h: 215,
      part: 'Eastron SDM120 Modbus (user 2026-11-25)', source: 'measures the whole unit; read over RS-485 by the motion and cabinet control PC', state: 'planned',
      pins: [
        { id: 'Lin', side: 'l', at: 90, label: 'L in' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: 'Lout', side: 'r', at: 90, label: 'L out' },
        { id: 'A', side: 'r', at: 115, label: 'RS-485 A' },
        { id: 'B', side: 'r', at: 140, label: 'RS-485 B' },
        { id: 'GND', side: 'r', at: 165, label: 'RS-485 GND' }
      ]
    },
    {
      id: 'FB1', name: 'RCCB, type F', type: '2-pole 30 mA type F', group: 'protection',
      x: 890, y: 80, w: 190, h: 165,
      part: 'type open', source: 'type F because of the single-phase servo drive, as in lh-poc', state: 'planned',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: '2', side: 'r', at: 90, label: '2' },
        { id: 'N2', side: 'r', at: 115, label: 'N', term: 'N (out)' }
      ]
    },
    {
      id: 'FC1', name: 'MCB, servo drive', type: '1-pole MCB, rating open', group: 'protection',
      x: 1100, y: 60, w: 190, h: 140,
      part: 'type open', source: 'feeds the servo drive -TA1', state: 'planned',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'FC2', name: 'MCB, 24 V supply', type: '1-pole MCB, rating open', group: 'protection',
      x: 1100, y: 210, w: 190, h: 140,
      part: 'type open', source: 'feeds the 24 V supply -TB1', state: 'planned',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'FC3', name: 'MCB, 12 V supply', type: '1-pole MCB, rating open', group: 'protection',
      x: 1100, y: 360, w: 190, h: 140,
      part: 'type open', source: 'feeds the 12 V supply -TB2', state: 'planned',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'FC4', name: 'MCB, climate unit', type: '1-pole MCB, characteristic D (the unit manual asks for type D or K; fuse at most 15 A T)', group: 'protection',
      x: 1100, y: 510, w: 190, h: 140,
      part: 'Schneider Acti9 iC60N A9F05106, 1P D6 (proposal)', source: 'feeds the climate unit -EC1 (570801201: 3.7 A max, 5.3 A starting, heater inside)', state: 'planned',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'FC5', name: 'MCB, heater', type: '1-pole MCB, rating open', group: 'protection',
      x: 1100, y: 660, w: 190, h: 140,
      part: 'type open', source: 'feeds the heater -EB1; with the 570801201 the heater is inside the unit on its own supply, so this MCB is not needed (OPEN: spare or drop)', state: 'planned',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'FC6', name: 'MCB, cabinet heater', type: '1-pole MCB C6 (6 A, C curve for the 11 A PTC inrush of -EB3; protects the 1.5 mm2 heater cable)', group: 'protection',
      x: 1100, y: 810, w: 190, h: 140,
      part: 'type open (same frame as -FC1 to -FC5)', source: 'feeds the cabinet heater -EB3 (2.1-2.4 A); the box has no spare MCB left', state: 'planned',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'XD9', name: 'N distribution', type: 'N terminals after the RCCB', group: 'terminal',
      x: 1100, y: 980, w: 190, h: 265,
      part: 'type open', source: 'N of every MCB branch', state: 'planned',
      pins: [
        { id: 'N1', side: 'r', at: 90, label: 'N1' },
        { id: 'N2', side: 'r', at: 115, label: 'N2' },
        { id: 'N3', side: 'r', at: 140, label: 'N3' },
        { id: 'N4', side: 'r', at: 165, label: 'N4' },
        { id: 'N5', side: 'r', at: 190, label: 'N5' },
        { id: 'N6', side: 'r', at: 215, label: 'N6' },
        { id: 'N7', side: 'r', at: 240, label: 'N7' }
      ]
    },
    {
      id: 'XE1', name: 'PE terminals', type: 'PE terminal blocks on the DIN rail', group: 'terminal',
      x: 260, y: 400, w: 190, h: 365,
      part: 'type open', source: 'PE of every device and the single PELV bond', state: 'planned',
      pins: [
        { id: 'p1', side: 'r', at: 90, label: 'PE 1' },
        { id: 'p2', side: 'r', at: 115, label: 'PE 2' },
        { id: 'p3', side: 'r', at: 140, label: 'PE 3' },
        { id: 'p4', side: 'r', at: 165, label: 'PE 4' },
        { id: 'p5', side: 'r', at: 190, label: 'PE 5' },
        { id: 'p6', side: 'r', at: 215, label: 'PE 6' },
        { id: 'p7', side: 'r', at: 240, label: 'PE 7' },
        { id: 'p8', side: 'r', at: 265, label: 'PE 8' },
        { id: 'p9', side: 'r', at: 290, label: 'PE 9' },
        { id: 'p10', side: 'r', at: 315, label: 'PE 10' }
      ]
    },
    {
      id: 'XE2', name: 'Earth stud at the conduit entry', type: 'M6 earth stud through the right side wall next to the conduit stub, on bare metal (paint removed around it, serrated washers)', group: 'terminal', location: 'wall',
      x: 260, y: 800, w: 190, h: 140,
      part: 'M6 bolt, nut and serrated washers (type open)', source: 'bonds the enclosure body at the tower cable entry: PE from -XE1 (wire 77) and the 6 mm2 bonding conductor to the tower frame (wire 78); the braid sleeve of the conduit is clamped beside it', state: 'planned',
      pins: [
        { id: 'stud', side: 'r', at: 90, label: 'M6 stud', kind: 'stud', lug: 'M6' }
      ]
    },
    {
      id: 'XE3', name: 'Earth point, tower frame', type: 'earth screw on the tower frame (base tube or plinth), on bare metal', group: 'terminal', location: 'outside',
      x: 2900, y: 1540, w: 190, h: 140,
      part: 'type open (M6 assumed)', source: 'end of the 6 mm2 bonding conductor from the box (wire 78); the tower side bonds its tubes and the rotating head to it', state: 'planned',
      pins: [
        { id: 'stud', side: 'l', at: 90, label: 'earth screw', kind: 'stud', lug: 'M6' }
      ]
    },
    {
      id: 'XD2', name: 'Outgoing 230 V terminals', type: 'terminals for the climate unit and the heater', group: 'terminal',
      x: 1330, y: 520, w: 190, h: 265,
      part: 'type open', source: 'one L, N, PE group per load', state: 'planned',
      pins: [
        { id: 'L1', side: 'l', at: 90, label: 'L climate' },
        { id: 'N1', side: 'l', at: 115, label: 'N climate' },
        { id: 'PE1', side: 'l', at: 140, label: 'PE climate' },
        { id: 'L2', side: 'l', at: 165, label: 'L heater' },
        { id: 'N2', side: 'l', at: 190, label: 'N heater' },
        { id: 'PE2', side: 'l', at: 215, label: 'PE heater' },
        { id: 'L1o', side: 'r', at: 90, label: 'L climate (out)' },
        { id: 'N1o', side: 'r', at: 115, label: 'N climate (out)' },
        { id: 'PE1o', side: 'r', at: 140, label: 'PE climate (out)' },
        { id: 'L2o', side: 'r', at: 165, label: 'L heater (out)' },
        { id: 'N2o', side: 'r', at: 190, label: 'N heater (out)' },
        { id: 'PE2o', side: 'r', at: 215, label: 'PE heater (out)' }
      ]
    },
    {
      id: 'TB1', name: 'Power supply 24 V DC', type: '24 V DIN-rail supply, 480 W / 20 A, working -40 to +70 C (full load from -30 C to +50 C)', group: 'supply',
      x: 1330, y: 60, w: 190, h: 190,
      part: 'Mean Well XDR-480E-24 (user 2026-11-25, in place of the XDR-480-24): 48 x 125.2 x 125 mm, DC output 4-pole on the top, AC input L N FG at the bottom, DC OK relay contact', source: 'feeds the 24 V side of the control board -KF2 (X01) and, over the fuse terminals FC7 and FC8 of -XD3, the emergency stop with the STO, the contactor coils and the limit switches; board input about 63 W typical, 282 W with every load at its maximum (kf2-board.json power_budget), the -XD3 circuits about 6 W; XDR-480E datasheet (2026-04-10): 48 x 125.2 x 125 mm, -40 to +70 C, 100 % load from -30 to +50 C, 15 mm side clearance next to a heat source', state: 'planned',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: 'PE', side: 'l', at: 140, label: 'PE' },
        { id: 'VP', side: 'r', at: 90, label: '+V' },
        { id: 'VM', side: 'r', at: 115, label: '-V' }
      ]
    },
    {
      id: 'TB2', name: 'Power supply 12 V DC', type: '12 V DIN-rail supply, 120 W / 10 A', group: 'supply',
      x: 1330, y: 820, w: 190, h: 190,
      part: 'Mean Well XDR-120E-12 (proposal, the 12 V supply of lh-poc; 30 x 125.2 x 116 mm, DC output on the top face, AC input and FG at the bottom)', source: 'feeds the 12 V input X02 of -KF2: the PC through F13, the camera through F14 and a spare output through F15; 12 V loads about 23 W typical, 74 W at most (PC up to 37 W, camera and spare output up to 15 W each; kf2-board.json power_budget); overload: constant current at 105-130 % (10.5-13 A) without shutdown; -V joins the 24 V M on -KF2 and is earthed only at -XD3 (wire 39); user 2026-11-23: 12 V off the board, as in lh-poc', state: 'planned',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: 'PE', side: 'l', at: 140, label: 'PE' },
        { id: 'VP', side: 'r', at: 90, label: '+V' },
        { id: 'VM', side: 'r', at: 115, label: '-V' }
      ]
    },
    {
      id: 'TA1', name: 'Servo drive', type: 'Leadshine EL8-EC400F, 400 W, EtherCAT, with certified STO', group: 'drive',
      x: 1580, y: 60, w: 190, h: 290,
      part: 'Leadshine EL8-EC400F (user 2026-12-08, in place of the StepperOnline A6 of lh-poc)', source: 'EL8-EC manual V2.0.1: 150 x 150 x 43 mm, STO on CN6, motor encoder on CN2, I/O on CN1. STO certified by TUEV SUED (Z10 077217 0034: SIL 3, EN ISO 13849-1 Cat. 3, PL e, valid to 2029-04-16); the emergency stop rests on it alone (user 2026-12-23): -SF1 11-12 feeds STO1, 21-22 feeds STO2. Main supply L1/L2 and control supply L1C/L2C (200-240 V AC, 1 A) both behind -QA1: opening it restarts the drive completely. Mounted on the bare galvanised mounting plate; motor and encoder cable shields clamped on the plate under it. The 3D view still shows the A6 of lh-poc in its place', state: 'planned',
      pins: [
        { id: 'L1', side: 'l', at: 90, label: 'L1' },
        { id: 'L2', side: 'l', at: 115, label: 'L2' },
        { id: 'L1C', side: 'l', at: 140, label: 'L1C control supply' },
        { id: 'L2C', side: 'l', at: 165, label: 'L2C control supply' },
        { id: 'PE', side: 'l', at: 190, label: 'PE' },
        { id: 'STO1', side: 'l', at: 215, label: 'STO1 (CN6 SF1+)' },
        { id: 'STO2', side: 'l', at: 240, label: 'STO2 (CN6 SF2+)' },
        { id: 'COM', side: 'l', at: 265, label: 'STO 0 V (SF1-, SF2-)' },
        { id: 'U', side: 'r', at: 90, label: 'U' },
        { id: 'V', side: 'r', at: 115, label: 'V' },
        { id: 'W', side: 'r', at: 140, label: 'W' },
        { id: 'PEM', side: 'r', at: 165, label: 'PE motor' },
        { id: 'CN1', side: 'r', at: 190, label: 'CN1 I/O', kind: 'conn' },
        { id: 'CN2', side: 'r', at: 215, label: 'CN2 encoder', kind: 'conn' },
        { id: 'CN3', side: 'r', at: 240, label: 'CN3 EtherCAT', kind: 'conn' }
      ]
    },
    {
      id: 'QA1', name: 'Drive contactor', type: 'modular contactor between -FC1 and -TA1 for the remote restart of the drive: 2 NO main contacts (L and N), 24 V DC coil over a relay contact of -KF2; no safety function', group: 'protection',
      x: 1330, y: 290, w: 190, h: 215,
      part: 'Finder 22.32.0.024.4320 (proposal), as -QA2: 25 A AC-7a, 24 V AC/DC coil 2.2 W, 17.5 x 84 x 60.8 mm', source: 'user 2026-12-23: the drive can be taken off its supply for a restart from afar; the emergency stop rests on the STO of the drive, so the NC mirror contact and the 4-pole size are no longer needed. Coil from -XD3 S1 through the NC contact of relay K1 on -KF2 (X18.1/2): closed while the board is off, in reset or without firmware', state: 'planned',
      note: 'Closed in normal operation. The board opens it for at least 60 s (proposal) on a command of the control PC or after a long request of the router: L1/L2 and L1C/L2C go off together, else the drive keeps its fault. The drive leaving and coming back on EtherCAT is the feedback. Its inrush rating for the drive is to read in the Finder data sheet.',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1 (L in)' },
        { id: '3', side: 'l', at: 115, label: '3 (N in)' },
        { id: 'A1', side: 'l', at: 140, label: 'A1 coil +' },
        { id: 'A2', side: 'l', at: 165, label: 'A2 coil' },
        { id: '2', side: 'r', at: 90, label: '2 (L out)' },
        { id: '4', side: 'r', at: 115, label: '4 (N out)' }
      ]
    },
    {
      id: 'QA2', name: 'Climate unit contactor', type: 'modular contactor between -FC4 and the climate unit: 2 NO main contacts (L and N), 24 V DC coil held by the overheat thermostat -FT2 and, for a remote restart, a relay contact of -KF2', group: 'protection',
      x: 1580, y: 380, w: 190, h: 215,
      part: 'Finder 22.32.0.024.4320 (proposal): 25 A AC-7a, 24 V AC/DC coil, no manual selector, 17.5 x 84 x 60.8 mm', source: 'the unit draws 3.7 A at most and 5.3 A at start with a compressor motor, over the 2 A inductive rating of the thermostat, so the thermostat switches the coil only; its motor rating (AC-7b) to read in the Finder data sheet', state: 'planned',
      note: 'Closed in normal operation; opens when -FT2 reaches +55 C, or when relay K2 of -KF2 (X18.3/4, NC contact in series) opens for a remote restart of the climate unit, at least 5 min off for the compressor (proposal). The relay can only take the unit off, never bridge the thermostat. The version with the On-Auto-Off selector (4340) is not used: ON would bypass the protection.',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1 (L in)' },
        { id: '3', side: 'l', at: 115, label: '3 (N in)' },
        { id: 'A1', side: 'l', at: 140, label: 'A1 coil +' },
        { id: 'A2', side: 'l', at: 165, label: 'A2 coil' },
        { id: '2', side: 'r', at: 90, label: '2 (L out)' },
        { id: '4', side: 'r', at: 115, label: '4 (N out)' }
      ]
    },
    {
      id: 'EC1', name: 'Climate unit', type: 'Seifert 570801201 (OC 5708-230V, Compact Outdoor) wall-mounted unit on the side wall facing away from the tower; R513A (GWP 630, 267 g), from stock made in 2026 (to confirm in writing)', group: 'cooling', location: 'wall',
      x: 1580, y: 640, w: 190, h: 190,
      part: 'Seifert 570801201: OC 5708-230V with the 400 W enclosure heater and the aluminium filter, mild steel powder coated RAL 7035', source: 'datasheet and manual 570801201 V7 (2026-12-10): 750/830 W at L35L35, 650/695 W at L35L50, heater 400 W, 165 m3/h on the box side, 830 x 304 x 270 mm (H x W x D), 30 kg, IP56 / Type 12, 3, 3R, 4, -40 to +55 C, 230 V 50/60 Hz, 2.3 A at L35L35, 5.3 A starting, 3.7 A max, 470 W nominal; RS-485 Modbus RTU (19200 8E1, address 1, table RDTG2001) on -KF2 bus 3 after -PG1; own MCB -FC4 (type D or K); alarm changeover contact to -KF2 DI1; door contact input (bridged); condensate drain outlet in its underside (drawing 40950: 52 mm from the side towards the box back, 19 mm from the box wall); cold air to the camera tower through a duct and a hose', state: 'planned',
      note: 'Cut-outs 265 x 180 mm (intake, its two fans) and 265 x 160 mm (cold outlet) from the drawing; it hangs 40 mm below the box bottom on the cradle. The unit blows freely into the box; the booster fan -GQ1 takes the cold air from in front of its outlet (the duct riser, open gap) into the hose to the camera tower, and the air comes back through the cable conduit. It must stand 30 min upright before it is switched on (compressor oil). Its controller sets the cooling, heating and alarm set points (Modbus registers 0 to 3); the outlet temperature is not readable on this controller (-BT7 measures it).',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: 'PE', side: 'l', at: 140, label: 'PE' },
        { id: 'ALM', side: 'r', at: 90, label: 'alarm contact', kind: 'conn' },
        { id: 'BUS', side: 'r', at: 115, label: 'RS-485 Modbus', kind: 'conn' }
      ]
    },
    {
      id: 'EB1', name: 'Heater', type: '400 W enclosure heater inside the climate unit (the 570801201 includes it; the unit switches it on its heater set point)', group: 'cooling', location: 'wall',
      x: 1580, y: 900, w: 190, h: 190,
      part: 'part of -EC1 (570801201)', source: 'fed inside the unit from its own supply; the separate feed -FC5 and -WD6 is not needed (OPEN: spare or drop)', state: 'planned',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L' },
        { id: 'N', side: 'l', at: 115, label: 'N' },
        { id: 'PE', side: 'l', at: 140, label: 'PE' }
      ]
    },
    {
      id: 'EB3', name: 'Cabinet heater', type: 'PTC fan heater 230 V with integrated adjustable thermostat (0 to +60 C, 7 K switching difference; dial at +12 C as a reserve below the 20 C of the climate unit), 475-550 W at +20 C, axial fan 35 m3/h, protection class II, IP20; low in the box at the front right, airflow upwards; works without the board or firmware', group: 'cooling', location: 'wall',
      x: 1330, y: 1040, w: 190, h: 165,
      part: 'STEGO CR 027, article 02700.0-00 (proposal): TME about 164.5 EUR net for 1 piece, 15-23 in stock; RS UK 161.68 GBP ex VAT; Buerklin 201.85 EUR incl. VAT, 2 weeks (search snapshots of 2026-11-23, to confirm on the live pages)', source: 'STEGO CR 027 product page: 165 x 128 x 100 mm (H x W x D), 0.9 kg, clip for 35 mm DIN rail, 2-pole clamp 2.5 mm2, inrush 11 A, -45 to +70 C, temperature safety cut-out for fan failure, CE, UL, VDE; own MCB -FC6 C6, cable -WD12', state: 'planned',
      note: 'User decision of 2026-11-23: with only the 400 W heater of the climate unit the box falls to about 4 C on a winter night; the air study puts the need at about 750 W in all. Its thermostat runs it without the board. Cheaper equivalent: STEGO HGL 046 400 W (04641.0-00, resistance heater with fan, TME about 104-118 EUR) with a separate KTO 011 thermostat (about 15-20 EUR) on a rail; Pfannenberg FLH-T 400 (about 222 EUR), nVent HOFFMAN EHV400 (about 270 GBP) and Schneider NSYCR400W230VV (about 200-270 EUR, no thermostat) cost more.',
      pins: [
        { id: 'L', side: 'l', at: 90, label: 'L' },
        { id: 'N', side: 'l', at: 115, label: 'N' }
      ]
    },
    {
      id: 'FT1', name: 'Overheat thermostat, cabinet heater', type: 'mechanical thermostat, NC contact that opens on rising temperature, 0 to +60 C, 7 K (+/-4 K) switching difference, 10 A 250 V AC; dial at +45 C; in the line to the cabinet heater, opens when the heater does not switch off by itself', group: 'protection', location: 'wall',
      x: 1100, y: 1270, w: 190, h: 140,
      part: 'STEGO KTO 111, article 11100.0-00 (proposal): TME 16.89 USD net at 1 (search 2026-12-16)', source: 'STEGO KTO 111 data (search copies 2026-12-16): inrush 16 A for 10 s, over the 11 A of -EB3; 60 x 33 x 41 mm, DIN rail clip, push-in terminals, -45 to +80 C', state: 'planned',
      note: 'User decision of 2026-12-16: an extra overheat protection on the heating. Second, independent layer behind the thermostat and the cut-out inside -EB3; mechanical, so it works without the board and the PC. It opens before the one of the climate unit (-FT2, +55 C) and closes again by itself at about 38 C (34 to 42 C with its tolerance), above the 12 C dial of -EB3, so the frost reserve is always there (user 2026-12-16: 45 C, with hysteresis). It is a control thermostat, not a certified safety limiter with manual reset.',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'FT2', name: 'Overheat thermostat, climate unit', type: 'mechanical thermostat, NC contact that opens on rising temperature, 0 to +60 C, 7 K (+/-4 K) switching difference; dial at +55 C; in the 24 V coil circuit of -QA2', group: 'protection',
      x: 2100, y: 390, w: 190, h: 140,
      part: 'STEGO KTO 111, article 11100.0-00 (proposal), as -FT1', source: 'switches 24 V DC, 30 W at most (STEGO data); the coil of -QA2 takes about 2.2 W', state: 'planned',
      note: 'User decision of 2026-12-16: the climate unit gets its own overheat cut-out too, with hysteresis, at 55 C, after the one of the cabinet heater (45 C). In the top row, in the air the unit takes in. Works without the board firmware and the PC; a broken wire or a missing 24 V also stops the unit (the cabinet heater -EB3 then still keeps the box from freezing).',
      pins: [
        { id: '1', side: 'l', at: 90, label: '1' },
        { id: '2', side: 'r', at: 90, label: '2' }
      ]
    },
    {
      id: 'EC2', name: 'Dehumidifier', type: 'Peltier dehumidifier 24 V DC (20-26 V), 30 W, 1.0 A (1.2 A at start), with its own humidity control: on above 55 %, off under 35 % RH; 250 ml a day at 35 C and 85 % RH; -10 to +55 C, IP20; condensate hose to the box drain', group: 'cooling', location: 'wall',
      x: 2560, y: 900, w: 190, h: 140,
      part: 'ELMEKO MSE 20, 40 ME2 52L: from 198 EUR net, about 3-4 working days (elmeko.de 2026-12-15)', source: 'ELMEKO MSE 20 manual: fuse 2 A T, which is F11 T2A of -KF2 X16; upright with the hose nipple down, 80 mm free above and in front; plug-in terminal +/- supplied, wrong polarity or AC destroys it', state: 'planned',
      note: 'User decision of 2026-12-16: the dehumidifier dries the box, not a cooling and reheating cycle of the climate unit with -EB3 (no contactor). The output X16 is off until the firmware switches it on; to do in the firmware: on at start and kept on, also when the PC is silent, so that the unit runs by its own control.',
      pins: [
        { id: 'PWR', side: 'l', at: 90, label: '24 V in', kind: 'conn' }
      ]
    },
    {
      id: 'KF2', name: 'Industrial control board', type: 'PCB rev 0.4 (placed, not routed), 270 x 152 mm, 24 V and 12 V PELV only: 24 V in X01, 12 V in X02 from -TB2, STM32 MCU on the PC serial line with watchdog, per-branch fuses, 6 switched outputs, two relays that take the drive and the climate unit off their supply for a remote restart, 24 V booster fan and two 12 V PC fan headers with PWM and tach, isolated status inputs, router alarm output and restart request input, RS-485 bus 3, CAN bus to the sensor boards; no safety function', group: 'controller',
      x: 1790, y: 1155, w: 300, h: 490,
      part: 'own design (PCB), projects/lh-mvp/pcb/kf2-board.json rev 0.4', source: 'carrier and companion board of the motion and cabinet control PC -KF1 (upside down on 4 x M2.5 x 11 mm standoffs, CN8 straight into the J1 socket, its I/O through the notch in the left edge): drives the switched outputs and reads the inputs through isolation and protection on the board; the emergency stop chain does not pass the board (user 2026-12-23); glass fuses only in F03, F08, F11, F13, F14 and F15; pluggable flanged headers and plugs from Cixi Kefa at LCSC (user 2026-12-23: no Phoenix, the LCSC equivalents), KF2EDGRM / KF2EDGKM 5.08 mm for power (24-12 AWG, up to 2.5 mm2) and 3.81 mm for signals (up to 1.5 mm2, 0.14-0.34 mm2 with ferrules), Degson as the second source, KK 254 headers for the fans; field cables plug straight onto the headers; on 9 x M4 x 20 mm standoffs, each an RF bond to the mounting plate', state: 'planned',
      note: 'No 230 V, no PE and no safety function on the board. No sensor on the board: temperature, humidity and NTC points sit on the three sensor boards -KF8, -KF6 and -KF7 (X49). Remote restart (user 2026-12-23), every load by its supply: control PC X14, -KF5 X12, router X11, sensor boards X49, camera X10, dehumidifier X16, drive through K1 and -QA1, climate unit through K2 and -QA2 (X18); after a reset of the board every one of them is on, except the dehumidifier. When the PC heartbeat stops, the MCU first pulses its reset (J4), then takes its 12 V off. The router can ask for a restart on X19.2 (short pulse: the PC; long: everything in turn), so a text message or its web page works also when the PC is dead. 3 s after the server heartbeat stops the MCU runs the climate control on its own and opens the router alarm (X19.1); while the MCU is in reset the fans run at 100 %. The drive stops by its own EtherCAT watchdog.',
      pins: [
        { id: 'VP24', side: 'l', at: 90, label: 'X01.1 24 V in +' },
        { id: 'VP24B', side: 'l', at: 115, label: 'X01.2 24 V in +' },
        { id: 'VM24', side: 'l', at: 140, label: 'X01.3 24 V in -' },
        { id: 'VM24B', side: 'l', at: 165, label: 'X01.4 24 V in -' },
        { id: 'VP12', side: 'l', at: 190, label: 'X02.1 12 V in +' },
        { id: 'VM12', side: 'l', at: 215, label: 'X02.2 12 V in -' },
        { id: 'GPIO', side: 'l', at: 240, label: 'J1 socket, PC CN8 plugged in', kind: 'conn' },
        { id: 'J4', side: 'l', at: 265, label: 'J4 PC reset CN17', kind: 'conn' },
        { id: 'X14', side: 'l', at: 290, label: 'X14 PC 12 V', kind: 'conn' },
        { id: 'X12', side: 'l', at: 315, label: 'X12 -KF5 24 V', kind: 'conn' },
        { id: 'X11', side: 'l', at: 340, label: 'X11 router -TF1 / spare', kind: 'conn' },
        { id: 'X42', side: 'l', at: 365, label: 'X42 RS-485 bus 3', kind: 'conn' },
        { id: 'X10', side: 'r', at: 90, label: 'X10 camera 12 V', kind: 'conn' },
        { id: 'X13', side: 'r', at: 115, label: 'X13 spare 12 V', kind: 'conn' },
        { id: 'X49', side: 'r', at: 140, label: 'X49 CAN sensor boards', kind: 'conn' },
        { id: 'X18', side: 'r', at: 165, label: 'X18 restart -QA1 -QA2', kind: 'conn' },
        { id: 'X20', side: 'r', at: 190, label: 'X20 PC fan 1 (place)', kind: 'conn' },
        { id: 'X22', side: 'r', at: 215, label: 'X22 PC fan 2 (place)', kind: 'conn' },
        { id: 'X21', side: 'r', at: 240, label: 'X21 booster fan', kind: 'conn' },
        { id: 'X30', side: 'r', at: 265, label: 'X30 DI1 climate alarm', kind: 'conn' },
        { id: 'X31', side: 'r', at: 290, label: 'X31 DI2 door', kind: 'conn' },
        { id: 'X32', side: 'r', at: 315, label: 'X32 DI3 water leak', kind: 'conn' },
        { id: 'X33', side: 'r', at: 340, label: 'X33 DI4 spare', kind: 'conn' },
        { id: 'X16', side: 'r', at: 365, label: 'X16 dehumidifier 24 V', kind: 'conn' },
        { id: 'X19', side: 'r', at: 390, label: 'X19 router alarm, request', kind: 'conn' }
      ]
    },
    {
      id: 'XD3', name: '24 V distribution terminals', type: 'two fuse terminals from -TB1 and two L+ groups: S1 (FC7 T1A) for the STO feed through the emergency stop and the contactor coils, S2 (FC8 T0.5A) for the limit switches; one M group', group: 'terminal',
      x: 2100, y: 60, w: 190, h: 315,
      part: 'Weidm\u00fcller WSI 4 fuse terminals 5 x 20 mm (2), WAGO 2002-1401 4-conductor (4)', source: 'fed straight from -TB1, not through the control board (user 2026-12-23: no safety function on -KF2); S1 carries about 0.25 A (coils of -QA1 and -QA2 2.2 W each, two STO inputs), S2 about 0.03 A and its fuse protects the 0.14-0.25 mm2 cores; M bonded to PE once (PELV), for both supplies', state: 'planned',
      pins: [
        { id: 'IN7', side: 'l', at: 90, label: 'FC7 in, L+ from -TB1' },
        { id: 'FC7', side: 'l', at: 115, label: 'FC7 out (S1)' },
        { id: 'IN8', side: 'l', at: 140, label: 'FC8 in' },
        { id: 'FC8', side: 'l', at: 165, label: 'FC8 out (S2)' },
        { id: 'P1', side: 'l', at: 190, label: 'L+ S1' },
        { id: 'P7', side: 'l', at: 215, label: 'L+ S2' },
        { id: 'M1', side: 'l', at: 240, label: 'M from -TB1' },
        { id: 'P2', side: 'r', at: 90, label: 'L+ overheat thermostat (S1)' },
        { id: 'P3', side: 'r', at: 115, label: 'L+ STO feed (S1)' },
        { id: 'P4', side: 'r', at: 140, label: 'L+ -QA1 coil, over -KF2 X18 (S1)' },
        { id: 'P5', side: 'r', at: 165, label: 'L+ limit switches (S2)' },
        { id: 'M2', side: 'r', at: 190, label: 'M to PE (PELV bond)' },
        { id: 'M3', side: 'r', at: 215, label: 'M STO 0 V' },
        { id: 'M6', side: 'r', at: 240, label: 'M limit switches' },
        { id: 'M4', side: 'r', at: 265, label: 'M climate contactor' },
        { id: 'M8', side: 'r', at: 290, label: 'M -QA1 coil' }
      ]
    },
    {
      id: 'SF1', name: 'Emergency stop', type: 'mushroom head, twist release, 2 NC, one per STO channel of the drive: 11-12 feeds STO1, 21-22 feeds STO2 (stop category 0)', group: 'operator', location: 'wall',
      x: 2100, y: 545, w: 190, h: 165,
      part: 'type open', source: 'on the box door; required by the Machinery Regulation Annex III 1.2.4.3; fed from -XD3 S1, independent of the control board and of any firmware; the stop rests on the certified STO of the EL8 drive alone (user 2026-12-23)', state: 'planned',
      pins: [
        { id: '11', side: 'l', at: 90, label: '11' },
        { id: '21', side: 'l', at: 115, label: '21' },
        { id: '12', side: 'r', at: 90, label: '12' },
        { id: '22', side: 'r', at: 115, label: '22' }
      ]
    },
    {
      id: 'BG3', name: 'Box door contact', type: 'door / intrusion contact on the box door, signal only, NC to -KF2 DI2 (closed = door closed); not part of any safety function', group: 'operator', location: 'wall',
      x: 2100, y: 760, w: 190, h: 140,
      part: 'type open', source: 'door of the electrical box; -KF2 X31 reads an open contact or a wire break as door open', state: 'planned',
      pins: [
        { id: 'SIG', side: 'r', at: 90, label: 'door signal (NC)', kind: 'conn' }
      ]
    },
    {
      id: 'PF2', name: 'Signal lamp red', type: 'AUSPICIOUS L22 \u00b7 \u00d822.5 LED, red, 24 V DC, IP65 \u00b7 in the sun shield roof beside the antenna', group: 'operator', location: 'top',
      x: 2330, y: 1400, w: 190, h: 140,
      part: 'AUSPICIOUS L22 24VDC R (\u00d822.5 mm hole, domed lens)', source: 'switched by a drive output of -TA1 (EL8-EC: DO1-DO3 by master control through object 60FEh, isolated, 50 mA at 24 V; the lamp draws about 20 mA): red, fault; steady or flashing by software', state: 'planned',
      note: 'User 2026-12-11: single lamps as in the PoC instead of the signal tower, beside the antenna, cabled in one bundle with the antenna leads through a gland of their own. Body in a \u00d822.5 hole of the shield roof, nut and terminals in the 40 mm gap under it.',
      pins: [
        { id: 'IN', side: 'l', at: 90, label: 'red +, 0 V', kind: 'conn' }
      ]
    },
    {
      id: 'PF3', name: 'Signal lamp amber', type: 'AUSPICIOUS L22 \u00b7 \u00d822.5 LED, amber, 24 V DC, IP65 \u00b7 in the sun shield roof beside the antenna', group: 'operator', location: 'top',
      x: 2330, y: 1560, w: 190, h: 140,
      part: 'AUSPICIOUS L22 24VDC Y (\u00d822.5 mm hole, domed lens)', source: 'switched by a drive output of -TA1 (EL8-EC: DO1-DO3 by master control through object 60FEh, isolated, 50 mA at 24 V; the lamp draws about 20 mA): amber, warning (climate alarm, maintenance due); steady or flashing by software', state: 'planned',
      note: 'User 2026-12-11: single lamps as in the PoC instead of the signal tower, beside the antenna, cabled in one bundle with the antenna leads through a gland of their own. Body in a \u00d822.5 hole of the shield roof, nut and terminals in the 40 mm gap under it.',
      pins: [
        { id: 'IN', side: 'l', at: 90, label: 'amber +, 0 V', kind: 'conn' }
      ]
    },
    {
      id: 'PF4', name: 'Signal lamp green', type: 'AUSPICIOUS L22 \u00b7 \u00d822.5 LED, green, 24 V DC, IP65 \u00b7 in the sun shield roof beside the antenna', group: 'operator', location: 'top',
      x: 2330, y: 1720, w: 190, h: 140,
      part: 'AUSPICIOUS L22 24VDC G (\u00d822.5 mm hole, domed lens)', source: 'switched by a drive output of -TA1 (EL8-EC: DO1-DO3 by master control through object 60FEh, isolated, 50 mA at 24 V; the lamp draws about 20 mA): green, ready; steady or flashing by software', state: 'planned',
      note: 'User 2026-12-11: single lamps as in the PoC instead of the signal tower, beside the antenna, cabled in one bundle with the antenna leads through a gland of their own. Body in a \u00d822.5 hole of the shield roof, nut and terminals in the 40 mm gap under it.',
      pins: [
        { id: 'IN', side: 'l', at: 90, label: 'green +, 0 V', kind: 'conn' }
      ]
    },
    {
      id: 'XD5', name: 'Limit switch terminals', type: 'terminals of the limit switch cables', group: 'terminal',
      x: 2560, y: 520, w: 190, h: 190,
      part: 'type open', source: 'supply and DI of -BG1, -BG2', state: 'planned',
      pins: [
        { id: 'P1', side: 'l', at: 90, label: 'L+ BG1' },
        { id: 'M1', side: 'l', at: 115, label: 'M BG1' },
        { id: 'S1', side: 'l', at: 140, label: 'signal BG1' },
        { id: 'P2', side: 'r', at: 90, label: 'L+ BG2' },
        { id: 'M2', side: 'r', at: 115, label: 'M BG2' },
        { id: 'S2', side: 'r', at: 140, label: 'signal BG2' }
      ]
    },
    {
      id: 'KF1', name: 'Motion and cabinet control PC', type: 'UP Squared TWL, Intel N150 (ordered by the user, 2026-12-14); IO Builder, EtherCAT master; motor control, climate, sensors, power switching', group: 'controller',
      x: 1800, y: 60, w: 190, h: 215,
      part: 'AAEON UP Squared TWL UPS-TWLN150-A10-0864 (Intel N150, 8 GB LPDDR5, 64 GB eMMC; ordered)', source: '12 V DC input (CN20), 15-37 W typical; AT/ATX by JP1; 2x GbE (2x Realtek RTL8111H per the datasheet block diagram: OPEN for the EtherCAT master); 2x RS-232/422/485 on wafers; 40-pin HAT CN8 (pinout as the 7100); M.2 2280 M-key and 2230 E-key; board 85.6 x 90 mm with its heatsink (fanless), fan header CN19 (12 V 1.5 A, PWM, tach); 0 to 60 C with 0.5 m/s airflow, -20 to 70 C with the active cooler (WiTAS1) (ControlPC/UP Squared TWL Manual 1st Ed.)', state: 'planned',
      note: 'Mounted upside down on -KF2 (heatsink towards the door) on 4 x M2.5 x 11 mm standoffs, CN8 straight into the -KF2 J1 socket; its I/O hangs through the notch in the -KF2 left edge. The TWL keeps the 7100 board, holes, heatsink, connector set and CN8 pinout (manual 2.1, 2.3), so the -KF2 geometry stands. Rated 0 to 60 C with 0.5 m/s airflow; the air round it in the study moves at 0.1-0.4 m/s (OPEN: active cooler on CN19, cold start below 0 C).',
      pins: [
        { id: 'PWR', side: 'l', at: 90, label: '12 V in (CN20)', kind: 'conn' },
        { id: 'GPIO', side: 'l', at: 115, label: '40-pin header CN8 in -KF2 J1', kind: 'conn' },
        { id: 'RST', side: 'l', at: 140, label: 'front panel (CN17)', kind: 'conn' },
        { id: 'LAN1', side: 'r', at: 90, label: 'LAN1 EtherCAT', kind: 'conn' },
        { id: 'LAN2', side: 'r', at: 115, label: 'LAN2 network', kind: 'conn' }
      ]
    },
    {
      id: 'KF5', name: 'Image processing computer', type: 'ASRock Industrial iEP-6020E, NVIDIA Jetson Orin NX edge AI controller: camera images, computer vision', group: 'controller',
      x: 1800, y: 640, w: 190, h: 165,
      part: 'ASRock Industrial iEP-6020E, supplied by the customer (LH)', source: '12-36 V DC on a Phoenix connector (80 V surge protection), runs from the 24 V rail; power draw not stated; DIN rail bracket, vertical; 5G SKU 72 x 170 x 134 mm, 1.7 kg; -25 to 50 C (Orin NX) only with 0.5-0.8 m/s airflow; 2x GbE (I210AT), RS-232, RS-232/422/485, DB15 4 DI / 4 DO, DB15 I2C/SPI/CAN', state: 'planned',
      note: 'Supplied by LH (user 2026-12-15); IO Builder mounts and powers it. Its 5G SKU is no longer needed: the router -TF1 (Teltonika RUTC50) carries the 5G link.',
      pins: [
        { id: 'PWR', side: 'l', at: 90, label: '24 V in (12-36 V)', kind: 'conn' },
        { id: 'CAM', side: 'l', at: 115, label: 'USB 3, camera', kind: 'conn' },
        { id: 'LAN1', side: 'r', at: 90, label: 'GbE 1', kind: 'conn' },
        { id: 'LAN2', side: 'r', at: 115, label: 'GbE 2', kind: 'conn' }
      ]
    },
    {
      id: 'TF1', name: '5G router', type: 'Teltonika RUTC50 5G router: 5 x Gigabit RJ45 (the WAN is the 5G link; port roles set in the router configuration), 2 x SIM, 9-50 V DC on a 4-pin power socket (1 power, 2 ground, 3 digital input, 4 digital output); passive PoE input on LAN1 only, not used', group: 'controller',
      x: 2330, y: 1180, w: 190, h: 215,
      part: 'Teltonika RUTC50, supplied by the customer (LH); IO Builder mounts and powers it', source: 'Teltonika wiki (RUTC50 Interfaces, Powering Options, Power Consumption, Spatial Measurements & Weight, CE/RED): housing 130.4 x 42.6 x 103.4 mm (W x H x D), 452 g; draw at 24 V 4.61 W idle (no SIM) to 15.68 W max (5G at full speed, every port and Wi-Fi busy); RED with EN 18031-1/-2, EU type examination NB2906.2024.000530; DIN rail mounting shown on the wiki (kit to confirm); IP rating and operating temperature not stated; fed at 24 V from -KF2 X11.1/2 (switched network output); digital input (socket pin 3, non-isolated, low 0-6 V, high 8 V to the supply voltage, Teltonika wiki RUTC50 Input/Output) from the -KF2 alarm X19.1; digital output (socket pin 4, open collector, 30 V 300 mA) to the restart request input X19.2', state: 'planned',
      note: 'Upright on R2 (Ethernet and power front up, antenna sockets down). Outdoor 4x4 MIMO antenna Poynting MIMO-4-4 V2 above the climate unit (user 2026-11-25); its four leads enter through four M16 glands in the gland plate (user 2026-12-15) and reach the four mobile SMA sockets on 1 m SMA extension leads inside the box, away from the motor cable and the drive. The three Wi-Fi sockets (RP-SMA) and the GNSS socket stay free: Wi-Fi off in the router configuration. Port 1 (LAN1, PoE input) unused; ports 4 and 5 free, one for service.',
      pins: [
        { id: 'PWR', side: 'l', at: 90, label: 'power socket (1 +, 2 -)', kind: 'conn' },
        { id: 'ANT', side: 'l', at: 115, label: '4 x SMA mobile to the outdoor antenna', kind: 'conn' },
        { id: 'DI', side: 'l', at: 140, label: 'power socket 3 DI', kind: 'conn' },
        { id: 'DO', side: 'l', at: 165, label: 'power socket 4 DO', kind: 'conn' },
        { id: 'P1', side: 'r', at: 90, label: 'port 1 (PoE in, unused)', kind: 'conn' },
        { id: 'P2', side: 'r', at: 115, label: 'port 2', kind: 'conn' },
        { id: 'P3', side: 'r', at: 140, label: 'port 3', kind: 'conn' },
        { id: 'P4', side: 'r', at: 165, label: 'port 4 service', kind: 'conn' },
        { id: 'P5', side: 'r', at: 190, label: 'port 5 free', kind: 'conn' }
      ]
    },
    {
      id: 'KF8', name: 'Sensor board, box', type: 'own small PCB with an MCU on the CAN bus, address 1: air temperature and humidity of the box, three NTC inputs, I2C port for a pressure sensor', group: 'field',
      x: 2560, y: 723, w: 190, h: 165,
      part: 'own design, general purpose CAN sensor board SB1 rev 0.2 (placed, not routed), 90 x 56 mm, boards/sb1/sb1-board.json', source: 'user 2026-12-23: three sensor boards, one in the box, one in the tower body, one in the head; the same board in all three places; address on its rotary switch SW2 = 1, SW1 all OFF (125 kbit/s, no termination); 24 V and CAN from -KF2 X49 on X1, on to -KF6 from X2; its place in the box is not drawn yet', state: 'planned',
      pins: [
        { id: 'CAN', side: 'l', at: 90, label: 'X1 CAN and 24 V in', kind: 'conn' },
        { id: 'NTC', side: 'r', at: 90, label: 'X3 NTC inputs', kind: 'conn' },
        { id: 'CANo', side: 'r', at: 115, label: 'X2 CAN and 24 V on', kind: 'conn' }
      ]
    },
    {
      id: 'KF6', name: 'Sensor board, tower body', type: 'own small PCB with an MCU on the CAN bus, address 2: air temperature and humidity of the motor space, three NTC inputs (motor), I2C port for a pressure sensor', group: 'field', location: 'outside',
      x: 2900, y: 640, w: 190, h: 165,
      part: 'own design, general purpose CAN sensor board SB1 rev 0.2 (placed, not routed), 90 x 56 mm, boards/sb1/sb1-board.json', source: 'user 2026-12-15 and 2026-12-23; the same board as -KF8, SW2 = 2, SW1 all OFF; 24 V and CAN from -KF8, the bus goes on to -KF7; its place in the tower is not drawn yet', state: 'planned',
      pins: [
        { id: 'CAN', side: 'l', at: 90, label: 'X1 CAN and 24 V in', kind: 'conn' },
        { id: 'NTC', side: 'r', at: 90, label: 'X3 NTC inputs', kind: 'conn' },
        { id: 'CANo', side: 'r', at: 115, label: 'X2 CAN and 24 V on', kind: 'conn' }
      ]
    },
    {
      id: 'KF7', name: 'Sensor board, tower head', type: 'own small PCB with an MCU on the CAN bus, address 3, end of the bus with its termination switched on: air temperature and humidity of the head, three NTC inputs (camera, pane, sun-exposed surface), I2C port for a pressure sensor', group: 'field', location: 'outside',
      x: 3120, y: 780, w: 190, h: 165,
      part: 'own design, general purpose CAN sensor board SB1 rev 0.2 (placed, not routed), 90 x 56 mm, boards/sb1/sb1-board.json', source: 'user 2026-12-15 and 2026-12-23; the same board as -KF8, SW2 = 3, SW1 3 and 4 ON (end of the bus); in the rotating head, its cable in the cable loop; its place is not drawn yet', state: 'planned',
      pins: [
        { id: 'CAN', side: 'l', at: 90, label: 'X1 CAN and 24 V in', kind: 'conn' },
        { id: 'NTC', side: 'l', at: 115, label: 'X3 NTC inputs', kind: 'conn' }
      ]
    },
    {
      id: 'BT6', name: 'NTC1, box hot zone', type: 'NTC 10k (B3435) temperature probe on a holder in the air at the top near -KF5 and -KF1', group: 'field',
      x: 2560, y: 60, w: 190, h: 140,
      part: 'TEWA TT05-10KC8-1S-T105-1500: NTC 10k, B 3435, 1 %, 1.5 m lead (user 2026-11-25)', source: 'measuring point: box hot zone; on the sensor board -KF8 (X3.1/2)', state: 'planned',
      pins: [
        { id: 'T', side: 'l', at: 90, label: 'NTC leads', kind: 'conn' }
      ]
    },
    {
      id: 'BT7', name: 'NTC2, climate unit cold outlet', type: 'NTC 10k temperature probe in the cold air at the climate unit outlet', group: 'field', location: 'wall',
      x: 2560, y: 240, w: 190, h: 140,
      part: 'TEWA TT05-10KC8-1S-T105-1500: NTC 10k, B 3435, 1 %, 1.5 m lead (user 2026-11-25)', source: 'measuring point: climate unit cold outlet (hose take-off); on the sensor board -KF8 (X3.3/4)', state: 'planned',
      pins: [
        { id: 'T', side: 'l', at: 90, label: 'NTC leads', kind: 'conn' }
      ]
    },
    {
      id: 'BT8', name: 'NTC3, motor / gearbox', type: 'NTC 10k ring-lug probe on the motor / gearbox housing in the tower', group: 'field', location: 'outside',
      x: 3120, y: 60, w: 190, h: 140,
      part: 'not chosen', source: 'measuring point: motor / gearbox housing; on the sensor board -KF6 (X3.1/2)', state: 'planned',
      pins: [
        { id: 'T', side: 'l', at: 90, label: 'NTC leads', kind: 'conn' }
      ]
    },
    {
      id: 'BT9', name: 'NTC4, camera body', type: 'NTC 10k ring-lug or adhesive probe on the camera body (rotating part)', group: 'field', location: 'outside',
      x: 3120, y: 240, w: 190, h: 140,
      part: 'not chosen', source: 'measuring point: camera body; on the sensor board -KF7 (X3.1/2)', state: 'planned',
      pins: [
        { id: 'T', side: 'l', at: 90, label: 'NTC leads', kind: 'conn' }
      ]
    },
    {
      id: 'BT10', name: 'NTC5, inner window pane', type: 'NTC 10k thin-film / foil sensor bonded to the inner pane outside the field of view (rotating head); with the humidity of the head (-KF7) it gives the condensation margin on the pane', group: 'field', location: 'outside',
      x: 3120, y: 420, w: 190, h: 140,
      part: 'not chosen', source: 'measuring point: inner window pane; on the sensor board -KF7 (X3.3/4)', state: 'planned',
      pins: [
        { id: 'T', side: 'l', at: 90, label: 'NTC leads', kind: 'conn' }
      ]
    },
    {
      id: 'BT11', name: 'NTC6, sun-exposed surface (optional)', type: 'NTC 10k adhesive probe on a sun-exposed surface (optional; whether it is fitted is open)', group: 'field', location: 'outside',
      x: 3120, y: 600, w: 190, h: 140,
      part: 'not chosen', source: 'measuring point: sun-exposed surface; on the sensor board -KF7 (X3.5/6)', state: 'planned',
      pins: [
        { id: 'T', side: 'l', at: 90, label: 'NTC leads', kind: 'conn' }
      ]
    },
    {
      id: 'BL1', name: 'Water leak sensor', type: 'water leak sensor at the bottom of the box, NC output (closed = dry), 24 V supplied by -KF2', group: 'field',
      x: 2560, y: 1440, w: 190, h: 140,
      part: 'Finder 072.11 floor probe on the box floor with an ELKO EP HRH-5 level relay on R3 (24-240 V AC/DC on A1/A2, probes H, D, C, changeover 15-16-18) (user 2026-11-25); that the probe suits the relay and the setting for a contact closed when dry are to check', source: '-KF2 X32 (DI3): pin 1 sensor supply, pin 2 signal, pin 3 M', state: 'planned',
      pins: [
        { id: 'SIG', side: 'l', at: 90, label: 'supply and signal', kind: 'conn' }
      ]
    },
    {
      id: 'MA1', name: 'Servo motor', type: 'servo motor 400 W, 60 mm flange, 23-bit absolute encoder, no brake', group: 'field', location: 'outside',
      x: 2900, y: 60, w: 190, h: 215,
      part: 'Leadshine ELM1H-0400MA60F', source: 'in the rotary housing', state: 'planned',
      pins: [
        { id: 'U', side: 'l', at: 90, label: 'U' },
        { id: 'V', side: 'l', at: 115, label: 'V' },
        { id: 'W', side: 'l', at: 140, label: 'W' },
        { id: 'PE', side: 'l', at: 165, label: 'PE' },
        { id: 'ENC', side: 'r', at: 90, label: 'encoder', kind: 'conn' }
      ]
    },
    {
      id: 'BG1', name: 'Limit switch 1', type: 'inductive limit switch, PNP NC', group: 'field', location: 'outside',
      x: 2900, y: 300, w: 190, h: 190,
      part: 'Omron E2E-X8MB212-M1 (M12, PNP NC, proposal)', source: 'in the rotary housing', state: 'planned',
      pins: [
        { id: 'BN', side: 'l', at: 90, label: 'BN +' },
        { id: 'BU', side: 'l', at: 115, label: 'BU M' },
        { id: 'BK', side: 'l', at: 140, label: 'BK signal' }
      ]
    },
    {
      id: 'BG2', name: 'Limit switch 2', type: 'inductive limit switch, PNP NC', group: 'field', location: 'outside',
      x: 2900, y: 440, w: 190, h: 190,
      part: 'Omron E2E-X8MB212-M1 (M12, PNP NC, proposal)', source: 'in the rotary housing', state: 'planned',
      pins: [
        { id: 'BN', side: 'l', at: 90, label: 'BN +' },
        { id: 'BU', side: 'l', at: 115, label: 'BU M' },
        { id: 'BK', side: 'l', at: 140, label: 'BK signal' }
      ]
    },
    {
      id: 'TB3', name: 'Camera supply', type: 'dummy battery for the camera with its built-in converter, fed with 12 V', group: 'supply', location: 'outside',
      x: 2900, y: 1180, w: 190, h: 140,
      part: 'K&F Concept KF28.0151 (D-Tap to NP-FZ100), as in lh-poc', source: 'in the camera tower, in the battery bay of the camera; 12 V from -KF2 X10', state: 'planned',
      pins: [
        { id: 'IN', side: 'l', at: 90, label: '12 V in', kind: 'conn' },
        { id: 'OUT', side: 'r', at: 90, label: 'camera out', kind: 'conn' }
      ]
    },
    {
      id: 'BR1', name: 'Camera', type: 'Sony a9 III with the FE 600 mm F4 GM and the 1.4x teleconverter, supplied by LH; one per unit drawn', group: 'field', location: 'outside',
      x: 3120, y: 1180, w: 190, h: 165,
      part: 'Sony a9 III, LH supplied (count per unit to confirm)', source: 'in the camera tower behind the protective window', state: 'planned',
      pins: [
        { id: 'PWR', side: 'l', at: 90, label: 'power', kind: 'conn' },
        { id: 'DATA', side: 'l', at: 115, label: 'images', kind: 'conn' }
      ]
    },
    {
      id: 'GQ1', name: 'Booster fan', type: 'booster fan in the box at the hose stub: carries the cold air into the camera tower and keeps the tower at overpressure; one 24 V 4-wire fan with PWM and tach (user 2026-12-12: one fan, from EU stock)', group: 'cooling',
      x: 2900, y: 1380, w: 190, h: 140,
      part: 'ebm-papst 4114 N/2H8PU (S-Force, the IP54 variant of 4114 N/2H8P; user 2026-12-14: a bigger fan for the loop sized for 120 m3/h, fixed): 119 x 119 x 38 mm, four M4 holes on 104.8 mm, 0.43 kg, 24 V (16-30 V); at full speed 11 000 1/min, 130 W / 5.5 A in free air and 147.5 W / 6.1 A at its best efficiency point, 565 m3/h free, 1340 Pa shut-off (data sheet 4114 N/2H8P of 2014-08-13); at about 72 % speed for 120 m3/h about 45 W (1.9 A); a 470 uF capacitor across its supply leads; ball bearings, -20 to +75 C, L10 55 000 h at 40 C. Price and stock: onlinecomponents.com about 150 EUR, Buerklin 90B1652 about 196 EUR incl. VAT, Sierra IC 217 in stock (quote); soft start without a current peak; the sheet of the 2H8PU itself and its EMC data to ask ebm-papst', source: '-KF2 X21 (rev 0.4: a 24 V fan header on a branch of its own, F08 T8A; PWM at 2 kHz into the fan\'s open-collector input (1-20 kHz), pulled up to 5 V inside the fan: 500 1/min at the lowest duty to 11 000 1/min at 100 %, full speed when the lead breaks; tach open collector, 3 pulses per revolution, pull-up on the board); its suction duct mouth faces the climate unit cold outlet with an open gap, so the unit fan blows freely into the box (user 2026-11-23)', state: 'planned',
      pins: [
        { id: 'PWR', side: 'l', at: 90, label: 'fan lead (PWM, tach)', kind: 'conn' }
      ]
    }
  ],

  // Single wires inside the box. No length: no conductor is routed yet.
  wires: [
    { id: '1', sheet: '2', kind: 'ac', from: 'XD1.Lo', to: 'QB1.1', fn: 'L to the main switch', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '2', sheet: '2', kind: 'ac', from: 'XD1.No', to: 'QB1.3', fn: 'N to the main switch', mm2: 2.5, color: 'BU', status: 'to verify' },
    { id: '3', sheet: '2', kind: 'ac', from: 'QB1.2', to: 'FA1.L', fn: 'L to the SPD', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '4', sheet: '2', kind: 'ac', from: 'QB1.4', to: 'FA1.N', fn: 'N to the SPD', mm2: 2.5, color: 'BU', status: 'to verify' },
    { id: '5', sheet: '2', kind: 'pe', from: 'FA1.PE', to: 'XE1.p1', fn: 'PE of the SPD', mm2: 4, color: 'GNYE', status: 'to verify' },
    { id: '79', sheet: '2', kind: 'ac', from: 'QB1.2', to: 'RF1.L', fn: 'L to the mains EMC filter (unfiltered)', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '80', sheet: '2', kind: 'ac', from: 'QB1.4', to: 'RF1.N', fn: 'N to the mains EMC filter (unfiltered)', mm2: 2.5, color: 'BU', status: 'to verify' },
    { id: '81', sheet: '2', kind: 'pe', from: 'XE1.p10', to: 'RF1.PE', fn: 'PE of the mains EMC filter', mm2: 2.5, color: 'GNYE', status: 'to verify' },
    { id: '6', sheet: '2', kind: 'ac', from: 'RF1.Lo', to: 'PG1.Lin', fn: 'L from the EMC filter to the energy meter', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '7', sheet: '2', kind: 'ac', from: 'QB1.4', to: 'PG1.N', fn: 'N to the energy meter', mm2: 2.5, color: 'BU', status: 'to verify' },
    { id: '8', sheet: '2', kind: 'ac', from: 'PG1.Lout', to: 'FB1.1', fn: 'L to the RCCB', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '9', sheet: '2', kind: 'ac', from: 'RF1.No', to: 'FB1.N', fn: 'N from the EMC filter to the RCCB', mm2: 2.5, color: 'BU', status: 'to verify' },
    { id: '10', sheet: '2', kind: 'ac', from: 'FB1.2', to: 'FC1.1', fn: 'L to the MCBs', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '11', sheet: '2', kind: 'ac', from: 'FC1.1', to: 'FC2.1', fn: 'L bridge FC1 to FC2', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '12', sheet: '2', kind: 'ac', from: 'FC2.1', to: 'FC3.1', fn: 'L bridge FC2 to FC3', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '13', sheet: '2', kind: 'ac', from: 'FC3.1', to: 'FC4.1', fn: 'L bridge FC3 to FC4', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '14', sheet: '2', kind: 'ac', from: 'FC4.1', to: 'FC5.1', fn: 'L bridge FC4 to FC5', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '15', sheet: '2', kind: 'ac', from: 'FC5.1', to: 'FC6.1', fn: 'L bridge FC5 to FC6', mm2: 2.5, color: 'BN', status: 'to verify' },
    { id: '16', sheet: '2', kind: 'ac', from: 'FB1.N2', to: 'XD9.N1', fn: 'N to the N distribution', mm2: 2.5, color: 'BU', status: 'to verify' },
    { id: '17', sheet: '2', kind: 'pe', from: 'XD1.PEo', to: 'XE1.p2', fn: 'PE from the supply', mm2: 4, color: 'GNYE', status: 'to verify' },
    { id: '18', sheet: '2', kind: 'ac', from: 'FC1.2', to: 'QA1.1', fn: 'L servo drive to the contactor', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '19', sheet: '2', kind: 'ac', from: 'XD9.N2', to: 'QA1.3', fn: 'N servo drive to the contactor', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '62', sheet: '2', kind: 'ac', from: 'QA1.2', to: 'TA1.L1', fn: 'L servo drive after the contactor', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '96', sheet: '2', kind: 'ac', from: 'QA1.2', to: 'TA1.L1C', fn: 'L control supply of the drive, off together with L1', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '63', sheet: '2', kind: 'ac', from: 'QA1.4', to: 'TA1.L2', fn: 'N servo drive after the contactor', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '97', sheet: '2', kind: 'ac', from: 'QA1.4', to: 'TA1.L2C', fn: 'N control supply of the drive, off together with L2', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '20', sheet: '2', kind: 'pe', from: 'XE1.p3', to: 'TA1.PE', fn: 'PE servo drive', mm2: 2.5, color: 'GNYE', status: 'to verify' },
    { id: '21', sheet: '2', kind: 'ac', from: 'FC2.2', to: 'TB1.L', fn: 'L 24 V supply', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '22', sheet: '2', kind: 'ac', from: 'XD9.N3', to: 'TB1.N', fn: 'N 24 V supply', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '23', sheet: '2', kind: 'pe', from: 'XE1.p4', to: 'TB1.PE', fn: 'PE 24 V supply', mm2: 1.5, color: 'GNYE', status: 'to verify' },
    { id: '72', sheet: '2', kind: 'ac', from: 'FC3.2', to: 'TB2.L', fn: 'L 12 V supply', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '73', sheet: '2', kind: 'ac', from: 'XD9.N4', to: 'TB2.N', fn: 'N 12 V supply', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '74', sheet: '2', kind: 'pe', from: 'XE1.p5', to: 'TB2.PE', fn: 'PE 12 V supply', mm2: 1.5, color: 'GNYE', status: 'to verify' },
    { id: '27', sheet: '2', kind: 'ac', from: 'FC4.2', to: 'QA2.1', fn: 'L climate unit to its contactor', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '28', sheet: '2', kind: 'ac', from: 'XD9.N5', to: 'QA2.3', fn: 'N climate unit to its contactor', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '29', sheet: '2', kind: 'pe', from: 'XE1.p6', to: 'XD2.PE1', fn: 'PE climate unit', mm2: 1.5, color: 'GNYE', status: 'to verify' },
    { id: '30', sheet: '2', kind: 'ac', from: 'FC5.2', to: 'XD2.L2', fn: 'L heater', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '31', sheet: '2', kind: 'ac', from: 'XD9.N6', to: 'XD2.N2', fn: 'N heater', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '32', sheet: '2', kind: 'pe', from: 'XE1.p7', to: 'XD2.PE2', fn: 'PE heater', mm2: 1.5, color: 'GNYE', status: 'to verify' },
    { id: '33', sheet: '3', kind: 'dc', from: 'TB1.VP', to: 'KF2.VP24', fn: 'L+ 24 V to the control board X01.1', mm2: 1.5, color: 'RD', status: 'to verify' },
    { id: '68', sheet: '3', kind: 'dc', from: 'TB1.VP', to: 'KF2.VP24B', fn: 'L+ 24 V to the control board X01.2 (second contact of the pole)', mm2: 1.5, color: 'RD', status: 'to verify' },
    { id: '34', sheet: '3', kind: 'dc', from: 'TB1.VM', to: 'KF2.VM24', fn: 'M 24 V to the control board X01.3', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '69', sheet: '3', kind: 'dc', from: 'TB1.VM', to: 'KF2.VM24B', fn: 'M 24 V to the control board X01.4 (second contact of the pole)', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '75', sheet: '3', kind: 'dc', from: 'TB2.VP', to: 'KF2.VP12', fn: 'L+ 12 V to the control board X02.1 (about 6 A peak)', mm2: 1.5, color: 'WH', status: 'to verify' },
    { id: '76', sheet: '3', kind: 'dc', from: 'TB2.VM', to: 'KF2.VM12', fn: 'M 12 V to the control board X02.2, joined with the 24 V M on the board', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '77', sheet: '2', kind: 'pe', from: 'XE1.p9', to: 'XE2.stud', fn: 'PE bar to the earth stud at the conduit entry', mm2: 2.5, color: 'GNYE', status: 'to verify' },
    { id: '78', sheet: '6', kind: 'pe', from: 'XE2.stud', to: 'XE3.stud', fn: 'Equipotential bonding of the box body and the tower frame (H07V-K 6 mm2)', mm2: 6, color: 'GNYE', status: 'to verify', note: 'Runs in the conduit beside the braid sleeve of the tower cables; length open.' },
    { id: '37', sheet: '3', kind: 'dc', from: 'TB1.VP', to: 'XD3.IN7', fn: 'L+ 24 V to the fuse terminal FC7 (T1A: STO through the emergency stop, contactor coils)', mm2: 1.5, color: 'RD', status: 'to verify' },
    { id: '91', sheet: '3', kind: 'dc', from: 'XD3.IN7', to: 'XD3.IN8', fn: 'L+ bridge to the fuse terminal FC8 (T0.5A: limit switches)', mm2: 1.5, color: 'RD', status: 'to verify' },
    { id: '92', sheet: '3', kind: 'dc', from: 'XD3.FC7', to: 'XD3.P1', fn: 'L+ S1 after FC7', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '38', sheet: '3', kind: 'dc', from: 'TB1.VM', to: 'XD3.M1', fn: 'M 24 V to the M terminals', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '70', sheet: '3', kind: 'dc', from: 'XD3.FC8', to: 'XD3.P7', fn: 'L+ S2 after FC8', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '39', sheet: '3', kind: 'pe', from: 'XD3.M2', to: 'XE1.p8', fn: 'M of both supplies (joined on -KF2) earthed at one point (PELV)', mm2: 1.5, color: 'GNYE', status: 'to verify' },
    { id: '44', sheet: '4', kind: 'ctl', from: 'XD3.P3', to: 'SF1.21', fn: 'L+ S1 to the emergency stop contact 21', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '84', sheet: '4', kind: 'ctl', from: 'SF1.22', to: 'TA1.STO2', fn: 'STO2 (SF2+) from the emergency stop contact 22', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '85', sheet: '2', kind: 'ac', from: 'FT1.2', to: 'EB3.L', fn: 'L cabinet heater after the overheat thermostat', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '86', sheet: '2', kind: 'ac', from: 'QA2.2', to: 'XD2.L1', fn: 'L climate unit after the contactor', mm2: 1.5, color: 'BN', status: 'to verify' },
    { id: '87', sheet: '2', kind: 'ac', from: 'QA2.4', to: 'XD2.N1', fn: 'N climate unit after the contactor', mm2: 1.5, color: 'BU', status: 'to verify' },
    { id: '88', sheet: '3', kind: 'ctl', from: 'XD3.P2', to: 'FT2.1', fn: 'L+ S1 to the overheat thermostat of the climate unit', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '89', sheet: '3', kind: 'ctl', from: 'FT2.2', to: 'KF2.X18', fn: 'climate unit contactor coil + from the overheat thermostat to X18.3 (relay K2)', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '95', sheet: '3', kind: 'ctl', from: 'KF2.X18', to: 'QA2.A1', fn: 'climate unit contactor coil + from X18.4 (NC contact of relay K2)', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '90', sheet: '3', kind: 'ctl', from: 'QA2.A2', to: 'XD3.M4', fn: 'climate unit contactor coil M', mm2: 0.75, color: 'BU', status: 'to verify' },
    { id: '48', sheet: '4', kind: 'ctl', from: 'XD3.M3', to: 'TA1.COM', fn: 'STO 0 V', mm2: 0.75, color: 'BU', status: 'to verify' },
    { id: '55', sheet: '4', kind: 'ctl', from: 'XD3.P5', to: 'XD5.P1', fn: 'L+ limit switch 1', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '56', sheet: '4', kind: 'ctl', from: 'XD5.P1', to: 'XD5.P2', fn: 'L+ bridge to limit switch 2', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '57', sheet: '4', kind: 'ctl', from: 'XD3.M6', to: 'XD5.M1', fn: 'M limit switch 1', mm2: 0.75, color: 'BU', status: 'to verify' },
    { id: '58', sheet: '4', kind: 'ctl', from: 'XD5.M1', to: 'XD5.M2', fn: 'M bridge to limit switch 2', mm2: 0.75, color: 'BU', status: 'to verify' },
    { id: '64', sheet: '4', kind: 'ctl', from: 'SF1.21', to: 'SF1.11', fn: 'L+ S1 bridge to the emergency stop contact 11', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '82', sheet: '4', kind: 'ctl', from: 'SF1.12', to: 'TA1.STO1', fn: 'STO1 (SF1+) from the emergency stop contact 12', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '93', sheet: '3', kind: 'ctl', from: 'XD3.P4', to: 'KF2.X18', fn: 'drive contactor coil + from S1 to X18.1 (relay K1)', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '94', sheet: '3', kind: 'ctl', from: 'KF2.X18', to: 'QA1.A1', fn: 'drive contactor coil + from X18.2 (NC contact of relay K1)', mm2: 0.75, color: 'RD', status: 'to verify' },
    { id: '65', sheet: '3', kind: 'ctl', from: 'QA1.A2', to: 'XD3.M8', fn: 'drive contactor coil M', mm2: 0.75, color: 'BU', status: 'to verify' }
  ],

  // Cables; the ones between the box and the rotary housing run in a cable loop for the 180
  // degree pan (no slip ring). No length: the enclosure and the housing are not laid out yet.
  cables: [
    {
      id: 'WD1', name: 'Supply cable', spec: 'fixed installation cable 3G2.5 (type and size open)', mode: 'cores', sheet: '2',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'From the site supply through a cable gland; supplied and laid by the site (open).',
      cores: [
        { core: 'L', fn: 'L', from: 'XD0.L', to: 'XD1.L', mm2: 2.5, color: 'BN', kind: 'ac', sheet: '2' },
        { core: 'N', fn: 'N', from: 'XD0.N', to: 'XD1.N', mm2: 2.5, color: 'BU', kind: 'ac', sheet: '2' },
        { core: 'PE', fn: 'PE', from: 'XD0.PE', to: 'XD1.PE', mm2: 2.5, color: 'GNYE', kind: 'pe', sheet: '2' }
      ]
    },
    {
      id: 'WD5', name: 'Climate unit supply cable', spec: '3G1.5 (type open)', mode: 'cores', sheet: '2',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'To the climate unit on the box.',
      cores: [
        { core: 'L', fn: 'L climate unit', from: 'XD2.L1o', to: 'EC1.L', mm2: 1.5, color: 'BN', kind: 'ac', sheet: '2' },
        { core: 'N', fn: 'N climate unit', from: 'XD2.N1o', to: 'EC1.N', mm2: 1.5, color: 'BU', kind: 'ac', sheet: '2' },
        { core: 'PE', fn: 'PE climate unit', from: 'XD2.PE1o', to: 'EC1.PE', mm2: 1.5, color: 'GNYE', kind: 'pe', sheet: '2' }
      ]
    },
    {
      id: 'WD6', name: 'Heater supply cable', spec: '3G1.5 (type open)', mode: 'cores', sheet: '2',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Only with the optional heater.',
      cores: [
        { core: 'L', fn: 'L heater', from: 'XD2.L2o', to: 'EB1.L', mm2: 1.5, color: 'BN', kind: 'ac', sheet: '2' },
        { core: 'N', fn: 'N heater', from: 'XD2.N2o', to: 'EB1.N', mm2: 1.5, color: 'BU', kind: 'ac', sheet: '2' },
        { core: 'PE', fn: 'PE heater', from: 'XD2.PE2o', to: 'EB1.PE', mm2: 1.5, color: 'GNYE', kind: 'pe', sheet: '2' }
      ]
    },
    {
      id: 'WD12', name: 'Cabinet heater cable', spec: 'H05VV-F 2 x 1.5 mm2 (type open); the heater is protection class II, so no PE core', mode: 'cores', sheet: '2',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Inside the box, from -FC6 and -XD9 through duct D6 down to the heater bracket on the floor: the line core ends on the overheat thermostat -FT1 beside the heater, wire 85 goes on to the heater, the N core straight to it; 230 V, so it stays out of the signal ducts. 1.5 mm2 under the 6 A MCB.',
      cores: [
        { core: 'L', fn: 'L cabinet heater, to the overheat thermostat', from: 'FC6.2', to: 'FT1.1', mm2: 1.5, color: 'BN', kind: 'ac', sheet: '2' },
        { core: 'N', fn: 'N cabinet heater', from: 'XD9.N7', to: 'EB3.N', mm2: 1.5, color: 'BU', kind: 'ac', sheet: '2' }
      ]
    },
    {
      id: 'WD2', name: 'Motor power cable', spec: 'Leadshine mounted motor cable for the ELM1 (IP67 motor connector, shielded, no brake cores)', mode: 'cores', sheet: '6',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: true,
      note: 'Interconnect between the box and the rotary housing through the conduit, outside the braid sleeve of the signal cables; the cable loop in the tower takes the travel; length open. Shield: 360 deg on a Phoenix SKS 8-D clamp on the bare plate under -TA1 and to the drive output PE; at the motor end 360 deg on the bonded tower frame next to the motor connector. Ferrite ring on U, V and W at the drive, 2-4 turns.',
      cores: [
        { core: 'U', fn: 'motor U', from: 'TA1.U', to: 'MA1.U', mm2: 0.75, color: 'CORE', kind: 'ac', sheet: '6' },
        { core: 'V', fn: 'motor V', from: 'TA1.V', to: 'MA1.V', mm2: 0.75, color: 'CORE', kind: 'ac', sheet: '6' },
        { core: 'W', fn: 'motor W', from: 'TA1.W', to: 'MA1.W', mm2: 0.75, color: 'CORE', kind: 'ac', sheet: '6' },
        { core: 'PE', fn: 'motor PE', from: 'TA1.PEM', to: 'MA1.PE', mm2: 0.75, color: 'CORE', kind: 'pe', sheet: '6' }
      ]
    },
    {
      id: 'WG1', name: 'Encoder cable', spec: 'Leadshine mounted encoder cable for the ELM1 (IP67 motor connector, shielded)', mode: 'bundle', sheet: '6', from: 'TA1.CN2', to: 'MA1.ENC',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: true,
      note: 'Interconnect between the box and the rotary housing through the conduit, inside the braid sleeve; the cable loop in the tower takes the travel; at most 20 m, its shield earthed at both ends (EL8 manual 2.17); length open. Shield on the CN2 connector housing, 360 deg on a Phoenix SKS 8-D clamp on the bare plate under -TA1, and at the motor end on the bonded tower frame.'
    },
    {
      id: 'WG2', name: 'Drive I/O cable', spec: 'EL8 CN1 I/O cable with flying leads, at most 3 m', mode: 'cores', sheet: '4',
      sold: 'm', status: 'to verify', state: 'planned', shielded: true,
      note: 'Inside the box.',
      cores: [
        { core: 'DI1', fn: 'DI1 limit switch 1', from: 'TA1.CN1', to: 'XD5.S1', mm2: 0.14, color: 'CORE', kind: 'ctl', sheet: '4' },
        { core: 'DI2', fn: 'DI2 limit switch 2', from: 'TA1.CN1', to: 'XD5.S2', mm2: 0.14, color: 'CORE', kind: 'ctl', sheet: '4' }
      ]
    },
    {
      id: 'WG7', name: 'Limit switch 1 cable', spec: '3-core sensor cable', mode: 'cores', sheet: '6',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: false,
      note: 'Interconnect between the box and the rotary housing: the 180 degree pan needs a cable loop, not a slip ring; length open.',
      cores: [
        { core: 'BN', fn: 'L+', from: 'XD5.P1', to: 'BG1.BN', mm2: 0.25, color: 'BN', kind: 'ctl', sheet: '6' },
        { core: 'BU', fn: 'M', from: 'XD5.M1', to: 'BG1.BU', mm2: 0.25, color: 'BU', kind: 'ctl', sheet: '6' },
        { core: 'BK', fn: 'signal', from: 'XD5.S1', to: 'BG1.BK', mm2: 0.25, color: 'BK', kind: 'ctl', sheet: '6' }
      ]
    },
    {
      id: 'WG8', name: 'Limit switch 2 cable', spec: '3-core sensor cable', mode: 'cores', sheet: '6',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: false,
      note: 'Interconnect between the box and the rotary housing: the 180 degree pan needs a cable loop, not a slip ring; length open.',
      cores: [
        { core: 'BN', fn: 'L+', from: 'XD5.P2', to: 'BG2.BN', mm2: 0.25, color: 'BN', kind: 'ctl', sheet: '6' },
        { core: 'BU', fn: 'M', from: 'XD5.M2', to: 'BG2.BU', mm2: 0.25, color: 'BU', kind: 'ctl', sheet: '6' },
        { core: 'BK', fn: 'signal', from: 'XD5.S2', to: 'BG2.BK', mm2: 0.25, color: 'BK', kind: 'ctl', sheet: '6' }
      ]
    },
    {
      id: 'WD3', name: 'Camera supply cable', spec: '2-core 12 V cable with a Kefa KF2EDGKM-3.81-2P plug (LCSC C441118) for -KF2 X10 (1 +12 V, 2 GND); 0.75 mm2 (kf2-board.json B14)', mode: 'bundle', sheet: '6', from: 'KF2.X10', to: 'TB3.IN',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Through the conduit to the rotary housing, plugged straight onto the -KF2 header (no M12 socket at the box wall, user 2026-11-23); switched output, fuse F14 T3.15A on the board; the cable loop in the tower takes the travel; length open.'
    },
    {
      id: 'WD4', name: 'Camera power lead', spec: 'lead of the dummy battery -TB3 (part of it)', mode: 'bundle', sheet: '6', from: 'TB3.OUT', to: 'BR1.PWR',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: false,
      note: 'In the camera tower.'
    },
    {
      id: 'WG9', name: 'Camera image cable', spec: 'USB-C to USB-C, 5 Gbit/s, 4.6 m, right-angle plug at the camera (Tether Tools CUC15RT-BLK), one piece from -KF5 to the camera', mode: 'bundle', sheet: '6', from: 'BR1.DATA', to: 'KF5.CAM',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: false,
      note: 'Interconnect between the box and the rotary housing: the 180 degree pan needs a cable loop, not a slip ring; length open.'
    },
    {
      id: 'WG3', name: 'Booster fan cable', spec: 'the four leads of the fan (310 mm, bare ends: supply AWG 20, PWM and tach AWG 22; colours to read on the fan: red +24 V, blue GND, violet PWM, white tach on the S-Force) joined to an extension of about 0.8 m in LiYY 4 x 0.75 mm2 with insulated heat-shrink butt splices (22-16 AWG), staggered, with one sleeve over the four; at the splices a 470 uF 35 V electrolytic (NCC EKY-350ETD471MJ20S, 10 x 20 mm, LCSC C410326) across +24 V and GND, as the fan data sheet asks, in its own heat-shrink; the extension into the Kefa KF2EDGKM-3.81-4P plug (LCSC C441120) of the -KF2 X21 header (rev 0.4: 1 GND, 2 +24 V, 3 tach, 4 PWM)', mode: 'bundle', sheet: '7', from: 'KF2.X21', to: 'GQ1.PWR',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: false,
      note: 'Inside the box, from the booster at the hose stub up V3 to -KF2 (X21 on its right edge, rev 0.4): the 310 mm leads do not reach, hence the extension; a cable tie next to the splices takes the strain. Keep the tach lead away from the supply leads. The 0.75 mm2 extension and the AWG 20 leads drop about 0.35 V at the 6.1 A of full speed. F08 on -KF2 is T8A since 2026-12-23: 1.0 mm2 is proposed for the extension (open).'
    },
    {
      id: 'WD13', name: 'Dehumidifier cable', spec: '2-core 24 V cable 0.75 mm2 with a Kefa KF2EDGKM-5.08-2P plug (LCSC C441138) for -KF2 X16 (1 +24 V, 2 GND) and the plug-in terminal supplied with the MSE 20', mode: 'bundle', sheet: '7', from: 'KF2.X16', to: 'EC2.PWR',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Inside the box, from the bottom edge of -KF2 through V2 and forward along the left lining to -EC2; switched output, fuse F11 T2A on the board. Check the polarity before the first start: the unit is destroyed by a wrong one.'
    },
    {
      id: 'WG42', name: 'CAN cable, box', spec: 'LAPP UNITRONIC BUS DN THIN FD P (2170345), a piece of the -WG40 cable, with a Kefa KF2EDGKM-3.81-5P plug (LCSC C441121) at each end: 1 +24 V, 2 GND, 3 CAN_L, 4 CAN_H, 5 shield', mode: 'bundle', sheet: '7', from: 'KF2.X49', to: 'KF8.CAN',
      sold: 'm', status: 'to verify', state: 'planned', shielded: true,
      note: 'Inside the box. PTC F05 0.5 A on -KF2 for the three sensor boards; the board can switch the 24 V off and on to restart them. Shield on X49.5, bonded to the mounting plate at the standoff H3. Length open: the place of -KF8 is not drawn.'
    },
    {
      id: 'WG40', name: 'CAN cable to the tower', spec: 'LAPP UNITRONIC BUS DN THIN FD P (2170345): one pair AWG 24 for CAN, one pair AWG 22 for the 24 V, shielded, PUR, for drag chains, 6.9 mm; straight onto the boards with a Kefa KF2EDGKM-3.81-5P plug (LCSC C441121) at each end (1 +24 V, 2 GND, 3 CAN_L, 4 CAN_H, 5 shield), ferrules on the cores; no M12 connectors', mode: 'bundle', sheet: '6', from: 'KF8.CANo', to: 'KF6.CAN',
      sold: 'm', status: 'to verify', state: 'planned', shielded: true,
      note: 'From -KF8 through the conduit inside the braid sleeve to the tower body. The shield is joined through on the boards. Length open.'
    },
    {
      id: 'WG41', name: 'CAN cable to the tower head', spec: 'the same cable as -WG40, with a Kefa KF2EDGKM-3.81-5P plug (LCSC C441121) at each end', mode: 'bundle', sheet: '6', from: 'KF6.CANo', to: 'KF7.CAN',
      sold: 'm', status: 'to verify', state: 'planned', shielded: true,
      note: 'Through the cable loop to the rotating head, the end of the bus. Its bending life at the radius of the loop is to confirm (DECISIONS tower-can-bus).'
    },
    {
      id: 'WG30', name: 'NTC3 lead, motor / gearbox', spec: '2-core NTC lead of the sensor to -KF6 X3.1/2, Kefa KF2EDGKM-3.81-6P plug (LCSC C441122); ferrules', mode: 'bundle', sheet: '6', from: 'KF6.NTC', to: 'BT8.T',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Short lead inside the tower.'
    },
    {
      id: 'WG31', name: 'NTC4 lead, camera body', spec: '2-core NTC lead of the sensor to -KF7 X3.1/2, Kefa KF2EDGKM-3.81-6P plug (LCSC C441122) shared by the three; ferrules', mode: 'bundle', sheet: '6', from: 'KF7.NTC', to: 'BT9.T',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Short lead inside the tower, on the rotating part.'
    },
    {
      id: 'WG32', name: 'NTC5 lead, inner window pane', spec: '2-core NTC lead of the sensor to -KF7 X3.3/4, Kefa KF2EDGKM-3.81-6P plug (LCSC C441122) shared by the three; ferrules', mode: 'bundle', sheet: '6', from: 'KF7.NTC', to: 'BT10.T',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Short lead inside the tower, on the rotating part.'
    },
    {
      id: 'WG33', name: 'NTC6 lead, sun-exposed surface (optional)', spec: '2-core NTC lead of the sensor to -KF7 X3.5/6, Kefa KF2EDGKM-3.81-6P plug (LCSC C441122) shared by the three; ferrules', mode: 'bundle', sheet: '6', from: 'KF7.NTC', to: 'BT11.T',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Only if NTC6 is fitted (open). Short lead inside the tower, on the rotating part.'
    },
    {
      id: 'WG28', name: 'NTC1 lead, box hot zone', spec: '2-core NTC lead to -KF8 X3.1/2, Kefa KF2EDGKM-3.81-6P plug (LCSC C441122) shared with NTC2; core size open (NTC leads are mostly 0.14-0.25 mm2: ferrules)', mode: 'bundle', sheet: '7', from: 'KF8.NTC', to: 'BT6.T',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Inside the box.'
    },
    {
      id: 'WG29', name: 'NTC2 lead, climate unit cold outlet', spec: '2-core NTC lead to -KF8 X3.3/4, Kefa KF2EDGKM-3.81-6P plug (LCSC C441122) shared with NTC1; core size open (NTC leads are mostly 0.14-0.25 mm2: ferrules)', mode: 'bundle', sheet: '7', from: 'KF8.NTC', to: 'BT7.T',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Inside the box, to the cold air at the climate unit outlet.'
    },
    {
      id: 'WG35', name: 'Energy meter Modbus cable', spec: 'Lapp UNITRONIC BUS LD 2 x 2 x 0.22 mm2, shielded twisted pairs: pair 1 A/B, pair 2 common and a spare; Kefa KF2EDGKM-3.81-5P plug (LCSC C441121) for -KF2 X42; ferrules on the 0.22 mm2 cores and on the shield pigtail', mode: 'cores', sheet: '5',
      sold: 'm', status: 'to verify', state: 'planned', shielded: true,
      note: 'Inside the box from -KF2 X42 to -PG1, in the signal ducts. Shield on X42.5 only: on the board X42.5 is bonded to the mounting plate through the H5 standoff and to M through 4.7 nF 1 kV parallel to 1M; at -PG1 it is joined to the shield of -WG34 and insulated, not earthed. X42.1 (+24 V sensor supply) stays unused.',
      cores: [
        { core: 'A', fn: 'RS-485 bus 3 A (D0-), X42.3', from: 'KF2.X42', to: 'PG1.A', mm2: 0.22, color: 'CORE', kind: 'ctl', sheet: '5' },
        { core: 'B', fn: 'RS-485 bus 3 B (D1+), X42.4', from: 'KF2.X42', to: 'PG1.B', mm2: 0.22, color: 'CORE', kind: 'ctl', sheet: '5' },
        { core: 'GND', fn: 'RS-485 bus 3 common, X42.2', from: 'KF2.X42', to: 'PG1.GND', mm2: 0.22, color: 'CORE', kind: 'ctl', sheet: '5' }
      ]
    },
    {
      id: 'WG34', name: 'Climate unit Modbus cable', spec: 'Lapp UNITRONIC BUS LD 2 x 2 x 0.22 mm2 shielded, from the energy meter terminals to the 3-pole Modbus connector of -EC1; -KF2 bus 3 continues -PG1 to -EC1', mode: 'cores', sheet: '5',
      sold: 'm', status: 'to verify', state: 'planned', shielded: true,
      note: 'The board is at one end of bus 3, -EC1 at the other: -EC1 talks Modbus RTU at 19200 baud, 8 data bits, even parity, 1 stop bit, address 1 by default (Seifert RDTG2001), so -PG1 must use the same settings; its connector is A, GND, B; the bus termination at -EC1 is open. Shield joined to that of -WG35 at -PG1 (earthed only at -KF2 X42.5), open at -EC1; if the -EC1 connector sits outside the box, the cable passes the wall through an EMC gland.',
      cores: [
        { core: 'A', fn: 'RS-485 bus 3 A (D0-)', from: 'PG1.A', to: 'EC1.BUS', mm2: 0.22, color: 'CORE', kind: 'ctl', sheet: '5' },
        { core: 'B', fn: 'RS-485 bus 3 B (D1+)', from: 'PG1.B', to: 'EC1.BUS', mm2: 0.22, color: 'CORE', kind: 'ctl', sheet: '5' },
        { core: 'GND', fn: 'RS-485 bus 3 common', from: 'PG1.GND', to: 'EC1.BUS', mm2: 0.22, color: 'CORE', kind: 'ctl', sheet: '5' }
      ]
    },
    {
      id: 'WG14', name: 'Climate alarm cable', spec: '2-core signal cable with a Kefa KF2EDGKM-3.81-3P plug (LCSC C441119) for -KF2 X30 (1 +24 V DI supply, 2 DI1); 0.5 mm2 proposed (size open)', mode: 'bundle', sheet: '5', from: 'EC1.ALM', to: 'KF2.X30',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'DI1 expects the contact closed in normal operation (wire break = alarm): the unit signal connector P2 (common) and P3, closed with no alarm and while the unit is off, open on an alarm (30 V DC 2 A); P2 and P3 stay shorted for the first 5 s after power-up.'
    },
    {
      id: 'WG15', name: 'Box door signal cable', spec: '2-core signal cable with a Kefa KF2EDGKM-3.81-3P plug (LCSC C441119) for -KF2 X31 (1 +24 V DI supply, 2 DI2); 0.5 mm2 proposed (size open)', mode: 'bundle', sheet: '5', from: 'BG3.SIG', to: 'KF2.X31',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'NC contact of the door switch: closed = door closed.'
    },
    {
      id: 'WG16', name: 'Water leak sensor cable', spec: '3-core cable with a Kefa KF2EDGKM-3.81-3P plug (LCSC C441119) for -KF2 X32 (1 +24 V sensor supply, 2 DI3, 3 M); 0.5 mm2 proposed (size open)', mode: 'bundle', sheet: '5', from: 'BL1.SIG', to: 'KF2.X32',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'NC output: closed = dry.'
    },
    {
      id: 'WG27', name: 'PC reset cable', spec: '3-core harness, about 60 mm: JST XHP-3 at -KF2 J4, 6-pin CATCH 1204-700-06SMR mate at the PC CN17 front panel header (J4.1 reset to CN17.2, J4.2 GND to CN17.1, J4.3 power button to CN17.4, reserved)', mode: 'bundle', sheet: '3', from: 'KF2.J4', to: 'KF1.RST',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Inside the box, from J4 at the top left of -KF2 to CN17 of the upside-down PC. The MCU pulses the reset (transistor Q24 to GND) when the PC heartbeat stops; when that does not help it takes the 12 V of the PC off and on (X14). The CN17 plug type is open.'
    },
    {
      id: 'WD7', name: 'PC supply cable', spec: '12 V DC lead, about 150 mm: Kefa KF2EDGKM-5.08-2P plug (LCSC C441138) at -KF2 X14, angled 5.5/2.5 mm locking DC plug at the PC CN20; 0.75 mm2 (kf2-board.json B13 and stack)', mode: 'bundle', sheet: '3', from: 'KF2.X14', to: 'KF1.PWR',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Switched output (U24), on after a reset of the board, fuse F13 T5A: the board can take the PC off its supply when a reset does not help. The PC starts when the power comes back only with its power jumper (JP1) in the AT position, to check on the PC: its manual contradicts itself on the default. Out of the -KF2 left edge (X14, below the notch) and up into the notch to the DC jack.'
    },
    {
      id: 'WD8', name: 'Image processing supply cable', spec: '24 V DC lead, Kefa KF2EDGKM-5.08-2P plug (LCSC C441138) at -KF2 X12 to the Phoenix connector of -KF5; 1.5 mm2 (kf2-board.json B03)', mode: 'bundle', sheet: '3', from: 'KF2.X12', to: 'KF5.PWR',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Switched output, on after a reset of the board, fuse F03 T5A. For a restart by its supply the Auto power on switch of -KF5 has to be on Enable.'
    },
    {
      id: 'WD9', name: 'Router supply cable', spec: '2-core 24 V DC lead, 0.75 mm2 proposed, from -KF2 X11.1/2 (Kefa KF2EDGKM-5.08-4P plug (LCSC C441140)) to pins 1 (power) and 2 (ground) of the RUTC50 4-pin power socket', mode: 'bundle', sheet: '5', from: 'KF2.X11', to: 'TF1.PWR',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Network output, switched, PTC F04 1.5 A on the board; X11.3/4 is a spare 24 V output on the same switch and fuse (silk ROUTER -TF1 / SPARE). Router socket pins 3 (digital input) and 4 (digital output) go to -KF2 X19 (-WG36).'
    },
    {
      id: 'WG36', name: 'Router signal cable', spec: '2 x 0.5 mm2 (H05V-K, type open) from -KF2 X19 (Kefa KF2EDGKM-3.81-2P plug (LCSC C441118)) to pins 3 and 4 of the RUTC50 4-pin power plug', mode: 'cores', sheet: '5',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Inside the box. X19.1 is an open drain to M with a 10k pull-up to +24V_NET, the router supply, on the board: closed = OK (low), open = alarm (high) while the board MCU is in reset or dead. X19.2 is pulled to M by the open collector output of the router: a short pulse restarts the PC, a long one everything in turn (firmware); the output is switched from the web page of the router, by a text message or by a call. A level that stays does nothing, because the state of the output while the router starts is not stated. Both work against the router ground on pin 2, which only the -WD9 ground core feeds.',
      cores: [
        { core: '1', fn: 'alarm of the board to the router (X19.1)', from: 'KF2.X19', to: 'TF1.DI', mm2: 0.5, color: 'CORE', kind: 'ctl', sheet: '5' },
        { core: '2', fn: 'restart request of the router (X19.2)', from: 'TF1.DO', to: 'KF2.X19', mm2: 0.5, color: 'CORE', kind: 'ctl', sheet: '5' }
      ]
    },
    {
      id: 'WG39', name: 'Signal lamp cable', spec: '4-core control cable 0.5 mm2, UV resistant (type open) from the drive I/O plug CN1 (DO1+..DO3+, the DO- to 0 V) to the signal lamps -PF2, -PF3, -PF4', mode: 'cores', sheet: '5',
      sold: 'm', status: 'to verify', state: 'planned', shielded: false,
      note: 'Out of the box through a gland of its own in the gland plate beside the antenna glands, then in one bundle with the antenna leads under the base frame, up the shaded gap behind the box and in under the shield roof to the lamps; the 0 V core is looped from lamp to lamp at their terminals. Length open.',
      cores: [
        { core: '1', fn: 'Red: fault', from: 'TA1.CN1', to: 'PF2.IN', mm2: 0.5, color: 'CORE', kind: 'ctl', sheet: '5' },
        { core: '2', fn: 'Amber: warning', from: 'TA1.CN1', to: 'PF3.IN', mm2: 0.5, color: 'CORE', kind: 'ctl', sheet: '5' },
        { core: '3', fn: 'Green: ready', from: 'TA1.CN1', to: 'PF4.IN', mm2: 0.5, color: 'CORE', kind: 'ctl', sheet: '5' },
        { core: '4', fn: '0 V (DO-), looped to -PF3 and -PF4', from: 'TA1.CN1', to: 'PF2.IN', mm2: 0.5, color: 'CORE', kind: 'ctl', sheet: '5' }
      ]
    },
    {
      id: 'WG20', name: 'EtherCAT cable', spec: 'Cat 6A S/FTP patch cable', mode: 'bundle', sheet: '5', from: 'KF1.LAN1', to: 'TA1.CN3',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: true
    },
    {
      id: 'WG21', name: 'Network cable, control PC', spec: 'Cat 6A S/FTP patch cable', mode: 'bundle', sheet: '5', from: 'KF1.LAN2', to: 'TF1.P2',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: true
    },
    {
      id: 'WG22', name: 'Network cable, image processing', spec: 'Cat 6A S/FTP patch cable', mode: 'bundle', sheet: '5', from: 'KF5.LAN1', to: 'TF1.P3',
      sold: 'factory', status: 'to verify', state: 'planned', shielded: true
    }
  ],

  // Open questions of the draft; the decisions and contract facts are in projects/lh-mvp/DECISIONS.md.
  openItems: [
    { topic: 'Enclosure', text: 'Schneider Spacial S3D NSYS3D8640P, 800 x 600 x 400 mm, IP66, mounting plate NSYMM86 (550 x 750), accepted by the user on 2026-11-23; its bottom 200 mm above ground on an own galvanised base frame (flood gap) with a cradle for the climate unit, and an own white aluminium sun shield. Parts are placed (placement layout); no conductor is routed yet, so there are no lengths or purchasing quantities. A breather in the box bottom replaces the M12 membrane vent (user 2026-11-23, air study fix): two STEGO DA 084 (08400.0-02-9002, M40, cut-out 40.5 mm, pack of 2, Farnell about 19.6 USD per pack, 466 in stock; RS UK about 11.2 GBP per pack for 08400.0-03), so the box keeps within a few Pa of the outside air. OPEN: the DA 084 is IP55 installed vertically and IP54 otherwise, so the box is no longer IP66 at that opening and falls below the IP65 design target of the contract; its free area and flow are not published (the study needs about 40 l/min at 5 Pa): measure or ask STEGO. No IP65 or IP66 breather was found that passes that flow (membrane vents pass a few l/min only at 70 mbar), so the IP55 DA 084 stays, to agree with LH. Box lining (user 2026-11-23), fire rated (user 2026-12-12): Kaiflex KKplus s1 self-adhesive closed-cell elastomeric foam (EN 13501-1 B-s1,d0: hardly flammable, little smoke, no burning drops), 19 mm on the side walls, top, bottom and door (about 1.5 m2 per box with offcuts), 10 mm on the back wall behind the plate and as rim strips on the door frame opening (about 0.6 m2); cut out wide round the climate unit openings with a flared edge, and the suction duct mouth 60 mm from the lining face. The air paths in the box (user 2026-12-12): the booster takes the box air through a cylindrical filter (Philips FY0611/30, D166 x 154 mm) on a printed adapter on its intake (no duct to the unit\'s outlet); the tower return comes from the foot over the conduit stub up the right lining in a D63 semi-rigid aluminium flex hose to the head under the box top; the fittings printed in PC/ABS FR V0 (black; drawn blue and red for the path), nothing insulated inside the box; aluminium foil covers the door lining in front of -EB3. Free zone (user 2026-12-12): no device stands within 100 mm of the left lining over the climate unit\'s openings (only flat wire ducts, the suction hood and the baffle); top row: -TF1 and -XD3, the drive -TA1 beside -KF5 (its plugs did not fit in the row below); middle row: -KF2 with -KF1 and the supplies -TB2, -TB1. The hose and the conduit run level to the tower at Y 580 and Y 470 (box 380 and 270 mm over its bottom). OPEN: no shop price for KKplus s1 was found: a quote from Kaimann or a distributor is needed.' },
    { topic: 'Climate unit', text: 'Seifert 570801201 (OC 5708-230V, R513A, 830 x 304 x 270 mm, 30 kg, IP56, heater 400 W inside) on the side wall facing away from the tower, its top 10 mm under the box top, hanging 40 mm below the box bottom on the cradle; the OC 8708YF (R1234yf) is not available before the end of the project (user 2026-12-10). Cut-outs and fixing holes from its drawing. OPEN: the quote and 2 units invoiced in 2026 with written confirmation that they were placed on the market in 2026 (no R513A unit under 12 kW may be placed on the market from 2027-01-01); -FC5 and -WD6 (the separate heater feed) are no longer needed: spare or drop; the bus termination at the unit.' },
    { topic: 'Airflow for the image processing computer', text: 'The iEP-6020E (Orin NX) is rated -25 to 50 C only with 0.5-0.8 m/s airflow: the box circulation must blow across it.' },
    { topic: 'Motion and cabinet control PC', text: 'UP Squared TWL (N150, ordered 2026-12-14): the GbE controllers are 2x Realtek RTL8111H (datasheet block diagram, not the manual); OPEN whether they suit the IO Builder EtherCAT master. GPIO logic level not stated, 3.3 V assumed until confirmed. Rated 0 to 60 C with 0.5 m/s airflow (-20 to 70 C with the active cooler): OPEN the airflow at its heatsink and a cold start below 0 C.' },
    { topic: 'Image processing computer', text: 'ASRock Industrial iEP-6020E: supplied by LH (user 2026-12-15), IO Builder mounts and powers it; power draw not stated. Its 5G SKU is no longer needed: the router -TF1 carries the 5G link.' },
    { topic: '5G router', text: 'Teltonika RUTC50 (-TF1), supplied by LH, mounted and powered by IO Builder; the separate Ethernet switch is gone (user 2026-11-23). -KF2 X11.1/2 feeds it at 24 V (4.61-15.68 W). Drawn upright at the left end of R2 under -KF1 (the antenna sockets down, Ethernet and power up, user 2026-11-25; layout study 2026-12-11), its outdoor antenna Poynting MIMO-4-4 V2 on the sun shield roof, its four leads through four M16 glands in the gland plate. Open: the DIN rail kit and where it sits on the router bottom (centred assumed; Teltonika PR5MEC00 or the compact PR5MEC11 list the RUTC50); whether LH wants GNSS (then the MIMO-4-14 V2 and a fifth gland); IP rating and operating temperature, which the Teltonika wiki does not state, against the box interior. The router digital input (socket pin 3) takes the -KF2 alarm X19.1, its digital output (pin 4) the restart request X19.2, on the two cores of -WG36. The input: reads a voltage (low 0-6 V, high from 8 V), and the 10k pull-up to +24V_NET on the board makes the open (alarm) state read high; pin 2 takes only the -WD9 ground. Remote restart by text message, call or web page needs the rules set in the router; its own data link has no spare beside it.' },
    { topic: 'Camera', text: 'Sony a9 III, supplied by LH; one per unit drawn, the count to confirm. Supply: the dummy battery -TB3 (K&F Concept KF28.0151) from -KF2 X10, 12 V; images over USB 5 Gbit/s to -KF5 (-WG9). -KF2 X13 is a free 12 V output, enough for a second camera.' },
    { topic: 'Servo drive', text: 'Leadshine EL8-EC400F with the motor ELM1H-0400MA60F, no brake (user 2026-12-08, 2026-12-15). Open: the 3D view and the plate still carry the A6 of lh-poc (the EL8 is 150 x 150 x 43 mm); the control supply L1C/L2C is on -QA1 with L1/L2 (2026-12-23), so a restart by the supply clears the drive completely, and an emergency stop leaves its EtherCAT link alive; the 24 V of the drive outputs DO1 to DO3 for the signal lamps -PF2 to -PF4 is not drawn; the manual recommends an isolated supply for the STO inputs.' },
    { topic: 'Drive contactor', text: '-QA1 (Finder 22.32.0.024.4320, as -QA2) takes L1/L2 and L1C/L2C off the drive for a restart from afar (user 2026-12-23), no safety function: coil from -XD3 S1 through relay K1 of -KF2 (X18.1/2, NC). Open: the inrush of the drive against the contactor rating; the off time (60 s proposed, the EL8 manual names the discharge time to read); two wires on the outgoing terminals of -QA1 (62 with 96, 63 with 97). The box layout still draws -QA1 35 mm wide (the 4-pole size of before); the narrower part leaves 17.5 mm free on R3.' },
    { topic: 'Remote restart', text: 'Each device can be restarted from afar in two steps, first by command, then by its supply (table on the Boards page, kf2-board.json board_tables). -KF2 does it on a command of the control PC, by itself for the PC and the router when they go silent, and on a request of the router (X19.2). What no remote step cures: a dead 24 V supply -TB1, a tripped breaker or RCCB, the router itself broken, no mobile network. To set on the devices: the power jumper JP1 of the PC on AT, the Auto power on switch of -KF5 on Enable, the output rules of the router. Firmware to write: pulses only, minimum off times, a limit on tries so that a faulty device does not restart for ever.' },
    { topic: 'Control board -KF2', text: 'Wired to rev 0.4 of kf2-board.json (270 x 152 mm on 9 x M4 x 20 mm standoffs, the PC upside down on it). No safety function on it and no output without a load except the marked spares (user 2026-12-23): the emergency stop with the STO, the contactor coils and the limit switches are fed from -TB1 over -XD3; the relays K1 and K2 only interrupt the coils of -QA1 and -QA2 for a restart. Open: X01 takes two wires per pole (33 and 68, 34 and 69, 1.5 mm2 drawn); their size against the XDR-480 limit current with no board fuse is open; -TB1 has two terminals per pole, so wires 37 and 38 to -XD3 share one with 68 and 69 (twin ferrule). J4 to the PC CN17: plug type and reset input level not stated by the UP manual. Plugs and headers: Cixi Kefa KF2EDGKM / KF2EDGRM 5.08 mm (up to 2.5 mm2) and 3.81 mm (up to 1.5 mm2; 0.14-0.34 mm2 with ferrules); their pads and approvals are to check before the routing. The thin cores need ferrules (-WG42 AWG 24 and 22, -WG35 0.22 mm2 and its shield pigtail); sizes still open: -WG14 to -WG16 (0.5 mm2 proposed), -WD9 (0.75 mm2 proposed). Glass fuses in F03 T5A, F08 T8A, F11 T2A, F13 T5A, F14 and F15 T3.15A; the other branches have resettable PTCs. Not wired: X11.3/4 spare switched 24 V, X13 spare 12 V, X20 and X22 places for two PC fans with speed control and tach, X33 spare DI4.' },
    { topic: 'Tower sensor boards', text: 'Three of the same own board SB1 (general purpose, boards/sb1, 90 x 56 mm, placed, not routed; address on a rotary switch: 1, 2, 3) on the CAN bus of -KF2 X49 (user 2026-12-23): -KF8 in the box (T/RH, -BT6, -BT7), -KF6 in the tower body (T/RH, the motor NTC -BT8), -KF7 in the rotating head (T/RH, -BT9, -BT10, optional -BT11), the end of the bus. Open: the places of the three boards (not drawn), a cover against dust and condensation that lets the air to the sensor; the bending life of the cable in the loop; which pressure sensors are fitted and on which board; the firmware.' },
    { topic: 'NTC points', text: 'NTC 10k: -BT6 (NTC1 box hot zone) and -BT7 (NTC2 cold outlet) on the sensor board -KF8; the tower NTCs -BT8 to -BT11 on -KF6 and -KF7. Sensors of the tower not chosen; is -BT11 fitted?' },
    { topic: 'Fans', text: '-GQ1 booster (X21): one ebm-papst 4114 N/2H8PU 24 V fan (IP54) (user 2026-12-14: a bigger fan for the loop sized for 120 m3/h; before it one 3214 J/2H4P), speed by PWM at 2 kHz (1-20 kHz allowed), about 72 % speed (about 45 W, 1.9 A) for the 120 m3/h of the study and headroom to about 1340 Pa at full speed (up to 147.5 W, 6.1 A). -KF2 rev 0.4 (placed, not routed): X21 on the right edge (Kefa KF2EDGRM-3.81-4P), B08 from +24V through F08 T8A in a Schurter 0031.8201 holder (6.1 A continuous; soft start without a current peak), no board pull-up on the PWM line (the fan pulls up inside), tach with 10k to 3V3_SYS, 3 pulses per revolution; the 24 V supply (480 W) covers the 282 W of every board load at its maximum. Speed by the firmware: the largest of the +50 Pa tower overpressure, the camera, tower and pane-dew needs; about 50 % in mild weather. No box fans: the layout study of 2026-12-11 (tools/boxgen, DECISIONS box-layout-study) gave a more even and cooler box without them, so -GQ2 and -GQ3 are gone; -KF2 keeps the places X20 and X22 for two 12 V PC fans with speed control and tach (user 2026-12-23). Rated -20 to +75 C. Live stock and price to confirm before ordering.' },
    { topic: 'Climate unit bus and alarm', text: '-EC1 is the far end of RS-485 bus 3 after -PG1 (cable -WG34): its Modbus terminal, address, baud rate, parity and termination are open; the bus 3 shield ends on X42 pin 5, which the board bonds to the mounting plate through the H5 standoff and to M through 4.7 nF 1 kV parallel to 1M. DI1 (X30) expects the -EC1 alarm contact closed in normal operation: confirm the contact and whether it is still wanted. The -BG3 signal contact must be NC for DI2 (closed = door closed).' },
    { topic: 'Safety chain', text: 'User 2026-11-23: no safety function beyond what the regulation requires; user 2026-12-23: none on the control board -KF2, which cannot be certified. The tower opens only with tools, after lockout at the main switch -QB1; no door interlock and no service mode with motion while the tower is open. The emergency stop -SF1 (Machinery Regulation Annex III 1.2.4.3) is the only safety device, fed from -TB1 over the fuse FC7 of -XD3, with no electronics or firmware of ours in its circuit: contact 11-12 opens STO1, contact 21-22 opens STO2 of the drive (stop category 0). DECIDED (user 2026-12-23): the STO of the EL8-EC400F is enough (TUEV SUED Z10 077217 0034: SIL 3, EN ISO 13849-1 Cat. 3, PL e); -QA1 is no longer part of the stop. The STO takes the torque away, not the voltage: work on the drive or the motor needs the main switch -QB1. The motor has no brake: after a stop the head coasts and can be turned by hand. The box door contact -BG3 is a plain intrusion signal on DI2. The level of the whole stop function also depends on the button and its wiring. To be confirmed by the risk assessment of the MVP (unfenced operation).' },
    { topic: 'Power supplies', text: '-TB2 Mean Well XDR-120E-12 (12 V 10 A) feeds -KF2 X02 (user 2026-11-23: 12 V off the board, as in lh-poc); X02 pinout 1 +12 V, 2 GND (kf2-board.json rev 0.3). Confirm the XDR-120E-12 temperature range against the -20 C design target, and that its overload current (constant current 10.5-13 A, 2.1-2.6 x the rating of F13 T5A) opens the board fuses in time. -TB1 is the XDR-480E-24 (user 2026-11-25; same housing as the XDR-480-24, -40 to +70 C); it was sized for the about 255 W peak with the 12 V made on the board, the board now needs about 172 W at the booster\'s design speed and 282 W with every load at its maximum, the -XD3 circuits about 6 W beside it: whether -TB1 stays in the 480 W class is open. -TB1 and -TB2 stand 5 mm apart; the XDR-480E datasheet recommends 15 mm next to a heat source when loaded permanently at full power.' },
    { topic: 'EMC', text: 'User 2026-11-23: take every EMC measure. Drawn: mains filter -RF1 (16 A) after -QB1/-FA1; shielded motor and encoder cables clamped 360 deg on the bare plate under the drive and at the motor; the tower signal cables (encoder, limit switches, camera supply and data, CAN) in one tinned copper braid sleeve inside the conduit, bonded 360 deg at the box wall (clamp beside the conduit stub) and at the tower stub; the motor cable runs outside that sleeve; a 6 mm2 bonding conductor (wire 78) from the earth stud -XE2 at the conduit entry to the tower frame -XE3; earth braids door-body, gland plate-body and mounting plate-body; the drive on the bare plate; shielded CAN and RS-485 cables with the shield at the box end only. The conduit enters at the top right (layout study 2026-12-11): the signal bundle runs along D1, the motor cable down V3 and along D6 to the drive. Open: the booster leads share V3 with the shielded motor cable for about 250 mm; the EL8 manual asks 30 cm between the motor cable and signal or encoder cables, which one conduit cannot give (second conduit for the motor cable?); the EL8 manual names no RCD type (the A6 manual asked type B), -FB1 is 30 mA type F; the 5G antenna cables and bulkheads (antennas not placed) away from the motor cable and the drive; whether the -EC1 Modbus connector is outside the box (then an EMC gland).' },
    { topic: 'Cabinet heater', text: '-EB3 STEGO CR 027 (475-550 W PTC fan heater with its own thermostat, user 2026-11-23) on -FC6 C6; the box has no spare MCB left. Its thermostat is set to +12 C as a reserve: with the 20 mm box lining the 400 W heater of the climate unit alone holds about 19.6 C (air study). Open: the heater bracket on the box bottom, and the clearances above the outlet from the STEGO instructions. With every load on at once the box draws about 14.2 A at 230 V: the site supply, -WD1 and -QB1 need at least 16 A and -FB1 at least 25 A. Overheat protection: the cut-out inside the CR 027 (fan failure, resets by itself) and, apart from it, the thermostat -FT1 at +45 C in its line (user 2026-12-16). No heater alarm goes to the board: the CR 027 has no contact, and the box temperature is measured anyway. The 400 W heater inside the climate unit has no separate overheat protection in its manual (to ask Seifert), so -FT2 at +55 C with the contactor -QA2 takes the whole unit off its supply (topic Climate unit overheat).' },
    { topic: 'Climate unit overheat', text: '-FT2 (NC, +55 C, closes again at about 48 C, 44 to 52 C with its tolerance) drops the contactor -QA2, which takes L and N off the whole unit (relay K2 of -KF2 sits in the same coil circuit in series and can only open it, for a remote restart): its heater has no feed of its own, so the cooling stops with it (user 2026-12-16). When the cooling itself fails on a hot day the box can also reach 55 C: with the electronics running and full sun it stands about 16 K over the outside air (rough balance of site-climate.js), so over 32 C outside it would stay above 48 C and the unit would not come back by itself. To do in the firmware: at 50 C box air an alarm and the loads off (-KF5, the drive disabled over EtherCAT, booster down); the box then stands about 8 K over the outside air and the unit comes back up to about 40 C outside. Also to do: at 40 C box air while the unit reports heating, its heater set point down over Modbus and an alarm. A trip shows as silence of -EC1 on Modbus. At 55 C the box is over the 50 C rating of -KF5.' },
    { topic: 'Dehumidifier', text: '-EC2 ELMEKO MSE 20 on -KF2 X16 (F11 T2A), upright on a bracket in the lower front corner on the climate unit side, its hose into the drain OUT-FIT OF-M20-BA in the gland plate (user 2026-12-16). Its sensor sits 114 mm under the cold outlet of the climate unit, where the air is at its dampest, so it may run for long while the unit cools. Open: the hose diameter and the outline of the drain (ELMEKO gives only the thread), the bracket drawing, the place of the silica buffer.' },
    { topic: 'Ratings', text: 'MCB, fuse and conductor ratings are open until the loads are known; -FC6 is C6 for the cabinet heater.' }
  ]
};
