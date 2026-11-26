window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Rotating head: flat floor ring on the PoC platform with an aluminium rim ring, one bought steel
// tube (white powder coat) screwed to the rim with flush screws that hangs over the body tube top
// as a skirt, an aluminium ring in its bottom closing the gap to 8 mm, lining inside, a flat
// steel lid welded on the sloped cut; the window recessed in an aluminium pocket of the tube (one
// optical pane, insulated sleeve), so nothing on the rotating head stands out of the tube; the
// air-curtain feed (arc slot in the floor, ring plenum, riser box, nozzle, bypass), PTC heater,
// the window sensors and the bonding braids. After
// Tower/src/parts-head.js of the tower sketch (2026-11-23).
Wiring.siteParts.head = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const { sheet, insul } = P;
  const H = P.head;
  const W = P.win;
  const T = P.body;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'head', moves: 'rotating' }, p));
  const half = (r) => P.halfAngle(W.cutHalf, r);
  const cut = (r) => [{ y0: W.cutY0, y1: W.cutY1, gap: [180 - half(r), 180 + half(r)] }];
  const pocketGap = (r) => P.halfAngle(W.pocketHalf, r);
  const cutTube = (r) => [{ y0: W.yc - W.pocketHalf, y1: W.yc + W.pocketHalf, gap: [180 - pocketGap(r), 180 + pocketGap(r)] }];
  const rimIn = H.floorRout - H.rimT;
  // Roof plane through the lid's window edge; the same plane for every part under it.
  const lidR = H.rOut;
  const slope = (whole) => Object.assign({ at: lidR, whole: !!whole }, H.roof);
  const drop = 2 * lidR * Math.tan(H.roof.deg * Math.PI / 180);

  // Head floor with the arc slot over the channel (feed), bridged by spokes.
  const FD = P.feed;
  const FS = FD.floorSlot;
  const slotLen = 2 * Math.PI * (FS.rIn + FS.rOut) / 2 * FS.phi[1] / 360;
  add({
    id: 'head-floor', material: 'aluminium', label: 'Head floor ring (sheet laser) with the feed arc slot', colour: '#9fb7cf',
    dims: `r ${H.floorRin}..${H.floorRout.toFixed(1)} x ${H.floorT}, flat; arc slot r ${FS.rIn}..${FS.rOut} over ${FS.phi[1]} deg at the back (${Math.round(slotLen)} mm long, ${FS.spokes.length} spokes of ${FS.spokeW} mm, rounded edges), over the riser top at every head angle of the travel`,
    prims: [
      { ring: { rIn: H.floorRin, rOut: FS.rIn, y0: H.floorY, y1: H.floorY + H.floorT } },
      { ring: { rIn: FS.rOut, rOut: H.floorRout, y0: H.floorY, y1: H.floorY + H.floorT } },
      { ring: { rIn: FS.rIn, rOut: FS.rOut, y0: H.floorY, y1: H.floorY + H.floorT, phi: [FS.phi[0] + FS.phi[1], 360 - FS.phi[1]] } },
      ...FS.spokes.map((phi) => ({ box: [-FS.spokeW / 2, FS.spokeW / 2, H.floorY, H.floorY + H.floorT, FS.rIn - 1, FS.rOut + 1], rotY: phi }))
    ]
  });
  add({
    id: 'head-rim', material: 'aluminium', label: 'Aluminium rim ring on the head floor, carries the head tube', colour: '#8e9398',
    dims: `r ${rimIn.toFixed(1)}..${H.floorRout.toFixed(1)}, Y ${Math.round(H.floorY + H.floorT)}..${Math.round(H.rimTop)}: three 5 mm aluminium rings from the sheet laser, stacked and screwed to the floor ring with countersunk M4; the head tube screws go into tapped M5 holes`,
    prims: [{ ring: { rIn: rimIn, rOut: H.floorRout, y0: H.floorY + H.floorT, y1: H.rimTop } }]
  });
  add({
    id: 'head-tube', material: 'powder-white', edges: false, label: 'Head tube, steel, white powder coat: hangs over the body tube as a skirt', colour: '#e4edf6',
    dims: `${H.od} x ${H.wall} steel tube (bought), Y ${Math.round(H.skirtY0)}..${Math.round(H.tubeTop)} over the window, cut at ${H.roof.deg} deg on the tube laser; skirt ${Math.round(T.y1 - H.skirtY0)} mm below the body top`,
    prims: [{ ring: { rIn: H.rIn, rOut: H.rOut, y0: H.skirtY0, y1: H.tubeTop, cuts: cutTube((H.rIn + H.rOut) / 2), slope: slope() } }]
  });
  const SR = H.skirtRing;
  add({
    id: 'head-skirt-ring', material: 'aluminium', label: 'Aluminium skirt ring: 8 mm gap to the body tube', colour: '#8e9398',
    dims: `r ${SR.rIn}..${(H.rIn - 0.3).toFixed(1)} x ${SR.h} mm in the skirt bottom (sheet laser, edges rounded), on ${SR.clips} angle clips 20 x 20 x 2 (tube laser) riveted through the tube; ${P.gap} mm gap to the body tube`,
    prims: [{ ring: { rIn: SR.rIn, rOut: H.rIn - 0.3, y0: H.skirtY0, y1: H.skirtY0 + SR.h } }].concat(
      Array.from({ length: SR.clips }, (_, i) => ({ box: [-10, 10, H.skirtY0 + SR.h, H.skirtY0 + SR.h + 20, H.rIn - 20, H.rIn - 0.3], rotY: 36 + (360 / SR.clips) * i })))
  });
  add({
    id: 'head-lining', material: 'foam-black', edges: false, label: 'Head lining', colour: '#ead889', dims: `${insul} mm closed-cell foam, wall and under the lid`,
    prims: [
      { ring: { rIn: H.lin, rOut: rimIn, y0: H.wallY0, y1: H.rimTop, cuts: cut((H.lin + rimIn) / 2) } },
      { ring: { rIn: H.lin, rOut: H.rIn, y0: H.rimTop, y1: H.innerTop, cuts: cut((H.lin + H.rIn) / 2), slope: slope() } },
      { ring: { rIn: 0, rOut: H.rIn, y0: H.innerTop, y1: H.tubeTop, slope: slope(true) } }
    ]
  });
  add({
    id: 'head-lid', material: 'powder-white', label: 'Head lid: flat steel plate welded on the sloped cut', colour: '#e4edf6',
    dims: `${H.lidT} mm steel ellipse (sheet laser), TIG stitch-welded on by hand and ground, ${H.roof.deg} deg, high over the window: ${Math.round(drop)} mm lower at the back, where the rain runs off; powder coated with the tube`,
    prims: [{ ring: { rIn: 0, rOut: lidR, y0: H.tubeTop, y1: H.tubeTop + H.lidT, slope: slope(true) } }]
  });
  const Q = P.screws;
  add({
    id: 'head-screws', material: 'steel-dark', label: 'Captive button-head screws, head tube to the aluminium rim', colour: '#3b3f44', dims: `${Q.n} x M5 ISO 7380 low rounded button heads at Y ${Math.round(H.screwY)} into heat-set inserts (the 2 mm wall takes no countersink)`,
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
    id: 'head-window-frame', material: 'aluminium', label: 'Metal window frame (bezel + pane seat)', colour: '#8d969f',
    dims: `${W.frameHalf * 2} x ${W.frameHalf * 2}, clear ${W.clearHalf * 2} x ${W.clearHalf * 2}`,
    prims: [
      { plate: { outline, holes: [P.rect(-W.clearHalf, W.clearHalf, yc - W.clearHalf, yc + W.clearHalf)], axis: 'z', at: W.frameZ0, t: W.seatZ - W.frameZ0 } },
      { plate: { outline, holes: [P.rect(-W.paneHalf, W.paneHalf, yc - W.paneHalf, yc + W.paneHalf)], axis: 'z', at: W.seatZ, t: W.frameZ1 - W.seatZ } }
    ]
  });
  add({ id: 'head-window-pane', material: 'glass', label: 'Optical pane (single)', colour: '#bfe6f5', alpha: 0.35, dims: `${W.paneHalf * 2} x ${W.paneHalf * 2} x ${W.paneT}, outer face recessed ${W.paneZ - W.frameZ0} mm`, prims: [{ box: [-W.paneHalf, W.paneHalf, yc - W.paneHalf, yc + W.paneHalf, W.paneZ, W.paneZ + W.paneT] }] });
  add({
    id: 'head-window-sleeve', material: 'foam-black', label: 'Insulated sleeve, inner wall to outer wall', colour: '#efe2ad',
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
    id: 'head-window-pocket', material: 'aluminium', label: 'Window pocket (2 mm aluminium plates from the sheet laser, riveted on angle strips): the window sits inside the tube, the top wall is the rain hood', colour: '#8e9398',
    dims: `${ph * 2} x ${ph * 2} opening, ${Math.round(-rS - W.frameZ0)} mm deep at the centre; the sill drains outwards (slope not drawn); nothing stands out of the tube`,
    prims: [lid(yc + ph), lid(yc - ph - sheet), side(ph), side(-ph - sheet)]
  });

  // Air-curtain feed: ring plenum on the head floor over the arc slot, riser box at the front,
  // flat nozzle under the clear aperture; the slot blows up across the inner pane surface; holes
  // in the ring top at the back let the rest into the head. Open faces are left out of the
  // hollow boxes.
  const t = 1.5;
  const hollow = (x0, x1, y0, y1, z0, z1, open) => [
    ['x0', [x0, x0 + t, y0, y1, z0, z1]], ['x1', [x1 - t, x1, y0, y1, z0, z1]],
    ['y0', [x0, x1, y0, y0 + t, z0, z1]], ['y1', [x0, x1, y1 - t, y1, z0, z1]],
    ['z0', [x0, x1, y0, y1, z0, z0 + t]], ['z1', [x0, x1, y0, y1, z1 - t, z1]]
  ].filter(([k]) => !open.includes(k)).map(([, b]) => ({ box: b }));
  const RG = FD.ring;
  const ringY1 = H.wallY0 + RG.h;
  const slotZ = W.paneZ + W.paneT + 1;
  const nozzleHalf = W.clearHalf + 2;
  const ny1 = yc - W.clearHalf - 2;
  const ny0 = ny1 - FD.nozzleH;
  const frameBottom = yc - W.frameHalf;
  const RS = FD.rise;
  const BP = FD.bypass;
  add({
    id: 'head-nozzle', label: 'Air-curtain feed: ring plenum, riser box and flat nozzle', colour: '#94c3ea',
    dims: `ring plenum r ${RG.rIn}..${RG.rOut} x ${RG.h} on the head floor, riser box ${2 * RS.half} x ${RS.z1 - RS.z0} at the front, nozzle ${Math.round(2 * nozzleHalf)} wide with a ${FD.slotT} mm slot (${Math.round(2 * nozzleHalf * FD.slotT)} mm2) under the clear aperture; bypass ${BP.holes} x D${BP.d} in the ring top at the back; the nozzle sits on the window frame and plugs onto the riser box`,
    prims: [
      { ring: { rIn: RG.rIn, rOut: RG.rIn + RG.t, y0: H.wallY0, y1: ringY1 } },
      { ring: { rIn: RG.rOut - RG.t, rOut: RG.rOut, y0: H.wallY0, y1: ringY1 } },
      { ring: { rIn: RG.rIn, rOut: RG.rOut, y0: ringY1 - RG.t, y1: ringY1 } },
      ...hollow(-RS.half, RS.half, ringY1, frameBottom, -Math.floor(Math.sqrt(RG.rOut ** 2 - RS.half ** 2)), RS.z1, ['y0', 'y1']),
      ...hollow(-RS.half, RS.half, frameBottom, ny0, RS.z0, RS.z1, ['y0', 'y1']),
      ...hollow(-nozzleHalf, nozzleHalf, ny0, ny1, slotZ, RS.z1, ['z0']),
      { box: [-nozzleHalf, nozzleHalf, ny1, ny1 + 7, slotZ + FD.slotT - 2.5, slotZ + FD.slotT - 1] }
    ]
  });
  add({
    id: 'head-feed-bypass', label: 'Feed bypass: holes in the ring plenum top at the back', colour: '#5b8fbf',
    dims: `${BP.holes} x D${BP.d} (${Math.round(BP.holes * Math.PI * BP.d * BP.d / 4)} mm2) over ${BP.phi[1]} deg at the back of the head; the holes are not drawn one by one`,
    prims: [{ ring: { rIn: RG.rIn + RG.t, rOut: RG.rOut - RG.t, y0: ringY1 - 0.5, y1: ringY1 + 0.5, phi: BP.phi } }]
  });
  // PTC heater on the inner face of the frame seat beside the pane edge (in a notch of the
  // sleeve), outside the beam; the pane NTC in a corner of the pane, outside the beam too.
  add({ id: 'head-ptc-heater', label: 'PTC heater 24 V 10-20 W + bimetal thermostat', colour: '#a8432a', dims: '60 x 12 x 12 element on the frame seat beside the pane edge, D14 thermostat', prims: [{ box: [W.paneHalf - 2, W.paneHalf + 10, yc - 55, yc + 5, W.frameZ1, W.frameZ1 + 12] }, { cyl: { r: 7, a: [W.paneHalf + 4, yc + 22, W.frameZ1], b: [W.paneHalf + 4, yc + 22, W.frameZ1 + 10] } }] });
  const nc = W.paneHalf - 8;
  add({ id: 'head-ntc-glass', label: 'NTC bonded to the inner pane, outside the field of view', colour: '#ff9b1f', dims: 'D6 bead in a corner of the pane', prims: [{ cyl: { r: 3.5, a: [nc, yc + nc, W.paneZ + W.paneT], b: [nc, yc + nc, W.paneZ + W.paneT + 3] } }] });
  // Bonding braids across the head's screwed joint (head tube to the floor rim), from the rim
  // top to the tube under a notch of the lining, between the screws.
  const BD = P.bond;
  add({
    id: 'head-bond-braids', material: 'copper', label: 'Bonding braids: head tube to the head floor rim', colour: '#b87333',
    dims: `${BD.headJoints.length} flat tinned copper braids, 16 mm2, under a lining notch at phi ${BD.headJoints.join(' and ')} deg; inside the head, nothing outside`,
    prims: BD.headJoints.map((phi) => {
      const p = (r, y) => { const [x, z] = P.at(r, phi); return [x, y, z]; };
      return { tube: { r: BD.braidR, points: [p(rimIn - 1, H.rimTop - 6), p(rimIn + 1, H.rimTop + 2), p(H.rIn - BD.braidR, H.rimTop + 8)] } };
    })
  });
  return parts;
})();
