window.Wiring = window.Wiring || {};

// Bought cable chain CPS015.15.R38 (CPS, glass fibre reinforced polyamide, UL 94-HB, -30..+130 C;
// controlwell.com 2026-12-17), a third option for the cables of the cable cassette beside the
// clipped band and the printed chain (user 2026-12-17: is it possible at all). Pitch 15 mm, outer
// 21.6 x 13 mm, inner 15 x 10 mm, bending radius 38 mm to its centre line (the moving height of
// its U, 89 mm, is 2 x 38 + 13), open on both sides, so the cables are laid in. Laid on its side in
// the cassette: its width stands up (21.6 mm), its height lies across the turn (13 mm), the pivots
// vertical in the middle of the height; it bends towards the hub down to the 38 mm radius and not
// back past straight. It rides on the band's 0.3 x 10 mm spring steel strip, which gives the spiral
// its shape: the strip inside along its outer side, the two cables beside it. The side plates and
// the lids are drawn to the outer and inner sizes; their shapes are not the maker's.
Wiring.cableChainCps = (function () {
  'use strict';

  const D2R = Math.PI / 180;
  const K = Wiring.cableChain;
  const LINK = { partNo: 'CPS015.15.R38', pitch: 15, width: 21.6, height: 13, innerW: 15, innerH: 10, R: 38, reverseDeg: 0 };
  const t = LINK.height;
  const h = LINK.width;
  const centre = 0;
  const stopDeg = (2 * Math.asin(LINK.pitch / (2 * LINK.R))) / D2R;
  const band = Wiring.cableCassette && Wiring.cableCassette.design;
  const published = Wiring.cableCassetteChainCps && Wiring.cableCassetteChainCps.chain;
  const count = published ? published.count : band ? Math.round(band.L / LINK.pitch) : 60;
  const length = count * LINK.pitch;
  // contact thickness for the loop study: the link plus its sagitta where it wraps the hub
  const hubFace = band ? band.hubR : 64.5;
  const sag = (LINK.pitch * LINK.pitch) / (8 * (hubFace + t / 2));
  const tContact = Math.round((t + 2 * sag) * 100) / 100;
  // each side carries an outer link's plate outside an inner link's
  const PLATE = (LINK.width - LINK.innerW) / 4;
  const LID = (LINK.height - LINK.innerH) / 2;
  const channelN = LINK.innerH / 2 - 0.5;
  const stripZ = [h / 2 - 5, h / 2 + 5];

  const pivotLine = (pts) => K.offsetIn(pts, centre);
  const pivots = (line, n) => K.pivots(line, n, LINK.pitch);

  // The view's primitives along a band centre line: the links as one mesh (the plates of
  // alternate links one plate apart, the lids between them), the strip, the two cables.
  function prims(pts, map3, z0, cables, links) {
    const n = links || count;
    const line = pivotLine(pts);
    const pv = pivots(line, n);
    const points = [];
    const faces = [];
    const prism = (poly, frame, za, zb) => {
      const b = points.length;
      poly.forEach((q) => points.push(map3(frame(q), z0 + za)));
      poly.forEach((q) => points.push(map3(frame(q), z0 + zb)));
      const m = poly.length;
      const c = poly.reduce((a, q) => [a[0] + q[0] / m, a[1] + q[1] / m], [0, 0]);
      points.push(map3(frame(c), z0 + za), map3(frame(c), z0 + zb));
      for (let k = 0; k < m; k++) {
        const k1 = (k + 1) % m;
        faces.push([b + k, b + k1, b + m + k1, b + m + k]);
        faces.push([b + 2 * m, b + k1, b + k]);
        faces.push([b + 2 * m + 1, b + m + k, b + m + k1]);
      }
    };
    const r = t / 2;
    const plate = [];
    for (let k = 0; k <= 8; k++) {
      const a = -Math.PI / 2 + (Math.PI * k) / 8;
      plate.push([LINK.pitch + r * Math.cos(a), r * Math.sin(a)]);
    }
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI / 2 + (Math.PI * k) / 8;
      plate.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    const lids = [[[3, -r], [LINK.pitch - 3, -r], [LINK.pitch - 3, -r + LID], [3, -r + LID]], [[3, r - LID], [LINK.pitch - 3, r - LID], [LINK.pitch - 3, r], [3, r]]];
    for (let k = 0; k < n; k++) {
      const a = pv[k];
      const f = pv[k + 1];
      const l = Math.hypot(f[0] - a[0], f[1] - a[1]) || 1;
      const e = [(f[0] - a[0]) / l, (f[1] - a[1]) / l];
      let nv = [-e[1], e[0]];
      const mid = [(a[0] + f[0]) / 2, (a[1] + f[1]) / 2];
      if (nv[0] * mid[0] + nv[1] * mid[1] < 0) nv = [-nv[0], -nv[1]];
      const frame = (q) => [a[0] + e[0] * q[0] + nv[0] * q[1], a[1] + e[1] * q[0] + nv[1] * q[1]];
      const z = k % 2 ? PLATE : 0;
      prism(plate, frame, z, z + PLATE);
      prism(plate, frame, h - z - PLATE, h - z);
      lids.forEach((q) => prism(q, frame, 2 * PLATE, h - 2 * PLATE));
    }
    const every = (arr) => arr.filter((p, i) => i % 3 === 0 || i === arr.length - 1);
    const strip = K.offsetIn(line, -channelN);
    const sp = [];
    const sf = [];
    every(strip).forEach((q, i) => {
      sp.push(map3(q, z0 + stripZ[0]), map3(q, z0 + stripZ[1]));
      if (i) sf.push([2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1]);
    });
    const usb = cables[0];
    const trunk = cables[1];
    const floor = 2 * PLATE + 0.5;
    const zUsb = floor + usb.d / 2;
    const zTrunk = zUsb + usb.d / 2 + 0.5 + trunk.d / 2;
    // the cables in the middle of the room the strip leaves (n from the inner lid to the strip)
    const cableN = (-LINK.innerH / 2 + channelN - 0.5) / 2;
    const cableLine = K.offsetIn(line, -cableN);
    const tube = (d, zc) => ({ tube: { r: d / 2, curve: true, points: every(cableLine).map((q) => map3(q, z0 + zc)) } });
    return [
      { mesh: { points, faces }, colour: '#2b2d30' },
      { mesh: { points: sp, faces: sf }, material: 'stainless-brushed', colour: '#c2c8ce' },
      tube(usb.d, zUsb),
      tube(trunk.d, zTrunk)
    ];
  }

  return {
    LINK, t, tContact, h, centre, stopDeg, count, length, channelN, stripZ,
    lengthOf: K.lengthOf, offsetIn: K.offsetIn, pivotLine, pivots, jointAngles: K.jointAngles, prims
  };
})();
