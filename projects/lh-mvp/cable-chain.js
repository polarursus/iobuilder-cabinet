window.Wiring = window.Wiring || {};

// Cable chain, an alternative to the clipped band of the cable cassette (user 2026-12-17: a custom
// energy chain link, printable as one chain, durable, the USB-C plug passing through it). The
// cassette round the gearbox leaves 71 mm between the hub ring and the wall ring: a chain rolling
// through a U there would bend the cables through 11 / 16 % (USB / trunk), so the chain keeps the
// band's spiral and rides on the same 0.3 x 10 mm spring steel strip, which gives the spiral its
// shape. The links enclose the cables, stop the bend before the cables are hurt and slide on
// each other and on the floor with closed faces.
//
// One link in its own frame: s along the chain from its rear pivot (s 0) to its front pivot
// (s = pitch), n across in the plane of the turn (negative towards the hub), z up from the floor,
// the pivot axes vertical. The cables run on the pivot line (n 0) in the cavity, so their length
// does not change as the chain bends; the strip runs in a channel in the outer wall and slides
// there (it is clamped at one end of the chain only).
// - Plates at the bottom and the top, flush from link to link: the front end a disc round the
//   front pivot (the fork, with the pin holes), the rear end cut by an arc round the rear pivot
//   one gap wider, so neighbouring plates turn past each other.
// - The rear end's ears: a disc with a pin on each side round the rear pivot, inset one plate
//   and one gap from the plates and joined to them by a neck: the ears sit inside the previous
//   link's fork and the pins go through its holes (printed in place, standing as installed).
// - Side walls: the inner wall towards the hub, the outer wall with the lip, the strip channel
//   and an eye in the link's middle that guides the strip; the rear end of each wall is a
//   radial face that meets the previous link's front face at the bend stop (towards the hub at
//   the stop radius, away from it at the reverse angle); inside the previous link's fork the
//   walls keep one gap from its plates and their foot is chamfered at 45 deg for printing.
// - The cavity passes the 90 deg USB-C plug (EFB EBUSBC-USBC5GAK, efb-elektronik.de 2026-12-17:
//   26.9 x 16 x 7 mm; the USB-A end 26 x 12.5 x 7; cable 4.5 mm, bend radius 12 mm) on edge
//   between the ears, before the strip and the trunk are threaded.
Wiring.cableChain = (function () {
  'use strict';

  const D2R = Math.PI / 180;
  const PLUG = { l: 26.9, w: 16, t: 7, src: 'EFB EBUSBC-USBC5GAK (90 deg Type-C), efb-elektronik.de 2026-12-17' };
  const STRIP = { t: 0.3, h: 10 };
  const LINK = {
    pitch: 14,
    plate: 1.6,
    gap: 0.45,
    pinR: 1.75,
    holeClear: 0.35,
    earR: 3.3,
    cavity: 8,
    inner: 1.6,
    lip: 0.85,
    channel: 1.1,
    outerWall: 1.25,
    eye: { w: 0.6, l: 3 },
    plugClear: 1.4,
    // bend stops: towards the hub at this radius of the pivot line (0.9 of the band's smallest
    // radius over +-110 deg, 63.1 mm), away from it at this angle per joint
    stopR: 57,
    reverseDeg: 6
  };
  const nIn = -(LINK.cavity / 2 + LINK.inner);
  const nOut = LINK.cavity / 2 + LINK.lip + LINK.channel + LINK.outerWall;
  const t = Math.round((nOut - nIn) * 100) / 100;
  const centre = (nIn + nOut) / 2;
  const discR = Math.max(nOut, -nIn);
  const cutR = discR + LINK.gap;
  const ear = { z0: LINK.plate + LINK.gap, z1: 2 * LINK.plate + LINK.gap };
  const clearZ = PLUG.w + LINK.plugClear;
  const h = Math.round((clearZ + 2 * ear.z1) * 100) / 100;
  const stopDeg = LINK.pitch / LINK.stopR / D2R;
  const channelN = LINK.cavity / 2 + LINK.lip + LINK.channel / 2;
  const stripZ = [h / 2 - STRIP.h / 2, h / 2 + STRIP.h / 2];
  const band = Wiring.cableCassette && Wiring.cableCassette.design;
  // the links of the published chain study (cassette-chain.js), else as long as the band
  const published = Wiring.cableCassetteChain && Wiring.cableCassetteChain.chain;
  const count = published ? published.count : band ? Math.round(band.L / LINK.pitch) : 64;
  const length = count * LINK.pitch;
  // Thickness for the loop study's contacts: the links' straight walls lie inside the circle of
  // their pivots by the sagitta of a link, most where the chain wraps the hub, so the band the
  // study solves is that much thicker on each side.
  const hubFace = band ? band.hubR : 64.5;
  const sag = (LINK.pitch * LINK.pitch) / (8 * (hubFace - nIn));
  const tContact = Math.round((t + 2 * sag) * 100) / 100;

  // The plate outline in the link frame, closed, counter-clockwise from the outer edge.
  function outline(seg) {
    const pts = [];
    const sOut = Math.sqrt(cutR * cutR - nOut * nOut);
    const sIn = Math.sqrt(cutR * cutR - nIn * nIn);
    const aFront = Math.asin(nIn / discR);
    const aRear0 = Math.atan2(nIn, sIn);
    const aRear1 = Math.atan2(nOut, sOut);
    pts.push([sOut, nOut]);
    const nf = seg || 10;
    for (let k = 0; k <= nf; k++) {
      const a = Math.PI / 2 + (aFront - Math.PI / 2) * (k / nf);
      pts.push([LINK.pitch + discR * Math.cos(a), discR * Math.sin(a)]);
    }
    if (Math.abs(pts[pts.length - 1][1] - nIn) > 1e-6) pts.push([LINK.pitch + Math.sqrt(discR * discR - nIn * nIn), nIn]);
    const nr = seg ? Math.max(4, Math.round(seg * 0.8)) : 8;
    for (let k = 0; k < nr; k++) {
      const a = aRear0 + (aRear1 - aRear0) * (k / nr);
      pts.push([cutR * Math.cos(a), cutR * Math.sin(a)]);
    }
    return pts;
  }

  // The side walls in the link frame: [s, n] quads (rear faces radial from the rear pivot).
  function walls() {
    const tanHi = Math.tan(stopDeg * D2R);
    const tanLo = Math.tan(LINK.reverseDeg * D2R);
    const c = LINK.cavity / 2;
    return [
      [[c * tanHi, -c], [LINK.pitch, -c], [LINK.pitch, nIn], [-nIn * tanHi, nIn]],
      [[c * tanLo, c], [nOut * tanLo, nOut], [LINK.pitch, nOut], [LINK.pitch, c]]
    ];
  }

  // Volume of one link, cm3, from the outline, the walls less the strip channel and the ears (the
  // holes and the chamfers left out: a few per cent over the solid of tools/chain-brep.py).
  function volume() {
    const o = outline(24);
    let a = 0;
    for (let i = 0; i < o.length; i++) {
      const p = o[i];
      const q = o[(i + 1) % o.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    const plates = 2 * Math.abs(a / 2) * LINK.plate;
    const quad = (w) => {
      let s = 0;
      for (let i = 0; i < 4; i++) s += w[i][0] * w[(i + 1) % 4][1] - w[(i + 1) % 4][0] * w[i][1];
      return Math.abs(s / 2);
    };
    const sides = walls().reduce((v, w) => v + quad(w), 0) * (h - 2 * LINK.plate);
    const ears = 2 * (Math.PI * LINK.earR * LINK.earR + 2 * LINK.earR * cutR) * LINK.plate + 2 * Math.PI * LINK.pinR * LINK.pinR * LINK.plate;
    const channel = LINK.channel * (STRIP.h + 0.6) * LINK.pitch - (LINK.channel - LINK.eye.w) * (STRIP.h + 0.6) * LINK.eye.l;
    return (plates + sides + ears - channel) / 1000;
  }

  // Points of a polyline in the turn's plane (the tower axis at the origin) moved by d towards
  // the axis.
  function offsetIn(pts, d) {
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      if (n[0] * -p[0] + n[1] * -p[1] < 0) n = [-n[0], -n[1]];
      return [p[0] + n[0] * d, p[1] + n[1] * d];
    });
  }

  const lengthOf = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

  // The pivot line of a band centre line: the chain's thickness centre is `centre` outwards of it.
  const pivotLine = (pts) => offsetIn(pts, centre);

  // The pivots along a pivot line, `pitch` apart by chord from its start (the chain's links are
  // rigid, so each pivot is where a circle of the pitch round the last one meets the line). The
  // pitch is this link's unless given (another chain, cable-chain-cps.js).
  function pivots(line, n, pitch) {
    const P = pitch || LINK.pitch;
    const out = [line[0]];
    let j = 1;
    for (let k = 1; k <= n; k++) {
      const c = out[k - 1];
      let found = null;
      while (j < line.length) {
        const p = line[j];
        if (Math.hypot(p[0] - c[0], p[1] - c[1]) >= P) {
          const a = line[j - 1];
          let lo = 0;
          let hi = 1;
          for (let it = 0; it < 40; it++) {
            const m = (lo + hi) / 2;
            const q = [a[0] + (p[0] - a[0]) * m, a[1] + (p[1] - a[1]) * m];
            if (Math.hypot(q[0] - c[0], q[1] - c[1]) < P) lo = m; else hi = m;
          }
          found = [a[0] + (p[0] - a[0]) * hi, a[1] + (p[1] - a[1]) * hi];
          break;
        }
        j++;
      }
      if (!found) {
        const a = line[line.length - 2];
        const b = line[line.length - 1];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        found = [c[0] + ((b[0] - a[0]) / l) * P, c[1] + ((b[1] - a[1]) / l) * P];
      }
      out.push(found);
    }
    return out;
  }

  // Signed joint angles (deg, positive towards the axis) between the links through the pivots.
  function jointAngles(pv) {
    const out = [];
    for (let k = 1; k < pv.length - 1; k++) {
      const a = Math.atan2(pv[k][1] - pv[k - 1][1], pv[k][0] - pv[k - 1][0]);
      const b = Math.atan2(pv[k + 1][1] - pv[k][1], pv[k + 1][0] - pv[k][0]);
      let d = b - a;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      // the axis on the left of the travel: a left turn (d > 0) is towards it
      const mid = [(pv[k - 1][0] + pv[k + 1][0]) / 2, (pv[k - 1][1] + pv[k + 1][1]) / 2];
      const axisLeft = Math.cos(a) * -mid[1] - Math.sin(a) * -mid[0] >= 0;
      out.push((d / D2R) * (axisLeft ? 1 : -1));
    }
    return out;
  }

  // The view's primitives along a band centre line: the links as one mesh, the strip in its
  // channel, the two cables on the pivot line. map3([x, y], z) gives the tower point of a point
  // of the plane at height z.
  function prims(pts, map3, z0, cables, links) {
    const n = links || count;
    const line = pivotLine(pts);
    const pv = pivots(line, n);
    const o = outline(10);
    const ws = walls();
    const points = [];
    const faces = [];
    // a prism of a polygon fanned from c (the plate is not star-shaped round any point because of
    // its rear notch: fanned from the front pivot a sliver under 0.1 mm crosses the notch)
    const prism = (poly, frame, za, zb, c) => {
      const b = points.length;
      poly.forEach((q) => points.push(map3(frame(q), z0 + za)));
      poly.forEach((q) => points.push(map3(frame(q), z0 + zb)));
      const n = poly.length;
      let cs = 0;
      let cn = 0;
      poly.forEach((q) => { cs += q[0] / n; cn += q[1] / n; });
      if (c) [cs, cn] = c;
      points.push(map3(frame([cs, cn]), z0 + za), map3(frame([cs, cn]), z0 + zb));
      const cb = b + 2 * n;
      for (let k = 0; k < n; k++) {
        const k1 = (k + 1) % n;
        faces.push([b + k, b + k1, b + n + k1, b + n + k]);
        faces.push([cb, b + k1, b + k]);
        faces.push([cb + 1, b + n + k, b + n + k1]);
      }
    };
    for (let k = 0; k < n; k++) {
      const r = pv[k];
      const f = pv[k + 1];
      const l = Math.hypot(f[0] - r[0], f[1] - r[1]) || 1;
      const e = [(f[0] - r[0]) / l, (f[1] - r[1]) / l];
      let nv = [-e[1], e[0]];
      const mid = [(r[0] + f[0]) / 2, (r[1] + f[1]) / 2];
      if (nv[0] * mid[0] + nv[1] * mid[1] < 0) nv = [-nv[0], -nv[1]];
      const frame = (q) => [r[0] + e[0] * q[0] + nv[0] * q[1], r[1] + e[1] * q[0] + nv[1] * q[1]];
      prism(o, frame, 0, LINK.plate, [LINK.pitch, centre]);
      prism(o, frame, h - LINK.plate, h, [LINK.pitch, centre]);
      ws.forEach((w) => prism(w, frame, LINK.plate, h - LINK.plate));
    }
    const every = (arr) => arr.filter((p, i) => i % 3 === 0 || i === arr.length - 1);
    const strip = offsetIn(line, -channelN);
    const sp = [];
    const sf = [];
    every(strip).forEach((q, i) => {
      sp.push(map3(q, z0 + stripZ[0]), map3(q, z0 + stripZ[1]));
      if (i) sf.push([2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1]);
    });
    const usb = cables[0];
    const trunk = cables[1];
    const zUsb = ear.z1 + 0.5 + usb.d / 2;
    const zTrunk = zUsb + usb.d / 2 + 0.5 + trunk.d / 2;
    const tube = (d, z) => ({ tube: { r: d / 2, curve: true, points: every(line).map((q) => map3(q, z0 + z)) } });
    return [
      { mesh: { points, faces }, colour: '#f2efe6' },
      { mesh: { points: sp, faces: sf }, material: 'stainless-brushed', colour: '#c2c8ce' },
      tube(usb.d, zUsb),
      tube(trunk.d, zTrunk)
    ];
  }

  return {
    PLUG, STRIP, LINK, nIn, nOut, t, tContact, h, centre, discR, cutR, ear, clearZ, stopDeg, channelN, stripZ, count, length,
    outline, walls, volume, offsetIn, lengthOf, pivotLine, pivots, jointAngles, prims
  };
})();
