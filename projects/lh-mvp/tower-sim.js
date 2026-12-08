window.Wiring = window.Wiring || {};

// Air study with the 3D flow and heat solver (tools/sim/): the tower drawing and the electrical
// box beside it in one model. tools/sim-export.js voxelizes the site parts listed here and the
// box with its parts from the 3D cabinet layout, adds the pieces the drawing leaves open (marked
// placeholder, listed in DECISIONS.md `site-sim-*`), and writes the four design cases of stage 1
// (tower-network.js) with the climate unit, the booster, the hose, the conduit and the box fans
// as lumped links. Node only: the page does not load this file. Site frame of site.js (mm).
//   envelope   prims whose inside is air until a part is painted over it
//   materials  { id: { k W/mK, eps (long-wave, inside faces), kind: 'solid' | 'outside', exposure } }
//   steps      in order: { part } a site part with its material, { paint } extra solids,
//              { carve } air, { outside } outside cells that replace air only, { force } cells
//              of any kind set to an outside kind; a step with grow keeps one side of a thin
//              wall in place (lo / hi: the wall grows towards lower / higher values)
//   zones      fluid zones (first match), also the radiation enclosures
//   patches    ports, the rotating-joint leak, the transfer to the air-curtain slot, face
//              patches (the ends of the links) and cell patches (the vent)
Wiring.siteSim = (function () {
  'use strict';

  // The study models the tower before the user's tower assembly 4 (riser, top cap, head floor
  // slot, ring plenum, nozzle); the tower drawing now follows assembly 4, so an export would mix
  // the two. Until the study is redone for the assembly 4 air path (DECISIONS asm4-study-open)
  // it refuses to build.
  if (!Wiring.towerParams.riser) throw new Error('tower-sim.js: the air study is not updated for the tower assembly 4 (DECISIONS asm4-study-open)');

  const P = Wiring.towerParams;
  const S = Wiring.site;
  // What-if settings (tools/sim-export.js --option): boxLining = closed-cell foam inside the box
  // walls and door, mm (the back wall behind the mounting plate takes at most 10 mm), in place
  // of the lining drawn in cabinet.js (layout entries 'lining'); 0 = the unlined box.
  const OPT = Wiring.siteSimOptions || {};
  // riserJoint=wide (what-if): each riser segment as wide in phi as the one above it, so a joint
  // passes the upper segment's whole cross-section.
  const SEG = (P.riser.segments || []).map((g, i, all) => (OPT.riserJoint === 'wide' && all[i + 1] ? Object.assign({}, g, { half: Math.max(g.half, all[i + 1].half) }) : g));
  const H = P.head;
  const W = P.win;
  const R = P.riser;
  const C = P.topCap;
  const D = P.deck;
  const U = P.tube;
  const sp = P.ports.supply;
  const rp = P.ports.ret;
  const lidR = H.rOut + 1 + P.sheet;
  const roof = { deg: H.roof.deg, phi: H.roof.phi, at: lidR };
  const paneIn = W.paneZ + W.paneT;
  const FD = P.feed;
  const ringTop = H.wallY0 + FD.ring.h;
  const frameBottom = W.yc - W.frameHalf;
  const nozzle = { half: W.clearHalf + 2, y1: W.yc - W.clearHalf - 2, y0: W.yc - W.clearHalf - 2 - FD.nozzleH };

  const materials = {
    outside: { kind: 'outside', exposure: 'open' },
    pocket: { kind: 'outside', exposure: 'pocket' },
    plinth: { kind: 'outside', exposure: 'plinth' },
    port: { kind: 'outside', exposure: 'adiabatic' },
    air: { kind: 'fluid' },
    aluminium: { k: 160, eps: 0.15 },
    steel: { k: 50, eps: 0.3 },
    // Tower body, head tube and lid: steel with white powder coat (solar absorptance 0.3, long
    // wave emittance 0.9 on both faces).
    whiteSteel: { k: 50, eps: 0.9, alpha: 0.3 },
    foam: { k: 0.034, eps: 0.9 },
    cap: { k: 0.035, eps: 0.9 },
    epdm: { k: 0.25, eps: 0.9 },
    gap: { k: 0.065, eps: 0.9 },
    glass: { k: 1.0, eps: 0.84 },
    plastic: { k: 0.2, eps: 0.9 },
    // Air-curtain feed as a block: its cells give their heat to the transfer air inside (2 mm
    // walls; ring plenum, riser box and nozzle about 0.27 m2 inside; film 10 W/m2K at 38 m3/h,
    // with the flow to the power 0.8: assumptions).
    duct: { k: 0.2, eps: 0.9, stream: 'transfer', hIn: 10, areaIn: 0.27, qRefM3h: 38 },
    // Rotating tube: stainless 1.4307 (about 15 W/mK), brushed (emittance 0.3 assumed).
    stainless: { k: 15, eps: 0.3 },
    copper: { k: 380, eps: 0.3 },
    cable: { k: 0.4, eps: 0.9 },
    sensor: { k: 5, eps: 0.9 },
    electronics: { k: 2, eps: 0.9 },
    heater: { k: 20, eps: 0.9 },
    motor: { k: 30, eps: 0.9 },
    gearbox: { k: 40, eps: 0.5 },
    camera: { k: 15, eps: 0.9 },
    lens: { k: 15, eps: 0.9 },
    mirror: { k: 1.0, eps: 0.1 },
    printed: { k: 0.3, eps: 0.9 },
    platform: { k: 160, eps: 0.3 },
    // Box: painted steel body and door (RAL 7035, solar absorptance 0.5 assumed), galvanised
    // mounting plate, devices as solid blocks, slotted wire ducts filled with wires; outside
    // the box walls under the sun shield (and behind the climate unit): film and long-wave
    // exchange at the air temperature, no sun.
    boxSteel: { k: 50, eps: 0.9, alpha: 0.5 },
    plate: { k: 50, eps: 0.3 },
    device: { k: 5, eps: 0.9 },
    wireDuct: { k: 0.3, eps: 0.9 },
    shaded: { kind: 'outside', exposure: 'shaded' }
  };

  const ring = (rIn, rOut, y0, y1, extra) => ({ ring: Object.assign({ rIn, rOut, y0, y1 }, extra || {}) });

  // Interior of the outer skin: base tube, shell tube, head tube (cut at the roof); inside of
  // the box.
  const B = S.box;
  const boxIn = [-B.d / 2, B.d / 2, B.base, B.y1, B.z0, B.z1];
  const envelope = [
    ring(0, P.body.rOut, P.plinth.top, P.body.y1),
    ring(0, H.rOut, H.skirtY0, H.tubeTop, { slope: roof }),
    { box: boxIn }
  ];

  // The box from the 3D cabinet layout (engine/cabinet3d.js, enclosure frame: x along the width
  // from the far wall, y up from the box bottom, z from the back wall to the door).
  // What-if placements, the project files unchanged (sim-export --option, enclosure frame, JSON):
  // boxPlace '{"TF1":[x0,x1,y0,y1,z0,z1]}' puts the item of a ref in that box, boxShift
  // '{"XD3":[dx,dy,dz]}' moves every item of a ref.
  const optJson = (v) => (typeof v === 'string' && v ? JSON.parse(v) : v || {});
  const PLACE = optJson(OPT.boxPlace);
  const SHIFT = optJson(OPT.boxShift);
  let layoutItems = null;
  function boxItems() {
    if (!layoutItems) {
      if (!Wiring.cabinet3d || !Wiring.cabinetCalc) throw new Error('tower-sim: the 3D cabinet layout modules are not loaded');
      const model = Wiring.cabinet3d.layout(Wiring.cabinet, Wiring.cabinetCalc.compute(Wiring.cabinet), Wiring.data.devices);
      layoutItems = model.items.filter((it) => it.box && it.section !== 'site' && it.section !== 'wires').map((it) => {
        const p = it.ref && PLACE[it.ref];
        const d = it.ref && SHIFT[it.ref];
        if (p) return Object.assign({}, it, { box: { min: [p[0], p[2], p[4]], max: [p[1], p[3], p[5]] } });
        if (d) return Object.assign({}, it, { box: { min: it.box.min.map((v, k) => v + d[k]), max: it.box.max.map((v, k) => v + d[k]) } });
        return it;
      });
    }
    return layoutItems;
  }
  const toSite = (p) => [p[2] - B.d / 2, p[1] + B.base, B.z1 - p[0]];
  const siteBox = (bx) => {
    const a = toSite(bx.min);
    const b = toSite(bx.max);
    return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[2], b[2])];
  };
  const itemBox = (ref) => {
    const it = boxItems().find((x) => x.ref === ref);
    if (!it) throw new Error(`tower-sim: no ${ref} in the cabinet layout`);
    return siteBox(it.box);
  };
  const clipIn = (b) => {
    const c = b.map((v, k) => (k % 2 ? Math.min(v, boxIn[k]) : Math.max(v, boxIn[k])));
    return c[1] > c[0] && c[3] > c[2] && c[5] > c[4] ? c : null;
  };
  // Fans and the fan heater: blocks without heat exchange (their heat goes into the air they
  // move, as a link); the booster closes the end of its suction duct. The breathers in the
  // gland plate: cell patches.
  const FANS = ['GQ1', 'GQ2', 'GQ3'];
  const LINKED = FANS.concat(['EB3', 'EC1']);
  // Drawn only: the cabin filter in its cassette, which the duct passes; its pressure drop
  // belongs to the booster link (FILTER). The cassette round the duct is solid (printed PC FR).
  const DRAWN_ONLY = ['GQ1-filter'];
  const OWN_MATERIAL = { 'GQ1-cassette': 'plastic' };
  const BREATHERS = ['vent', 'vent-2'];
  // -EB3 (STEGO CR 027) stands 60 mm above the bare box floor on its rail: air in under its body.
  const EB3_GAP = 60;
  const eb3Body = () => {
    const b = itemBox('EB3');
    return [b[0], b[1], b[2] + EB3_GAP, b[3], b[4], b[5]];
  };
  const MATERIAL_OF = { plate: 'plate', duct: 'wireDuct', rail: 'steel', part: 'plastic', device: 'device' };
  const PART_OF = { plate: 'box-plate', duct: 'box-wire-ducts', rail: 'box-rails', part: 'box-terminals' };
  function boxSteps() {
    const t = 1.5;
    const e = 10;
    const [x0, x1, y0, y1, z0, z1] = boxIn;
    const walls = [
      { box: [x0 - t, x0, y0 - e, y1 + e, z0 - e, z1 + e], grow: 'lo' },
      { box: [x1, x1 + t, y0 - e, y1 + e, z0 - e, z1 + e], grow: 'hi' },
      { box: [x0 - e, x1 + e, y0 - t, y0, z0 - e, z1 + e], grow: 'lo' },
      { box: [x0 - e, x1 + e, y1, y1 + t, z0 - e, z1 + e], grow: 'hi' },
      { box: [x0 - e, x1 + e, y0 - e, y1 + e, z0 - t, z0], grow: 'lo' },
      { box: [x0 - e, x1 + e, y0 - e, y1 + e, z1, z1 + t], grow: 'hi' }
    ];
    const out = [{ paint: walls, material: 'boxSteel', label: 'Box body and door (1.5 mm steel)', part: 'box-body' }];
    // Lining inside the walls and the door: the pieces drawn in cabinet.js, or a what-if
    // thickness. Cut out at the climate unit's openings, the breathers and -GQ3 (on the bare
    // wall); -GQ1, the conduit stub and the parts paint over it.
    const drawn = boxItems().filter((it) => it.ref === 'lining').map((it) => clipIn(siteBox(it.box))).filter(Boolean);
    const L = OPT.boxLining;
    const pieces = L === undefined ? drawn : L > 0 ? [
      [x0, x0 + Math.min(L, 10), y0, y1, z0, z1], [x1 - L, x1, y0, y1, z0, z1], [x0, x1, y0, y0 + L, z0, z1],
      [x0, x1, y1 - L, y1, z0, z1], [x0, x1, y0, y1, z0, z0 + L], [x0, x1, y0, y1, z1 - L, z1]
    ] : [];
    if (pieces.length) {
      out.push({ paint: pieces.map((b) => ({ box: b })), material: 'foam', label: `Box lining (${L === undefined ? 'as drawn' : `${L} mm`})`, part: 'box-lining' });
      const deep = 30;
      const hole = (ref) => {
        const o = itemBox(ref);
        return { box: [o[0], o[1], o[2], o[3], z1 - deep, z1] };
      };
      const vents = BREATHERS.map((ref) => {
        const v = itemBox(ref);
        return { box: [v[0], v[1], y0, y0 + deep, v[4], v[5]] };
      });
      const g3 = itemBox('GQ3');
      // -GQ3 gets a cut-out only where it sits on the wall.
      const fanCut = g3[5] > z1 - deep ? [{ box: [g3[0] - 10, g3[1] + 10, g3[2] - 10, g3[3] + 10, z1 - deep, z1] }] : [];
      out.push({ carve: [hole('EC1-ret'), hole('EC1-cold')].concat(fanCut, vents), label: 'Lining cut-outs (unit, breathers, -GQ3 on the wall)' });
    }
    // Parts by layout kind, in layout order (a later part paints over an earlier one).
    const groups = new Map();
    boxItems().forEach((it) => {
      if (!MATERIAL_OF[it.kind] || (it.ref && (LINKED.includes(it.ref) || DRAWN_ONLY.includes(it.ref)))) return;
      const b = clipIn(siteBox(it.box));
      if (!b) return;
      const id = it.kind === 'device' ? `box-${it.ref}` : PART_OF[it.kind];
      if (!groups.has(id)) groups.set(id, { material: OWN_MATERIAL[it.ref] || MATERIAL_OF[it.kind], prims: [] });
      // The mounting plate keeps its front face (the parts stand on it) when it grows to a cell.
      groups.get(id).prims.push(it.kind === 'plate' ? { box: b, grow: 'lo' } : { box: b });
    });
    groups.forEach((g, id) => out.push({ paint: g.prims, material: g.material, label: id, part: id }));
    // Booster suction duct: 2 mm plastic walls round its inside (placeholder), the mouth open
    // towards the unit outlet, the far end closed by the booster.
    const d = itemBox('cold-duct');
    const w = 2;
    out.push({ paint: [
      { box: [d[0] - w, d[1] + w, d[3], d[3] + w, d[4], d[5]], grow: 'hi' },
      { box: [d[0] - w, d[1] + w, d[2] - w, d[2], d[4], d[5]], grow: 'lo' },
      { box: [d[1], d[1] + w, d[2] - w, d[3] + w, d[4], d[5]], grow: 'hi' },
      { box: [d[0] - w, d[0], d[2] - w, d[3] + w, d[4], d[5]], grow: 'lo' }
    ], material: 'plastic', label: 'Booster suction duct (2 mm, placeholder)', part: 'box-cold-duct' });
    const g1 = itemBox('GQ1');
    const fans = [
      { box: [Math.min(g1[0], d[0] - w - 1), Math.max(g1[1], d[1] + w + 1), Math.min(g1[2], d[2] - w - 1), Math.max(g1[3], d[3] + w + 1), B.z0 - 1, d[4]] },
      { box: itemBox('GQ2') },
      { box: itemBox('GQ3') },
      { box: eb3Body() }
    ];
    out.push({ force: fans, material: 'port', label: 'Fans -GQ1 (booster, closes the duct), -GQ2, -GQ3, heater -EB3' });
    // Conduit stub inside the box: its air is the end of the conduit link.
    const cf = itemBox('conduit-flange');
    out.push({ force: [{ cyl: { r: (cf[1] - cf[0]) / 2, a: [0, S.ports.conduit.boxY, B.z0 - 2], b: [0, S.ports.conduit.boxY, cf[5]] } }], material: 'port', label: 'Conduit stub inside the box' });
    // Climate unit openings in the far wall (placeholders of cabinet.js).
    const open = (ref) => {
      const o = itemBox(ref);
      return { box: [o[0], o[1], o[2], o[3], B.z1 - 0.5, B.z1 + 12] };
    };
    out.push({ force: [open('EC1-ret'), open('EC1-cold')], material: 'port', only: ['boxSteel', 'outside'], label: 'Climate unit openings' });
    // Sun shield 40 mm off the roof, the back and the tower side (site-context.js), the unit on
    // the far wall: the outside cells along those walls are shaded.
    const sy0 = B.base + 50;
    const ec = itemBox('EC1');
    out.push({ force: [
      { box: [x0 - 20, x1 + 20, y1, y1 + 20, z0 - 20, z1 + 20] },
      { box: [x0 - 20, x0, sy0, y1 + 20, z0 - 20, z1 + 20] },
      { box: [x0 - 20, x1, sy0, y1 + 20, z0 - 20, z0] },
      { box: [ec[0], ec[1], ec[2], ec[3], z1, z1 + 20] }
    ], material: 'shaded', only: ['outside'], label: 'Shaded outside the box walls' });
    return out;
  }

  // What-if material of a part by its sim part id (sim-export --option partMaterial='{"poc-spacer":"stainless"}').
  const PART_MATERIAL = optJson(OPT.partMaterial);
  const part = (id, material, extra) => Object.assign({ part: id, material: PART_MATERIAL[(extra && extra.id) || id] || material }, extra || {});
  // Scanned optics for the voxels: the light copies, the scanned body back (fit.json) and the
  // split between the a9 III body and the teleconverter (the slices narrow from the body's
  // 115 x 85 mm to the converter's r 39 there).
  const SCAN = { stack: 'TOWER_OPTICS_SCAN/scan-camera-lens-light.glb', mirror: 'TOWER_OPTICS_SCAN/scan-mirror-light.glb', bodyY0: 490.6 + P.dz, lensY0: 578 + P.dz };
  // Side wall of the riser at its arc edge phi, 2 mm thick on the inside of the arc; local +x
  // is towards larger phi, so the wall grows outwards (away from the riser air).
  // The arc of a riser segment widened by 8 mm at radius r on either side.
  const past = (g, r) => {
    const d = (8 / r) * 180 / Math.PI;
    return { phi: [-g.half - d, 2 * (g.half + d)] };
  };
  const riserWall = (g, phi) => (phi < 0
    ? { box: [0, 2, g.y0, g.y1, g.rIn, g.rOut], rotY: phi, grow: 'lo' }
    : { box: [-2, 0, g.y0, g.y1, g.rIn, g.rOut], rotY: phi, grow: 'hi' });

  // Caps at a riser joint (height y): the cross-section of segment a outside segment b, 2 mm,
  // on the side of a (lo: a is below, hi: a is above).
  const riserCaps = (a, b, y, grow) => {
    const band = (r0, r1, p0, p1) => (r1 - r0 > 0.5 && p1 - p0 > 0.5
      ? [Object.assign(ring(r0, r1, grow === 'lo' ? y - 2 : y, grow === 'lo' ? y : y + 2, { phi: [p0, p1 - p0] }), { grow })] : []);
    const rI = Math.max(a.rIn, b.rIn);
    const rO = Math.min(a.rOut, b.rOut);
    return [].concat(
      band(a.rIn, Math.min(a.rOut, b.rIn), -a.half, a.half),
      band(Math.max(a.rIn, b.rOut), a.rOut, -a.half, a.half),
      band(rI, rO, -a.half, Math.min(a.half, -b.half)),
      band(rI, rO, Math.max(-a.half, b.half), a.half)
    );
  };

  const steps = [
    part('tower-floor', 'foam'),
    part('tower-body-lining', 'foam'),
    part('tower-body-tube', 'whiteSteel'),
    part('tower-plinth-lugs', 'steel'),
    part('tower-joints', 'steel'),
    part('tower-top-cap', 'cap'),
    part('tower-bottom-deck', 'aluminium'),
    part('tower-top-deck', 'aluminium'),
    part('tower-posts', 'aluminium'),
    // Return-air holes of the bottom deck (not drawn; placeholder): 4 x D34 on r 125, between
    // the posts, the limit switches and the riser.
    { carve: [55, 115, 245, 305].map((phi) => {
      const [x, z] = P.at(125, phi);
      return { cyl: { r: 17, a: [x, D.bottomY - 1, z], b: [x, D.bottomY + D.t + 1, z] } };
    }), label: 'Bottom deck return-air holes (placeholder)' },
    // Supply riser in its segments (PPS): the drawing gives their outside; air inside, 2 mm
    // plastic walls; the bottom closed, and at each joint between two segments the part of
    // either cross-section the other does not cover.
    { carve: SEG.map((g) => ring(g.rIn, g.rOut, g.y0, g.y1, { phi: [-g.half, 2 * g.half] })), label: 'Supply riser, inside' },
    // The inner and outer walls and the floor run on 8 mm past the side walls, so the corners
    // stay closed on any grid up to 8 mm whatever its alignment.
    { paint: [].concat(...SEG.map((g) => [
      Object.assign(ring(g.rIn, g.rIn + 2, g.y0, g.y1, past(g, g.rIn)), { grow: 'lo' }),
      Object.assign(ring(g.rOut - 2, g.rOut, g.y0, g.y1, past(g, g.rOut)), { grow: 'hi' }),
      riserWall(g, -g.half), riserWall(g, g.half)
    ]), Object.assign(ring(SEG[0].rIn, SEG[0].rOut, R.y0, R.y0 + 2, past(SEG[0], SEG[0].rIn)), { grow: 'lo' }),
    ...SEG.slice(1).flatMap((b, i) => {
      const a = SEG[i];
      return riserCaps(a, b, b.y0, 'lo').concat(riserCaps(b, a, b.y0, 'hi'));
    })), material: 'plastic', label: 'Supply riser walls (2 mm PPS)', part: 'tower-supply-riser' },
    // Skirt gap between the body tube and the head tube with its PPS ring, and the
    // rotating-joint gap between the top cap and the head floor: still air (the leak through
    // them is a lumped patch).
    { paint: [ring(P.body.rOut, H.rIn, H.skirtY0, P.body.y1)], material: 'gap', label: 'Skirt gap, still air' },
    part('head-skirt-ring', 'aluminium'),
    { paint: [ring(C.rIn - 4, H.rIn, C.y1, H.floorY)], material: 'cap', label: 'Rotating joint gap, closed (lumped leak)' },
    part('head-floor', 'aluminium'),
    // Head floor on the PoC platform: the 3 mm between the platform and the floor ring closed.
    { paint: [ring(H.floorRin - 4, H.floorRin + 2, H.floorY, H.floorY + H.floorT)], material: 'aluminium', label: 'Head floor to platform joint' },
    part('head-rim', 'aluminium'),
    part('head-lining', 'foam'),
    part('head-tube', 'whiteSteel'),
    part('head-lid', 'whiteSteel'),
    part('head-screws', 'steel'),
    part('head-window-sleeve', 'foam'),
    part('head-window-pocket', 'aluminium'),
    part('head-window-frame', 'aluminium'),
    // The heater box of the drawing overlaps the pane edge: the pane is painted over it.
    part('head-ptc-heater', 'heater'),
    part('head-window-pane', 'glass'),
    // Air-curtain feed (ring plenum, riser box, nozzle): a solid block, its air is the lumped
    // transfer; the bypass holes and the slot are patches on its top faces.
    { paint: [
      ring(FD.ring.rIn, FD.ring.rOut, H.wallY0, ringTop),
      { box: [-FD.rise.half, FD.rise.half, ringTop, frameBottom, -Math.floor(Math.sqrt(FD.ring.rOut ** 2 - FD.rise.half ** 2)), FD.rise.z1] },
      { box: [-FD.rise.half, FD.rise.half, frameBottom, nozzle.y0, FD.rise.z0, FD.rise.z1] },
      { box: [-nozzle.half, nozzle.half, nozzle.y0, nozzle.y1, paneIn + 1, FD.rise.z1] }
    ], material: 'duct', label: 'Air-curtain feed (ring plenum, riser box, nozzle)', part: 'head-nozzle' },
    part('head-bond-braids', 'copper'),
    part('head-ntc-glass', 'sensor'),
    // The tube stainless, its journal ring steel, its base disc aluminium.
    part('tower-tube-metal', 'stainless', { materialOf: { 'steel-dark': 'steel', aluminium: 'aluminium' } }),
    part('tower-port-stubs', 'aluminium'),
    part('tower-cables', 'cable'),
    part('tower-cable-loop', 'cable'),
    part('tower-limit-switches', 'plastic'),
    part('tower-limit-cam', 'plastic'),
    part('tower-tb3', 'electronics'),
    part('tower-bond-point', 'steel'),
    part('tower-bond-braid-still', 'copper'),
    part('tower-bond-braid-loop', 'copper'),
    part('tower-bond-braid-head', 'copper'),
    part('tower-ntc-motor', 'sensor'),
    part('tower-trh-motor', 'sensor'),
    part('tower-ntc-camera', 'sensor'),
    part('poc-zxs20-simplified', 'gearbox'),
    part('poc-motor-a6m60', 'motor'),
    part('poc-motor-frame', 'aluminium'),
    part('poc-spacer', 'aluminium'),
    // The optics are the scans (light copies; tower-poc.js, cad/TOWER_OPTICS_SCAN): the stack's
    // unscanned lens front and rear barrel would flood inside, every cross-section along the axis
    // is closed, so it is filled layer by layer. Camera below SCAN.lensY0 (the a9 III body), lens
    // above (1.4x teleconverter and the FE 600 mm F4 GM). Under the body the PoC cradle up to the
    // scanned body back stands in for the new cradle (scan-open-cradle), in aluminium as the
    // user's print rule makes the optics holders metal (print-rule-metal); the PoC lens support
    // (outside the new bore) is left out, the new lens clamp is not drawn yet.
    part('poc-camera', 'aluminium', { clip: [-1e4, 1e4, -1e4, SCAN.bodyY0, -1e4, 1e4], id: 'sim-camera-cradle', label: 'Camera cradle: the PoC cradle below the a9 III body (placeholder)' }),
    part('scan-camera-lens', 'camera', { model: SCAN.stack, fill: { slices: 1 }, clip: [-1e4, 1e4, -1e4, SCAN.lensY0, -1e4, 1e4], id: 'scan-camera', label: 'Sony a9 III body (scan)' }),
    part('scan-camera-lens', 'lens', { model: SCAN.stack, fill: { slices: 1 }, clip: [-1e4, 1e4, SCAN.lensY0 + 0.01, 1e4, -1e4, 1e4], id: 'scan-lens', label: '1.4x teleconverter and FE 600 mm F4 GM (scan)' }),
    part('poc-bearing-housing', 'steel'),
    part('poc-platform', 'platform'),
    part('poc-mirror-mount', 'aluminium'),
    part('scan-mirror', 'mirror', { model: SCAN.mirror }),
    // Port stubs: air from the riser (supply) and the motor space (return) to the tube skin.
    { carve: [{ cyl: { r: sp.rIn, a: [0, sp.y, R.segments[0].rIn + 4], b: [0, sp.y, P.body.rOut] } }], label: 'Hose stub, inside', zone: 'riser' },
    { carve: [{ cyl: { r: rp.rIn, a: [0, rp.y, P.shell.rIn - 4], b: [0, rp.y, P.body.rOut] } }], label: 'Conduit stub, inside' },
    // Window pocket: outside air, sheltered, from the tube skin back to the pane.
    { outside: [{ box: [-W.pocketHalf, W.pocketHalf, W.yc - W.pocketHalf, W.yc + W.pocketHalf, -H.rOut - 4, W.frameZ0] }, { box: [-W.clearHalf, W.clearHalf, W.yc - W.clearHalf, W.yc + W.clearHalf, W.frameZ0 - 1, W.paneZ] }], material: 'pocket' },
    // Beyond the stub ends: the hose and the conduit (port cells).
    { force: [{ cyl: { r: sp.rIn, a: [0, sp.y, P.body.rOut], b: [0, sp.y, P.body.rOut + 40] } }, { cyl: { r: rp.rIn, a: [0, rp.y, P.body.rOut], b: [0, rp.y, P.body.rOut + 40] } }], material: 'port', only: ['outside', 'air', 'aluminium'] },
    // Under the floor: the plinth at its own temperature.
    { force: [ring(0, P.body.rOut + 2, -10, P.plinth.top + 0.2)], material: 'plinth' }
  ].concat(boxSteps());

  // Fluid zones by the cell centre; riser is the air connected to the hose stub (the supply
  // branch, closed off from the rest except through the lumped transfer and leak).
  const zones = [
    { id: 'riser', title: 'Supply riser and channel', component: 'hose' },
    { id: 'box', title: 'Electrical box', test: (x, y, z) => z > B.z0 - 60 },
    { id: 'head', title: 'Head', test: (x, y) => y > H.floorY },
    { id: 'tube', title: 'Rotating tube', test: (x, y, z) => Math.hypot(x, z) < U.rOut - U.wall + 1 && y >= U.y0 },
    { id: 'motor', title: 'Motor space', test: (x, y) => y < D.bottomY + D.t / 2 },
    { id: 'annulus', title: 'Annulus', test: () => true }
  ];

  // Patches. Ports: the stub end faces (+z) between the stub air and the port cells. Leak: the
  // top layer of the 360 deg channel under the closed joint gap (its height for the stack
  // pressure). Transfer: from the channel cells over the riser top, where the head floor arc
  // slot lies, to the faces on the top of the nozzle block in the column against the pane
  // (where the slot blows up across the pane) and to the top faces of the ring plenum at the
  // back (the bypass holes); the arc slot, the ring plenum and the nozzle are lumped
  // (towerNetwork.feed). Faces: the ends of the links (the air faces against the booster, the
  // conduit stub in the box, the unit openings and the fans; the tower stubs), one cell deep.
  // Cells: the two breathers in the box bottom.
  // The transfer takes the riser air from the top 20 mm of its last segment and the channel
  // above it: the 6.5 mm channel between the PoC platform and the body tube is finer than the
  // grid, so it is lumped with the feed.
  const topSeg = R.segments ? R.segments[R.segments.length - 1] : R;
  const take = { phi: [-topSeg.half, topSeg.half], y0: C.chBottom - 20, y1: H.floorY, rIn: topSeg.rIn - 2, rOut: C.chOut + 6 };
  const DIR = { xMinus: 0, xPlus: 1, yMinus: 2, yPlus: 3, zMinus: 4, zPlus: 5 };
  function linkFaces() {
    const d = itemBox('cold-duct');
    const cf = itemBox('conduit-flange');
    const slab = (b, axis, at, depth) => {
      const o = b.slice();
      o[2 * axis] = depth > 0 ? at : at + depth;
      o[2 * axis + 1] = depth > 0 ? at + depth : at;
      return { box: o };
    };
    const g2 = itemBox('GQ2');
    const g3 = itemBox('GQ3');
    const ret = itemBox('EC1-ret');
    const cold = itemBox('EC1-cold');
    const box = (group) => (spec, dir, title) => ({ air: spec, dir, title, group });
    const inBox = box('box');
    return {
      towerHose: { port: 'hose', title: 'hose stub of the tower' },
      towerConduit: { port: 'conduit', title: 'conduit stub of the tower' },
      boxHose: inBox(slab(d, 2, d[4], 12), DIR.zMinus, 'booster intake (end of the suction duct)'),
      boxConduit: inBox({ cyl: { r: (cf[1] - cf[0]) / 2 - 3, a: [0, S.ports.conduit.boxY, cf[5]], b: [0, S.ports.conduit.boxY, cf[5] + 12] } }, DIR.zMinus, 'conduit stub in the box'),
      unitIn: inBox(slab(ret, 2, B.z1, -12), DIR.zPlus, 'climate unit intake'),
      unitOut: inBox(slab(cold, 2, B.z1, -12), DIR.zPlus, 'climate unit cold outlet'),
      gq2In: inBox(slab(g2, 1, g2[2], -12), DIR.yPlus, '-GQ2 intake'),
      gq2Out: inBox(slab(g2, 1, g2[3], 12), DIR.yMinus, '-GQ2 outlet'),
      // -GQ3 on its cradle off the wall: in at its face towards the far wall, out into the box.
      gq3In: inBox(slab(g3, 2, g3[5], 12), DIR.zMinus, '-GQ3 intake'),
      gq3Out: inBox(slab(g3, 2, g3[4], -12), DIR.zPlus, '-GQ3 outlet'),
      // -EB3: in under its body, out at its top (outlet direction assumed).
      eb3In: inBox(slab(eb3Body(), 1, eb3Body()[2], -12), DIR.yPlus, '-EB3 intake'),
      eb3Out: inBox(slab(eb3Body(), 1, eb3Body()[3], 12), DIR.yMinus, '-EB3 outlet')
    };
  }
  function ventCells() {
    return Object.fromEntries(BREATHERS.map((ref, i) => {
      const v = itemBox(ref);
      return [`vent${i ? i + 1 : ''}`, { air: { box: [v[0], v[1], B.base, B.base + 32, v[4], v[5]] }, title: `breather ${i + 1}` }];
    }));
  }
  const patches = {
    ports: {
      hose: { at: [0, sp.y, P.body.rOut], r: sp.rIn, axis: 2, title: 'hose stub' },
      conduit: { at: [0, rp.y, P.body.rOut], r: rp.rIn, axis: 2, title: 'conduit stub' }
    },
    faces: linkFaces(),
    cells: ventCells(),
    leak: { zone: 'riser', y0: C.chBottom, y1: H.floorY, rIn: C.chIn - 6, rOut: C.chOut + 6, title: 'rotating joint (top cap to head floor, then down the skirt gap)' },
    transfer: {
      take, title: 'head floor arc slot, ring plenum, riser box, nozzle and bypass',
      slot: { x0: -nozzle.half, x1: nozzle.half, y: nozzle.y1, z0: paneIn, z1: paneIn + FD.slotT, axis: 1, dir: 1 },
      bypass: { phi: FD.bypass.phi, y: ringTop, rIn: FD.ring.rIn, rOut: FD.ring.rOut }
    }
  };

  // Contact resistances (m2K/W) between parts: the window frame sits on a thermal break in the
  // pocket and the head tube, the pane in an EPDM gasket in its seat (placeholders).
  // What-if contacts are added by sim-export --option contacts='[["poc-spacer","poc-zxs20-simplified",0.001]]'.
  const contacts = [
    ['head-window-frame', 'head-window-pocket', 0.01],
    ['head-window-frame', 'head-tube', 0.01],
    ['head-window-frame', 'head-window-pane', 0.015]
  ].concat(OPT.contacts ? optJson(OPT.contacts) : []);


  // Grid: the tower and the box within their outer surfaces plus a margin; planes kept on cell
  // faces: the tower axis (x 0), the inner face of the pane and the slot exit.
  const grid = {
    min: [Math.min(-lidR, -B.d / 2) - 30, P.plinth.top - 12, -lidR - 6],
    max: [Math.max(lidR, B.d / 2) + 30, H.top + 6, B.z1 + 24],
    align: [0, nozzle.y1, paneIn]
  };

  // What the summary reports: parts by id, the pane faces, the curtain lines.
  // Box devices with their rated air temperature (data.js; null: not stated there).
  const BOX_PARTS = {
    iep: { id: 'box-KF5', rated: 50, note: '-25 to 50 C with 0.5-0.8 m/s air across it' },
    up: { id: 'box-KF1', rated: 70, note: 'N97 SKU -20 to 70 C (N100 0 to 60 C)' },
    kf2: { id: 'box-KF2', rated: null },
    router: { id: 'box-TF1', rated: null, note: 'operating temperature not stated' },
    drive: { id: 'box-TA1', rated: null },
    psu24: { id: 'box-TB1', rated: 85, note: '-40 to +85 C' },
    psu12: { id: 'box-TB2', rated: 85, note: '-40 to +85 C' },
    contactor: { id: 'box-QA1', rated: null }
  };
  const boxIds = Object.fromEntries(Object.entries(BOX_PARTS).map(([k, v]) => [k, v.id]));
  const report = {
    parts: Object.assign({ camera: 'scan-camera', lens: 'scan-lens', motor: 'poc-motor-a6m60', gearbox: 'poc-zxs20-simplified', tb3: 'tower-tb3', mirror: 'scan-mirror', pane: 'head-window-pane', frame: 'head-window-frame', ntcGlass: 'head-ntc-glass', trhMotor: 'tower-trh-motor' }, boxIds),
    // Air temperature next to these parts: the loop T/RH probe in the motor space, the camera
    // body and the lens (the a9 III's 0 to 40 C is its ambient), the box devices.
    airAround: Object.assign({ trhMotor: 'tower-trh-motor', camera: 'scan-camera', lens: 'scan-lens' }, boxIds),
    pane: { part: 'head-window-pane', inner: paneIn, outer: W.paneZ, clear: [W.clearHalf, W.yc] },
    curtain: { x: W.clearHalf, z0: paneIn, depth: 20, ys: [W.yc - W.clearHalf + 10, W.yc, W.yc + W.clearHalf - 10] }
  };

  // Planes of the review images (sim-export --png): through the axis with the window normal
  // (x 0), across it (z 0), parallel planes each way, through the box, and horizontal planes
  // through the hose, the camera, the lens and the window.
  const slices = {
    x: [-150, -100, -50, 0, 50, 100, 150],
    z: [-178, -150, -100, -50, 0, 50, 100, 150, 500, 700, 1000],
    y: [180, 250, 290, 340, 400, 450, 495, 600, 700, 730, 800, 870, 920, 1000, 1050, 1095, 1150, 1200]
  };

  // Runs: the four cases of stage 1 in the drawn arrangement (cold in at the top) with the
  // brush seal at the rotating joint, box and tower in one solve. Links: the climate unit
  // -EC1 (Seifert OC 8708, data sheet OC 87XX: 300 m3/h on the box side, cooling 780 W at
  // L35 L35 and 600 W at L35 L50, heater 400 W) as a fixed flow from its intake to its cold
  // outlet with a set-point controller (it cools above 25 C at its intake and heats below
  // 20 C: assumptions, the set points are open); the booster -GQ1 (Delta AFC0912D-AF00, user
  // 2026-11-23: 131 Pa shut-off, 174 m3/h free, a straight curve between them, 9 W into its
  // air) with the hose (K 2 for the fan exit into the stub, the S bends and the run); the
  // conduit with its cables (the stage 1 law); the box fans -GQ2 and -GQ3 at a fixed 40 m3/h
  // each; the cabinet heater -EB3 (STEGO CR 027: 35 m3/h free blowing, 475 W at +20 C) on its
  // own thermostat at 12 C at its intake (off at 12 C, full on at 5 C), a reserve below the
  // unit's 20 C. The two breathers
  // (STEGO DA 084, no flow published) pass together what a 400 mm2 orifice passes: 2.5 m3/h at
  // 5 Pa, as a straight law. The box loads are typical figures (kf2-board.json power_budget,
  // data.js); the tower loads are those of stage 1. Winter night variants: -EB3 held on at full
  // power, and the unit's heater failed with -EB3 on its thermostat.
  const SIGMA = 5.67e-8;
  const RHO = 1.16;
  const UNIT = { m3h: 300, setCool: 25, setHeat: 20, gain: 500, coolL35L35: 780, coolL35L50: 600, tiSlope: 0.015, heatW: 400 };
  const BOOSTER = { p0: 131, qFreeM3h: 174, heatW: 9 };
  // Cabin filter at the booster suction (MANN-FILTER CU 1919, 194 x 215 mm, 0.27 m/s face
  // velocity at 41 m3/h): pleated media, its drop about proportional to the flow; 15 Pa at
  // 41 m3/h as the design case (scaled from cabin filter data: 7-20 Pa new, 30-50 Pa loaded).
  const FILTER = { dpPa: OPT.filterDp !== undefined ? Number(OPT.filterDp) : 15, atM3h: 41 };
  // -EB3 thermostat: off at the dial value, on again 7 K lower (its switching difference): a
  // proportional band of 7 K below 12 C, full power at 5 C.
  const EB3 = { m3h: 35, setHeat: 12, gain: 475 / 7, heatW: 475 };
  const HOSE = { K: 2.0, ua: 0.1 };
  const CONDUIT = { ua: 0.25 };
  const BOX_FANS = { m3h: 40, heatW: 2.5 };
  const BREATHER = { C: 2.5 / 3600 / 5 };
  const BOX_LOADS = { KF5: 30, KF1: 15, KF2: 5.4, TF1: 10, TB1: 7, TB2: 3.5, TA1: 8, QA1: 2.6, PG1: 1, RF1: 0.5, FB1: 1.5 };
  // One run of the study from a case in the form of tower-network.js CASES (tAmb, rh, wind, sky,
  // ground, plinth, sun { dni, elev, diffuse, window, dir? }, tSupply, dpIn); the sun's direction
  // is the case's (from its environment, site-climate.js), else straight in front of the window
  // at its elevation.
  function runOf(c, id, title) {
    const N = Wiring.towerNetwork;
    const feed = N.feed();
    const hyd = Object.assign({}, N.HYD, { gapH: 0.3 });
    const curve = (f, lo, hi, count) => Array.from({ length: count }, (_, i) => {
      const x = lo * Math.pow(hi / lo, i / (count - 1));
      return [x, f(x)];
    });
    const hoseA = Math.PI * (S.ports.hose.id / 2000) ** 2;
    const hoseR2 = 0.5 * RHO * HOSE.K / (hoseA * hoseA);
    const conduitR2 = 1 / N.returnFlow(1, hyd) ** 2;
    const present = new Set(boxItems().map((it) => it.ref));
    const boxLoads = Object.fromEntries(Object.entries(BOX_LOADS).filter(([ref]) => present.has(ref)).map(([ref, w]) => [`box-${ref}`, w]));
    const fan = (name, a, b) => ({ name, a, b, mode: 'fixed', m3h: BOX_FANS.m3h, heatW: BOX_FANS.heatW });
    // A heater-only unit: no cooling capacity.
    const heater = (set) => ({ name: '-EB3', a: 'eb3In', b: 'eb3Out', mode: 'unit', m3h: EB3.m3h, unit: { setCool: 99, setHeat: set, gain: EB3.gain, coolL35L35: 0, coolL35L50: 0, heatW: EB3.heatW } });
    const tK = c.tAmb + 273.15;
    const sun = c.sun;
    const el = sun ? sun.elev * Math.PI / 180 : 0;
    const az = Math.PI;
    const horiz = sun ? sun.dni * Math.sin(el) + sun.diffuse : 0;
    return {
      id, title,
      case: c.id, arrangement: 'top-down', joint: 'sealed', coupled: true,
      ambient: { T: c.tAmb, rh: c.rh, wind: c.wind, ho: 5.7 + 3.8 * c.wind, hr: 4 * 0.9 * SIGMA * tK * tK * tK, sky: c.tAmb + c.sky, ground: c.ground, plinth: c.plinth, alpha: 0.35 },
      sun: sun ? {
        dir: sun.dir || [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], dni: sun.dni, diffuse: sun.diffuse,
        horiz, diffVert: 0.5 * sun.diffuse + 0.5 * 0.2 * horiz, ground: 0.5 * 0.2 * horiz, window: sun.window, paneAbs: 0.06, paneTrans: 0.85
      } : null,
      pocket: { hFactor: 0.7 },
      supply: { T: c.tSupply, m3h: N.FLOW.m3h },
      leak: { curve: curve((p) => N.leakFlow(p, hyd), 0.01, 3000, 64), gapH: hyd.gapH },
      transfer: { dir: 1, R2: feed.R, slotArea: feed.areas.slot, slotShare: feed.share },
      links: [
        // The filter as the link's linear term, beside the solver's small default one.
        { name: 'hose', a: 'boxHose', b: 'towerHose', mode: 'law', R2: hoseR2, R1: FILTER.dpPa / (FILTER.atM3h / 3600) + hoseR2 * 0.02 * 0.01, fan: { p0: BOOSTER.p0, qFreeM3h: BOOSTER.qFreeM3h }, ua: HOSE.ua, heatW: BOOSTER.heatW },
        { name: 'conduit', a: 'towerConduit', b: 'boxConduit', mode: 'law', R2: conduitR2, ua: CONDUIT.ua },
        { name: 'climate unit', a: 'unitIn', b: 'unitOut', mode: 'unit', m3h: UNIT.m3h, unit: UNIT },
        fan('-GQ2', 'gq2In', 'gq2Out'),
        fan('-GQ3', 'gq3In', 'gq3Out'),
        heater(EB3.setHeat)
      ],
      vents: [{ name: 'breather 1', cells: 'vent', C: BREATHER.C / 2 }, { name: 'breather 2', cells: 'vent2', C: BREATHER.C / 2 }],
      loads: Object.assign({ 'poc-motor-a6m60': N.LOADS.motor, 'scan-camera': N.LOADS.camera, 'tower-tb3': N.LOADS.tb3, 'head-ptc-heater': 0 }, boxLoads),
      dew: { in: c.dpIn, out: N.dewPoint(c.tAmb, c.rh) }
    };
  }

  // A run at an outside environment (Wiring.siteEnv fields), through site-climate.js; the env and
  // the site inputs it depends on (site, siteClimate.siteKey) are kept on the run for the
  // estimator and the page.
  function runForEnv(env, id) {
    const C = Wiring.siteClimate;
    const c = C.caseOf(env);
    const hour = `${Math.floor(env.hour)}:${String(Math.round((env.hour % 1) * 60)).padStart(2, '0')}`;
    const title = `On demand: day ${env.dayOfYear} ${hour}, ${env.tOut} C, ${env.rh} % RH, cloud ${Math.round(env.cloud * 100)} %, wind ${env.wind} m/s${env.precip && env.precip.kind !== 'none' ? `, ${env.precip.kind} ${env.precip.rate} mm/h` : ''}`;
    return Object.assign(runOf(Object.assign({}, c, { id: 'env' }), id, title), { env: JSON.parse(JSON.stringify(env)), site: C.siteKey(env), regime: c.regime });
  }

  function runs() {
    const N = Wiring.towerNetwork;
    const envOf = (id) => (Wiring.siteClimate ? Wiring.siteClimate.envOfCase(id) : null);
    // The sun's direction in the site frame from the case's moment and the site's orientation.
    const withDir = (c, env) => {
      const s = c.sun && !c.sun.dir && env ? Wiring.siteClimate.caseOf(env).sun : null;
      return s ? Object.assign({}, c, { sun: Object.assign({}, c.sun, { dir: s.dir }) }) : c;
    };
    const list = N.CASES.map((c) => {
      const env = envOf(c.id);
      return Object.assign(runOf(withDir(c, env), `${c.id}.coupled`, `${c.title}; box and tower, cold in at the top, brush seal`), env ? { env, site: Wiring.siteClimate.siteKey(env) } : {});
    });
    const night = list.find((r) => r.case === 'winter-night');
    const variant = (suffix, label, change) => {
      const r = JSON.parse(JSON.stringify(night));
      r.id = `${night.id}.${suffix}`;
      r.title = `${night.title}; ${label}`;
      r.variant = label;
      change(r.links);
      list.push(r);
    };
    variant('eb3-on', '-EB3 held on', (links) => { links.find((l) => l.name === '-EB3').unit.setHeat = 99; });
    variant('unit-heater-off', 'unit heater failed, -EB3 on its thermostat', (links) => { links.find((l) => l.name === 'climate unit').unit.heatW = 0; });
    return list;
  }

  // Texts of the results for the page (tools/sim-run.js collect): per run a short line, then
  // the study notes.
  const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');
  const f0 = (v) => (Number.isFinite(v) ? String(Math.round(v)) : '-');
  const sign = (v) => (v >= 0 ? `+${f1(v)}` : f1(v));
  const rhAt = (t, dp) => 100 * Math.exp((17.62 * dp) / (243.12 + dp) - (17.62 * t) / (243.12 + t));
  const linkOf = (s, name) => (s.links || []).find((l) => l.name === name) || {};
  // The numbers of one run that the notes and the report use.
  function digest(s) {
    const z = s.zones || {};
    const pt = s.parts || {};
    const pane = s.pane || {};
    const fl = s.flow || {};
    const hose = linkOf(s, 'hose');
    const conduit = linkOf(s, 'conduit');
    const unit = linkOf(s, 'climate unit');
    const eb3 = linkOf(s, '-EB3');
    const around = s.airAround || {};
    const aroundMax = s.airAroundMax || {};
    const devices = Object.entries(BOX_PARTS).map(([k, v]) => ({ key: k, id: v.id, rated: v.rated, note: v.note, air: around[k], airMax: aroundMax[k], body: pt[k] && pt[k].max }));
    return {
      hose, conduit, unit, eb3, devices,
      leak: fl.leakM3h, channelPa: fl.channelPa, curtain: fl.curtainM3h, slotV: fl.slotVelocity,
      boxPa: z.box && z.box.pressure, boxAir: z.box && z.box.mean, boxMax: z.box && z.box.max,
      headPa: z.head && z.head.pressure, motorPa: z.motor && z.motor.pressure,
      head: z.head && z.head.mean, camera: pt.camera && pt.camera.mean, motor: pt.motor && pt.motor.mean,
      paneIn: pane.innerMean, paneMin: pane.innerMin, marginIn: pane.innerMargin, paneOut: pane.outerMean, marginOut: pane.outerMargin, dewIn: pane.dewIn,
      probe: around.trhMotor, ntc: pt.ntcGlass && pt.ntcGlass.mean,
      // Breathers together: flow (m3/h, out positive) and the box pressure they hold.
      vent: { m3h: (s.vents || []).reduce((a, v) => a + v.m3h, 0) }
    };
  }
  function describe(run, s) {
    const N = Wiring.towerNetwork;
    const c = N.CASES.find((x) => x.id === run.case);
    const d = digest(s);
    const u = d.unit;
    const mode = u.coolW > 1 ? `cools ${f0(u.coolW)} W` : u.heatW > 1 ? `heats ${f0(u.heatW)} W` : 'idle';
    const hot = d.devices.filter((x) => Number.isFinite(x.air)).map((x) => `${x.id.replace('box-', '-')} ${f1(x.air)} C`).join(', ');
    const eb3 = d.eb3.name ? `-EB3 ${d.eb3.heatW > 1 ? `heats ${f0(d.eb3.heatW)} W` : 'off'} (intake ${f1(d.eb3.tA)} C); ` : '';
    const line = `unit ${mode} (intake ${f1(u.tA)} C, out ${f1(u.tIn)} C; ${f0(100 * u.tracerA)} % of its cold air back to the intake without passing a load); ${eb3}`
      + `hose ${f1(d.hose.m3h)} m3/h into the tower at ${f1(d.hose.tIn)} C (${f0(100 * d.hose.tracerA)} % straight from the unit), conduit ${f1(d.conduit.m3h)} m3/h back at ${f1(d.conduit.tA)} C, joint leak ${f1(d.leak)} m3/h; `
      + `box ${sign(d.boxPa)} Pa, tower stub ${sign(d.hose.pB)} Pa, channel ${f0(d.channelPa)} Pa; box air ${f1(d.boxAir)} C (warmest ${f1(d.boxMax)}), next to the devices ${hot}; `
      + `pane inside ${f1(d.paneIn)} C (coldest ${f1(d.paneMin)}, ${sign(d.marginIn)} K over the loop dew point), outside ${f1(d.paneOut)} C (${sign(d.marginOut)} K over the outside dew point); camera ${f1(d.camera)} C, motor ${f1(d.motor)} C, head air ${f1(d.head)} C; `
      + `T/RH probe ${f1(d.probe)} C (${f0(rhAt(d.probe, d.dewIn))} % RH)${s.converged ? '' : '; NOT converged'}.`;
    return { group: c ? c.title.split(':')[0] : 'On demand', label: c ? `box and tower, cold in at the top, brush seal${run.variant ? `; ${run.variant}` : ''}` : run.title.replace(/^On demand: /, ''), line, compare: digest(s) };
  }
  function index(items, validation, summaries) {
    const notes = [
      'Native 3D solver (tools/sim/): steady incompressible flow with Boussinesq buoyancy on a voxel grid of the drawn tower and the electrical box beside it, conjugate heat transfer through tubes, lining, glass, box walls, mounting plate and every part, Chen-Xu zero-equation turbulence with a log-law wall shear, wall films from the natural/forced correlations of the cabinet CFD, long-wave exchange inside each zone, outer faces with wind, sky, ground and sun as in stage 1 (box walls under the sun shield and behind the unit shaded). Same cases as stage 1.',
      `Lumped: the climate unit (its intake and cold outlet in the box wall, 300 m3/h, cooling above 25 C at the intake and heating below 20 C, data sheet capacities), the booster -GQ1 with the hose (Delta AFC0912D: ${BOOSTER.p0} Pa shut-off, ${BOOSTER.qFreeM3h} m3/h free), the conduit with the cables, the box fans (40 m3/h each), the heater -EB3 (${EB3.heatW} W, ${EB3.m3h} m3/h, thermostat ${EB3.setHeat} C), the two breathers (together 2.5 m3/h at 5 Pa), the rotating joint (brush seal) and the air-curtain feed; the box parts are blocks from the 3D cabinet layout with typical loads, the box lined with foam as drawn (20 mm, 10 mm behind the plate).`
    ];
    if (validation && validation.rows) {
      const best = {};
      validation.rows.forEach((r) => { if (!best[r.Ra] || r.cells > best[r.Ra].cells) best[r.Ra] = r; });
      notes.push(`Validation, heated square cavity (de Vahl Davis), same code path laminar: mean Nusselt ${Object.values(best).map((r) => `Ra ${r.Ra.toExponential(0)} ${r.NuHot.toFixed(3)} against ${r.reference} (${sign(100 * r.error)} %, ${r.cells} cells)`).join(', ')}.`);
    }
    const rows = Wiring.towerNetwork.CASES.map((c) => [c, summaries && summaries.get(`${c.id}.coupled`)]).filter(([, x]) => x).map(([c, x]) => [c, digest(x)]);
    if (rows.length) {
      notes.push(`Air loop: ${rows.map(([c, d]) => `${c.title.split(':')[0]}: ${f1(d.hose.m3h)} m3/h up the hose at ${f1(d.hose.tIn)} C, ${f1(d.conduit.m3h)} m3/h back through the conduit at ${f1(d.conduit.tA)} C`).join('; ')}.`);
      notes.push(`Pressures over the outside air: ${rows.map(([c, d]) => `${c.title.split(':')[0]}: box ${sign(d.boxPa)} Pa, tower stub ${sign(d.hose.pB)} Pa, head ${sign(d.headPa)} Pa, motor space ${sign(d.motorPa)} Pa, joint leak ${f1(d.leak)} m3/h, breathers ${f1(-d.vent.m3h)} m3/h in`).join('; ')}.`);
      notes.push(`Climate unit: ${rows.map(([c, d]) => `${c.title.split(':')[0]}: ${d.unit.coolW > 1 ? `cools ${f0(d.unit.coolW)} W` : `heats ${f0(d.unit.heatW)} W`}, intake ${f1(d.unit.tA)} C, out ${f1(d.unit.tIn)} C, ${f0(100 * d.unit.tracerA)} % of the intake air is its own cold air that passed no load${d.eb3.name ? `, -EB3 ${d.eb3.heatW > 1 ? `${f0(d.eb3.heatW)} W` : 'off'}` : ''}`).join('; ')}. The booster takes only unit air (${f0(100 * rows[0][1].hose.tracerA)} %) and runs at ${f1(rows[0][1].hose.m3h)} m3/h in the ${rows[0][0].title.split(':')[0].toLowerCase()}.`);
      notes.push(`Air next to the box devices, mean / warmest cell (C): ${rows.map(([c, d]) => `${c.title.split(':')[0]}: ${d.devices.filter((x) => Number.isFinite(x.air)).map((x) => `${x.id.replace('box-', '-')} ${f1(x.air)} / ${f1(x.airMax)}${x.rated ? ` (rated ${x.rated})` : ''}`).join(', ')}`).join('; ')}.`);
    }
    return { title: 'Air study: box and tower in one 3D model', notes, default: rows.length ? `${rows[0][0].id}.coupled` : undefined, section: { axis: 'x', at: 0 } };
  }

  return { materials, envelope, steps, zones, patches, contacts, grid, report, slices, runs, runForEnv, describe, index, lensY: S.lensHeight };
})();
