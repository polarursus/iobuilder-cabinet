window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Rotating head after the user's tower assembly 4: the top cover 404 x 2.0 hangs over the main
// tube top as a skirt, its 5 mm ring on the main tube, the roof cut at 21.7 deg high over the
// window with a flat lid; the mirror line (assembly 4) carries the supply from the ring channel
// up to the window, the top holder and the mirror mount (assembly 4) stand on the platform. Kept
// from the earlier head: the window recessed in an aluminium pocket of the tube (one 6.6 in NiSi
// pane, insulated sleeve), the lining wherever no duct lies against the wall (10 mm under the
// roof, where the mirror's back edge stands 11 mm under it), the PTC heater, the window sensors
// and the bonding braids. The floor ring and the rim that carry the cover are placeholders:
// assembly 4 draws no carrier.
Wiring.siteParts.head = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const { sheet, insul } = P;
  const H = P.head;
  const W = P.win;
  const T = P.body;
  const ML = P.duct.mirrorLine;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'head', moves: 'rotating' }, p));
  const dir = 'TOWER_LHP-ASSY4';
  const asm4 = (id, label, colour, bbox, extra) => add(Object.assign({
    id, label, colour, bbox, lift: P.dz, kicker: 'Tower assembly 4', model: { file: `${dir}/${id}.glb` }
  }, extra || {}));
  const half = (r) => P.halfAngle(W.cutHalf, r);
  const cut = (r) => [{ y0: W.cutY0, y1: W.cutY1, gap: [180 - half(r), 180 + half(r)] }];
  const pocketGap = (r) => P.halfAngle(W.pocketHalf, r);
  const cutTube = (r) => [{ y0: W.yc - W.pocketHalf, y1: W.yc + W.pocketHalf, gap: [180 - pocketGap(r), 180 + pocketGap(r)] }];
  // The lining is left out where the mirror line lies against the wall at the window side.
  const ductCut = { y0: H.wallY0, y1: ML.y1, gap: [180 - ML.phi, 180 + ML.phi] };
  const rimIn = H.floorRout - H.rimT;
  // Roof plane through the lid's window edge; the same plane for every part under it.
  const lidR = H.rOut;
  const slope = (whole) => Object.assign({ at: lidR, whole: !!whole }, H.roof);
  const drop = 2 * lidR * Math.tan(H.roof.deg * Math.PI / 180);

  add({
    id: 'head-floor', material: 'aluminium', label: 'Head floor ring on the top holder (placeholder carrier of the top cover)', colour: '#9fb7cf',
    dims: `r ${H.floorRin}..${H.floorRout.toFixed(1)} x ${H.floorT} (sheet laser) at Y ${Math.round(H.floorY)}, screwed to the top holder over the ring channel; cut over +-${ML.phi} deg at the window side, where the mirror line rises; assembly 4 draws no carrier for the cover`,
    prims: [{ ring: { rIn: H.floorRin, rOut: H.floorRout, y0: H.floorY, y1: H.floorY + H.floorT, phi: [180 + ML.phi, 360 - 2 * ML.phi] } }]
  });
  add({
    id: 'head-rim', material: 'aluminium', label: 'Aluminium rim ring on the head floor, carries the top cover (placeholder)', colour: '#8e9398',
    dims: `r ${rimIn.toFixed(1)}..${H.floorRout.toFixed(1)}, Y ${Math.round(H.floorY + H.floorT)}..${Math.round(H.rimTop)}: aluminium rings from the sheet laser, stacked and screwed to the floor ring; the cover screws go into tapped M5 holes; cut at the mirror line`,
    prims: [{ ring: { rIn: rimIn, rOut: H.floorRout, y0: H.floorY + H.floorT, y1: H.rimTop, phi: [180 + ML.phi, 360 - 2 * ML.phi] } }]
  });
  const SR = H.skirtRing;
  add({
    id: 'head-tube', material: 'powder-white', edges: false, label: 'Top cover (assembly 4), white powder coat: hangs over the main tube as a skirt', colour: '#e4edf6',
    dims: `${H.od} x ${H.wall} tube, Y ${Math.round(H.skirtY0)}..${Math.round(H.tubeTop)} over the window, cut at ${H.roof.deg} deg (assembly 4); skirt ${Math.round(T.y1 - H.skirtY0)} mm below the main tube top; the window cut-out of the NiSi pane (not assembly 4's 6 in filter tray); the tube size is not a stock steel size: source open`,
    prims: [{ ring: { rIn: H.rIn, rOut: H.rOut, y0: H.skirtY0, y1: H.tubeTop, cuts: cutTube((H.rIn + H.rOut) / 2), slope: slope() } }]
  });
  add({
    id: 'head-skirt-ring', material: 'powder-white', label: 'Skirt ring in the top cover bottom, on the main tube (assembly 4)', colour: '#e4edf6',
    dims: `r ${SR.rIn}..${H.rIn} x ${SR.h} mm at Y ${Math.round(H.skirtY0)}: assembly 4 draws it on the main tube (no gap); running clearance and seal open`,
    prims: [{ ring: { rIn: SR.rIn, rOut: H.rIn, y0: H.skirtY0, y1: H.skirtY0 + SR.h } }]
  });
  add({
    id: 'head-lining', material: 'foam-black', edges: false, label: 'Head lining (where no duct lies against the wall)', colour: '#ead889',
    dims: `${insul} mm Kaiflex KKplus s1 plain sheet on the wall from the head floor up, left out round the window and over +-${ML.phi} deg at the window side up to Y ${Math.round(ML.y1)} where the mirror line rises; ${H.roofInsul} mm under the lid (the mirror's back edge stands 11 mm under the roof)`,
    prims: [
      { ring: { rIn: H.lin, rOut: rimIn, y0: H.wallY0, y1: H.rimTop, cuts: cut((H.lin + rimIn) / 2).concat([ductCut]) } },
      { ring: { rIn: H.lin, rOut: H.rIn, y0: H.rimTop, y1: H.innerTop, cuts: cut((H.lin + H.rIn) / 2).concat([ductCut]), slope: slope() } },
      { ring: { rIn: 0, rOut: H.rIn, y0: H.innerTop, y1: H.tubeTop, slope: slope(true) } }
    ]
  });
  add({
    id: 'head-lid', material: 'powder-white', label: 'Lid: flat plate on the sloped cut of the top cover', colour: '#e4edf6',
    dims: `${H.lidT} mm steel ellipse (sheet laser), ${H.roof.deg} deg (assembly 4), high over the window: ${Math.round(drop)} mm lower at the back, where the rain runs off; powder coated with the tube`,
    prims: [{ ring: { rIn: 0, rOut: lidR, y0: H.tubeTop, y1: H.tubeTop + H.lidT, slope: slope(true) } }]
  });
  const Q = P.screws;
  add({
    id: 'head-screws', material: 'steel-dark', label: 'Captive button-head screws, top cover to the aluminium rim', colour: '#3b3f44', dims: `${Q.n} x M5 ISO 7380 low rounded button heads at Y ${Math.round(H.screwY)} into tapped holes of the rim`,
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
  add({ id: 'head-window-pane', material: 'glass', label: 'Optical pane (NiSi 6.6 x 6.6 in)', colour: '#bfe6f5', alpha: 0.35, dims: `${W.paneHalf * 2} x ${W.paneHalf * 2} x ${W.paneT}, outer face recessed ${W.paneZ - W.frameZ0} mm`, prims: [{ box: [-W.paneHalf, W.paneHalf, yc - W.paneHalf, yc + W.paneHalf, W.paneZ, W.paneZ + W.paneT] }] });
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

  // PTC heater on the inner face of the frame seat beside the pane edge (in a notch of the
  // sleeve), outside the beam; the pane NTC in a corner of the pane, outside the beam too.
  add({ id: 'head-ptc-heater', label: 'PTC heater 24 V 10-20 W + bimetal thermostat', colour: '#a8432a', dims: '60 x 12 x 12 element on the frame seat beside the pane edge, D14 thermostat', prims: [{ box: [W.paneHalf - 2, W.paneHalf + 10, yc - 55, yc + 5, W.frameZ1, W.frameZ1 + 12] }, { cyl: { r: 7, a: [W.paneHalf + 4, yc + 22, W.frameZ1], b: [W.paneHalf + 4, yc + 22, W.frameZ1 + 10] } }] });
  const nc = W.paneHalf - 8;
  add({ id: 'head-ntc-glass', label: 'NTC bonded to the inner pane, outside the field of view', colour: '#ff9b1f', dims: 'D6 bead in a corner of the pane', prims: [{ cyl: { r: 3.5, a: [nc, yc + nc, W.paneZ + W.paneT], b: [nc, yc + nc, W.paneZ + W.paneT + 3] } }] });
  // Bonding braids across the head's screwed joint (cover to the floor rim), from the rim top to
  // the tube under a notch of the lining, between the screws.
  const BD = P.bond;
  add({
    id: 'head-bond-braids', material: 'copper', label: 'Bonding braids: top cover to the head floor rim', colour: '#b87333',
    dims: `${BD.headJoints.length} flat tinned copper braids, 16 mm2, under a lining notch at phi ${BD.headJoints.join(' and ')} deg; inside the head, nothing outside`,
    prims: BD.headJoints.map((phi) => {
      const p = (r, y) => { const [x, z] = P.at(r, phi); return [x, y, z]; };
      return { tube: { r: BD.braidR, points: [p(rimIn - 1, H.rimTop - 6), p(rimIn + 1, H.rimTop + 2), p(H.rIn - BD.braidR, H.rimTop + 8)] } };
    })
  });

  // Rotating parts of assembly 4: the top holder on the platform, the mirror line from the ring
  // channel up to the window and the mirror mount.
  asm4('assy4-top-holder', 'Top holder (assembly 4): D300 plate on the rotating platform', '#b7bec6', [[-149.4, 883.7, -150], [149.4, 889.7, 150]], { material: 'aluminium', dims: 'D300 x 6 at Y 883.7..889.7, screwed to the platform; carries the mirror mount and the head floor' });
  asm4('assy4-mirror-line', 'Mirror line (assembly 4, blue ASA): supply from the ring channel up to the window', '#5b9bd5', [[-137.4, 889.7, -185], [137.4, 1044.4, -100.3]], {
    dims: `flat duct 275 mm across at the window side, Y ${Math.round(ML.y0)}..${Math.round(ML.y1)}, picks the air up from the ring channel and blows it up the window; drawn for assembly 4's smaller window: its top end runs into the NiSi pane's pocket and sleeve, to reshape (DECISIONS asm4-mirror-line)`
  });
  asm4('assy4-mirror-mount', 'Mirror mount (assembly 4) on the top holder', '#99a1ab', [[-133, 889.7, -11.3], [133, 1139.7, 132.4]], {
    material: 'aluminium', dims: 'side plates and a cross bracket from the top holder up to the mirror boss, Y 889.7..1139.7; metal (print rule: nothing printed holds the optics)'
  });
  return parts;
})();
