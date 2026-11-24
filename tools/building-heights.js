#!/usr/bin/env node
'use strict';
// Measures the buildings of a project's OpenStreetMap site from a surface model: the height of
// every mapped outline as the surface model (DOM, 1 m, scenery.js terrain.dom) minus the ground
// (the DGM tiles, terrain.dgm; where they do not reach, the 10th percentile of the surface in a
// band 2-6 m outside the outline), sampled every metre inside the outline and 1 m in from its edge
// (0.5 m for small buildings). Only outlines are measured, so vehicles and aircraft on the aprons
// count nowhere; inside an outline the medians pass over roof units and parapets.
// The roof form, only where the data shows it clearly (engine/building-roof.js draws it):
//   dome      a tank (storage_tank, silo) whose centre stands 0.4 m or more over its rim
//   sawtooth  rows of north lights: the profile along one axis of the building's rectangle
//             repeats (autocorrelation 0.5 or more at a period of 5-25 m, at least three periods,
//             0.8 m or more from low to high) with one steep face per period
//   gable     a ridge along one axis: height = ridge - k |across| fits at least 55 % better than
//             a flat roof, k at least 0.12 and 0.8 m or more from eaves to ridge
//   levels    a complex of parts at different heights (the 90th or 10th percentile more than
//             3 m from the median, 600 m2 or more): medians on a 4 m grid of the building's
//             rectangle, clustered into the fewest levels (2 to 6, one-dimensional k-means) whose
//             cells lie within 1.2 m RMS of their level (a level under 4 % of the cells joins its
//             nearest); cells the inset left empty take their neighbours' level; a lowest level
//             under 2.5 m is open ground inside the outline (open: the outline is not drawn, only
//             the parts)
//   flat      otherwise, at the median
// An outline where the surface stands under 2 m above the ground at its 90th percentile is
// absent in the surface model (gone, not yet built, or a mapping error): the map's rule height
// stays. Output: terrain.buildings (JSON, per way id, metres), committed; the tiles stay in raw/.
// Usage: node tools/building-heights.js [projects/<id>] [--show <way id> ...]
const fs = require('fs');
const path = require('path');

const project = process.argv.find((a) => a.startsWith('projects/')) || 'projects/lh-mvp';
process.env.CABINET_PROJECT = project;
const modules = require('./lib/modules');
const G = require('./lib/geotiff.js');
const { utm, tangent } = require('./lib/utm.js');
const W = modules.load(['scenery.js', 'osm-site.js', 'building-roof.js']);
const S = W.scenery;
const T = S.terrain || {};
if (!T.dom || !T.buildings) {
  console.error(`${project}/scenery.js terrain has no dom tiles or no buildings file`);
  process.exit(1);
}
const show = process.argv.flatMap((a, i, all) => (all[i - 1] === '--show' ? [Number(a)] : []));
const ROOT = modules.ROOT;
const raw = path.join(ROOT, path.dirname(T.file), 'raw');
const zone = T.utmZone || 32;

// features as the page builds them: the extract and its near-field detail, each element once
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
let features = W.osmSite.parse(read(S.osm.file), S.location, S.north, S.osm.radius || 2000);
if (S.osm.detail) features = W.osmSite.merge(features, W.osmSite.parse(read(S.osm.detail.file), S.location, S.north, S.osm.detail.radius || 300));
const nl = Math.hypot(S.north[0], S.north[1]);
const n = [S.north[0] / nl, S.north[1] / nl];
const e = [-n[1], n[0]];
const toLL = tangent(S.location.lat, S.location.lon);
// plan mm -> UTM m
const toUtm = (x, z) => utm(...toLL((x * e[0] + z * e[1]) / 1000, (x * n[0] + z * n[1]) / 1000), zone);

