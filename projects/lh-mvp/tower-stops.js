window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// End stops, limit and home sensors of the head's turn (layer End stops), moved out of the gap
// between the motor deck and the base disc, which the cable cassette takes (user 2026-12-14):
// right above the base disc in the annulus between the camera tube and the main tube (chain Y
// about 413..447). On the turning side only passive steel: a split collar clamped and pinned on
// the camera tube with a stop dog and a half-ring home flag; on the standing side the two stop
// blocks with polyurethane buffers, the limit sensors and the home sensor, all wired without
// crossing the turn. The head's working sector faces away from the box, so the box side (phi 0)
// is the dead sector the dog never enters: the blocks, the cable entry and the return collector
// share it. Angles: the dog stands at phi 180 at home and turns with the head; the soft limit is
// +-92 deg, the limit sensors see the dog from +-95 deg, the dog meets the buffers at +-100 deg,
// the buffers are fully pressed at about +-105 deg, the cable cassette is solved to +-110 deg.
// Sizes are a proposal to agree with MI (MI's present sensors and stops go to the layer MI cable
// buffer and sensors).
Wiring.siteParts.stops = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const y = (v) => String(Math.round((v + P.dz) * 10) / 10);
  const TUBE = 101.5;
  const DOG = { r1: 125, half: 10, y0: 416, y1: 436, home: 180 };
  const COLLAR = { r1: 106, y0: 413, y1: 447 };
  const FLAG = { r1: 118, y0: 440, y1: 445 };
  const STOP = 100;
  const LIMIT = 95;
  // the dog's half width in angle at the buffer's axis (r 115)
  const RC = 115;
  const halfDeg = (DOG.half / RC) * 180 / Math.PI;
  const BUFFER = { r: 10, len: 15, y: 426 };
  const BLOCK = { len: 15, r0: 106, r1: 136, y0: 414, y1: 438 };
  const WALL = 173;
  const D2R = Math.PI / 180;
  const at = (r, phi, yy) => { const [x, z] = P.at(r, phi); return [x, yy, z]; };
  const lenDeg = (mm) => (mm / RC) * 180 / Math.PI;
  const common = { lift: P.dz, layer: 'end-stops', kicker: 'End stops and sensors (proposal)' };
  // a box in the tower's polar frame: tangential [t0, t1] mm, radial [r0, r1], height [y0, y1], at phi
  const polarBox = (phi, t0, t1, r0, r1, y0, y1, extra) => Object.assign({ box: [t0, t1, y0, y1, r0, r1], rotY: phi }, extra || {});

  const parts = [];
  parts.push(Object.assign({
    id: 'stop-collar', moves: 'rotating', material: 'stainless-brushed', colour: '#aeb8c2',
    label: 'Stop collar on the camera tube: split clamp, stop dog and half-ring home flag',
    dims: `stainless split collar r ${TUBE}..${COLLAR.r1}, Y ${y(COLLAR.y0)}..${y(COLLAR.y1)}, clamped by two screws and pinned to the camera tube (the angle must never slip); stop dog ${2 * DOG.half} mm wide out to r ${DOG.r1} at phi ${DOG.home} (home), Y ${y(DOG.y0)}..${y(DOG.y1)}; mild steel half-ring flag r ${COLLAR.r1}..${FLAG.r1}, Y ${y(FLAG.y0)}..${y(FLAG.y1)}, over phi ${DOG.home}..${DOG.home + 180} at home: the home sensor sees it on one side of home only`,
    prims: [
      { ring: { rIn: TUBE, rOut: COLLAR.r1, y0: COLLAR.y0, y1: COLLAR.y1 } },
      polarBox(DOG.home, -DOG.half, DOG.half, COLLAR.r1, DOG.r1, DOG.y0, DOG.y1),
      { ring: { rIn: COLLAR.r1, rOut: FLAG.r1, y0: FLAG.y0, y1: FLAG.y1, phi: [DOG.home, 180] }, material: 'steel-dark', colour: '#6a6f75' }
    ]
  }, common));

  // the two stop blocks: + side (the dog reaches phi 180 + STOP turning +), - side mirrored
  for (const side of [1, -1]) {
    const tip = DOG.home + side * (STOP + halfDeg);
    const base = tip + side * lenDeg(BUFFER.len);
    const blockT = side > 0 ? [0, BLOCK.len] : [-BLOCK.len, 0];
    const plateT = side > 0 ? [5, 10] : [-10, -5];
    const sensorPhi = DOG.home + side * STOP;
    const name = side > 0 ? 'plus' : 'minus';
    parts.push(Object.assign({
      id: `stop-block-${name}`, moves: 'stationary', material: 'stainless-brushed', colour: '#aeb8c2',
      label: `End stop block (${side > 0 ? '+' : '-'}${STOP} deg) with its polyurethane buffer`,
      dims: `stainless block and bracket screwed to the main tube through the lining (cut out locally), at phi ${Math.round(((base % 360) + 360) % 360)}; polyurethane buffer D${2 * BUFFER.r} x ${BUFFER.len} mm (about 90 Shore A) whose tip the dog meets at ${side > 0 ? '+' : '-'}${STOP} deg; 10-12 mm of travel keep the torque on the strain wave gear near 56-67 N m at 150 deg/s (5.6 J), under its 127 N m repeated peak`,
      prims: [
        polarBox(base, blockT[0], blockT[1], BLOCK.r0, BLOCK.r1, BLOCK.y0, BLOCK.y1),
        polarBox(base, plateT[0], plateT[1], BLOCK.r1, WALL, BLOCK.y0, BLOCK.y1 + 6),
        { cyl: { r: BUFFER.r, a: at(RC, tip, BUFFER.y), b: at(RC, base, BUFFER.y) }, material: 'rubber', colour: '#d8b23a' }
      ]
    }, common));
    parts.push(Object.assign({
      id: `limit-sensor-${name}`, moves: 'stationary', colour: '#3d4249',
      label: `Limit sensor ${side > 0 ? '+' : '-'}${LIMIT} deg: M12 inductive, PNP normally closed`,
      dims: `radial, its face at r ${DOG.r1 + 2} over the dog's path at phi ${Math.round(((sensorPhi % 360) + 360) % 360)}: it sees the dog from ${side > 0 ? '+' : '-'}${LIMIT} deg until the buffer is fully pressed (the dog cannot pass the block, so the limit cannot be overrun); to the drive's ${side > 0 ? 'POT' : 'NOT'} input and to -KF2; on a bracket from the stop block`,
      prims: [
        { cyl: { r: 6, a: at(DOG.r1 + 2, sensorPhi, (DOG.y0 + DOG.y1) / 2), b: at(DOG.r1 + 42, sensorPhi, (DOG.y0 + DOG.y1) / 2) } },
        polarBox(sensorPhi, -4, 4, DOG.r1 + 30, WALL, BLOCK.y1 - 4, BLOCK.y1 + 6, { material: 'stainless-brushed', colour: '#aeb8c2' })
      ]
    }, common));
  }

  const hy = (FLAG.y0 + FLAG.y1) / 2;
  parts.push(Object.assign({
    id: 'home-sensor', moves: 'stationary', colour: '#3d4249',
    label: 'Home sensor: M12 inductive over the half-ring flag',
    dims: `radial, its face at r ${FLAG.r1 + 2} at phi ${DOG.home}, Y ${y(hy)}: above the dog's path; it sees the flag on one side of home only, so the edge is home and at power-up the side of home is known even with the encoder's battery flat (the drive's absolute encoder is the home in use)`,
    prims: [
      { cyl: { r: 6, a: at(FLAG.r1 + 2, DOG.home, hy), b: at(FLAG.r1 + 42, DOG.home, hy) } },
      polarBox(DOG.home, -8, 8, FLAG.r1 + 30, WALL, FLAG.y0 - 3, COLLAR.y1, { material: 'stainless-brushed', colour: '#aeb8c2' })
    ]
  }, common));
  return parts;
})();
