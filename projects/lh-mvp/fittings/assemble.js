// The air fittings of the lh-mvp tower as printable pieces. The supply side (blue ASA,
// stationary), from the
// two-branch design (fittings/out/supply2/<best>) and the manifold of fittings/transfer.js:
//   supply-y: the supply stub through the main tube's opening (fittings/stubs.js, in to r 150), the bulk spout and the
//     split into the two branches, up to the first joint;
//   supply-right-<k>, supply-left-<k>: the branches cut where a piece would outgrow the printer,
//     each joined by a slip joint (spigot 12 mm into a sleeve, 0.3 mm gap, sealed with a bead
//     of silicone), each piece with a standoff to the main tube's bore for an M4 screw from
//     outside into a heat-set insert;
//   supply-manifold: the manifold with a sleeve for each branch's top under its floor.
// The head (rotating): the gallery in three pieces with the pane nozzle and the camera branch,
// its short spout into the ring beside the lens (headPieces); the DN 100 return stub out of the motor space (returnPieces, red ASA).
// The supply air shows on the Air path layer. Writes fittings/out/assembly/ (GLB,
// STL, parts.json, holes.json: what Metal Industry drills).
//   node projects/lh-mvp/fittings/assemble.js [h mm, default 0.6]
'use strict';

const fs = require('fs');
const path = require('path');
const P = require('./problems.js');
const X = require('./transfer.js');
const A = require('../../../tools/fitgen/assembly.js');
const F = require('../../../tools/fitgen/features.js');
const { branch, field, radiusToward } = require('../../../tools/fitgen/duct.js');
const { surfaceNets, dropSmall, writeGlb, writeStl } = require('../../../tools/fitgen/mesh.js');
const ST = require('./stubs.js');

const D2R = Math.PI / 180;
const BORE = 174;
const CUBE = 280;
const JOINT = { L: 12, gap: 0.3 };
const BLUE = '#2f6db5';
// Bulk spout from the supply stub's bore (chain frame): from inside the bore just behind its
// inner end, down and in to r 135 below the stub, an oval 90 x 28 mm (radial 28): 1980 mm2, so
// that 75 m3/h drop about 115 Pa through it (K 1.8), what the curtain path drops at 45 m3/h.
const BULK = { points: [[0, ST.supply.y - 30, 158], [0, ST.supply.y - 70, 142], [0, ST.supply.y - 100, 135]], a: 45, b: 14, area: 1980, k: 1.8 };

// Arc lengths where a branch is cut after the split at sY: the fewest pieces of equal length
// whose boxes all fit the printer.
function cutsFor(full, sY) {
  const fits = (s0, s1) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    full.samples.filter((q) => q.s >= s0 - 1 && q.s <= s1 + JOINT.L).forEach((q) => {
      const r = Math.max(q.a, q.b) + full.wall + 3;
      for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], q.p[j] - r); hi[j] = Math.max(hi[j], q.p[j] + r); }
    });
    return hi.every((v, j) => v - lo[j] <= CUBE);
  };
  for (let n = 1; n <= 6; n++) {
    const step = (full.length - sY) / n;
    const cuts = Array.from({ length: n }, (_, k) => sY + k * step);
    if (cuts.every((c, k) => fits(c, k + 1 < n ? cuts[k + 1] : full.length))) return cuts;
  }
  throw new Error('no cut fits the printer');
}

// Grid round the given branches and extra points, cell h.
function gridAround(branches, extra, h) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  branches.forEach((b) => b.samples.forEach((s) => {
    const r = Math.max(s.a, s.b) + b.wall + 6;
    for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], s.p[j] - r); hi[j] = Math.max(hi[j], s.p[j] + r); }
  }));
  (extra || []).forEach((p) => { for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], p[j] - 8); hi[j] = Math.max(hi[j], p[j] + 8); } });
  return X.gridFor([lo[0], hi[0], lo[1], hi[1], lo[2], hi[2]], h);
}

