window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Stationary tower: plinth with its lugs and the insulated floor, one body tube (355.6 x 4.0
// steel, white powder coat) with the port openings and the lining glued inside, screwed to the
// lugs; the inner frame stands on the floor on its own: decks at the PoC plate heights, posts,
// the printed top cap round the PoC platform and the printed supply riser (blue ASA). After
// Tower/src/parts-shell.js of the tower sketch (2026-11-23), narrowed on 2026-11-24.
Wiring.siteParts.shell = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const B = P.body;
  const sp = P.ports.supply;
  const rp = P.ports.ret;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'tower', moves: 'stationary' }, p));

  const pl = P.plinth;
  const h = pl.plate / 2;
  const LG = pl.lugs;
  const lugPhis = Array.from({ length: LG.n }, (_, i) => LG.phi0 + (360 * i) / LG.n);
  add({
    id: 'tower-plinth-lugs', material: 'galvanised', label: 'Plinth lugs: angle profile, the body tube screwed to them',
    dims: `${LG.n} x angle ${LG.w} x ${LG.w} x ${LG.t} cut on the tube laser, Y ${pl.plateT}..${pl.top}, screwed to the plate; the body tube slides over them`,
    prims: lugPhis.map((phi) => ({ box: [-LG.w / 2, LG.w / 2, pl.plateT, pl.top, LG.r - LG.w / 2, LG.r - 0.3], rotY: phi }))
  });
  add({
    id: 'tower-plinth', material: 'galvanised', label: 'Tower plinth, galvanised', colour: '#a9afb4',
    dims: `plate ${pl.plate} x ${pl.plate} x ${pl.plateT}, 4 anchors`,
    prims: [
      { box: [-h, h, 0, pl.plateT, -h, h] },
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => ({ cyl: { r: 8, a: [sx * (h - 40), -40, sz * (h - 40)], b: [sx * (h - 40), pl.plateT + 18, sz * (h - 40)] } }))
    ]
  });
  add({
    id: 'tower-floor', material: 'foam-black', edges: false, label: 'Floor on the lugs, insulated, closed', colour: '#ead889', dims: `sheet-laser disc on the lugs, K-Flex on it, Y ${pl.top}..${P.floorTop}`,
    prims: [{ ring: { rIn: 0, rOut: B.rIn - 0.3, y0: pl.top + 0.2, y1: pl.top + P.sheet } }, { ring: { rIn: 0, rOut: B.lin, y0: pl.top + P.sheet, y1: P.floorTop } }]
  });

  // Port openings in the body tube (towards the box, phi 0), and the lining cut over the riser
  // where it passes outside the top deck.
  const portCuts = (r) => [
    { y0: sp.y - sp.rStub - 2, y1: sp.y + sp.rStub + 2, gap: [-P.halfAngle(sp.rStub + 2, r), P.halfAngle(sp.rStub + 2, r)] },
    { y0: rp.y - rp.rStub - 2, y1: rp.y + rp.rStub + 2, gap: [-P.halfAngle(rp.rStub + 2, r), P.halfAngle(rp.rStub + 2, r)] }
  ];
  const R = P.riser;
  const top = R.segments[R.segments.length - 1];
  const C = P.topCap;
  // The lining is cut where the riser segments reach the lining face, from the lowest of them up
  // to the top cap.
  const wide = R.segments.filter((g) => g.rOut > B.lin);
  const cutHalf = Math.max(...wide.map((g) => g.half)) + 1;
  const riserCuts = [{ y0: Math.min(...wide.map((g) => g.y0)), y1: C.y0, gap: [-cutHalf, cutHalf] }];
  add({
    id: 'tower-body-tube', material: 'powder-white', edges: false, label: 'Body tube, steel, white powder coat: hose and conduit stubs',
    dims: `${B.od} x ${B.wall} steel tube (bought, cut on the tube laser), Y ${B.y0}..${Math.round(B.y1)}, over the plinth lugs; comes off after the head`,
    prims: [{ ring: { rIn: B.rIn, rOut: B.rOut, y0: B.y0, y1: B.y1, cuts: portCuts((B.rIn + B.rOut) / 2) } }]
  });
  add({
    id: 'tower-body-lining', material: 'foam-black', edges: false, label: 'Body tube lining', colour: '#ead889',
    dims: `${P.insul} mm K-Flex ST, self-adhesive, glued inside up to the top cap; cut out over the riser where it passes the top deck`,
    prims: [{ ring: { rIn: B.lin, rOut: B.rIn, y0: pl.top + P.sheet, y1: C.y0, cuts: portCuts((B.lin + B.rIn) / 2).concat(riserCuts) } }]
  });

  // Body tube to the lugs: captive screws on a circle avoiding the ports.
  const Q = P.screws;
  add({
    id: 'tower-joints', material: 'steel-dark', edges: false, label: 'Body tube screws into the plinth lugs', colour: '#3b3f44',
    dims: `${Q.n} x M${Q.d} at Y ${B.screwY}, tapped lugs`,
    prims: Array.from({ length: Q.n }, (_, i) => {
      const phi = Q.phi0 + (360 * i) / Q.n;
      const [ax, az] = P.at(LG.r - LG.w / 2, phi);
      const [bx, bz] = P.at(B.rOut + 3, phi);
      return { cyl: { r: Q.d / 2 + 2, a: [ax, B.screwY, az], b: [bx, B.screwY, bz] } };
    })
  });

  // Bond point at the tower base for the 6 mm2 conductor to the cabinet: an M8 stainless screw
  // in a tapped hole of the body tube with a ring-lug plate inside, through the lining.
  const BPt = P.bond.point;
  const pt = (r, phi, y) => { const [x, z] = P.at(r, phi); return [x, y, z]; };
  add({
    id: 'tower-bond-point', material: 'copper', label: 'Bond point 6 mm2 at the tower base (conductor to the cabinet)', colour: '#b87333',
    dims: `M8 stainless screw in a tapped hole of the body tube at phi ${BPt.phi} deg, Y ${BPt.y}, lock nut and serrated washers, ring-lug plate inside; the 6 mm2 green-yellow conductor runs through the conduit to the cabinet`,
    prims: [
      { cyl: { r: 6, a: pt(B.lin - 4, BPt.phi, BPt.y), b: pt(B.rIn, BPt.phi, BPt.y) } },
      { box: [-12, 12, BPt.y - 10, BPt.y + 10, B.lin - 10, B.lin - 4], rotY: BPt.phi }
    ]
  });

  add({
    id: 'tower-top-cap', material: 'plastic-dark', label: 'Top cap: blue ASA ring round the PoC platform, open over the riser', colour: '#3a3d42',
    dims: `r ${C.rIn}..${C.rOut.toFixed(1)}, Y ${C.y0}..${C.y1}, 4 printed segments, open over ${2 * top.half} deg above the riser`,
    prims: [{ ring: { rIn: C.rIn, rOut: C.rOut, y0: C.y0, y1: C.y1, phi: [top.half, 360 - 2 * top.half] } }]
  });

  // Decks: the bottom deck with a notch for the lower riser, the top deck inside the riser.
  const D = P.deck;
  const low = R.segments[0];
  add({
    id: 'tower-bottom-deck', material: 'aluminium', label: 'Bottom deck (gearbox mount, replaces the PoC bottom plate)', colour: '#b7bec6',
    dims: `D${D.r * 2} x ${D.t} aluminium, sheet laser, at Y ${D.bottomY}, D${D.bottomHole * 2} centre hole turned; return-air and cable holes not drawn`,
    prims: [
      { ring: { rIn: D.bottomHole, rOut: D.r, y0: D.bottomY, y1: D.bottomY + D.t, phi: [low.half + 1, 360 - 2 * (low.half + 1)] } },
      { ring: { rIn: D.bottomHole, rOut: low.rIn - 1, y0: D.bottomY, y1: D.bottomY + D.t, phi: [-low.half - 1, 2 * (low.half + 1)] } }
    ]
  });
  add({ id: 'tower-top-deck', material: 'aluminium', label: 'Top deck (bearing housing seat, replaces the PoC top plate)', colour: '#b7bec6', dims: `D${D.topR * 2} x ${D.t} aluminium, sheet laser, at Y ${D.topY}, D${D.topHole * 2} hole`, prims: [{ ring: { rIn: D.topHole, rOut: D.topR, y0: D.topY, y1: D.topY + D.t } }] });
  add({
    id: 'tower-posts', material: 'aluminium', label: 'Four posts between floor and top deck', colour: '#b7bec6', dims: `D${P.posts.d} round bar on r ${P.posts.r}, turned shoulders and tapped ends`,
    prims: P.posts.phis.map((phi) => {
      const [x, z] = P.at(P.posts.r, phi);
      return { cyl: { r: P.posts.d / 2, a: [x, P.floorTop, z], b: [x, D.topY, z] } };
    })
  });
  add({
    id: 'tower-supply-riser', label: 'Supply riser duct (blue ASA prints)', colour: '#94c3ea', alpha: 0.7,
    dims: R.segments.map((g) => `r ${g.rIn}..${g.rOut} x ${2 * g.half} deg, Y ${Math.round(g.y0)}..${Math.round(g.y1)}`).join('; '),
    prims: R.segments.map((g) => ({ ring: { rIn: g.rIn, rOut: g.rOut, y0: g.y0, y1: g.y1, phi: [-g.half, 2 * g.half] } }))
  });

  return parts;
})();
