window.Wiring = window.Wiring || {};
Wiring.partsLibrary = Wiring.partsLibrary || {};

// Devices by part, for every project that uses them (the project maps its device refs to these
// ids in its parts.js).
//   size     box in mm on a rail: w along the rail, h, d, railAt (top of the part to the rail
//            centre line)
//   entries  conductor entries measured on the manufacturer's model, so that a wire stub starts
//            in the terminal opening instead of on a face of the bounding box. Coordinates are
//            millimetres from the minimum corner of the device's box (x right, y up, z towards
//            the door); at lists one entry per conductor on the pin, further conductors share
//            the last one. dir: up, down, front, in (from a wall item into the enclosure), out.
//            Pins not listed leave their box faces (engine/cabinet3d-wires.js deviceFaces).
//   models   converted manufacturer models under cad/ that replace the boxes of the device
//            (engine/cabinet3d-models.js describes axes, plane, anchor and fit); approximate:
//            the model only stands in for the real part.
//   material surface of the device in the 3D view (engine/cabinet3d-materials.js presets), or
//            { default, colours: { rrggbb: preset } } by the model's source colours
Wiring.partsLibrary.devices = {
  // Acti9 iC60N 1P: cage openings in the top and bottom faces, the front one for the cable, the
  // rear one for a comb busbar or a second conductor.
  'schneider-acti9-ic60n-1p': {
    material: 'plastic-white',
    size: { w: 18, h: 91, d: 78.5 },
    entries: {
      1: { dir: 'up', at: [[9, 85.3, 28.5], [9, 85.3, 20]] },
      2: { dir: 'down', at: [[9, 5.7, 28.5], [9, 5.7, 20]] }
    },
    models: [{ file: 'FC1-FC3_A9F04106/A9F04106_MCADFD0000984_3D-simplified.glb' }]
  },
  'siemens-5sv3314-3': {
    size: { w: 36, h: 90, d: 70 }
  },
  // Mean Well XDR-120E: three screw terminals in the top face (+Vo, -Vo, -Vo) and three in the
  // bottom face (L, N, FG), near the front; pitch from the datasheet drawing.
  // Model: Mean Well's XDR-120 STEP (cad/MEANWELL_XDR-120). Model x = depth, front face at -16.5
  // and housing back at 99.5 (the DIN clip reaches 13 mm further back), y = width 17..47, z = up,
  // housing -51.5..73.5; plane and anchors put the housing on the box (back on the rail top).
  'meanwell-xdr-120e': {
    size: { w: 30, h: 125.2, d: 116, railAt: 60 },
    entries: {
      VP: { dir: 'up', at: [[7.5, 125.2, 106]] },
      VM: { dir: 'up', at: [[13.5, 125.2, 106], [19.5, 125.2, 106]] },
      L: { dir: 'down', at: [[7.5, 0, 106]] },
      N: { dir: 'down', at: [[13.5, 0, 106]] },
      PE: { dir: 'down', at: [[19.5, 0, 106]] }
    },
    models: [{ file: 'MEANWELL_XDR-120/XDR-120.glb', axes: ['-y', 'z', '-x'], plane: 99.5, anchor: { x: 32, y: 11 } }]
  },
  // Finder 38.51: three box clamps at the top end on tiers that step down towards the front (12
  // on the highest, then 11, then 14), two at the bottom end (A2 on the lowest tier, A1 in front
  // of it); order from the Finder wiring diagram, openings from the model. Model x along the
  // module, y away from the rail, z across it; the end with three screws (contacts 11, 12, 14)
  // is up, the coil end (A1, A2) down.
  'finder-38-51-7-024-0050': {
    material: 'plastic-light',
    size: { w: 6.2, h: 87.8, d: 75.6, railAt: 46.6 },
    entries: {
      12: { dir: 'up', at: [[3.1, 85.5, 5.5]] },
      11: { dir: 'up', at: [[3.1, 75.5, 24.5]] },
      14: { dir: 'up', at: [[3.1, 66.5, 44]] },
      A1: { dir: 'down', at: [[3.1, 12, 44]] },
      A2: { dir: 'down', at: [[3.1, 2, 24.5]] }
    },
    models: [{ file: 'KF4-KF5_38.51.7.024.0050/38.51_finder-3851.glb', axes: ['-z', '-x', 'y'] }]
  },
  'stego-kts-011': {
    size: { w: 33, h: 60, d: 43, railAt: 30 }
  },
  // Mean Well XDR-240-24: 40 x 125.2 x 116 mm (W x H x D) from the XDR-240 datasheet; the clip
  // position is taken from the XDR-120E of the same housing height (not measured).
  'meanwell-xdr-240': {
    size: { w: 40, h: 125.2, d: 116, railAt: 60 }
  },
  // Mean Well XDR-480-24: 48 x 125.2 x 125 mm (W x H x D) from the XDR-480 datasheet; the clip
  // position is taken from the XDR-120E of the same housing height (not measured).
  // Model: Mean Well's XDR-480 STEP (cad/MEANWELL_XDR-480), the frame of the XDR-120 model: front
  // face at x -25.5, housing back at 99.5 (clip 15 mm further back), width y -56..-8, housing
  // z -50.5..74.5.
  'meanwell-xdr-480': {
    size: { w: 48, h: 125.2, d: 125, railAt: 60 },
    models: [{ file: 'MEANWELL_XDR-480/XDR-480.glb', axes: ['-y', 'z', '-x'], plane: 99.5, anchor: { x: -32, y: 12 } }]
  },
  // Mean Well XDR-480E-24: 48 x 125.2 x 125 mm (W x H x D, XDR-480E datasheet 2026-04-10, case
  // 303), the housing of the XDR-480; DC output 4-pole on the top (+V +V -V -V), AC input L N FG
  // at the bottom, DC OK and parallel link on a front plug. Drawn with the XDR-480 model (no E
  // model): its terminal blocks sit about 12 / 13.5 mm from the top / bottom, the E drawing
  // gives about 10 / 20 mm.
  'meanwell-xdr-480e': {
    size: { w: 48, h: 125.2, d: 125, railAt: 60 },
    models: [{ file: 'MEANWELL_XDR-480/XDR-480.glb', axes: ['-y', 'z', '-x'], plane: 99.5, anchor: { x: -32, y: 12 }, approximate: true }]
  },
  // Teltonika RUTC50 5G router: model from the Teltonika wiki, reduced (cad/TF1_RUTC50). Model
  // x = length (Ethernet front at -x, antenna sockets at +x), y = width 130.4, z = height, the
  // bottom at z -20.3. Turned so the Ethernet front faces +x along the rail and the bottom lies
  // on the rail side; the box (size, rail kit) comes from the project.
  'teltonika-rutc50': {
    models: [{ file: 'TF1_RUTC50/RUTC50.glb', axes: ['-x', '-y', 'z'] }]
  },
  // Finder 22.74 modular contactor (4 pole, 32 A, 35 mm wide): 35 x 85 x 64.4 mm from the outline
  // drawing of the 22 series datasheet (60.4 mm housing + 4 mm clip); the clip is taken as centred.
  'finder-22-74-0-024-1717': {
    size: { w: 35, h: 85, d: 64.4, railAt: 42.5 }
  },
  'finder-22-32-0-024-4320': {
    size: { w: 17.5, h: 84, d: 60.8, railAt: 42 }
  },
  // ASRock Industrial iEP-6020E, 5G SKU: 72 x 170 x 134 mm and 1.7 kg from the ASRock catalogue;
  // which edge stands along the rail and which is the depth is assumed (narrow side along the
  // rail, 170 mm tall), the clip centred. Placeholder until the drawing is read.
  'asrock-iep-6020e-5g': {
    size: { w: 72, h: 170, d: 134, railAt: 85 },
    models: [{ file: 'PARAM_iep-6020e/iep-6020e.glb' }]
  },
  // IO Builder -KF2 control board, rev 0.1 STEP from KiCad: board 270 x 180 x 1.6 mm, model x, y
  // = the board outline from its bottom left corner (y up), z = 0 on the board underside, so the
  // underside lands on the standoffs; the stacked UP Squared is not in the model.
  'iobuilder-kf2-rev01': {
    material: { default: 'plastic-dark', colours: { '143324': 'pcb-mask' } },
    models: [{ file: 'KF2_kf2-rev0.1/kf2.glb', plane: 0 }]
  },
  // The same board, rev 0.2 STEP: 240 x 152 x 1.6 mm, 6 layers, same model frame.
  'iobuilder-kf2-rev02': {
    material: { default: 'plastic-dark', colours: { '143324': 'pcb-mask' } },
    models: [{ file: 'KF2_kf2-rev0.2/kf2.glb', plane: 0 }]
  },
  // Rev 0.3 STEP: 270 x 152 x 1.6 mm with the stepped notch in the left edge for the UP I/O,
  // same model frame; the UP stacked upside down on J1 is not in the model.
  'iobuilder-kf2-rev03': {
    material: { default: 'plastic-dark', colours: { '143324': 'pcb-mask' } },
    models: [{ file: 'KF2_kf2-rev0.3/kf2.glb', plane: 0 }]
  },
  // A6 400 W drive: power plug with front wire entries (L1, L2, spare, U, V, W, PE from the top
  // down), CN5 STO plug on the top with entries from above, CN1 I/O, CN2 encoder and CN3
  // EtherCAT on the front panel, PE stud under the housing. Model y 79.7..-90.3 = the 170 mm
  // housing; the CN5 plug stands 14.8 mm above it.
  'stepperonline-a6-ec400h2b1-m17-sto': {
    material: 'plastic-dark',
    entries: {
      L1: { dir: 'front', at: [[14, 58.5, 140]] },
      L2: { dir: 'front', at: [[14, 52, 140]] },
      U: { dir: 'front', at: [[14, 39, 140]] },
      V: { dir: 'front', at: [[14, 32.5, 140]] },
      W: { dir: 'front', at: [[14, 26, 140]] },
      PEM: { dir: 'front', at: [[14, 19.5, 140]] },
      PE: { dir: 'down', at: [[5, 13.5, 142]] },
      STO1: { dir: 'up', at: [[12, 178.5, 112]] },
      STO2: { dir: 'up', at: [[20, 178.5, 112]] },
      COM: { dir: 'up', at: [[12, 178.5, 108]] },
      CN3: { dir: 'front', at: [[13, 126.5, 138]] },
      CN2: { dir: 'front', at: [[15, 72.5, 147]] },
      CN1: {
        dir: 'front',
        at: [[13, 108.5, 133], [17, 108.5, 133], [13, 103.5, 133], [17, 103.5, 133], [13, 98.5, 133],
          [17, 98.5, 133], [13, 93.5, 133], [17, 93.5, 133], [13, 88.5, 133], [17, 88.5, 133]]
      }
    },
    models: [{ file: 'TA1_A6-EC400H2B1-M17-STO/A6-400EC-STO.glb', anchor: { y: -5.3 } }]
  },
  // XB5AS8444 with two contact blocks under the roof, terminals at both ends of each block.
  // Model z 31..35 = the 4 mm panel gap between the collar and the head bezel.
  'schneider-xb5as8444': {
    entries: {
      11: { dir: 'down', at: [[18, 3, 23]] },
      12: { dir: 'down', at: [[18, 3, 41]] },
      21: { dir: 'down', at: [[40, 3, 23]] },
      22: { dir: 'down', at: [[40, 3, 41]] }
    },
    models: [{ file: 'SF1_XB5AS8444/XB5AS8444.glb', axes: ['x', 'z', '-y'], plane: 35 }]
  },
  'schneider-zby9220': {
    models: [{ file: 'SF1_ZBY9220/ZBY9220_MCADID0002851_3D-simplified.glb', plane: 0 }]
  },
  // The same emergency stop and its D60 legend plate in a door (mounting plane = the door front,
  // world +z out of it): the head points out along model +z, the plate lies in the door plane.
  'schneider-xb5as8444-door': {
    material: 'plastic-red',
    models: [{ file: 'SF1_XB5AS8444/XB5AS8444.glb', plane: 35 }]
  },
  'schneider-zby9220-door': {
    material: 'plastic-yellow',
    models: [{ file: 'SF1_ZBY9220/ZBY9220_MCADID0002851_3D-simplified.glb', axes: ['x', '-z', 'y'], plane: 0 }]
  },
  'sunon-mf92252v3-1000u-a99': {
    models: [{ file: 'GQ1_MF92252V3-1000U-A99/MF92252V3-10000-A99_Doc-0176216-5-0.glb', axes: ['z', 'y', '-x'], plane: 4 }]
  },
  // D-size feed-through sockets in a side wall, where the box minimum x is its inner end: the
  // inside cable plugs into the inner end of the insert, measured on the Neutrik models that
  // stand in for them (RJ45 29 mm, HDMI 35 mm in from the outer face; the USB insert reaches past
  // its box). The USB-C part has no model, its insert ends at the inner end of its box. Model z
  // 0 = rear face of the flange, +z = mating face; on the right wall +z points out (+x).
  'dsize-rj45-feedthrough': {
    entries: { i: { dir: 'in', at: [[5, 15.5, 13]] } },
    models: [{ file: 'XF1_NE8FDX-P6-B/3-d-ne8fdx-p6.glb', axes: ['z', 'y', '-x'], plane: 0, approximate: true }]
  },
  'dsize-usb3-feedthrough': {
    entries: { i: { dir: 'in', at: [[0, 16.5, 13]] } },
    models: [{ file: 'XF2-XF3_NAUSB3-B/3-d-nausb3.glb', axes: ['z', 'y', '-x'], plane: 0, approximate: true }]
  },
  'dsize-hdmi-feedthrough': {
    entries: { i: { dir: 'in', at: [[5, 15, 13]] } },
    models: [{ file: 'XF4_NAHDMI-W-B/nahdmi.glb', axes: ['z', 'y', '-x'], plane: 0, approximate: true }]
  },
  'dsize-usbc-feedthrough': {
    entries: { i: { dir: 'in', at: [[0, 15.5, 13]] } }
  },
  'schneider-nsyamrd40357sb': {
    material: 'galvanised',
    models: [{ file: 'RAIL_NSYAMRD40357SB/NSYAMRD40357SB_TS35x7.5_L385_MCADUE0000079_3D-simplified.glb', axes: ['x', '-z', 'y'], fit: 'stretch' }]
  },
  // Schneider Acti9 iSW 2P 40 A switch-disconnector A9S65240: Schneider's simplified STEP
  // (document MCADFD0000469, linked from the A9S65240 page of Schneider's Norwegian e-catalogue),
  // 35.4 x 93.9 x 75 mm, the frame of the iC60N model (z towards the front, handle up).
  'schneider-acti9-isw-2p-40a': {
    material: 'plastic-white',
    size: { w: 36, h: 94, d: 75 },
    models: [{ file: 'QB1_A9S65240/MCADFD0000469_3D-simplified.glb' }]
  },
  // Schneider TeSys Vario VCF0 main switch, 3P 25 A, in a door (mounting plane = the door front,
  // 60 mm behind it, 35 mm in front): parametric model (tools/param-models.js).
  'schneider-vario-vcf0-door': {
    models: [{ file: 'PARAM_vcf0/vcf0.glb', plane: 60 }]
  },
  // Schneider Acti9 iPRD20 1P+N surge arrester A9L20500: the iPRD 1P+N simplified STEP (document
  // MCADFD0001115, the iPRD 1PN-2P family), 36 x 88.7 x 69.1 mm, same frame.
  'schneider-acti9-iprd20-1pn': {
    material: 'plastic-white',
    size: { w: 36, h: 89, d: 69 },
    models: [{ file: 'FA1_A9L20500/MCADFD0001115_3D-simplified.glb' }]
  },
  // Parametric models (tools/param-models.js) of parts without downloadable manufacturer CAD,
  // built in the frame of the box they replace; the anchors put the box centre of a wall item's
  // model on the box centre.
  'eastron-sdm120-modbus': {
    size: { w: 17.5, h: 119, d: 62 },
    models: [{ file: 'PARAM_sdm120/sdm120.glb' }]
  },
  'seifert-oc-8708': {
    models: [{ file: 'PARAM_oc-8708/oc-8708.glb', anchor: { x: 153.5, y: 292.5, z: 152.5 } }]
  },
  // Seifert 570801201 (OC 5708-230V, Compact Outdoor), Seifert's STEP of the OC 5705/8/9: model
  // z 0 is the mounting face (body out to +270.5, collars and studs 13 mm into the wall), y up,
  // centred in height and width.
  'seifert-oc-5708-570801201': {
    material: 'powder-ral7035',
    models: [{ file: 'EC1_570801201/570801201.glb', axes: ['-z', 'y', 'x'], plane: 0 }]
  },
  'stego-cr-027': {
    models: [{ file: 'PARAM_cr-027/cr-027.glb', anchor: { x: 64, y: 112.5, z: 55 } }]
  },
  // Overheat thermostat and dehumidifier: parametric models from their data (tools/param-models.js).
  'stego-kto-111': {
    size: { w: 33, h: 60, d: 41, railAt: 30 },
    models: [{ file: 'PARAM_kto-111/kto-111.glb' }]
  },
  'elmeko-mse-20': {
    models: [{ file: 'PARAM_mse-20/mse-20.glb' }]
  },
  'stego-da-084': {
    models: [{ file: 'PARAM_da-084/da-084.glb', anchor: { x: 32.75, y: -0.25, z: 32.75 } }]
  },
  'gland-m20': {
    models: [{ file: 'PARAM_gland-m20/gland-m20.glb', anchor: { x: 14, y: -5, z: 14 } }]
  },
  'sma-bulkhead-ip68': {
    models: [{ file: 'PARAM_sma-bulkhead/sma-bulkhead.glb', anchor: { x: 5, y: 0, z: 5 } }]
  },
  'schaffner-fn2090-16-06': {
    models: [{ file: 'PARAM_fn2090/fn2090.glb', anchor: { x: 56.75, y: 22.7, z: 28.75 } }]
  },
  'mann-cu-1919': {
    models: [{ file: 'PARAM_cu-1919/cu-1919.glb' }]
  },
  'duct-40x60-x550': { material: 'plastic-light', models: [{ file: 'PARAM_duct-40x60-x550/duct-40x60-x550.glb' }] },
  'duct-40x60-x510': { material: 'plastic-light', models: [{ file: 'PARAM_duct-40x60-x510/duct-40x60-x510.glb' }] },
  'duct-40x60-x350': { material: 'plastic-light', models: [{ file: 'PARAM_duct-40x60-x350/duct-40x60-x350.glb' }] },
  'duct-40x60-x430': { material: 'plastic-light', models: [{ file: 'PARAM_duct-40x60-x430/duct-40x60-x430.glb' }] },
  'duct-40x60-y160': { material: 'plastic-light', models: [{ file: 'PARAM_duct-40x60-y160/duct-40x60-y160.glb' }] },
  'duct-40x60-y710': { material: 'plastic-light', models: [{ file: 'PARAM_duct-40x60-y710/duct-40x60-y710.glb' }] },
  'duct-40x60-y510': { material: 'plastic-light', models: [{ file: 'PARAM_duct-40x60-y510/duct-40x60-y510.glb' }] }
};