// A standoff from the branch's outer wall at arc length s, radially out to the bore.
function postAt(br, s) {
  let i = 0;
  while (i + 1 < br.samples.length && br.samples[i].s < s) i++;
  const q = br.samples[i];
  const r = Math.hypot(q.p[0], q.p[2]);
  const u = [q.p[0] / r, 0, q.p[2] / r];
  const reach = radiusToward(q.a, q.b, q.n, u[0] * q.bv[0] + u[2] * q.bv[2], u[0] * q.nv[0] + u[2] * q.nv[2]) + br.wall - 1.5;
  const at = q.p.map((v, k) => v + u[k] * reach);
  const len = BORE - 0.5 - Math.hypot(at[0], at[2]);
  const end = at.map((v, k) => v + u[k] * len);
  return { fn: A.post(at, u, len, { r: 6, hole: 2.8, depth: 9 }), end, y: +end[1].toFixed(1), phi: +((Math.atan2(end[0], end[2]) / D2R + 360) % 360).toFixed(1) };
}

// Mesh a piece: walls of its branches and sleeves, extra solids, minus all their air and cuts.
function piece(id, branches, sleeves, extraSolid, extraCuts, extraPts, h, trims) {
  const all = branches.concat(sleeves);
  const grid = gridAround(all, extraPts, h);
  const f = field(all, { h, grid, blend: 2 });
  const vals = new Float32Array(f.air.length);
  const sol = extraSolid ? F.sample(extraSolid, grid) : null;
  const cut = extraCuts ? F.sample(extraCuts, grid) : null;
  for (let c = 0; c < vals.length; c++) {
    let solid = f.outer[c];
    if (sol) solid = Math.min(solid, sol[c]);
    let v = Math.max(solid, -f.air[c]);
    if (cut) v = Math.max(v, -cut[c]);
    vals[c] = v;
  }
  // brep: what the piece is made of, for the exact solids of fitgen-brep (B-rep STEP).
  // trims: branches whose start the B-rep takes from a later arc length (their start lies in
  // another branch's bore, where exact solids would share faces).
  return { id, mesh: surfaceNets(vals, grid), brep: { branches, sleeves, trims: trims || [], solid: extraSolid ? F.csgOf(extraSolid) : null, cuts: extraCuts ? F.csgOf(extraCuts) : null } };
}

