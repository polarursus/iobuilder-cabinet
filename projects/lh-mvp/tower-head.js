window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Rotating head: floor ring with an upturned rim on the PoC platform, one metal tube screwed to
// the rim with flush screws that hangs over the shell tube top as a skirt (labyrinth, hemmed
// edge), lining inside, sloped lid pressed on its top; the window recessed in a pocket of the
// tube (one optical pane, insulated sleeve through the lining), so nothing on the rotating head
// stands out of the tube; air-curtain nozzle fed from the floor plenum, PTC heater and the
// window sensors. After
// Tower/src/parts-head.js of the tower sketch (2026-11-23).
Wiring.siteParts.head = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const { sheet, insul } = P;
  const H = P.head;
  const W = P.win;
  const T = P.shellTube;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'head', moves: 'rotating' }, p));
  const half = (r) => P.halfAngle(W.cutHalf, r);
  const cut = (r) => [{ y0: W.cutY0, y1: W.cutY1, gap: [180 - half(r), 180 + half(r)] }];
  const pocketGap = (r) => P.halfAngle(W.pocketHalf, r);
  const cutTube = (r) => [{ y0: W.yc - W.pocketHalf, y1: W.yc + W.pocketHalf, gap: [180 - pocketGap(r), 180 + pocketGap(r)] }];
  const rimIn = H.floorRout - H.rimT;
  // Roof plane through the lid's window edge; the same plane for every part under it.
  const lidR = H.rOut + 1 + sheet;
  const slope = (whole) => Object.assign({ at: lidR, whole: !!whole }, H.roof);
  const drop = 2 * lidR * Math.tan(H.roof.deg * Math.PI / 180);

  add({
    id: 'head-floor', label: 'Head floor ring with upturned rim', colour: '#9fb7cf',
    dims: `r ${H.floorRin}..${H.floorRout} x ${H.floorT}, rim to Y ${Math.round(H.rimTop)}; the 3 x D14 transfer holes over the channel are not drawn`,
    prims: [{ ring: { rIn: H.floorRin, rOut: H.floorRout, y0: H.floorY, y1: H.floorY + H.floorT } }, { ring: { rIn: rimIn, rOut: H.floorRout, y0: H.floorY + H.floorT, y1: H.rimTop } }]
  });
  add({
    id: 'head-tube', edges: false, label: 'Head tube: hangs over the shell tube as a skirt', colour: '#e4edf6',
    dims: `D${H.rOut * 2} x ${sheet} Al, Y ${Math.round(H.skirtY0)}..${Math.round(H.tubeTop)} over the window, cut at ${H.roof.deg} deg; skirt ${Math.round(T.y1 - H.skirtY0)} mm below the shell top, ${P.gap} mm gap, hemmed bottom edge`,
    prims: [
      { ring: { rIn: H.rIn, rOut: H.rOut, y0: H.skirtY0, y1: H.tubeTop, cuts: cutTube((H.rIn + H.rOut) / 2), slope: slope() } },
      { ring: { rIn: H.rOut, rOut: H.rOut + 2.5, y0: H.skirtY0, y1: H.skirtY0 + 5 } }
    ]
  });
  add({
    id: 'head-lining', edges: false, label: 'Head lining', colour: '#ead889', dims: `${insul} mm closed-cell foam, wall and under the lid`,
    prims: [
      { ring: { rIn: H.lin, rOut: rimIn, y0: H.wallY0, y1: H.rimTop, cuts: cut((H.lin + rimIn) / 2) } },
      { ring: { rIn: H.lin, rOut: H.rIn, y0: H.rimTop, y1: H.innerTop, cuts: cut((H.lin + H.rIn) / 2), slope: slope() } },
      { ring: { rIn: 0, rOut: H.rIn, y0: H.innerTop, y1: H.tubeTop, slope: slope(true) } }
    ]
  });
  add({
    id: 'head-lid', label: 'Sloped head lid, pressed on from above', colour: '#e4edf6',
    dims: `D${lidR * 2}, ${H.roof.deg} deg, high over the window: ${Math.round(drop)} mm lower at the back, where the rain runs off; rim ${Math.round(H.top - H.lidRim)} mm over the tube`,
    prims: [{ ring: { rIn: 0, rOut: lidR, y0: H.tubeTop, y1: H.top, slope: slope(true) } }, { ring: { rIn: H.rOut + 1, rOut: lidR, y0: H.lidRim, y1: H.tubeTop, slope: slope(true) } }]
  });
  const K = P.closed;
  add({ id: 'head-sensor-band', edges: false, label: 'Steel target band inside the skirt (for BG4)', colour: '#7d858d', dims: `${K.band.t} mm galvanised steel, Y ${K.band.y0}..${K.band.y1}, all round`, prims: [{ ring: { rIn: H.rIn - K.band.t, rOut: H.rIn - 0.2, y0: K.band.y0, y1: K.band.y1 } }] });
  const Q = P.screws;
  add({
    id: 'head-screws', label: 'Countersunk captive screws, head tube to the floor rim', colour: '#3b3f44', dims: `${Q.n} x M${Q.d} at Y ${Math.round(H.screwY)}, heads flush with the tube`,
    prims: Array.from({ length: Q.n }, (_, i) => {
      const phi = Q.phi0 + (360 * i) / Q.n;
      const [ax, az] = P.at(rimIn, phi);
      const [bx, bz] = P.at(H.rOut + 0.2, phi);
      return { cyl: { r: Q.d / 2 + 2, a: [ax, H.screwY, az], b: [bx, H.screwY, bz] } };
    })
  });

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
  // Window pocket: side walls, the top wall (rain hood) and the sill, from the tube surface back
  // to the bezel plane.
  const ph = W.pocketHalf;
  const rS = H.rOut - 1;
  const arc = [];
  for (let x = -ph; x <= ph + 0.01; x += ph / 11) arc.push([x, -Math.sqrt(rS * rS - x * x)]);
  const lid = (y) => ({ plate: { outline: arc.concat([[ph, W.frameZ0], [-ph, W.frameZ0]]), axis: 'y', at: y, t: sheet } });
  const zEdge = -Math.sqrt(rS * rS - ph * ph);
  const side = (x) => ({ plate: { outline: [[zEdge, yc - ph], [W.frameZ0, yc - ph], [W.frameZ0, yc + ph], [zEdge, yc + ph]], axis: 'x', at: x, t: sheet } });
  add({
    id: 'head-window-pocket', label: 'Window pocket: the window sits inside the tube, the top wall is the rain hood', colour: '#e4edf6',
    dims: `${ph * 2} x ${ph * 2} opening, ${Math.round(-rS - W.frameZ0)} mm deep at the centre; the sill drains outwards (slope not drawn); nothing stands out of the tube`,
    prims: [lid(yc + ph), lid(yc - ph - sheet), side(ph), side(-ph - sheet)]
  });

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
    dims: 'plenum 100 x 22 x 64, riser 100 x 20, nozzle 170 x 8 with a 4 mm slot; the nozzle sits on the window frame and plugs onto the riser',
    prims: [
      ...hollow(-50, 50, H.wallY0, H.wallY0 + 22, -196, -132, ['y0']),
      ...hollow(-50, 50, H.wallY0 + 22, ny0, -152, -132, ['y0', 'y1']),
      ...hollow(-85, 85, ny0, ny1, slotZ, -132, ['z0']),
      { box: [-85, 85, ny1, ny1 + 7, slotZ + 5, slotZ + 6.5] }
    ]
  });
  add({ id: 'head-ptc-heater', label: 'PTC heater 24 V 10-20 W + bimetal thermostat', colour: '#a8432a', dims: '60 x 12 x 12 element, D14 thermostat', prims: [{ box: [W.paneHalf - 12, W.paneHalf, yc - 55, yc + 5, W.frameZ1 - 14, W.frameZ1 - 2] }, { cyl: { r: 7, a: [W.paneHalf - 8, yc + 22, W.frameZ1 - 8], b: [W.paneHalf, yc + 22, W.frameZ1 - 8] } }] });
  add({ id: 'head-trh-window', label: 'T/RH probe, air behind the window', colour: '#ff9b1f', dims: 'D12 x 40 probe', prims: [{ cyl: { r: 6, a: [85, yc + 85, W.sleeveZ0], b: [85, yc + 85, W.sleeveZ1 - 10] } }] });
  add({ id: 'head-ntc-glass', label: 'NTC bonded to the inner pane, outside the field of view', colour: '#ff9b1f', dims: 'D6 bead', prims: [{ cyl: { r: 3.5, a: [97, yc + 97, W.paneZ + W.paneT], b: [97, yc + 97, W.paneZ + W.paneT + 3] } }] });
  return parts;
})();
