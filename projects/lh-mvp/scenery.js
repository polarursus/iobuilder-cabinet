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
    // The cases of the air study (tower-network.js CASES, DECISIONS site-net-cases); keys are
    // the case ids, so a run of the air result picks its weather.
    defaultWeather: 'summer-peak',
    weather: {
      'summer-peak': { title: 'Summer peak: +45 C, clear sky, sun on the window', time: '2026-07-10T11:31:00Z', sky: 'clear', sun: 1, ground: 'dry', ambient: 0.15 },
      'summer-humid': { title: 'Humid summer: +32 C, 70 % RH, hazy sun', time: '2026-07-10T11:31:00Z', sky: 'clear', sun: 0.53, haze: 0.55, ground: 'dry', ambient: 0.3, exposure: 1.05 },
      'winter-night': { title: 'Winter night: -20 C, clear and dark, frost', time: '2026-01-14T21:00:00Z', sky: 'night', ground: 'frost', lights: 1, ambient: 0.1, exposure: 1.25 },
      'winter-fog': {
        title: 'Winter fog: 0 C, 95 % RH, overcast night', time: '2026-12-10T19:00:00Z', sky: 'fog', visibility: 120, ground: 'wet', lights: 1, ambient: 0.3, exposure: 1.1,
        skyColours: { zenith: [0.05, 0.05, 0.055], horizon: [0.09, 0.085, 0.08], ground: [0.05, 0.05, 0.05] }
      }
    }
  };
})();
