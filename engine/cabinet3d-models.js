window.Wiring = window.Wiring || {};

// Manufacturer STEP models for the 3D view. tools/step-to-glb.js converts the files under
// cad/ to .glb and lists them in cad/models.json; file is the path below cad/.
//   ref    device or rail whose boxes the model replaces (all boxes of the ref together)
//   part   rail part type (cabinet.js parts) whose every box gets its own model instance
//   axes   model axis that becomes world x, y, z ('-' flips it); world: x right, y up,
//          z towards the door. Default: unchanged.
//   plane  model coordinate, along the axis that becomes the mounting normal, that lands on
//          the mounting surface (outer face of a wall, the roof). Without it a model on the
//          plate or a rail stands on that surface and other models are centred in their box.
//   anchor { axis: value }: along that world axis this model coordinate, instead of the
//          middle of the model, lands on the box centre. Rail parts need none: their boxes
//          carry the off-centre clip position (railAt in cabinet.js), so the middles match.
//   fit    'stretch' scales the model to its box (rails cut to length).
Wiring.cabinetModels = [
  { ref: 'FC1', file: 'FC1-FC3_A9F04106/A9F04106_MCADFD0000984_3D-simplified.glb' },
  { ref: 'FC2', file: 'FC1-FC3_A9F04106/A9F04106_MCADFD0000984_3D-simplified.glb' },
  { ref: 'FC3', file: 'FC1-FC3_A9F04106/A9F04106_MCADFD0000984_3D-simplified.glb' },
  // Model y 79.7..-90.3 = the 170 mm housing; the CN5 plug stands 14.8 mm above it.
  { ref: 'TA1', file: 'TA1_A6-EC400H2B1-M17-STO/A6-400EC-STO.glb', anchor: { y: -5.3 } },
  // Model z 31..35 = the 4 mm panel gap between the collar and the head bezel.
  { ref: 'SF1', file: 'SF1_XB5AS8444/XB5AS8444.glb', axes: ['x', 'z', '-y'], plane: 35 },
  { ref: 'SF1', file: 'SF1_ZBY9220/ZBY9220_MCADID0002851_3D-simplified.glb', plane: 0 },
  { ref: 'GQ1', file: 'GQ1_MF92252V3-1000U-A99/MF92252V3-10000-A99_Doc-0176216-5-0.glb', axes: ['z', 'y', '-x'], plane: 4 },
  // Neutrik models stand in for the D-size feedthroughs -XF1 to -XF4 and -XF6 (approximate shapes).
  // Model z 0 = rear face of the flange, +z = mating face; on the right wall +z points out (+x).
  { ref: 'XF1', file: 'XF1_NE8FDX-P6-B/3-d-ne8fdx-p6.glb', axes: ['z', 'y', '-x'], plane: 0 },
  { ref: 'XF2', file: 'XF2-XF3_NAUSB3-B/3-d-nausb3.glb', axes: ['z', 'y', '-x'], plane: 0 },
  { ref: 'XF3', file: 'XF1_NE8FDX-P6-B/3-d-ne8fdx-p6.glb', axes: ['z', 'y', '-x'], plane: 0 },
  { ref: 'XF4', file: 'XF4_NAHDMI-W-B/nahdmi.glb', axes: ['z', 'y', '-x'], plane: 0 },
  { ref: 'XF6', file: 'XF4_NAHDMI-W-B/nahdmi.glb', axes: ['z', 'y', '-x'], plane: 0 },
  // Finder 38.51: model x along the module, y away from the rail, z across it; the end with
  // three screws (contacts 11, 12, 14) is up, the coil end (A1, A2) down.
  { ref: 'KF3', file: 'KF4-KF5_38.51.7.024.0050/38.51_finder-3851.glb', axes: ['-z', '-x', 'y'] },
  // WAGO models: x along the terminal, y away from the rail (0 = rail top), z across it.
  { part: 'TB-2.5', file: 'WAGO_2002-1201/2002-1201_HI.glb', axes: ['z', 'x', 'y'], plane: 0 },
  { part: 'TB-2.5-Q', file: 'WAGO_2002-1401/2002-1401_HI.glb', axes: ['z', 'x', 'y'], plane: 0 },
  // 2002-1404: the 2002-1401 geometry with the housing colour set to blue.
  { part: 'TB-2.5-Q-N', file: 'XD9_2002-1404/2002-1404_blue-from-2002-1401_HI.glb', axes: ['z', 'x', 'y'], plane: 0 },
  { part: 'TB-PE-Q', file: 'WAGO_2002-1407/2002-1407_HI.glb', axes: ['z', 'x', 'y'], plane: 0 },
  { part: 'END-PLATE', file: 'WAGO_2002-1291/2002-1291_HI.glb', axes: ['z', 'x', 'y'], plane: 0 },
  { part: 'END-PLATE-Q', file: 'WAGO_2002-1491/2002-1491_HI.glb', axes: ['z', 'x', 'y'], plane: 0 },
  { part: 'END-STOP', file: 'WAGO_249-116/249-116_HI.glb', axes: ['z', 'x', 'y'], plane: 0 },
  // Push-in jumpers: cabinet3d-terminals.js sizes their boxes to the model and mounts them on
  // the floor of the jumper pocket.
  { part: 'JUMPER-2002-402', file: 'WAGO_2002-402/2002-402_HI.glb', axes: ['z', 'x', 'y'], plane: 0 },
  { ref: 'R1', file: 'RAIL_NSYAMRD40357SB/NSYAMRD40357SB_TS35x7.5_L385_MCADUE0000079_3D-simplified.glb', axes: ['x', '-z', 'y'], fit: 'stretch' },
  { ref: 'R2', file: 'RAIL_NSYAMRD40357SB/NSYAMRD40357SB_TS35x7.5_L385_MCADUE0000079_3D-simplified.glb', axes: ['x', '-z', 'y'], fit: 'stretch' },
  { ref: 'R3', file: 'RAIL_NSYAMRD40357SB/NSYAMRD40357SB_TS35x7.5_L385_MCADUE0000079_3D-simplified.glb', axes: ['x', '-z', 'y'], fit: 'stretch' }
];
