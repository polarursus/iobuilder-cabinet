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
Wiring.fitgenPieces = [
 {
  "id": "supply-y",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "D100 x 2 stub through the D120 opening (EPDM grommet), split into the two branches",
  "file": "TOWER_FITGEN/pieces/supply-y.glb",
  "bbox": [
   [
    -95.4,
    572.5,
    88.8
   ],
   [
    95.4,
    681,
    209.3
   ]
  ]
 },
 {
  "id": "supply-right-1",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "right branch, piece 1: 182 mm, a sleeve at its lower end",
  "file": "TOWER_FITGEN/pieces/supply-right-1.glb",
  "bbox": [
   [
    29.5,
    582.7,
    -16.6
   ],
   [
    152.7,
    714.1,
    145.5
   ]
  ]
 },
 {
  "id": "supply-right-2",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "right branch, piece 2: 170 mm, a sleeve at its lower end",
  "file": "TOWER_FITGEN/pieces/supply-right-2.glb",
  "bbox": [
   [
    86.2,
    650,
    -113.4
   ],
   [
    164.3,
    825,
    32.1
   ]
  ]
 },
 {
  "id": "supply-left-1",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "left branch, piece 1: 182 mm, a sleeve at its lower end",
  "file": "TOWER_FITGEN/pieces/supply-left-1.glb",
  "bbox": [
   [
    -152.7,
    582.7,
    -16.6
   ],
   [
    -29.5,
    714.1,
    145.5
   ]
  ]
 },
 {
  "id": "supply-left-2",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "left branch, piece 2: 170 mm, a sleeve at its lower end",
  "file": "TOWER_FITGEN/pieces/supply-left-2.glb",
  "bbox": [
   [
    -164.3,
    650,
    -113.4
   ],
   [
    -86.2,
    825,
    32.1
   ]
  ]
 },
 {
  "id": "supply-manifold",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "manifold under the bearing housing: open flange over the two kidneys, 3 x M4 into the housing, sleeves for both branch tops under its floor",
  "file": "TOWER_FITGEN/pieces/supply-manifold.glb",
  "bbox": [
   [
    -154.8,
    789.6,
    -171
   ],
   [
    154.8,
    836.7,
    -49.6
   ]
  ]
 },
 {
  "id": "supply-air",
  "frame": "stationary",
  "colour": "#7fb8ec",
  "material": "air-supply",
  "note": "the supply air from the hose stub through both branches",
  "file": "TOWER_FITGEN/pieces/supply-air.glb",
  "bbox": [
   [
    -151.5,
    574.1,
    -111.6
   ],
   [
    151.5,
    825.8,
    211.4
   ]
  ]
 },
 {
  "id": "head-gallery-1",
  "frame": "rotating",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "gallery piece 1, phi 14..129",
  "file": "TOWER_FITGEN/pieces/head-gallery-1.glb",
  "bbox": [
   [
    33.6,
    883.7,
    -116.8
   ],
   [
    170,
    909.7,
    160.9
   ]
  ]
 },
 {
  "id": "head-gallery-2",
  "frame": "rotating",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "gallery piece 2, phi 129..231, a U collar over the earlier piece's tongue; the pane nozzle and the camera branch top",
  "file": "TOWER_FITGEN/pieces/head-gallery-2.glb",
  "bbox": [
   [
    -139.9,
    882.6,
    -197.7
   ],
   [
    133.6,
    966.5,
    -75
   ]
  ]
 },
 {
  "id": "head-gallery-3",
  "frame": "rotating",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "gallery piece 3, phi 231..346, a U collar over the earlier piece's tongue",
  "file": "TOWER_FITGEN/pieces/head-gallery-3.glb",
  "bbox": [
   [
    -170,
    883.7,
    -108.2
   ],
   [
    -33.6,
    911.7,
    160.9
   ]
  ]
 },
 {
  "id": "head-air",
  "frame": "rotating",
  "colour": "#7fb8ec",
  "material": "air-supply",
  "note": "the supply air through the head floor kidneys, the gallery, the pane nozzle and the camera branch",
  "file": "TOWER_FITGEN/pieces/head-air.glb",
  "bbox": [
   [
    -168,
    638.6,
    -195.7
   ],
   [
    168,
    968.3,
    151.8
   ]
  ]
 },
 {
  "id": "head-camera-tube",
  "frame": "rotating",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "camera tube 249 mm down the free ring r 75..92, plugged up onto the gallery's camera branch",
  "file": "TOWER_FITGEN/pieces/head-camera-tube.glb",
  "bbox": [
   [
    -12.3,
    640.4,
    -93.4
   ],
   [
    24.6,
    890.5,
    -72.6
   ]
  ]
 },
 {
  "id": "return-collector",
  "frame": "stationary",
  "colour": "#c0392b",
  "material": "pps-return",
  "note": "return collector from the tower bottom with its D80 x 2 stub out through the D110 opening (EPDM grommet)",
  "file": "TOWER_FITGEN/pieces/return-collector.glb",
  "bbox": [
   [
    -52.3,
    253.9,
    112.9
   ],
   [
    53.5,
    495.4,
    214.1
   ]
  ]
 }
];
Wiring.fitgenHoles = [
 {
  "part": "supply-right-1",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 647.7,
  "phi": 57.5
 },
 {
  "part": "supply-right-2",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 743,
  "phi": 110.7
 },
 {
  "part": "supply-left-1",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 647.7,
  "phi": 302.5
 },
 {
  "part": "supply-left-2",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 743,
  "phi": 249.3
 },
 {
  "part": "supply-manifold",
  "what": "M4 x 8 tapped in the bearing housing bottom face",
  "r": 152,
  "phi": 116
 },
 {
  "part": "supply-manifold",
  "what": "M4 x 8 tapped in the bearing housing bottom face",
  "r": 152,
  "phi": 244
 },
 {
  "part": "supply-manifold",
  "what": "M4 x 8 tapped in the bearing housing bottom face",
  "r": 166,
  "phi": 180
 },
 {
  "part": "head-gallery",
  "what": "M4 x 8 tapped in the head floor",
  "r": 152,
  "phi": 19
 },
 {
  "part": "head-gallery",
  "what": "M4 x 8 tapped in the head floor",
  "r": 152,
  "phi": 341
 },
 {
  "part": "head-gallery",
  "what": "M4 x 8 tapped in the head floor",
  "r": 166,
  "phi": 79
 },
 {
  "part": "head-gallery",
  "what": "M4 x 8 tapped in the head floor",
  "r": 166,
  "phi": 281
 },
 {
  "part": "head-gallery",
  "what": "M4 x 8 tapped in the head floor",
  "r": 166,
  "phi": 129
 },
 {
  "part": "head-gallery",
  "what": "M4 x 8 tapped in the head floor",
  "r": 166,
  "phi": 231
 },
 {
  "part": "return-collector",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 366,
  "phi": 359.9
 }
];