const dom = T.dom.map((f) => G.read(path.join(raw, f)));
const dgm = (T.dgm || []).map((f) => G.read(path.join(raw, f)));
function bilinear(r, X, Y) {
  const x = (X - r.origin[0]) / r.pixel[0] - 0.5;
  const y = (r.origin[1] - Y) / r.pixel[1] - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 + 1 >= r.width || y0 + 1 >= r.height) return null;
  const fx = x - x0;
  const fy = y - y0;
  const v = (i, j) => r.data[j * r.width + i];
  const q = [v(x0, y0), v(x0 + 1, y0), v(x0, y0 + 1), v(x0 + 1, y0 + 1)];
  if (q.some((a) => a === r.nodata || a < -1000 || Number.isNaN(a))) return null;
  return q[0] * (1 - fx) * (1 - fy) + q[1] * fx * (1 - fy) + q[2] * (1 - fx) * fy + q[3] * fx * fy;
}
const at = (tiles, X, Y) => {
  for (const r of tiles) {
    const v = bilinear(r, X, Y);
    if (v !== null) return v;
  }
  return null;
};

const S2 = W.osmSite;
const R = W.buildingRoof;
const pct = (v, p) => {
  const s = v.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
};
const r1 = (v) => Math.round(v * 10) / 10;
const edgeDist = (p, a) => Math.min(...a.rings.map((ring) => S2.distToLine(p, ring.concat([ring[0]])).d));

function measure(a) {
  const ring = a.rings[0];
  const b = S2.bounds(ring);
  const area = Math.abs(S2.ringArea(ring)) / 1e6;
  const inset = (area < 60 ? 0.5 : 1) * 1000;
  const step = 1000;
  const pts = [];
  let ringGround = null;
  for (let x = b[0] + step / 2; x < b[2]; x += step) {
    for (let z = b[1] + step / 2; z < b[3]; z += step) {
      if (!S2.inArea([x, z], a) || edgeDist([x, z], a) < inset) continue;
      const U = toUtm(x, z);
      const top = at(dom, U[0], U[1]);
      if (top === null) continue;
      const gd = at(dgm, U[0], U[1]);
      let g = gd;
      if (g === null) {
        if (ringGround === null) ringGround = groundRing(a);
        g = ringGround;
      }
      if (g === null) continue;
      pts.push({ x, z, h: top - g, g: gd === null ? 'r' : 'd' });
    }
  }
  return pts;
}

// ground where the DGM does not reach: the surface's 10th percentile 2-6 m outside the outline
function groundRing(a) {
  const ring = a.rings[0];
  const b = S2.bounds(ring);
  const vals = [];
  for (let x = b[0] - 6000; x < b[2] + 6000; x += 1000) {
    for (let z = b[1] - 6000; z < b[3] + 6000; z += 1000) {
      if (S2.inArea([x, z], a)) continue;
      const d = S2.distToLine([x, z], ring.concat([ring[0]])).d;
      if (d < 2000 || d > 6000) continue;
      const U = toUtm(x, z);
      const v = at(dom, U[0], U[1]);
      if (v !== null) vals.push(v);
    }
  }
  return vals.length >= 8 ? pct(vals, 0.1) : null;
}

function fitGable(pts, ob, along) {
  // h = R - k |across|, least squares in |across|
  const xs = pts.map((p) => Math.abs(along === 'major' ? (p.x - ob.c[0]) * ob.v[0] + (p.z - ob.c[1]) * ob.v[1] : (p.x - ob.c[0]) * ob.u[0] + (p.z - ob.c[1]) * ob.u[1]) / 1000);
  const ys = pts.map((p) => p.h);
  const m = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / m;
  const my = ys.reduce((s, v) => s + v, 0) / m;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < m; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  if (sxx < 1e-9) return null;
  const slope = sxy / sxx;
  const R0 = my - slope * mx;
  let sse = 0;
  for (let i = 0; i < m; i++) sse += (ys[i] - (R0 + slope * xs[i])) ** 2;
  const B = (along === 'major' ? ob.W : ob.L) / 1000;
  return { k: -slope, ridge: R0, eave: R0 + slope * B, sse, B };
}

