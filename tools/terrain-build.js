#!/usr/bin/env node
'use strict';
// Builds the terrain of a project's rendered surroundings from the elevation sources it lists
// (scenery.js terrain): 1 m DGM tiles in UTM (GeoTIFF, ETRS89 / UTM zone, normal heights) near the
// site and a 1 x 1 degree GLO-30 surface model tile (GeoTIFF, lat/lon) for the horizon. Output in
// the project folder: <name>.json (header) and <name>.bin (Int16 heights, little-endian), three
// square grids in local east-north metres around the site point (the same local tangent plane as
// engine/osm-site.js), each value (height - h0) / scale, h0 the DGM height at the site point:
//   near  1 m over +-near, from the DGM, lightly smoothed (3 x 3)
//   mid   5 m over +-mid, from the DGM where it covers, else from the far source
//   far   100 m over +-far, from GLO-30 with buildings and trees opened away (a 210 m minimum
//         then maximum filter, then smoothed) and its datum fitted to the DGM (median difference)
// Usage: node tools/terrain-build.js [projects/<id>]   (the raw tiles stay out of git)
const fs = require('fs');
const path = require('path');
const G = require('./lib/geotiff.js');

const ROOT = path.join(__dirname, '..');
const project = process.argv[2] || 'projects/lh-mvp';
global.window = global;
require(path.join(ROOT, project, 'scenery.js'));
const S = global.Wiring.scenery;
const T = S.terrain;
if (!T) {
  console.error(`${project}/scenery.js has no terrain`);
  process.exit(1);
}
const dir = path.join(ROOT, path.dirname(T.file));
const lat0 = S.location.lat;
const lon0 = S.location.lon;
const EARTH = 6378137;
const kE = (Math.PI / 180) * EARTH * Math.cos((lat0 * Math.PI) / 180);
const kN = (Math.PI / 180) * EARTH;
const ll = (E, N) => [lat0 + N / kN, lon0 + E / kE];

// ETRS89 (GRS80) latitude and longitude to UTM easting and northing in a zone.
function utm(lat, lon, zone) {
  const a = 6378137;
  const f = 1 / 298.257222101;
  const k0 = 0.9996;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180;
  const lamc = ((zone * 6 - 183) * Math.PI) / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const t = Math.tan(phi) ** 2;
  const c = ep2 * Math.cos(phi) ** 2;
  const A = Math.cos(phi) * (lam - lamc);
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const M = a * ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi - ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi)
    + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) - ((35 * e6) / 3072) * Math.sin(6 * phi));
  const E = 500000 + k0 * N * (A + ((1 - t + c) * A ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * ep2) * A ** 5) / 120);
  const Nn = k0 * (M + N * Math.tan(phi) * ((A * A) / 2 + ((5 - t + 9 * c + 4 * c * c) * A ** 4) / 24 + ((61 - 58 * t + t * t + 600 * c - 330 * ep2) * A ** 6) / 720));
  return [E, Nn];
}

function bilinear(r, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 + 1 >= r.width || y0 + 1 >= r.height) return null;
  const fx = x - x0;
  const fy = y - y0;
  const v = (i, j) => r.data[j * r.width + i];
  const a = v(x0, y0);
  const b = v(x0 + 1, y0);
  const c = v(x0, y0 + 1);
  const d = v(x0 + 1, y0 + 1);
  if ([a, b, c, d].some((q) => q === r.nodata || q < -1000)) return null;
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}

// sources
const raw = path.join(dir, 'raw');
const dgm = (T.dgm || []).map((f) => G.read(path.join(raw, f)));
const glo = T.glo30 ? G.read(path.join(raw, T.glo30)) : null;
const zone = T.utmZone || 32;
function dgmAt(E, N) {
  const [lat, lon] = ll(E, N);
  const [x, y] = utm(lat, lon, zone);
  for (const r of dgm) {
    const v = bilinear(r, (x - r.origin[0]) / r.pixel[0] - 0.5, (r.origin[1] - y) / r.pixel[1] - 0.5);
    if (v !== null) return v;
  }
  return null;
}
function gloAt(E, N) {
  if (!glo) return null;
  const [lat, lon] = ll(E, N);
  return bilinear(glo, (lon - glo.origin[0]) / glo.pixel[0] - 0.5, (glo.origin[1] - lat) / glo.pixel[1] - 0.5);
}

const h0 = dgmAt(0, 0);
if (h0 === null) throw new Error('the DGM does not cover the site point');