function build(h) {
  const tag = fs.readFileSync(path.join(__dirname, 'out', 'supply2', 'best.txt'), 'utf8').trim();
  const best = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'supply2', tag, 'best.json'), 'utf8'));
  const specs = P.supply2.specs(P.supply2.genes.map((g) => best.genes[g.id]));
  const out = [];
  const holes = [];
  const sY = 70;
  const stub = branch({ points: [[0, ST.supply.y, ST.supply.end], [0, ST.supply.y, 180], [0, ST.supply.y, 150]], sections: [{ at: 0, a: ST.supply.rIn, b: ST.supply.rIn, n: 2 }], wall: ST.supply.rOut - ST.supply.rIn, normal: 'up', ends: ['open', 'open'], samples: 4 });
  // The bulk spout: the rest of the loop's air (75 of the 120 m3/h) leaves the stub's bore
  // through it down into the annulus; its section is the orifice that keeps the curtain branches
  // fed (BULK, sized to the curtain path's drop at 45 m3/h).
  const spout = branch({ points: BULK.points, sections: [{ at: 0, a: BULK.a, b: BULK.b, n: 2 }], wall: 2, normal: 'radial', ends: ['open', 'open'], samples: 8 });
  const yParts = [stub, spout];
  const tops = [];
  ['right', 'left'].forEach((side) => {
    const full = branch(specs[side]);
    const cuts = cutsFor(full, sY);
    const cut = A.pieces(specs[side], cuts, JOINT);
    yParts.push(branch(cut.pieces[0].spec));
    cut.pieces.slice(1).forEach((pc, k) => {
      const br = branch(pc.spec);
      const sleeve = branch(pc.sleeve);
      const post = postAt(br, br.length / 2);
      holes.push({ part: `supply-${side}-${k + 1}`, what: 'D4.5 through the main tube, M4 screw from outside into a heat-set insert', y: post.y, phi: post.phi });
      out.push(Object.assign(piece(`supply-${side}-${k + 1}`, [br], [sleeve], post.fn, null, [post.end], h), { frame: 'stationary', colour: BLUE, material: 'pps-supply', note: `${side} branch, piece ${k + 1}: ${br.length.toFixed(0)} mm, a sleeve at its lower end` }));
    });
    // The top of the branch: its last JOINT.L as a spigot into a sleeve under the manifold.
    const w = A.window(full, full.length - JOINT.L, full.length, full.wall + JOINT.gap);
    tops.push(branch(Object.assign({}, specs[side], { points: w.points, sections: w.sections, samples: 1, ends: ['open', 'open'] })));
    // Its air carried on 5 mm past its end, through the manifold's floor.
    const e = full.samples[full.samples.length - 1];
    tops.push(branch({ points: [e.p.map((v, k) => v - e.t[k] * 6), e.p, e.p.map((v, k) => v + e.t[k] * 5)], sections: [{ at: 0, a: e.a, b: e.b, n: e.n }], wall: full.wall, normal: 'radial', ends: ['open', 'open'], samples: 2 }));
  });
  // The two branches start in the stub's bore with its section: the B-rep starts them at the
  // stub's inner end, capped there (the stub carries the bore).
  const inStub = BORE - 150;
  out.unshift(Object.assign(piece('supply-y', yParts, [], null, null, [], h, [{ index: 2, from: inStub }, { index: 3, from: inStub }]), { frame: 'stationary', colour: BLUE, material: 'pps-supply', note: `D${2 * ST.supply.rOut} stub through the D${2 * ST.supply.hole} opening (EPDM grommet), split into the two curtain branches, with the bulk spout (${2 * BULK.a} x ${2 * BULK.b} mm oval, ${BULK.area} mm2) down into the annulus` }));
  // Manifold with the two sleeves: its own solid and cuts, the sleeves' walls added, the
  // sleeves' and the branch ends' air cut through its floor.
  // The grid reaches down past the sockets (their flat sections stand tall under the floor).
  const sockLo = tops.reduce((lo, b) => Math.min(lo, ...b.samples.map((q) => q.p[1] - Math.max(q.a, q.b) - b.wall - 6)), X.MAN.yBot - 22);
  const gm = X.gridFor([-176, 176, sockLo, 841.7, -176, 176], h);
  const sleeves = tops.filter((b, i) => i % 2 === 0);
  const ends = tops.filter((b, i) => i % 2 === 1);
  const fs1 = field(sleeves, { h, grid: gm, blend: 1 });
  const fe = field(ends, { h, grid: gm, blend: 1 });
  const man = F.sample(X.manifold(), gm, X.ring(118, 176));
  const vals = new Float32Array(man.length);
  for (let c = 0; c < vals.length; c++) vals[c] = Math.max(Math.min(man[c], fs1.outer[c]), -fs1.air[c], -fe.air[c]);
  out.push({ id: 'supply-manifold', mesh: surfaceNets(vals, gm), brep: { branches: sleeves, airOnly: ends, solid: F.csgOf(X.manifold()) }, frame: 'stationary', colour: BLUE, material: 'pps-supply', note: 'manifold under the bearing housing: open flange over the two kidneys, 3 x M4 into the housing, sleeves for both branch tops under its floor' });
  X.MAN_SCREWS.forEach(([r, p]) => holes.push({ part: 'supply-manifold', what: 'M4 x 8 tapped in the bearing housing bottom face', r, phi: p }));
  // The supply air from the stub to the manifold (Air path layer).
  const airBranches = [stub, branch(specs.right), branch(specs.left)];
  const ga = gridAround(airBranches, [], 1.2);
  const fa = field(airBranches, { h: 1.2, grid: ga, blend: 3 });
  out.push({ id: 'supply-air', mesh: surfaceNets(fa.air, ga), frame: 'stationary', colour: '#7fb8ec', material: 'air-supply', note: 'the supply air from the hose stub through both branches' });
  return { parts: out, holes, design: tag };
}

