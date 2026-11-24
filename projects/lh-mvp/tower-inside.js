window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Inside the stationary tower: the metal tube (replaces the printed PoC tube), port stubs (the
// booster fan GQ1 sits in the box, cabinet.js), cable runs and the cable loop for the +-180 deg
// travel, limit switches and their cam, 12 V converter TB3, NTCs and the ZXS20 gearbox
// (simplified from the vendor drawing, no STEP). After Tower/src/parts-links.js of the tower sketch (2026-11-23).
Wiring.siteParts.inside = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const sp = P.ports.supply;
  const rp = P.ports.ret;
  const rO = P.shell.rOut;
  const stubOut = Wiring.site.stubs.tower;
  const dz = P.dz;
  const parts = [];
  const add = (p) => parts.push(Object.assign({ group: 'tower', moves: 'stationary' }, p));

  // Metal tube on the gearbox output: aluminium assumed (material open), one piece, with the
  // arched openings of the PoC tube. A ring cut is a band of constant angle, so each opening is
  // its straight part plus each semicircular end as a staircase of bands (A.step high, as wide
  // as the arc at the band middle), the angles taken at the middle of the wall.
  const U = P.tube;
  const archCuts = (r) => {
    const A = U.arches;
    const cuts = [];
    A.rows.forEach(([y0, y1]) => A.openings.forEach((o) => {
      const R = o.w / 2;
      const gap = (half) => [o.phi - P.halfAngle(half, r), o.phi + P.halfAngle(half, r)];
      cuts.push({ y0: y0 + R, y1: y1 - R, gap: gap(R) });
      for (let d0 = 0; d0 < R; d0 += A.step) {
        const d1 = Math.min(R, d0 + A.step);
        const half = Math.sqrt(R * R - ((d0 + d1) / 2) ** 2);
        cuts.push({ y0: y0 + R - d1, y1: y0 + R - d0, gap: gap(half) }, { y0: y1 - R + d0, y1: y1 - R + d1, gap: gap(half) });
      }
    }));
    return cuts;
  };
  const A = U.arches;
  add({
    id: 'tower-tube-metal', material: 'aluminium', label: 'Rotating tube, metal in one piece (aluminium assumed), arched openings as on the PoC tube', colour: '#aeb8c2', moves: 'rotating',
    dims: `D${U.rOut * 2} x ${U.wall} wall, Y ${U.y0}..${U.y1}, ${U.base} mm base disc; ${A.rows.length} x ${A.openings.length} arched openings ${A.openings.map((o) => o.w).join(' / ')} mm wide, Y ${A.rows.map((r) => r.join('..')).join(' and ')}`,
    prims: [{ ring: { rIn: U.rOut - U.wall, rOut: U.rOut, y0: U.y0 + U.base, y1: U.y1, cuts: archCuts(U.rOut - U.wall / 2) } }, { ring: { rIn: U.hole, rOut: U.rOut, y0: U.y0, y1: U.y0 + U.base } }]
  });

  // Port stubs through the shell wall towards the box.
  const riserMid = (P.riser.rIn + P.riser.rOut) / 2;
  add({
    id: 'tower-port-stubs', material: 'aluminium', label: 'Tower port stubs', colour: '#6d7680', dims: `supply at Y ${sp.y}, return at Y ${rp.y}`,
    prims: [
      { pipe: { rIn: sp.rIn, rOut: sp.rStub, a: [0, sp.y, riserMid], b: [0, sp.y, stubOut] } },
      { pipe: { rIn: sp.rStub, rOut: sp.rStub + 14, a: [0, sp.y, rO], b: [0, sp.y, rO + 4] } },
      { pipe: { rIn: rp.rIn, rOut: rp.rStub, a: [0, rp.y, P.shell.rIn - 4], b: [0, rp.y, stubOut] } },
      { pipe: { rIn: rp.rStub, rOut: rp.rStub + 12, a: [0, rp.y, rO], b: [0, rp.y, rO + 4] } }
    ]
  });

  // Cable runs: motor to the conduit, conduit up the wall to the loop's fixed end.
  const L = P.loop;
  const fixed = P.at(L.rOut, L.fixedPhi);
  const wall = P.at(160, -25);
  add({
    id: 'tower-cables', label: 'Cable runs (motor, loop)', colour: '#d0782b',
    prims: [
      { tube: { r: 7, curve: true, points: [[0, rp.y, P.shell.rIn - 6], [-30, rp.y + 20, 172], [wall[0], rp.y + 80, wall[1]], [wall[0], L.y - 40, wall[1]], [fixed[0], L.y, fixed[1]]] } },
      { tube: { r: 6, curve: true, points: [[-6, 262 + dz, 40], [-6, 240 + dz, 90], [-3, rp.y + 8, 150], [0, rp.y, P.shell.rIn - 6]] } }
    ]
  });
  // Cable loop: flat spiral from the tube to the fixed end, for 360 deg of travel (+-180).
  const loop = [];
  for (let i = 0; i <= 96; i++) {
    const u = i / 96;
    const [x, z] = P.at(L.rIn + (L.rOut - L.rIn) * u, L.fixedPhi - 360 * L.turns * (1 - u));
    loop.push([x, L.y, z]);
  }
  add({ id: 'tower-cable-loop', label: 'Cable loop to the rotating part (camera data, 12 V, T/RH, NTCs, PTC)', colour: '#d0782b', moves: 'flexible', dims: `spiral r ${L.rIn}..${L.rOut}, ${L.turns} turns for +-${P.travel} deg travel, at Y ${L.y}`, prims: [{ tube: { r: 5, curve: true, points: loop } }] });

  // Bonding braid from the head to the tower base bond point: up the wall beside the cables
  // (stationary), along the cable loop (flexible, the loop takes the travel), then inside the
  // rotating tube along its wall and over the platform to the head floor (rotating), clear of
  // the lens and the mirror mount; nothing of it crosses between a turning and a still part.
  const BD = P.bond;
  const q = (r, phi, y) => { const [x, z] = P.at(r, phi); return [x, y, z]; };
  const bp = BD.point;
  const wallPhi = bp.phi + 2;
  add({
    id: 'tower-bond-braid-still', material: 'copper', label: 'Bonding braid, tower base to the cable loop', colour: '#b87333',
    dims: '16 mm2 tinned copper braid beside the cable run, from the bond point to the fixed end of the cable loop',
    prims: [{ tube: { r: BD.braidR, curve: true, points: [q(P.base.lin - 12, bp.phi, bp.y), q(BD.wallR, wallPhi, bp.y + 10), q(BD.wallR, wallPhi, L.y - 40), q(L.rOut, L.fixedPhi, L.y + BD.loopDy)] } }]
  });
  const braidLoop = [];
  for (let i = 0; i <= 96; i++) {
    const u = 1 - i / 96;
    braidLoop.push(q(L.rIn + (L.rOut - L.rIn) * u, L.fixedPhi - 360 * L.turns * (1 - u), L.y + BD.loopDy));
  }
  add({ id: 'tower-bond-braid-loop', material: 'copper', label: 'Bonding braid in the cable loop', colour: '#b87333', moves: 'flexible', dims: 'rides on the cable loop, so the loop takes the +-90 deg travel for it too', prims: [{ tube: { r: BD.braidR, curve: true, points: braidLoop } }] });
  const up1 = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    up1.push(q(BD.tubeR, L.fixedPhi + (BD.headPhi - L.fixedPhi) * u, L.y + BD.loopDy + (U.y1 - 4 - L.y - BD.loopDy) * u));
  }
  add({
    id: 'tower-bond-braid-head', material: 'copper', label: 'Bonding braid inside the rotating tube to the head floor', colour: '#b87333', moves: 'rotating',
    dims: `through the tube wall at the loop's inner end, up along the inside of the tube wall (r ${BD.tubeR}, clear of the lens), over the platform to the head floor at phi ${BD.headPhi} deg`,
    prims: [{ tube: { r: BD.braidR, curve: true, points: [q(L.rIn, L.fixedPhi, L.y + BD.loopDy), ...up1, q(BD.tubeR, BD.headPhi, P.head.wallY0 + 3), q(P.head.floorRin + 6, BD.headPhi, P.head.wallY0 + 3)] } }]
  });

  // Limit switches where the cam stands at each end of travel plus the overtravel.
  const deckTop = P.deck.bottomY + P.deck.t;
  const C = P.limits;
  const ends = [C.camPhi - P.travel - C.over, C.camPhi + P.travel + C.over];
  add({ id: 'tower-limit-switches', label: `Limit switches BG1 / BG2 (+-${P.travel + C.over} deg)`, colour: '#f0c22c', dims: `at ${ends.join(' and ')} deg, the cam at ${C.camPhi} deg at home; exact positions follow the cam and the switch travel`, prims: ends.map((phi) => ({ box: [-9, 9, deckTop, deckTop + 40, 113, 143], rotY: phi })) });
  add({ id: 'tower-limit-cam', label: 'Limit cam on the tube base disc', colour: '#f0c22c', moves: 'rotating', prims: [{ box: [-8, 8, P.tube.y0 + P.tube.base, P.tube.y0 + P.tube.base + 12, P.tube.rOut - 10, 113], rotY: C.camPhi }] });

  // 12 V converter TB3 on a short DIN rail under the bottom deck (above the bottom reserve).
  const by = P.deck.bottomY;
  add({ id: 'tower-tb3', label: 'Camera supply TB3, 12 V converter', colour: '#5f7364', dims: 'DIN module about 52 x 90 x 55', prims: [{ box: [-26, 26, by - 100, by - 10, 117, 172], rotY: 110 }, { box: [-60, 60, by - 60, by - 25, 172, 179], rotY: 110 }] });

  // Tower T/RH probe -BT3 in the motor space air (one RH point per unit: box and motor space,
  // user 2026-11-22); the loop air is the same at the pane, whose NTC gives the glass side.
  const [px, pz] = P.at(150, -130);
  add({ id: 'tower-trh-motor', label: 'BT3 T/RH probe, motor space air', colour: '#ff9b1f', dims: `D12 x 40 probe at Y ${Math.round(P.deck.bottomY - 60)}, -KF2 X46`, prims: [{ cyl: { r: 6, a: [px, P.deck.bottomY - 80, pz], b: [px, P.deck.bottomY - 40, pz] } }] });
  add({ id: 'tower-ntc-motor', label: 'NTC on motor / gearbox', colour: '#ff9b1f', dims: 'D6 bead', prims: [{ cyl: { r: 4, a: [46, 336 + dz, 0], b: [56, 336 + dz, 0] } }] });
  add({ id: 'tower-ntc-camera', label: 'NTC on the camera body', colour: '#ff9b1f', moves: 'rotating', dims: 'D6 bead', prims: [{ cyl: { r: 4, a: [56, 575 + dz, 10], b: [64, 575 + dz, 10] } }] });

  // ZXS20 strain-wave gearbox and its 20 mm cast-iron motor adapter, after the vendor drawing.
  const y = { flange: 322.7 + dz, adapterTop: 342.7 + dz, rimTop: 352.7 + dz, out: 380.2 + dz };
  add({
    id: 'poc-zxs20-simplified', label: 'ZXS20 gearbox + cast-iron adapter (simplified, PoC)', colour: '#50565e',
    dims: `rim D93 x 10, body D72, output at Y ${Math.round(y.out)}; adapter 20 mm`,
    prims: [
      { box: [-32, 32, y.flange, y.flange + 12, -32, 32] },
      { ring: { rIn: 0, rOut: 46.5, y0: y.flange + 12, y1: y.rimTop } },
      { ring: { rIn: 0, rOut: 36, y0: y.rimTop, y1: y.out } }
    ]
  });
  return parts;
})();
