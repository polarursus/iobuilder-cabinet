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
          EC1: 'stainless-brushed',
          'GQ1-gasket': 'plastic-dark',
          'GQ1-cassette': 'pps-black', 'GQ2-mount': 'pps-black', 'GQ3-mount': 'pps-black', 'duct-standoff': 'pps-black',
          'hose-nut': 'pps-black', 'hose-flange': 'pps-black', 'hose-bulkhead-flange': 'pps-black',
          'GQ1-seat': 'pps-supply', 'GQ1-transition': 'pps-supply', 'cold-duct': 'pps-supply',
          'conduit-flange': 'pps-return'
        },
        rules: [
          // outer housing
          { id: ['tower-body-tube', 'head-tube', 'head-lid', 'site-sun-shield'], preset: 'powder-white' },
          // inner metal: decks, posts, the floor ring, the lugs inside the plinth, the limit cam,
          // the rotating tube's journal ring and base plate (the tube itself stays stainless)
          { id: ['tower-bottom-deck', 'tower-top-deck', 'tower-posts', 'head-floor', 'tower-plinth-lugs', 'tower-limit-cam'], preset: 'powder-grey' },
          { id: 'tower-tube-metal', own: ['steel-dark', 'aluminium'], preset: 'powder-grey' },
          // insulation
          { id: ['tower-body-lining', 'head-lining', 'head-window-sleeve', 'tower-floor'], preset: 'kflex' },
          // metal parts of the rotation and the optics holders
          { id: ['head-rim', 'head-skirt-ring', 'head-window-pocket', 'tower-loop-hub', 'tower-loop-post', 'poc-spacer', 'poc-mirror-mount'], preset: 'powder-grey' },
          // air paths: supply (hose, riser, plenum and nozzle) and return (conduit); the port
          // stubs by primitive: supply tube and flange, return tube and flange
          { id: ['tower-supply-riser', 'head-nozzle', 'head-feed-bypass', 'tower-top-cap'], preset: 'pps-supply' },
          { id: 'link-supply-hose', preset: 'hose-supply' },
          { id: 'link-return-conduit', preset: 'conduit-return' },
          { id: 'tower-port-stubs', prims: ['metal-supply', 'pps-supply', 'metal-return', 'pps-return'] }
        ]
      },
      // Exploded view of the tower (engine/cabinet3d-explode.js): lift = step x spacing x slider.
      // The order is the way the tower comes apart from above: head tube with its welded lid and
      // window, air-curtain feed, head floor and mirror, body tube with its stubs, top cap,
      // platform, bearing, top deck, camera and lens out of the tube top, rotating tube, spacer;
      // the plinth with its lugs, the motor space, the posts, the riser, the cable loop and the
      // cables stay. The steps also set the distance: each group clears the one under it at 1; the
      // body lining is drawn 60 mm out of the top of its open tube, the head lining stays in the
      // head tube (glued in under the welded lid, and wider than the skirt ring's opening). Rules
      // by id and id prefix, so a reshaped part keeps its place.
      explode: {
        title: 'Explode tower',
        spacing: 100,
        note: 'air result shows the assembled tower',
        steps: [
          { id: ['head-tube', 'head-lid', 'head-lining', 'head-skirt-ring', 'head-screws', 'head-bond-braids', 'head-ptc-heater', 'head-ntc-glass'], prefix: 'head-window-', step: 16.8, label: 'Head tube with the welded lid, lining, skirt ring and window' },
          { id: ['head-nozzle', 'head-feed-bypass'], step: 13, label: 'Air-curtain feed: ring plenum and nozzle' },
          { id: ['head-floor', 'head-rim'], step: 12.6, label: 'Head floor ring and aluminium rim' },
          { prefix: 'poc-mirror', id: 'scan-mirror', step: 12.6, label: 'Mirror and mount' },
          { id: 'tower-body-lining', step: 12.2, label: 'Body tube lining' },
          { id: ['tower-body-tube', 'tower-port-stubs', 'tower-bond-point', 'tower-joints'], step: 11.6, label: 'Body tube with the stubs' },
          { id: 'tower-top-cap', step: 6.5, label: 'Top cap (blue ASA)' },
          { id: 'poc-platform', step: 5.8, label: 'Rotating platform (PoC)' },
          { id: 'poc-bearing-housing', step: 5.2, label: 'Bearing 61840 and housing (PoC)' },
          { id: 'tower-top-deck', step: 4.8, label: 'Top deck' },
          { id: ['poc-camera', 'poc-lens', 'scan-camera-lens', 'tower-ntc-camera'], step: 2.6, label: 'Camera and lens' },
          { prefix: 'tower-tube-', id: ['tower-limit-cam', 'tower-bond-braid-head', 'tower-loop-hub'], step: 1.6, label: 'Rotating tube, arched openings' },
          { id: 'poc-spacer', step: 0.8, label: 'Spacer (PoC)' },
          { id: ['tower-posts', 'tower-supply-riser', 'tower-plinth-lugs'], step: 0, label: 'Posts, supply riser and plinth lugs (stay)' }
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
