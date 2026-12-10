window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// PoC drive and optics, cut from the PoC STEP into one model per part by tools/step-to-glb.js
// (cad/TOWER_LH-POC-ASSY3/split.json), already in the site frame at the PoC lift of 375 mm; they
// move with the drive chain (lift = towerParams.dz). bbox = the converted model's extent
// (cad/models.json), used for the box drawn until the models load and for picking. The printed
// PoC tube is replaced by the metal tube (tower-inside.js), which takes its arched openings and
// base disc; the PoC tube, frame, plates and plexiglass are a see-through comparison layer.
// The drawn optics are the 3D scans of the real camera stack (Sony a9 III, 1.4x teleconverter,
// FE 600 mm F4 GM) and of the 136 mm mirror (cad/TOWER_OPTICS_SCAN, fit.json; layer Scanned
// optics): the camera stack on the PoC pose, the mirror where the user's tower assembly 4 puts
// it (fit.json mirrorAssy4); the PoC STEP camera, lens and mirror stay as the fallback
// (layer PoC optics, off). The mirror's flat reflecting face is rebuilt (tools/scan-fill-face.js)
// and drawn in its own source colour (d0dae2 as the loader reads it), which takes the mirror
// surface; the scanned back takes the aluminium one.
Wiring.siteParts.poc = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const dir = 'TOWER_LH-POC-ASSY3';
  const part = (id, label, moves, colour, bbox, extra) => Object.assign({
    id, label, group: 'tower', moves, colour, bbox, lift: P.dz, kicker: 'PoC part',
    model: { file: `${dir}/${id}.glb` }
  }, extra || {});

  // Scanned optics (tools/scan-clean.py, tools/scan-to-glb.js), in the site frame at the PoC lift;
  // a light copy of each (about 40 000 and 15 000 triangles) lies beside it for the air study.
  const scan = (id, label, bbox, extra) => Object.assign({
    id, label, group: 'tower', moves: 'rotating', colour: '#d9dde1', bbox, lift: P.dz, kicker: '3D scan', layer: 'scan-optics',
    model: { file: `TOWER_OPTICS_SCAN/${id}.glb` }
  }, extra || {});

  return [
    part('poc-motor-a6m60', 'A6M60 400 W servo motor (PoC)', 'stationary', '#3d4249', [[-30, 202.5, -30], [30, 349.7, 37.9]], { note: 'connector side turned towards the conduit: assumed' }),
    part('poc-motor-frame', 'Motor frame, 20x20 profiles (PoC)', 'stationary', '#b8bfc7', [[-85, 152.7, -85], [85, 352.7, 85]], { material: 'aluminium' }),
    part('poc-spacer', 'Spacer on the gearbox output (PoC shape; MVP: turned aluminium)', 'rotating', '#33383d', [[-35.7, 380.7, -36], [35.7, 406.2, 36]], { note: 'overlaps the older tube base disc by 5.5 mm in the PoC exports' }),
    part('poc-camera', 'Sony a7 III with cradle (PoC)', 'rotating', '#292b30', [[-82.7, 401.7, -59.1], [63.5, 588.7, 45.7]], { layer: 'poc-optics' }),
    part('poc-lens', 'FE 600 mm f/4 GM lens with support (PoC)', 'rotating', '#e6e3d9', [[-81.8, 567.2, -81.2], [81.8, 1019.7, 105]], { layer: 'poc-optics' }),
    part('poc-bearing-housing', '61840 bearing and housing (PoC)', 'stationary', '#99a1ab', [[-151.2, 835.7, -152], [151.2, 873.7, 152]], { material: 'aluminium' }),
    part('poc-platform', 'Rotating platform, V-ring, inner ring (PoC; assembly 4 replaces the plate by a D264 one inside the ring channel)', 'rotating', '#8099b8', [[-163, 842.7, -163], [163, 889.7, 163]], {
      layer: 'poc-frame', alpha: 0.12, edges: false, model: { file: `${dir}/poc-platform.glb`, opacity: 0.22 }
    }),
    part('assy4-platform', 'Rotating platform plate D264 with its screws (tower assembly 4)', 'rotating', '#8099b8', [[-132, 859.7, -132], [132, 893.7, 132]], {
      kicker: 'Tower assembly 4', model: { file: 'TOWER_LHP-ASSY4/assy4-platform.glb' }
    }),
    part('poc-mirror-mount', 'Mirror mount and fixing plug (PoC; assembly 4 has its own mount)', 'rotating', '#6b8099', [[-104.2, 889.7, 13.2], [104.2, 1139.7, 142.5]], { layer: 'poc-optics' }),
    part('poc-mirror', '45 deg mirror (PoC)', 'rotating', '#cce6f7', [[-68.8, 1026.3, -68.4], [67.4, 1164, 96.5]], { material: 'mirror', layer: 'poc-optics' }),
    // The new tower's second iteration holds the camera 35 mm lower (its lens support moved by
    // that), so the scan follows it.
    scan('scan-camera-lens', 'Sony a9 III + 1.4x teleconverter + FE 600 mm F4 GM (3D scan)', [[-93.8, 490.6, -93.8], [93.8, 1017.6, 93.8]], { lift: P.dz - 35, note: 'scan of the real stack placed on the PoC lens (barrel profile) and camera (body silhouette); the body sits 24 mm lower than the PoC a7 III; lowered 35 mm with the new tower\'s lens support (2026-12-10 iteration)' }),
    // The mirror sits on the user's mount 3, whose base plate stands on the new head floor
    // (Y 881.7), 8 mm lower than the assembly 4 mount on its top holder (889.7), and which is
    // shortened by 40 mm for the lower window (tower-fit.js); the mount carries the mirror's
    // boss where the assembly 4 mount did.
    scan('scan-mirror', '136 mm mirror (3D scan, reflecting face rebuilt) on mount 3', [[-69.2, 1036.6, -71.4], [67.6, 1174, 93.9]], {
      lift: P.dz - 48,
      material: { default: 'aluminium', colours: { d0dae2: 'mirror' } },
      note: 'scan of the real mirror with its ribbed back and boss, placed as in the tower assembly 4 (fit.json mirrorAssy4: 9.6 mm above the PoC pose), lowered 8 mm with its mount onto the new head floor and 40 mm more with the shortened mount; the reflecting face, missing from the scan, is rebuilt flat on the scanned edge (fit.json face)'
    }),
    part('poc-tube', 'PoC printed tube (two halves) with base disc: the reference of the arched openings', 'ghost', '#8ca8c7', [[-111.5, 383.3, -111.5], [111.5, 883.7, 111.5]], {
      layer: 'poc-frame', alpha: 0.12, edges: false, model: { file: `${dir}/poc-tube.glb`, opacity: 0.22 }
    }),
    part('poc-frame-ghost', 'PoC frame, plates and plexiglass (replaced in the MVP)', 'ghost', '#8c9ebf', [[-350, 57.7, -350], [350, 850.7, 350]], {
      layer: 'poc-frame', alpha: 0.12, edges: false, model: { file: `${dir}/poc-frame-ghost.glb`, opacity: 0.18 }
    })
  ];
})();
