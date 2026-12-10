window.Wiring = window.Wiring || {};

// The evolved air fittings of the tower (written by tools/fitgen-publish.js from the designs of
// tools/fitgen-run.js; do not edit): GLBs in cad/TOWER_FITGEN/ in the chain frame of the new tower
// (lift Wiring.towerParams.dz), the design's pressure drop at its flow q (m3/h).
Wiring.fitgenParts = [
 {
  "id": "supply-manifold",
  "problem": "supply",
  "design": "supply-left-s2",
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
  "dp": 17.2,
  "pieces": 1,
  "length": 285
 },
 {
  "id": "supply-riser",
  "problem": "supply",
  "design": "supply-left-s2",
  "frame": "stationary",
  "file": "TOWER_FITGEN/supply-riser.glb",
  "bbox": [
   [
    -154,
    573,
    -127.6
   ],
   [
    50.8,
    814.4,
    179.3
   ]
  ],
  "q": 40,
  "dp": 17.2,
  "pieces": 2,
  "length": 426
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
Wiring.fitgenLaw = {
 "head": {
  "design": "head-s3",
  "q": 40,
  "dpHome": 68.7,
  "transfer": 13.2,
  "cameraShare": 0.1,
  "slot": {
   "w": 113,
   "t": 9.4,
   "y": 966,
   "z": -190
  },
  "camera": {
   "phi": 180.2,
   "y": 641.075,
   "r": 83,
   "half": 9.992
  }
 },
 "return": {
  "design": "return-s1",
  "inlet": [
   0.7,
   253.993,
   133.2
  ],
  "half": 53.1
 },
 "kidneys": {
  "q": 40,
  "dp": 12.6
 }
};
Wiring.fitgenTransfer = [
 {
  "id": "xfer-manifold",
  "colour": "#2f6db5",
  "frame": "stationary",
  "material": "pps-supply",
  "note": "manifold under the bearing housing",
  "file": "TOWER_FITGEN/xfer/xfer-manifold.glb",
  "bbox": [
   [
    -154.6,
    811.7,
    -171
   ],
   [
    154.6,
    836.7,
    -49.6
   ]
  ]
 },
 {
  "id": "xfer-manifold-gasket",
  "colour": "#2c2e31",
  "frame": "stationary",
  "material": "foam-black",
  "note": "EPDM gasket 2 mm",
  "file": "TOWER_FITGEN/xfer/xfer-manifold-gasket.glb",
  "bbox": [
   [
    -145.3,
    836.7,
    -170
   ],
   [
    145.3,
    838.7,
    -68.8
   ]
  ]
 },
 {
  "id": "xfer-gallery",
  "colour": "#2f6db5",
  "frame": "rotating",
  "material": "pps-supply",
  "note": "gallery with the pane nozzle and the top of the camera branch",
  "file": "TOWER_FITGEN/xfer/xfer-gallery.glb",
  "bbox": [
   [
    -170,
    883.2,
    -197.8
   ],
   [
    170,
    966.8,
    160.9
   ]
  ]
 },
 {
  "id": "xfer-gallery-gasket",
  "colour": "#2c2e31",
  "frame": "rotating",
  "material": "foam-black",
  "note": "EPDM gasket 2 mm",
  "file": "TOWER_FITGEN/xfer/xfer-gallery-gasket.glb",
  "bbox": [
   [
    -170,
    881.7,
    -170
   ],
   [
    170,
    883.7,
    154.9
   ]
  ]
 },
 {
  "id": "xfer-air-stationary",
  "colour": "#7fb8ec",
  "frame": "stationary",
  "material": "air-supply",
  "note": "the supply air through the manifold and the housing kidneys",
  "file": "TOWER_FITGEN/xfer/xfer-air-stationary.glb",
  "bbox": [
   [
    -142.1,
    813.7,
    -168
   ],
   [
    142.1,
    873.7,
    -71.8
   ]
  ]
 },
 {
  "id": "xfer-air-head",
  "colour": "#7fb8ec",
  "frame": "rotating",
  "material": "air-supply",
  "note": "the supply air through the head floor kidneys, the gallery and the nozzle",
  "file": "TOWER_FITGEN/xfer/xfer-air-head.glb",
  "bbox": [
   [
    -168,
    873.7,
    -195.8
   ],
   [
    168,
    967.9,
    152.1
   ]
  ]
 }
];
