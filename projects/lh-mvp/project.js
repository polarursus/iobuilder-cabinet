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
  settings: { view3d: { labels: false, display: 'step' } },

  // Wire ids of earlier versions of this draft, never given again (old saved states may still
  // name them).
  retiredWireIds: [24, 25, 26, 35, 36, 59, 60, 61],
  // Cable and device ids of earlier versions of this draft, never given again (old saved states
  // may still name them): the RS-485 probe bus cables and probes and the PC COM wafer cables.
  retiredCableIds: ['WG10', 'WG11', 'WG12', 'WG18', 'WG19'],
  retiredDeviceIds: ['BT1', 'BT2', 'BT4'],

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
    { key: 'operator', title: 'Emergency stop, door switch and tower closed sensor', classes: 'SF, BG' },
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