function fitSawtooth(pts, ob, along) {
  const A = (along === 'major' ? ob.L : ob.W) / 1000;
  const coord = (p) => (along === 'major' ? (p.x - ob.c[0]) * ob.u[0] + (p.z - ob.c[1]) * ob.u[1] : (p.x - ob.c[0]) * ob.v[0] + (p.z - ob.c[1]) * ob.v[1]) / 1000;
  const nb = Math.floor(2 * A);
  const bins = Array.from({ length: nb }, () => []);
  pts.forEach((p) => {
    const i = Math.floor(coord(p) + A);
    if (i >= 0 && i < nb) bins[i].push(p.h);
  });
  const prof = bins.map((v) => (v.length >= 3 ? pct(v, 0.5) : null));
  const known = prof.filter((v) => v !== null);
  if (known.length < 30) return null;
  const med = pct(known, 0.5);
  const amp = pct(known, 0.9) - pct(known, 0.1);
  if (amp < 0.8) return null;
  const d = prof.map((v) => (v === null ? null : v - med));
  const corr = (lag) => {
    let s = 0;
    let s0 = 0;
    let s1 = 0;
    for (let i = 0; i + lag < nb; i++) {
      if (d[i] === null || d[i + lag] === null) continue;
      s += d[i] * d[i + lag];
      s0 += d[i] * d[i];
      s1 += d[i + lag] * d[i + lag];
    }
    return s0 && s1 ? s / Math.sqrt(s0 * s1) : 0;
  };
  // the period: a peak of the autocorrelation (higher than both neighbours), not the search's edge
  let best = null;
  for (let lag = 6; lag <= 25 && lag <= nb / 3; lag++) {
    const r = corr(lag);
    if (r > corr(lag - 1) && r >= corr(lag + 1) && (!best || r > best.r)) best = { lag, r };
  }
  if (!best || best.r < 0.6) return null;
  // one period folded in 20 phase bins: the steep face is the largest step between neighbours
  const P = best.lag;
  const nf = 20;
  const fold = Array.from({ length: nf }, () => []);
  pts.forEach((p) => {
    const f = ((((coord(p) + A) % P) + P) % P) / P;
    fold[Math.min(nf - 1, Math.floor(f * nf))].push(p.h);
  });
  const fm = fold.map((v) => (v.length ? pct(v, 0.5) : null));
  if (fm.some((v) => v === null)) return null;
  const steps = fm.map((v, i) => fm[(i + 1) % nf] - v);
  let kmax = 0;
  steps.forEach((s, i) => { if (Math.abs(s) > Math.abs(steps[kmax])) kmax = i; });
  const meanStep = steps.reduce((s, v) => s + Math.abs(v), 0) / nf;
  if (Math.abs(steps[kmax]) < 2.5 * meanStep) return null;
  const vals = pts.map((p) => p.h);
  if (pct(vals, 0.9) - pct(vals, 0.1) < 1 || Math.abs(steps[kmax]) < 0.5 * (pct(vals, 0.9) - pct(vals, 0.1))) return null;
  return {
    kind: 'sawtooth', along, period: P, phase: r1(-A + (((kmax + 1) % nf) / nf) * P), face: steps[kmax] < 0 ? 1 : -1,
    low: r1(pct(vals, 0.1)), high: r1(pct(vals, 0.9)), r: Math.round(best.r * 100) / 100
  };
}

