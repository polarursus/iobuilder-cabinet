// Air through the optics shroud for a set of gills (projects/lh-mvp/tower-shroud.js make(opts)):
// a network with one plenum. The window curtain (the clamp frame's 160 x 7 mm slot blowing up the
// pane) has nowhere to go but into the shroud, which seals on the frame; it leaves through the
// gills and through the gap between the lens front and the skirt. Each outlet takes
// dp = 1/2 rho K Q^2 / A^2 per resistance on its way; the plenum pressure balances the curtain.
//   gill: the slot (A = w x arc at the outer wall, K 1.5: through a 2.5 mm sharp-edged wall and
//         into the hood), then the hood's two open ends (A = 2 x gap x hood arc, K 1.0 each way)
//   lens gap: the annulus between the lens front (r 83.4) and the vertical leg's skirt over
//         280 deg, 18 mm long (K 1.7: entry, friction, exit); a skirt that reaches on past the
//         lens front down to the rotating tube (the camera's) leads it into that tube: about
//         +0.1 for the longer, mostly wider annulus. The tube's pressure is taken as the head's
//         (the camera branch already blows down it); the coupled study tells the difference.
// Flushing: the share of the curtain that leaves past the mirror, each outlet weighted by how far
// from the window it lies along the leg (0 at the window, 1 at the mirror's middle, z -20); the
// lens gap counts 1 (the air passes the mirror and the lens front to reach it).
// Placeholders: the curtain flow (24 m3/h: 0.74 of the head's air in the coupled study, the rest
// to the camera), the loss coefficients (textbook values for sharp edges and turns).
'use strict';

const RHO = 1.16;
const CURTAIN = 24 / 3600;
const SLOT = { K: 1.5 };
const HOOD = { K: 1.0, gap: 3, extra: 8 };
const LENS = { r: 83.4, span: 280, K: 1.7, front: 944, Klong: 0.1 };
const Z = { window: -159.5, mirror: -20 };
const PMAX = 2;

// d: the shroud for the design (tower-shroud.js make): its gills, its leg's outer wall, its
// vertical leg's bore.
function outlets(d) {
  const gills = d.GILLS;
  const wallAt = (z, a) => {
    const L = d.legAt(z);
    const n = L.rOut.length;
    const f = ((((a % 360) + 360) % 360) / 360) * n;
    const i = Math.floor(f) % n;
    return L.rOut[i] + (f - Math.floor(f)) * (L.rOut[(i + 1) % n] - L.rOut[i]);
  };
  const list = gills.map((g) => {
    const rWall = wallAt(g.z0 + g.w / 2, (g.a0 + g.a1) / 2);
    const arc = ((g.a1 - g.a0) * Math.PI) / 180;
    const As = g.w * arc * rWall * 1e-6;
    const Ah = 2 * HOOD.gap * ((g.a1 - g.a0 + HOOD.extra) * Math.PI / 180) * (rWall + HOOD.gap + 1) * 1e-6;
    const k = 0.5 * RHO * (SLOT.K / (As * As) + HOOD.K / (Ah * Ah));
    const s = Math.min(1, Math.max(0, (g.z0 + g.w / 2 - Z.window) / (Z.mirror - Z.window)));
    return { kind: 'gill', g, k, s, area: As };
  });
  const rIn = d.VL.rIn;
  const A = (rIn - LENS.r) * Math.PI * (rIn + LENS.r) * (LENS.span / 360) * 1e-6;
  const K = LENS.K + (d.VL.skirt < LENS.front ? LENS.Klong : 0);
  list.push({ kind: 'lens gap', k: (0.5 * RHO * K) / (A * A), s: 1, area: A });
  return list;
}

// Plenum pressure and flows for a design.
function solve(d) {
  const out = outlets(d);
  const total = (p) => out.reduce((s, o) => s + Math.sqrt(p / o.k), 0);
  let lo = 0;
  let hi = 1;
  while (total(hi) < CURTAIN) hi *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (total(mid) < CURTAIN) lo = mid;
    else hi = mid;
  }
  const p = (lo + hi) / 2;
  out.forEach((o) => { o.q = Math.sqrt(p / o.k); });
  const flush = out.reduce((s, o) => s + o.q * o.s, 0) / CURTAIN;
  return { p, flush, outlets: out };
}

module.exports = { solve, CURTAIN, PMAX, Z };
