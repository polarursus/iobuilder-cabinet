window.Wiring = window.Wiring || {};

// Project settings of the Digitize R MVP draft. layout: 'placement': the enclosure (working
// assumption: Schneider Spacial S3D, see DECISIONS.md) and the parts are placed, no conductor is
// routed yet, so the page shows the 3D view and the dimensioning but no lengths, thermal model
// or purchasing quantities.
Wiring.project = {
  id: 'lh-mvp',
  title: 'Digitize R MVP electrical box (draft)',
  pageTitle: 'Digitize R MVP (draft)',
  eyebrow: 'IO Builder \u00b7 Digitize R \u00b7 MVP draft',
  layout: 'placement',

  // Engine settings (engine/settings.js): the 3D view opens without component labels and with
  // the STEP models drawn.
  settings: {
    view3d: {
      labels: false,
      display: 'step',
      // The box fans (92 x 92 x 25 mm 12 V PC fans, Arctic P9 Max class) drawn as fans
      // (engine/cabinet3d-fans.js); blow: where the air goes in the 3D frame (x towards the
      // tower wall, y up, z towards the door), from cabinet.js and the air study links
      // (tower-sim.js): -GQ1 against the hose stub blows into the hose (its 62 mm placeholder
      // depth: fan at the stub, the rest a see-through sleeve to the duct), -GQ2 under -KF5 blows
      // up along it, -GQ3 on the left wall blows across the box. link: the study's link of the fan.
      fans: [
        { ref: 'GQ1', blow: '+x', size: 92, depth: 25, at: 'outlet', sleeve: true, link: 'hose' },
        { ref: 'GQ2', blow: '+y', size: 92, depth: 25, link: '-GQ2' },
        { ref: 'GQ3', blow: '+x', size: 92, depth: 25, link: '-GQ3' }
      ]
    }
  },

  // Wire ids of earlier versions of this draft, never given again (old saved states may still
  // name them).
  retiredWireIds: [24, 25, 26, 35, 36, 40, 41, 42, 43, 45, 46, 47, 59, 60, 61],
  // Cable and device ids of earlier versions of this draft, never given again (old saved states
  // may still name them).
  retiredCableIds: ['WD10', 'WG5', 'WG10', 'WG11', 'WG12', 'WG17', 'WG18', 'WG19', 'WG23'],
  retiredDeviceIds: ['BG4', 'BT1', 'BT2', 'BT4', 'KF4', 'XD6'],

  // Dimensioning sheet: title of the plate-height stack.
  dimensioning: { heightTitle: 'Plate height, rail column of R3' },

  // Element types of the devices: colour of the device header in the sheets and the grouping of
  // the device list.
  deviceGroups: [
    { key: 'protection', title: 'Main switch, protection, metering and the drive contactor', classes: 'QB, FA, FB, FC, PG, QA' },
    { key: 'supply', title: 'Power supplies', classes: 'TB' },
    { key: 'drive', title: 'Servo drive', classes: 'TA' },
    { key: 'controller', title: 'Computers, control board and network', classes: 'KF, TF' },
    { key: 'relay', title: 'Relays and diodes', classes: 'KF, RA' },
    { key: 'operator', title: 'Emergency stop and door contact', classes: 'SF, BG' },
    { key: 'terminal', title: 'Terminals and earthing', classes: 'XD, XE' },
    { key: 'connector', title: 'Supply point and wall socket', classes: 'XD, XF' },
    { key: 'cooling', title: 'Climate unit, heaters and fans', classes: 'EC, EB, GQ' },
    { key: 'field', title: 'Sensors, motor and camera', classes: 'BT, BL, BG, MA, BR' }
  ],

  // Circuit kinds of the single wires, in the order of the wire list.
  wireKinds: [
    { kind: 'ac', title: '230 V AC' },
    { kind: 'pe', title: 'Protective earth (PE)' },
    { kind: 'dc', title: 'DC supply (24 V, 12 V, PELV)' },
    { kind: 'ctl', title: '24 V DC control, safety chain and buses' }
  ]
};
