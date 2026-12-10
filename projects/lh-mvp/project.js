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
      // The box fans drawn as fans (engine/cabinet3d-fans.js): -GQ2 and -GQ3 92 x 92 x 25 mm 12 V
      // PC fans (Arctic P9 Max class), -GQ1 the Delta AFC0912D-AF00 (92 x 92 x 25.4 mm); blow:
      // where the air goes in the 3D frame (x towards the tower wall, y up, z towards the door),
      // from cabinet.js and the air study links (tower-sim.js): -GQ1 on the hose stub blows into
      // the hose, -GQ2 under -KF5 blows up along it, -GQ3 on its cradle over duct V1 blows across
      // the box. link: the study's link of the fan.
      fans: [
        { ref: 'GQ1', blow: '+x', size: 92, depth: 25.4, link: 'hose', material: 'fan-black' },
        { ref: 'GQ4', blow: '+x', size: 92, depth: 25.4, link: 'hose', material: 'fan-black' },
        { ref: 'GQ2', blow: '+y', size: 92, depth: 25, link: '-GQ2', material: 'fan-black' },
        { ref: 'GQ3', blow: '+x', size: 92, depth: 25, link: '-GQ3', material: 'fan-black' }
      ],
      // Surfaces of the 3D view (engine/cabinet3d-materials.js) for parts without a library part:
      // the climate unit in brushed stainless steel, the PPS fan mounts and the gaskets dark grey;
      // the S3D enclosure (RAL 7035), the galvanised mounting plate and rails and the grey ducts
      // are the engine defaults.
      // Colour code of the unit (user 2026-11-26): the outer housing white powder coat, the inner
      // metal grey powder coat (also the parts of the rotation and the optics holders, which are
      // metal), the linings K-Flex, the prints of the supply air path blue ASA and of the return
      // red ASA, the other prints black PPS-CF, the air paths tinted supply blue and return red.
      // The S3D box keeps its RAL 7035, bought parts their own colours.
      materials: {
        refs: {
          EC1: 'powder-ral7035',
          'GQ1-gasket': 'plastic-dark',
          'GQ1-cassette': 'pps-black', 'GQ2-mount': 'pps-black', 'GQ3-mount': 'pps-black', 'duct-standoff': 'pps-black',
          'hose-nut': 'pps-black', 'hose-flange': 'pps-black', 'hose-bulkhead-flange': 'pps-black',
          'GQ1-seat': 'pps-supply', 'GQ1-transition': 'pps-supply', 'cold-duct': 'pps-supply', 'cold-duct-riser': 'pps-supply', 'cold-baffle': 'pps-supply',
          'conduit-flange': 'pps-return'
        },
        rules: [
          // the new tower (MI 24678, tower-mi.js): outer tubes white, plates and holders grey,
          // the rotating tube brushed, the pane glass
          { id: ['mi-main-tube', 'mi-head-tube', 'mi-roof', 'mi-skirt', 'mi-rain-hood'], preset: 'powder-white' },
          { id: ['mi-base-plate', 'mi-base-ring', 'mi-motor-deck', 'mi-post', 'mi-tube-disc', 'mi-camera-holder', 'mi-lens-support', 'mi-housing', 'mi-inner-ring', 'mi-head-floor', 'mi-floor-plate', 'mi-window-frame', 'mi-window-seat'], preset: 'powder-grey' },
          { id: 'mi-rot-tube', preset: 'stainless-brushed' },
          { id: 'mi-pane', preset: 'glass' },
          // outer housing
          { id: ['tower-body-tube', 'tower-return-stub', 'fit-return-stub', 'tower-base', 'head-tube', 'head-lid', 'head-skirt-ring', 'site-sun-shield'], preset: 'powder-white' },
          // inner metal: deck, posts, the floor ring, the lugs, the limit cam, the rotating tube's
          // journal ring and base plate (the tube itself stays stainless), the plates of the
          // tower assembly 4
          { id: ['tower-bottom-deck', 'tower-posts', 'head-floor', 'tower-base-lugs', 'tower-limit-cam', 'assy4-top-base', 'assy4-top-holder', 'assy4-platform'], preset: 'powder-grey' },
          { id: 'tower-tube-metal', own: ['steel-dark', 'aluminium'], preset: 'powder-grey' },
          // insulation
          { id: ['tower-body-lining', 'head-lining', 'head-window-sleeve'], preset: 'kflex' },
          // metal parts of the rotation and the optics holders
          { id: ['head-rim', 'head-window-pocket', 'tower-loop-hub', 'tower-loop-post', 'poc-spacer', 'poc-mirror-mount', 'assy4-mirror-mount'], preset: 'powder-grey' },
          { id: 'mount3-mirror-mount', preset: 'aluminium' },
          // air paths: supply (hose and the assembly 4 ducts, blue ASA) and return (conduit)
          { id: ['assy4-inline', 'assy4-middle-line', 'assy4-y-branch', 'assy4-top-pipe-line', 'assy4-mirror-line', 'fit-inline', 'fit-y-branch', 'fit-ring-channel', 'fit-mirror-line'], preset: 'pps-supply' },
          { id: 'link-supply-hose', preset: 'hose-supply' },
          { id: 'link-return-conduit', preset: 'conduit-return' }
        ]
      },
      // Exploded view of the tower (engine/cabinet3d-explode.js): lift = step x spacing x slider.
      // The order is the way the tower comes apart from above: the top cover with its lid,
      // lining and window, the mirror line, the head floor and rim, mirror and mount, top holder,
      // platform plate, ring channel, top base, bearing, camera and lens out of the tube top,
      // rotating tube, spacer; the main tube with its lining, stubs and wall ducts, the base, the
      // posts, the motor space, the cable loop and the cables stay. The steps also set the
      // distance: each group clears the one under it at 1. Rules by id and id prefix, so a
      // reshaped part keeps its place.
      explode: {
        title: 'Explode tower',
        spacing: 100,
        note: 'air result shows the assembled tower',
        steps: [
          { id: ['head-tube', 'head-lid', 'head-lining', 'head-skirt-ring', 'head-screws', 'head-bond-braids', 'head-ptc-heater', 'head-ntc-glass', 'mi-head-tube', 'mi-roof', 'mi-window-frame', 'mi-window-seat', 'mi-rain-hood', 'mi-pane'], prefix: 'head-window-', step: 16.8, label: 'Top cover with the lid, lining, skirt ring and window' },
          { id: ['assy4-mirror-line', 'fit-mirror-line'], step: 14, label: 'Mirror line (blue ASA)' },
          { id: ['head-floor', 'head-rim'], step: 13.2, label: 'Head floor ring and aluminium rim' },
          { prefix: 'poc-mirror', id: ['scan-mirror', 'assy4-mirror-mount', 'mount3-mirror-mount'], step: 12.6, label: 'Mirror and mount' },
          { id: 'assy4-top-holder', step: 11.8, label: 'Top holder' },
          { id: ['assy4-platform', 'poc-platform', 'mi-head-floor', 'mi-floor-plate', 'mi-skirt', 'mi-v-ring', 'mi-inner-ring'], step: 11, label: 'Rotating platform plate; new tower: head floor with the skirt, V-ring and inner ring' },
          { id: ['assy4-top-pipe-line'], step: 10, label: 'Ring channel (blue ASA)' },
          { id: 'assy4-top-base', step: 9, label: 'Top base' },
          { id: ['poc-bearing-housing', 'mi-housing', 'mi-bearing'], step: 8, label: 'Bearing 61840 and housing' },
          { id: ['poc-camera', 'poc-lens', 'scan-camera-lens', 'tower-ntc-camera', 'mi-camera-holder', 'mi-lens-support', 'mi-camera-placeholder'], step: 2.6, label: 'Camera and lens with their holders' },
          { prefix: 'tower-tube-', id: ['tower-limit-cam', 'tower-bond-braid-head', 'tower-loop-hub', 'mi-rot-tube', 'mi-tube-disc'], step: 1.6, label: 'Rotating tube, arched openings' },
          { id: 'poc-spacer', step: 0.8, label: 'Spacer (PoC)' },
          { id: ['tower-body-tube', 'tower-body-lining', 'tower-return-stub', 'assy4-inline', 'assy4-middle-line', 'assy4-y-branch', 'tower-posts', 'tower-base', 'tower-base-lugs', 'fit-inline', 'fit-y-branch', 'fit-ring-channel', 'fit-return-stub'], step: 0, label: 'Main tube with its lining, stubs and wall ducts, posts and base (stay)' }
        ]
      }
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
