window.Wiring = window.Wiring || {};

// Surroundings and weather of the rendered 3D view (engine/cabinet3d-render.js, scenery-geom.js)
// in the site frame of site.js (mm, Y up, ground at Y 0). Display only: no input of the air study
// or any other calculation, no lengths, and not part of the unit's geometry (hard rule 10 is about
// the unit). The site comes from an OpenStreetMap extract around the place (site-osm/, ODbL,
// fetched once with the user's approval; see site-osm/SOURCE.txt); the entries marked generic are
// the stand-in used without it. The aircraft are the user's Lufthansa A320 model (cad/aircraft/),
// the vehicles generic.
// Orientation (user, 2026-11-24, from the annotated map): the camera's home direction (the window,
// towards -Z in the site frame) points west-south-west at the taxiway, bearing HOME; the box
// stands east of the tower. The site frame's north follows from it.
Wiring.scenery = (function () {
  'use strict';

  const KM = 1e6;
  const M = 1000;
  const HOME = 251;
  const R = Math.PI / 180;

  return {
    location: { lat: 50.042627, lon: 8.548849 },
    home: HOME,
    // -Z has bearing HOME: north = (-sin HOME, -cos HOME) in the site plan [x, z]
    north: [-Math.sin(HOME * R), -Math.cos(HOME * R)],
    ground: { radius: 1.2 * KM, material: 'grass' },
    areas: [
      // Stand-in apron and taxiway, without the map.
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
      { generic: true, at: [-55 * M, 28 * M], height: 20 * M, aim: [-6 * M, -4 * M] },
      { generic: true, at: [55 * M, 28 * M], height: 20 * M, aim: [6 * M, -4 * M] }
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
      // the second extract (user, 2026-11-24): the near-field detail, drawn within 300 m
      detail: { file: 'projects/lh-mvp/site-osm/detail.json', radius: 300 },
      ground: { radius: 8 * KM, material: 'paving', y: -60 },
      // the paved strip the unit stands on (unmapped between the taxiway and the apron)
      pad: { half: 8, material: 'concrete', scale: 5 * M },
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
      // taxiways concrete; asphalt shoulders only where an edge meets the grass
      taxiway: { width: 23, material: 'concrete', shoulder: 7.5, shoulderMaterial: 'asphalt' },
      // service roads on the aprons or near a taxiway are lane paint on the pavement
      airside: { roads: ['service'], near: 60 },
      // wheel tracks along the taxi and stand lines, stains where aircraft stand, near the unit
      tyreMarks: { radius: 300 },
      stains: { radius: 300 },
      taxilane: { width: 15, material: 'concrete' },
      runway: { width: 45, material: 'asphalt', shoulder: 7.5 },
      // The large unlabelled buildings by the aprons are hangars; the large single-storey
      // warehouses (the cargo halls west, mapped with one level and no height) are tall halls.
      buildings: {
        levelHeight: 3.5,
        rules: [
          { match: { building: 'yes' }, minArea: 15000, height: 28, look: 'hangar' },
          { match: { building: 'warehouse' }, minArea: 5000, maxLevels: 2, height: 14, look: 'industrial' }
        ]
      },
      trees: { woodArea: 45, max: 25000 },
      // Aircraft on the stands within 800 m (the A320 model, near and far level of detail): with
      // the orthophoto, the stands it shows an aircraft on; the generic vehicles (stand tugs and
      // carts, fill, the van on the strip north of the unit) only without the photo.
      traffic: {
        radius: 800, occupancy: 0.6, keepClear: 25,
        // cars in the landside parking, ground equipment along the airside aisles, near the unit
        fill: { radius: 300, cars: 0.85, gse: 0.7 },
        model: { near: 'cad/aircraft/a320-lh.glb', far: 'cad/aircraft/a320-lh-far.glb', info: 'cad/aircraft/a320-lh.json', nearRange: 250 },
        vehicles: [{ kind: 'van', en: [-4, 14], heading: 340 }]
      },
      grass: { radius: 400, density: 9 }
    },
    // Arrivals (engine/arrival-sim.js, cabinet3d-arrival.js): an A320 taxiing in along taxiway P
    // from the north-west curve, south past the unit, into N11 (the user's red line), the camera
    // head tracking its tyres. OSM way ids in order; from / to in east-north metres from origin
    // (the point they were picked from), so the path stays where it is when the unit moves.
    arrival: {
      ways: [1234109290, 1234109289, 48448644, 287097707, 576265298, 186830861],
      origin: { lat: 50.04267, lon: 8.548963 }, from: [-400, 205], to: [-10, -150],
      speed: { straight: 10, turn: 5, turnRadius: [150, 400], accel: 0.4 },
      // A320-200: wheelbase and main gear track, tyres 30 x 8.8 R15 (nose) and 46 x 17 R20 (main),
      // twin wheels 0.54 m (nose) and 0.93 m (main) apart; x forward, y up, z right (m)
      aircraft: {
        type: 'A320-200', wheelbase: 12.64,
        tyres: {
          nose: { at: [0, 0.381, -0.27], d: 0.762 },
          'main-left': { at: [-12.64, 0.584, -4.26], d: 1.168 },
          'main-right': { at: [-12.64, 0.584, 3.33], d: 1.168 }
        }
      },
      // nose gear, then the near (left) main gear's outboard tyre, then the far gear's inboard one
      sequence: ['nose', 'main-left', 'main-right'],
      // the camera has no tilt; the tyre's lower edge does not matter for the inspection (user)
      notes: { lowerEdge: 'not needed (user)' },
      dt: 0.05
    },
    // Terrain (tools/terrain-build.js; sources, licences and hashes in site-terrain/SOURCE.txt):
    // the Hessen DGM1 tiles around the site and the GLO-30 tile for the horizon, in raw/ (not in
    // git), built into terrain.json / terrain.bin.
    terrain: {
      file: 'projects/lh-mvp/site-terrain/terrain.json',
      dgm: ['dgm1_32_466_5542.tif', 'dgm1_32_466_5543.tif', 'dgm1_32_467_5542.tif', 'dgm1_32_467_5543.tif', 'dgm1_32_468_5542.tif', 'dgm1_32_468_5543.tif'],
      glo30: 'glo30_N50_E008.tif', utmZone: 32, near: 320, mid: 1500, far: 30000,
      // the Hessen DOM1 surface model over the same 2 km square as the orthophoto: the buildings'
      // heights and roof forms (tools/building-heights.js), measured into buildings
      dom: ['dom1_32_466700_5542500.tif', 'dom1_32_466700_5543500.tif', 'dom1_32_467700_5542500.tif', 'dom1_32_467700_5543500.tif'],
      buildings: 'projects/lh-mvp/site-terrain/buildings.json'
    },
    // Orthophoto (tools/ortho-build.py; sources, licence and hashes in site-ortho/SOURCE.txt): four
    // 1 km squares of the Hessen DOP20 (0.2 m, ETRS89 / UTM 32N, E 466700-468700, N 5542500-5544500)
    // in raw/ (not in git), resampled into the site's east-north plane as square texture levels
    // around the site point (half size m, pixels); the ground takes its colour from them.
    ortho: {
      file: 'projects/lh-mvp/site-ortho/ortho.json',
      tiles: [
        { file: 'dop20_32_466700_5542500.jp2', e: 466700, n: 5542500 },
        { file: 'dop20_32_466700_5543500.jp2', e: 466700, n: 5543500 },
        { file: 'dop20_32_467700_5542500.jp2', e: 467700, n: 5542500 },
        { file: 'dop20_32_467700_5543500.jp2', e: 467700, n: 5543500 }
      ],
      tileSize: 1000, pixel: 0.2, utmZone: 32,
      levels: [{ half: 204.8, size: 2048 }, { half: 409.6, size: 2048 }, { half: 950, size: 2048 }],
      quality: 84,
      // the photo's concrete (about sRGB 185) brought to the apron's lightness (158, cabinet3d-pbr.js)
      gain: 0.72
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
      'summer-peak': { dayOfYear: 222, hour: 17, tOut: 45, rh: 20, cloud: 0, precip: { kind: 'none', rate: 0 }, wind: 1, visibility: 30 },
      'summer-humid': { dayOfYear: 222, hour: 17, tOut: 32, rh: 70, cloud: 0.35, precip: { kind: 'none', rate: 0 }, wind: 1, visibility: 8 },
      'winter-night': { dayOfYear: 14, hour: 22, tOut: -20, rh: 80, cloud: 0, precip: { kind: 'none', rate: 0 }, wind: 5, visibility: 30 },
      'winter-fog': { dayOfYear: 344, hour: 20, tOut: 0, rh: 95, cloud: 1, precip: { kind: 'none', rate: 0 }, wind: 2, visibility: 0.12 }
    }
  };
})();
