window.Wiring = window.Wiring || {};
Wiring.partsLibrary = Wiring.partsLibrary || {};

// Terminal blocks and rail accessories by part type. A project lists the types it uses
// (cabinet.js parts, through Wiring.parts.catalogue) and places them on its rails.
//   name, example, w, h, d   catalogue text and size in mm (w along the rail); heights and
//                            depths are approximate
//   railAt                   distance from the top of the part to the rail centre line,
//                            measured on the WAGO models (the clips are off-centre); the 3D view
//                            uses the same orientation
//   clamps, kind             conductor clamps and how they connect: 'through' (one potential on
//                            all clamps), 'fuse' or 'diode' (two potentials, input clamp on top
//                            unless the project declares the feed at the bottom); parts without
//                            clamps are not checked by the clamp validator
//   jumper                   push-in jumper series for the jumper slots of the part
//   numbered                 carries a marker card with the terminal number
//   body                     clamp entries and jumper slots measured on the manufacturer's model
//   outline                  clamp entries estimated from the datasheet outline (no model)
//   model                    converted manufacturer model (cad/, see engine/cabinet3d-models.js)
//
// WSI 4: width, length and the 32.5 mm TS 35 offset from the Weidmueller datasheet, depth = 54
// mm with the rail minus the 7.5 mm rail; the offset is taken from the input (top) end. Viking 3:
// Legrand gives 46.5 mm height and 71.5 mm depth, taken as depth above the rail and length across
// it, clip centred. WAGO 2004-1407: 6.2 x 78.7 x 39.5 mm from the WAGO page, railAt scaled from
// the 2002-1407 model (31 of 70 mm). None of these has a measured model.
Wiring.partsLibrary.terminals = (function () {
  'use strict';

  // WAGO TOPJOB S geometry measured on the models under cad/ (cad/WAGO_*/*_HI.glb). Model
  // millimetres: x along the terminal (+x = up in the cabinet, 0 = rail centre line), y height
  // above the rail top, z across the block. The models are turned with axes ['z', 'x', 'y'] and
  // centred in their boxes, so world = (box centre x + z - mid.z, box centre y + x - mid.x, rail
  // top + y). Conductor entries are listed in clamp order: [top, bottom] or [top outer, top
  // inner, bottom inner, bottom outer]; x, y = centre of the entry floor. Jumper slots: x of the
  // pocket centre, floor = height of the pocket bottom.
  const SLOTS = { A: { x: -2.7, floor: 18.8 }, B: { x: 2.7, floor: 18.8 } };
  const WAGO_2002_2 = {
    mid: { x: -4.325, z: 2.6 },
    entries: [{ x: 15.25, y: 27.17 }, { x: -23.9, y: 27.17 }],
    slots: SLOTS
  };
  const WAGO_2002_4 = {
    mid: { x: -4.325, z: 2.6 },
    entries: [{ x: 25.23, y: 26.78 }, { x: 14.53, y: 26.78 }, { x: -23.18, y: 26.78 }, { x: -33.88, y: 26.78 }],
    slots: SLOTS
  };
  // WAGO models: x along the terminal, y away from the rail (0 = rail top), z across it.
  const wago = (file) => ({ file, axes: ['z', 'x', 'y'], plane: 0 });

  // outline: the entry sits inset mm from the end of the box along the terminal and height x box
  // depth above the rail top (estimates from the datasheet outline, not measured). One inset:
  // clamps [top, bottom]; two insets [outer, inner]: clamps [top outer, top inner, bottom inner,
  // bottom outer]. The 2004-1407 insets scale the 2002 entries.
  return {
    'TB-2.5': { name: 'Through terminal block 2.5 mm\u00b2, 2 conductors, grey', example: 'WAGO 2002-1201', w: 5.2, h: 49, d: 33, railAt: 20,
      numbered: true, clamps: 2, kind: 'through', jumper: '2002-4', body: WAGO_2002_2, model: wago('WAGO_2002-1201/2002-1201_HI.glb') },
    'TB-2.5-N': { name: 'Through terminal block 2.5 mm\u00b2, 2 conductors, blue (N)', example: 'WAGO 2002-1204', w: 5.2, h: 49, d: 33, railAt: 20,
      numbered: true, clamps: 2, kind: 'through', jumper: '2002-4' },
    'TB-2.5-Q': { name: 'Through terminal block 2.5 mm\u00b2, 4 conductors, grey', example: 'WAGO 2002-1401', w: 5.2, h: 70, d: 33, railAt: 31,
      numbered: true, clamps: 4, kind: 'through', jumper: '2002-4', body: WAGO_2002_4, model: wago('WAGO_2002-1401/2002-1401_HI.glb') },
    // 2002-1404: the 2002-1401 geometry with the housing colour set to blue.
    'TB-2.5-Q-N': { name: 'Through terminal block 2.5 mm\u00b2, 4 conductors, blue (N)', example: 'WAGO 2002-1404', w: 5.2, h: 70, d: 33, railAt: 31,
      numbered: true, clamps: 4, kind: 'through', jumper: '2002-4', body: WAGO_2002_4, model: wago('XD9_2002-1404/2002-1404_blue-from-2002-1401_HI.glb') },
    'TB-PE': { name: 'Ground terminal block 2.5 mm\u00b2, 2 conductors', example: 'WAGO 2002-1207', w: 5.2, h: 49, d: 33, railAt: 20,
      numbered: true, clamps: 2, kind: 'through', jumper: '2002-4' },
    'TB-PE-Q': { name: 'Ground terminal block 2.5 mm\u00b2, 4 conductors', example: 'WAGO 2002-1407', w: 5.2, h: 70, d: 33, railAt: 31,
      numbered: true, clamps: 4, kind: 'through', jumper: '2002-4', body: WAGO_2002_4, model: wago('WAGO_2002-1407/2002-1407_HI.glb') },
    'TB-FUSE-WSI': { name: 'Fuse terminal block 5 \u00d7 20 mm, pivoting holder, screw clamp, max. 6.3 A', example: 'Weidm\u00fcller WSI 4 1886580000', w: 8, h: 50.7, d: 46.5, railAt: 32.5,
      clamps: 2, kind: 'fuse', outline: { inset: 7, height: 0.72 } },
    'TB-DIODE-V3': { name: 'Function terminal block with diode 1N4007, screw clamp', example: 'Legrand Viking 3 037154', w: 5, h: 71.5, d: 46.5, railAt: 35.75,
      clamps: 2, kind: 'diode', outline: { inset: 8, height: 0.7 } },
    'END-PLATE': { name: 'End and intermediate plate 0.8 mm, 2-conductor', example: 'WAGO 2002-1291', w: 0.8, h: 49, d: 33, railAt: 20,
      model: wago('WAGO_2002-1291/2002-1291_HI.glb') },
    'END-PLATE-Q': { name: 'End and intermediate plate 0.8 mm, 4-conductor', example: 'WAGO 2002-1491', w: 0.8, h: 70, d: 33, railAt: 31,
      model: wago('WAGO_2002-1491/2002-1491_HI.glb') },
    'END-PLATE-V3': { name: 'End plate for Viking 3 function blocks, 2 mm', example: 'Legrand 037555', w: 2, h: 71.5, d: 46.5, railAt: 35.75 },
    'END-STOP': { name: 'End stop for TS 35 rail, screwless', example: 'WAGO 249-116', w: 6, h: 44, d: 35, railAt: 21,
      model: wago('WAGO_249-116/249-116_HI.glb') },
    // The clamp mapping of this block is not described for the clamp validator yet.
    'TB-PE-4': { name: 'Ground terminal block 4 mm\u00b2, 4 conductors, contact foot on the rail', example: 'WAGO 2004-1407', w: 6.2, h: 78.7, d: 39.5, railAt: 35,
      numbered: true, jumper: '2004-4', outline: { inset: [6, 18], height: 0.8 } },
    'END-PLATE-PE-4': { name: 'End and intermediate plate 1 mm, 4-conductor 2004', example: 'WAGO 2004-1491', w: 1, h: 78.7, d: 39.5, railAt: 35 },
    'STANDOFF': { name: 'Standoff column M4, hex', example: 'DREMEC 127X50 (8 mm AF, F-F 50 mm) + DZ-M4-KB-1506 (7 mm AF, M-F 15 mm), the brass one screwed straight into the steel one' }
  };
})();

// Push-in jumpers by code (series + number of ways): legs across the blocks along z, pins at
// y = 0 pointing into the pockets. pinZ = pin centres, width = model extent along z. Jumpers of
// a series without an entry here are drawn from the defaults.
Wiring.partsLibrary.jumpers = {
  '2002-402': { name: 'Push-in jumper, 2-way, 25 A', example: 'WAGO 2002-402', pinZ: [1.7, 6.92], width: 8.62,
    // cabinet3d-terminals.js sizes the jumper boxes to the model and mounts them on the floor of
    // the jumper pocket.
    model: { file: 'WAGO_2002-402/2002-402_HI.glb', axes: ['z', 'x', 'y'], plane: 0 } }
};

// Jumper body of the WAGO push-in series: thickness and height of the bar, leg width (sizes an
// unknown jumper), and the pin depth in the pocket.
Wiring.partsLibrary.jumperBody = { thickness: 3.9, height: 19, leg: 3.4, slotZ: 2.7 };

// Clamp entry depth of the measured bodies and the direction a conductor leaves a clamp: a top
// clamp along +x/+y at 15 degrees from the front; bottom clamps mirror x.
Wiring.partsLibrary.clampEntry = { entryZ: 2.8, leave: [0.259, 0.966] };