function fitLevels(a, pts, ob) {
  const C = 4;
  const L = ob.L / 1000;
  const Wd = ob.W / 1000;
  const nx = Math.max(1, Math.ceil((2 * L) / C));
  const ny = Math.max(1, Math.ceil((2 * Wd) / C));
  const cells = Array.from({ length: nx * ny }, () => []);
  pts.forEach((p) => {
    const s = ((p.x - ob.c[0]) * ob.u[0] + (p.z - ob.c[1]) * ob.u[1]) / 1000;
    const w = ((p.x - ob.c[0]) * ob.v[0] + (p.z - ob.c[1]) * ob.v[1]) / 1000;
    const i = Math.min(nx - 1, Math.floor((s + L) / C));
    const j = Math.min(ny - 1, Math.floor((w + Wd) / C));
    if (i >= 0 && j >= 0) cells[j * nx + i].push(p.h);
  });
  const med = cells.map((v) => (v.length >= 3 ? pct(v, 0.5) : null));
  const inside = cells.map((v, k) => {
    const i = k % nx;
    const j = Math.floor(k / nx);
    const s = -L + (i + 0.5) * C;
    const w = -Wd + (j + 0.5) * C;
    return S2.inArea([ob.c[0] + (ob.u[0] * s + ob.v[0] * w) * 1000, ob.c[1] + (ob.u[1] * s + ob.v[1] * w) * 1000], a);
  });
  const sorted = med.filter((v, k) => v !== null && inside[k]).sort((x, y) => x - y);
  if (sorted.length < 12) return null;
  // one-dimensional k-means from quantile seeds; the fewest levels that fit within 1.2 m RMS
  const kmeans = (k) => {
    let c = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) / k) * sorted.length)]);
    let g = [];
    for (let it = 0; it < 40; it++) {
      g = c.map(() => []);
      sorted.forEach((v) => g[c.reduce((b, q, i) => (Math.abs(q - v) < Math.abs(c[b] - v) ? i : b), 0)].push(v));
      const nc = g.map((x, i) => (x.length ? x.reduce((s2, v) => s2 + v, 0) / x.length : c[i]));
      if (nc.every((v, i) => Math.abs(v - c[i]) < 1e-3)) break;
      c = nc;
    }
    g = g.filter((x) => x.length);
    const rms = Math.sqrt(g.reduce((s2, x) => s2 + x.reduce((q, v) => q + (v - x.reduce((m, w) => m + w, 0) / x.length) ** 2, 0), 0) / sorted.length);
    return { g, rms };
  };
  let fit = null;
  for (let k = 2; k <= 6; k++) {
    fit = kmeans(k);
    if (fit.rms <= 1.2) break;
  }
  let groups = fit.g.map((x) => x.slice().sort((p1, p2) => p1 - p2));
  // small levels join their nearest neighbour
  for (let changed = true; changed && groups.length > 1;) {
    changed = false;
    const k = groups.findIndex((g) => g.length < 0.04 * sorted.length);
    if (k >= 0) {
      const to = k === 0 ? 1 : k === groups.length - 1 ? k - 1 : (pct(groups[k + 1], 0.5) - pct(groups[k], 0.5) < pct(groups[k], 0.5) - pct(groups[k - 1], 0.5) ? k + 1 : k - 1);
      groups[to] = groups[to].concat(groups[k]).sort((x, y) => x - y);
      groups.splice(k, 1);
      changed = true;
    }
  }
  if (groups.length < 2) return null;
  groups = groups.slice(0, 10);
  const levels = groups.map((g) => r1(pct(g, 0.5)));
  const nearest = (v) => levels.reduce((b, l, i) => (Math.abs(l - v) < Math.abs(levels[b] - v) ? i : b), 0);
  const lev = med.map((v, k) => (!inside[k] ? -2 : v === null ? -1 : nearest(v)));
  // cells left empty by the inset take the most common level of their neighbours
  for (let pass = 0; pass < 4; pass++) {
    lev.forEach((l, k) => {
      if (l !== -1) return;
      const i = k % nx;
      const j = Math.floor(k / nx);
      const votes = {};
      [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].forEach(([di, dj]) => {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) return;
        const q = lev[jj * nx + ii];
        if (q >= 0) votes[q] = (votes[q] || 0) + 1;
      });
      const best = Object.entries(votes).sort((x, y) => y[1] - x[1])[0];
      if (best) lev[k] = Number(best[0]);
    });
  }
  const rows = [];
  for (let j = 0; j < ny; j++) {
    let row = '';
    for (let i = 0; i < nx; i++) {
      const l = lev[j * nx + i];
      row += l === -2 ? '.' : String(l < 0 ? 0 : l);
    }
    rows.push(row);
  }
  const open = levels[0] < 2.5;
  return { kind: 'levels', h: levels[0], levels, open, cell: C, nx, ny, grid: rows.join('/'), ua: r1(ob.ua), vs: ob.vs };
}

