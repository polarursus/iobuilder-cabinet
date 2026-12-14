window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// End stops and limit sensors of the head's turn (layer End stops), moved out of the gap between
// the motor deck and the base disc, which the cable cassette takes (user 2026-12-14):
// - stops: a steel dog block screwed into the camera tube's wall right above the base disc, and two
//   steel blocks screwed into the main tube's wall (through the lining, cut out locally), each
//   with a polyurethane buffer the dog meets at +-100 deg;
// - limit sensors: two M12 inductive NC sensors, axis vertical, head down on bent sheet brackets on
//   the main tube's wall, over a laser-cut cam ring screwed under the base disc's rim (above the
//   cassette) whose lobe comes under a sensor from +-95 deg and stays under it past the stop; the
//   lower limit is also the home (no home sensor: the head homes to the lower limit's edge and the
//   drive's absolute encoder keeps the position).
// All wired without crossing the turn. The head's working sector faces away from the box, so the box
// side (phi 0) is the dead sector the dog never enters (the return stub and the supply stub's
// bulk spout lie in it). Angles (the dog at phi 180 at home): soft limit +-92 deg, limit sensors +-95, the
// buffers +-100, fully pressed about +-105, the cable cassette solved to +-110. A proposal to agree
// with MI (MI's present sensors and stops: layer MI cable buffer and sensors).
Wiring.siteParts.stops = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const y = (v) => String(Math.round((v + P.dz) * 10) / 10);
  const DISC = 401.7;
  const TUBE = 101.5;
  // the main tube's wall (the stop blocks screw into it) and the lining's face (the sensors' bent
  // sheet brackets stand on it, as before)
  const WALL = 173;
  const LINING = 156;
  const HOME = 180;
  const STOP = 100;
  const LIMIT = 95;
  // the limit sensors stand beyond the stop blocks (180 +- 125 deg); the lobe spans 180 -+ 30 deg so
  // each sensor sees it from its limit (+-95 deg) until past the stop
  const SENSE = 125;
  const LOBE = 30;
  const T = 5;
  const RING = { y0: DISC - T, y1: DISC, rIn: 80, rCore: 120, rLobe: 140 };
  const DOG = { r1: 125, half: 10, y0: 416, y1: 436 };
  const RC = 115;
  const halfDeg = (DOG.half / RC) * 180 / Math.PI;
  const BUFFER = { r: 8, len: 15, y: 426 };
  const BLOCK = { len: 16, r0: 106, y0: 414, y1: 438 };
  const SENSOR = { r: 6, len: 40, gap: 2 };
  const lenDeg = (mm) => (mm / RC) * 180 / Math.PI;
  const at = (r, phi, yy) => { const [x, z] = P.at(r, phi); return [x, yy, z]; };
  const norm = (a) => Math.round(((a % 360) + 360) % 360);
  const common = { lift: P.dz, layer: 'end-stops', kicker: 'End stops and limit sensors (proposal)' };
  // a box in the tower's polar frame: tangential [t0, t1] mm, radial [r0, r1], height [y0, y1], at phi
  const polarBox = (phi, t0, t1, r0, r1, y0, y1, extra) => Object.assign({ box: [t0, t1, y0, y1, r0, r1], rotY: phi }, extra || {});
  const steel = { material: 'stainless-brushed', colour: '#aeb8c2' };

  const parts = [
    Object.assign({
      id: 'stop-dog', moves: 'rotating', material: 'steel-dark', colour: '#6a6f75',
      label: 'Stop dog: steel block screwed into the camera tube\'s wall',
      dims: `a ring segment ${2 * DOG.half} mm wide (its inner face turned to the tube's R${TUBE}), out to r ${DOG.r1}, Y ${y(DOG.y0)}..${y(DOG.y1)}, at phi ${HOME} (home), right above the base disc; two M6 into tapped holes in the 8 mm wall of the camera tube and a dowel pin (the angle must never slip)`,
      prims: [{ ring: { rIn: TUBE, rOut: DOG.r1, y0: DOG.y0, y1: DOG.y1, phi: [HOME - halfDeg, 2 * halfDeg] } }]
    }, common),
    Object.assign({
      id: 'limit-cam-ring', moves: 'rotating', material: 'stainless-brushed', colour: '#aeb8c2',
      label: 'Limit cam ring under the base disc (laser cut)',
      dims: `${T} mm stainless, laser cut, screwed under the base disc's rim (eight M5 at r about 90), Y ${y(RING.y0)}..${y(RING.y1)}, over the cassette; core r ${RING.rIn}..${RING.rCore}, lobe r ${RING.rCore}..${RING.rLobe} over phi ${HOME - LOBE}..${HOME + LOBE} at home: under a limit sensor from +-${LIMIT} deg until past the stop`,
      prims: [
        { ring: { rIn: RING.rIn, rOut: RING.rCore, y0: RING.y0, y1: RING.y1 } },
        { ring: { rIn: RING.rCore, rOut: RING.rLobe, y0: RING.y0, y1: RING.y1, phi: [HOME - LOBE, 2 * LOBE] } }
      ]
    }, common)
  ];

  for (const side of [1, -1]) {
    const name = side > 0 ? 'plus' : 'minus';
    const sign = side > 0 ? '+' : '-';
    const tip = HOME + side * (STOP + halfDeg);
    const base = tip + side * lenDeg(BUFFER.len);
    parts.push(Object.assign({
      id: `stop-block-${name}`, moves: 'stationary', material: 'steel-dark', colour: '#6a6f75',
      label: `End stop ${sign}${STOP} deg: steel block screwed into the main tube's wall, polyurethane buffer on it`,
      dims: `block ${BLOCK.len} mm along the wall from r ${BLOCK.r0} to the main tube's wall (r ${WALL}), Y ${y(BLOCK.y0)}..${y(BLOCK.y1)}, at phi ${norm(base)}, two M8 from outside into it through the wall (the lining cut out locally); buffer D${2 * BUFFER.r} x ${BUFFER.len} mm (about 90 Shore A, about 2.5 MPa at 500 N) at r ${RC} that the dog meets at ${sign}${STOP} deg; 12 mm of travel keep the torque on the strain wave gear near 54 N m at 150 deg/s (5.6 J), under its 127 N m repeated peak`,
      prims: [
        { ring: { rIn: BLOCK.r0, rOut: WALL, y0: BLOCK.y0, y1: BLOCK.y1, phi: side > 0 ? [base, lenDeg(BLOCK.len)] : [base - lenDeg(BLOCK.len), lenDeg(BLOCK.len)] } },
        { cyl: { r: BUFFER.r, a: at(RC, tip, BUFFER.y), b: at(RC, base, BUFFER.y) }, material: 'rubber', colour: '#d8b23a' }
      ]
    }, common));
    const sp = HOME + side * SENSE;
    const sr = (RING.rCore + RING.rLobe) / 2;
    parts.push(Object.assign({
      id: `limit-sensor-${name}`, moves: 'stationary', colour: '#3d4249',
      label: `Limit sensor ${sign}${LIMIT} deg${side < 0 ? ' and home' : ''}: M12 inductive, NC, head down over the cam ring`,
      dims: `axis vertical at r ${sr}, phi ${norm(sp)}, face ${SENSOR.gap} mm over the cam ring; the ${2 * LOBE} deg lobe comes under it at ${sign}${LIMIT} deg and stays under it past the stop, so the limit holds until the buffer${side < 0 ? '; its edge is also the home' : ''}; to the drive's ${side > 0 ? 'POT' : 'NOT'} input and to -KF2; on a bent sheet bracket screwed to the wall`,
      prims: [
        { cyl: { r: SENSOR.r, a: at(sr, sp, DISC + SENSOR.gap), b: at(sr, sp, DISC + SENSOR.gap + SENSOR.len) } },
        polarBox(sp, -12, 12, LINING - 3, LINING, DISC + 20, DISC + SENSOR.gap + SENSOR.len - 3, steel),
        polarBox(sp, -12, 12, sr - 10, LINING, DISC + SENSOR.gap + SENSOR.len - 6, DISC + SENSOR.gap + SENSOR.len - 3, steel)
      ]
    }, common));
  }
  return parts;
})();
