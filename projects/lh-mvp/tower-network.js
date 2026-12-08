window.Wiring = window.Wiring || {};

// Air arrangement study, stage 1: a steady thermal network of the camera tower (engine
// heat-network.js) for the two ways the air can run through it, in four design cases.
//   'top-down' (as drawn): supply up the riser into the head, the air curtain across the pane,
//     down the rotating tube past lens and camera into the motor space, back by the conduit.
//   'bottom-up': supply into the motor space, up the tube past camera and lens into the head,
//     back down the riser to the conduit; no air curtain, the head air washes the pane.
// Zones are well mixed (head, rotating tube, annulus, motor space, riser): the network gives
// mean temperatures, the pane and the dew point margins and the heat the air must carry; it
// cannot show stratification inside a zone, so each zone also gets its Richardson number
// (buoyancy against the forced flow). Every number below is an assumption of this stage and is
// listed in DECISIONS.md (`site-net-*`); stage 2 (3D flow) replaces the zone mixing.
Wiring.towerNetwork = (function () {
  'use strict';

  // The network describes the tower as drawn before the user's tower assembly 4 (2026-12-08):
  // steel body 355.6 x 4 with the riser, the head floor arc slot, the ring plenum and the
  // nozzle, the 8 mm skirt gap and the 56 mm conduit. Its inputs are frozen here, so the air
  // estimate and the computed runs keep describing that tower until the study is redone for the
  // assembly 4 air path (DECISIONS asm4-study-open).
  const P = {
    insul: 19, gap: 8, floorTop: 134, conduitId: 56,
    body: { rOut: 177.8, y1: 881 }, shell: { rIn: 154.8 },
    head: { rOut: 203.2, top: 1259, tubeTop: 1257, wallY0: 889.7, skirtY0: 781, lin: 182.2, skirtRing: { h: 3 } },
    feed: { floorSlot: { rIn: 166, rOut: 172.5 }, ring: { rIn: 160, rOut: 180, h: 95, t: 2 }, rise: { half: 50, z0: -148, z1: -128 }, slotT: 8, bypass: { holes: 26, d: 8 } },
    riser: { half: 60 }, win: { pocketHalf: 91.82, paneHalf: 83.82, clearHalf: 79.82 },
    deck: { bottomY: 352.7, t: 10 }, tube: { rOut: 102, wall: 2, y0: 400.7, y1: 883.7 }
  };
  const SIGMA = 5.67e-8;
  const RHO_CP = 1.16 * 1006;
  const LINING_R = (P.insul / 1000) / 0.034;

  // Design cases: design range -20..+45 C (mvp-design-targets); the summer sun at the moment of
  // the most sun on the window, which faces WSW (bearing 251 deg): 10 August 17:00 local summer
  // time (`at`), sun at azimuth 250 deg and 35.7 deg high, from the clear-sky model of
  // site-climate.js (DNI, elevation, diffuse on the horizontal, total on the window); sky and
  // ground temperatures; the plinth under the floor; the supply at the tower stub (climate unit
  // outlet) and the dew point of the loop air: in summer the evaporator dries it (12 C), in
  // winter the make-up air for the skirt leak comes in through the box vent, so the loop takes
  // the outside dew point plus 3 K.
  const SUMMER_AT = { dayOfYear: 222, hour: 17 };
  const CASES = [
    { id: 'summer-peak', title: 'Summer peak: +45 C, 20 % RH, clear sky, afternoon sun on the window', tAmb: 45, rh: 20, wind: 1, sky: -12, ground: 60, plinth: 50, sun: { dni: 753, elev: 35.7, diffuse: 111, window: 722 }, at: SUMMER_AT, tSupply: 22, dpIn: 12 },
    { id: 'summer-humid', title: 'Humid summer: +32 C, 70 % RH, hazy afternoon sun on the window', tAmb: 32, rh: 70, wind: 1, sky: -8, ground: 45, plinth: 40, sun: { dni: 305, elev: 35.7, diffuse: 239, window: 409 }, at: SUMMER_AT, tSupply: 22, dpIn: 12 },
    { id: 'winter-night', title: 'Winter night: -20 C, clear sky, wind 5 m/s', tAmb: -20, rh: 80, wind: 5, sky: -20, ground: -18, plinth: -15, sun: null, tSupply: 25, dpIn: -19.6 },
    { id: 'winter-fog', title: 'Winter fog: 0 C, 95 % RH, overcast night', tAmb: 0, rh: 95, wind: 2, sky: -4, ground: 0, plinth: 1, sun: null, tSupply: 25, dpIn: 2.3 }
  ];

  // Loads and the flow: motor and gearbox losses while holding and sweeping, camera with live
  // video (Sony a9 III: 6.8 W shooting movies with the viewfinder, 6.6 W with the monitor, with
  // the FE 28-70 mm in the Help Guide; the 600 mm F4 GM's focus and stabiliser draw more: 7 W),
  // the 12 V converter; booster flow and the share that leaves through the skirt gap.
  const LOADS = { motor: 15, camera: 7, tb3: 1.5 };
  const FLOW = { m3h: 40 };

  // Pressure balance of the tower: the booster delivers the flow; it leaves either through the
  // return conduit (with the cables in it) or through the rotating joint (the gap between the
  // top cap and the head floor, then down the skirt gap). Laminar gap friction plus entry and
  // exit losses; the conduit as a duct with minor losses. Returns the tower overpressure and
  // the share that leaks. gapH: the head floor gap (mm); a brush seal there is about 0.3 mm.
  const RHO = 1.16;
  const MU = 1.8e-5;
  const HYD = { conduitCables: 9, cableD: 7, conduitLen: 0.6, conduitK: 2.5, gapH: 4.7, gapLen: 0.04, rGap: 0.21, kGap: 1.5 };
  function leakFlow(p, h) {
    const dH = h.gapH / 1000;
    const aH = 2 * Math.PI * h.rGap * dH;
    const dV = P.gap / 1000;
    const aV = 2 * Math.PI * (P.body.rOut + P.gap / 2) / 1000 * dV;
    const lenV = P.head.skirtRing.h / 1000;
    const drop = (q) => {
      const vh = q / aH;
      const vv = q / aV;
      return 12 * MU * h.gapLen * vh / (dH * dH) + 12 * MU * lenV * vv / (dV * dV) + h.kGap * 0.5 * RHO * (vh * vh + vv * vv);
    };
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (drop(mid) > p) hi = mid; else lo = mid;
    }
    return lo;
  }
  function returnFlow(p, h) {
    const dc = P.conduitId / 1000;
    const area = Math.PI * dc * dc / 4 - h.conduitCables * Math.PI * (h.cableD / 2000) ** 2;
    const wet = Math.PI * dc + h.conduitCables * Math.PI * h.cableD / 1000;
    const dh = 4 * area / wet;
    const k = h.conduitK + 0.03 * h.conduitLen / dh;
    return area * Math.sqrt(2 * p / (RHO * k));
  }
  function pressure(m3h, opts) {
    const h = Object.assign({}, HYD, opts || {});
    const q = m3h / 3600;
    let lo = 0;
    let hi = 2000;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (leakFlow(mid, h) + returnFlow(mid, h) > q) hi = mid; else lo = mid;
    }
    const leak = leakFlow(lo, h);
    return { p: lo, leak: leak / q, ret: 1 - leak / q };
  }
  // Air-curtain feed (towerParams.feed), from the channel over the riser top into the head:
  // the head floor arc slot where it lies over the riser (rounded edges, discharge coefficient
  // 0.75), then two branches into the head: the ring plenum both ways round (K 2.5 on its
  // velocity), the riser box (K 1) and the nozzle slot (contraction and exit, K 1.2) to the
  // curtain; the bypass holes (sharp, 0.61). Both branches end in the head air, so the flow
  // splits by their resistances. dp = R Q |Q| (Pa, Q in m3/s).
  const FEED = { floorCd: 0.75, ringK: 2.5, riseK: 1.0, slotK: 1.2, bypassCd: 0.61 };
  function feed() {
    const F = P.feed;
    const W = P.win;
    const mm2 = (v) => v * 1e-6;
    const FS = F.floorSlot;
    const floor = mm2((FS.rOut - FS.rIn) * 2 * Math.PI * (FS.rIn + FS.rOut) / 2 * (2 * P.riser.half) / 360);
    const ring = mm2((F.ring.rOut - F.ring.rIn - 2 * F.ring.t) * (F.ring.h - F.ring.t));
    const rise = mm2(2 * F.rise.half * (F.rise.z1 - F.rise.z0));
    const slot = mm2(2 * (W.clearHalf + 2) * F.slotT);
    const bypass = mm2(F.bypass.holes * Math.PI * F.bypass.d * F.bypass.d / 4);
    const r = (k, a) => 0.5 * RHO * k / (a * a);
    const Rfloor = r(1 / (FEED.floorCd * FEED.floorCd), floor);
    const Rcurtain = r(FEED.ringK, 2 * ring) + r(FEED.riseK, rise) + r(FEED.slotK, slot);
    const Rbypass = r(1 / (FEED.bypassCd * FEED.bypassCd), bypass);
    const share = Math.sqrt(Rbypass) / (Math.sqrt(Rbypass) + Math.sqrt(Rcurtain));
    const R = Rfloor + Rcurtain * share * share;
    return { R, share, areas: { floor, ring, rise, slot, bypass }, Rfloor, Rcurtain, Rbypass, dp: (m3h) => R * (m3h / 3600) ** 2, slotV: (m3h) => share * m3h / 3600 / slot };
  }
  const ALPHA = 0.35;
  const EPS = 0.9;
  const ARRANGEMENTS = [
    { id: 'top-down', title: 'Cold in at the top (as drawn)', path: ['riser', 'head', 'tube', 'motor'], hPane: 12 },
    { id: 'bottom-up', title: 'Cold in at the bottom', path: ['motor', 'tube', 'head', 'riser'], hPane: 4 }
  ];

  const dewPoint = (t, rh) => {
    const g = Math.log(rh / 100) + (17.62 * t) / (243.12 + t);
    return (243.12 * g) / (17.62 - g);
  };

  // Areas (m2) from the drawing.
  function geometry() {
    const H = P.head;
    const W = P.win;
    const m = (v) => v / 1000;
    const hHead = m((H.top + H.tubeTop) / 2 - H.wallY0 - 30);
    const rHead = m(H.rOut);
    const pocket = (2 * m(W.pocketHalf)) ** 2;
    const pane = (2 * m(W.paneHalf)) ** 2;
    const clear = (2 * m(W.clearHalf)) ** 2;
    const ring = (r, y0, y1) => 2 * Math.PI * m(r) * m(y1 - y0);
    return {
      lid: Math.PI * m(H.rOut + 3) ** 2,
      headWall: 2 * Math.PI * rHead * hHead - pocket,
      headSil: 2 * rHead * hHead,
      skirt: ring(H.rOut, H.skirtY0, P.body.y1),
      // The body tube's outside: the annulus part above the bottom deck in two pieces (shell
      // and baseA, split at the old base tube top), the motor space part below it.
      shell: ring(P.body.rOut, 470, H.skirtY0),
      baseA: ring(P.body.rOut, P.deck.bottomY + P.deck.t, 470),
      baseM: ring(P.body.rOut, P.floorTop, P.deck.bottomY + P.deck.t),
      floor: Math.PI * m(P.shell.rIn) ** 2,
      pane, clear,
      tubeWall: ring(P.tube.rOut, P.tube.y0, P.tube.y1),
      headFree: Math.PI * m(H.lin) ** 2,
      tubeFree: Math.PI * m(P.tube.rOut - P.tube.wall) ** 2 - 0.015,
      tubeLen: m(P.tube.y1 - P.tube.y0),
      headLen: hHead
    };
  }

  function run(c, arr, opts) {
    const o = Object.assign({}, FLOW, LOADS, opts || {});
    if (o.leak === undefined) o.leak = pressure(o.m3h, o.seal ? { gapH: 0.3 } : null).leak;
    const G = geometry();
    const n = Wiring.heatNetwork.create();
    const tK = c.tAmb + 273.15;
    const hr = 4 * EPS * SIGMA * tK ** 3;
    const ho = 5.7 + 3.8 * c.wind;
    const sun = c.sun;
    const dirVert = sun ? sun.dni * Math.cos(sun.elev * Math.PI / 180) : 0;
    const horiz = sun ? sun.dni * Math.sin(sun.elev * Math.PI / 180) + sun.diffuse : 0;
    const diffVert = sun ? 0.5 * sun.diffuse + 0.5 * 0.2 * horiz : 0;

    n.fixed('amb', c.tAmb).fixed('sky', c.tAmb + c.sky).fixed('ground', c.ground).fixed('plinth', c.plinth).fixed('supply', c.tSupply);
    ['riser', 'head', 'tube', 'annulus', 'motor', 'frame', 'motorBody', 'camera', 'glassIn', 'glassOut', 'paneFrame'].forEach((id) => n.node(id));

    // An outside wall: its outer surface node with wind, sky, ground and sun; the lining and the
    // inside film to the zone; extraR adds a covered air gap.
    function wall(id, area, zone, fSky, solar, hIn, extraR) {
      const s = `${id}Out`;
      n.node(s);
      n.link(s, 'amb', ho * area).link(s, 'sky', hr * fSky * area).link(s, 'ground', hr * (1 - fSky) * area);
      if (solar) n.heat(s, ALPHA * solar);
      n.link(s, zone, area / (LINING_R + 1 / hIn + (extraR || 0)));
    }
    wall('lid', G.lid, 'head', 1, horiz * G.lid, 3);
    wall('headWall', G.headWall, 'head', 0.5, dirVert * G.headSil + diffVert * G.headWall, 4);
    wall('skirt', G.skirt, 'annulus', 0.5, (dirVert + diffVert) * G.skirt / Math.PI, 3, 0.17);
    wall('shell', G.shell, 'annulus', 0.5, dirVert * G.shell / Math.PI + diffVert * G.shell, 3);
    wall('baseA', G.baseA, 'annulus', 0.5, dirVert * G.baseA / Math.PI + diffVert * G.baseA, 3);
    wall('baseM', G.baseM, 'motor', 0.5, dirVert * G.baseM / Math.PI + diffVert * G.baseM, 3);
    n.link('motor', 'plinth', G.floor / (LINING_R + 1 / 3));

    // Pane: outside in the pocket (sheltered), glass, inside film (curtain or head air); the
    // frame on a thermal break in the pocket; sun through the pane heats the head.
    n.link('glassOut', 'amb', 0.7 * ho * G.pane).link('glassOut', 'sky', hr * 0.5 * G.pane).link('glassOut', 'ground', hr * 0.5 * G.pane);
    if (sun) {
      n.heat('glassOut', 0.06 * sun.window * G.pane);
      n.heat('head', 0.85 * sun.window * G.clear);
    }
    n.link('glassOut', 'glassIn', G.pane * 1.0 / 0.008);
    n.link('glassIn', 'head', arr.hPane * G.pane);
    n.link('paneFrame', 'amb', 0.3).link('paneFrame', 'glassIn', 0.5).link('paneFrame', 'head', 4 * 0.03);
    if (o.ptc) n.heat('paneFrame', o.ptc);

    // Inside: top cap between annulus and head, rotating tube wall, riser duct wall, decks and
    // posts (to the plinth through the posts), natural exchange annulus - motor space.
    n.link('annulus', 'head', 0.035);
    n.link('tube', 'annulus', 0.6);
    n.link('riser', 'annulus', 0.4);
    n.link('frame', 'plinth', 0.5).link('frame', 'annulus', 1.76).link('frame', 'motor', 0.88);
    n.link('annulus', 'motor', 1.5);
    n.link('motorBody', 'motor', 0.4).link('motorBody', 'frame', 1.0).heat('motorBody', o.motor);
    n.link('camera', 'tube', 0.6).heat('camera', o.camera);
    n.heat('motor', o.tb3);

    // Air: through the zones of the arrangement; the leak leaves the head through the skirt.
    const C = RHO_CP * o.m3h / 3600;
    let prev = 'supply';
    let rate = C;
    const rates = {};
    arr.path.forEach((zone) => {
      n.stream(prev, zone, rate);
      rates[zone] = rate;
      if (zone === 'head') rate *= 1 - o.leak;
      prev = zone;
    });
    const r = n.solve();
    const T = r.T;
    const ret = T[arr.path[arr.path.length - 1]];
    const dpOut = dewPoint(c.tAmb, c.rh);
    // Richardson numbers: g beta dT L / v2 in the tube and the head.
    const ri = (dT, L, q, area) => {
      const v = q / RHO_CP / area;
      return (9.81 / (273.15 + c.tSupply)) * Math.abs(dT) * L / (v * v);
    };
    const into = (zone) => T[arr.path[arr.path.indexOf(zone) - 1] || 'supply'];
    // Heater power on the pane frame (the PTC) that brings the inner pane to the inside dew
    // point + 3 K and the outer pane to the outside dew point + 3 K (linear: one probe run).
    let ptc = 0;
    if (!o.probe) {
      const p = run(c, arr, Object.assign({}, opts, { ptc: 10, probe: true }));
      const need = Math.max(c.dpIn + 3 - T.glassIn, dewPoint(c.tAmb, c.rh) + 3 - T.glassOut, 0);
      const per = Math.min(p.T.glassIn - T.glassIn, p.T.glassOut - T.glassOut) / 10;
      ptc = need > 0 ? need / per : 0;
    }
    return {
      case: c, arr, T, dpOut, dpIn: c.dpIn,
      paneOutMargin: T.glassOut - dpOut,
      paneInMargin: T.glassIn - c.dpIn,
      gain: C * (1 - o.leak) * (ret - T.supply) + C * o.leak * (T.head - T.supply),
      returnT: ret,
      riTube: ri(into('tube') - T.tube, G.tubeLen, rates.tube, G.tubeFree),
      riHead: ri(into('head') - T.head, G.headLen, rates.head, G.headFree),
      ptc
    };
  }

  // Lowest supply temperature that keeps the outer pane 3 K above the outside dew point (linear
  // in the supply temperature: two runs).
  function supplyFloor(c, arr, opts) {
    const a = run(Object.assign({}, c, { tSupply: 10 }), arr, opts).paneOutMargin;
    const b = run(Object.assign({}, c, { tSupply: 30 }), arr, opts).paneOutMargin;
    return 10 + (3 - a) * 20 / (b - a);
  }

  function study(opts) {
    return CASES.map((c) => ({ case: c, results: ARRANGEMENTS.map((a) => run(c, a, opts)) }));
  }

  return { CASES, ARRANGEMENTS, LOADS, FLOW, HYD, run, study, supplyFloor, pressure, leakFlow, returnFlow, feed, dewPoint, geometry };
})();