// ---------------------------------------------------------------------------------------------
// Head (rotating): the gallery in three pieces cut at the head floor's kidney bridges at phi 129
// and 231 (a tongue of the earlier piece runs DELTA mm on under a U collar of the next; one
// screw at each bridge clamps both to the head floor), the window piece carrying the pane nozzle
// and the camera branch down to a joint just over the head floor, the camera tube below it.
const CUTS = [129, 231];
const DELTA = 12;
function headPieces(h) {
  const tag = fs.readFileSync(path.join(__dirname, 'out', 'head', 'best.txt'), 'utf8').trim();
  const genes = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'head', tag, 'best.json'), 'utf8')).genes;
  const { nozzle, cameraSpec } = X.headBranches(genes);
  const camSpec = cameraSpec;
  const out = [];
  const holes = X.GAL_SCREWS.map(([r, p]) => ({ part: 'head-gallery', what: 'M4 x 8 tapped in the head floor', r, phi: p }));
  const body = X.galleryBody();
  const cuts = X.galleryCuts();
  const air = X.galleryAir();
  const { flangeBot, flangeTop } = X.GAL;
  const env = (x, y, z) => {
    const r = Math.hypot(x, z);
    const p = (Math.atan2(x, z) / D2R + 360) % 360;
    return Math.max(X.R.in - r, r - X.R.out, flangeBot - y, y - (flangeTop + X.H(p) + X.WALL));
  };
  const win = (a, b) => F.tag((x, y, z) => F.arcSigned((Math.atan2(x, z) / D2R + 360) % 360, a, b, Math.hypot(x, z)), { op: 'arcSlab', rIn: 0, rOut: 1000, y0: -3000, y1: 3000, a, b });
  const dAng = (r) => DELTA / r / D2R;
  const spans = [[X.GAL.phi[0] - 10, CUTS[0]], [CUTS[0], CUTS[1]], [CUTS[1], X.GAL.phi[1] + 10]];
  // The camera branch: cut where it turns down over the head floor; the tube below is its own
  // piece with a sleeve at its top (the gallery side runs on into it as a spigot).
  const full = branch(camSpec);
  const sCut = full.samples.find((q, i) => i > 2 && q.p[1] < X.GAL.flangeTop + 4 && Math.hypot(q.p[0], q.p[2]) < 92).s;
  const camCut = A.pieces(camSpec, [sCut], JOINT);
  const camTop = branch(camCut.pieces[0].spec);
  spans.forEach(([a, b], k) => {
    const id = `head-gallery-${k + 1}`;
    const last = k === spans.length - 1;
    const tongue = last ? b : b + dAng(151);
    const solids = [F.intersect(body, win(a, tongue))];
    const extraCuts = [];
    if (k > 0) {
      const g = X.WALL + JOINT.gap;
      const collar = { op: 'intersect', of: [{ op: 'subtract', from: X.rampSlab(X.R.in - g, X.R.out + g, flangeBot - g, flangeTop + X.WALL + g, a, a + dAng(151)), of: [X.rampSlab(X.R.in - JOINT.gap, X.R.out + JOINT.gap, flangeBot - JOINT.gap, flangeTop + X.WALL + JOINT.gap, a - 1, a + dAng(151) + 1)] }, { op: 'box', x0: -600, x1: 600, y0: flangeTop, y1: 3000, z0: -600, z1: 600 }] };
      solids.push(F.tag((x, y, z) => Math.max(env(x, y, z) - g, -(env(x, y, z) - JOINT.gap), flangeTop - y, win(a, a + dAng(151))(x, y, z)), collar));
    }
    const branches = k === 1 ? [nozzle, camTop] : [];
    if (k === 1) {
      // The nozzle's flange under the window block, its two screw holes and its port opening.
      const W = X.WINDOW;
      const fy1 = W.port.y - W.gasket;
      // Trimmed to the block's convex face (r 201.5) less 1.5 mm: its corners stay off the tube wall.
      const flange = F.box(-W.flange.u, W.flange.u, fy1 - W.flange.t, fy1, -W.flange.w1, -W.flange.w0);
      solids.push(F.tag((x, y, z) => Math.max(flange(x, y, z), Math.hypot(x, z) - W.flange.r), { op: 'intersect', of: [flange.csg, { op: 'arcSlab', rIn: 0, rOut: W.flange.r, y0: -3000, y1: 3000, a: 0, b: 360 }] }));
      extraCuts.push(...W.flange.screws.map((u) => F.upright(u, -(W.port.w0 + W.port.w1) / 2, 2.25, fy1 - W.flange.t - 1, fy1 + 1)));
      extraCuts.push(F.box(-W.port.u + 2, W.port.u - 2, fy1 - W.flange.t - 2, fy1 + 1, -(W.port.w1 - 1), -(W.port.w0 + 1)));
    }
    // Grid over the piece's arc.
    const ps = [];
    for (let p = a; p <= tongue + 0.01; p += 2) [X.R.in - 8, X.R.out + 8].forEach((r) => ps.push(F.polar(r, p)));
    const xs = ps.map((q) => q[0]);
    const zs = ps.map((q) => q[1]);
    // The window piece's grid also takes in its branches whole (the camera branch's spigot
    // reaches under the flange and in past the channel's inner wall).
    const box = [Math.min(...xs), Math.max(...xs), flangeBot - 1, k === 1 ? 950 : flangeTop + 40, Math.min(...zs) - (k === 1 ? 50 : 0), Math.max(...zs)];
    branches.forEach((br) => br.samples.forEach((q) => {
      const m = Math.max(q.a, q.b) + br.wall + 6;
      [0, 1, 2].forEach((j) => { box[2 * j] = Math.min(box[2 * j], q.p[j] - m); box[2 * j + 1] = Math.max(box[2 * j + 1], q.p[j] + m); });
    }));
    const grid = X.gridFor(box, h);
    const fb = branches.length ? field(branches, { h, grid, blend: 3 }) : null;
    const sol = F.sample(F.union(...solids), grid);
    const cut = F.sample(extraCuts.length ? F.union(cuts, ...extraCuts) : cuts, grid);
    const ai = F.sample(air, grid);
    const vals = new Float32Array(sol.length);
    for (let c = 0; c < vals.length; c++) {
      let v = sol[c];
      if (fb) v = Math.min(v, fb.outer[c]);
      v = Math.max(v, -cut[c], -ai[c]);
      if (fb) v = Math.max(v, -fb.air[c]);
      vals[c] = v;
    }
    const cutAll = extraCuts.length ? F.union(cuts, ...extraCuts) : cuts;
    out.push({ id, mesh: surfaceNets(vals, grid), brep: { branches, solid: F.csgOf(F.union(...solids)), cuts: F.csgOf(F.union(cutAll, air)) }, frame: 'rotating', colour: BLUE, material: 'pps-supply', note: `gallery piece ${k + 1}, phi ${a.toFixed(0)}..${b.toFixed(0)}${k > 0 ? ', a U collar over the earlier piece\'s tongue' : ''}${k === 1 ? '; the pane nozzle and the camera branch top' : ''}` });
  });
  // The air of the head side (air model's feed block): the gallery's channel, the head floor
  // kidneys, the nozzle and the whole camera branch.
  {
    const gr = X.gridFor([-176, 176, Math.min(...full.samples.map((q) => q.p[1])) - 6, 975, -216, 176], 1.2);
    const airR = F.union(air, ...X.FLOOR_KID.map((sp) => F.kidney(X.K.rc, X.K.w, sp[0] + (X.K.w / 2 / X.K.rc) / D2R, sp[1] - (X.K.w / 2 / X.K.rc) / D2R, 873.7, flangeTop + 0.1)));
    const fa = field([nozzle, full], { h: 1.2, grid: gr, blend: 3 });
    const va = F.sample(airR, gr, X.ring(60, 220));
    for (let c = 0; c < va.length; c++) va[c] = Math.min(va[c], fa.air[c]);
    out.push({ id: 'head-air', mesh: surfaceNets(va, gr), frame: 'rotating', colour: '#7fb8ec', material: 'air-supply', note: 'the supply air through the head floor kidneys, the gallery, the pane nozzle and the camera branch' });
  }
  // Camera tube: from the joint down the free ring to the a9 III, a sleeve at its top.
  const tube = branch(camCut.pieces[1].spec);
  const sleeve = branch(camCut.pieces[1].sleeve);
  out.push(Object.assign(piece('head-camera-tube', [tube], [sleeve], null, null, [], h), { frame: 'rotating', colour: BLUE, material: 'pps-supply', note: `camera tube ${tube.length.toFixed(0)} mm down the free ring r 75..92, plugged up onto the gallery's camera branch` }));
  return { parts: out, holes, design: tag };
}

