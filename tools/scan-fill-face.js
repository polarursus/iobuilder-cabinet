#!/usr/bin/env node
'use strict';

// Closes a missing flat face of a cleaned scan (binary STL from tools/scan-clean.py):
//   node tools/scan-fill-face.js <scan.stl> <fit.json> <key> <out.stl> [--small 12]
// fit.json[key] holds the placement (matrix, scan frame to site frame) and the face to rebuild:
// face = { normal: outward unit normal, d: plane offset (normal . p = d), dir: the direction the
// part's edge wall runs in } in the site frame. The open edge loops are walked along the mesh's
// boundary half-edges. The loops of the component with the longest loop bound the missing face:
// each loop vertex is carried along dir onto the plane, a band of triangles joins the loop to
// those points (the edge wall the scan missed), and a fan from the face's middle to them is the
// face itself. Other loops of at most --small edges are closed by a fan; larger ones stay open
// and are listed. The output keeps the scan's triangles as read (STL attribute 0) and appends
// the new ones in the scan frame: the face with attribute 1, the band and the small fans with
// attribute 0 (tools/scan-to-glb.js --split-attr draws attribute 1 in its own colour). The
// facts go to fit.json[key].face.filled[<out name>].

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const [src, fitFile, key, out] = args;
const small = Number(opt('--small') || 12);
const fitAll = JSON.parse(fs.readFileSync(fitFile, 'utf8'));
const fit = fitAll[key];
const M = fit.matrix;
const face = fit.face;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const toSite = (p) => [0, 1, 2].map((i) => M[i][0] * p[0] + M[i][1] * p[1] + M[i][2] * p[2] + M[i][3]);
// the placement is rigid: its inverse is the transposed rotation
const toScan = (q) => { const d = [q[0] - M[0][3], q[1] - M[1][3], q[2] - M[2][3]]; return [0, 1, 2].map((j) => M[0][j] * d[0] + M[1][j] * d[1] + M[2][j] * d[2]); };

const buf = fs.readFileSync(src);
const n = buf.readUInt32LE(80);
const ids = new Map();
const scanPos = [];
const tri = [];
for (let t = 0; t < n; t++) {
  const v = [];
  for (let k = 0; k < 3; k++) {
    const o = 84 + 50 * t + 12 + 12 * k;
    const p = [buf.readFloatLE(o), buf.readFloatLE(o + 4), buf.readFloatLE(o + 8)];
    const s = p.join(',');
    let i = ids.get(s);
    if (i === undefined) { i = scanPos.length; ids.set(s, i); scanPos.push(p); }
    v.push(i);
  }
  tri.push(v);
}
const site = scanPos.map(toSite);

// boundary half-edges: directed edges of the triangles whose undirected edge has one triangle
const uses = new Map();
const ek = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
tri.forEach(([a, b, c]) => [[a, b], [b, c], [c, a]].forEach(([p, q]) => uses.set(ek(p, q), (uses.get(ek(p, q)) || 0) + 1)));
const outgoing = new Map();
tri.forEach(([a, b, c]) => [[a, b], [b, c], [c, a]].forEach(([p, q]) => {
  if (uses.get(ek(p, q)) !== 1) return;
  if (!outgoing.has(p)) outgoing.set(p, []);
  outgoing.get(p).push(q);
}));
// connected components of the boundary graph, then closed walks along the half-edges
const comp = new Map();
let nComp = 0;
outgoing.forEach((_, s) => {
  if (comp.has(s)) return;
  const stack = [s];
  while (stack.length) {
    const v = stack.pop();
    if (comp.has(v)) continue;
    comp.set(v, nComp);
    (outgoing.get(v) || []).forEach((w) => { if (!comp.has(w)) stack.push(w); });
    outgoing.forEach((qs, p) => { if (qs.includes(v) && !comp.has(p)) stack.push(p); });
  }
  nComp++;
});
const loops = [];
const open = new Map([...outgoing].map(([p, qs]) => [p, qs.slice()]));
open.forEach((qs, s) => {
  while (qs.length) {
    const L = [s];
    let v = qs.pop();
    while (v !== s && open.has(v) && open.get(v).length) { L.push(v); v = open.get(v).pop(); }
    if (v === s) loops.push(L);
  }
});
const lengthOf = (L) => L.reduce((sum, v, i) => sum + Math.hypot(...sub(site[L[(i + 1) % L.length]], site[v])), 0);
loops.forEach((L) => { L.mm = lengthOf(L); L.comp = comp.get(L[0]); });
loops.sort((a, b) => b.mm - a.mm);
const faceComp = loops[0].comp;

// the plane and the in-plane frame of the face
const N = face.normal;
const D = face.dir;
const e1 = (() => { const a = Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; const c = cross(N, a); const l = Math.hypot(...c); return c.map((x) => x / l); })();
const e2 = cross(N, e1);
const onPlane = (p) => { const t = (face.d - dot(N, p)) / dot(N, D); return [p[0] + t * D[0], p[1] + t * D[1], p[2] + t * D[2]]; };

