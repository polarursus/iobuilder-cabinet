window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Rotating head: a cap over the shell top with the rain skirt, floor on the PoC platform,
// double-walled wall and top, window (one optical pane in the outer wall, insulated sleeve to the
// inner wall), drip lip, air-curtain nozzle fed from the floor plenum, PTC heater and the window
// sensors. After Tower/src/parts-head.js of the tower sketch (2026-11-23).
Wiring.siteParts.head = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const { sheet, insul } = P;
  const H = P.head;
  const W = P.win;
  const rI = P.shell.rIn;
  const rA = rI + sheet;
  const rB = rA + insul;
  const rO = rB + sheet;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'head', moves: 'rotating' }, p));
  const half = (r) => P.halfAngle(W.cutHalf, r);
  const cut = (r) => [{ y0: W.cutY0, y1: W.cutY1, gap: [180 - half(r), 180 + half(r)] }];

  add({ id: 'head-floor', label: 'Head floor plate with transfer holes', colour: '#9fb7cf', dims: `r ${H.floorRin}..${H.floorRout} x ${H.floorT}; the 3 x D14 transfer holes over the channel are not drawn`, prims: [{ ring: { rIn: H.floorRin, rOut: H.floorRout, y0: H.floorY, y1: H.floorY + H.floorT } }] });
  add({ id: 'head-wall-outer', edges: false, label: 'Head outer sheet', colour: '#e4edf6', dims: `D${rO * 2}, Y ${H.wallY0}..${H.top - sheet}`, prims: [{ ring: { rIn: rB, rOut: rO, y0: H.wallY0, y1: H.top - sheet, cuts: cut((rB + rO) / 2) } }] });
  add({ id: 'head-wall-insulation', edges: false, label: 'Head insulation', colour: '#ead889', dims: `${insul} mm`, prims: [{ ring: { rIn: rA, rOut: rB, y0: H.wallY0, y1: H.top - sheet, cuts: cut((rA + rB) / 2) } }, { ring: { rIn: 0, rOut: rA, y0: H.innerTop + sheet + 0.3, y1: H.top - sheet - 0.3 } }] });
  add({ id: 'head-wall-inner', edges: false, label: 'Head inner sheet', colour: '#b9c9d9', dims: `D${rI * 2} clear`, prims: [{ ring: { rIn: rI, rOut: rA, y0: H.wallY0, y1: H.innerTop, cuts: cut((rI + rA) / 2) } }, { ring: { rIn: 0, rOut: rA, y0: H.innerTop, y1: H.innerTop + sheet } }] });
  add({ id: 'head-top-sheet', label: 'Head top sheet', colour: '#e4edf6', dims: `D${(rO + 4) * 2}`, prims: [{ ring: { rIn: 0, rOut: rO + 4, y0: H.top - sheet, y1: H.top } }] });
  add({ id: 'head-skirt', label: 'Rain skirt: the head caps the shell top (labyrinth)', colour: '#e4edf6', dims: `r ${H.skirtR}..${H.skirtR + 2}, ${Math.round(H.floorY - H.skirtY0)} mm overlap`, prims: [{ ring: { rIn: H.skirtR, rOut: H.skirtR + 2, y0: H.skirtY0, y1: H.floorY } }] });

  // Window frame: bezel (clear aperture) and seat (holds the pane), both along Z.
  const yc = W.yc;
  const outline = P.rect(-W.frameHalf, W.frameHalf, yc - W.frameHalf, yc + W.frameHalf);
  add({
    id: 'head-window-frame', label: 'Metal window frame (bezel + pane seat)', colour: '#8d969f',
    dims: `${W.frameHalf * 2} x ${W.frameHalf * 2}, clear ${W.clearHalf * 2} x ${W.clearHalf * 2}`,
    prims: [
      { plate: { outline, holes: [P.rect(-W.clearHalf, W.clearHalf, yc - W.clearHalf, yc + W.clearHalf)], axis: 'z', at: W.frameZ0, t: W.seatZ - W.frameZ0 } },
      { plate: { outline, holes: [P.rect(-W.paneHalf, W.paneHalf, yc - W.paneHalf, yc + W.paneHalf)], axis: 'z', at: W.seatZ, t: W.frameZ1 - W.seatZ } }
    ]
  });
  add({ id: 'head-window-pane', label: 'Optical pane (single)', colour: '#bfe6f5', alpha: 0.35, dims: `${W.paneHalf * 2} x ${W.paneHalf * 2} x ${W.paneT}, outer face recessed ${W.paneZ - W.frameZ0} mm`, prims: [{ box: [-W.paneHalf, W.paneHalf, yc - W.paneHalf, yc + W.paneHalf, W.paneZ, W.paneZ + W.paneT] }] });
  add({
    id: 'head-window-sleeve', label: 'Insulated sleeve, inner wall to outer wall', colour: '#efe2ad',
    dims: `${W.sleeveIn * 2} x ${W.sleeveIn * 2} clear, ${W.sleeveOut - W.sleeveIn} mm wall, ${W.sleeveZ1 - W.sleeveZ0} mm long`,
    prims: [{ plate: { outline: P.rect(-W.sleeveOut, W.sleeveOut, yc - W.sleeveOut, yc + W.sleeveOut), holes: [P.rect(-W.sleeveIn, W.sleeveIn, yc - W.sleeveIn, yc + W.sleeveIn)], axis: 'z', at: W.sleeveZ0, t: W.sleeveZ1 - W.sleeveZ0 } }]
  });
  const L = W.lip;
  add({ id: 'head-window-lip', label: 'Drip / sun lip', colour: '#e4edf6', dims: `${L.half * 2} wide, ${W.frameZ0 - L.z0} mm overhang`, prims: [{ box: [-L.half, L.half, L.y, L.y + L.t, L.z0, -200] }, { box: [-L.half, L.half, L.y + L.t - L.drip, L.y + L.t, L.z0 - 2, L.z0 + 2] }] });

  // Air-curtain feed: plenum over the floor holes, riser, flat nozzle; the slot blows up across
  // the inner pane surface. Open faces are left out of the hollow boxes.
  const t = 1.5;
  const hollow = (x0, x1, y0, y1, z0, z1, open) => [
    ['x0', [x0, x0 + t, y0, y1, z0, z1]], ['x1', [x1 - t, x1, y0, y1, z0, z1]],
    ['y0', [x0, x1, y0, y0 + t, z0, z1]], ['y1', [x0, x1, y1 - t, y1, z0, z1]],
    ['z0', [x0, x1, y0, y1, z0, z0 + t]], ['z1', [x0, x1, y0, y1, z1 - t, z1]]
  ].filter(([k]) => !open.includes(k)).map(([, b]) => ({ box: b }));
  const slotZ = W.paneZ + W.paneT + 1;
  const ny0 = yc - W.sleeveIn;
  const ny1 = ny0 + 8;
  add({
    id: 'head-nozzle', label: 'Air-curtain feed: plenum, riser and flat nozzle', colour: '#94c3ea',
    dims: 'plenum 100 x 22 x 59, riser 100 x 20, nozzle 170 x 8 with a 4 mm slot',
    prims: [
      ...hollow(-50, 50, H.wallY0, H.wallY0 + 22, -184, -118, ['y0']),
      ...hollow(-50, 50, H.wallY0 + 22, ny0, -138, -118, ['y0', 'y1']),
      ...hollow(-85, 85, ny0, ny1, slotZ, -118, ['z0']),
      { box: [-85, 85, ny1, ny1 + 7, slotZ + 5, slotZ + 6.5] }
    ]
  });
  add({ id: 'head-ptc-heater', label: 'PTC heater 24 V 10-20 W + bimetal thermostat', colour: '#a8432a', dims: '60 x 12 x 12 element, D14 thermostat', prims: [{ box: [W.paneHalf - 12, W.paneHalf, yc - 55, yc + 5, W.frameZ1 - 14, W.frameZ1 - 2] }, { cyl: { r: 7, a: [W.paneHalf - 8, yc + 22, W.frameZ1 - 8], b: [W.paneHalf, yc + 22, W.frameZ1 - 8] } }] });
  add({ id: 'head-trh-window', label: 'T/RH probe, air behind the window', colour: '#ff9b1f', dims: 'D12 x 40 probe', prims: [{ cyl: { r: 6, a: [85, yc + 85, W.sleeveZ0], b: [85, yc + 85, W.sleeveZ1 - 10] } }] });
  add({ id: 'head-ntc-glass', label: 'NTC bonded to the inner pane, outside the field of view', colour: '#ff9b1f', dims: 'D6 bead', prims: [{ cyl: { r: 3.5, a: [97, yc + 97, W.paneZ + W.paneT], b: [97, yc + 97, W.paneZ + W.paneT + 3] } }] });
  return parts;
})();
