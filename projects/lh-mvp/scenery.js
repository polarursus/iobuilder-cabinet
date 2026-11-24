window.Wiring = window.Wiring || {};

// Surroundings and weather of the rendered 3D view (engine/cabinet3d-render.js, scenery-geom.js)
// in the site frame of site.js (mm, Y up, ground at Y 0). Display only: no input of the air study
// or any other calculation, no lengths, and not part of the unit's geometry (hard rule 10 is about
// the unit). The site comes from an OpenStreetMap extract around the place (site-osm/, ODbL,
// fetched once with the user's approval; see site-osm/SOURCE.txt); the entries marked generic are
// the stand-in used without it. No marks of any company: aircraft and vehicles are generic.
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
      // Concrete pad the unit stands on (5 m slabs): the map leaves this corner beside the apron
      // unmapped. The rest is the stand-in apron and taxiway on the south.
      { outline: [[-15 * M, -8 * M], [15 * M, -8 * M], [15 * M, 12 * M], [-15 * M, 12 * M]], material: 'concrete', scale: 5 * M, y: -3 },
      { generic: true, outline: [[-60 * M, -18 * M], [60 * M, -18 * M], [60 * M, 30 * M], [-60 * M, 30 * M]], material: 'concrete', scale: 5 * M },
      { generic: true, outline: [[-400 * M, -46 * M], [400 * M, -46 * M], [400 * M, -24 * M], [-400 * M, -24 * M]], material: 'asphalt' }
    ],
    lines: [
      { generic: true, points: [[-400 * M, -35 * M], [400 * M, -35 * M]], width: 150 },
      // Lead-in line from the taxiway onto the apron, ending in front of the window.
      { generic: true, points: [[-70 * M, -35 * M], [-40 * M, -35 * M], [-28 * M, -33.5 * M], [-18 * M, -29 * M], [-11 * M, -23 * M], [-7 * M, -17 * M], [-6 * M, -10 * M], [-6 * M, -6 * M]], width: 150 }
    ],
    lights: [
      { generic: true, from: [-200 * M, -24.6 * M], to: [200 * M, -24.6 * M], spacing: 30 * M, colour: '#2d6cff', height: 350 },
      { generic: true, from: [-200 * M, -45.4 * M], to: [200 * M, -45.4 * M], spacing: 30 * M, colour: '#2d6cff', height: 350 }
    ],
    masts: [
      { at: [-55 * M, 28 * M], height: 20 * M, aim: [-6 * M, -4 * M] },
      { at: [55 * M, 28 * M], height: 20 * M, aim: [6 * M, -4 * M] }
    ],
    // Stand-in hangar silhouettes on the horizon (azimuth from north, deg), without the map.
    hangars: [
      { generic: true, azimuth: 200, distance: 0.52 * KM, width: 90 * M, depth: 70 * M, height: 28 * M },
      { generic: true, azimuth: 236, distance: 0.6 * KM, width: 120 * M, depth: 80 * M, height: 32 * M },
      { generic: true, azimuth: 158, distance: 0.7 * KM, width: 70 * M, depth: 60 * M, height: 22 * M },
      { generic: true, azimuth: 22, distance: 0.65 * KM, width: 100 * M, depth: 70 * M, height: 26 * M },
      { generic: true, azimuth: 330, distance: 0.8 * KM, width: 140 * M, depth: 90 * M, height: 34 * M },
      { generic: true, azimuth: 82, distance: 0.9 * KM, width: 60 * M, depth: 50 * M, height: 18 * M }
    ],
    // The OpenStreetMap site (engine/osm-site.js and the modules it feeds): what each mapped kind
    // is drawn with, widths and heights where the map gives none, and the scene's share of
    // trees, aircraft and grass. The unit's corner of the map is unmapped paving (ground).
    osm: {
      file: 'projects/lh-mvp/site-osm/osm.json',
      radius: 2000,
      ground: { radius: 8 * KM, material: 'paving', y: -60 },
      surfaces: {
        'aeroway=apron': 'concrete',
        'landuse=grass': 'grass', 'landuse=meadow': 'grass', 'natural=grassland': 'grass', 'landuse=village_green': 'grass',
        'leisure=park': 'grass', 'landuse=recreation_ground': 'grass', 'landuse=cemetery': 'grass', 'landuse=allotments': 'grass',
        'landuse=residential': 'grass', 'leisure=pitch': 'grass', 'leisure=garden': 'grass',
        'landuse=farmland': 'field', 'landuse=orchard': 'field', 'landuse=vineyard': 'field', 'natural=heath': 'field',
        'landuse=forest': 'forest-floor', 'natural=wood': 'forest-floor', 'natural=scrub': 'forest-floor',
        'landuse=industrial': 'paving', 'landuse=commercial': 'paving', 'landuse=retail': 'paving', 'landuse=railway': 'paving',
        'landuse=construction': 'paving', 'amenity=parking': 'asphalt',
        'natural=water': 'water', 'landuse=basin': 'water', 'landuse=reservoir': 'water'
      },
      // Carriageway widths (m) where a road has no width.
      roads: {
        motorway: 11, motorway_link: 6, trunk: 10, trunk_link: 6, primary: 9, primary_link: 6, secondary: 8, tertiary: 7,
        unclassified: 6, residential: 6, living_street: 5, service: 4.5, track: 3, pedestrian: 4, footway: 2, cycleway: 2, path: 1.5, steps: 2
      },
      roadMaterial: { footway: 'paving', path: 'paving', track: 'paving', pedestrian: 'paving', steps: 'paving' },
      taxiway: { width: 23, material: 'asphalt' },
      taxilane: { width: 15, material: 'concrete' },
      runway: { width: 45, material: 'asphalt', shoulder: 7.5 },
      // The large unlabelled buildings by the aprons are hangars.
      buildings: { levelHeight: 3.5, rules: [{ match: { building: 'yes' }, minArea: 15000, height: 28, look: 'hangar' }] },
      trees: { woodArea: 45, max: 25000 },
      // Aircraft on the stands within 800 m; a service van parked west of the unit.
      traffic: { radius: 800, occupancy: 0.6, keepClear: 25, vehicles: [{ kind: 'van', at: [12 * M, 7 * M], dir: [0, 1] }] },
      grass: { radius: 400, density: 9 }
    },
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
