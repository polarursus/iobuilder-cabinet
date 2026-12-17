window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// Cable cassette study (layer Cable cassette): the cables that cross the head's turn stand
// stacked on edge as one band, a spiral from a hub that turns with the head to a standing wall.
// The band's shape at each turn comes from the loop study (tools/loopgen-run.js, published to
// cassette.js); the view moves it with the head while Motion is on (engine/cabinet3d-site.js
// morph). Two places, by the published study's space:
// - belt (user 2026-12-13: a drum on the camera tube where the cables come in from the box,
//   not under the drive): a drum clamped round the rotating tube is the hub, a wall ring in the
//   main tube's bore the wall, a perforated floor ring under the band; the band's inner end goes
//   through a cut-out in the camera tube (the tube may take one anywhere), its outer end out
//   through the main tube towards the box (the cable conduit's entry). BELT_Y is a placeholder.
// - now: between the MI motor deck and the base disc (rejected by the user 2026-12-13: on the
//   mechanical stops and the limit sensors).
// - gearbox (user 2026-12-14, the chosen direction): the stacked band in a stainless tray on the
//   motor deck round the gearbox, a hub ring hanging from the base disc, the wall just inside the
//   main tube's lining; the MI limit sensors and end stops move out of this gap.
// MI's cable bracket and channel are left out (the layer MI cable buffer).
Wiring.siteParts.loop = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const K = Wiring.cableCassette;
  if (!K) return [];
  if (K.space === 'helix') return helixParts(P, K);
  const D = K.design;
  const D2R = Math.PI / 180;
  const belt = /^belt/.test(K.space);
  // round the gearbox (user 2026-12-14): the stacked band in a tray on the motor deck
  const gear = /^gearbox/.test(K.space);
  const stacked = belt || gear;
  // Chain heights. Deck: the deck's top, the disc's underside. Belt: the floor ring's top.
  const DECK = 363.9;
  const DISC = 401.7;
  // The belt's floor right above the base disc (top chain 411.7), at the tower's foot where the
  // cable conduit comes in from the box (user 2026-12-13).
  const BELT_Y = 418;
  const FLOOR = stacked ? 2 : 1.5;
  const base = belt ? BELT_Y : DECK + FLOOR;
  // The wall clamp's angle in the tower (phi from +Z towards +X): the box side for the belt (the
  // cables come in from the box), 50 deg for the deck; round the gearbox 85 deg off it: clear of
  // the return stub on the box side (phi 0) and the end stop block at 61..68 deg, outside the stop
  // dog's path (r 125)
  const WALL_PHI = gear ? 85 : stacked ? 0 : 50;
  const rIn = D.hubR + D.t / 2;
  const rOut = D.wallR - D.t / 2;
  const sweep = D.L / rOut + D.w * (D.L / rIn - D.L / rOut);
  const HUB_PHI = WALL_PHI - sweep / D2R;
  const y = (v) => String(Math.round((v + P.dz) * 10) / 10);
  const place = ([ex, ey]) => P.at(Math.hypot(ex, ey), Math.atan2(ey, ex) / D2R + HUB_PHI);
  const usb = K.cables[0];
  const trunk = K.cables[1];
  const yUsb = base + 0.5 + usb.d / 2;
  const yTrunk = yUsb + usb.d / 2 + 0.5 + trunk.d / 2;
  const STRIP = { t: 0.3, h: 10, gap: 0.5 };
  const CLIP = { w: 5, every: 50, bumper: 3, foot: 2, seg: 14 };
  const yLow = base + CLIP.foot + usb.d / 2;
  const yStrip0 = yLow + usb.d / 2 + STRIP.gap;
  const yStrip1 = yStrip0 + STRIP.h;
  const yHigh = yStrip1 + STRIP.gap + trunk.d / 2;
  const yTop = yHigh + trunk.d / 2 + 1;
  const top = stacked ? yTop : yTrunk + trunk.d / 2;
  const every = (pts) => pts.filter((p, i) => i % 3 === 0 || i === pts.length - 1);
  const tubeAt = (pts, yc, d) => ({ tube: { r: d / 2, curve: true, points: every(pts).map((p) => { const [x, z] = place(p); return [x, yc, z]; }) } });
  // The belt's band (user 2026-12-13): one cable at the bottom, the carrier strip in the middle
  // (0.3 x 10 mm 1.4310 on edge: it bends about its thin side, so its own stress stays low, and it
  // holds the two cables up), the other cable on top; capsule clips (oval in plan, 5 mm along the
  // band, their noses 3 mm past the cables towards the drum and the wall, rounded so neighbouring
  // turns slide past each other) about every 50 mm, a foot on the floor.
  const frame2 = (pts, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    let n = [-t[1], t[0]];
    if (n[0] * -pts[i][0] + n[1] * -pts[i][1] < 0) n = [-n[0], -n[1]];
    return { t, n };
  };
  const at3 = (q, yy) => { const [X, Z] = place(q); return [X, yy, Z]; };
  const stripMesh = (pts) => {
    const points = [];
    const faces = [];
    const idx = pts.map((p, i) => i).filter((i) => i % 2 === 0 || i === pts.length - 1);
    idx.forEach((i, k) => {
      points.push(at3(pts[i], yStrip0), at3(pts[i], yStrip1));
      if (k) faces.push([2 * k - 2, 2 * k, 2 * k + 1, 2 * k - 1]);
    });
    return { mesh: { points, faces }, material: 'stainless-brushed', colour: '#c2c8ce' };
  };
  const clipsMesh = (pts) => {
    const ds = D.L / (pts.length - 1);
    const step = Math.max(1, Math.round(CLIP.every / ds));
    const points = [];
    const faces = [];
    const ra = trunk.d / 2 + CLIP.bumper;
    const ta = CLIP.w / 2;
    for (let i = Math.round(step / 2); i < pts.length - 1; i += step) {
      const { t, n } = frame2(pts, i);
      const o = points.length;
      const ring = [];
      for (let k = 0; k < CLIP.seg; k++) {
        const a = (2 * Math.PI * k) / CLIP.seg;
        ring.push([pts[i][0] + t[0] * ta * Math.sin(a) + n[0] * ra * Math.cos(a), pts[i][1] + t[1] * ta * Math.sin(a) + n[1] * ra * Math.cos(a)]);
      }
      ring.forEach((q) => points.push(at3(q, base)));
      ring.forEach((q) => points.push(at3(q, yTop)));
      points.push(at3(pts[i], base), at3(pts[i], yTop));
      const cb = o + 2 * CLIP.seg;
      const ct = cb + 1;
      for (let k = 0; k < CLIP.seg; k++) {
        const k1 = (k + 1) % CLIP.seg;
        faces.push([o + k, o + k1, o + CLIP.seg + k1, o + CLIP.seg + k]);
        faces.push([cb, o + k1, o + k]);
        faces.push([ct, o + CLIP.seg + k, o + CLIP.seg + k1]);
      }
    }
    return { mesh: { points, faces }, colour: '#f2efe6' };
  };
  const band = (f) => (stacked ? [tubeAt(f.pts, yLow, usb.d), tubeAt(f.pts, yHigh, trunk.d), stripMesh(f.pts), clipsMesh(f.pts)] : [tubeAt(f.pts, yUsb, usb.d), tubeAt(f.pts, yTrunk, trunk.d)]);
  const home = K.frames.find((f) => f.deg === 0);
  const strain = K.strain.map((s) => `${s.id.split(' (')[0]} ${s.range} % (floor ${s.floor} %)`).join(', ');
  const common = { lift: P.dz, layer: 'cable-loop', kicker: 'Cable cassette (study)' };
  const hubPhi = Math.round(((HUB_PHI % 360) + 360) % 360);
  const hubAt = P.at(D.hubR - 1, HUB_PHI);
  const wallAt = P.at(D.wallR + 1, WALL_PHI);
  const formed = D.form ? `, the band formed to ${Math.round(D.form * 100)} % of its home spiral (heat-set or on a formed carrier strip)` : ', straight cables';

  const parts = [
    Object.assign({
      id: 'loop-band', moves: 'flexible', colour: '#d0782b', edges: false,
      label: `Cable band in the cassette: two cables stacked on edge, ${D.L} mm`,
      dims: `spiral r ${rIn}..${rOut} (centre line) from the hub clamp to the wall clamp, ${D.L} mm long, the winding ${D.w} of the way from out to in at home, clamps turned ${D.aIn} / ${D.aOut} deg off the tangent${formed}; over +-${K.motion.travel} deg the smallest bend radius is ${K.rMin} mm and the strain range ${strain} (loop study run ${K.run})${stacked ? '; stacked: the USB at the bottom, a straight 0.3 x 10 mm 1.4310 spring steel strip on edge in the middle (the carrier: holds the band up and its shape in fast moves, the cables are changed on it), the trunk on top, held by capsule iglidur I150 clips about every 50 mm (oval in plan, 5 mm along the band, noses 3 mm past the cables, a foot on the floor)' : '; clips every 80-100 mm hold the cables together'}`,
      prims: band(home),
      morph: { degs: K.frames.map((f) => f.deg), prims: K.frames.map(band) }
    }, common)
  ];
  if (belt) {
    const inner = P.at(85, HUB_PHI);
    const out = P.at(215, WALL_PHI);
    parts.push(
      Object.assign({
        id: 'loop-drum', moves: 'rotating', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Belt drum clamped round the camera tube',
        dims: `stainless split ring r 101.5..${D.hubR} (sheet laser, rolled), Y ${y(base - 6)}..${y(top + 6)}, clamped on the camera tube; the band's inner end clamped on it at phi ${hubPhi} deg (home) and led through a cut-out in the camera tube`,
        prims: [{ ring: { rIn: 101.5, rOut: D.hubR, y0: base - 6, y1: top + 6 } }]
      }, common),
      Object.assign({
        id: 'loop-wall', moves: 'stationary', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Belt wall ring in the main tube (stainless, rolled)',
        dims: `r ${D.wallR}..${D.wallR + 2.5}, Y ${y(base - FLOOR)}..${y(top + 8)}, held in the main tube's bore (r 172); the band's outer end clamped on it at phi ${WALL_PHI} deg, beside the cable conduit's entry`,
        prims: [{ ring: { rIn: D.wallR, rOut: D.wallR + 2.5, y0: base - FLOOR, y1: top + 8 } }]
      }, common),
      Object.assign({
        id: 'loop-floor', moves: 'stationary', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Belt floor ring, perforated stainless sheet (the annulus air passes it)',
        dims: `${FLOOR} mm perforated 1.4301 ring r ${D.hubR + 1}..${D.wallR} (sheet laser, edges deburred), Y ${y(base - FLOOR)}..${y(base)}, on the wall ring: the clips' feet slide on it`,
        prims: [{ ring: { rIn: D.hubR + 1, rOut: D.wallR, y0: base - FLOOR, y1: base } }]
      }, common),
      Object.assign({
        id: 'loop-clamp-drum', moves: 'rotating', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Band clamp on the drum (rubber-lined P-clips): the jackets take the pull, not the connectors',
        dims: 'two rubber-lined stainless P-clips on a bracket at the drum clamp; a third at the camera holder 50-100 mm from the USB-C socket, with a slack loop to it',
        prims: [{ box: [hubAt[0] - 8, hubAt[0] + 8, base - 2, top + 4, hubAt[1] - 8, hubAt[1] + 8] }]
      }, common),
      Object.assign({
        id: 'loop-clamp-wall', moves: 'stationary', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Band clamp at the wall (rubber-lined P-clips)',
        dims: 'two rubber-lined stainless P-clips on a bracket at the wall clamp, where the cables come in from the conduit',
        prims: [{ box: [wallAt[0] - 8, wallAt[0] + 8, base - 2, top + 4, wallAt[1] - 8, wallAt[1] + 8] }]
      }, common),
      Object.assign({
        id: 'loop-band-riser', moves: 'rotating', colour: '#d0782b', edges: false,
        label: 'Band inner end: through a cut-out into the camera tube',
        dims: 'from the drum clamp through a cut-out in the camera tube, then up inside it to the camera',
        prims: [{ tube: { r: trunk.d / 2, points: [[hubAt[0], yHigh, hubAt[1]], [inner[0], yHigh, inner[1]], [inner[0], yHigh + 60, inner[1]]] } }]
      }, common),
      Object.assign({
        id: 'loop-band-exit', moves: 'stationary', colour: '#d0782b', edges: false,
        label: 'Band outer end: out through the main tube to the cable conduit',
        dims: 'from the wall clamp out through the main tube wall into the cable conduit (NW48) towards the box; the entry is a placeholder',
        prims: [{ tube: { r: trunk.d / 2, points: [[wallAt[0], yHigh, wallAt[1]], [out[0], yHigh, out[1]]] } }]
      }, common)
    );
    return parts;
  }
  if (gear) {
    // The cables come in through the main tube above the reserve height (chain ENTRY_Y, site
    // ENTRY_Y + dz) on the box side and drop into the tray at the wall clamp.
    const ENTRY_Y = 425;
    const inTray = P.at(D.wallR - 6, WALL_PHI - 8);
    // the inner end's way: up from the hub clamp over the band, round the hub ring to RISE_PHI
    // (the camera holder stands over the disc at x +-63, z -38..47) and up through the disc
    const RISE_PHI = 180;
    const rr = D.hubR + 4;
    const riserFrom = (hubPhi, y0, yTopOf) => {
      const yRun = (yTopOf + DISC) / 2;
      const a0 = ((hubPhi % 360) + 360) % 360;
      let span = RISE_PHI - a0;
      if (span > 180) span -= 360;
      if (span < -180) span += 360;
      const pts = [[P.at(rr, a0)[0], y0, P.at(rr, a0)[1]], [P.at(rr, a0)[0], yRun, P.at(rr, a0)[1]]];
      const steps = Math.max(2, Math.ceil(Math.abs(span) / 15));
      for (let k = 1; k <= steps; k++) {
        const [x, z] = P.at(rr, a0 + (span * k) / steps);
        pts.push([x, yRun, z]);
      }
      const [xr, zr] = P.at(rr, RISE_PHI);
      pts.push([xr, DISC + 20, zr]);
      return pts;
    };
    const riserPts = riserFrom(HUB_PHI, yHigh, top);
    // out through a slot in the wall ring at the band's height (the cam ring turns right over the
    // wall's top, r 120..140), then up beyond the cam ring's reach
    const out1 = P.at(D.wallR + 6, WALL_PHI - 8);
    const over = P.at(D.wallR + 12, WALL_PHI - 8);
    const entry = P.at(214, WALL_PHI);
    parts.push(
      Object.assign({
        id: 'loop-hub', moves: 'rotating', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Cassette hub ring under the base disc, round the gearbox',
        dims: `stainless ring r ${D.hubR - 3}..${D.hubR} (rolled), Y ${y(base + 1)}..${y(DISC)}, screwed to the base disc's underside on lugs, 3 mm clear of the gearbox (r 59); the band's inner end clamped on it at phi ${hubPhi} deg (home), rising through a slot in the disc. The MI home and limit sensors and the end stops stand in this gap today and move out of it (to agree with MI)`,
        prims: [{ ring: { rIn: D.hubR - 3, rOut: D.hubR, y0: base + 1, y1: DISC } }]
      }, common),
      Object.assign({
        id: 'loop-tray', moves: 'stationary', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Cassette tray on the motor deck: floor and wall ring, stainless',
        dims: `2 mm 1.4301 floor ring r ${D.hubR + 1}..${D.wallR + 2.5} (sheet laser, deburred) on the deck (the deck ends at r 130, the floor reaches out to the wall), wall ring r ${D.wallR}..${D.wallR + 2.5} (rolled) with a slot where the cables leave, Y ${y(DECK)}..${y(top + 4)}, just inside the main tube's lining (r 155); the clips' feet slide on the floor; the floor is perforated past the deck's edge (r 130..${D.wallR + 2.5}): the annulus air comes down through the cassette into the motor space, where the return collector draws it off`,
        prims: [{ ring: { rIn: D.hubR + 1, rOut: D.wallR + 2.5, y0: DECK, y1: DECK + FLOOR } }, { ring: { rIn: D.wallR, rOut: D.wallR + 2.5, y0: DECK, y1: top + 4 } }]
      }, common),
      Object.assign({
        id: 'loop-clamp-hub', moves: 'rotating', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Band clamp on the hub ring (rubber-lined P-clips): the jackets take the pull, not the connectors',
        dims: 'two rubber-lined stainless P-clips on a bracket at the hub clamp; a third at the camera holder 50-100 mm from the USB-C socket, with a slack loop to it',
        prims: [{ ring: { rIn: D.hubR, rOut: D.hubR + 9, y0: base + 1, y1: top + 2, phi: [HUB_PHI - 6, 12] } }]
      }, common),
      Object.assign({
        id: 'loop-clamp-wall', moves: 'stationary', material: 'stainless-brushed', colour: '#aeb8c2',
        label: 'Band clamp at the wall (rubber-lined P-clips)',
        dims: 'two rubber-lined stainless P-clips on a bracket at the wall clamp, where the cables drop in from the conduit entry',
        prims: [{ ring: { rIn: D.wallR - 9, rOut: D.wallR, y0: base, y1: top + 2, phi: [WALL_PHI - 5, 10] } }]
      }, common),
      Object.assign({
        id: 'loop-band-riser', moves: 'rotating', colour: '#d0782b', edges: false,
        label: 'Band inner end: round the hub ring and up through a slot in the base disc',
        dims: `from the hub clamp up over the band and along the hub ring (r ${D.hubR + 4}, between the band's top and the disc) to phi ${RISE_PHI}, clear of the camera holder, then up through a slot in the base disc (to cut by MI) into the camera tube to the camera`,
        prims: [{ tube: { r: trunk.d / 2, curve: true, points: riserPts } }]
      }, common),
      Object.assign({
        id: 'loop-band-exit', moves: 'stationary', colour: '#d0782b', edges: false,
        label: 'Band outer end: up from the wall clamp and out through the main tube to the cable conduit',
        dims: `from the wall clamp out through a slot in the tray's wall ring, then up beyond the cam ring's reach (r 140) to the cable conduit's entry in the main tube at chain Y ${ENTRY_Y} (site ${y(ENTRY_Y)}, above the 200 mm reserve; a placeholder), ${WALL_PHI} deg off the box side, clear of the return collector`,
        prims: [{ tube: { r: trunk.d / 2, curve: true, points: [[inTray[0], yHigh, inTray[1]], [out1[0], yHigh, out1[1]], [over[0], yHigh + 6, over[1]], [over[0], ENTRY_Y - 8, over[1]], [entry[0], ENTRY_Y, entry[1]]] } }]
      }, common)
    );
    // A cable chain in place of the clipped band (user 2026-12-17), on its own winding and clamp
    // angles from its chain study: the printed chain (cable-chain.js, cassette-chain.js, layer
    // Cable chain) and the bought CPS015.15.R38 (cable-chain-cps.js, cassette-chain-cps.js, layer
    // Cable chain CPS015); either layer hides the band, its hub clamp and its riser (layer
    // cable-band).
    const r1 = (v) => Math.round(v * 10) / 10;
    const addChain = (KC, CC, o) => {
      const DC = KC.design;
      const rInC = DC.hubR + DC.t / 2;
      const rOutC = DC.wallR - DC.t / 2;
      const hubPhiC = WALL_PHI - (DC.L / rOutC + DC.w * (DC.L / rInC - DC.L / rOutC)) / D2R;
      const map3 = ([ex, ey], yy) => {
        const [X, Z] = P.at(Math.hypot(ex, ey), Math.atan2(ey, ex) / D2R + hubPhiC);
        return [X, yy, Z];
      };
      const chainPrims = (f) => CC.prims(f.pts, map3, base, K.cables);
      const strainC = KC.strain.map((s) => `${s.id.split(' (')[0]} ${s.range} %`).join(', ');
      const common = { lift: P.dz, layer: o.layer, kicker: o.kicker };
      parts.push(
        Object.assign({
          id: o.id, moves: 'flexible', colour: o.colour, edges: false, label: o.label,
          dims: `${o.dims}; over +-${KC.motion.check} deg the joints turn ${KC.joints.check.join('..')} deg against the stops ${KC.joints.stop.join('..')}; ` +
            `spiral r ${rInC}..${rOutC} (centre line ${DC.L} mm), winding ${DC.w}, clamps ${DC.aIn} / ${DC.aOut} deg off the tangent; over +-${KC.motion.travel} deg the smallest bend radius is ${KC.rMin} mm and the strain range ${strainC} (chain study ${KC.run})`,
          prims: chainPrims(KC.frames.find((f) => f.deg === 0)),
          morph: { degs: KC.frames.map((f) => f.deg), prims: KC.frames.map(chainPrims) }
        }, common),
        Object.assign({
          id: `${o.id}-clamp-hub`, moves: 'rotating', material: 'stainless-brushed', colour: '#aeb8c2',
          label: 'Chain end on the hub ring: the end piece screwed to a bracket, the cables in rubber-lined P-clips beside it',
          dims: `at phi ${Math.round(((hubPhiC % 360) + 360) % 360)} deg (home), ${DC.aIn} deg off the tangent; a third P-clip at the camera holder 50-100 mm from the USB-C socket, with a slack loop to it`,
          prims: [{ ring: { rIn: D.hubR, rOut: D.hubR + 9, y0: base + 1, y1: base + CC.h + 2, phi: [hubPhiC - 6, 12] } }]
        }, common),
        Object.assign({
          id: `${o.id}-riser`, moves: 'rotating', colour: '#d0782b', edges: false,
          label: 'Chain inner end: the cables round the hub ring and up through a slot in the base disc',
          dims: `from the hub clamp up over the chain and along the hub ring (r ${D.hubR + 4}) to phi ${RISE_PHI}, then up through the slot in the base disc into the camera tube to the camera`,
          prims: [{ tube: { r: trunk.d / 2, curve: true, points: riserFrom(hubPhiC, base + o.zTrunk, base + CC.h) } }]
        }, common)
      );
    };
    const KC = Wiring.cableCassetteChain;
    const CC = Wiring.cableChain;
    if (KC && CC) {
      const L = CC.LINK;
      addChain(KC, CC, {
        id: 'loop-chain', layer: 'cable-chain', kicker: 'Cable chain (alternative to the band)', colour: '#f2efe6',
        label: `Cable chain in the cassette: ${CC.count} printed links of ${L.pitch} mm on the spring steel strip`,
        dims: `links ${CC.t} mm across x ${CC.h} mm high, pitch ${L.pitch} mm, ${CC.count} links (${CC.length} mm on the pivot line) and two end pieces, printed in place in one piece on edge (pins vertical, ${L.holeClear} mm round the pins, ${L.gap} mm between the plates; iglidur I150, about ${Math.round(CC.volume() * CC.count * 1.3)} g a unit); ` +
          `cavity ${L.cavity} x ${r1(CC.clearZ)} mm between the ears: the 90 deg USB-C plug (${CC.PLUG.l} x ${CC.PLUG.w} x ${CC.PLUG.t} mm) passes on edge before the strip and the trunk are threaded; ` +
          `the cables on the pivot line, the 0.3 x 10 mm 1.4310 strip in a channel in the outer wall (an eye in each link's middle; clamped at the wall end, it slides up to about 11 mm at the hub end); ` +
          `bend stops ${r1(CC.stopDeg)} deg a joint towards the hub (radius ${L.stopR} mm) and ${L.reverseDeg} deg away from it`,
        zTrunk: CC.ear.z1 + 0.5 + usb.d + 0.5 + trunk.d / 2
      });
    }
    const KP = Wiring.cableCassetteChainCps;
    const CP = Wiring.cableChainCps;
    if (KP && CP) {
      const L = CP.LINK;
      addChain(KP, CP, {
        id: 'loop-cps', layer: 'cable-chain-cps', kicker: 'Cable chain CPS015 (alternative to the band)', colour: '#2b2d30',
        label: `Cable chain ${L.partNo} in the cassette: ${CP.count} links of ${L.pitch} mm on the spring steel strip`,
        dims: `bought chain, glass fibre reinforced polyamide, outer ${L.width} x ${L.height} mm, inner ${L.innerW} x ${L.innerH} mm, pitch ${L.pitch} mm, ${CP.count} links (${CP.length} mm); laid on its side: ${L.width} mm high, ${L.height} mm across the turn; ` +
          `open on both sides, so the cables are laid in; it bends towards the hub down to ${L.R} mm (${r1(CP.stopDeg)} deg a joint) and not back past straight; ` +
          `the 0.3 x 10 mm 1.4310 strip inside along its outer side (clamped at one end), the cables beside it; the side plates and the lids drawn to the outer and inner sizes, not to the maker's shapes`,
        zTrunk: (CP.h - L.innerW) / 2 + 0.5 + usb.d + 0.5 + trunk.d / 2
      });
    }
    if ((KC && CC) || (KP && CP)) ['loop-band', 'loop-clamp-hub', 'loop-band-riser'].forEach((id) => { parts.find((p) => p.id === id).layer = 'cable-band'; });
    return parts;
  }
  const riser = [[hubAt[0], yTrunk, hubAt[1]], [hubAt[0], DISC + 14, hubAt[1]]];
  const exitOut = P.at(140, WALL_PHI + 6);
  parts.push(
    Object.assign({
      id: 'loop-hub', moves: 'rotating', material: 'aluminium', colour: '#8e9398',
      label: 'Cassette hub ring on the base disc, round the gearbox',
      dims: `r ${D.hubR - 3}..${D.hubR}, Y ${y(base)}..${y(DISC)}, screwed under the disc; the band's inner end clamped on it at phi ${hubPhi} deg (home) and rising through a slot in the disc`,
      prims: [{ ring: { rIn: D.hubR - 3, rOut: D.hubR, y0: base, y1: DISC } }]
    }, common),
    Object.assign({
      id: 'loop-band-riser', moves: 'rotating', colour: '#d0782b', edges: false,
      label: 'Band inner end: up through the disc to the rotating side',
      dims: 'clamped on the hub ring, through a slot in the base disc up to the camera side',
      prims: [{ tube: { r: trunk.d / 2, points: riser } }]
    }, common),
    Object.assign({
      id: 'loop-wall', moves: 'stationary', material: 'aluminium', colour: '#8e9398',
      label: 'Cassette wall ring on the motor deck',
      dims: `r ${D.wallR}..${D.wallR + 2.5}, Y ${y(DECK)}..${y(DECK + 28)}; the band's outer end clamped on it at phi ${WALL_PHI} deg`,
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
      prims: [{ tube: { r: trunk.d / 2, points: [[wallAt[0], yTrunk, wallAt[1]], [exitOut[0], yTrunk, exitOut[1]], [exitOut[0], DECK - 40, exitOut[1]]] } }]
    }, common)
  );
  return parts;

  // The helical band (space helix): a stationary ramp (a printed spiral staircase shelf screwed to
  // the main tube) rising round the camera tube from HELIX_Y; the band rides on it in its clips
  // from the wall clamp at the ramp's foot (phi HELIX_PHI, the box side) to the clamp on the camera
  // tube past the ramp's top. The solver's frame is z up with angles from +x towards +y.
  function helixParts(P, K) {
    const D = K.design;
    const D2R = Math.PI / 180;
    const HELIX_Y = 450;
    const HELIX_PHI = 0;
    const RAMP_T = 3;
    const y = (v) => String(Math.round((v + P.dz) * 10) / 10);
    const place = ([x, yy, z]) => {
      const [X, Z] = P.at(Math.hypot(x, yy), Math.atan2(yy, x) / D2R + HELIX_PHI);
      return [X, HELIX_Y + z, Z];
    };
    const usb = K.cables[0];
    const trunk = K.cables[1];
    const half = (usb.d + 0.5 + trunk.d) / 2;
    const every = (pts) => pts.filter((q, i) => i % 2 === 0 || i === pts.length - 1);
    const tubeAt = (pts, dz, d) => ({ tube: { r: d / 2, curve: true, points: every(pts).map((q) => { const [X, Y, Z] = place(q); return [X, Y + dz, Z]; }) } });
    const band = (f) => [tubeAt(f.pts, -half + usb.d / 2, usb.d), tubeAt(f.pts, half - trunk.d / 2, trunk.d)];
    const home = K.frames.find((f) => f.deg === 0);
    // the ramp: a helicoid strip from the camera tube's clearance to the main tube's bore
    const r1 = 101.5 + 2;
    const r2 = 172;
    const steps = Math.ceil((D.turns * 360) / 5);
    const pts = [];
    const faces = [];
    for (let i = 0; i <= steps; i++) {
      const phi = (D.turns * 360 * i) / steps;
      const z = (D.p * phi) / 360;
      for (const [r, dz] of [[r1, 0], [r2, 0], [r2, -RAMP_T], [r1, -RAMP_T]]) {
        const [X, Z] = P.at(r, phi + HELIX_PHI);
        pts.push([X, HELIX_Y + z + dz, Z]);
      }
      if (i) {
        const a = 4 * (i - 1);
        const b = 4 * i;
        faces.push([a, b, b + 1, a + 1], [a + 1, b + 1, b + 2, a + 2], [a + 2, b + 2, b + 3, a + 3], [a + 3, b + 3, b, a]);
      }
    }
    const strain = K.strain.map((q) => `${q.id.split(' (')[0]} ${q.range} % (floor ${q.floor} %)`).join(', ');
    const common = { lift: P.dz, layer: 'cable-loop', kicker: 'Cable helix (study)' };
    const last = home.pts.length - 1;
    const tubeEnd = home.pts[last];
    const inner = place([tubeEnd[0] * 0.8, tubeEnd[1] * 0.8, tubeEnd[2]]);
    const wallEnd = home.pts[0];
    const outer = place([wallEnd[0] * 1.3, wallEnd[1] * 1.3, wallEnd[2]]);
    const top = HELIX_Y + D.p * D.turns;
    return [
      Object.assign({
        id: 'loop-band', moves: 'flexible', colour: '#d0782b', edges: false,
        label: `Cable band on the helical ramp: two cables stacked, ${K.L} mm`,
        dims: `from the wall clamp at the ramp's foot round ${D.turns} turns of the ramp (pitch ${D.p} mm) to the camera tube clamp ${D.dphiT} deg past the ramp's top and ${D.dzT} mm higher, clamps ${D.aB} / ${D.aT} deg; over +-${K.motion.travel} deg the smallest bend radius is ${K.rMin} mm, the strain range ${strain}, the twist rate swing ${K.twistRate} rad/m (loop study run ${K.run}); iglidur clips ride on the ramp`,
        prims: band(home),
        morph: { degs: K.frames.map((f) => f.deg), prims: K.frames.map(band) }
      }, common),
      Object.assign({
        id: 'loop-ramp', moves: 'stationary', colour: '#c9c2b0',
        label: 'Helical ramp (printed spiral staircase shelf) round the camera tube',
        dims: `${D.turns} turns at ${D.p} mm pitch, ${RAMP_T} mm thick, r ${r1}..${r2}, Y ${y(HELIX_Y - RAMP_T)}..${y(top)}, printed in segments and screwed to the main tube; the clips' feet slide on it`,
        prims: [{ mesh: { points: pts, faces } }]
      }, common),
      Object.assign({
        id: 'loop-band-riser', moves: 'rotating', colour: '#d0782b', edges: false,
        label: 'Band inner end: through a cut-out into the camera tube',
        dims: 'from the tube clamp through a cut-out in the camera tube up to the camera',
        prims: [{ tube: { r: trunk.d / 2, points: [place(tubeEnd), inner, [inner[0], inner[1] + 60, inner[2]]] } }]
      }, common),
      Object.assign({
        id: 'loop-band-exit', moves: 'stationary', colour: '#d0782b', edges: false,
        label: 'Band outer end: out through the main tube to the cable conduit',
        dims: 'from the wall clamp out through the main tube wall into the cable conduit towards the box; the entry is a placeholder',
        prims: [{ tube: { r: trunk.d / 2, points: [place(wallEnd), outer] } }]
      }, common)
    ];
  }
})();
