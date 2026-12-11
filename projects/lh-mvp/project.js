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
        { ref: 'GQ3', blow: '-x', size: 92, depth: 25, link: '-GQ3', material: 'fan-black' }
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
      // The new tower comes apart from above in the order of the rules; each group rises until it
      // clears, by 30 mm at 1, every group taken off after it that it overlaps seen from above
      // (whole outlines: what stands inside a tube counts as under it), so every layer, duct,
      // lining and gasket stands apart. The window's layers rise with their group and part
      // towards the box side, the way they go in from inside the head. The air volumes of the
      // assembled ducts hide while apart. The main tube with the base and the drive stays. The
      // earlier tower's rules follow (its layers); rules by id and id prefix, so a reshaped part
      // keeps its place.
      explode: {
        title: 'Explode tower',
        spacing: 100,
        note: 'air result shows the assembled tower',
        steps: [
          { id: 'mi-roof', step: 32.7, label: 'Roof' },
          { id: 'fit-lining-roof', step: 31.4, label: 'Roof lining' },
          { id: ['mi-head-tube', 'mi-rain-hood', 'sign-head-mass', 'mi-window-frame', 'mi-window-seat'], step: 29.8, label: 'Head tube with the rain hood' },
          { id: 'window-thermal-break', step: 26.7, label: 'Window thermal break (G10 and EPDM)' },
          { id: 'window-block', step: 26.7, side: { phi: 0, step: 0.6 }, label: 'Window block' },
          { id: 'window-seat-gasket', step: 26.7, side: { phi: 0, step: 1.2 }, label: 'Pane seat gasket' },
          { id: ['window-pane', 'mi-pane'], step: 26.7, side: { phi: 0, step: 1.8 }, label: 'Pane' },
          { id: 'window-inner-gasket', step: 26.7, side: { phi: 0, step: 2.4 }, label: 'Pane clamp gasket' },
          { id: 'window-clamp-frame', step: 26.7, side: { phi: 0, step: 3 }, label: 'Clamp frame with the curtain slot' },
          { id: 'fit-lining-head', step: 23.9, label: 'Head tube lining' },
          { id: ['mount3-mirror-mount', 'scan-mirror'], step: 21.4, label: 'Mirror and mount' },
          { id: ['piece-head-air', 'piece-supply-air', 'fitgen-xfer-air-head', 'fitgen-xfer-air-stationary'], hide: true },
          { prefix: ['piece-head-', 'fitgen-head-'], id: ['fitgen-xfer-gallery', 'fit-mirror-line', 'fit-mirror-line-cap'], step: 20.8, label: 'Head air gallery and camera branch (blue ASA)' },
          { id: 'fitgen-xfer-gallery-gasket', step: 18.4, label: 'Gallery gasket' },
          { id: ['mi-head-floor', 'mi-floor-plate', 'mi-skirt', 'mi-v-ring', 'mi-inner-ring'], step: 18.1, label: 'Head floor with the skirt, V-ring and inner ring' },
          { id: ['mi-housing', 'mi-bearing'], step: 17.3, label: 'Bearing and housing' },
          { id: ['scan-camera-lens', 'mi-camera-holder', 'mi-lens-support', 'mi-camera-placeholder'], step: 15.6, label: 'Camera and lens with their holders' },
          { id: 'fitgen-xfer-manifold-gasket', step: 14.8, label: 'Manifold gasket' },
          { id: ['piece-supply-manifold', 'fitgen-supply-manifold', 'fitgen-xfer-manifold', 'fit-ring-channel'], step: 14.5, label: 'Supply manifold (blue ASA)' },
          { id: ['piece-supply-right-2', 'piece-supply-left-2', 'fit-y-branch'], step: 13.9, label: 'Supply branches, upper (blue ASA)' },
          { id: ['piece-supply-right-1', 'piece-supply-left-1', 'fit-inline'], step: 12.9, label: 'Supply branches, lower (blue ASA)' },
          { id: ['piece-return-collector', 'fitgen-return-collector', 'fit-return-channel'], step: 12.1, label: 'Return collector (red ASA)' },
          { id: ['piece-supply-y', 'fitgen-supply-riser'], step: 11.6, label: 'Supply Y piece (blue ASA)' },
          { id: ['mi-rot-tube', 'mi-tube-disc'], step: 10.6, label: 'Rotating tube' },
          { id: 'fit-lining-tube', step: 6.4, label: 'Main tube lining' },
          { id: ['mi-main-tube', 'mi-base-plate', 'mi-base-ring', 'mi-post', 'mi-motor-deck', 'mi-motor', 'mi-gearbox', 'mi-limit-sensors', 'fit-supply-seal', 'fit-return-seal', 'fit-return-stub'], step: 0, label: 'Main tube on the base with the drive (stays)' },
          { id: ['head-tube', 'head-lid', 'head-lining', 'head-skirt-ring', 'head-screws', 'head-bond-braids', 'head-ptc-heater', 'head-ntc-glass'], prefix: 'head-window-', step: 16.8, label: 'Top cover with the lid, lining, skirt ring and window' },
          { id: ['assy4-mirror-line'], step: 14, label: 'Mirror line (blue ASA)' },
          { id: ['head-floor', 'head-rim'], step: 13.2, label: 'Head floor ring and aluminium rim' },
          { prefix: 'poc-mirror', id: ['assy4-mirror-mount'], step: 12.6, label: 'Mirror and mount' },
          { id: 'assy4-top-holder', step: 11.8, label: 'Top holder' },
          { id: ['assy4-platform', 'poc-platform'], step: 11, label: 'Rotating platform plate' },
          { id: ['assy4-top-pipe-line'], step: 10, label: 'Ring channel (blue ASA)' },
          { id: 'assy4-top-base', step: 9, label: 'Top base' },
          { id: ['poc-bearing-housing'], step: 8, label: 'Bearing 61840 and housing' },
          { id: ['poc-camera', 'poc-lens', 'tower-ntc-camera'], step: 2.6, label: 'Camera and lens with their holders' },
          { prefix: 'tower-tube-', id: ['tower-limit-cam', 'tower-bond-braid-head', 'tower-loop-hub'], step: 1.6, label: 'Rotating tube, arched openings' },
          { id: 'poc-spacer', step: 0.8, label: 'Spacer (PoC)' },
          { id: ['tower-body-tube', 'tower-body-lining', 'tower-return-stub', 'assy4-inline', 'assy4-middle-line', 'assy4-y-branch', 'tower-posts', 'tower-base', 'tower-base-lugs'], step: 0, label: 'Main tube with its lining, stubs and wall ducts, posts and base (stay)' }
        ]
      }
    }
  },

  // Wire ids of earlier versions of this draft, never given again (old saved states may still
  // name them).
  retiredWireIds: [24, 25, 26, 35, 36, 40, 41, 42, 43, 45, 46, 47, 59, 60, 61],
  // Cable and device ids of earlier versions of this draft, never given again (old saved states
  // may still name them).
  retiredCableIds: ['WD10', 'WG5', 'WG10', 'WG11', 'WG12', 'WG17', 'WG18', 'WG19', 'WG23', 'WG37'],
  retiredDeviceIds: ['BG4', 'BT1', 'BT2', 'BT4', 'KF4', 'XD6', 'PF1'],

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
