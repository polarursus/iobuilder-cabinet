window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// The new tower (SW-MI-00024678_2026-12-11.STEP, SolidWorks, Metal Industry, its third
// iteration: the rotating tube's two side windows at the top closed, the cable buffer ring and
// its bracket added, the head no longer turned; the user 2026-12-09: this file is the authority,
// add what it lacks), cut into its parts by tools/step-to-glb.js (cad/TOWER_MI-24678/split.json),
// already in the site frame (the head tube and rain hood edited from the second iteration are
// turned back 3.45 deg so the window faces -Z). It shares the
// 61840 bearing and the main tube bottom with tower assembly 4, so the assembly 4 parts it lacks
// (mirror mount, supply ducts, mirror line) and the scanned mirror and camera stay where
// assembly 4 put them (tower-shell.js, tower-head.js, tower-poc.js); tower-fit.js fits them into
// it. bbox = the converted model's extent (cad/models.json) in that frame; lift P.dz stands the
// tower with its base plate on the ground (user 2026-12-10), and dims give the site heights.
Wiring.siteParts.mi = (function () {
  'use strict';

  const dir = 'TOWER_MI-24678';
  const P = Wiring.towerParams;
  const mi = (p) => Object.assign({ lift: P.dz, kicker: 'New tower (MI 24678)', model: { file: `${dir}/${p.id}.glb` } }, p);
  // Site heights of the converted frame's Y values (the tower stands on the ground, P.dz).
  const y = (v) => String(Math.round((v + P.dz) * 10) / 10);
  const Y = (a, b) => `Y ${y(a)}..${y(b)}`;

  return [
    mi({ id: 'mi-base-plate', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Base plate 450 x 450 x 15 (new tower)', dims: `square plate under the main tube, ${Y(218.7, 233.7)}`, bbox: [[-225, 218.7, -225], [225, 233.7, 225]] }),
    mi({ id: 'mi-base-ring', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Main tube foot ring on the base plate (new tower)', dims: `r 170.7..208.8 x 10, ${Y(233.7, 243.7)}`, bbox: [[-209, 233.7, -209], [209, 243.7, 209]] }),
    mi({ id: 'mi-main-tube', group: 'tower', moves: 'stationary', material: 'powder-white', colour: '#e4edf6', label: 'Main tube 368 x 10 (new tower)', dims: `368 x 10 tube, ${Y(243.7, 843.7)}; two openings towards the box for the loop sized for 120 m3/h (user 2026-12-14, proposal to Metal Industry): D147 supply (DN 125 stub) centred at ${y(735)}, radial, and D122 return (DN 100 stub) centred at ${y(309)}, radial into the motor space; the file's D110 return (${Y(283.7, 393.7)}) and D120 supply (${Y(563.7, 683.7)}) filled (Calc/tower-2026-12-14/main_tube.py)`, bbox: [[-184, 243.7, -183.4], [184, 843.7, 184]] }),
    mi({ id: 'mi-motor-deck', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Motor deck D260 x 10 (new tower): gearbox mount', dims: `D260 x 10 at ${Y(353.9, 363.9)}, on four posts from the base plate`, bbox: [[-130, 353.9, -130], [130, 363.9, 130]] }),
    mi({ id: 'mi-post', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Four posts between the base plate and the motor deck (new tower)', dims: `20 x 20, ${Y(230.7, 358.9)}`, bbox: [[-87.8, 230.7, -87.8], [87.8, 358.9, 87.8]] }),
    mi({ id: 'mi-gearbox', group: 'tower', moves: 'stationary', colour: '#8c949e', label: 'Strain wave gear KOFON KBG-HF-25 (new tower)', dims: `D115 component set with its fixing parts, ${Y(355.2, 405.2)}`, bbox: [[-57.5, 355.2, -57.3], [57.5, 405.2, 57.3]] }),
    mi({ id: 'mi-motor', group: 'tower', moves: 'stationary', colour: '#3d4249', label: 'Servo motor ELM1H-0400MA60F (new tower)', dims: `Leadshine ELM1H 400 W, under the deck on the gearbox input, ${Y(266.9, 385.7)}`, bbox: [[-30.1, 266.9, -40.5], [30, 385.7, 30]] }),
    mi({ id: 'mi-tube-disc', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Rotating tube base disc D203 x 10 (new tower)', dims: `${Y(401.7, 411.7)}, on the gearbox output`, bbox: [[-101.5, 401.7, -101.5], [101.5, 411.7, 101.5]] }),
    mi({ id: 'mi-rot-tube', group: 'head', moves: 'rotating', material: 'stainless-brushed', colour: '#c7ccd1', label: 'Rotating tube 203 x 8, machined (new tower)', dims: `203 x 8 (bore D187), ${Y(408.7, 878.7)}, up to the head floor; four windows low (${Y(440, 562)}) and one at the top on the box side at home (${Y(630, 734)}, 34 deg): the two side windows at the top are closed in the 12-11 file for the air flow`, bbox: [[-101.5, 408.7, -101.5], [101.5, 878.7, 101.5]] }),
    mi({ id: 'mi-camera-holder', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#3b3f44', label: 'Camera holder on the base disc (new tower)', dims: `${Y(411.7, 529)}`, bbox: [[-63, 411.7, -38.2], [63, 529, 46.8]] }),
    mi({ id: 'mi-lens-support', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#3b3f44', label: 'Lens support (new tower)', dims: `${Y(649.2, 697.7)} on the box side of the lens, 8.5 mm lower than in the second iteration`, bbox: [[-64.4, 649.2, 69.7], [64.4, 697.7, 109]] }),
    mi({ id: 'mi-bearing', group: 'tower', moves: 'stationary', colour: '#99a1ab', label: 'Bearing 61840 (new tower)', dims: `D250 x D200 x 24 at ${Y(842.7, 866.7)} (the reference shared with tower assembly 4)`, bbox: [[-124.9, 842.7, -124.7], [124.9, 866.7, 124.7]] }),
    mi({ id: 'mi-housing', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Bearing housing in the main tube top (new tower)', dims: `r 116.7..184, ${Y(838.7, 872.7)}; two kidney openings through it on the window side`, bbox: [[-184, 838.7, -184], [184, 872.7, 184]] }),
    mi({ id: 'mi-inner-ring', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Ring on the bearing inner race (new tower)', dims: `r ..133 x 5, ${Y(866.7, 871.7)}`, bbox: [[-133, 866.7, -133], [133, 871.7, 133]] }),
    mi({ id: 'mi-v-ring', group: 'head', moves: 'rotating', colour: '#2b2e33', label: 'V-ring seal 350 VL R (new tower)', dims: `${Y(865.7, 873.7)} under the head floor`, bbox: [[-175.9, 865.7, -175.9], [175.9, 873.7, 175.9]] }),
    mi({ id: 'mi-head-floor', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Head floor D419 x 8 (new tower)', dims: `inner ring r 93..140 and outer ring r 162..209.5 joined by spokes, ${Y(873.7, 881.7)}`, bbox: [[-209.5, 873.7, -209.5], [209.5, 881.7, 209.5]] }),
    mi({ id: 'mi-floor-plate', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Two plates under the head floor on the window side (new tower)', dims: `3 mm, ${Y(870.8, 873.7)}`, bbox: [[-117.3, 870.8, -165.8], [129.9, 873.7, -83]] }),
    mi({ id: 'mi-skirt', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#e4edf6', label: 'Skirt over the main tube top (new tower)', dims: `r 187..197, ${Y(823.7, 873.7)}`, bbox: [[-197, 823.7, -196.3], [197, 873.7, 196.3]] }),
    mi({ id: 'mi-head-tube', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#e4edf6', label: 'Top cover tube 419 x 5 (new tower)', dims: `419 x 5, ${Y(881.7, 1196.6)}, cut at 15 deg, window cut-out towards -Z`, bbox: [[-209.5, 881.7, -209.5], [209.5, 1196.6, 209.5]] }),
    mi({ id: 'mi-roof', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#e4edf6', label: 'Roof on the sloped cut (new tower)', dims: `${Y(1085, 1199.1)}: high over the window, 15 deg`, bbox: [[-207.3, 1085, -207.6], [207.4, 1199.1, 208.3]] }),
    mi({ id: 'mi-window-frame', layer: 'earlier-fittings', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#8d969f', label: 'Window frame (new tower)', dims: `${Y(915.7, 1177.9)}, z -220..-152`, bbox: [[-146.2, 915.7, -220.1], [146.2, 1177.9, -151.7]] }),
    mi({ id: 'mi-window-seat', layer: 'earlier-fittings', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#8d969f', label: 'Window seat plate (new tower)', dims: `3 mm, ${Y(960.7, 1152.7)}`, bbox: [[-96, 960.7, -214.1], [96, 1152.7, -211.1]] }),
    mi({ id: 'mi-rain-hood', layer: 'earlier-fittings', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#e4edf6', label: 'Rain hood over the window (new tower; run on to the head tube for the recessed window)', dims: `${Y(1043.7, 1175.7)}, out to z -277: the MI hood 6 mm higher, its plate and cheeks run on to the tube (back edge 0.5 mm off it), a tab on each cheek with two M4 into the tube (Calc/window-2026-12-11/hood.py)`, bbox: [[-128.1, 1043.7, -276.6], [128.1, 1175.7, -167.7]] }),
    mi({ id: 'mi-pane', layer: 'earlier-fittings', group: 'head', moves: 'rotating', material: 'glass', colour: '#bfe6f5', label: 'Optical pane NiSi 6.6 x 6.6 in (new tower)', dims: `167.6 x 167.6, centre at Y ${y(1056.7)}`, bbox: [[-83.8, 972.9, -218.1], [83.8, 1140.6, -214.1]] }),
    mi({ id: 'mi-limit-sensors', group: 'tower', moves: 'stationary', colour: '#4b5056', label: 'Home and limit sensors with brackets (new tower)', dims: `${Y(331.9, 401.7)}`, bbox: [[-105.9, 331.9, -76.1], [101.5, 401.7, 106.6]] }),
    mi({ id: 'mi-cable-buffer', group: 'tower', moves: 'stationary', colour: '#4b5056', label: 'Cable buffer (new tower, 12-11 file)', dims: `ring r 135..169 x 40, ${Y(278.7, 318.7)}: the space the cables between the turning and the standing part wind in (user 2026-12-12)`, bbox: [[-169, 278.7, -169], [169, 318.7, 169]] }),
    mi({ id: 'mi-cable-bracket', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Cable bracket under the rotating tube base disc (new tower, 12-11 file)', dims: `r 50..160 on the window side, ${Y(318.7, 401.7)}, 30 mm wide`, bbox: [[-15, 318.7, -160], [15, 401.7, -50]] }),
    mi({ id: 'mi-camera-placeholder', group: 'head', moves: 'rotating', colour: '#55595e', label: 'Camera and lens placeholder of the new tower file (simple solids)', dims: `${Y(480.5, 693.6)}; the drawn camera is the 3D scan`, bbox: [[-30.1, 480.5, -30.3], [30.9, 693.6, 69.7]], layer: 'mi-placeholder' })
  ];
})();
