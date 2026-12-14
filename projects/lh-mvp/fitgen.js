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
  "design": "head-s1",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-camera.glb",
  "bbox": [
   [
    -75.8,
    830.8,
    -134.2
   ],
   [
    -0.6,
    909.1,
    -56.3
   ]
  ],
  "q": 40,
  "dp": 64.8,
  "pieces": 1,
  "length": 107
 },
 {
  "id": "head-gallery",
  "problem": "head",
  "design": "head-s1",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-gallery.glb",
  "bbox": [
   [
    -172.4,
    883,
    -172.5
   ],
   [
    172.4,
    929.4,
    155.1
   ]
  ],
  "q": 40,
  "dp": 64.8,
  "pieces": 3,
  "length": 820
 },
 {
  "id": "head-nozzle",
  "problem": "head",
  "design": "head-s1",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-nozzle.glb",
  "bbox": [
   [
    -52.5,
    892.4,
    -198.4
   ],
   [
    52.5,
    961.7,
    -138.1
   ]
  ],
  "q": 40,
  "dp": 64.8,
  "pieces": 1,
  "length": 82
 },
 {
  "id": "return-collector",
  "problem": "return",
  "design": "return-s3",
  "frame": "stationary",
  "file": "TOWER_FITGEN/return-collector.glb",
  "bbox": [
   [
    -78,
    248,
    101.8
   ],
   [
    111.7,
    678.2,
    179.3
   ]
  ],
  "q": 40,
  "dp": 45.6,
  "pieces": 2,
  "length": 391
 }
];
Wiring.fitgenLaw = {
 "head": {
  "design": "head-s1",
  "q": 40,
  "dpHome": 61.3,
  "transfer": 13.2,
  "cameraShare": 0.26,
  "slot": {
   "w": 101,
   "t": 10.9,
   "y": 960.8,
   "z": -190
  },
  "camera": {
   "phi": 210.2,
   "y": 845.366,
   "r": 83,
   "half": 30
  }
 },
 "return": {
  "design": "return-s3",
  "inlet": [
   18.1,
   296.858,
   153.4
  ],
  "half": 48.5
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
    -154.9,
    811.7,
    -171
   ],
   [
    154.9,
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
    -145.6,
    836.7,
    -170
   ],
   [
    145.6,
    838.7,
    -68.7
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
    883.5,
    -197.7
   ],
   [
    170,
    966.5,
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
    155.1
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
    -142.3,
    813.7,
    -168
   ],
   [
    142.3,
    873.7,
    -71.7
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
    -195.7
   ],
   [
    168,
    967.6,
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
  "note": "D80 stub through the D100 opening (EPDM grommet), split into the two branches",
  "file": "TOWER_FITGEN/pieces/supply-y.glb",
  "bbox": [
   [
    -61.2,
    707.4,
    114.3
   ],
   [
    61.2,
    813.8,
    210.4
   ]
  ]
 },
 {
  "id": "supply-right-1",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "right branch, piece 1: 163 mm, a sleeve at its lower end",
  "file": "TOWER_FITGEN/pieces/supply-right-1.glb",
  "bbox": [
   [
    30.1,
    697.2,
    -24.6
   ],
   [
    149.7,
    815.1,
    144.6
   ]
  ]
 },
 {
  "id": "supply-right-2",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "right branch, piece 2: 151 mm, a sleeve at its lower end",
  "file": "TOWER_FITGEN/pieces/supply-right-2.glb",
  "bbox": [
   [
    85.8,
    697.9,
    -113.6
   ],
   [
    165,
    824.8,
    29.8
   ]
  ]
 },
 {
  "id": "supply-left-1",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "left branch, piece 1: 163 mm, a sleeve at its lower end",
  "file": "TOWER_FITGEN/pieces/supply-left-1.glb",
  "bbox": [
   [
    -149.7,
    697.2,
    -24.6
   ],
   [
    -30.1,
    815.1,
    144.6
   ]
  ]
 },
 {
  "id": "supply-left-2",
  "frame": "stationary",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "left branch, piece 2: 151 mm, a sleeve at its lower end",
  "file": "TOWER_FITGEN/pieces/supply-left-2.glb",
  "bbox": [
   [
    -165,
    697.9,
    -113.6
   ],
   [
    -85.8,
    824.8,
    29.8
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
    -147.8,
    702.2,
    -111.8
   ],
   [
    147.8,
    825.8,
    212.2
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
    -194
   ],
   [
    133.6,
    945.7,
    -71.4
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
    838.8,
    -188
   ],
   [
    168,
    947,
    151.8
   ]
  ]
 },
 {
  "id": "head-camera-tube",
  "frame": "rotating",
  "colour": "#2f6db5",
  "material": "pps-supply",
  "note": "camera tube 47 mm down the free ring r 75..92, plugged up onto the gallery's camera branch",
  "file": "TOWER_FITGEN/pieces/head-camera-tube.glb",
  "bbox": [
   [
    -66.5,
    830.7,
    -93.6
   ],
   [
    1.7,
    891.6,
    -56.2
   ]
  ]
 },
 {
  "id": "return-collector",
  "frame": "stationary",
  "colour": "#c0392b",
  "material": "pps-return",
  "note": "return collector from the tower bottom with its D62 stub out through the D82 opening (EPDM grommet)",
  "file": "TOWER_FITGEN/pieces/return-collector.glb",
  "bbox": [
   [
    -76.8,
    249.6,
    101.9
   ],
   [
    111.7,
    679.8,
    210.4
   ]
  ]
 }
];
Wiring.fitgenHoles = [
 {
  "part": "supply-right-1",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 749.4,
  "phi": 52.6
 },
 {
  "part": "supply-right-2",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 752,
  "phi": 109.9
 },
 {
  "part": "supply-left-1",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 749.4,
  "phi": 307.4
 },
 {
  "part": "supply-left-2",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 752,
  "phi": 250.1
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
  "y": 471,
  "phi": 2.4
 }
];