// Return (stationary): the DN 100 return stub straight out of the motor space through the main
// tube's D122 opening (fittings/stubs.js), a bell mouth on its inner end inside the lining.
function returnPieces(h) {
  const stub = branch({ points: [[0, ST.ret.y, 146], [0, ST.ret.y, 158], [0, ST.ret.y, 180], [0, ST.ret.y, ST.ret.end]], sections: [{ at: 0, a: ST.ret.rIn + 8, b: ST.ret.rIn + 8, n: 2 }, { at: 0.2, a: ST.ret.rIn, b: ST.ret.rIn, n: 2 }, { at: 1, a: ST.ret.rIn, b: ST.ret.rIn, n: 2 }], wall: ST.ret.rOut - ST.ret.rIn, normal: 'up', ends: ['open', 'open'], samples: 8 });
  const p = piece('return-stub', [stub], [], null, null, [], h);
  return { parts: [Object.assign(p, { frame: 'stationary', colour: '#c0392b', material: 'pps-return', note: `return stub D${2 * ST.ret.rOut} through the D${2 * ST.ret.hole} opening (EPDM grommet) out of the motor space, a bell mouth inside the lining` })], holes: [], design: 'stub' };
}

module.exports = { build, headPieces, returnPieces, BULK };

if (require.main === module) {
  const h = Number(process.argv[2] || 0.6);
  const dir = path.join(__dirname, 'out', 'assembly');
  const t0 = Date.now();
  const r = build(h);
  [headPieces(h), returnPieces(h)].forEach((q) => { r.parts.push(...q.parts); r.holes.push(...q.holes); });
  r.parts.forEach((p) => {
    // Loose slivers under 200 mm3 (a cut plane beside a thin wall) are not part of a piece.
    if (!p.id.includes('air')) {
      const d = dropSmall(p.mesh, 200);
      p.mesh = d.mesh;
      if (d.dropped.length) console.log(`${p.id}: dropped ${d.dropped.length} loose bits of ${d.dropped.map((v) => v.toFixed(0)).join(', ')} mm3`);
    }
    writeGlb(p.mesh, path.join(dir, `${p.id}.glb`), p.colour, p.id);
    if (!p.id.includes('air')) writeStl(p.mesh, path.join(dir, `${p.id}.stl`));
    console.log(`${p.id}: ${p.mesh.indices.length / 3} triangles (${p.note})`);
  });
  fs.writeFileSync(path.join(dir, 'parts.json'), JSON.stringify(r.parts.map(({ mesh, brep, ...p }) => p), null, 1));
  fs.writeFileSync(path.join(dir, 'holes.json'), JSON.stringify(r.holes, null, 1));
  console.log(`design ${r.design}; ${r.holes.length} holes for Metal Industry; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  r.holes.forEach((x) => console.log('  ', JSON.stringify(x)));
}
