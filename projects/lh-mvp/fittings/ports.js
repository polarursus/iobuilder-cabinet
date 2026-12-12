// Where the evolved ducts of the lh-mvp tower connect (tools/fitgen). Chain frame, mm, phi 0 = +z
// (box side), 180 = the window; normal = the direction the air leaves the port. Measured on the
// 2 mm free-space map of the MI tower (2026-12-10) unless noted.
//   circle: { d } round, centred on centre, across the normal
//   arcs:   { r0, r1, arcs: [[from, to]] } annular slots at height y (kidneys)
//   rect:   { w, t, along } slot w long (along the axis named), t wide, across the normal
//   zone:   { y: [y0, y1], r: [r0, r1], phi? } a region the duct ends in, any shape
'use strict';

const ST = require('./stubs.js');

module.exports = [
  // Hose stub in the main tube's moved supply opening (fittings/stubs.js), with its EPDM grommet.
  { id: 'supply-in', frame: 'stationary', role: 'inlet', centre: [0, ST.supply.y, 174], normal: [0, 0, -1], shape: { kind: 'circle', d: 2 * ST.supply.rIn } },
  // The bearing housing's two window-side kidneys, entered from below (housing Y 838.7..872.7).
  { id: 'housing-kidneys', frame: 'stationary', role: 'outlet', y: 838.7, normal: [0, 1, 0], shape: { kind: 'arcs', r0: 144, r1: 159, arcs: [[131, 177], [183, 229]] } },
  // The head floor's six kidneys over them (head floor Y 873.7..881.7): over the +-95 deg travel
  // some of them always lie over the housing's; the V-ring (r 175.9) closes the gap outside.
  { id: 'head-floor-kidneys', frame: 'rotating', role: 'inlet', y: 881.7, normal: [0, 1, 0], shape: { kind: 'arcs', r0: 144, r1: 159, arcs: [[30.5, 77], [81, 127], [131.5, 176.5], [183.5, 228.5], [233, 279], [283, 329.5]] } },
  // Air curtain: a slot under the pane (pane 972.9..1140.6, inner face z -214.1, x +-83.8),
  // inside the head tube wall (r 204.5) under the window frame, blowing up towards the pane;
  // its size and place are genes within these bounds.
  { id: 'pane-slot', frame: 'rotating', role: 'outlet', centre: [0, 966, -199], normal: [0, 1, 0], shape: { kind: 'rect', w: 140, t: 10, along: 'x' }, bounds: { y: [952, 972], w: [100, 167], t: [6, 14], z: [-204, -190] } },
  // Camera branch: ends round the converter above the a9 III body (body 490.6..578), under the
  // lens support (657.7), blowing down along the body.
  { id: 'camera-jet', frame: 'rotating', role: 'outlet', normal: [0, -1, 0], shape: { kind: 'zone', y: [590, 650], r: [70, 92] } },
  // Return: in at the tower bottom (the user: the air goes from below), out through the conduit
  // stub in the moved return opening (fittings/stubs.js); the cable buffer ring (r 135..169,
  // Y 278.7..318.7) stands over the bottom.
  { id: 'return-in', frame: 'stationary', role: 'inlet', normal: [0, -1, 0], shape: { kind: 'zone', y: [244, 300], r: [110, 155] } },
  { id: 'return-out', frame: 'stationary', role: 'outlet', centre: [0, ST.ret.y, 174], normal: [0, 0, 1], shape: { kind: 'circle', d: 2 * ST.ret.rIn } }
];
