window.Wiring = window.Wiring || {};

// Overview connection map, scale: millimetres to pixels along one axis, at a base scale plus
// extra room inside the bands that need it (a duct or gap whose conductors do not fit at the
// base scale). The extra of a band is spread evenly across it, so order and proportions
// elsewhere stay as built; everything beyond the band moves by the extra.
Wiring.mapStretch = (function () {
  'use strict';

  // needs: [{ lo, hi, px }] = the band [lo, hi] (mm) must span at least px pixels.
  function create(scale, origin, needs) {
    const ramps = [];
    const extra = (v) => ramps.reduce((a, r) => a + r.px * Math.min(1, Math.max(0, (v - r.lo) / (r.hi - r.lo))), 0);
    const map = (v) => scale * (v - origin) + extra(v);
    needs
      .filter((n) => n.hi - n.lo > 1e-6)
      .sort((a, b) => (a.hi - a.lo) - (b.hi - b.lo))
      .forEach((n) => {
        const have = map(n.hi) - map(n.lo);
        if (have < n.px) ramps.push({ lo: n.lo, hi: n.hi, px: n.px - have });
      });
    map.extraTotal = ramps.reduce((a, r) => a + r.px, 0);
    map.ramps = ramps;
    return map;
  }

  return { create };
})();
