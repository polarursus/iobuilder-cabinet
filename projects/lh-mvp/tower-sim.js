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

  // The tower is the new one (MI 24678, tower-mi.js) on the ground with the parts fitted into it
  // (tower-fit.js): the supply runs from the hose through the inline duct's stub and up the
  // inline duct and the Y branch (one air component with the hose), then out of the Y branch's
  // two outlets into the ring channel, round it to the window side, through the bearing
  // housing's two kidney openings, the head floor's openings and the mirror line up towards
  // the pane. From the Y branch's top on, that feed is lumped (the outlets, the open-bottomed
  // ring channel, the openings and the mirror line's slot are about the grid size or finer). The
  // head air returns down the rotating tube, out of its openings into the annulus and the motor
  // space, and out of the return stub into the conduit.
  const P = Wiring.towerParams;
  const S = Wiring.site;
  // What-if settings (tools/sim-export.js --option): boxLining = closed-cell foam inside the box
  // walls and door, mm (the back wall behind the mounting plate takes at most 10 mm), in place
  // of the lining drawn in cabinet.js (layout entries 'lining'); 0 = the unlined box.
  const OPT = Wiring.siteSimOptions || {};
  // Heights of the new tower's file frame on the site (on its levelling nuts, P.dz).
  const y = (v) => v + P.dz;
  // The new tower (measured on its models, file frame): main tube, head tube, roof, window,
  // rotating tube, motor deck, bearing housing and its kidney openings, head floor.
  // The recessed window (tower-fit.js window-*, Calc/window-2026-12-14/window_block.py): the
  // pane 30 mm behind the head tube's outer surface in an aluminium block, the curtain slot
  // 160 x 9 mm formed by its clamp frame at Y 976.7, z -175.5..-166.5; the tunnel in front of
  // the pane (+-80 square) is outside air.
  const WIN = (Wiring.siteParts.fit || []).some((p) => p.id === 'window-block') && OPT.window !== 'old';
  const T = {
    tubeR: S.mi.tubeR, boreR: 174, tubeY0: 233.7, tubeY1: 843.7,
    headR: S.mi.headR, skirtY0: 823.7, skirtIn: 187, floorTop: 881.7, roofTop: 1199.1,
    roof: { deg: 15, phi: 180, at: S.mi.headR },
    paneOut: WIN ? -179.5 : -218.1, paneIn: WIN ? -175.5 : -214.1, paneHalf: 83.8, paneY0: 972.9, paneY1: 1140.6, seatHalf: 96, seatY0: 960.7, seatY1: 1152.7,
    hood: { half: 106.5, z0: -276.6 },
    rotBore: 93.5, discTop: 411.7, deckTop: 363.9,
    housing: { y0: 838.7, y1: 872.7, rIn: 125, rOut: 172, phi: [125, 55] },
    ring: { rIn: 126, rOut: 175, y0: 798.7, y1: 836.7 },
    yTop: 798.7,
    mlTop: 968
  };
  const sp = { y: S.ports.hose.towerY, rIn: S.ports.hose.tower.stubIn, rOut: S.ports.hose.tower.stubOut, end: S.ports.hose.tower.end, hole: S.ports.hose.tower.hole };
  const rp = { y: S.ports.conduit.towerY, rIn: S.ports.conduit.tower.stubIn, rOut: S.ports.conduit.tower.stubOut, end: S.ports.conduit.tower.end, hole: S.ports.conduit.tower.hole };
  const paneIn = T.paneIn;
  // Mirror line outlet: the 12 x 140 mm slot of the cap on its cut top (tower-fit.js), drawn as a
  // 'duct' block up to the cap's top whose top faces are the slot.
  // With the evolved fittings (projects/lh-mvp/fitgen.js, --option fittings=old for the earlier
  // ones) the outlet is the pane nozzle's slot.
  const FG = OPT.fittings !== 'old' && Wiring.fitgenLaw && Wiring.fitgenLaw.head ? Wiring.fitgenLaw : null;
  const slot = WIN
    ? { half: 80, z0: -175.5, z1: -166.5, y1: y(976.7), y0: y(976.7) - 14, area: 0.00144 }
    : FG
    ? { half: FG.head.slot.w / 2, z0: FG.head.slot.z - FG.head.slot.t / 2, z1: FG.head.slot.z + FG.head.slot.t / 2, y1: y(FG.head.slot.y), y0: y(FG.head.slot.y) - 14, area: FG.head.slot.w * FG.head.slot.t * 1e-6 }
    : { half: 70, z0: -170, z1: -158, y1: y(T.mlTop + 2), y0: y(T.mlTop) - 14, area: 0.00168 };
  // The feed's lumped law dp = R2 Q |Q| (placeholder, from the areas, K / A2): the Y branch's two
  // outlets (2 x about 14 x 80 mm, K 1), the ring channel taking half the flow each way round
  // (about 38 x 40 mm, 0.4 m, K 1.6), the housing's two kidney openings (about 2 x 2900 mm2,
  // K 1.5), the head floor's openings over them at home (about 3500 mm2, K 1.5), the mirror
  // line's two intakes and its turn up (about 4000 mm2, K 1), its outlet slot (K 1.2). The
  // joint leak leaves after the housing: the channel term Rch makes it see the pressure there.
  const FEED = [[0.00224, 1.0], [0.0015 * 2, 1.6], [0.0058, 1.5], [0.0035, 1.5], [0.004, 1.0], [slot.area, 1.2]];
  const UPSTREAM = 3;
  const lawOf = (list) => 0.5 * 1.16 * list.reduce((sum, [a, k]) => sum + k / (a * a), 0);
  // Evolved fittings: the head's drop at home (gallery, nozzle and camera branch in parallel),
  // the overlap of the housing and head floor kidneys and the entry into the housing kidneys,
  // from tools/fitgen's loss model at its design flow; the joint sees the pressure after the
  // housing kidneys.
  const qFg = FG ? FG.head.q / 3600 : 1;
  // The camera branch's end (site frame), dy above or below it.
  const camEnd = (dy) => FG ? [FG.head.camera.r * Math.sin(FG.head.camera.phi * Math.PI / 180), y(FG.head.camera.y) + dy, FG.head.camera.r * Math.cos(FG.head.camera.phi * Math.PI / 180)] : null;
  // The kidneys' drop at the head's design flow (their law from the supply design's flow).
  // Annulus baffle ring (chain Y), between the halves of the rotating tube's window row.
  const BAFFLE = { y0: 495, y1: 500 };
  // The loop sized for 120 m3/h (user 2026-12-14): of the air in the supply stub 45 m3/h go up
  // the curtain branches, through the bearing platform to the head (33 to the pane slot, 12 down
  // the camera branch), the other 75 through the stub's bulk spout (fittings/assemble.js BULK,
  // sized to drop what the curtain path drops) into the annulus under the stub. The air model
  // joins the supply to the tower's air through one lumped transfer: it takes the whole flow
  // from the stub's bore, drops it by the curtain path's law and gives it out at the pane slot
  // (its share) and at the bulk spout's mouth (the rest; the camera branch's 12 m3/h go with
  // the bulk, the curtain branches carry no flow in the model).
  const BULK_MOUTH = { y0: 640, y1: 665 };
  const LOOP = { q: 120, curtain: 45, camera: 12, supplyDp: 14.1 };
  const kidDp = FG ? FG.kidneys.dp * (FG.head.q / FG.kidneys.q) ** 2 : 0;
  const qLoop = LOOP.q / 3600;
  const feedR2 = FG ? (LOOP.supplyDp + FG.head.dpHome + FG.head.transfer + kidDp) * (LOOP.curtain / FG.head.q) ** 2 / (qLoop * qLoop) : lawOf(FEED);
  const feedRch = FG ? (LOOP.supplyDp + 2 * kidDp) * (LOOP.curtain / FG.head.q) ** 2 / (qLoop * qLoop) : 2 * lawOf(FEED.slice(0, UPSTREAM));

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
    // Feed as a block (the housing's kidney openings, the mirror line and its outlet): its cells
    // give their heat to the transfer air inside (printed walls; about 0.1 m2 inside; film
    // 10 W/m2K at 40 m3/h, with the flow to the power 0.8: assumptions).
    duct: { k: 0.2, eps: 0.9, stream: 'transfer', hIn: 10, areaIn: FG ? 0.17 : 0.1, qRefM3h: 40 },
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

  // Interior of the outer skin: the main tube on its base plate, the head tube up to its sloped
  // roof, the window frame behind the pane; inside of the box.
  const B = S.box;
  const boxIn = [-B.d / 2, B.d / 2, B.base, B.y1, B.z0, B.z1];
  const envelope = [
    ring(0, T.tubeR, y(T.tubeY0), y(T.tubeY1)),
    ring(0, T.headR, y(T.skirtY0), y(T.roofTop), { slope: T.roof }),
    ...(WIN ? [] : [{ box: [-T.paneHalf, T.paneHalf, y(T.paneY0), y(T.paneY1), paneIn, -150] }]),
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
  // What-if layout (sim-export --option boxVariant=<file.json>, a variant of tools/boxgen/
  // layout.js written by tools/boxgen-run.js): its items in place of the drawn ones, its cold
  // supply duct (cold.body: the duct, the booster stack, the filter cassette and the riser when
  // the hose stands outside the unit outlet's height; cold.mouth: the open face at the outlet),
  // its tower return duct (ret, or null: the return straight into the box) and only the box fans
  // and the baffle it keeps.
  const VAR = OPT.boxVariant && typeof OPT.boxVariant === 'object' ? OPT.boxVariant : null;
  // What-if items (sim-export --option boxItems=<file.json>, a tools/boxtune design: the drawn
  // layout items with its return hose, head and deflector plates) in place of the drawn ones; the
  // drawn cold path and return logic apply to them.
  const ITEMS = Array.isArray(OPT.boxItems) ? OPT.boxItems : null;
  let layoutItems = null;
  function boxItems() {
    if (!layoutItems) {
      if (!VAR && !ITEMS && (!Wiring.cabinet3d || !Wiring.cabinetCalc)) throw new Error('tower-sim: the 3D cabinet layout modules are not loaded');
      const list = ITEMS || (VAR ? VAR.items : Wiring.cabinet3d.layout(Wiring.cabinet, Wiring.cabinetCalc.compute(Wiring.cabinet), Wiring.data.devices).items);
      layoutItems = list.filter((it) => it.box && it.section !== 'site' && it.section !== 'wires').map((it) => {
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
  const hasItem = (ref) => boxItems().some((x) => x.ref === ref);
  // Site box of an enclosure box [x0, x1, y0, y1, z0, z1].
  const encSite = (b) => siteBox({ min: [b[0], b[2], b[4]], max: [b[1], b[3], b[5]] });
  const coldDuct = () => (VAR ? encSite(VAR.cold.body[0]) : null);
  // Stepped cylinders along the box width (site z) for a drawn part's radius profile (cabinet.js
  // profile: enclosure x with the radius there, about the axis at world y, z): a cylinder per
  // straight run, a cone in steps of `step` mm at the larger radius of each step.
  const profileCyls = (ref, step = 6) => {
    const it = boxItems().find((x) => x.ref === ref && x.profile);
    if (!it) throw new Error(`tower-sim: no profile for ${ref} in the cabinet layout`);
    const [cy, cz] = it.profile.c;
    const P = it.profile.r;
    const out = [];
    for (let i = 0; i + 1 < P.length; i++) {
      const [xa, ra] = P[i];
      const [xb, rb] = P[i + 1];
      const n = ra === rb ? 1 : Math.max(1, Math.ceil(Math.abs(xb - xa) / step));
      for (let k = 0; k < n; k++) {
        const at = (t) => [xa + (xb - xa) * t, ra + (rb - ra) * t];
        const [x0, r0] = at(k / n);
        const [x1, r1] = at((k + 1) / n);
        out.push({ cyl: { r: Math.max(r0, r1), a: toSite([x0, cy, cz]), b: toSite([x1, cy, cz]) } });
      }
    }
    return out;
  };
  // A cylinder along the box width (site z) from its site box.
  const siteCylZ = (b, grow) => ({ cyl: { r: Math.min(b[1] - b[0], b[3] - b[2]) / 2 + (grow || 0), a: [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4]], b: [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[5]] } });
  // A drawn hose (cabinet.js hoses): its centreline in the site frame, its bore and outer radius.
  const hoseOf = (ref) => {
    const it = boxItems().find((x) => x.ref === ref && x.hose);
    if (!it) throw new Error(`tower-sim: no hose ${ref} in the cabinet layout`);
    return { points: it.hose.points.map(toSite), rIn: it.hose.rIn, rOut: it.hose.rOut };
  };
  // Height of the conduit stub's axis: the drawn port, or the variant's flange.
  const conduitY = () => {
    if (!VAR) return S.ports.conduit.boxY;
    const cf = itemBox('conduit-flange');
    return (cf[2] + cf[3]) / 2;
  };
  const clipIn = (b) => {
    const c = b.map((v, k) => (k % 2 ? Math.min(v, boxIn[k]) : Math.max(v, boxIn[k])));
    return c[1] > c[0] && c[3] > c[2] && c[5] > c[4] ? c : null;
  };
  // Fans and the fan heater: blocks without heat exchange (their heat goes into the air they
  // move, as a link); the booster closes the end of its suction duct. The breathers in the
  // gland plate: cell patches.
  const FANS = ['GQ1', 'GQ4', 'GQ2', 'GQ3'];
  const LINKED = FANS.concat(['EB3', 'EC1']);
  // Drawn only: the booster filter and its funnel, the booster's port block with the fan (their
  // pressure drop belongs to the booster link, FILTER). The filter's end cap is printed
  // (PC/ABS FR).
  const DRAWN_ONLY = ['GQ1-filter', 'GQ1-funnel'];
  const OWN_MATERIAL = { 'GQ1-cassette': 'plastic', 'GQ1-cap': 'plastic' };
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
      const g3 = hasItem('GQ3') ? itemBox('GQ3') : null;
      // -GQ3 gets a cut-out only where it sits on the wall.
      const fanCut = g3 && g3[5] > z1 - deep ? [{ box: [g3[0] - 10, g3[1] + 10, g3[2] - 10, g3[3] + 10, z1 - deep, z1] }] : [];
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
      const prim = it.shape === 'cylinder' && it.axis === 'x' ? siteCylZ(b) : it.kind === 'plate' ? { box: b, grow: 'lo' } : { box: b };
      groups.get(id).prims.push(prim);
    });
    groups.forEach((g, id) => out.push({ paint: g.prims, material: g.material, label: id, part: id }));
    // Booster suction duct and riser (drawn, or the layout variant's).
    const d = coldDuct();
    const w = 2;
    out.push(...(VAR ? variantColdSteps(d, w) : drawnColdSteps()));
    if (retPath()) out.push(...returnSteps(w));
    const g = ['GQ1', 'GQ4'].filter(hasItem).map(itemBox);
    const fans = [
      ...(VAR
        ? [{ box: [Math.min(...g.map((b) => b[0]), d[0] - w - 1), Math.max(...g.map((b) => b[1]), d[1] + w + 1), Math.min(...g.map((b) => b[2]), d[2] - w - 1), Math.max(...g.map((b) => b[3]), d[3] + w + 1), B.z0 - 1, d[4]] }]
        : [{ box: [Math.min(...g.map((b) => b[0])), Math.max(...g.map((b) => b[1])), Math.min(...g.map((b) => b[2])), Math.max(...g.map((b) => b[3])), B.z0 - 1, itemBox('GQ1-funnel')[4]] }, ...profileCyls('GQ1-funnel'), siteCylZ(itemBox('GQ1-filter'))]),
      ...['GQ2', 'GQ3'].filter(hasItem).map((ref) => ({ box: itemBox(ref) })),
      { box: eb3Body() }
    ];
    out.push({ force: fans, material: 'port', label: 'Booster (closes the duct), box fans, heater -EB3' });
    // Baffle between the unit's cold outlet and its intake (printed).
    if ((!VAR || VAR.baffle) && hasItem('cold-baffle')) out.push({ paint: [{ box: itemBox('cold-baffle') }], material: 'plastic', label: 'Cold air baffle', part: 'box-cold-baffle' });
    // Deflector plates that lead the unit's cold air to the booster's filter.
    const vanes = VAR ? [] : boxItems().filter((x) => /^cold-deflector/.test(x.ref));
    if (vanes.length) out.push({ paint: vanes.map((x) => ({ box: siteBox(x.box) })), material: 'plastic', label: 'Cold air deflector', part: 'box-cold-deflector' });
    // Conduit stub inside the box: its air is the end of the conduit link.
    const cf = itemBox('conduit-flange');
    out.push({ force: [{ cyl: { r: (cf[1] - cf[0]) / 2, a: [0, conduitY(), B.z0 - 2], b: [0, conduitY(), cf[5]] } }], material: 'port', label: 'Conduit stub inside the box' });
    // Climate unit openings in the far wall (cabinet.js, from the unit's cut-out drawing).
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

  // The drawn cold path: the booster takes the box air through its cylindrical filter in the
  // funnel; the fan, the funnel and the filter are the booster's port block, the filter's mantle
  // its link face. Nothing to draw.
  function drawnColdSteps() {
    return [];
  }

  // A flex hose's wall (a pipe per straight segment, at least a cell thick on any grid, flat at
  // its ends) and its bore carved along the given centreline, which runs on into the fittings at
  // both ends.
  function hoseSteps(h, bore, label, part, airLabel) {
    const walls = [];
    for (let i = 0; i + 1 < h.points.length; i++) walls.push({ pipe: { rIn: h.rIn, rOut: h.rIn + 9, a: h.points[i], b: h.points[i + 1] } });
    return [
      { paint: walls, material: 'aluminium', label, part },
      { carve: [{ tube: { points: bore, r: h.rIn } }], label: airLabel }
    ];
  }

  // The variant's cold supply duct (with its riser when it has one), the filter cassette as a
  // solid printed body round the duct (the filter's drop is in the hose link).
  function variantColdSteps(d, w) {
    const inner = [d].concat(VAR.cold.body[3] ? [encSite(VAR.cold.body[3])] : []);
    return ductSteps(inner, encSite(VAR.cold.mouth.box), encSite(VAR.cold.body[2]), w, 'Cold supply duct, riser and filter cassette (2 mm, layout variant)');
  }

  // The tower return duct, drawn (ret-duct-foot over the conduit stub, ret-duct up the wall,
  // ret-duct-top along the top) or the variant's (ret.body: up the wall from the stub, then along
  // the top), as site boxes of its air: inner, its outlet at the unit intake and the box over the
  // stub. Its foot up to the stub's top is the conduit's port block; the link's air face sits on it.
  const retPath = () => {
    if (VAR) return VAR.ret ? { inner: VAR.ret.body.map(encSite), outlet: encSite(VAR.ret.outlet.box), foot: encSite(VAR.ret.body[0]), drawn: false } : null;
    // The flat duct of the 120 m3/h loop (46 mm across) is under ten cells wide on the study's
    // grids, too narrow to resolve: it is drawn solid and its air carried in the return link
    // (RET_DUCT), from the conduit stub to its head's mouth towards the unit.
    if (hasItem('ret-duct-up')) {
      const inner = ['ret-duct-foot', 'ret-duct-up', 'ret-duct-top'].map(itemBox);
      return { inner, outlet: inner[2], foot: inner[0], drawn: true, lumped: true };
    }
    if (!hasItem('ret-hose')) return null;
    const inner = ['ret-duct-foot', 'ret-duct-top'].map(itemBox);
    return { inner, outlet: inner[1], foot: inner[0], drawn: true, hose: hoseOf('ret-hose') };
  };
  const retFoot = () => {
    const u = retPath().foot;
    const cf = itemBox('conduit-flange');
    return [u[0], u[1], u[2], Math.min(u[3], cf[3]), u[4], u[5]];
  };
  function returnSteps(w) {
    const r = retPath();
    if (r.lumped) return [{ paint: r.inner.map((b) => ({ box: b })), material: 'plastic', label: 'Tower return duct in the box (flat print; its air in the return link)', part: 'box-return-duct' }];
    const steps = ductSteps(r.inner, r.outlet, null, w, `Tower return duct over the conduit stub, up the wall and along the top (2 mm, ${r.drawn ? 'drawn' : 'layout variant'})`, 'box-return-duct', 'Tower return duct air and its outlet at the unit intake');
    if (r.hose) {
      const f = r.inner[0];
      const t = r.inner[1];
      const a = r.hose.points[0];
      const e = r.hose.points[r.hose.points.length - 1];
      // The bore runs on from the hose's ends to the middle of the foot and of the head (a hose
      // that ends level runs on along its last leg to the head's centre).
      const level = Math.abs(e[1] - r.hose.points[r.hose.points.length - 2][1]) < 1;
      const end = level ? [(t[0] + t[1]) / 2, e[1], (t[4] + t[5]) / 2] : [e[0], (t[2] + t[3]) / 2, e[2]];
      const bore = [[a[0], (f[2] + f[3]) / 2, a[2]]].concat(r.hose.points, [end]);
      steps.push(...hoseSteps(r.hose, bore, 'Tower return hose (aluminium flex)', 'box-return-hose', 'Tower return hose bore'));
    }
    return steps.concat([{ force: [{ box: retFoot() }], material: 'port', label: 'Return duct foot over the conduit stub' }]);
  }

  // Plastic walls w thick (grown to a cell) round the boxes of one air channel (site frame),
  // carved out again inside any of them, and its mouth m (the unit side face, site z max)
  // carved through the wall; solid: a printed body round the channel, or null. The far end is
  // closed by the booster's port block.
  function ductSteps(inner, m, solid, w, label, part = 'box-cold-duct', airLabel = 'Cold supply duct air and its mouth at the unit outlet') {
    const walls = [];
    inner.forEach((b) => walls.push(
      { box: [b[0] - w, b[0], b[2] - w, b[3] + w, b[4] - w, b[5] + w], grow: 'lo' },
      { box: [b[1], b[1] + w, b[2] - w, b[3] + w, b[4] - w, b[5] + w], grow: 'hi' },
      { box: [b[0] - w, b[1] + w, b[2] - w, b[2], b[4] - w, b[5] + w], grow: 'lo' },
      { box: [b[0] - w, b[1] + w, b[3], b[3] + w, b[4] - w, b[5] + w], grow: 'hi' },
      { box: [b[0] - w, b[1] + w, b[2] - w, b[3] + w, b[4] - w, b[4]], grow: 'lo' },
      { box: [b[0] - w, b[1] + w, b[2] - w, b[3] + w, b[5], b[5] + w], grow: 'hi' }
    ));
    return [
      { paint: (solid ? [{ box: solid }] : []).concat(walls), material: 'plastic', label, part },
      { carve: inner.map((b) => ({ box: b })).concat([{ box: [m[0], m[1], m[2], m[3], m[5] - 1, m[5] + 12] }]), label: airLabel }
    ];
  }

  // What-if material of a part by its sim part id (sim-export --option partMaterial='{"poc-spacer":"stainless"}').
  const PART_MATERIAL = optJson(OPT.partMaterial);
  const part = (id, material, extra) => Object.assign({ part: id, material: PART_MATERIAL[(extra && extra.id) || id] || material }, extra || {});
  // Scanned optics for the voxels: the light copies, the scanned body back (fit.json) and the
  // split between the a9 III body and the teleconverter (the slices narrow from the body's
  // 115 x 85 mm to the converter's r 39 there).
  const SCAN = { stack: 'TOWER_OPTICS_SCAN/scan-camera-lens-light.glb', mirror: 'TOWER_OPTICS_SCAN/scan-mirror-light.glb', bodyY0: 490.6 + P.dz, lensY0: 578 + P.dz };
  const steps = [
    // Gap between the main tube and the skirt hanging over it (2.7 mm): still air.
    { paint: [ring(T.tubeR, T.skirtIn, y(T.skirtY0), y(T.floorTop - 8))], material: 'gap', label: 'Skirt gap, still air' },
    part('mi-base-plate', 'steel'),
    part('mi-base-ring', 'steel'),
    part('mi-main-tube', 'whiteSteel'),
    part('mi-motor-deck', 'steel'),
    part('mi-post', 'steel'),
    part('mi-gearbox', 'gearbox'),
    part('mi-motor', 'motor'),
    // the cable cassette round the gearbox (tower-loop.js) and the end stops and limit sensors
    // (tower-stops.js) in place of MI's limit sensors (user 2026-12-14); the cable band itself is
    // left out (a thin band of cables inside the tray)
    part('loop-tray', 'stainless'),
    part('loop-hub', 'stainless'),
    part('limit-cam-ring', 'stainless'),
    part('stop-dog', 'steel'),
    part('stop-block-plus', 'steel'),
    part('stop-block-minus', 'steel'),
    part('limit-sensor-plus', 'sensor'),
    part('limit-sensor-minus', 'sensor'),
    part('mi-tube-disc', 'steel'),
    part('mi-rot-tube', 'steel'),
    part('mi-camera-holder', 'steel'),
    part('mi-lens-support', 'steel'),
    part('mi-bearing', 'steel'),
    part('mi-housing', 'steel'),
    part('mi-inner-ring', 'steel'),
    part('mi-v-ring', 'epdm'),
    part('mi-floor-plate', 'steel'),
    part('mi-head-floor', 'steel'),
    part('mi-skirt', 'whiteSteel'),
    part('mi-head-tube', 'whiteSteel'),
    part('mi-roof', 'whiteSteel'),
    part('mi-rain-hood', 'whiteSteel'),
    ...(WIN ? [
      part('window-thermal-break', 'epdm'),
      part('window-block', 'aluminium'),
      part('window-clamp-frame', 'aluminium'),
      part('window-pane', 'glass')
    ] : [
      part('mi-window-frame', 'steel'),
      part('mi-window-seat', 'steel'),
      part('mi-pane', 'glass')
    ]),
    ...(FG ? [
      // Evolved supply riser and manifold (printed ASA): their walls; the air inside belongs to
      // the hose up to the manifold's top under the housing kidneys.
      { shell: ['TOWER_FITGEN/pieces/supply-air.glb', 'TOWER_FITGEN/xfer/xfer-air-stationary.glb'], part: 'piece-supply-y', id: 'fitgen-supply', label: 'Supply branches and manifold (printed pieces, 2 mm ASA)', material: 'plastic', wall: 2 },
      // The branch ends' air carried through the manifold's floor into its air, as the pieces cut
      // it (fittings/assemble.js): the two junctions at phi +-128 (the branches end at Y 800, the
      // manifold's air starts at 802).
      ...(FG ? [{ carve: [-1, 1].map((sd) => ({ cyl: { r: 9, a: [140 * Math.sin(sd * 128 * Math.PI / 180), y(794), 140 * Math.cos(sd * 128 * Math.PI / 180)], b: [140 * Math.sin(sd * 128 * Math.PI / 180), y(810), 140 * Math.cos(sd * 128 * Math.PI / 180)] } })), label: 'Supply branch ends into the manifold', zone: 'riser' }] : []),
      // The housing's two kidneys, the head floor's six and the head's ducts (gallery, pane nozzle,
      // camera branch: walls and air) as the feed block: its cells give their heat to the lumped
      // feed air; the slot and the camera branch's end are its outlets.
      // Kidneys measured from the MI model (r 139.5..162; housing 129.7..178 and 182..230.3,
      // head floor six of 48.3 deg from 29.7).
      { paint: [[129.7, 48.3], [182, 48.3]].map((ph) => ring(139.5, 162, y(838.7), y(872.7), { phi: ph })).concat([[29.7, 48.3], [79.7, 48.3], [129.7, 48.3], [182, 48.3], [232, 48.3], [282, 48.3]].map((ph) => ring(139.5, 162, y(872.7), y(881.7), { phi: ph }))), material: 'duct', label: 'Bearing housing and head floor kidneys (feed, lumped)', part: 'sim-feed-kidneys' },
      ...['head-gallery-1', 'head-gallery-2', 'head-gallery-3', 'head-camera-tube'].map((id) => part(`piece-${id}`, 'duct')),
      part('piece-head-gallery-2', 'duct', { model: 'TOWER_FITGEN/pieces/head-air.glb', id: 'piece-head-air', label: 'Head side supply air (feed, lumped)' }),
      // The air beyond the two outlets (their models reach a little past their end planes).
      ...(WIN ? [
        // The window block's inlet port, its plenum channel and the clamp frame's relieved
        // bottom bar up to the slot: part of the feed block.
        { paint: [{ box: [-75, 75, y(946.7), y(958.7), -187, -175] }, { box: [-97.5, 97.5, y(958.7), y(969.7), -186.5, -174.5] }, { box: [86.5, 97.5, y(958.7), y(1116.7), -186.5, -174.5] }, { box: [-97.5, -86.5, y(958.7), y(1116.7), -186.5, -174.5] }, { box: [-80, 80, y(958.7), y(976.7), -175.5, -168.5] }], material: 'duct', label: 'Window block plenum and slot (feed, lumped)', part: 'sim-feed-window' }
      ] : []),
      { carve: [{ box: [-slot.half, slot.half, slot.y1, slot.y1 + 10, slot.z0, slot.z1 + 2] }], label: 'Above the pane slot' },
      { carve: [{ cyl: { r: FG.head.camera.half + 4, a: camEnd(-12), b: camEnd(0) } }], label: 'Under the camera branch' }
    ] : [
      // Supply duct (printed ASA): its walls; the air inside belongs to the hose.
      part('fit-inline', 'plastic'),
      part('fit-y-branch', 'plastic'),
      // The ring channel, the housing's window-side kidney openings and the mirror line filled as
      // the feed block: its cells give their heat to the lumped feed air; the slot is a patch on
      // its top.
      { paint: [ring(T.ring.rIn, T.ring.rOut, y(T.ring.y0), y(T.ring.y1))], material: 'duct', label: 'Ring channel (feed, lumped)', part: 'fit-ring-channel' },
      { paint: [ring(T.housing.rIn, T.housing.rOut, y(T.housing.y0), y(T.housing.y1), { phi: T.housing.phi }), ring(T.housing.rIn, T.housing.rOut, y(T.housing.y0), y(T.housing.y1), { phi: [-180, T.housing.phi[1]] })], material: 'duct', label: 'Bearing housing kidney openings (feed, lumped)', part: 'sim-feed-housing' },
      part('fit-mirror-line', 'duct', { fill: { slices: 1 } }),
      part('fit-mirror-line-cap', 'plastic'),
      { paint: [{ box: [-slot.half, slot.half, slot.y0, slot.y1, slot.z0, slot.z1] }], material: 'duct', label: 'Mirror line outlet (feed block top, placeholder)', part: 'sim-feed-slot' },
    ]),
    part('mount3-mirror-mount', 'aluminium'),
    // Optics shroud round the light path (PPS print, tower-fit.js).
    part('optics-shroud', 'plastic'),
    // The optics are the scans (light copies; tower-poc.js, cad/TOWER_OPTICS_SCAN): the stack's
    // unscanned lens front and rear barrel would flood inside, every cross-section along the axis
    // is closed, so it is filled layer by layer. Camera below SCAN.lensY0 (the a9 III body), lens
    // above (1.4x teleconverter and the FE 600 mm F4 GM). They stand in the new camera holder
    // and lens support.
    part('scan-camera-lens', 'camera', { model: SCAN.stack, fill: { slices: 1 }, clip: [-1e4, 1e4, -1e4, SCAN.lensY0, -1e4, 1e4], id: 'scan-camera', label: 'Sony a9 III body (scan)' }),
    part('scan-camera-lens', 'lens', { model: SCAN.stack, fill: { slices: 1 }, clip: [-1e4, 1e4, SCAN.lensY0 + 0.01, 1e4, -1e4, 1e4], id: 'scan-lens', label: '1.4x teleconverter and FE 600 mm F4 GM (scan)' }),
    part('scan-mirror', 'mirror', { model: SCAN.mirror }),
    // Seals round the stubs in the main tube's openings (placeholders: the file has none).
    { paint: [
      { pipe: { rIn: sp.rOut, rOut: sp.hole + 1, a: [0, sp.y, T.boreR - 2], b: [0, sp.y, T.tubeR + 2] } },
      { pipe: { rIn: rp.rOut, rOut: rp.hole + 1, a: [0, rp.y, T.boreR - 2], b: [0, rp.y, T.tubeR + 2] } }
    ], material: 'epdm', label: 'Seals in the main tube openings (placeholder)', part: 'sim-port-seals' },
    // Baffle ring in the annulus (user 2026-12-14: the air swept through the tower; laser-cut
    // 1.5 mm stainless, on three brackets on the lining): the air over it passes the rotating
    // tube's window row round the a9 III (chain 440..550) and across the camera body to get under
    // it; a 4.5 mm running gap to the rotating tube.
    { paint: [ring(106, 156, y(BAFFLE.y0), y(BAFFLE.y1))], material: 'steel', label: 'Annulus baffle ring (1.5 mm stainless, placeholder)', part: 'annulus-baffle' },
    // The bulk spout's lower end as the feed block's outlet (its bottom faces, the transfer's
    // bypass).
    ...(FG ? [{ paint: [{ box: [-45, 45, y(BULK_MOUTH.y0), y(BULK_MOUTH.y1), 120, 150] }], material: 'duct', label: 'Bulk spout mouth (feed outlet into the annulus)', part: 'piece-supply-y' }] : []),
    // Tower lining, 19 mm rubber foam (tower-fit.js).
    part('fit-lining-tube', 'foam'),
    part('fit-lining-head', 'foam'),
    part('fit-lining-roof', 'foam'),
    // Stub insides: the hose stub's air belongs to the supply duct, the return stub's to the
    // annulus; their walls painted again round the carved air (at least a cell thick on any
    // grid), outside the bore.
    { carve: [{ cyl: { r: sp.rIn - 2, a: [0, sp.y, FG ? T.boreR : T.boreR - 6], b: [0, sp.y, sp.end] } }], label: 'Hose stub, inside', zone: 'riser' },
    { carve: [{ cyl: { r: rp.rIn - 2, a: [0, rp.y, T.boreR - 8], b: [0, rp.y, rp.end] } }], label: 'Return stub, inside' },
    { paint: [{ pipe: { rIn: sp.rIn - 2, rOut: sp.rOut + 1, a: [0, sp.y, T.boreR], b: [0, sp.y, sp.end] } }], material: 'plastic', label: 'Hose stub wall', part: 'fit-inline' },
    { paint: [{ pipe: { rIn: rp.rIn - 2, rOut: rp.rOut + 1, a: [0, rp.y, T.boreR], b: [0, rp.y, rp.end] } }], material: 'plastic', label: 'Return stub wall', part: 'piece-return-stub' },
    // In front of the pane under the rain hood: outside air, sheltered; with the recessed window
    // also the tunnel through the block's nose.
    { force: [{ box: [-T.paneHalf, T.paneHalf, y(T.paneY0), y(T.paneY1), T.hood.z0, T.paneOut] }], material: 'pocket', only: ['outside'] },
    ...(WIN ? [{ force: [{ box: [-79.5, 79.5, y(976.7 + 0.5), y(1136.7 - 0.5), -209.4, T.paneOut - 0.6] }], material: 'pocket' }] : []),
    // Beyond the stub ends: the hose and the conduit (port cells).
    { force: [{ cyl: { r: sp.rIn, a: [0, sp.y, sp.end], b: [0, sp.y, sp.end + 40] } }, { cyl: { r: rp.rIn, a: [0, rp.y, rp.end], b: [0, rp.y, rp.end + 40] } }], material: 'port', only: ['outside', 'air', 'plastic', 'steel'] },
    // Under the base plate: the ground at its own temperature, and the grouted gap under the
    // plate on its levelling nuts as the ground.
    { force: [{ box: [-235, 235, -12, S.anchor.tower.gap + 0.2, -235, 235] }], material: 'plinth' }
  ].concat(boxSteps());

  // Fluid zones by the cell centre; riser is the air connected to the hose stub (the supply
  // duct, closed off from the rest except through the lumped feed and leak).
  const zones = [
    { id: 'riser', title: 'Supply duct and ring channel', component: 'hose' },
    { id: 'box', title: 'Electrical box', test: (x, yy, z) => z > B.z0 - 60 },
    { id: 'head', title: 'Head', test: (x, yy) => yy > y(T.floorTop) - 8 },
    { id: 'tube', title: 'Rotating tube', test: (x, yy, z) => Math.hypot(x, z) < T.rotBore + 1 && yy >= y(T.discTop) },
    { id: 'motor', title: 'Motor space', test: (x, yy) => yy < y(T.deckTop) },
    { id: 'annulus', title: 'Annulus', test: () => true }
  ];

  // Patches. Ports: the stub end faces (+z) between the stub air and the port cells. Leak: the
  // top layer of the Y branch under the ring channel (the air that passes the housing's
  // openings and does not go up the mirror line leaves through the V-ring and the skirt gap;
  // its height for the stack pressure). Transfer: from the Y branch's air under its two outlets
  // to the top faces of the mirror line's outlet block. Faces: the ends of the links (the air faces against the booster, the
  // conduit stub in the box, the unit openings and the fans; the tower stubs), one cell deep.
  // Cells: the two breathers in the box bottom.
  // Take: the Y branch's air under its two outlets (both arcs of the box side).
  const take = FG ? [
    // The supply stub's bore (the whole loop's air, LOOP).
    { phi: [-15, 15], y0: sp.y - 55, y1: sp.y + 55, rIn: 160, rOut: 205 }
  ] : [
    { phi: [8, 52], y0: y(T.yTop) - 30, y1: y(T.yTop), rIn: 126, rOut: T.boreR },
    { phi: [-52, -8], y0: y(T.yTop) - 30, y1: y(T.yTop), rIn: 126, rOut: T.boreR }
  ];
  const DIR = { xMinus: 0, xPlus: 1, yMinus: 2, yPlus: 3, zMinus: 4, zPlus: 5 };
  function linkFaces() {
    const d = coldDuct();
    const cf = itemBox('conduit-flange');
    const slab = (b, axis, at, depth) => {
      const o = b.slice();
      o[2 * axis] = depth > 0 ? at : at + depth;
      o[2 * axis + 1] = depth > 0 ? at + depth : at;
      return { box: o };
    };
    const ret = itemBox('EC1-ret');
    const cold = itemBox('EC1-cold');
    const box = (group) => (spec, dir, title) => ({ air: spec, dir, title, group });
    const inBox = box('box');
    return {
      towerHose: { port: 'hose', title: 'hose stub of the tower' },
      towerConduit: { port: 'conduit', title: 'conduit stub of the tower' },
      boxHose: VAR
        ? inBox(slab(d, 2, d[4], 12), DIR.zMinus, 'booster intake (end of the suction duct)')
        : inBox(siteCylZ(itemBox('GQ1-filter'), 12), [DIR.xMinus, DIR.xPlus, DIR.yMinus, DIR.yPlus], 'booster intake (round the filter mantle)'),
      boxConduit: retPath() && retPath().lumped
        ? inBox(slab(retPath().outlet, 2, retPath().outlet[5], 12), DIR.zMinus, 'tower return duct head, its mouth towards the unit')
        : retPath()
        ? inBox(slab(retFoot(), 1, retFoot()[3], 12), DIR.yMinus, 'tower return duct over the conduit stub')
        : inBox({ cyl: { r: (cf[1] - cf[0]) / 2 - 3, a: [0, conduitY(), cf[5]], b: [0, conduitY(), cf[5] + 12] } }, DIR.zMinus, 'conduit stub in the box'),
      unitIn: inBox(slab(ret, 2, B.z1, -12), DIR.zPlus, 'climate unit intake'),
      unitOut: inBox(slab(cold, 2, B.z1, -12), DIR.zPlus, 'climate unit cold outlet'),
      ...(hasItem('GQ2') ? (() => {
        const g2 = itemBox('GQ2');
        return {
          gq2In: inBox(slab(g2, 1, g2[2], -12), DIR.yPlus, '-GQ2 intake'),
          gq2Out: inBox(slab(g2, 1, g2[3], 12), DIR.yMinus, '-GQ2 outlet')
        };
      })() : {}),
      // -GQ3 on its cradle off the wall: in at its face towards the box, out towards the far
      // wall, into the climate unit's intake 35 mm away.
      ...(hasItem('GQ3') ? (() => {
        const g3 = itemBox('GQ3');
        return {
          gq3In: inBox(slab(g3, 2, g3[4], -12), DIR.zPlus, '-GQ3 intake'),
          gq3Out: inBox(slab(g3, 2, g3[5], 12), DIR.zMinus, '-GQ3 outlet')
        };
      })() : {}),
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
      hose: { at: [0, sp.y, sp.end], r: sp.rIn, axis: 2, title: 'hose stub' },
      conduit: { at: [0, rp.y, rp.end], r: rp.rIn, axis: 2, title: 'conduit stub' }
    },
    faces: linkFaces(),
    cells: ventCells(),
    leak: FG
      ? { zone: 'riser', y0: y(816), y1: y(846), rIn: 136, rOut: 168, title: 'rotating joint (the gap between the housing and the head floor past the kidneys; the V-ring outside)' }
      : { zone: 'riser', y0: y(T.yTop) - 30, y1: y(T.yTop) + 1, rIn: 120, rOut: T.boreR + 2, title: 'rotating joint (past the bearing housing, the V-ring and down the skirt gap)' },
    transfer: {
      take, title: 'bearing housing kidney openings, head floor openings and mirror line',
      slot: { x0: -slot.half, x1: slot.half, y: slot.y1, z0: slot.z0, z1: slot.z1, axis: 1, dir: 1 },
      // The bulk spout's mouth blows down into the annulus under the stub (its block's bottom faces).
      ...(FG ? { bypass: { y: y(BULK_MOUTH.y0), rIn: 115, rOut: 155, phi: [-25, 50], face: 2 } } : {})
    }
  };

  // Contact resistances (m2K/W) between parts: the pane in an EPDM gasket on its seat plate and
  // in its frame (placeholders).
  // What-if contacts are added by sim-export --option contacts='[["mi-pane","mi-window-seat",0.001]]'.
  const contacts = (WIN ? [
    ['window-block', 'window-pane', 0.015],
    ['window-clamp-frame', 'window-pane', 0.015]
  ] : [
    ['mi-window-seat', 'mi-pane', 0.015],
    ['mi-window-frame', 'mi-pane', 0.015]
  ]).concat(OPT.contacts ? optJson(OPT.contacts) : []);

  // Grid: the tower and the box within their outer surfaces plus a margin; planes kept on cell
  // faces: the tower axis (x 0), the slot exit and the inner face of the pane.
  const grid = {
    min: [Math.min(-T.headR, -B.d / 2) - 30, -12, T.hood.z0 - 8],
    max: [Math.max(T.headR, B.d / 2) + 30, y(T.roofTop) + 6, B.z1 + 24],
    // With the recessed window the pane's inner face and the clamp bar's top sit 0.25 mm inside
    // their own cells (a face on a cell boundary is voxelised into the next cell, closing the
    // 7 mm slot).
    align: WIN ? [0, slot.y1 + 0.25, paneIn + 0.25] : [0, slot.y1, paneIn]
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
  const clearHalf = T.paneHalf - 4;
  const report = {
    parts: Object.assign({ camera: 'scan-camera', lens: 'scan-lens', motor: 'mi-motor', gearbox: 'mi-gearbox', mirror: 'scan-mirror', pane: WIN ? 'window-pane' : 'mi-pane', frame: WIN ? 'window-block' : 'mi-window-frame' }, boxIds),
    // Air temperature next to these parts: the camera body and the lens (the a9 III's 0 to 40 C
    // is its ambient), the motor, the box devices.
    airAround: Object.assign({ motor: 'mi-motor', camera: 'scan-camera', lens: 'scan-lens' }, boxIds),
    pane: { part: WIN ? 'window-pane' : 'mi-pane', inner: paneIn, outer: T.paneOut, clear: [clearHalf, S.lensHeight] },
    curtain: { x: clearHalf, z0: paneIn, depth: 20, ys: [S.lensHeight - clearHalf + 10, S.lensHeight, S.lensHeight + clearHalf - 10] }
  };

  // Planes of the review images (sim-export --png): through the axis with the window normal
  // (x 0), across it (z 0), parallel planes each way, through the box, and horizontal planes
  // through the stubs, the drive, the camera, the ducts, the housing, the head and the window.
  const slices = {
    x: [-150, -100, -50, 0, 50, 100, 150],
    z: [-205, -170, -150, -100, -50, 0, 50, 100, 150, 500, 700, 1000],
    y: [8, 60, 120, 160, 250, 330, 405, 460, 540, 600, 630, 650, 668, 700, 760, 818, 853, 900, 960]
  };

  // Runs: the four cases of stage 1 in the drawn arrangement (cold in at the top) with the
  // brush seal at the rotating joint, box and tower in one solve. Links: the climate unit
  // -EC1 (Seifert 570801201, OC 5708-230V, datasheet 2026-12-10: 165 m3/h on the box side in
  // the system, cooling 750 W at L35 L35 and 650 W at L35 L50, about 10 W more per K of its
  // intake from its performance graph, heater 400 W) as a fixed flow from its intake to its cold
  // outlet with a set-point controller (it cools above 25 C at its intake and heats below
  // 20 C: assumptions, the set points are open); the booster -GQ1 (Delta AFC0912D-AF00, user
  // 2026-11-23: 131 Pa shut-off, 174 m3/h free, a straight curve between them, 9 W into its
  // air) with the hose (K 2 for the fan exit into the stub, the S bends and the run); the
  // conduit with its cables (the stage 1 law); the box fans -GQ2 and -GQ3 (when drawn) at a fixed 40 m3/h
  // each; the cabinet heater -EB3 (STEGO CR 027: 35 m3/h free blowing, 475 W at +20 C) on its
  // own thermostat at 12 C at its intake (off at 12 C, full on at 5 C), a reserve below the
  // unit's 20 C. The two breathers
  // (STEGO DA 084, no flow published) pass together what a 400 mm2 orifice passes: 2.5 m3/h at
  // 5 Pa, as a straight law. The box loads are typical figures (kf2-board.json power_budget,
  // data.js); the tower loads are those of stage 1. Winter night variants: -EB3 held on at full
  // power, and the unit's heater failed with -EB3 on its thermostat.
  const SIGMA = 5.67e-8;
  const RHO = 1.16;
  const UNIT = { m3h: 165, setCool: 25, setHeat: 20, gain: 500, coolL35L35: 750, coolL35L50: 650, tiSlope: 0.013, heatW: 400 };
  // Booster -GQ1: one ebm-papst 4114 N/2H8PU (user 2026-12-14; the IP54 variant, the same curve). Its full-speed curve (data
  // sheet: 1250 Pa shut-off, about 560 Pa at 220 m3/h before its stall dip) as a straight line,
  // 3.12 Pa per m3/h, scaled by the fan laws to the speed s (option boosterSpeed, default 0.72:
  // about 120 m3/h through the loop); its 120 W at full speed as s^3, all into the air.
  const BOOST_S = OPT.boosterSpeed !== undefined ? Number(OPT.boosterSpeed) : 0.72;
  const BOOSTER = { p0: 1250 * BOOST_S * BOOST_S, qFreeM3h: 1250 * BOOST_S / 3.12, heatW: 120 * BOOST_S ** 3 };
  // Cylindrical filter at the booster intake (Philips FY0611/30, D166 x 154 mm, 0.08 m2 of
  // mantle, 0.12 m/s at 34 m3/h): pleated HEPA-type media with a pre-filter, its drop about
  // proportional to the flow; 30 Pa at 34 m3/h estimated (not published, to measure).
  const FILTER = { dpPa: OPT.filterDp !== undefined ? Number(OPT.filterDp) : 30, atM3h: 34 };
  // -EB3 thermostat: off at the dial value, on again 7 K lower (its switching difference): a
  // proportional band of 7 K below 12 C, full power at 5 C.
  const EB3 = { m3h: 35, setHeat: 12, gain: 475 / 7, heatW: 475 };
  const HOSE = { K: 2.0, ua: 0.1 };
  // The return between the tower and the box: a DN 100 hose, air only, insulated like the supply
  // (13 mm tube); rising from the motor space to the box, about 1 m with its two bends (K 2.5,
  // corrugated f 0.05).
  const CONDUIT = { ua: 0.1, K: 2.5, f: 0.05, L: 1.0 };
  // The box's flat return duct (cabinet.js RET: air 42 x 139 mm, about 0.45 m from the stub up to
  // the head's mouth): the turn out of the foot, the turn and the exit at the head (K 2.7) and
  // smooth walls (f 0.03 on its hydraulic diameter).
  const RET_DUCT = { a: 0.042 * 0.139, dh: 4 * 0.042 * 0.139 / (2 * (0.042 + 0.139)), K: 2.7, f: 0.03, L: 0.45 };
  const BOX_FANS = { m3h: 40, heatW: 2.5 };
  const BREATHER = { C: 2.5 / 3600 / 5 };
  const BOX_LOADS = { KF5: 30, KF1: 15, KF2: 5.4, TF1: 10, TB1: 7, TB2: 3.5, TA1: 8, QA1: 2.2, PG1: 1, RF1: 0.5, FB1: 1.5 };
  // One run of the study from a case in the form of tower-network.js CASES (tAmb, rh, wind, sky,
  // ground, plinth, sun { dni, elev, diffuse, window, dir? }, tSupply, dpIn); the sun's direction
  // is the case's (from its environment, site-climate.js), else straight in front of the window
  // at its elevation.
  function runOf(c, id, title) {
    const N = Wiring.towerNetwork;
    const hyd = Object.assign({}, N.HYD, { gapH: 0.3 });
    const curve = (f, lo, hi, count) => Array.from({ length: count }, (_, i) => {
      const x = lo * Math.pow(hi / lo, i / (count - 1));
      return [x, f(x)];
    });
    const hoseA = Math.PI * (S.ports.hose.id / 2000) ** 2;
    const hoseR2 = 0.5 * RHO * HOSE.K / (hoseA * hoseA);
    const retD = S.ports.conduit.id / 1000;
    const ductR2 = retPath() && retPath().lumped ? 0.5 * RHO * (RET_DUCT.K + RET_DUCT.f * RET_DUCT.L / RET_DUCT.dh) / RET_DUCT.a ** 2 : 0;
    const conduitR2 = 0.5 * RHO * (CONDUIT.K + CONDUIT.f * CONDUIT.L / retD) / (Math.PI * retD * retD / 4) ** 2 + ductR2;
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
      case: c.id, arrangement: 'new-tower', joint: 'v-ring', coupled: true,
      ambient: { T: c.tAmb, rh: c.rh, wind: c.wind, ho: 5.7 + 3.8 * c.wind, hr: 4 * 0.9 * SIGMA * tK * tK * tK, sky: c.tAmb + c.sky, ground: c.ground, plinth: c.plinth, alpha: 0.35 },
      sun: sun ? {
        dir: sun.dir || [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], dni: sun.dni, diffuse: sun.diffuse,
        horiz, diffVert: 0.5 * sun.diffuse + 0.5 * 0.2 * horiz, ground: 0.5 * 0.2 * horiz, window: sun.window, paneAbs: 0.06, paneTrans: 0.85
      } : null,
      pocket: { hFactor: 0.7 },
      // The solver's reference flow (it bounds the lumped transfer at twice it): the loop's design flow.
      supply: { T: c.tSupply, m3h: FG ? LOOP.q : N.FLOW.m3h },
      leak: { curve: curve((p) => N.leakFlow(p, hyd), 0.01, 3000, 64), gapH: hyd.gapH },
      transfer: { dir: 1, R2: feedR2, Rch: feedRch, slotArea: slot.area, slotShare: FG ? (LOOP.curtain - LOOP.camera) / LOOP.q : 1 },
      links: [
        // The filter as the link's linear term, beside the solver's small default one.
        { name: 'hose', a: 'boxHose', b: 'towerHose', mode: 'law', R2: hoseR2, R1: FILTER.dpPa / (FILTER.atM3h / 3600) + hoseR2 * 0.02 * 0.01, fan: { p0: BOOSTER.p0, qFreeM3h: BOOSTER.qFreeM3h }, ua: HOSE.ua, heatW: BOOSTER.heatW },
        { name: 'conduit', a: 'towerConduit', b: 'boxConduit', mode: 'law', R2: conduitR2, ua: CONDUIT.ua },
        { name: 'climate unit', a: 'unitIn', b: 'unitOut', mode: 'unit', m3h: UNIT.m3h, unit: UNIT },
        ...(present.has('GQ2') ? [fan('-GQ2', 'gq2In', 'gq2Out')] : []),
        ...(present.has('GQ3') ? [fan('-GQ3', 'gq3In', 'gq3Out')] : []),
        heater(EB3.setHeat)
      ],
      vents: [{ name: 'breather 1', cells: 'vent', C: BREATHER.C / 2 }, { name: 'breather 2', cells: 'vent2', C: BREATHER.C / 2 }],
      // The tower's TB3 is not fitted to the new tower yet: its 1.5 W are left out.
      loads: Object.assign({ 'mi-motor': N.LOADS.motor, 'scan-camera': N.LOADS.camera }, boxLoads),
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
      return Object.assign(runOf(withDir(c, env), `${c.id}.coupled`, `${c.title}; box and the new tower on the ground`), env ? { env, site: Wiring.siteClimate.siteKey(env) } : {});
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
      probe: around.motor, ntc: pt.ntcGlass && pt.ntcGlass.mean,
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
      + `air at the motor ${f1(d.probe)} C (${f0(rhAt(d.probe, d.dewIn))} % RH at the loop dew point)${s.converged ? '' : '; NOT converged'}.`;
    return { group: c ? c.title.split(':')[0] : 'On demand', label: c ? `box and the new tower${run.variant ? `; ${run.variant}` : ''}` : run.title.replace(/^On demand: /, ''), line, compare: digest(s) };
  }
  function index(items, validation, summaries) {
    const notes = [
      'Native 3D solver (tools/sim/): steady incompressible flow with Boussinesq buoyancy on a voxel grid of the new tower (MI 24678 second iteration, on its levelling nuts, with the loop sized for 120 m3/h: the DN 125 supply stub, the curtain branches, the bulk spout into the annulus and the annulus baffle, the DN 100 return stub straight out of the motor space) and the electrical box beside it, conjugate heat transfer through tubes, glass, box walls, mounting plate and every part (the tower lined with 19 mm rubber foam), Chen-Xu zero-equation turbulence with a log-law wall shear, wall films from the natural/forced correlations of the cabinet CFD, long-wave exchange inside each zone, outer faces with wind, sky, ground and sun as in stage 1 (box walls under the sun shield and behind the unit shaded). Same cases as stage 1.',
      `Lumped: the climate unit (Seifert 570801201: its intake and cold outlet in the box wall, ${UNIT.m3h} m3/h, cooling above ${UNIT.setCool} C at the intake and heating below ${UNIT.setHeat} C, data sheet capacities), the booster -GQ1 with its cylindrical filter and the hose (ebm-papst 4114 N/2H8PU at ${Math.round(BOOST_S * 100)} % speed: ${Math.round(BOOSTER.p0)} Pa shut-off, ${Math.round(BOOSTER.qFreeM3h)} m3/h free; the filter ${FILTER.dpPa} Pa at ${FILTER.atM3h} m3/h, estimated), the DN 100 return hose and the box's flat return duct, ${['GQ2', 'GQ3'].some(hasItem) ? 'the box fans (40 m3/h each), ' : ''}the heater -EB3 (${EB3.heatW} W, ${EB3.m3h} m3/h, thermostat ${EB3.setHeat} C), the two breathers (together 2.5 m3/h at 5 Pa), the rotating joint (V-ring, taken as the earlier brush seal law) and the feed from the ring channel through the bearing housing and the head floor into the mirror line (${Math.round(feedR2 * (40 / 3600) ** 2)} Pa at 40 m3/h, from the opening areas; placeholder); the box parts are blocks from the 3D cabinet layout with typical loads, the box lined with foam as drawn (20 mm, 10 mm behind the plate); the booster takes the box air through its filter; the tower return comes in through the foot, an aluminium flex hose and the head under the box top; the hose and the conduit insulated outside.`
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

  // The box alone for a list of layout items (tools/boxtune: the drawn box with a design's return
  // hose and deflectors in it, the tower lumped): its steps, its link faces and the breathers'
  // cells, built from those items in place of the drawn ones.
  function boxOnly(items) {
    const keep = layoutItems;
    layoutItems = items;
    try {
      const faces = linkFaces();
      delete faces.towerHose;
      delete faces.towerConduit;
      return { steps: boxSteps(), faces, cells: ventCells(), boxIn: boxIn.slice() };
    } finally {
      layoutItems = keep;
    }
  }

  return { materials, envelope, steps, zones, patches, contacts, grid, report, slices, runs, runForEnv, describe, index, boxOnly, lensY: S.lensHeight };
})();
