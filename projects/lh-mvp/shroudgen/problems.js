// The genetic runs on the optics shroud (tools/shroudgen-run.js): each turns a gene vector into
// the design options of tower-shroud.js make(opts) and scores it (lower is better).
//   air     the gills and the vertical leg's bore: the curtain air out with little back
//           pressure, past the mirror and the lens front (air.js)
//   optics  the horizontal leg's bore and where it passes into the window's square, the saw
//           teeth, the half tube's rings: the light scattered onto the lens front (optics.js)
//   gills   the gills and the vertical leg's bore again, the rest as tuned: the air score plus
//           the light scattered onto the lens front against the starting design's (GILLS)
'use strict';

const air = require('./air.js');

// Where gills may go (angles about the beam, 0 at the top, 90 towards +x): not in the bottom
// sector over the lens and the mirror line; side gills short of the vertical leg (the leg's side
// walls, r 77.5, end where they enter its bore), top gills up to z -85 (the top ends under the
// mirror at z -81); hoods clear of the window end (z -155).
const ZONE = { bottom: [125, 235], sideR: 77.5, sideSpare: 3, topMax: -85, topHalf: 45, zMin: -155 };
// Gills come in pairs mirrored about the vertical plane through the beam (a -> 360 - a).
const GILL_PAIRS = 3;

function decodeGills(x) {
  const gills = [];
  for (let k = 0; k < GILL_PAIRS; k++) {
    const [zc, w, ac, span] = x.slice(1 + 4 * k, 5 + 4 * k);
    if (span < 10) continue;
    const a0 = Math.round(ac - span / 2);
    const a1 = Math.round(ac + span / 2);
    const ww = Math.round(w * 2) / 2;
    const z0 = Math.round((zc - ww / 2) * 2) / 2;
    gills.push({ z0, w: ww, a0, a1 }, { z0, w: ww, a0: 360 - a1, a1: 360 - a0 });
  }
  return gills;
}

// Penalty for gills outside their zone or overlapping (their hoods with 6 deg and 2 mm to spare).
function gillPenalty(gills, overOf, vlegR) {
  const sideMax = -Math.sqrt(vlegR * vlegR - ZONE.sideR * ZONE.sideR) - ZONE.sideSpare;
  let pen = 0;
  const inBottom = (a) => {
    const m = ((a % 360) + 360) % 360;
    return m > ZONE.bottom[0] && m < ZONE.bottom[1];
  };
  const foot = gills.map((g) => {
    const o = overOf(g);
    return { z0: g.z0 - o - 1, z1: g.z0 + g.w + o + 1, a0: g.a0 - 6, a1: g.a1 + 6 };
  });
  gills.forEach((g, i) => {
    for (let a = g.a0; a <= g.a1; a += 2) if (inBottom(a)) pen += 1;
    const mid = (((g.a0 + g.a1) / 2) % 360 + 360) % 360;
    const top = mid < ZONE.topHalf || mid > 360 - ZONE.topHalf;
    const zMax = top ? ZONE.topMax : sideMax;
    pen += Math.max(0, foot[i].z1 - zMax) + Math.max(0, ZONE.zMin - foot[i].z0);
    for (let j = 0; j < i; j++) {
      const f = foot[i];
      const h = foot[j];
      const dz = Math.min(f.z1, h.z1) - Math.max(f.z0, h.z0);
      if (dz <= 0) continue;
      const ov = (a, b) => Math.min(a.a1, b.a1) - Math.max(a.a0, b.a0);
      const da = Math.max(ov(f, h), ov(f, { a0: h.a0 + 360, a1: h.a1 + 360 }), ov({ a0: f.a0 + 360, a1: f.a1 + 360 }, h));
      if (da > 0) pen += dz * da * 0.05;
    }
  });
  return pen;
}

const AIR = {
  genes: [{ lo: 85.5, hi: 91 }].concat(...Array.from({ length: GILL_PAIRS }, () => [
    { lo: -150, hi: -45 }, { lo: 3, hi: 8 }, { lo: 8, hi: 120 }, { lo: 0, hi: 50 }
  ])),
  decode(x) {
    return { vleg: { rIn: Math.round(x[0] * 10) / 10 }, gills: decodeGills(x) };
  },
  // (1 - flushing) + back pressure over 2 Pa + a little for the slot area (light, strength).
  score(S, x) {
    const opts = AIR.decode(x);
    const d = S.make(opts);
    const r = air.solve(d);
    const area = r.outlets.filter((o) => o.kind === 'gill').reduce((s, o) => s + o.area, 0) * 1e6;
    const pen = gillPenalty(d.GILLS, d.overOf, d.VL.rIn);
    return { f: (1 - r.flush) + Math.max(0, r.p - air.PMAX) / air.PMAX + 0.02 * (area / 1000) + 10 * pen, p: r.p, flush: r.flush, area, pen, opts, outlets: r.outlets.map((o) => ({ kind: o.kind, m3h: o.q * 3600, g: o.g })) };
  }
};

const OPTICS = {
  genes: [{ lo: 72.5, hi: 80 }, { lo: -145, hi: -60 }, { lo: 0, hi: 2 }, { lo: 1.5, hi: 5 }, { lo: 3, hi: 10 }],
  decode(x, fixed) {
    return Object.assign({}, fixed || {}, {
      leg: { rIn: Math.round(x[0] * 10) / 10, morph: Math.round(x[1]) },
      tooth: { depth: Math.round(x[2] * 10) / 10, pitch: Math.round(x[3] * 10) / 10 },
      rings: { pitch: Math.round(x[4] * 2) / 2 }
    });
  },
  // The teeth's tips stay outside the beam (r 72.3 with its field).
  penalty(x) {
    return Math.max(0, 72.3 - (x[0] - x[2])) * 2000;
  }
};

// The gills for the air and the light together: AIR's genes; the air score plus LAMBDA times the
// stray light score relative to the starting design's (so 10 % less light is worth 5 % more of
// the curtain past the mirror). Designs with gills outside their zone are not traced.
const GILLS = {
  LAMBDA: 0.5,
  genes: AIR.genes,
  decode: AIR.decode,
  // Genes of a design's vertical leg bore and gills (the pairs as decodeGills makes them).
  encode(vleg, gills) {
    const x = [vleg.rIn];
    for (let k = 0; k < GILL_PAIRS; k++) {
      const g = gills[2 * k];
      x.push(...(g ? [g.z0 + g.w / 2, g.w, (g.a0 + g.a1) / 2, g.a1 - g.a0] : [-100, 5, 60, 0]));
    }
    return x;
  },
  score(air, opt, ref) {
    return air.f + (air.pen > 0 ? 1 : GILLS.LAMBDA * (opt / ref));
  }
};

module.exports = { AIR, OPTICS, GILLS, ZONE };
