window.Wiring = window.Wiring || {};

// What the continuity test of the 3D view (meter-plan.js) needs to know about the devices
// beyond data.js: the state the cabinet is put in for the test, the device paths that conduct
// in that state (joined into one net, so no check is listed across them), the loads a meter
// may read through (shown with the check they affect), the checks repeated with a device
// operated, and the conductors that cannot be measured end to end.
Wiring.meterDevices = {
  condition: [
    'Unplug the mains cord: the C13 plug out of -XD1. It stays out for the whole test.',
    'Switch -XD1 off, the RCCB -FB1 off and the breakers -FC1, -FC2, -FC3 off.',
    'Open the fuse terminals FC4 to FC9 (fuse carriers out or swung open).',
    'Leave every other plug as in operation: the motor cable on -MA1, CN1, CN2 and CN5 on the drive.',
    'Drive-housing door closed, emergency stop -SF1 released.',
    'Meter on continuity (beep). Touch the tips together first: it beeps and reads close to 0 Ω.'
  ],

  // Main earthing terminal: protective conductors are checked against it.
  peTerminal: 'XE1.in',
  peHint: 'Every other net once against earth; 0 V is bonded to PE at -XD2:26.',

  // Cables whose conductors play no part: unplugged during the test, or ready-made with nothing
  // landed by hand.
  unplugged: ['WD1'],

  // Devices whose conductors end inside a sealed body (fixed cable, bare leads): nothing to put
  // the probe on at that end; the function test at first power-on covers them.
  sealed: [
    { dev: 'BG1', why: 'the cores end inside the sensor' },
    { dev: 'BG2', why: 'the cores end inside the sensor' },
    { dev: 'GQ1', why: 'the leads end inside the fan' }
  ],

  // Rail bonding: PE terminal blocks touch their rail through the contact foot, every rail is
  // screwed to the galvanized plate, and these studs sit on the plate.
  plateStuds: ['XE3.stud'],

  // Conducting in the test condition.
  closed: [
    { dev: 'SF1', pins: ['11', '12'], why: 'NC contact of the emergency stop, closed while it is released' },
    { dev: 'SF1', pins: ['21', '22'], why: 'NC contact of the emergency stop, closed while it is released' },
    { dev: 'BG3', pins: ['3', '4'], why: 'NO contact of the door switch, closed while the drive-housing door is closed' },
    { dev: 'BT1', pins: ['1', '2'], why: 'thermostat contact, closed above about 17 °C' },
    { dev: 'MA1', pins: ['U', 'V', 'W'], why: 'motor windings, a few ohms' },
    { dev: 'TA1', pins: ['PE', 'PEM'], why: 'both PE terminals of the drive are on its heatsink' }
  ],

  // Paths through a load: no short, but the meter may read a value or beep briefly.
  loads: [
    { dev: 'MA1', pins: ['BKA', 'BKB'], text: 'The brake coil of -MA1 is between these points: about 80 Ω. A meter with a high beep threshold may beep; a short reads close to 0 Ω.' },
    { dev: 'KF3', pins: ['A1', 'A2'], text: 'The coil of -KF3 is between these points (about 2.3 kΩ). With the red probe on the A1 side its built-in diodes block.' },
    { dev: 'PF2', pins: ['X1', 'X2'], text: 'The LED lamp -PF2 is between these points: no beep with the red probe on its + side.' },
    { dev: 'PF3', pins: ['X1', 'X2'], text: 'The LED lamp -PF3 is between these points: no beep with the red probe on its + side.' },
    { dev: 'PF4', pins: ['X1', 'X2'], text: 'The LED lamp -PF4 is between these points: no beep with the red probe on its + side.' },
    { dev: 'GQ1', pins: ['P', 'M'], text: 'The fan -GQ1 is between these points: its electronics may read some kΩ.' },
    { dev: 'BG1', pins: ['BN', 'BU'], text: 'The electronics of the limit switch -BG1 are between these points.' },
    { dev: 'BG2', pins: ['BN', 'BU'], text: 'The electronics of the limit switch -BG2 are between these points.' },
    { dev: 'TB1', pins: ['VP', 'VM'], text: 'The output capacitors of -TB1 are between these points: a short beep while they charge is normal, then the reading rises.' },
    { dev: 'TB2', pins: ['VP', 'VM'], text: 'The output capacitors of -TB2 are between these points: a short beep while they charge is normal, then the reading rises.' },
    { dev: 'TB1', pins: ['L', 'N'], text: 'The input of -TB1 is between these points: a short beep while its capacitor charges is normal.' },
    { dev: 'TB2', pins: ['L', 'N'], text: 'The input of -TB2 is between these points: a short beep while its capacitor charges is normal.' },
    { dev: 'TA1', pins: ['L1', 'L2'], text: 'The input of the drive is between these points: a short beep while its DC bus charges is normal.' },
    { dev: 'KF1', pins: ['P12', 'M0'], text: 'The supply input of the PC is between these points: a short beep while it charges is normal.' },
    { dev: 'RA1', pins: ['K', 'A'], text: 'The diode -RA1 is between these points: with the red probe on BK+ (cathode) it blocks; the other way round it reads about 0.5 V.' }
  ],

  // Extra checks with a device operated: the contacts it opens (and closes) split a net that is
  // one in the test condition.
  operated: [
    { dev: 'SF1', action: 'Press the emergency stop -SF1 and keep it pressed.', open: [['11', '12'], ['21', '22']] },
    { dev: 'BG3', action: 'Open the drive-housing door, so the door switch lever is free.', open: [['3', '4']], close: [['1', '2']] }
  ]
};