const added = { face: [], band: [], small: [] };
const projected = new Map();
const proj = (v) => { if (!projected.has(v)) projected.set(v, onPlane(site[v])); return projected.get(v); };
const pos = (v) => (typeof v === 'number' ? site[v] : v);
const area2 = (a, b, c) => Math.hypot(...cross(sub(pos(b), pos(a)), sub(pos(c), pos(a))));
const faceLoops = loops.filter((L) => L.comp === faceComp && L.length > 2);
// the face's middle: centre of the projected loop points' extent in the plane
const flat = faceLoops.flat().map((v) => proj(v));
const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
flat.forEach((p) => { const a = dot(p, e1), b = dot(p, e2); lo[0] = Math.min(lo[0], a); lo[1] = Math.min(lo[1], b); hi[0] = Math.max(hi[0], a); hi[1] = Math.max(hi[1], b); });
const mid = onPlane(flat.reduce((s, p) => [s[0] + p[0] / flat.length, s[1] + p[1] / flat.length, s[2] + p[2] / flat.length], [0, 0, 0]));
const centre = (() => { const a = (lo[0] + hi[0]) / 2 - dot(mid, e1), b = (lo[1] + hi[1]) / 2 - dot(mid, e2); return [mid[0] + a * e1[0] + b * e2[0], mid[1] + a * e1[1] + b * e2[1], mid[2] + a * e1[2] + b * e2[2]]; })();
let lift = 0;
faceLoops.forEach((L) => {
  L.forEach((p, i) => {
    const q = L[(i + 1) % L.length];
    const pp = proj(p), qq = proj(q);
    lift = Math.max(lift, Math.hypot(...sub(pp, site[p])));
    // the band takes the reversed half-edge q -> p, as the triangles beside it do
    if (area2(q, p, pp) > 1e-4) added.band.push([q, p, pp]);
    if (area2(q, pp, qq) > 1e-4) added.band.push([q, pp, qq]);
    // the face: every fan triangle faces outward; overlaps of a ragged loop lie in the plane
    let f = [centre, qq, pp];
    if (dot(cross(sub(f[1], f[0]), sub(f[2], f[0])), N) < 0) f = [centre, pp, qq];
    if (area2(...f) > 1e-4) added.face.push(f);
  });
});
const leftOpen = [];
loops.filter((L) => L.comp !== faceComp).forEach((L) => {
  if (L.length < 3) return;
  if (L.length > small) {
    const pts = L.map((v) => site[v]);
    const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0]);
    leftOpen.push({ edges: L.length, mm: +L.mm.toFixed(1), centre: c.map((x) => +x.toFixed(1)) });
    return;
  }
  for (let i = 1; i + 1 < L.length; i++) if (area2(L[0], L[i + 1], L[i]) > 1e-6) added.small.push([L[0], L[i + 1], L[i]]);
});

// output: the scan's triangles as read, then the new ones in the scan frame
const newTris = [].concat(added.band.map((t) => [t, 0]), added.small.map((t) => [t, 0]), added.face.map((t) => [t, 1]));
const outBuf = Buffer.alloc(84 + 50 * (n + newTris.length));
buf.copy(outBuf, 0, 0, 84 + 50 * n);
for (let t = 0; t < n; t++) outBuf.writeUInt16LE(0, 84 + 50 * t + 48);
outBuf.writeUInt32LE(n + newTris.length, 80);
newTris.forEach(([t, attr], i) => {
  const o = 84 + 50 * (n + i);
  const P = t.map((v) => (typeof v === 'number' ? scanPos[v] : toScan(v)));
  const nn = cross(sub(P[1], P[0]), sub(P[2], P[0]));
  const l = Math.hypot(...nn) || 1;
  nn.forEach((x, k) => outBuf.writeFloatLE(x / l, o + 4 * k));
  P.forEach((p, k) => p.forEach((x, j) => outBuf.writeFloatLE(x, o + 12 + 12 * k + 4 * j)));
  outBuf.writeUInt16LE(attr, o + 48);
});
fs.writeFileSync(out, outBuf);

const facts = {
  source: path.basename(src),
  triangles_in: n,
  face_loops: faceLoops.length,
  face_loop_edges: faceLoops.reduce((s, L) => s + L.length, 0),
  face_loop_mm: +faceLoops.reduce((s, L) => s + L.mm, 0).toFixed(1),
  face_extent_mm: [+(hi[0] - lo[0]).toFixed(1), +(hi[1] - lo[1]).toFixed(1)],
  largest_carry_mm: +lift.toFixed(1),
  face_triangles: added.face.length,
  band_triangles: added.band.length,
  small_loops_closed: loops.filter((L) => L.comp !== faceComp && L.length >= 3 && L.length <= small).length,
  small_fan_triangles: added.small.length,
  left_open: leftOpen
};
fit.face.filled = Object.assign({}, fit.face.filled, { [path.basename(out)]: facts });
fs.writeFileSync(fitFile, `${JSON.stringify(fitAll, null, 1)}\n`);
console.log(JSON.stringify(facts));
