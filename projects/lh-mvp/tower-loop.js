window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Cable cassette between the MI motor deck and the rotating tube's base disc (a study, the
// layer Cable cassette): the cables that cross the head's turn (the camera USB, the trunk of
// 24 V and CAN) stand stacked on edge as one band, a spiral from a hub ring hanging from the disc
// round the gearbox to a wall ring on the deck, on a sliding floor. The band's shape at each turn
// comes from the loop study (tools/loopgen-run.js, published to cassette.js); the view moves it
// with the head while Motion is on (engine/cabinet3d-site.js morph). The band's inner end rises
// through a slot in the disc to the rotating side, its outer end leaves through the wall at
// WALL_PHI towards the cables' way down to the conduit (its entry is open). The MI limit sensors
// stand in this annulus today and have to move out of it; MI's cable bracket and channel are left
// out (the layer MI cable buffer).
Wiring.siteParts.loop = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const K = Wiring.cableCassette;
  if (!K) return [];
  const D = K.design;
  const D2R = Math.PI / 180;
  // Chain heights: the deck's top, the disc's underside.
  const DECK = 363.9;
  const DISC = 401.7;
  const FLOOR = 1.5;
  // The wall clamp's angle in the tower (phi from +Z towards +X): past the return collector
  // (phi -25..25 at r 107..138), on the window side of it.
  const WALL_PHI = 50;
  const rIn = D.hubR + D.t / 2;
  const rOut = D.wallR - D.t / 2;
  const sweep = D.L / rOut + D.w * (D.L / rIn - D.L / rOut);
  const HUB_PHI = WALL_PHI - sweep / D2R;
  const y = (v) => String(Math.round((v + P.dz) * 10) / 10);
  // Cassette plane point (the hub clamp at angle 0 at home) to the tower's x, z.
  const place = ([ex, ey]) => {
    const r = Math.hypot(ex, ey);
    const phi = Math.atan2(ey, ex) / D2R + HUB_PHI;
    return P.at(r, phi);
  };
  const usb = K.cables[0];
  const trunk = K.cables[1];
  const yUsb = DECK + FLOOR + 0.5 + usb.d / 2;
  const yTrunk = yUsb + usb.d / 2 + 0.5 + trunk.d / 2;
  const every = (pts) => pts.filter((p, i) => i % 3 === 0 || i === pts.length - 1);
  const tubeAt = (pts, yc, d) => ({ tube: { r: d / 2, curve: true, points: every(pts).map((p) => { const [x, z] = place(p); return [x, yc, z]; }) } });
  const band = (f) => [tubeAt(f.pts, yUsb, usb.d), tubeAt(f.pts, yTrunk, trunk.d)];
  const home = K.frames.find((f) => f.deg === 0);
  const strain = K.strain.map((s) => `${s.id.split(' (')[0]} ${s.range} % (floor ${s.floor} %)`).join(', ');
  const common = { lift: P.dz, layer: 'cable-loop', kicker: 'Cable cassette (study)' };

  const hubClamp = P.at(D.hubR - 1.5, HUB_PHI);
  const wallClamp = P.at(D.wallR + 1.25, WALL_PHI);
  const riser = [hubClamp, hubClamp].map(([x, z], i) => [x, i ? DISC + 14 : yTrunk, z]);
  const exitOut = P.at(140, WALL_PHI + 6);
  const exit = [[wallClamp[0], yTrunk, wallClamp[1]], [exitOut[0], yTrunk, exitOut[1]], [exitOut[0], DECK - 40, exitOut[1]]];

  return [
    Object.assign({
      id: 'loop-band', moves: 'flexible', colour: '#d0782b', edges: false,
      label: `Cable band in the cassette: USB and trunk stacked on edge, ${D.L} mm`,
      dims: `spiral r ${rIn}..${rOut} (centre line) from the hub clamp to the wall clamp, ${D.L} mm long, the winding ${D.w} of the way from out to in at home, clamps turned ${D.aIn} / ${D.aOut} deg off the tangent; over +-${K.motion.travel} deg the smallest bend radius is ${K.rMin} mm and the strain range ${strain} (loop study run ${K.run}); clips every 80-100 mm hold the two cables together`,
      prims: band(home),
      morph: { degs: K.frames.map((f) => f.deg), prims: K.frames.map(band) }
    }, common),
    Object.assign({
      id: 'loop-hub', moves: 'rotating', material: 'aluminium', colour: '#8e9398',
      label: 'Cassette hub ring on the base disc, round the gearbox',
      dims: `r ${D.hubR - 3}..${D.hubR}, Y ${y(DECK + FLOOR + 0.5)}..${y(DISC)}, screwed under the disc; the band's inner end clamped on it at phi ${Math.round(((HUB_PHI % 360) + 360) % 360)} deg (home) and rising through a slot in the disc`,
      prims: [{ ring: { rIn: D.hubR - 3, rOut: D.hubR, y0: DECK + FLOOR + 0.5, y1: DISC } }]
    }, common),
    Object.assign({
      id: 'loop-band-riser', moves: 'rotating', colour: '#d0782b', edges: false,
      label: 'Band inner end: up through the disc to the rotating side',
      dims: 'clamped on the hub ring, through a slot in the base disc (to be cut by MI) up to the camera side',
      prims: [{ tube: { r: trunk.d / 2, points: riser } }]
    }, common),
    Object.assign({
      id: 'loop-wall', moves: 'stationary', material: 'aluminium', colour: '#8e9398',
      label: 'Cassette wall ring on the motor deck',
      dims: `r ${D.wallR}..${D.wallR + 2.5}, Y ${y(DECK)}..${y(DECK + 28)}, inside the return collector (r 107); the band's outer end clamped on it at phi ${WALL_PHI} deg`,
      prims: [{ ring: { rIn: D.wallR, rOut: D.wallR + 2.5, y0: DECK, y1: DECK + 28 } }]
    }, common),
    Object.assign({
      id: 'loop-floor', moves: 'stationary', colour: '#e8e4d8',
      label: 'Cassette sliding floor (UHMW-PE) on the motor deck',
      dims: `${FLOOR} mm UHMW-PE ring r ${D.hubR - 4}..${D.wallR}, Y ${y(DECK)}..${y(DECK + FLOOR)}: the band slides on it`,
      prims: [{ ring: { rIn: D.hubR - 4, rOut: D.wallR, y0: DECK, y1: DECK + FLOOR } }]
    }, common),
    Object.assign({
      id: 'loop-band-exit', moves: 'stationary', colour: '#d0782b', edges: false,
      label: 'Band outer end: out through the wall and down past the deck towards the conduit',
      dims: 'the way on to the conduit entry is open (the entry is not decided)',
      prims: [{ tube: { r: trunk.d / 2, points: exit } }]
    }, common)
  ];
})();
