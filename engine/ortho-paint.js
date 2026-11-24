window.Wiring = window.Wiring || {};

// Mapped paint lines checked against the site's orthophoto (site-ortho.js), so a line is drawn
// once: where the photo shows the line, it is drawn sharp on top of it, moved across onto the
// photographed line; where the photo shows pavement without paint, it is left out (the map is
// older or coarser than the photo); where the photo does not cover the line or its pixels are too
// coarse to show it, the line stays as mapped.
// The test is a ridge across the line: at some offset within +-REACH, the photo's paint measure
// (yellow: (r + g) / 2 - b; white: brightness), averaged along the line over +-AVERAGE m, stands
// above both sides SIDE m away by more than the kind's threshold. A stretch of line counts as
// shown where enough of the tests around it pass (WINDOW); runs shorter than MIN_RUN are dropped.
//   confirm(points, kind, sample, stats) -> [[[x, z], ...], ...] the runs to draw
//     points  the mapped line in plan mm; kind 'yellow' | 'white'
//     sample  (x, z) plan mm -> [r, g, b] sRGB 0..255 with .pixel (m), or null
//     stats   optional totals in m: { checked, kept, dropped, unchecked, moved }
Wiring.orthoPaint = (function () {
  'use strict';

  const MM = 1000;
  const STEP = 0.5;
  const REACH = 0.6;
  const SIDE = 0.6;
  const OFFSET = 0.2;
  const AVERAGE = 1;
  const MAX_PIXEL = 0.45;
  const THRESHOLD = { yellow: 2, white: 4 };
  const WINDOW = 2;
  const SHARE = 0.4;
  const MIN_RUN = 1.5;

  const measure = {
    yellow: (c) => (c[0] + c[1]) / 2 - c[2],
    white: (c) => (c[0] + c[1] + c[2]) / 3
  };

  // the line resampled every STEP m: position, unit direction
  function resample(points) {
    const out = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1) continue;
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const n = Math.max(1, Math.ceil(len / (STEP * MM)));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        out.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d });
      }
    }
    return out;
  }

  function confirm(points, kind, sample, stats) {
    const m = measure[kind] || measure.white;
    const thr = THRESHOLD[kind] || THRESHOLD.white;
    const S = resample(points);
    const add = (key, v) => { if (stats) stats[key] = (stats[key] || 0) + v; };
    if (S.length < 2) return [points];
    // the photo's paint measure across the line at every sample, offsets -REACH - SIDE .. +REACH + SIDE
    const K = Math.round((REACH + SIDE) / OFFSET);
    const profiles = S.map((s) => {
      const q = [-s.d[1], s.d[0]];
      const c0 = sample(s.p[0], s.p[1]);
      if (!c0 || c0.pixel > MAX_PIXEL) return null;
      const out = [];
      for (let k = -K; k <= K; k++) {
        const c = sample(s.p[0] + q[0] * k * OFFSET * MM, s.p[1] + q[1] * k * OFFSET * MM);
        if (!c) return null;
        out.push(m(c));
      }
      return out;
    });
    // per sample, on the profile averaged along +-AVERAGE m of the line (paint is faint in a
    // 0.2 m photo, the average lifts it out of the noise): 1 shown, 0 not shown, -1 not
    // checkable; the offset across where it shows (m)
    const a = Math.round(AVERAGE / STEP);
    const side = Math.round(SIDE / OFFSET);
    const state = S.map((s, i) => {
      if (!profiles[i]) return { v: -1, o: 0 };
      const P = new Array(2 * K + 1).fill(0);
      let n = 0;
      for (let k = Math.max(0, i - a); k <= Math.min(S.length - 1, i + a); k++) {
        if (!profiles[k]) continue;
        profiles[k].forEach((v, j) => { P[j] += v; });
        n++;
      }
      let best = -Infinity;
      let bestO = 0;
      for (let j = side; j < P.length - side; j++) {
        const ridge = Math.min(P[j] - P[j - side], P[j] - P[j + side]) / n;
        if (ridge > best) {
          best = ridge;
          bestO = (j - K) * OFFSET;
        }
      }
      return { v: best > thr ? 1 : 0, o: bestO };
    });
    if (state.every((s) => s.v < 0)) {
      add('unchecked', S.length * STEP);
      return [points];
    }
    const w = Math.round(WINDOW / STEP);
    const on = state.map((s, i) => {
      if (s.v < 0) return true;
      let pass = 0;
      let n = 0;
      for (let k = Math.max(0, i - w); k <= Math.min(state.length - 1, i + w); k++) {
        if (state[k].v < 0) continue;
        n++;
        if (state[k].v === 1) pass++;
      }
      return n > 0 && pass / n >= SHARE;
    });
    const runs = [];
    let cur = null;
    on.forEach((v, i) => {
      if (v) {
        if (!cur) runs.push(cur = []);
        cur.push(i);
      } else cur = null;
    });
    const out = [];
    state.forEach((s) => {
      if (s.v < 0) add('unchecked', STEP);
      else add('checked', STEP);
    });
    runs.forEach((idx) => {
      if (idx.length * STEP < MIN_RUN) return;
      // move the run onto the photographed line: the median offset of its passing tests
      const offs = idx.filter((i) => state[i].v === 1).map((i) => state[i].o).sort((a, b) => a - b);
      const o = offs.length ? offs[Math.floor(offs.length / 2)] : 0;
      if (o) add('moved', idx.filter((i) => state[i].v >= 0).length * STEP);
      // every second sample (1 m) is enough to draw the line
      const pts = idx.filter((i, k) => k % 2 === 0 || k === idx.length - 1).map((i) => {
        const s = S[i];
        return [s.p[0] - s.d[1] * o * MM, s.p[1] + s.d[0] * o * MM];
      });
      if (pts.length >= 2) out.push(pts);
      add('kept', idx.filter((i) => state[i].v >= 0).length * STEP);
    });
    if (stats) stats.dropped = Math.max(0, (stats.checked || 0) - (stats.kept || 0));
    return out;
  }

  return { confirm };
})();
