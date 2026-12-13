window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// End stops, limit and home sensors of the head's turn (layer End stops), moved out of the gap
// between the motor deck and the base disc, which the cable cassette takes (user 2026-12-14: a
// laser-cut disc at the bottom of the turning tube, the sensors turned 90 deg, head down, on bent
// sheet brackets on the side wall; the NC sensors must see steel from the limit until the stop):
// - a flat laser-cut cam ring screwed under the base disc's rim (above the cassette), reaching out
//   past the camera tube (r 101.5) so it is seen from above: a stop tooth (r 140..152) at the
//   home direction, a limit lobe (r 120..140, 40 deg) round it and a 180 deg home track (r 106..118);
// - on the standing side, on bent sheet brackets screwed to the main tube through the lining: two
//   polyurethane buffers at the tooth's level, two limit sensors and a home sensor, M12 inductive,
//   axis vertical, sensing face down 2 mm over the cam ring; all wired without crossing the turn.
// The head's working sector faces away from the box, so the box side (phi 0) is the dead sector
// the tooth never enters. Angles (the tooth at phi 180 at home): soft limit +-92 deg; the limit
// sensors (at 180 +- 115) see the lobe from +-95 deg on and keep seeing it past the stop; the tooth
// meets the buffers at +-100 deg, fully pressed at about +-105; the cable cassette is solved to
// +-110 deg. A proposal to agree with MI (MI's present sensors and stops: layer MI cable buffer and
// sensors).
Wiring.siteParts.stops = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const y = (v) => String(Math.round((v + P.dz) * 10) / 10);
  const DISC = 401.7;
  const T = 5;
  const RING = { y0: DISC - T, y1: DISC, rIn: 80, rCore: 120, rLobe: 140, rTooth: 152, homeIn: 106, homeOut: 118 };
  const HOME = 180;
  const LOBE = 20;
  const STOP = 100;
  const LIMIT = 95;
  const SENSE = 115;
  const RT = (RING.rLobe + RING.rTooth) / 2;
  const toothHalfMm = 12.5;
  const toothHalf = (toothHalfMm / RT) * 180 / Math.PI;
  const BUFFER = { len: 15, r0: 141, r1: 152, h: 18 };
  const DOG = { h: 20 };
  const WALL = 156;
  const SENSOR = { r: 6, len: 40, gap: 2 };
  const lenDeg = (mm, r) => (mm / r) * 180 / Math.PI;
  const at = (r, phi, yy) => { const [x, z] = P.at(r, phi); return [x, yy, z]; };
  const norm = (a) => Math.round(((a % 360) + 360) % 360);
  const common = { lift: P.dz, layer: 'end-stops', kicker: 'End stops and sensors (proposal)' };
  // a box in the tower's polar frame: tangential [t0, t1] mm, radial [r0, r1], height [y0, y1], at phi
  const polarBox = (phi, t0, t1, r0, r1, y0, y1, extra) => Object.assign({ box: [t0, t1, y0, y1, r0, r1], rotY: phi }, extra || {});
  const steel = { material: 'stainless-brushed', colour: '#aeb8c2' };
  // a bent sheet bracket: a plate on the wall and an arm inwards at height ya
  const bracket = (phi, rTo, yWall0, ya) => [
    polarBox(phi, -12, 12, WALL - 3, WALL, yWall0, ya + 3, steel),
    polarBox(phi, -12, 12, rTo, WALL, ya, ya + 3, steel)
  ];
  const sensor = (r, phi) => ({ cyl: { r: SENSOR.r, a: at(r, phi, DISC + SENSOR.gap), b: at(r, phi, DISC + SENSOR.gap + SENSOR.len) }, colour: '#3d4249' });

  const parts = [Object.assign({
    id: 'stop-cam-ring', moves: 'rotating', material: 'stainless-brushed', colour: '#aeb8c2',
    label: 'Cam ring under the base disc: stop tooth, limit lobe and home track (laser cut)',
    dims: `${T} mm stainless, laser cut, screwed under the base disc's rim (eight M5 at r about 90), Y ${y(RING.y0)}..${y(RING.y1)}, over the cassette; core r ${RING.rIn}..${RING.rCore}; limit lobe r ${RING.rCore}..${RING.rLobe} over phi ${HOME - LOBE}..${HOME + LOBE} at home; stop tooth r ${RING.rLobe}..${RING.rTooth}, ${2 * toothHalfMm} mm wide, at phi ${HOME}, with a stop dog ${DOG.h} mm tall screwed on it beside the disc (the face the buffers meet); home track r ${RING.homeIn}..${RING.homeOut} steel over phi ${HOME}..${HOME + 180} at home and a window over the other half (bridged)`,
    prims: [
      { ring: { rIn: RING.rIn, rOut: RING.homeIn, y0: RING.y0, y1: RING.y1 } },
      { ring: { rIn: RING.homeIn, rOut: RING.homeOut, y0: RING.y0, y1: RING.y1, phi: [HOME, 180] }, material: 'steel-dark', colour: '#6a6f75' },
      { ring: { rIn: RING.homeOut, rOut: RING.rCore, y0: RING.y0, y1: RING.y1 } },
      { ring: { rIn: RING.rCore, rOut: RING.rLobe, y0: RING.y0, y1: RING.y1, phi: [HOME - LOBE, 2 * LOBE] } },
      { ring: { rIn: RING.rLobe, rOut: RING.rTooth, y0: RING.y0, y1: RING.y1, phi: [HOME - toothHalf, 2 * toothHalf] } },
      polarBox(HOME, -toothHalfMm, toothHalfMm, RING.rLobe, RING.rTooth, DISC, DISC + DOG.h)
    ]
  }, common)];

  for (const side of [1, -1]) {
    const name = side > 0 ? 'plus' : 'minus';
    const sign = side > 0 ? '+' : '-';
    const tip = HOME + side * (STOP + toothHalf);
    const base = tip + side * lenDeg(BUFFER.len, RT);
    const mid = (tip + base) / 2;
    parts.push(Object.assign({
      id: `stop-buffer-${name}`, moves: 'stationary', material: 'stainless-brushed', colour: '#aeb8c2',
      label: `End stop ${sign}${STOP} deg: polyurethane buffer on a bent sheet bracket`,
      dims: `bracket screwed to the main tube through the lining (cut out locally) at phi ${norm(mid)}; polyurethane buffer block ${BUFFER.len} x ${BUFFER.r1 - BUFFER.r0} x ${BUFFER.h} mm (about 90 Shore A) at r ${BUFFER.r0}..${BUFFER.r1}, Y ${y(DISC + 1)}..${y(DISC + 1 + BUFFER.h)}, that the stop dog meets at ${sign}${STOP} deg (about 2.5 MPa at 500 N); 12 mm of travel keep the torque on the strain wave gear near 68 N m at 150 deg/s (5.6 J), under its 127 N m repeated peak`,
      prims: [
        ...bracket(base + side * 4, BUFFER.r0, DISC + 1, DISC + 1 + BUFFER.h),
        polarBox(base + side * 4, -6, 6, BUFFER.r0, WALL - 3, DISC + 1, DISC + 1 + BUFFER.h, steel),
        polarBox(mid, -BUFFER.len / 2, BUFFER.len / 2, BUFFER.r0, BUFFER.r1, DISC + 1, DISC + 1 + BUFFER.h, { material: 'rubber', colour: '#d8b23a' })
      ]
    }, common));
    const sp = HOME + side * SENSE;
    parts.push(Object.assign({
      id: `limit-sensor-${name}`, moves: 'stationary', colour: '#3d4249',
      label: `Limit sensor ${sign}${LIMIT} deg: M12 inductive, NC, head down over the cam ring`,
      dims: `axis vertical at r ${(RING.rCore + RING.rLobe) / 2}, phi ${norm(sp)}, face ${SENSOR.gap} mm over the cam ring; the ${2 * LOBE} deg lobe comes under it at ${sign}${LIMIT} deg and stays under it past the stop, so the limit holds until the buffer; to the drive's ${side > 0 ? 'POT' : 'NOT'} input and to -KF2; on a bent sheet bracket on the wall`,
      prims: [
        sensor((RING.rCore + RING.rLobe) / 2, sp),
        ...bracket(sp, (RING.rCore + RING.rLobe) / 2 - 10, DISC + 20, DISC + SENSOR.gap + SENSOR.len - 6)
      ]
    }, common));
  }

  const hr = (RING.homeIn + RING.homeOut) / 2;
  parts.push(Object.assign({
    id: 'home-sensor', moves: 'stationary', colour: '#3d4249',
    label: 'Home sensor: M12 inductive, head down over the cam ring\'s half-ring home track',
    dims: `axis vertical at r ${hr}, phi ${HOME}, face ${SENSOR.gap} mm over the home track: steel on one side of home only, so the edge is home and at power-up the side of home is known even with the encoder's battery flat (the drive's absolute encoder is the home in use); on a bent sheet bracket on the wall`,
    prims: [
      sensor(hr, HOME),
      ...bracket(HOME, hr - 10, DISC + 20, DISC + SENSOR.gap + SENSOR.len - 6)
    ]
  }, common));
  return parts;
})();
