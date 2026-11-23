window.Wiring = window.Wiring || {};

// Air arrangement study, stage 2: what the 3D flow and heat solver (tools/sim/) gets from the
// tower drawing. tools/sim-export.js voxelizes the site parts listed here with their material,
// adds the pieces the drawing leaves open (marked placeholder, listed in DECISIONS.md
// `site-sim-*`), and writes the four design cases of stage 1 (tower-network.js) for both
// arrangements. Node only: the page does not load this file. Site frame of site.js (mm).
//   envelope   prims whose inside is air until a part is painted over it
//   materials  { id: { k W/mK, eps (long-wave, inside faces), kind: 'solid' | 'outside', exposure } }
//   steps      in order: { part } a site part with its material, { paint } extra solids,
//              { carve } air, { outside } outside cells that replace air only, { force } cells
//              of any kind set to an outside kind; a step with grow keeps one side of a thin
//              wall in place (lo / hi: the wall grows towards lower / higher values)
//   zones      fluid zones (first match), also the radiation enclosures
//   patches    ports, the rotating-joint leak, the transfer to the air-curtain slot
Wiring.siteSim = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const S = Wiring.site;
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
    platform: { k: 160, eps: 0.3 }
  };

  const ring = (rIn, rOut, y0, y1, extra) => ({ ring: Object.assign({ rIn, rOut, y0, y1 }, extra || {}) });

  // Interior of the outer skin: base tube, shell tube, head tube (cut at the roof).
  const envelope = [
    ring(0, P.base.rOut, P.plinth.top, P.base.y1),
    ring(0, P.shellTube.rOut, P.shellTube.y0, P.shellTube.y1),
    ring(0, H.rOut, H.skirtY0, H.tubeTop, { slope: roof })
  ];

  const part = (id, material, extra) => Object.assign({ part: id, material }, extra || {});
  // Side wall of the riser at its arc edge phi, 2 mm thick on the inside of the arc; local +x
  // is towards larger phi, so the wall grows outwards (away from the riser air).
  const riserWall = (phi) => (phi < 0
    ? { box: [0, 2, R.y0, R.y1, R.rIn, R.rOut], rotY: phi, grow: 'lo' }
    : { box: [-2, 0, R.y0, R.y1, R.rIn, R.rOut], rotY: phi, grow: 'hi' });

  const steps = [
    part('tower-floor', 'foam'),
    part('tower-base-lining', 'foam'),
    part('tower-shell-lining', 'foam'),
    part('tower-base-tube', 'aluminium'),
    part('tower-shell-tube', 'aluminium'),
    // Fit of the screwed overlap between the base and the shell tube: the EPDM band.
    { paint: [ring(P.base.rOut, P.shellTube.rIn, P.shellTube.y0, P.base.y1)], material: 'epdm', label: 'EPDM band in the tube overlap' },
    part('tower-joints', 'steel'),
    part('tower-closed-sensor', 'sensor'),
    part('tower-top-cap', 'cap'),
    part('tower-bottom-deck', 'aluminium'),
    part('tower-top-deck', 'aluminium'),
    part('tower-posts', 'aluminium'),
    // Return-air holes of the bottom deck (not drawn; placeholder): 4 x D46 on r 135, between
    // the posts and away from the riser.
    { carve: [60, 120, 240, 300].map((phi) => {
      const [x, z] = P.at(135, phi);
      return { cyl: { r: 23, a: [x, D.bottomY - 1, z], b: [x, D.bottomY + D.t + 1, z] } };
    }), label: 'Bottom deck return-air holes (placeholder)' },
    // Supply riser: the drawing gives its outside; air inside, 2 mm plastic walls (placeholder).
    { carve: [ring(R.rIn, R.rOut, R.y0, R.y1, { phi: [-R.half, 2 * R.half] })], label: 'Supply riser, inside' },
    { paint: [
      Object.assign(ring(R.rIn, R.rIn + 2, R.y0, R.y1, { phi: [-R.half, 2 * R.half] }), { grow: 'lo' }),
      Object.assign(ring(R.rOut - 2, R.rOut, R.y0, R.y1, { phi: [-R.half, 2 * R.half] }), { grow: 'hi' }),
      Object.assign(ring(R.rIn, R.rOut, R.y0, R.y0 + 2, { phi: [-R.half, 2 * R.half] }), { grow: 'lo' }),
      riserWall(-R.half), riserWall(R.half)
    ], material: 'plastic', label: 'Supply riser walls (2 mm plastic, placeholder)', part: 'tower-supply-riser' },
    // Skirt gap between the shell tube and the head tube, and the rotating-joint gap between
    // the top cap and the head floor: still air (the leak through them is a lumped patch).
    { paint: [ring(P.shellTube.rOut, H.rIn, H.skirtY0, P.shellTube.y1)], material: 'gap', label: 'Skirt gap, still air' },
    { paint: [ring(C.rIn - 4, H.rIn, C.y1, H.floorY)], material: 'cap', label: 'Rotating joint gap, closed (lumped leak)' },
    part('head-floor', 'aluminium'),
    // Head floor on the PoC platform: the 3 mm between the platform and the floor ring closed.
    { paint: [ring(P.posts.r - 12, H.floorRin + 2, H.floorY, H.floorY + H.floorT)], material: 'aluminium', label: 'Head floor to platform joint' },
    part('head-lining', 'foam'),
    part('head-tube', 'aluminium'),
    part('head-lid', 'aluminium'),
    part('head-sensor-band', 'steel'),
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
      { box: [-FD.rise.half, FD.rise.half, ringTop, frameBottom, -FD.ring.rIn - 22, FD.rise.z1] },
      { box: [-FD.rise.half, FD.rise.half, frameBottom, nozzle.y0, FD.rise.z0, FD.rise.z1] },
      { box: [-nozzle.half, nozzle.half, nozzle.y0, nozzle.y1, paneIn + 1, FD.rise.z1] }
    ], material: 'duct', label: 'Air-curtain feed (ring plenum, riser box, nozzle)', part: 'head-nozzle' },
    part('head-bond-braids', 'copper'),
    part('head-ntc-glass', 'sensor'),
    part('tower-tube-metal', 'aluminium'),
    // Openings of the rotating tube near its base (not drawn; placeholder): 4 windows 60 x 50 mm.
    { carve: [45, 135, 225, 315].map((phi) => ({ box: [-30, 30, U.y0 + U.base + 6, U.y0 + U.base + 56, U.rOut - 12, U.rOut + 8], rotY: phi })), label: 'Tube wall windows (placeholder)' },
    part('tower-port-stubs', 'aluminium'),
    part('tower-cables', 'cable'),
    part('tower-cable-loop', 'cable'),
    part('tower-limit-switches', 'plastic'),
    part('tower-limit-cam', 'plastic'),
    part('tower-tb3', 'electronics'),
    part('tower-bond-braids', 'copper'),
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
    part('poc-spacer', 'printed'),
    part('poc-camera', 'camera'),
    part('poc-lens', 'lens'),
    part('poc-bearing-housing', 'steel'),
    part('poc-platform', 'platform'),
    part('poc-mirror-mount', 'printed'),
    part('poc-mirror', 'mirror'),
    // Port stubs: air from the riser (supply) and the motor space (return) to the tube skin.
    { carve: [{ cyl: { r: sp.rIn, a: [0, sp.y, R.rIn + 4], b: [0, sp.y, P.base.rOut] } }], label: 'Hose stub, inside', zone: 'riser' },
    { carve: [{ cyl: { r: rp.rIn, a: [0, rp.y, P.shell.rIn - 4], b: [0, rp.y, P.base.rOut] } }], label: 'Conduit stub, inside' },
    // Window pocket: outside air, sheltered, from the tube skin back to the pane.
    { outside: [{ box: [-W.pocketHalf, W.pocketHalf, W.yc - W.pocketHalf, W.yc + W.pocketHalf, -H.rOut - 4, W.frameZ0] }, { box: [-W.clearHalf, W.clearHalf, W.yc - W.clearHalf, W.yc + W.clearHalf, W.frameZ0 - 1, W.paneZ] }], material: 'pocket' },
    // Beyond the stub ends: the hose and the conduit (port cells).
    { force: [{ cyl: { r: sp.rIn, a: [0, sp.y, P.base.rOut], b: [0, sp.y, P.base.rOut + 40] } }, { cyl: { r: rp.rIn, a: [0, rp.y, P.base.rOut], b: [0, rp.y, P.base.rOut + 40] } }], material: 'port', only: ['outside', 'air', 'aluminium'] },
    // Under the floor: the plinth at its own temperature.
    { force: [ring(0, P.base.rOut + 2, -10, P.plinth.top + 0.2)], material: 'plinth' }
  ];

  // Fluid zones by the cell centre; riser is the air connected to the hose stub (the supply
  // branch, closed off from the rest except through the lumped transfer and leak).
  const zones = [
    { id: 'riser', title: 'Supply riser and channel', component: 'hose' },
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
  // (towerNetwork.feed).
  const take = { phi: [-R.half, R.half], y0: C.chBottom - 2, y1: H.floorY, rIn: C.chIn - 6, rOut: C.chOut + 6 };
  const patches = {
    ports: {
      hose: { at: [0, sp.y, P.base.rOut], r: sp.rIn, axis: 2, title: 'hose stub' },
      conduit: { at: [0, rp.y, P.base.rOut], r: rp.rIn, axis: 2, title: 'conduit stub' }
    },
    leak: { zone: 'riser', y0: C.chBottom, y1: H.floorY, rIn: C.chIn - 6, rOut: C.chOut + 6, title: 'rotating joint (top cap to head floor, then down the skirt gap)' },
    transfer: {
      take, title: 'head floor arc slot, ring plenum, riser box, nozzle and bypass',
      slot: { x0: -nozzle.half, x1: nozzle.half, y: nozzle.y1, z0: paneIn, z1: paneIn + FD.slotT, axis: 1, dir: 1 },
      bypass: { phi: FD.bypass.phi, y: ringTop, rIn: FD.ring.rIn, rOut: FD.ring.rOut }
    }
  };

  // Contact resistances (m2K/W) between parts: the window frame sits on a thermal break in the
  // pocket and the head tube, the pane in an EPDM gasket in its seat (placeholders).
  const contacts = [
    ['head-window-frame', 'head-window-pocket', 0.01],
    ['head-window-frame', 'head-tube', 0.01],
    ['head-window-frame', 'head-window-pane', 0.015]
  ];


  // Grid: the tower within its outer surface plus a margin; planes kept on cell faces: the
  // tower axis (x 0), the inner face of the pane and the slot exit.
  const grid = {
    min: [-lidR - 6, P.plinth.top - 12, -lidR - 6],
    max: [lidR + 6, H.top + 6, lidR + 6],
    align: [0, nozzle.y1, paneIn]
  };

  // What the summary reports: parts by id, the pane faces, the curtain lines.
  const report = {
    parts: { camera: 'poc-camera', lens: 'poc-lens', motor: 'poc-motor-a6m60', gearbox: 'poc-zxs20-simplified', tb3: 'tower-tb3', mirror: 'poc-mirror', pane: 'head-window-pane', frame: 'head-window-frame', ntcGlass: 'head-ntc-glass', trhMotor: 'tower-trh-motor' },
    // Air temperature next to these parts: the loop T/RH probe in the motor space.
    airAround: { trhMotor: 'tower-trh-motor' },
    pane: { part: 'head-window-pane', inner: paneIn, outer: W.paneZ, clear: [W.clearHalf, W.yc] },
    curtain: { x: W.clearHalf, z0: paneIn, depth: 20, ys: [W.yc - W.clearHalf + 10, W.yc, W.yc + W.clearHalf - 10] }
  };

  // Slices written for the page: the plane through the axis with the window normal (x 0), the
  // plane across it (z 0), a few parallel planes each way, and horizontal planes through the
  // camera, the lens and the window.
  const slices = {
    x: [-150, -100, -50, 0, 50, 100, 150],
    z: [-178, -150, -100, -50, 0, 50, 100, 150],
    y: [180, 250, 340, 450, 495, 600, 700, 800, 870, 920, 1000, 1050, 1095, 1150, 1200]
  };

  // Runs of the study: the four cases of stage 1 for both arrangements with the brush seal at
  // the rotating joint, and the drawn arrangement with the open joint in the summer peak and
  // the winter night. Outside conditions, loads and flow are those of tower-network.js.
  const SIGMA = 5.67e-8;
  const OPEN_JOINT = ['summer-peak', 'winter-night'];
  function runs() {
    const N = Wiring.towerNetwork;
    const feed = N.feed();
    const list = [];
    const curve = (f, lo, hi, count) => Array.from({ length: count }, (_, i) => {
      const x = lo * Math.pow(hi / lo, i / (count - 1));
      return [x, f(x)];
    });
    N.CASES.forEach((c) => {
      N.ARRANGEMENTS.forEach((arr) => {
        ['sealed', 'open'].forEach((joint) => {
          if (joint === 'open' && (arr.id !== 'top-down' || !OPEN_JOINT.includes(c.id))) return;
          const hyd = Object.assign({}, N.HYD, joint === 'sealed' ? { gapH: 0.3 } : {});
          const tK = c.tAmb + 273.15;
          const sun = c.sun;
          const el = sun ? sun.elev * Math.PI / 180 : 0;
          const az = 180 * Math.PI / 180;
          const horiz = sun ? sun.dni * Math.sin(el) + sun.diffuse : 0;
          list.push({
            id: `${c.id}.${arr.id}.${joint}`,
            title: `${c.title}; ${arr.title}; joint ${joint === 'sealed' ? 'with the brush seal' : 'open'}`,
            case: c.id, arrangement: arr.id, joint,
            ambient: { T: c.tAmb, rh: c.rh, wind: c.wind, ho: 5.7 + 3.8 * c.wind, hr: 4 * 0.9 * SIGMA * tK * tK * tK, sky: c.tAmb + c.sky, ground: c.ground, plinth: c.plinth, alpha: 0.35 },
            sun: sun ? {
              dir: [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], dni: sun.dni, diffuse: sun.diffuse,
              horiz, diffVert: 0.5 * sun.diffuse + 0.5 * 0.2 * horiz, ground: 0.5 * 0.2 * horiz, window: sun.window, paneAbs: 0.06, paneTrans: 0.85
            } : null,
            pocket: { hFactor: 0.7 },
            supply: { port: arr.id === 'top-down' ? 'hose' : 'conduit', T: c.tSupply, m3h: N.FLOW.m3h },
            outlet: { port: arr.id === 'top-down' ? 'conduit' : 'hose', curve: curve((p) => N.returnFlow(p, hyd), 0.01, 3000, 64) },
            leak: { curve: curve((p) => N.leakFlow(p, hyd), 0.01, 3000, 64), gapH: hyd.gapH },
            transfer: { dir: arr.id === 'top-down' ? 1 : -1, R2: feed.R, slotArea: feed.areas.slot, slotShare: feed.share },
            loads: { 'poc-motor-a6m60': N.LOADS.motor, 'poc-camera': N.LOADS.camera, 'tower-tb3': N.LOADS.tb3, 'head-ptc-heater': 0 },
            dew: { in: c.dpIn, out: N.dewPoint(c.tAmb, c.rh) }
          });
        });
      });
    });
    // Sensitivity of the camera to its load: the camera on the MVP streams more than the PoC
    // camera (8 W instead of 5 W), summer peak, drawn arrangement, sealed joint.
    const base = list.find((r) => r.id === 'summer-peak.top-down.sealed');
    if (base) {
      list.push(Object.assign({}, base, {
        id: 'summer-peak.top-down.sealed.camera-8w',
        title: `${base.title}; camera 8 W`,
        variant: 'camera 8 W',
        loads: Object.assign({}, base.loads, { 'poc-camera': 8 })
      }));
    }
    return list;
  }

  // Texts of the results for the page (tools/sim-run.js collect): per run a short line and the
  // comparison with stage 1, which is run here for the same case and arrangement with its own
  // leak (seal or open gap) and with the leak share the 3D run found.
  const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');
  const f0 = (v) => (Number.isFinite(v) ? String(Math.round(v)) : '-');
  const sign = (v) => (v >= 0 ? `+${f1(v)}` : f1(v));
  const rhAt = (t, dp) => 100 * Math.exp((17.62 * dp) / (243.12 + dp) - (17.62 * t) / (243.12 + t));
  function stage1(run, leakShare) {
    const N = Wiring.towerNetwork;
    const c = N.CASES.find((x) => x.id === run.case);
    const arr = N.ARRANGEMENTS.find((x) => x.id === run.arrangement);
    const opts = Object.assign(run.joint === 'sealed' ? { seal: true } : {}, { camera: run.loads['poc-camera'] });
    const pick = (r) => ({ head: r.T.head, tube: r.T.tube, annulus: r.T.annulus, motorAir: r.T.motor, riser: r.T.riser, camera: r.T.camera, motor: r.T.motorBody, paneIn: r.T.glassIn, paneOut: r.T.glassOut, leak: r.leak });
    const own = N.run(c, arr, opts);
    const same = N.run(c, arr, Object.assign({}, opts, { leak: leakShare }));
    return { own: Object.assign(pick(own), { leak: own.leak !== undefined ? own.leak : N.pressure(N.FLOW.m3h, run.joint === 'sealed' ? { gapH: 0.3 } : null).leak }), same: Object.assign(pick(same), { leak: leakShare }) };
  }
  function describe(run, s) {
    const N = Wiring.towerNetwork;
    const c = N.CASES.find((x) => x.id === run.case);
    const arr = N.ARRANGEMENTS.find((x) => x.id === run.arrangement);
    const z = s.zones || {};
    const pt = s.parts || {};
    const pane = s.pane || {};
    const fl = s.flow || {};
    const mid = (s.curtain || [])[1] || {};
    const probe = (s.airAround || {}).trhMotor;
    const ntc = pt.ntcGlass ? pt.ntcGlass.mean : NaN;
    const s1 = stage1(run, fl.leakShare);
    const st2 = { head: z.head && z.head.mean, tube: z.tube && z.tube.mean, annulus: z.annulus && z.annulus.mean, motorAir: z.motor && z.motor.mean, riser: z.riser && z.riser.mean, camera: pt.camera && pt.camera.mean, motor: pt.motor && pt.motor.mean, paneIn: pane.innerMean, paneOut: pane.outerMean, leak: fl.leakShare };
    const curtain = run.arrangement === 'top-down'
      ? `curtain ${f1(fl.curtainM3h)} m3/h out of the slot at ${f1(fl.slotVelocity)} m/s (bypass ${f1(fl.bypassM3h)} m3/h); within 20 mm of the pane at mid-height ${f1(mid.netM3h)} m3/h rise (slot air and the head air it takes along)`
      : `no curtain: ${f1(-fl.transferM3h)} m3/h leave the head through the slot and the bypass into the channel; air rising within 20 mm of the pane at mid-height ${f1(mid.upM3h)} m3/h`;
    const line = `pane inside ${f1(pane.innerMean)} C (coldest ${f1(pane.innerMin)}, ${sign(pane.innerMargin)} K over the loop dew point ${f1(pane.dewIn)}), outside ${f1(pane.outerMean)} C (${sign(pane.outerMargin)} K over the outside dew point ${f1(pane.dewOut)}); `
      + `camera ${f1(st2.camera)} C, motor ${f1(st2.motor)} C, head air ${f1(st2.head)} C, tube air ${f1(st2.tube)} C; leak ${f0(100 * fl.leakShare)} % of ${f0(fl.supplyM3h)} m3/h, channel at ${f0(fl.channelPa)} Pa; ${curtain}; `
      + `T/RH probe in the motor space ${f1(probe)} C, ${f0(rhAt(probe, pane.dewIn))} % RH at the loop dew point, pane NTC ${f1(ntc)} C (${sign(ntc - pane.dewIn)} K over it)`
      + `${s.converged ? '' : '; NOT converged'}; stage 1 ${run.joint === 'sealed' ? 'with the seal' : 'open'}: pane inside ${f1(s1.own.paneIn)} C, camera ${f1(s1.own.camera)} C, motor ${f1(s1.own.motor)} C.`;
    return {
      group: c.title.split(':')[0],
      label: `${arr.id === 'top-down' ? 'cold in at the top' : 'cold in at the bottom'}, joint ${run.joint === 'sealed' ? 'with brush seal' : 'open'}${run.variant ? `, ${run.variant}` : ''}`,
      line,
      compare: { stage2: st2, stage1: s1.own, stage1SameLeak: s1.same }
    };
  }
  function index(items, validation, summaries) {
    const notes = [
      'Native 3D solver (tools/sim/): steady incompressible flow with Boussinesq buoyancy on a voxel grid of the drawn tower, conjugate heat transfer through tubes, lining, glass and the PoC parts, Chen-Xu zero-equation turbulence with a log-law wall shear, wall films from the natural/forced correlations of the cabinet CFD, inside long-wave exchange with the mean radiant temperature of each zone, outer faces with wind, sky, ground and sun as in stage 1. Same cases, loads and 40 m3/h booster flow as stage 1.',
      'Lumped parts of the model: the hose and conduit (the return curve of stage 1 at the conduit stub), the rotating joint (stage 1 gap model, driven by the channel pressure), the air-curtain feed (head floor arc slot over the riser, ring plenum, riser box, 8 mm nozzle slot and the bypass holes, split by their resistances), and the openings the drawing leaves out (tube windows near its base, return-air holes in the bottom deck: placeholders).'
    ];
    if (validation && validation.rows) {
      const best = {};
      validation.rows.forEach((r) => { if (!best[r.Ra] || r.cells > best[r.Ra].cells) best[r.Ra] = r; });
      notes.push(`Validation, heated square cavity (de Vahl Davis), same code path laminar: mean Nusselt ${Object.values(best).map((r) => `Ra ${r.Ra.toExponential(0)} ${r.NuHot.toFixed(3)} against ${r.reference} (${sign(100 * r.error)} %, ${r.cells} cells)`).join(', ')}.`);
    }
    // Reading from the runs: the two arrangements side by side per case, the open joint, the
    // camera load.
    const byId = new Map(items.map((r) => [r.id, r]));
    const cmp = (id) => (byId.get(id) || {}).compare;
    const pair = [];
    Wiring.towerNetwork.CASES.forEach((c) => {
      const a = cmp(`${c.id}.top-down.sealed`);
      const b = cmp(`${c.id}.bottom-up.sealed`);
      if (!a || !b) return;
      pair.push(`${c.title.split(':')[0]}: pane inside ${f1(a.stage2.paneIn)} / ${f1(b.stage2.paneIn)} C, camera ${f1(a.stage2.camera)} / ${f1(b.stage2.camera)} C, motor ${f1(a.stage2.motor)} / ${f1(b.stage2.motor)} C, head air ${f1(a.stage2.head)} / ${f1(b.stage2.head)} C`);
    });
    if (pair.length) notes.push(`Cold in at the top / at the bottom, joint with brush seal: ${pair.join('; ')}.`);
    const open = ['summer-peak', 'winter-night'].map((id) => [cmp(`${id}.top-down.sealed`), cmp(`${id}.top-down.open`), id]).filter(([a, b]) => a && b);
    if (open.length) notes.push(`Open rotating joint (drawn arrangement): ${open.map(([a, b, id]) => `${id.replace('-', ' ')}: leak ${f0(100 * b.stage2.leak)} % instead of ${f0(100 * a.stage2.leak)} %, camera ${f1(b.stage2.camera)} C instead of ${f1(a.stage2.camera)} C, motor ${f1(b.stage2.motor)} C instead of ${f1(a.stage2.motor)} C, pane inside ${f1(b.stage2.paneIn)} C instead of ${f1(a.stage2.paneIn)} C`).join('; ')}.`);
    const ref = summaries && summaries.get('summer-peak.top-down.sealed');
    if (ref) {
      const cu = ref.curtain || [];
      notes.push(`Curtain (drawn arrangement, sealed joint; the same in every case): ${f1(ref.flow.curtainM3h)} m3/h leave the slot at ${f1(ref.flow.slotVelocity)} m/s; within 20 mm of the pane ${cu.map((x) => f0(x.netM3h)).join(', ')} m3/h rise at the bottom, middle and top of the clear aperture (the jet takes head air with it), ${cu.map((x) => f1(x.vFirst)).join(', ')} m/s next to the glass; the film on the inner pane is about ${f0(ref.pane.innerFilm)} W/m2K. It stays on the pane in summer and winter.`);
      notes.push(`Feed (arc slot over the riser, ring plenum, ${P.feed.slotT} mm slot, bypass): ${f1(ref.flow.curtainM3h)} m3/h to the curtain and ${f1(ref.flow.bypassM3h)} m3/h through the bypass; it needs about ${f0(ref.flow.channelPa - ref.flow.slotPa)} Pa, the channel stands at ${f0(ref.flow.channelPa)} Pa, the tower stub at ${f0(ref.flow.supplyPa)} Pa (the hose not included), and the brush seal leaks ${f0(100 * ref.flow.leakShare)} %.`);
    }
    const cam8 = cmp('summer-peak.top-down.sealed.camera-8w');
    const cam5 = cmp('summer-peak.top-down.sealed');
    if (cam8 && cam5) notes.push(`Camera at 8 W instead of 5 W (summer peak, drawn arrangement): camera ${f1(cam8.stage2.camera)} C instead of ${f1(cam5.stage2.camera)} C (stage 1 ${f1(cam8.stage1.camera)} instead of ${f1(cam5.stage1.camera)} C).`);
    return { title: 'Air arrangement study, stage 2: 3D flow', notes, default: 'summer-peak.top-down.sealed', section: { axis: 'x', at: 0 } };
  }

  return { materials, envelope, steps, zones, patches, contacts, grid, report, slices, runs, describe, index, lensY: S.lensHeight };
})();
