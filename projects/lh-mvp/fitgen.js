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
  "design": "head-s2",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-camera.glb",
  "bbox": [
   [
    -66.6,
    833.9,
    -145.6
   ],
   [
    10.4,
    905.2,
    -64.6
   ]
  ],
  "q": 45,
  "dp": 78,
  "pieces": 1,
  "length": 107
 },
 {
  "id": "head-gallery",
  "problem": "head",
  "design": "head-s2",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-gallery.glb",
  "bbox": [
   [
    -171.6,
    883,
    -171.6
   ],
   [
    171.6,
    929.9,
    154.2
   ]
  ],
  "q": 45,
  "dp": 78,
  "pieces": 3,
  "length": 828
 },
 {
  "id": "head-nozzle",
  "problem": "head",
  "design": "head-s2",
  "frame": "rotating",
  "file": "TOWER_FITGEN/head-nozzle.glb",
  "bbox": [
   [
    -54.6,
    892.4,
    -198.2
   ],
   [
    54.6,
    963.8,
    -138.2
   ]
  ],
  "q": 45,
  "dp": 78,
  "pieces": 1,
  "length": 83
 },
 {
  "id": "return-collector",
  "problem": "return",
  "design": "return-s3",
  "frame": "stationary",
  "file": "TOWER_FITGEN/return-collector.glb",
  "bbox": [
   [
    -76,
    245,
    111.9
   ],
   [
    112.4,
    678.2,
    174.6
   ]
  ],
  "q": 40,
  "dp": 45.3,
  "pieces": 2,
  "length": 393
 }
];
Wiring.fitgenLaw = {
 "head": {
  "design": "head-s2",
  "q": 45,
  "dpHome": 72,
  "transfer": 16.7,
  "cameraShare": 0.25,
  "slot": {
   "w": 101,
   "t": 10.8,
   "y": 963.2,
   "z": -190
  },
  "camera": {
   "phi": 201.8,
   "y": 847.909,
   "r": 83,
   "half": 30
  }
 },
 "return": {
  "design": "return-s3",
  "inlet": [
   18,
   287.793,
   137.1
  ],
  "half": 51.8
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
    -154.8,
    800,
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
  "id": "xfer-manifold-gasket",
  "colour": "#2c2e31",
  "frame": "stationary",
  "material": "foam-black",
  "note": "EPDM gasket 2 mm",
  "file": "TOWER_FITGEN/xfer/xfer-manifold-gasket.glb",
  "bbox": [
   [
    -145.5,
    836.7,
    -170
   ],
   [
    145.5,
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
    883.8,
    -190.5
   ],
   [
    170,
    945,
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
    155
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
    -142.2,
    802,
    -168
   ],
   [
    142.2,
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
    -188.5
   ],
   [
    168,
    946.4,
    152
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
  "note": "D127 stub through the D147 opening (EPDM grommet), split into the two curtain branches, with the bulk spout (90 x 28 mm oval, 1980 mm2) down into the annulus",
  "file": "TOWER_FITGEN/pieces/supply-y.glb",
  "bbox": [
   [
    -90,
    631.4,
    105.6
   ],
   [
    90,
    801.6,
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
    29.9,
    680.4,
    9.2
   ],
   [
    151.2,
    797.5,
    146.1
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
    82.9,
    683.3,
    -118.3
   ],
   [
    163.4,
    819.1,
    25.9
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
    -151.2,
    680.4,
    9.2
   ],
   [
    -29.9,
    797.5,
    146.1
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
    -163.4,
    683.3,
    -118.3
   ],
   [
    -82.9,
    819.1,
    25.9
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
    777.6,
    -171
   ],
   [
    154.8,
    836.7,
    -47.9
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
    -145.1,
    672.6,
    -116.8
   ],
   [
    145.1,
    819.8,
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
    917.7,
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
    919.7,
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
    841.2,
    -188.5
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
  "note": "camera tube 43 mm down the free ring r 75..92, plugged up onto the gallery's camera branch",
  "file": "TOWER_FITGEN/pieces/head-camera-tube.glb",
  "bbox": [
   [
    -57.4,
    833.8,
    -93.8
   ],
   [
    12.7,
    891.5,
    -64.6
   ]
  ]
 },
 {
  "id": "return-stub",
  "frame": "stationary",
  "colour": "#c0392b",
  "material": "pps-return",
  "note": "return stub D102 through the D122 opening (EPDM grommet) out of the motor space, a bell mouth inside the lining",
  "file": "TOWER_FITGEN/pieces/return-stub.glb",
  "bbox": [
   [
    -58.6,
    250.4,
    145.9
   ],
   [
    58.6,
    367.6,
    210.4
   ]
  ]
 }
];
Wiring.fitgenHoles = [
 {
  "part": "supply-right-1",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 724.7,
  "phi": 50.4
 },
 {
  "part": "supply-right-2",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 740,
  "phi": 111.5
 },
 {
  "part": "supply-left-1",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 724.7,
  "phi": 309.6
 },
 {
  "part": "supply-left-2",
  "what": "D4.5 through the main tube, M4 screw from outside into a heat-set insert",
  "y": 740,
  "phi": 248.5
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
 }
];
