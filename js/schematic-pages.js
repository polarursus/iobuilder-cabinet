window.Wiring = window.Wiring || {};

// Page definitions of the printable schematic set (Schematic section of wiring.html). This is
// the only place that names devices: which symbols go on which page, their symbol type,
// position and the data.js pins they stand for. Conductors, wire numbers, cross-references, the contents, terminal
// diagrams, cable and device lists are derived from data.js and cabinet.js; the self-check lists
// every conductor end that no page places.
//
// Coordinates are mm inside the drawing area (257 x 156, origin top left; columns 0-9 are
// 25.7 mm wide, C(n) is the left edge of column n; y 0-7 holds the column headers).
// Symbol entries: sym (schematic-symbols*.js), dev (data.js id), at [x, y], anchor (port key
// placed at 'at'), rot (90 steps), flip ('x' | 'y'), pins / poles / ports / inputs / outputs /
// tiers / terminals bind the symbol's ports to pins of dev (a pin id, or { pin, core, to, net,
// text, fn }: core / to pick one conductor of a multi-core pin, net joins the port to the
// potential of a pin without a conductor of its own). taps { portKey: railId } joins a port to a
// potential rail of the page. Label: label ('l' | 'r' | 't' | 'b' | [x, y] | false), des (shown
// designation), fuse (cabinet.js fuse ref), type (indices of ' \u00b7 ' segments of the data.js type),
// lines (extra text), name (false hides it). cont: continuation stub length. Rows of terminals:
// { row: dev, pins, at, dx | xs, tap: 'u' | 'd', rail (one id, or one per pin) }.
Wiring.schematicPages = (function () {
  'use strict';

  const C = (n) => Math.round(n * 25.7 * 10) / 10;

  const pages = [
    { kind: 'cover', title: 'Cover sheet' },
    { kind: 'toc', title: 'Table of contents' },

    {
      kind: 'circuit', id: 'mains', title: 'Mains supply and protection',
      headers: [
        { from: 0, to: 3, text: 'Mains inlet module, RCCB, N distribution' },
        { from: 3, to: 5, dev: 'TA1' }, { from: 5, to: 7, dev: 'TB1' }, { from: 7, to: 9, dev: 'TB2' }
      ],
      rails: [
        { id: 'L', label: 'L', sub: '230 V AC', y: 100 },
        { id: 'N', label: 'N', y: 106 }
      ],
      symbols: [
        { sym: 'plug', dev: 'XD0', male: true, poles: [[null, 'L'], [null, 'N'], [null, 'PE']], at: [34, 10] },
        { sym: 'inletModule', dev: 'XD1', poles: [['L.1', 'L'], ['N.1', 'N'], ['PE.1', 'PE']], rating: 'T10A', at: [34, 32], type: [1], cont: { b2: 6 } },
        { sym: 'rccb', dev: 'FB1', rcdType: 'F', poles: [['1', '2'], ['N', 'N2']], at: [34, 80], name: false, type: [0], taps: { b0: 'L', b1: 'N' } },
        { sym: 'terminal', dev: 'XD9', pin: 'in', tap: 'u', taps: { t: 'N' }, at: [60, 114], label: 'r' },
        { sym: 'mcb', dev: 'FC1', pins: ['1', '2'], at: [C(3) + 10, 114], type: [0], taps: { t0: 'L' } },
        { sym: 'terminal', dev: 'XD9', pin: 'n1', tap: 'u', taps: { t: 'N' }, at: [C(3) + 18, 114], label: 'r', cont: 22 },
        { sym: 'mcb', dev: 'FC2', pins: ['1', '2'], at: [C(5) + 10, 114], type: [0], taps: { t0: 'L' } },
        { sym: 'terminal', dev: 'XD9', pin: 'n2', tap: 'u', taps: { t: 'N' }, at: [C(5) + 18, 114], label: 'r', cont: 22 },
        { sym: 'mcb', dev: 'FC3', pins: ['1', '2'], at: [C(7) + 10, 114], type: [0], taps: { t0: 'L' } },
        { sym: 'terminal', dev: 'XD9', pin: 'n3', tap: 'u', taps: { t: 'N' }, at: [C(7) + 18, 114], label: 'r', cont: 22 }
      ]
    },

    {
      kind: 'circuit', id: 'pe', title: 'Protective earth and bonding',
      headers: [{ from: 1, to: 6, text: 'PE terminals and protective bonding' }],
      rails: [{ id: 'PE', label: 'PE', y: 20 }],
      symbols: [
        { row: 'XE1', pins: ['in', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11'], at: [C(1), 30], dx: 12, tap: 'u', rail: 'PE' },
        {
          sym: 'earthBar', dev: 'XE2', at: [C(1) + 102, 80], pitch: 10, type: [0], lines: ['WAGO 2004-1407, bonded to the mounting plate'],
          ports: [{ side: 'l', pin: 'c1' }, { side: 'r', pin: 'c2' }, { side: 'r', pin: 'c3' }, { side: 'r', pin: 'c4' }]
        },
        { sym: 'earth', dev: 'XE3', pin: 'stud', at: [C(3.6), 66], rot: 90, label: 'l' },
        { sym: 'earth', dev: 'XE4', pin: 'stud', at: [C(5.6), 110], rot: 270, label: 'r' },
        { sym: 'earth', dev: 'XE5', pin: 'stud', at: [C(5.6), 100], rot: 270, label: 'r' }
      ],
      items: [{
        type: 'note', at: [C(5.5), 124], w: 100,
        text: 'Plate: its own earth screw -XE3 (wire 90, EN 60204-1 8.2.4); the PE terminal block -XE2 takes the incoming PE 38 and one protective conductor per clamp (13.1.1), its contact foot and rail R3 bond the plate as well. Drive housing (8.2): motor housing through the PE core of -WD2, the two 10 mm aluminium plates through 77 and 78; legs, item frames and door from the plates with local green-yellow jumpers (not drawn), the other frame joints with an item Potential Equaliser 8, each measured. Columns through their screw joints, serrated washer under each head. Test 18.2.2: at least 0.2 A from a separated source of at most 24 V, from the PE contact of -XD1 to every part and the plate, about 0.1 \u03a9 or less.', maxLines: 9
      }]
    },

    {
      kind: 'circuit', id: 'dc24', title: '24 V DC power supply and fuses',
      headers: [{ from: 0, to: 2, dev: 'TB1' }, { from: 2, to: 9, text: 'Fuse terminals -XD2 and -XD11 (5 \u00d7 20 mm), custom part on FC9' }],
      rails: [
        { id: 'L+24', label: 'L+', sub: '24 V DC', y: 70 },
        { id: 'M24', label: 'M', sub: '0 V', y: 146 }
      ],
      symbols: [
        { sym: 'psu', dev: 'TB1', inputs: ['L', 'N', 'PE'], outputs: ['VP', 'VM'], at: [30, 36], type: [1], taps: { out0: 'L+24', out1: 'M24' } },
        { row: 'XD2', pins: ['IN0', 'OPE'], xs: [52, 62], at: [0, 138], tap: 'd', rail: 'M24', label: 'l' },
        { sym: 'fuse', dev: 'XD2', des: 'FC4', fuse: 'FC4', pins: ['IN', 'FC4'], at: [90, 76], nums: false, taps: { t0: 'L+24' }, cont: 14 },
        { sym: 'fuse', dev: 'XD2', des: 'FC5', fuse: 'FC5', pins: ['IN5', 'FC5'], at: [125, 76], nums: false, taps: { t0: 'L+24' }, cont: 14 },
        { sym: 'fuse', dev: 'XD11', des: 'FC9', fuse: 'FC9', pins: ['IN9', 'FC9'], at: [160, 76], nums: false, taps: { t0: 'L+24' } }
      ],
      items: [{ type: 'supplyTable', supply: 'TB1', at: [C(5.8), 10], w: 104 }]
    },

    {
      kind: 'circuit', id: 'dc12', title: '12 V DC power supply and fuses',
      headers: [{ from: 0, to: 2, dev: 'TB2' }, { from: 2, to: 6, text: 'Fuse terminals -XD5 and -XD11 (5 \u00d7 20 mm): PC, camera, custom part' }, { from: 6, to: 9, dev: 'BR1' }],
      rails: [
        { id: 'L+12', label: 'L+', sub: '12 V DC', y: 74 },
        { id: 'M12', label: 'M', sub: '0 V', y: 146 }
      ],
      symbols: [
        { sym: 'psu', dev: 'TB2', inputs: ['L', 'N', 'PE'], outputs: ['VP', 'VM'], at: [30, 34], type: [1], taps: { out0: 'L+12', out1: 'M12' } },
        { sym: 'fuse', dev: 'XD5', des: 'FC6', fuse: 'FC6', pins: ['IN', 'FC6'], at: [90, 82], nums: false, taps: { t0: 'L+12' } },
        { sym: 'fuse', dev: 'XD5', des: 'FC7', fuse: 'FC7', pins: ['IN7', 'FC7'], at: [125, 82], nums: false, taps: { t0: 'L+12' } },
        { sym: 'fuse', dev: 'XD11', des: 'FC8', fuse: 'FC8', pins: ['IN8', 'FC8'], at: [143, 82], nums: false, label: 'r', taps: { t0: 'L+12' } },
        {
          sym: 'box', dev: 'KF1', partial: true, at: [73, 106], w: 34, h: 16, titlePos: 'tl',
          terminals: [{ side: 't', at: 17, pin: 'P12' }, { side: 'b', at: 17, pin: 'M0' }]
        },
        { sym: 'terminal', dev: 'XD5', pin: 'M2', tap: 'd', taps: { b: 'M12' }, at: [90, 138] },
        {
          sym: 'splice', dev: 'XD6', rot: 270, anchor: 'a0', at: [180, 110], merge: 'b', label: 't', nums: false,
          poles: [[{ pin: 'F', to: 'XD5.M1' }, 'M'], [{ pin: 'F', to: 'XD5.FC7' }, 'M']]
        },
        { sym: 'box', dev: 'BR1', partial: true, at: [210, 99], w: 42, h: 18, terminals: [{ side: 'l', at: 9, pin: 'BAT' }], titlePos: 'tr' },
        { row: 'XD5', pins: ['IN0', 'OPE', 'M1'], xs: [50, 62, 145], at: [0, 138], tap: 'd', rail: 'M12', label: 'l' },
        { row: 'XD11', pins: ['G12', 'G24'], xs: [112, 120], at: [0, 138], tap: 'd', rail: 'M12', label: 'l' }
      ],
      items: [{ type: 'supplyTable', supply: 'TB2', at: [C(4.6), 12], w: 136 }]
    },

    {
      kind: 'circuit', id: 'dist24', title: '24 V control distribution',
      headers: [{ from: 0, to: 5, text: 'Control terminals L+ (via -FC4) and M' }, { from: 5, to: 7, text: 'Fan with thermostat' }],
      rails: [
        { id: 'C24', label: 'L+', sub: '24 V via -FC4', y: 46 },
        { id: 'M24', label: 'M', sub: '0 V', y: 146 }
      ],
      symbols: [
        { sym: 'terminal', dev: 'XD2', pin: 'CIN', tap: 'd', taps: { b: 'C24' }, at: [24, 38], label: 'l' },
        { row: 'XD2', pins: ['C1', 'C3', 'C4', 'C5', 'C6', 'C7', 'C2'], at: [44, 54], dx: 12, tap: 'u', rail: 'C24', label: 'l' },
        {
          sym: 'switch', dev: 'BT1', actuator: 'none', at: [140, 64], label: [148, 60], type: [0], lines: ['closes above about 17 °C'],
          poles: [{ type: 'no', pins: ['1', '2'], dx: 0 }]
        },
        { sym: 'fan', dev: 'GQ1', pins: ['P', 'M'], at: [140, 92] },
        { row: 'XD2', pins: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M8', 'M9', 'M10', 'M7'], xs: [44, 56, 68, 80, 92, 104, 124, 136, 148, 160], at: [44, 138], tap: 'd', rail: 'M24', label: 'l' }
      ]
    },

    {
      kind: 'circuit', id: 'drive', title: 'Servo drive power and motor',
      headers: [{ from: 1, to: 5, dev: 'TA1' }, { from: 5, to: 9, dev: 'MA1' }],
      symbols: [
        {
          sym: 'box', dev: 'TA1', partial: true, at: [40, 40], w: 70, h: 30, titlePos: 'tr',
          terminals: [
            { side: 't', at: 10, pin: 'L1' }, { side: 't', at: 16, pin: 'L2' }, { side: 't', at: 22, pin: 'PE' },
            { side: 'b', at: 20, pin: 'U' }, { side: 'b', at: 26, pin: 'V' }, { side: 'b', at: 32, pin: 'W' }, { side: 'b', at: 38, pin: 'PEM' },
            { side: 'r', at: 15, pin: 'CN2' }
          ]
        },
        { sym: 'motor', dev: 'MA1', encoder: true, ports: { U: 'U', V: 'V', W: 'W', PE: 'PE', ENC: 'ENC' }, at: [60, 92] }
      ],
      items: [
        { type: 'memo', dev: 'TA1', at: [C(5.6), 14] }, { type: 'memo', dev: 'MA1', at: [C(5.6), 96] },
        {
          type: 'note', at: [C(5.6), 128], w: 66,
          text: 'Screens (oval at the cable marker): -WD2 screen to -TA1 PE (motor); -WG1 screen through the CN2 connector housing.'
        }
      ]
    },

    {
      kind: 'circuit', id: 'sto', title: 'STO, emergency stop and door switch',
      headers: [
        { from: 1, to: 3, text: 'STO feed and channel 1' }, { from: 4, to: 5, text: 'STO channel 2' },
        { from: 5, to: 6, text: 'Door open, DI4' }, { from: 6, to: 7, text: 'STO common' }
      ],
      symbols: [
        { sym: 'terminal', dev: 'XD7', t: '1a', b: '1b', at: [50, 30] },
        { sym: 'terminal', dev: 'XD7', t: '6a', b: '6b', at: [140, 30] },
        {
          sym: 'switch', dev: 'BG3', actuator: 'position', at: [50, 42], type: [0], lines: ['shown with the door open'],
          poles: [{ type: 'no', pins: ['3', '4'], dx: 0 }, { type: 'nc', pins: ['2', '1'], dx: 90 }]
        },
        { sym: 'terminal', dev: 'XD7', t: '3b', b: '3a', at: [50, 64] },
        { sym: 'terminal', dev: 'XD7', t: '7b', b: '7a', at: [140, 64] },
        {
          sym: 'switch', dev: 'SF1', actuator: 'mushroom', latch: true, positive: true, at: [50, 76], type: [1],
          poles: [{ type: 'nc', pins: ['11', '12'], dx: 0 }, { type: 'nc', pins: ['21', '22'], dx: 60 }]
        },
        { sym: 'terminal', dev: 'XD7', t: '2b', b: '2a', at: [50, 98] },
        { sym: 'terminal', dev: 'XD7', t: '4b', b: '4a', at: [110, 98] },
        { sym: 'terminal', dev: 'XD7', t: '5a', b: '5b', at: [165, 106] },
        {
          sym: 'box', dev: 'TA1', partial: true, at: [30, 120], w: 150, h: 20, titlePos: 'br',
          terminals: [
            { side: 't', at: 20, pin: 'STO1' }, { side: 't', at: 80, pin: 'STO2' },
            { side: 't', at: 110, pin: 'CN1', core: '7' }, { side: 't', at: 135, pin: 'COM' }
          ]
        }
      ]
    },

    {
      kind: 'circuit', id: 'outputs', title: 'Drive outputs DO1\u2013DO3, brake relay and signal lamps',
      headers: [
        { from: 0, to: 2, text: 'DO3 brake: relay -KF3, yellow lamp' },
        { from: 2, to: 4, text: 'DO1 servo ready \u00b7 DO2 fault' },
        { from: 4, to: 7, text: 'Signal lamps in the enclosure top' },
        { from: 7, to: 10, text: 'Signal lamp states' }
      ],
      symbols: [
        { sym: 'terminal', dev: 'XD4', t: '4', b: '4a', at: [30, 32] },
        {
          sym: 'terminalBar', dev: 'XD4', num: '1', at: [80, 32], label: 'l',
          ports: [{ side: 't', dx: 0, pin: '1' }, { side: 'b', dx: 0, pin: '1a' }, { side: 'b', dx: 17.5, pin: '1b' }]
        },
        {
          sym: 'box', dev: 'TA1', partial: true, at: [20, 46], w: 100, h: 16, titlePos: 'tr',
          terminals: [
            { side: 't', at: 10, pin: 'CN1', core: '5' }, { side: 't', at: 60, pin: 'CN1', core: '1' }, { side: 't', at: 77.5, pin: 'CN1', core: '3' },
            { side: 'b', at: 10, pin: 'CN1', core: '4' }, { side: 'b', at: 60, pin: 'CN1', core: '6' }, { side: 'b', at: 77.5, pin: 'CN1', core: '2' },
            { side: 'r', at: 12, pin: 'CN1', core: 'PE' }
          ]
        },
        { sym: 'terminal', dev: 'XD4', t: '5a', b: '5', at: [30, 74] },
        { sym: 'coil', dev: 'KF3', pins: ['A1', 'A2'], at: [30, 84], type: [1], lines: ['LED and diodes built in, A1 = +'], mirror: [17, 126] },
        { sym: 'terminal', dev: 'XD4', t: '2a', b: '2', at: [80, 74] },
        { sym: 'terminal', dev: 'XD4', t: '3a', b: '3', at: [97.5, 74] },
        { sym: 'terminal', dev: 'XD10', t: 'RD1', b: 'RDc', num: 'RD', at: [130, 94], label: 'l' },
        { sym: 'terminal', dev: 'XD10', t: 'YE1', b: 'YEc', num: 'YE', at: [145, 94], label: false },
        { sym: 'terminal', dev: 'XD10', t: 'GN1', b: 'GNc', num: 'GN', at: [160, 94], label: false },
        { sym: 'lamp', dev: 'PF2', poles: [['X1', 'X2']], color: 'RD', at: [130, 108], label: 'l', type: [] },
        { sym: 'lamp', dev: 'PF3', poles: [['X1', 'X2']], color: 'YE', at: [145, 108], label: false, type: [] },
        { sym: 'lamp', dev: 'PF4', poles: [['X1', 'X2']], color: 'GN', at: [160, 108], label: 'r', type: [] },
        {
          sym: 'terminalBar', dev: 'XD10', num: 'M', at: [130, 132], label: 'r',
          ports: [{ side: 't', dx: 0, pin: 'ML' }, { side: 'b', dx: 0, pin: 'M' }]
        }
      ],
      items: [
        {
          type: 'table', at: [C(7.2), 12], w: 68, title: 'Signal lamp states', cols: [22, 0, 0],
          head: ['Lamps', '', '', 'Condition'],
          rows: [
            ['-XD1 lamp only', '', '', 'cabinet on, drive not ready: starting, no mains, STO'],
            ['-XD1 lamp, green', '', '', 'ready, axis disabled, brake applied'],
            ['+ yellow', '', '', 'axis enabled, brake released, motion possible'],
            ['red', '', '', 'drive fault (603Fh has the code)']
          ]
        },
        {
          type: 'note', at: [C(7.2), 38], w: 68, maxLines: 9,
          text: 'All outputs switch on the L+ side; the lamp common and the coil go straight to M (EN 60204-1 9.4.3.1). DO1 = servo ready (C04.30 = 1, C04.31 = 0), DO2 = fault (C04.32 = 4), DO3 = brake (C04.34 = 3); the yellow lamp hangs on DO3 in parallel with the -KF3 coil. About 20 mA per lamp, 10.4 mA for the coil; a DO may switch 50 mA. The lamp commons are chained from lamp to lamp and return on one core to -XD10:18 (M). Power on is the lamp in the rocker switch of the inlet module -XD1, see /3.'
        }
      ]
    },

    {
      kind: 'circuit', id: 'brake', title: 'Holding brake',
      headers: [{ from: 1, to: 3, text: 'Brake contact -KF3' }, { from: 3, to: 5, text: 'Holding brake' }, { from: 5, to: 7, dev: 'RA1' }],
      symbols: [
        { sym: 'switch', dev: 'KF3', poles: [{ type: 'co', pins: ['11', '12', '14'] }], flip: 'y', anchor: 'c0', at: [60, 30], cont: 8 },
        {
          sym: 'terminalBar', dev: 'XD3', num: '1', at: [62.5, 54], label: 'r',
          ports: [{ side: 't', dx: 0, pin: '1a' }, { side: 'b', dx: 37.5, pin: '1b' }, { side: 'b', dx: 77.5, pin: '1c' }]
        },
        { sym: 'brake', dev: 'MA1', pins: ['BKA', 'BKB'], at: [100, 66], label: 'r', name: false, type: [1] },
        { sym: 'diode', dev: 'RA1', pins: ['K', 'A'], at: [140, 66], label: 'r' },
        {
          sym: 'terminalBar', dev: 'XD3', num: '2', at: [100, 90], label: 'r',
          ports: [{ side: 't', dx: 0, pin: '2b' }, { side: 't', dx: 40, pin: '2c' }, { side: 'b', dx: 20, pin: '2a' }]
        }
      ]
    },

    {
      kind: 'circuit', id: 'limits', title: 'Limit switches on DI1 and DI2',
      headers: [{ from: 1, to: 8, text: 'Limit switches -BG1 (DI1) and -BG2 (DI2)' }],
      rails: [
        { id: 'S+', label: '+24 V', y: 40 },
        { id: 'S0', label: '0 V', y: 46 }
      ],
      symbols: [
        { sym: 'terminal', dev: 'XD8', pin: 'Z1', tap: 'd', taps: { b: 'S0' }, at: [54, 32] },
        { sym: 'terminal', dev: 'XD8', pin: 'P1', tap: 'd', taps: { b: 'S+' }, at: [60, 32], label: false },
        { row: 'XD8', pins: ['P2', 'Z2', 'P3', 'Z3', 'Z4'], xs: [90, 102, 140, 152, 170], at: [0, 56], tap: 'u', rail: ['S+', 'S0', 'S+', 'S0', 'S0'], label: 'l' },
        { sym: 'sensor3', dev: 'BG1', ports: { BN: 'BN', BU: 'BU', BK: 'BK' }, inner: ['PNP', 'NC'], at: [90, 70], type: [0] },
        { sym: 'sensor3', dev: 'BG2', ports: { BN: 'BN', BU: 'BU', BK: 'BK' }, inner: ['PNP', 'NC'], at: [140, 70], type: [0] },
        { sym: 'terminal', dev: 'XD8', t: 'D1a', b: 'D1b', at: [96, 98] },
        { sym: 'terminal', dev: 'XD8', t: 'D2a', b: 'D2b', at: [146, 98] },
        {
          sym: 'box', dev: 'TA1', partial: true, at: [40, 118], w: 150, h: 20, titlePos: 'bl',
          terminals: [{ side: 't', at: 56, pin: 'CN1', core: '10' }, { side: 't', at: 106, pin: 'CN1', core: '9' }, { side: 't', at: 130, pin: 'CN1', core: '13' }]
        }
      ]
    },

    {
      kind: 'circuit', id: 'pc', title: 'Industrial PC, network and camera',
      headers: [{ from: 0, to: 2, dev: 'KF1' }, { from: 4, to: 7, text: 'Sockets in the right side wall' }, { from: 7, to: 9, text: 'Drive and camera' }],
      symbols: [
        {
          sym: 'box', dev: 'KF1', partial: true, at: [20, 20], w: 46, h: 96,
          terminals: [
            { side: 'r', at: 10, pin: 'LAN' }, { side: 'r', at: 24, pin: 'LAN2' }, { side: 'r', at: 38, pin: 'USB1' },
            { side: 'r', at: 80, pin: 'HDMI' }
          ]
        },
        { sym: 'box', dev: 'TA1', partial: true, at: [205, 16], w: 40, h: 26, terminals: [{ side: 'l', at: 14, pin: 'CN3' }], titlePos: 'tr' },
        { sym: 'plug', dev: 'XF1', rot: 270, anchor: 'a0', poles: [['i', 'o']], at: [150, 44], label: 't', nums: false },
        { sym: 'plug', dev: 'XF2', rot: 270, anchor: 'a0', poles: [['i', 'o']], at: [150, 58], label: 't', nums: false },
        { sym: 'plug', dev: 'XF3', rot: 270, anchor: 'a0', poles: [['i', 'o']], at: [150, 72], label: 't', nums: false },
        { sym: 'plug', dev: 'XF5', rot: 90, anchor: 'a0', poles: [['i', 'o']], at: [180, 86], label: 't', nums: false },
        { sym: 'plug', dev: 'XF4', rot: 270, anchor: 'a0', poles: [['i', 'o']], at: [150, 100], label: 't', nums: false },
        { sym: 'plug', dev: 'XF6', rot: 270, anchor: 'a0', poles: [['i', 'o']], at: [150, 114], label: 't', nums: false },
        { sym: 'box', dev: 'BR1', partial: true, at: [210, 78], w: 35, h: 18, terminals: [{ side: 'l', at: 8, pin: 'USB' }], titlePos: 'tr' }
      ]
    },

    { kind: 'terminals', title: 'Terminal diagram' },
    { kind: 'cables', title: 'Cable list' },
    { kind: 'devices', title: 'Device list' },
    { kind: 'bom', title: 'Bill of materials summary' }
  ];

  return { pages, C };
})();
