window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Stationary tower: plinth, double-walled shell with the door and port openings, insulated floor,
// top cap with the 360 deg supply channel, decks at the PoC plate heights, posts, supply riser,
// service door. After Tower/src/parts-shell.js of the tower sketch (2026-11-23).
Wiring.siteParts.shell = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const { sheet, insul } = P;
  const S = P.shell;
  const rI = S.rIn;
  const rA = rI + sheet;
  const rB = rA + insul;
  const rO = rB + sheet;
  const sp = P.ports.supply;
  const rp = P.ports.ret;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'tower', moves: 'stationary' }, p));

  const pl = P.plinth;
  const h = pl.plate / 2;
  add({
    id: 'tower-plinth', label: 'Tower plinth, galvanised', colour: '#a9afb4',
    dims: `plate ${pl.plate} x ${pl.plate} x ${pl.plateT}, ring D${pl.ringR * 2} x ${pl.ringT} wall, top at Y ${pl.top}`,
    prims: [
      { box: [-h, h, 0, pl.plateT, -h, h] },
      { ring: { rIn: pl.ringR - pl.ringT, rOut: pl.ringR, y0: pl.plateT, y1: pl.top } },
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => ({ cyl: { r: 8, a: [sx * (h - 40), -40, sz * (h - 40)], b: [sx * (h - 40), pl.plateT + 18, sz * (h - 40)] } }))
    ]
  });

  // Openings in the shell wall: the door and the two ports (towards the box, phi 0).
  const cuts = (r) => [
    { y0: P.door.y0, y1: P.door.y1, gap: [P.door.phiA, P.door.phiB] },
    { y0: sp.y - sp.rStub - 2, y1: sp.y + sp.rStub + 2, gap: [-P.halfAngle(sp.rStub + 2, r), P.halfAngle(sp.rStub + 2, r)] },
    { y0: rp.y - rp.rStub - 2, y1: rp.y + rp.rStub + 2, gap: [-P.halfAngle(rp.rStub + 2, r), P.halfAngle(rp.rStub + 2, r)] }
  ];
  add({ id: 'tower-shell-outer', edges: false, label: 'Shell outer sheet (white)', colour: '#f2f1ec', dims: `D${rO * 2} outer, ${sheet} mm Al, Y ${S.y0}..${S.y1}`, prims: [{ ring: { rIn: rB, rOut: rO, y0: S.y0, y1: S.y1, cuts: cuts((rB + rO) / 2) } }] });
  add({ id: 'tower-shell-insulation', edges: false, label: 'Shell insulation', colour: '#ead889', dims: `${insul} mm gap, PU/PIR foam assumed`, prims: [{ ring: { rIn: rA, rOut: rB, y0: S.y0 + sheet, y1: P.topCap.y0, cuts: cuts((rA + rB) / 2) } }] });
  add({ id: 'tower-shell-inner', edges: false, label: 'Shell inner sheet', colour: '#c4c9cf', dims: `D${rI * 2} clear, ${sheet} mm Al`, prims: [{ ring: { rIn: rI, rOut: rA, y0: P.floorTop - sheet, y1: P.topCap.y0, cuts: cuts((rI + rA) / 2) } }] });
  add({
    id: 'tower-shell-floor', edges: false, label: 'Shell floor, insulated, closed', colour: '#ead889', dims: `Y ${S.y0}..${P.floorTop}`,
    prims: [{ ring: { rIn: 0, rOut: rB, y0: S.y0, y1: S.y0 + sheet } }, { ring: { rIn: 0, rOut: rA, y0: S.y0 + sheet, y1: P.floorTop } }]
  });

  const T = P.topCap;
  const R = P.riser;
  add({
    id: 'tower-top-cap', edges: false, label: 'Insulated top cap with 360 deg supply channel', colour: '#d6dadf',
    dims: `r ${T.rIn}..${rB}, Y ${T.y0}..${T.y1}, channel r ${T.chIn}..${T.chOut}`,
    prims: [
      { ring: { rIn: T.rIn, rOut: T.chIn, y0: T.y0, y1: T.y1 } },
      { ring: { rIn: T.chOut, rOut: rB, y0: T.y0, y1: T.y1 } },
      { ring: { rIn: T.chIn, rOut: T.chOut, y0: T.y0, y1: T.chBottom, phi: [R.half, 360 - 2 * R.half] } }
    ]
  });

  // Decks with a notch for the riser.
  const D = P.deck;
  const deck = (hole, y) => [
    { ring: { rIn: hole, rOut: D.r, y0: y, y1: y + D.t, phi: [R.half + 1, 360 - 2 * (R.half + 1)] } },
    { ring: { rIn: hole, rOut: R.rIn - 1, y0: y, y1: y + D.t, phi: [-R.half - 1, 2 * (R.half + 1)] } }
  ];
  add({ id: 'tower-bottom-deck', label: 'Bottom deck (gearbox mount, replaces the PoC bottom plate)', colour: '#b7bec6', dims: `D${D.r * 2} x ${D.t} Al at Y ${D.bottomY}, D${D.bottomHole * 2} centre hole; the return-air holes are not drawn`, prims: deck(D.bottomHole, D.bottomY) });
  add({ id: 'tower-top-deck', label: 'Top deck (bearing housing seat, replaces the PoC top plate)', colour: '#b7bec6', dims: `D${D.r * 2} x ${D.t} Al at Y ${D.topY}, D${D.topHole * 2} hole`, prims: deck(D.topHole, D.topY) });
  add({
    id: 'tower-posts', label: 'Four posts between floor and top deck', colour: '#b7bec6', dims: `D${P.posts.d} on r ${P.posts.r}`,
    prims: P.posts.phis.map((phi) => {
      const [x, z] = P.at(P.posts.r, phi);
      return { cyl: { r: P.posts.d / 2, a: [x, P.floorTop, z], b: [x, D.topY, z] } };
    })
  });
  add({ id: 'tower-supply-riser', label: 'Supply riser duct', colour: '#94c3ea', alpha: 0.7, dims: `r ${R.rIn}..${R.rOut} x ${2 * R.half} deg, Y ${R.y0}..${R.y1}`, prims: [{ ring: { rIn: R.rIn, rOut: R.rOut, y0: R.y0, y1: R.y1, phi: [-R.half, 2 * R.half] } }] });

  // Service door: double wall in the door opening, hinges on the phiB edge, handle near phiA.
  const dd = P.door;
  const a0 = dd.phiA + 0.6;
  const a1 = dd.phiB - 0.6;
  const [hx, hz] = P.at(rO + 14, dd.phiA + 9);
  const mid = (dd.y0 + dd.y1) / 2;
  add({
    id: 'tower-door', label: 'Service door, double-walled', colour: '#e9eef0', dims: `${dd.phiB - dd.phiA} deg wide (about 300 mm chord), Y ${dd.y0}..${dd.y1}, sill above the bottom reserve`,
    prims: [
      { ring: { rIn: rB, rOut: rO, y0: dd.y0 + 2, y1: dd.y1 - 2, phi: [a0, a1 - a0] } },
      { ring: { rIn: rI, rOut: rA, y0: dd.y0 + 2, y1: dd.y1 - 2, phi: [a0, a1 - a0] } },
      { box: [-6, 6, mid - 40, mid + 40, -6, 6], rotY: dd.phiA + 9, move: [hx, 0, hz] },
      ...[dd.y0 + 80, dd.y1 - 80].map((y) => {
        const [x, z] = P.at(rO + 6, dd.phiB);
        return { cyl: { r: 7, a: [x, y - 30, z], b: [x, y + 30, z] } };
      })
    ]
  });
  add({ id: 'tower-door-insulation', edges: false, label: 'Door insulation', colour: '#ead889', prims: [{ ring: { rIn: rA, rOut: rB, y0: dd.y0 + 2, y1: dd.y1 - 2, phi: [a0, a1 - a0] } }] });

  return parts;
})();
