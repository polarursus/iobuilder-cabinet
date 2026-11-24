window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// PoC drive and optics, cut from the PoC STEP into one model per part by tools/step-to-glb.js
// (cad/TOWER_LH-POC-ASSY3/split.json), already in the site frame at the PoC lift of 375 mm; they
// move with the drive chain (lift = towerParams.dz). bbox = the converted model's extent
// (cad/models.json), used for the box drawn until the models load and for picking. The printed
// PoC tube is replaced by the metal tube (tower-inside.js), which takes its arched openings and
// base disc; the PoC tube, frame, plates and plexiglass are a see-through comparison layer.
Wiring.siteParts.poc = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const dir = 'TOWER_LH-POC-ASSY3';
  const part = (id, label, moves, colour, bbox, extra) => Object.assign({
    id, label, group: 'tower', moves, colour, bbox, lift: P.dz, kicker: 'PoC part',
    model: { file: `${dir}/${id}.glb` }
  }, extra || {});

  return [
    part('poc-motor-a6m60', 'A6M60 400 W servo motor (PoC)', 'stationary', '#3d4249', [[-30, 202.5, -30], [30, 349.7, 37.9]], { note: 'connector side turned towards the conduit: assumed' }),
    part('poc-motor-frame', 'Motor frame, 20x20 profiles (PoC)', 'stationary', '#b8bfc7', [[-85, 152.7, -85], [85, 352.7, 85]], { material: 'aluminium' }),
    part('poc-spacer', 'PET-CF spacer on the gearbox output (PoC)', 'rotating', '#33383d', [[-35.7, 380.7, -36], [35.7, 406.2, 36]], { note: 'overlaps the older tube base disc by 5.5 mm in the PoC exports' }),
    part('poc-camera', 'Sony a7 III with cradle (PoC)', 'rotating', '#292b30', [[-82.7, 401.7, -59.1], [63.5, 588.7, 45.7]]),
    part('poc-lens', 'FE 600 mm f/4 GM lens with support (PoC)', 'rotating', '#e6e3d9', [[-81.8, 567.2, -81.2], [81.8, 1019.7, 105]]),
    part('poc-bearing-housing', '61840 bearing and housing (PoC)', 'stationary', '#99a1ab', [[-151.2, 835.7, -152], [151.2, 873.7, 152]], { material: 'aluminium' }),
    part('poc-platform', 'Rotating platform, V-ring, inner ring (PoC)', 'rotating', '#8099b8', [[-163, 842.7, -163], [163, 889.7, 163]]),
    part('poc-mirror-mount', 'Mirror mount and fixing plug (PoC)', 'rotating', '#6b8099', [[-104.2, 889.7, 13.2], [104.2, 1139.7, 142.5]]),
    part('poc-mirror', '45 deg mirror (PoC)', 'rotating', '#cce6f7', [[-68.8, 1026.3, -68.4], [67.4, 1164, 96.5]], { material: 'mirror' }),
    part('poc-tube', 'PoC printed tube (two halves) with base disc: the reference of the arched openings', 'ghost', '#8ca8c7', [[-111.5, 383.3, -111.5], [111.5, 883.7, 111.5]], {
      layer: 'poc-frame', alpha: 0.12, edges: false, model: { file: `${dir}/poc-tube.glb`, opacity: 0.22 }
    }),
    part('poc-frame-ghost', 'PoC frame, plates and plexiglass (replaced in the MVP)', 'ghost', '#8c9ebf', [[-350, 57.7, -350], [350, 850.7, 350]], {
      layer: 'poc-frame', alpha: 0.12, edges: false, model: { file: `${dir}/poc-frame-ghost.glb`, opacity: 0.18 }
    })
  ];
})();
