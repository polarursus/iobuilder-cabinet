window.Wiring = window.Wiring || {};

// Surroundings and weather of the rendered 3D view (engine/cabinet3d-render.js, scenery-geom.js):
// a generic airport apron in the site frame of site.js (mm, Y up, ground at Y 0). Display only:
// no input of the air study or any other calculation, no lengths, and not part of the unit's
// geometry (hard rule 10 is about the unit). No real airport layout, no marks of any company.
// The place (where the PoC was tested) is used only in the page, to compute the sun.
// Sun of the study: the summer cases give 62 deg elevation and the sun on the window
// (tower-network.js CASES, July at noon); at this place the noon sun stands at 62 deg on
// 10 July, azimuth 180 deg, and the 600 W/m2 on the window need the window to face the sun, so
// the window (towards -Z at home) faces south: north is +Z in the site frame.
Wiring.scenery = (function () {
  'use strict';

  const KM = 1e6;
  const M = 1000;

  return {
    location: { lat: 50.04267, lon: 8.548963 },
    north: [0, 1],
    ground: { radius: 1.2 * KM, material: 'grass' },
    areas: [
      // Apron the unit stands on (5 m slabs) and the taxiway beyond a grass strip, on the south.
      { outline: [[-60 * M, -18 * M], [60 * M, -18 * M], [60 * M, 30 * M], [-60 * M, 30 * M]], material: 'concrete', scale: 5 * M },
      { outline: [[-400 * M, -46 * M], [400 * M, -46 * M], [400 * M, -24 * M], [-400 * M, -24 * M]], material: 'concrete', colour: '#a7a59f', scale: 7.5 * M }
    ],
    lines: [
      { points: [[-400 * M, -35 * M], [400 * M, -35 * M]], width: 150 },
      // Lead-in line from the taxiway onto the apron, ending in front of the window.
      { points: [[-70 * M, -35 * M], [-40 * M, -35 * M], [-28 * M, -33.5 * M], [-18 * M, -29 * M], [-11 * M, -23 * M], [-7 * M, -17 * M], [-6 * M, -10 * M], [-6 * M, -6 * M]], width: 150 }
    ],
    lights: [
      { from: [-200 * M, -24.6 * M], to: [200 * M, -24.6 * M], spacing: 30 * M, colour: '#2d6cff', height: 350 },
      { from: [-200 * M, -45.4 * M], to: [200 * M, -45.4 * M], spacing: 30 * M, colour: '#2d6cff', height: 350 }
    ],
    masts: [
      { at: [-55 * M, 28 * M], height: 20 * M, aim: [-6 * M, -4 * M] },
      { at: [55 * M, 28 * M], height: 20 * M, aim: [6 * M, -4 * M] }
    ],
    // Generic hangar silhouettes on the horizon (azimuth from north, deg).
    hangars: [
      { azimuth: 200, distance: 0.52 * KM, width: 90 * M, depth: 70 * M, height: 28 * M },
      { azimuth: 236, distance: 0.6 * KM, width: 120 * M, depth: 80 * M, height: 32 * M },
      { azimuth: 158, distance: 0.7 * KM, width: 70 * M, depth: 60 * M, height: 22 * M },
      { azimuth: 22, distance: 0.65 * KM, width: 100 * M, depth: 70 * M, height: 26 * M },
      { azimuth: 330, distance: 0.8 * KM, width: 140 * M, depth: 90 * M, height: 34 * M },
      { azimuth: 82, distance: 0.9 * KM, width: 60 * M, depth: 50 * M, height: 18 * M }
    ],
    // Clock: Central European Time with the EU summer time rule; the prevailing wind comes from
    // the south-west (deg from north), for the drift of rain and snow.
    timezone: { utc: 1, dst: 'eu' },
    windFrom: 240,
    // The environment the page opens with: the summer peak case.
    env: { dayOfYear: 191, hour: 13.5, tOut: 45, rh: 20, cloud: 0, precip: { kind: 'none', rate: 0 }, wind: 1, visibility: 30 },
    // Environment of each case of the air study (tower-network.js CASES, DECISIONS
    // site-net-cases), keyed by the case id that starts every run id: the points the sliders snap
    // to while the estimator (Wiring.simEstimate) is not there. Sun times as view-render-sun:
    // summer cases on 10 July at the solar noon (13:31 local summer time); the winter cases at
    // night, with the study's ambient, humidity and wind; fog at 120 m visibility.
    caseEnv: {
      'summer-peak': { dayOfYear: 191, hour: 13.5, tOut: 45, rh: 20, cloud: 0, precip: { kind: 'none', rate: 0 }, wind: 1, visibility: 30 },
      'summer-humid': { dayOfYear: 191, hour: 13.5, tOut: 32, rh: 70, cloud: 0.35, precip: { kind: 'none', rate: 0 }, wind: 1, visibility: 8 },
      'winter-night': { dayOfYear: 14, hour: 22, tOut: -20, rh: 80, cloud: 0, precip: { kind: 'none', rate: 0 }, wind: 5, visibility: 30 },
      'winter-fog': { dayOfYear: 344, hour: 20, tOut: 0, rh: 95, cloud: 1, precip: { kind: 'none', rate: 0 }, wind: 2, visibility: 0.12 }
    }
  };
})();
