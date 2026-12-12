window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Stationary tower after the user's tower assembly 4 (cad/TOWER_LHP-ASSY4): plinth plate, the
// base tube (placeholder, user 2026-12-08: a base added for now), the main tube 374 x 2.0 with
// its closed bottom, the supply inlet and the return stub towards the box, the 19 mm lining
// wherever no duct lies against the wall; the supply duct of assembly 4 (inline, middle line,
// Y branch, ring channel) and its top base; inside, the inner frame stands on the bottom lining:
// the bottom deck at the PoC plate height and four posts up to the top base.
Wiring.siteParts.shell = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const B = P.body;
  const rp = P.ports.ret;
  const sp = P.ports.supply;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'tower', moves: 'stationary' }, p));
  const dir = 'TOWER_LHP-ASSY4';
  // A part of assembly 4, already in the site frame (cad/TOWER_LHP-ASSY4/split.json); it moves
  // with the drive chain like the PoC parts. bbox = the converted model's extent.
  const asm4 = (id, label, colour, bbox, extra) => add(Object.assign({
    id, label, colour, bbox, lift: P.dz, kicker: 'Tower assembly 4', model: { file: `${dir}/${id}.glb` }
  }, extra || {}));

  const pl = P.plinth;
  const h = pl.plate / 2;
  const BS = pl.base;
  const LG = pl.lugs;
  const lugPhis = Array.from({ length: LG.n }, (_, i) => LG.phi0 + (360 * i) / LG.n);
  add({
    id: 'tower-plinth', material: 'galvanised', label: 'Tower plinth, galvanised', colour: '#a9afb4',
    dims: `plate ${pl.plate} x ${pl.plate} x ${pl.plateT}, 4 anchors`,
    prims: [
      { box: [-h, h, 0, pl.plateT, -h, h] },
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => ({ cyl: { r: 8, a: [sx * (h - 40), -40, sz * (h - 40)], b: [sx * (h - 40), pl.plateT + 18, sz * (h - 40)] } }))
    ]
  });
  add({
    id: 'tower-base', material: 'powder-white', edges: false, label: 'Base tube under the main tube (placeholder)', colour: '#e4edf6',
    dims: `${BS.od} x ${BS.wall} steel tube (bought, cut on the tube laser), Y ${BS.y0}..${BS.y1}, white powder coat; screwed to the plinth plate and to the main tube's bottom through ${LG.n} angle lugs at each end; placeholder until the base is designed (assembly 4 has none)`,
    prims: [{ ring: { rIn: BS.rIn, rOut: BS.rOut, y0: BS.y0, y1: BS.y1 } }]
  });
  add({
    id: 'tower-base-lugs', material: 'galvanised', label: 'Base lugs: angle profile, to the plinth plate and to the main tube bottom', colour: '#a9afb4',
    dims: `${2 * LG.n} x angle ${LG.w} x ${LG.w} x ${LG.t} cut on the tube laser, ${LG.h} mm long, inside the base tube at its bottom and its top`,
    prims: lugPhis.flatMap((phi) => [
      { box: [-LG.w / 2, LG.w / 2, BS.y0, BS.y0 + LG.h, LG.r - LG.w / 2, LG.r - 0.3], rotY: phi },
      { box: [-LG.w / 2, LG.w / 2, BS.y1 - LG.h, BS.y1, LG.r - LG.w / 2, LG.r - 0.3], rotY: phi }
    ])
  });

  // Openings in the main tube towards the box (phi 0): the supply inlet stub of the inline duct
  // and the return stub.
  const portCuts = (r) => [
    { y0: sp.y - sp.rStub - 2, y1: sp.y + sp.rStub + 2, gap: [-P.halfAngle(sp.rStub + 2, r), P.halfAngle(sp.rStub + 2, r)] },
    { y0: rp.y - rp.rStub - 1, y1: rp.y + rp.rStub + 1, gap: [-P.halfAngle(rp.rStub + 1, r), P.halfAngle(rp.rStub + 1, r)] }
  ];
  add({
    id: 'tower-body-tube', material: 'powder-white', edges: false, label: 'Main tube (assembly 4), white powder coat: closed bottom, supply inlet and return stub',
    dims: `${B.od} x ${B.wall} tube, Y ${Math.round(B.y0)}..${Math.round(B.y1)}, ${B.bottomT} mm bottom; holes for the D${2 * sp.rStub} supply inlet at Y ${sp.y} and the D${2 * rp.rStub} return stub at Y ${rp.y} towards the box (assembly 4); the tube size is not a stock steel size: source open`,
    prims: [
      { ring: { rIn: B.rIn, rOut: B.rOut, y0: B.y0, y1: B.y1, cuts: portCuts((B.rIn + B.rOut) / 2) } },
      { ring: { rIn: 0, rOut: B.rOut, y0: B.y0, y1: B.y0 + B.bottomT } }
    ]
  });
  add({
    id: 'tower-return-stub', material: 'powder-white', label: 'Return stub D80 x 2 (assembly 4): the return hose slides over it', colour: '#e4edf6',
    dims: `D${2 * rp.rStub} x ${rp.rStub - rp.rIn} at Y ${rp.y}, r ${rp.inner}..${rp.end} (${rp.end - B.rOut} mm out of the main tube), open into the motor space`,
    prims: [{ pipe: { rIn: rp.rIn, rOut: rp.rStub, a: [0, rp.y, rp.inner], b: [0, rp.y, rp.end] } }]
  });

  // Lining: the main tube wall from the bottom lining up to the top base, cut where the supply
  // duct lies against the wall (user 2026-12-08: lining only where there is no duct) and at the
  // return stub; the closed bottom lined across.
  const ductCuts = P.duct.wall.map((z) => ({ y0: z.y0, y1: z.y1, gap: [-z.phi, z.phi] }));
  const top = P.topBase.y0;
  add({
    id: 'tower-body-lining', material: 'foam-black', edges: false, label: 'Main tube lining (where no duct lies against the wall)', colour: '#ead889',
    dims: `${P.insul} mm Kaiflex KKplus s1 plain sheet, contact adhesive over the whole face, up to the top base; left out over +-${P.duct.wall.map((z) => z.phi).join(' / ')} deg on the box side where the supply duct lies on the wall (Y ${Math.round(P.duct.wall[0].y0)}..${Math.round(P.duct.wall[P.duct.wall.length - 1].y1)}) and round the return stub; the bottom lined across`,
    prims: [
      { ring: { rIn: B.lin, rOut: B.rIn, y0: P.floorTop, y1: top, cuts: [portCuts((B.lin + B.rIn) / 2)[1]].concat(ductCuts) } },
      { ring: { rIn: 0, rOut: B.rIn - 0.3, y0: B.y0 + B.bottomT, y1: P.floorTop } }
    ]
  });

  // Main tube bottom to the base: screws down through the bottom into the tapped upper lugs.
  const Q = P.screws;
  add({
    id: 'tower-joints', material: 'steel-dark', edges: false, label: 'Main tube bottom screwed to the base lugs', colour: '#3b3f44',
    dims: `${Q.n} x M${Q.d} through the main tube's bottom into the tapped upper lugs of the base (placeholder)`,
    prims: lugPhis.map((phi) => {
      const [x, z] = P.at(LG.r - LG.w / 4, phi);
      return { cyl: { r: Q.d / 2 + 2, a: [x, B.y0 - 8, z], b: [x, B.y0 + B.bottomT + 4, z] } };
    })
  });

  // Bond point at the tower base for the 6 mm2 conductor to the cabinet: an M8 stainless screw
  // in a tapped hole of the main tube with a ring-lug plate inside, through the lining.
  const BPt = P.bond.point;
  const pt = (r, phi, y) => { const [x, z] = P.at(r, phi); return [x, y, z]; };
  add({
    id: 'tower-bond-point', material: 'copper', label: 'Bond point 6 mm2 at the tower base (conductor to the cabinet)', colour: '#b87333',
    dims: `M8 stainless screw in a tapped hole of the main tube at phi ${BPt.phi} deg, Y ${Math.round(BPt.y)}, lock nut and serrated washers, ring-lug plate inside; the 6 mm2 green-yellow conductor runs through the return hose to the cabinet`,
    prims: [
      { cyl: { r: 6, a: pt(B.lin - 4, BPt.phi, BPt.y), b: pt(B.rIn, BPt.phi, BPt.y) } },
      { box: [-12, 12, BPt.y - 10, BPt.y + 10, B.lin - 10, B.lin - 4], rotY: BPt.phi }
    ]
  });

  // Inner frame: the bottom deck (gearbox mount) and the posts up to the top base.
  const D = P.deck;
  add({
    id: 'tower-bottom-deck', material: 'aluminium', label: 'Bottom deck (gearbox mount, replaces the PoC bottom plate)', colour: '#b7bec6',
    dims: `D${D.r * 2} x ${D.t} aluminium, sheet laser, at Y ${Math.round(D.bottomY)}, D${D.bottomHole * 2} centre hole turned; return-air and cable holes not drawn; to redo with the drive`,
    prims: [{ ring: { rIn: D.bottomHole, rOut: D.r, y0: D.bottomY, y1: D.bottomY + D.t } }]
  });
  add({
    id: 'tower-posts', material: 'aluminium', label: 'Four posts between the bottom lining and the top base', colour: '#b7bec6', dims: `D${P.posts.d} round bar on r ${P.posts.r}, turned shoulders and tapped ends, through the bottom deck`,
    prims: P.posts.phis.map((phi) => {
      const [x, z] = P.at(P.posts.r, phi);
      return { cyl: { r: P.posts.d / 2, a: [x, P.floorTop, z], b: [x, D.topY, z] } };
    })
  });

  // Supply duct of assembly 4 (blue ASA prints) and its top base.
  const blue = '#5b9bd5';
  asm4('assy4-inline', 'Supply inline duct with the D100 inlet stub (assembly 4, blue ASA)', blue, [[-89.5, 510.7, 105.6], [89.5, 670.7, 212.2]], {
    dims: `inlet stub D${2 * sp.rStub} x 2 at Y ${sp.y}, ${(sp.end - B.rOut).toFixed(1)} mm out of the main tube (the supply hose slides over it), flange inside, then a flat duct up the box side of the wall to Y 670.7`
  });
  asm4('assy4-middle-line', 'Supply middle line (assembly 4, blue ASA)', blue, [[-89.5, 670.7, 123.1], [89.5, 776.7, 182]], { dims: 'flat curved duct on the wall, 179 mm across, Y 670.7..776.7' });
  asm4('assy4-y-branch', 'Supply Y branch (assembly 4, blue ASA)', blue, [[-121.7, 776.7, 117.5], [121.7, 851.7, 182]], { dims: 'splits the duct in two flat ducts along the wall up to the top base, Y 776.7..851.7' });
  asm4('assy4-top-base', 'Top base (assembly 4): plate in the main tube top, carries the 61840 housing and the ring channel', '#b7bec6', [[-185, 841.7, -184.4], [185, 851.7, 184.4]], {
    material: 'aluminium', dims: 'D370 x 10 in the main tube top, Y 841.7..851.7; replaces the top deck'
  });
  asm4('assy4-top-pipe-line', 'Ring channel (top pipe line, assembly 4, blue ASA): takes the two branches round to the window side under the rotating head', blue, [[-185, 851.7, -184.4], [185, 889.7, 184.4]], {
    dims: 'r 135..185 on the top base, Y 851.7..889.7; the rotating mirror line picks the air up on its top at every head angle (the sliding joint is not detailed in assembly 4)'
  });
  return parts;
})();
