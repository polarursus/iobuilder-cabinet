window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// The new tower (SW-MI-00024678_2026-12-09_v1.STEP, SolidWorks, Metal Industry; the user
// 2026-12-09: this file is the authority, add what it lacks), cut into its parts by
// tools/step-to-glb.js (cad/TOWER_MI-24678/split.json), already in the site frame. It shares the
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
    mi({ id: 'mi-main-tube', group: 'tower', moves: 'stationary', material: 'powder-white', colour: '#e4edf6', label: 'Main tube 368 x 10 (new tower)', dims: `368 x 10 tube, ${Y(243.7, 843.7)}; two openings towards the box: D110 return at ${Y(283.7, 393.7)} and D120 supply at ${Y(563.7, 683.7)} (measured on the model)`, bbox: [[-184, 243.7, -183.4], [184, 843.7, 184]] }),
    mi({ id: 'mi-motor-deck', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Motor deck D260 x 10 (new tower): gearbox mount', dims: `D260 x 10 at ${Y(373.7, 383.7)}, on a post from the base plate`, bbox: [[-130, 373.7, -130], [130, 383.7, 130]] }),
    mi({ id: 'mi-post', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Post between the base plate and the motor deck (new tower)', dims: `20 x 20, ${Y(230.7, 378.7)}; the file holds one`, bbox: [[67.8, 230.7, 67.8], [87.8, 378.7, 87.8]] }),
    mi({ id: 'mi-gearbox', group: 'tower', moves: 'stationary', colour: '#8c949e', label: 'Strain wave gear KB(G)-MC-25 (new tower)', dims: `KOFON KB(G)-MC-25 component set with its fixing parts, ${Y(361.7, 410.7)}`, bbox: [[-53.5, 361.7, -53.1], [53.5, 410.7, 53.1]] }),
    mi({ id: 'mi-motor-flange', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Motor adapter flange (new tower)', dims: `D63 x 12 at ${Y(347.7, 359.7)}`, bbox: [[-31.6, 347.7, -31.6], [31.6, 359.7, 31.6]] }),
    mi({ id: 'mi-motor', group: 'tower', moves: 'stationary', colour: '#3d4249', label: 'Servo motor ELM1H-0400MA60F (new tower)', dims: `Leadshine ELM1H 400 W, hanging under the gearbox, ${Y(258.9, 377.7)}`, bbox: [[-31.6, 258.9, -31.6], [32.2, 377.7, 40.9]] }),
    mi({ id: 'mi-hub', group: 'head', moves: 'rotating', colour: '#99a1ab', label: 'Output hub (new tower)', dims: `D22 on the gearbox output, ${Y(398.7, 411.5)}`, bbox: [[-10.9, 398.7, -11], [10.9, 411.5, 11]] }),
    mi({ id: 'mi-tube-disc', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Rotating tube base disc D203 x 10 (new tower)', dims: `${Y(401.7, 411.7)}, on the gearbox output`, bbox: [[-101.5, 401.7, -101.5], [101.5, 411.7, 101.5]] }),
    mi({ id: 'mi-rot-tube', group: 'head', moves: 'rotating', material: 'stainless-brushed', colour: '#c7ccd1', label: 'Rotating tube 203 x 8, machined (new tower)', dims: `203 x 8 (bore D186.4), ${Y(408.7, 878.7)}, up to the head floor`, bbox: [[-101.5, 408.7, -101.5], [101.5, 878.7, 101.5]] }),
    mi({ id: 'mi-camera-holder', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#3b3f44', label: 'Camera holder on the base disc (new tower)', dims: `${Y(411.7, 578)}`, bbox: [[-63, 411.7, -38.2], [63, 578, 46.8]] }),
    mi({ id: 'mi-lens-support', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#3b3f44', label: 'Lens support (new tower)', dims: `${Y(692.7, 741.2)} on the box side of the lens`, bbox: [[-64.4, 692.7, 69.7], [64.4, 741.2, 109]] }),
    mi({ id: 'mi-bearing', group: 'tower', moves: 'stationary', colour: '#99a1ab', label: 'Bearing 61840 (new tower)', dims: `D250 x D200 x 24 at ${Y(842.7, 866.7)} (the reference shared with tower assembly 4)`, bbox: [[-125, 842.7, -125], [125, 866.7, 125]] }),
    mi({ id: 'mi-housing', group: 'tower', moves: 'stationary', material: 'powder-grey', colour: '#b7bec6', label: 'Bearing housing in the main tube top (new tower)', dims: `r 116.7..184, ${Y(838.7, 872.7)}; two kidney openings through it on the window side`, bbox: [[-184, 838.7, -184], [184, 872.7, 184]] }),
    mi({ id: 'mi-inner-ring', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Ring on the bearing inner race (new tower)', dims: `r ..133 x 5, ${Y(866.7, 871.7)}`, bbox: [[-133, 866.7, -133], [133, 871.7, 133]] }),
    mi({ id: 'mi-v-ring', group: 'head', moves: 'rotating', colour: '#2b2e33', label: 'V-ring seal 350 VL R (new tower)', dims: `${Y(865.7, 873.7)} under the head floor`, bbox: [[-175.4, 865.7, -175.4], [175.4, 873.7, 175.4]] }),
    mi({ id: 'mi-head-floor', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Head floor D419 x 8 (new tower)', dims: `r 99.8..209.5, ${Y(873.7, 881.7)}; six kidney openings`, bbox: [[-209.5, 873.7, -209.5], [209.5, 881.7, 209.5]] }),
    mi({ id: 'mi-floor-plate', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#b7bec6', label: 'Plate under the head floor on the window side (new tower)', dims: `3 mm, ${Y(870.7, 873.7)}`, bbox: [[-123.9, 870.7, -165], [-1.4, 873.7, -89.7]] }),
    mi({ id: 'mi-skirt', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#e4edf6', label: 'Skirt over the main tube top (new tower)', dims: `r 186.7..197, ${Y(793.7, 873.7)}`, bbox: [[-197, 793.7, -196.3], [197, 873.7, 196.3]] }),
    mi({ id: 'mi-head-tube', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#e4edf6', label: 'Top cover tube 419 x 5 (new tower)', dims: `419 x 5, ${Y(881.7, 1206.6)}, window cut-out towards -Z`, bbox: [[-209.5, 881.7, -209.5], [209.5, 1206.6, 209.5]] }),
    mi({ id: 'mi-roof', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#e4edf6', label: 'Roof on the sloped cut (new tower)', dims: `${Y(1133.2, 1209.3)}: high over the window, about 10.4 deg`, bbox: [[-207.3, 1133.2, -207.5], [207.5, 1209.3, 208.1]] }),
    mi({ id: 'mi-window-frame', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#8d969f', label: 'Window frame (new tower)', dims: `${Y(930.6, 1192.9)}, z -220..-152`, bbox: [[-146.2, 930.6, -220.1], [146.2, 1192.9, -151.7]] }),
    mi({ id: 'mi-window-seat', group: 'head', moves: 'rotating', material: 'powder-grey', colour: '#8d969f', label: 'Window seat plate (new tower)', dims: `3 mm, ${Y(975.7, 1167.7)}`, bbox: [[-96, 975.7, -214.1], [96, 1167.7, -211.1]] }),
    mi({ id: 'mi-rain-hood', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#e4edf6', label: 'Rain hood over the window (new tower)', dims: `${Y(1052.7, 1174.6)}, out to z -269`, bbox: [[-106.5, 1052.7, -268.9], [106.5, 1174.6, -220.1]] }),
    mi({ id: 'mi-pane', group: 'head', moves: 'rotating', material: 'glass', colour: '#bfe6f5', label: 'Optical pane NiSi 6.6 x 6.6 in (new tower)', dims: `167.6 x 167.6, centre at Y ${y(1071.7)}`, bbox: [[-83.8, 987.9, -218.1], [83.8, 1155.5, -214.1]] }),
    mi({ id: 'mi-limit-sensors', group: 'tower', moves: 'stationary', colour: '#4b5056', label: 'Home and limit sensors: two Omron E2B-S08KN04 and a switch with brackets (new tower)', dims: `r 77..92 at ${Y(351.7, 401.7)}`, bbox: [[-92.1, 351.7, -77.2], [88.3, 401.7, 22.4]] }),
    mi({ id: 'mi-limit-cam', group: 'head', moves: 'rotating', colour: '#99a1ab', label: 'Cam plate under the base disc (new tower)', dims: `2 mm, ${Y(399.7, 401.7)}`, bbox: [[9.8, 399.7, 68.8], [37, 401.7, 97]] }),
    mi({ id: 'mi-camera-placeholder', group: 'head', moves: 'rotating', colour: '#55595e', label: 'Camera and lens placeholder of the new tower file (simple solids)', dims: `${Y(515.4, 728.6)}; the drawn camera is the 3D scan`, bbox: [[-30.1, 515.4, -30.3], [30.9, 728.6, 69.7]], layer: 'mi-placeholder' })
  ];
})();