function shapeOf(a, pts) {
  const t = a.tags;
  const vals = pts.map((p) => p.h);
  const p50 = pct(vals, 0.5);
  const p90 = pct(vals, 0.9);
  const g = pts.some((p) => p.g === 'r') ? 'ring' : 'dgm';
  const base = { n: pts.length, ground: g, p90: r1(p90) };
  if (p90 < 2) return Object.assign({ kind: 'absent' }, base);
  const ob = R.obb(a.rings[0]);
  const type = t.building || '';
  if (type === 'storage_tank' || type === 'silo' || t.man_made === 'storage_tank' || t.man_made === 'silo') {
    const c = a.rings[0].reduce((m, [x, z]) => [m[0] + x / a.rings[0].length, m[1] + z / a.rings[0].length], [0, 0]);
    const rad = a.rings[0].reduce((m, [x, z]) => m + Math.hypot(x - c[0], z - c[1]), 0) / a.rings[0].length;
    // the rim band's upper quartile: the band also catches ground where the map's circle is off
    const rim = pts.filter((p) => Math.hypot(p.x - c[0], p.z - c[1]) > rad - 3000).map((p) => p.h);
    const mid = pts.filter((p) => Math.hypot(p.x - c[0], p.z - c[1]) < rad * 0.25).map((p) => p.h);
    if (rim.length >= 4 && mid.length >= 2) {
      const h = pct(rim, 0.75);
      const rise = Math.min(pct(mid, 0.5) - h, (rad / 1000) * 0.3);
      if (rise >= 0.4) return Object.assign({ kind: 'dome', h: r1(h), rise: r1(rise) }, base);
      return Object.assign({ kind: 'flat', h: r1(Math.max(h, p50)) }, base);
    }
  }
  if (ob && ob.L >= 12000 && ob.W >= 12000 && pts.length >= 300) {
    const st = ['major', 'minor'].map((ax) => fitSawtooth(pts, ob, ax)).filter(Boolean).sort((x, y) => y.r - x.r)[0];
    if (st) {
      delete st.r;
      return Object.assign(st, { ua: r1(ob.ua), vs: ob.vs }, base);
    }
  }
  if (ob && pts.length >= 25) {
    const flatSse = vals.reduce((s, v) => s + (v - vals.reduce((q, w) => q + w, 0) / vals.length) ** 2, 0);
    const gb = ['major', 'minor'].map((ax) => Object.assign({ along: ax }, fitGable(pts, ob, ax))).filter((x) => x.k !== undefined).sort((x, y) => x.sse - y.sse)[0];
    if (gb && gb.k >= 0.12 && gb.ridge - gb.eave >= 0.8 && gb.sse <= 0.45 * flatSse && gb.eave > 1) {
      return Object.assign({ kind: 'gable', h: r1(gb.eave), ridge: r1(gb.ridge), k: Math.round(gb.k * 1000) / 1000, along: gb.along, ua: r1(ob.ua), vs: ob.vs }, base);
    }
  }
  if (ob && Math.abs(S2.ringArea(a.rings[0])) >= 600e6 && pts.length >= 200 && (p90 - p50 > 3 || p50 - pct(vals, 0.1) > 3)) {
    const lv = fitLevels(a, pts, ob);
    if (lv) return Object.assign(lv, base);
  }
  return Object.assign({ kind: 'flat', h: r1(p50) }, base);
}

const t0 = Date.now();
const out = {};
const count = {};
features.areas.forEach((a) => {
  const t = a.tags;
  if (!t.building && t.aeroway !== 'hangar' && t.aeroway !== 'terminal') return;
  if (t['building:part'] || t.location === 'underground') return;
  if (Math.abs(S2.ringArea(a.rings[0])) < 4e6) return;
  const pts = measure(a);
  if (pts.length < 8) {
    count.unmeasured = (count.unmeasured || 0) + 1;
    return;
  }
  const s = shapeOf(a, pts);
  out[a.id] = s;
  count[s.kind] = (count[s.kind] || 0) + 1;
  if (show.includes(a.id)) console.log(a.id, t.name || t.ref || '', JSON.stringify(s), `p10..p98 ${r1(pct(pts.map((p) => p.h), 0.1))}..${r1(pct(pts.map((p) => p.h), 0.98))} m`);
});
const file = path.join(ROOT, T.buildings);
const doc = {
  generated: new Date().toISOString(),
  source: 'Hessen DOM1 minus DGM1 (HVBG, Datenlizenz Deutschland Zero 2.0; tiles and hashes in site-terrain/SOURCE.txt), tools/building-heights.js',
  site: S.location,
  units: 'm above the ground under the outline; shapes as engine/building-roof.js',
  count,
  buildings: out
};
fs.writeFileSync(file, `${JSON.stringify(doc, null, 1)}\n`);
console.log(`${Object.keys(out).length} buildings measured (${Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', ')}) in ${((Date.now() - t0) / 1000).toFixed(1)} s -> ${path.relative(ROOT, file)}`);
