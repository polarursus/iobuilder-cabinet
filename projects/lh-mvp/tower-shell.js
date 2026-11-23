window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Stationary tower: plinth with its spigot and the insulated floor, the base tube with the port
// openings, the shell tube slid over it from above, both lined inside and joined by captive
// screws through an EPDM band; the inner frame stands on the floor on its own: decks at the PoC
// plate heights, posts, top cap with the 360 deg supply channel, supply riser. After
// Tower/src/parts-shell.js of the tower sketch (2026-11-23).
Wiring.siteParts.shell = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const { sheet, insul } = P;
  const B = P.base;
  const T = P.shellTube;
  const sp = P.ports.supply;
  const rp = P.ports.ret;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'tower', moves: 'stationary' }, p));

  const pl = P.plinth;
  const h = pl.plate / 2;
  add({ id: 'tower-plinth-spigot', edges: false, label: 'Plinth spigot', colour: '#a9afb4', dims: `D${pl.ringR * 2} x ${pl.ringT} wall, Y ${pl.plateT}..${pl.top}; the base tube slides over it`, prims: [{ ring: { rIn: pl.ringR - pl.ringT, rOut: pl.ringR, y0: pl.plateT, y1: pl.top } }] });
  add({
    id: 'tower-plinth', label: 'Tower plinth, galvanised', colour: '#a9afb4',
    dims: `plate ${pl.plate} x ${pl.plate} x ${pl.plateT}, 4 anchors`,
    prims: [
      { box: [-h, h, 0, pl.plateT, -h, h] },
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => ({ cyl: { r: 8, a: [sx * (h - 40), -40, sz * (h - 40)], b: [sx * (h - 40), pl.plateT + 18, sz * (h - 40)] } }))
    ]
  });
  add({
    id: 'tower-floor', edges: false, label: 'Floor on the spigot, insulated, closed', colour: '#ead889', dims: `Y ${pl.top}..${P.floorTop}`,
    prims: [{ ring: { rIn: 0, rOut: pl.ringR - 0.3, y0: pl.top + 0.2, y1: pl.top + sheet } }, { ring: { rIn: 0, rOut: B.lin, y0: pl.top + sheet, y1: P.floorTop } }]
  });

  // Port openings in the base tube (towards the box, phi 0).
  const cuts = (r) => [
    { y0: sp.y - sp.rStub - 2, y1: sp.y + sp.rStub + 2, gap: [-P.halfAngle(sp.rStub + 2, r), P.halfAngle(sp.rStub + 2, r)] },
    { y0: rp.y - rp.rStub - 2, y1: rp.y + rp.rStub + 2, gap: [-P.halfAngle(rp.rStub + 2, r), P.halfAngle(rp.rStub + 2, r)] }
  ];
  add({
    id: 'tower-base-tube', edges: false, label: 'Base tube, fixed: hose and conduit stubs', colour: '#f2f1ec',
    dims: `D${B.rOut * 2} x ${sheet} Al, Y ${B.y0}..${B.y1}, slid over the plinth spigot (${pl.top - B.y0} mm overlap)`,
    prims: [{ ring: { rIn: B.rIn, rOut: B.rOut, y0: B.y0, y1: B.y1, cuts: cuts((B.rIn + B.rOut) / 2) } }]
  });
  add({ id: 'tower-base-lining', edges: false, label: 'Base tube lining', colour: '#ead889', dims: `${insul} mm closed-cell foam, glued inside`, prims: [{ ring: { rIn: B.lin, rOut: B.rIn, y0: pl.top + sheet, y1: B.y1, cuts: cuts((B.lin + B.rIn) / 2) } }] });
  add({
    id: 'tower-shell-tube', edges: false, label: 'Shell tube, slid on from above, removable', colour: '#f2f1ec',
    dims: `D${T.rOut * 2} x ${sheet} Al, Y ${T.y0}..${Math.round(T.y1)}, over the base tube top (${B.y1 - T.y0} mm overlap)`,
    prims: [{ ring: { rIn: T.rIn, rOut: T.rOut, y0: T.y0, y1: T.y1 } }]
  });
  add({ id: 'tower-shell-lining', edges: false, label: 'Shell tube lining', colour: '#ead889', dims: `${insul} mm closed-cell foam, glued inside, above the overlap`, prims: [{ ring: { rIn: T.lin, rOut: T.rIn, y0: B.y1 + 2, y1: T.y1 } }] });

  // Screwed overlaps: EPDM band in the fit, captive screws on a circle avoiding the ports.
  const Q = P.screws;
  const screwRing = (y, rIn, rOut) => Array.from({ length: Q.n }, (_, i) => {
    const phi = Q.phi0 + (360 * i) / Q.n;
    const [ax, az] = P.at(rIn, phi);
    const [bx, bz] = P.at(rOut + 4, phi);
    return { cyl: { r: Q.d / 2 + 2, a: [ax, y, az], b: [bx, y, bz] } };
  });
  add({
    id: 'tower-joints', edges: false, label: 'Screwed overlaps: captive screws (EPDM band in the fit, not drawn)', colour: '#3b3f44',
    dims: `${Q.n} x M${Q.d} per joint at Y ${B.screwY} and ${T.screwY}; the band fills the ${P.fit} mm fit`,
    prims: [
      ...screwRing(B.screwY, pl.ringR - pl.ringT, B.rOut),
      ...screwRing(T.screwY, B.rIn, T.rOut)
    ]
  });

  const K = P.closed;
  const [kx0, kz0] = P.at(T.lin - 20, K.phi);
  const [kx1, kz1] = P.at(T.rOut, K.phi);
  add({
    id: 'tower-closed-sensor', label: 'BG4 tower closed sensor (inductive), flush in the shell tube', colour: '#f0c22c',
    dims: `M${K.r * 2} at Y ${K.y}, ${P.head.rIn - K.band.t - T.rOut} mm to the steel band in the skirt; M12 plug, the shell tube lifts off with it; safety type open (data.js -BG4)`,
    prims: [{ cyl: { r: K.r, a: [kx0, K.y, kz0], b: [kx1, K.y, kz1] } }]
  });

  const C = P.topCap;
  const R = P.riser;
  add({
    id: 'tower-top-cap', edges: false, label: 'Insulated top cap with 360 deg supply channel (on the top deck)', colour: '#d6dadf',
    dims: `r ${C.rIn}..${C.rOut}, Y ${C.y0}..${C.y1}, channel r ${C.chIn}..${C.chOut}`,
    prims: [
      { ring: { rIn: C.rIn, rOut: C.chIn, y0: C.y0, y1: C.y1 } },
      { ring: { rIn: C.chOut, rOut: C.rOut, y0: C.y0, y1: C.y1 } },
      { ring: { rIn: C.chIn, rOut: C.chOut, y0: C.y0, y1: C.chBottom, phi: [R.half, 360 - 2 * R.half] } }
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

  return parts;
})();