function grid(step, half, sample) {
  const n = Math.round((2 * half) / step) + 1;
  const v = new Float64Array(n * n).fill(NaN);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const h = sample(-half + i * step, -half + j * step);
      if (h !== null) v[j * n + i] = h;
    }
  }
  return { n, step, half, v };
}
function filter(g, radius, fn) {
  const out = new Float64Array(g.v.length);
  for (let j = 0; j < g.n; j++) {
    for (let i = 0; i < g.n; i++) {
      let acc = fn === 'mean' ? 0 : fn === 'min' ? Infinity : -Infinity;
      let cnt = 0;
      for (let dj = -radius; dj <= radius; dj++) {
        for (let di = -radius; di <= radius; di++) {
          const x = i + di;
          const y = j + dj;
          if (x < 0 || y < 0 || x >= g.n || y >= g.n) continue;
          const q = g.v[y * g.n + x];
          if (Number.isNaN(q)) continue;
          if (fn === 'mean') acc += q;
          else if (fn === 'min') acc = Math.min(acc, q);
          else acc = Math.max(acc, q);
          cnt++;
        }
      }
      out[j * g.n + i] = cnt ? (fn === 'mean' ? acc / cnt : acc) : NaN;
    }
  }
  return Object.assign({}, g, { v: out });
}

const t0 = Date.now();
const near = filter(grid(1, T.near || 320, dgmAt), 1, 'mean');
// far: GLO-30 opened (buildings and canopy away), smoothed, its datum fitted to the DGM
let far = grid(100, T.far || 30000, gloAt);
let fine = grid(30, 2400, gloAt);
fine = filter(filter(fine, 3, 'min'), 3, 'max');
const diffs = [];
for (let j = 0; j < fine.n; j += 2) {
  for (let i = 0; i < fine.n; i += 2) {
    const E = -fine.half + i * fine.step;
    const N = -fine.half + j * fine.step;
    const d = dgmAt(E, N);
    const g = fine.v[j * fine.n + i];
    if (d !== null && !Number.isNaN(g)) diffs.push(d - g);
  }
}
diffs.sort((a, b) => a - b);
const datum = diffs.length ? diffs[Math.floor(diffs.length / 2)] : 0;
const openedAt = (E, N) => {
  // inside the fine opened grid use it, else the plain far value
  const i = (E + fine.half) / fine.step;
  const j = (N + fine.half) / fine.step;
  const r = { width: fine.n, height: fine.n, data: fine.v, nodata: NaN };
  const v = i >= 0 && j >= 0 && i < fine.n - 1 && j < fine.n - 1 ? bilinear(r, i, j) : null;
  if (v !== null && !Number.isNaN(v)) return v + datum;
  const g = gloAt(E, N);
  return g === null ? null : g + datum;
};
far = filter(filter(grid(100, T.far || 30000, openedAt), 1, 'mean'), 1, 'mean');
// mid: the DGM, fading into the far source over its last 150 m
const fade = 150;
const mid = grid(5, T.mid || 1500, (E, N) => {
  const d = dgmAt(E, N);
  const f = openedAt(E, N);
  if (d === null) return f;
  if (f === null) return d;
  // distance to the DGM's edge, by probing outwards
  let edge = fade;
  for (let s = 10; s <= fade; s += 10) {
    if ([[s, 0], [-s, 0], [0, s], [0, -s]].some(([a, b]) => dgmAt(E + a, N + b) === null)) {
      edge = s;
      break;
    }
  }
  const w = Math.min(1, edge / fade);
  return d * w + f * (1 - w);
});

const grids = { near, mid, far };
const scales = { near: 0.01, mid: 0.01, far: 0.1 };
const header = {
  generated: new Date().toISOString(), site: S.location, h0: Math.round(h0 * 1000) / 1000,
  datum: 'DGM heights (DHHN2016 normal heights); GLO-30 shifted by the median DGM - GLO-30 difference',
  gloShift: Math.round(datum * 1000) / 1000, grids: {}
};
const parts = [];
let offset = 0;
Object.entries(grids).forEach(([name, g]) => {
  const arr = new Int16Array(g.n * g.n);
  let fill = 0;
  for (let k = 0; k < arr.length; k++) {
    const v = g.v[k];
    if (Number.isNaN(v)) {
      arr[k] = -32768;
      continue;
    }
    arr[k] = Math.max(-32767, Math.min(32767, Math.round((v - h0) / scales[name])));
    fill++;
  }
  header.grids[name] = { n: g.n, step: g.step, half: g.half, scale: scales[name], offset, nodata: -32768, filled: fill };
  parts.push(Buffer.from(arr.buffer));
  offset += arr.byteLength;
});
const base = path.join(ROOT, T.file.replace(/\.json$/, ''));
fs.writeFileSync(`${base}.bin`, Buffer.concat(parts));
fs.writeFileSync(`${base}.json`, `${JSON.stringify(header, null, 1)}\n`);
console.log(`h0 ${h0.toFixed(2)} m, GLO-30 shift ${datum.toFixed(2)} m, ${(offset / 1048576).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
