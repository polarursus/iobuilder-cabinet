// The evolved air fittings of the lh-mvp tower (tools/fitgen): the parts that stay, the frame,
// the bore the ducts stay in. Node only. Chain frame (the converted MI models; site Y = chain +
// Wiring.towerParams.dz), mm, phi 0 = +z (box side), phi 180 = the window.
'use strict';

module.exports = {
  // Head travel +-90 deg with the limit switches 5 deg beyond (DECISIONS site-travel-90).
  travelDeg: 95,
  // Clearance of a duct to the parts turning against it.
  clearance: 5,
  h: 2,
  box: { x: [-220, 220], y: [228, 1204], z: [-224, 220] },
  // Parts that stay, by frame (Wiring.siteParts ids; the scans with the lifts of tower-poc.js).
  keep: {
    // the cable cassette round the gearbox (tower-loop.js) and the end stops and sensors
    // (tower-stops.js) in place of MI's cable buffer, bracket and limit sensors (user 2026-12-14)
    stationary: ['mi-base-plate', 'mi-base-ring', 'mi-main-tube', 'mi-motor-deck', 'mi-post', 'mi-gearbox', 'mi-motor', 'mi-bearing', 'mi-housing',
      'loop-tray', 'loop-clamp-wall', 'loop-band-exit', 'stop-block-plus', 'stop-block-minus', 'limit-sensor-plus', 'limit-sensor-minus'],
    rotating: ['mi-tube-disc', 'mi-rot-tube', 'loop-hub', 'loop-clamp-hub', 'loop-band-riser', 'limit-cam-ring', 'stop-dog', 'mi-camera-holder', 'mi-lens-support', 'mi-inner-ring', 'mi-v-ring', 'mi-floor-plate', 'mi-head-floor', 'mi-skirt', 'mi-head-tube', 'mi-roof', 'mi-rain-hood', 'mi-window-frame', 'mi-window-seat', 'mi-pane', 'mount3-mirror-mount', 'scan-camera-lens', 'scan-mirror']
  },
  // Open scans flooded layer by layer across Y (as tower-sim.js does).
  slices: { 'scan-camera-lens': 1 },
  // The fittings the generator replaces (tower-fit.js) and the linings it refits.
  replaced: ['fit-inline', 'fit-y-branch', 'fit-ring-channel', 'fit-mirror-line', 'fit-mirror-line-cap', 'fit-return-channel', 'fit-supply-seal', 'fit-return-seal', 'fit-return-stub', 'fit-lining-tube', 'fit-lining-head', 'fit-lining-roof'],
  // The bore by frame: inside the 19 mm lining where it runs unbroken (main tube 243.7..798.7,
  // head tube from 904.5), the bare wall elsewhere; the rotating tube's inside (camera branch).
  envelope: {
    // The lining is cut on the box side (phi -45..45) from chain 290 to 445, so the return
    // collector passes the cassette's tray (r up to 155.5 from the deck to the disc) in its place
    // (user 2026-12-14, the return drawn from the motor space as before).
    stationary: [{ y0: 228, y1: 243.7, rMax: 174 }, { y0: 243.7, y1: 798.7, rMax: 155 }, { y0: 798.7, y1: 845, rMax: 174 }, { y0: 290, y1: 445, rMax: 173, phi: [315, 45] }],
    // The window tunnel through the head tube wall to the pane (the lining's cut-out there).
    rotating: [{ y0: 408, y1: 882, rMax: 101.5 }, { y0: 873.7, y1: 904.5, rMax: 199.5 }, { y0: 904.5, y1: 1204, rMax: 185.5 }, { y0: 904.5, y1: 1177.9, rMax: 216, phi: [134, 226] }]
  },
  // Keep-outs (chain frame prims): the camera's beam, from the lens front (Y 982) up to the
  // mirror and from the mirror out through the pane (pane 972.9..1140.6, x +-83.8, z -214.1).
  keepout: {
    rotating: [{ cyl: { r: 84, a: [0, 978, 0], b: [0, 1060, 0] } }, { box: [-86, 86, 970, 1143, -216, 0] }]
  },
  seeds: {
    stationary: [[0, 600, 130], [0, 300, 150]],
    rotating: [[170, 1000, 0], [0, 550, 85]]
  }
};
