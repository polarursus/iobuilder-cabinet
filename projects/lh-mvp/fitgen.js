window.Wiring = window.Wiring || {};

// The evolved air fittings of the tower (written by tools/fitgen-publish.js from the designs of
// tools/fitgen-run.js; do not edit): GLBs in cad/TOWER_FITGEN/ in the chain frame of the new tower
// (lift Wiring.towerParams.dz), the design's pressure drop at its flow q (m3/h).
Wiring.fitgenParts = [
 {
  "id": "supply-manifold",
  "problem": "supply",
  "design": "supply-s1",
  "frame": "stationary",
  "file": "TOWER_FITGEN/supply-manifold.glb",
  "bbox": [
   [
    -135,
    809.2,
    -166.5
   ],
   [
    135,
    837.2,
    -77.9
   ]
  ],
  "q": 40,
  "dp": 20.5,
  "pieces": 1,
  "length": 285
 },
 {
  "id": "supply-riser",
  "problem": "supply",
  "design": "supply-s1",
  "frame": "stationary",
  "file": "TOWER_FITGEN/supply-riser.glb",
  "bbox": [
   [
    -49.5,
    573.4,
    -144.7
   ],
   [
    150.6,
    814.4,
    178.7
   ]
  ],
  "q": 40,
  "dp": 20.5,
  "pieces": 2,
  "length": 471
 },
 {
  "id": "head-camera",
  "problem": "head",
  "design": "head-s3",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-camera.glb",
  "bbox": [
   [
    -12.3,
    640.8,
    -147.6
   ],
   [
    39.7,
    910.2,
    -75.4
   ]
  ],
  "q": 40,
  "dp": 74.5,
  "pieces": 1,
  "length": 322
 },
 {
  "id": "head-gallery",
  "problem": "head",
  "design": "head-s3",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-gallery.glb",
  "bbox": [
   [
    -181.9,
    883,
    -182
   ],
   [
    181.9,
    931.2,
    163.7
   ]
  ],
  "q": 40,
  "dp": 74.5,
  "pieces": 3,
  "length": 871
 },
 {
  "id": "head-nozzle",
  "problem": "head",
  "design": "head-s3",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-nozzle.glb",
  "bbox": [
   [
    -61.7,
    891.4,
    -197.4
   ],
   [
    61.7,
    966.1,
    -142.4
   ]
  ],
  "q": 40,
  "dp": 74.5,
  "pieces": 1,
  "length": 80
 },
 {
  "id": "return-collector",
  "problem": "return",
  "design": "return-s1",
  "frame": "stationary",
  "file": "TOWER_FITGEN/return-collector.glb",
  "bbox": [
   [
    -52.2,
    253.7,
    112.9
   ],
   [
    53.6,
    494.5,
    175
   ]
  ],
  "q": 40,
  "dp": 38.4,
  "pieces": 1,
  "length": 230
 }
];
