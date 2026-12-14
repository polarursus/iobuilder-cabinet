// The construction of every printed air fitting of the lh-mvp tower (fittings/assemble.js) as a
// B-rep recipe for tools/fitgen-brep.py: each piece is the union of its solids and duct walls
// minus its cuts and duct air, the ducts as lofts through their section outlines (exact
// superellipse outlines of tools/fitgen/duct.js), the rest as the primitives' parameters (.csg
// of tools/fitgen/features.js). The smooth blends between joined ducts are left sharp.
// Chain frame (the MI file's frame converted: Y up, the window towards -Z), mm.
//   node projects/lh-mvp/fittings/brep.js -> fittings/out/brep/pieces.json
'use strict';

const fs = require('fs');
const path = require('path');
const AS = require('./assemble.js');
const { outline } = require('../../../tools/fitgen/duct.js');

const K = 32;
const AIR_PAST = 1.5;

// Section outlines along a branch, grown by offset; open ends carry the air past the end
// plane, closed ends carry the wall across it (as duct.js field does). from: start the sweep at
// that arc length instead (the start then closed: air stops there, wall runs back over it).
function sweep(br, offset, air, from) {
  let S = br.samples;
  const ends = br.ends.slice();
  if (from) {
    S = trimmed(S, from);
    ends[0] = 'closed';
  }
  // Sections at least 2.5 mm apart (a loft through denser ones overshoots between them).
  let lastS = -Infinity;
  S = S.filter((q, i, all) => {
    const keep = i === 0 || i === all.length - 1 ? true : q.s - lastS >= 2.5 && all[all.length - 1].s - q.s >= 1.5;
    if (keep) lastS = q.s;
    return keep;
  });
  const secs = S.map((q) => outline(q, offset, K));
  const shifted = (q, d) => Object.assign({}, q, { p: q.p.map((v, j) => v + q.t[j] * d) });
  const ext = (end, q, sign) => {
    if (air && ends[end] !== 'closed') return outline(shifted(q, sign * AIR_PAST), offset, K);
    if (!air && ends[end] === 'closed') return outline(shifted(q, sign * br.wall), offset, K);
    return null;
  };
  const e0 = ext(0, S[0], -1);
  const e1 = ext(1, S[S.length - 1], 1);
  if (e0) secs.unshift(e0);
  if (e1) secs.push(e1);
  return { op: 'sweep', sections: secs.map((sec) => sec.map((pt) => pt.map((v) => +v.toFixed(4)))) };
}

// The samples from arc length s on, the first one interpolated at s.
function trimmed(S, s) {
  let i = 0;
  while (i + 2 < S.length && S[i + 1].s <= s) i++;
  const A = S[i];
  const B = S[i + 1];
  const t = Math.max(0, Math.min(1, (s - A.s) / ((B.s - A.s) || 1)));
  const mix = (x, y) => (Array.isArray(x) ? x.map((v, j) => v + (y[j] - v) * t) : x + (y - x) * t);
  const first = {};
  Object.keys(A).forEach((k) => { first[k] = mix(A[k], B[k]); });
  ['t', 'nv', 'bv'].forEach((k) => { const l = Math.hypot(...first[k]); first[k] = first[k].map((v) => v / l); });
  return [first].concat(S.slice(i + 1).filter((q) => q.s > s + 0.3));
}

// A post (standoff) reaches 3 mm further into its duct: the smooth blend of the meshed piece
// joins it to the wall, the exact solid needs the overlap (the duct's air cuts the rest).
function postIn(n) {
  if (!n || typeof n !== 'object') return n;
  if (n.op === 'post') return Object.assign({}, n, { at: n.at.map((v, j) => v - n.dir[j] * 3), length: n.length + 3 });
  const out = Object.assign({}, n);
  ['of'].forEach((k) => { if (n[k]) out[k] = n[k].map(postIn); });
  if (n.from) out.from = postIn(n.from);
  return out;
}

function recipe(part) {
  const b = part.brep;
  const add = [];
  const sub = [];
  const sleeves = b.sleeves || [];
  // A branch with a sleeve over its start: the sleeve's ring and shoulder replace the branch's
  // wall there, so the branch's own sweep starts 1 mm into the shoulder.
  const sleeveOn = (br) => sleeves.find((sl) => Math.hypot(...sl.samples[0].p.map((v, j) => v - br.samples[0].p[j])) < 0.5);
  (b.branches || []).forEach((br, i) => {
    const sl = sleeveOn(br);
    const trim = (b.trims || []).find((t) => t.index === i);
    const from = sl ? sl.samples[sl.samples.length - 1].s + 1 : trim ? trim.from : 0;
    add.push(sweep(br, br.wall, false, from));
    sub.push(sweep(br, 0, true, sl ? from - 1.5 : from));
  });
  sleeves.forEach((br) => { add.push(sweep(br, br.wall, false)); sub.push(sweep(br, 0, true)); });
  (b.airOnly || []).forEach((br) => sub.push(sweep(br, 0, true)));
  if (b.solid) add.push(postIn(b.solid));
  if (b.cuts) sub.push(b.cuts);
  return { id: part.id, frame: part.frame, material: part.material, note: part.note, add, sub };
}

if (require.main === module) {
  const h = 4;
  const r = AS.build(h);
  [AS.headPieces(h), AS.returnPieces(h)].forEach((q) => r.parts.push(...q.parts));
  const pieces = r.parts.filter((p) => p.brep).map(recipe);
  // The gaskets under the manifold and over the head floor (fittings/transfer.js).
  const X = require('./transfer.js');
  [['xfer-manifold-gasket', X.manifoldGasket(), 'stationary'], ['xfer-gallery-gasket', X.galleryGasket(), 'rotating']].forEach(([id, fn, frame]) => {
    pieces.push({ id, frame, material: 'foam-black', note: 'EPDM gasket 2 mm', add: [fn.csg], sub: [] });
  });
  const text = JSON.stringify({ frame: 'chain', design: r.design, pieces });
  if (text.includes('"opaque"')) throw new Error('a piece has a part without a construction record');
  const dir = path.join(__dirname, 'out', 'brep');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'pieces.json'), text);
  pieces.forEach((p) => console.log(`${p.id}: ${p.add.length} solids, ${p.sub.length} cuts`));
}

module.exports = { sweep, recipe };
