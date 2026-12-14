// The evolved air fittings of the lh-mvp tower as optimisation problems (tools/fitgen-run.js).
// Chain frame, mm, phi 0 = +z (box side), 180 = the window (projects/lh-mvp/fittings/ports.js).
//   supply: the stationary riser from the hose stub (phi 0, fittings/stubs.js) up and round the
//     annulus to a manifold under the bearing housing's window-side kidneys;
//   head:   the rotating gallery on the head floor over its six kidneys, the nozzle from it to
//     the slot under the pane, and a short wide camera branch down into the free ring beside the
//     lens;
//   return: the stationary collector from the tower bottom to the conduit stub (phi 0,
//     fittings/stubs.js).
// Each problem: genes [{ id, lo, hi }], build(x) -> branches, evaluate(x, ctx) -> { f, report }.
// The loss is at the design flow (opts.q, m3/h); penalties in Pa-equivalent.
'use strict';

const { branch } = require('../../../tools/fitgen/duct.js');
const L = require('../../../tools/fitgen/loss.js');
const C = require('../../../tools/fitgen/constraints.js');
const ST = require('./stubs.js');

const D2R = Math.PI / 180;
const cyl = (r, phi, y) => [r * Math.sin(phi * D2R), y, r * Math.cos(phi * D2R)];
const named = (genes, x) => Object.fromEntries(genes.map((g, i) => [g.id, x[i]]));
const sorted = (...v) => v.slice().sort((a, b) => a - b);

const W = { clearance: 20, overhang: 5, joint: 10, jointPerimeter: 0.05, section: 20, share: 400, fold: 5 };
const PRINT = { cube: 300, bridgeMax: 12, minHalf: 5, wall: 2 };

function penalties(items, space) {
  let p = 0;
  const rep = {};
  items.forEach(({ id, frame, br, skip, open }) => {
    const c = C.clearancePenalty(br, frame, space, { clearance: space.meta.clearance, skip: skip || [0, 0], k: 12 });
    // An open-sided channel (gallery, manifold) prints with its open side up: no ceiling.
    const o = open ? { penalty: 0, maxCeiling: 0 } : C.overhangPenalty(br, { bridgeMax: PRINT.bridgeMax, k: 24, skip: skip || [0, 0] });
    const pc = C.pieces(br, PRINT.cube);
    const s = C.sectionPenalty(br, PRINT.minHalf);
    const fold = C.foldPenalty(br, skip || [0, 0]);
    p += W.clearance * c.penalty + W.overhang * o.penalty + W.joint * pc.joints + W.jointPerimeter * pc.jointPerimeter + W.section * s + W.fold * fold.penalty;
    rep[id] = { clash: +c.penalty.toFixed(1), clashWorst: +c.worst.toFixed(1), clashAt: c.where, ceiling: +o.maxCeiling.toFixed(1), fold: +fold.worst.toFixed(1), pieces: pc.pieces.length, length: +br.length.toFixed(0) };
  });
  return { p, rep };
}

// ---------------------------------------------------------------------------------------------
// Supply riser and the manifold under the housing kidneys (r 144..159, phi 131..229).
// Its top is open to the kidneys and stands 1.5 mm under the housing (838.7).
const MANIFOLD = { r: 151.5, y: 838.7 - 1.5 - 2 - 12, halfR: 13, halfY: 12, phi: [126, 234] };
const supply = {
  id: 'supply', frame: 'stationary',
  genes: [
    { id: 'phiEnd', lo: 130, hi: 230 },
    { id: 'f1', lo: 0, hi: 1 }, { id: 'f2', lo: 0, hi: 1 }, { id: 'f3', lo: 0, hi: 1 },
    { id: 'y1', lo: 640, hi: 805 }, { id: 'y2', lo: 640, hi: 805 }, { id: 'y3', lo: 640, hi: 805 },
    { id: 'r1', lo: 112, hi: 148 }, { id: 'r2', lo: 112, hi: 148 }, { id: 'r3', lo: 112, hi: 148 },
    { id: 'a1', lo: 12, hi: 48 }, { id: 'b1', lo: 6, hi: 18 }, { id: 'n1', lo: 1.2, hi: 4 },
    { id: 'a2', lo: 12, hi: 48 }, { id: 'b2', lo: 6, hi: 18 }, { id: 'n2', lo: 1.2, hi: 4 },
    { id: 'a3', lo: 12, hi: 48 }, { id: 'b3', lo: 6, hi: 18 }, { id: 'n3', lo: 1.2, hi: 4 },
    { id: 'rEnd', lo: 128, hi: 150 }
  ],
  build(x, side) {
    const g = named(this.genes, x);
    const s = side || 1;
    const [f1, f2, f3] = sorted(g.f1, g.f2, g.f3);
    const [y1, y2, y3] = sorted(g.y1, g.y2, g.y3);
    const pe = g.phiEnd * s;
    const points = [
      cyl(174, 0, ST.supply.y), cyl(150, 0, ST.supply.y),
      cyl(g.r1, f1 * pe, y1), cyl(g.r2, f2 * pe, y2), cyl(g.r3, f3 * pe, y3),
      // Up into the manifold's floor; under 798.7 it stays inside the lining (r 155).
      cyl(g.rEnd, pe, 800), cyl(g.rEnd, pe, MANIFOLD.y - MANIFOLD.halfY + 2)
    ];
    const riser = branch({
      points, wall: PRINT.wall, normal: 'radial', ends: ['open', 'open'], samples: 12,
      // The stub's bore stays round for its first 12 mm (inside the main tube's wall and the
      // stub's grommet), then turns flat.
      sections: [{ at: 0, a: ST.supply.rIn, b: ST.supply.rIn, n: 2 }, { at: 12 / 470, a: ST.supply.rIn, b: ST.supply.rIn, n: 2 }, { at: 0.08, a: g.a1, b: g.b1, n: g.n1 }, { at: 0.5, a: g.a2, b: g.b2, n: g.n2 }, { at: 0.94, a: g.a3, b: g.b3, n: g.n3 }, { at: 1, a: g.a3, b: g.b3, n: g.n3 }]
    });
    const arc = [];
    for (let p = MANIFOLD.phi[0]; p <= MANIFOLD.phi[1] + 1e-9; p += 12) arc.push(cyl(MANIFOLD.r, p, MANIFOLD.y));
    const manifold = branch({ points: arc, wall: PRINT.wall, normal: 'radial', ends: ['closed', 'closed'], samples: 4, sections: [{ at: 0, a: MANIFOLD.halfY, b: MANIFOLD.halfR, n: 4 }] });
    return [{ id: 'supply-riser', frame: 'stationary', br: riser, skip: [30, 0] }, { id: 'supply-manifold', frame: 'stationary', br: manifold, skip: [0, 0], open: true }];
  },
  evaluate(x, ctx) {
    const parts = this.build(x, ctx.side);
    const riser = parts[0].br;
    const r = L.branchLoss(riser, ctx.q, { exit: false });
    const vEnd = ctx.q / 3600 / (L.sectionArea(riser.samples[riser.samples.length - 1].a, riser.samples[riser.samples.length - 1].b, riser.samples[riser.samples.length - 1].n) * 1e-6);
    // Into the manifold (a turn and a split both ways), then through the two kidneys.
    const dpJoin = 1.0 * 0.5 * L.AIR.rho * vEnd * vEnd;
    const kidneys = 2 * (159 - 144) * (46 / 360) * 2 * Math.PI * 151.5;
    const dpKid = L.orificeLoss(ctx.q, kidneys, 0.65);
    const pen = penalties(parts, ctx.space);
    const dp = r.dp + dpJoin;
    return { f: dp + pen.p, report: { dp: +dp.toFixed(1), riser: +r.dp.toFixed(1), join: +dpJoin.toFixed(1), kidneys: +dpKid.toFixed(1), vMax: +r.vMax.toFixed(2), parts: pen.rep, penalty: +pen.p.toFixed(1) } };
  }
};

// ---------------------------------------------------------------------------------------------
// Supply in two branches: from the stub one riser each way round the annulus, each with half
// the curtain flow, into the two ends of the manifold under the housing (fittings/transfer.js:
// phi 121..239, floor at Y 800), entering its floor at phi 128 and 232. The branches mirror each
// other about phi 0; both are checked against the space. The stub's Y also has the bulk opening
// in its floor (the rest of the loop's air into the annulus, fittings/assemble.js).
const supply2 = {
  id: 'supply2', frame: 'stationary',
  genes: [
    { id: 'f1', lo: 0.1, hi: 0.9 }, { id: 'f2', lo: 0.1, hi: 0.9 },
    { id: 'y1', lo: 720, hi: 790 }, { id: 'y2', lo: 720, hi: 790 },
    { id: 'r1', lo: 118, hi: 145 }, { id: 'r2', lo: 118, hi: 145 },
    { id: 'a1', lo: 12, hi: 60 }, { id: 'b1', lo: 6, hi: 20 }, { id: 'n1', lo: 1.1, hi: 4 },
    { id: 'a2', lo: 12, hi: 60 }, { id: 'b2', lo: 6, hi: 20 }, { id: 'n2', lo: 1.1, hi: 4 },
    { id: 'a3', lo: 10, hi: 40 }, { id: 'b3', lo: 6, hi: 16 }, { id: 'n3', lo: 1.1, hi: 4 },
    { id: 'rEnd', lo: 140, hi: 152 }
  ],
  // The two branches' specs (s = 1 right, -1 left).
  specs(x) {
    const g = named(this.genes, x);
    const [f1, f2] = sorted(g.f1, g.f2);
    const [y1, y2] = sorted(g.y1, g.y2);
    const side = (s) => {
      const PE = 128;
      const points = [
        cyl(174, 0, ST.supply.y), cyl(150, 0, ST.supply.y), cyl(140, s * 14, ST.supply.y + 6.3),
        cyl(g.r1, s * f1 * PE, y1), cyl(g.r2, s * f2 * PE, y2),
        cyl(g.rEnd, s * (PE - 3), 786), cyl(g.rEnd, s * PE, 800)
      ];
      return {
        points, wall: PRINT.wall, normal: 'radial', ends: ['open', 'open'], samples: 12,
        sections: [{ at: 0, a: ST.supply.rIn, b: ST.supply.rIn, n: 2 }, { at: 12 / 300, a: ST.supply.rIn, b: ST.supply.rIn, n: 2 }, { at: 0.08, a: g.a1, b: g.b1, n: g.n1 }, { at: 0.5, a: g.a2, b: g.b2, n: g.n2 }, { at: 0.92, a: g.a3, b: g.b3, n: g.n3 }, { at: 1, a: g.a3, b: g.b3, n: g.n3 }]
      };
    };
    return { right: side(1), left: side(-1) };
  },
  build(x) {
    const sp = this.specs(x);
    return [{ id: 'supply-right', frame: 'stationary', br: branch(sp.right), skip: [40, 0] }, { id: 'supply-left', frame: 'stationary', br: branch(sp.left), skip: [40, 0] }];
  },
  evaluate(x, ctx) {
    const parts = this.build(x);
    const r = L.branchLoss(parts[0].br, ctx.q / 2, { exit: false });
    const end = parts[0].br.samples[parts[0].br.samples.length - 1];
    const vEnd = ctx.q / 2 / 3600 / (L.sectionArea(end.a, end.b, end.n) * 1e-6);
    // Into the manifold's end (a turn), then the stub's split (a tee, about one dynamic head).
    const dpJoin = 1.0 * 0.5 * L.AIR.rho * vEnd * vEnd;
    const pen = penalties(parts, ctx.space);
    const dp = r.dp + dpJoin;
    return { f: dp + pen.p, report: { dp: +dp.toFixed(1), branch: +r.dp.toFixed(1), join: +dpJoin.toFixed(1), vMax: +r.vMax.toFixed(2), parts: pen.rep, penalty: +pen.p.toFixed(1) } };
  }
};

// ---------------------------------------------------------------------------------------------
// Head: gallery over the head floor kidneys (r 144..159, head phi 30.5..329.5), the nozzle to the
// pane slot and the camera branch. The air comes in over the housing kidneys, at head phi
// 131 - theta .. 229 - theta for the head turned by theta.
const FLOOR = 881.7;
const KID = { r0: 144, r1: 159, housing: [[131, 177], [183, 229]], head: [[30.5, 77], [81, 127], [131.5, 176.5], [183.5, 228.5], [233, 279], [283, 329.5]] };
const THETAS = [0, 47.5, 95, -47.5, -95];

// Overlap (deg) of the housing kidneys turned into the head frame with the head floor's.
function overlapDeg(theta) {
  let s = 0;
  KID.housing.forEach(([a, b]) => KID.head.forEach(([c, d]) => { s += Math.max(0, Math.min(b - theta, d) - Math.max(a - theta, c)); }));
  return s;
}

const head = {
  id: 'head', frame: 'rotating',
  genes: [
    { id: 'rg', lo: 146, hi: 166 }, { id: 'bg', lo: 9, hi: 18 },
    { id: 'ag0', lo: 6, hi: 30 }, { id: 'ag1', lo: 6, hi: 30 }, { id: 'ag2', lo: 6, hi: 34 },
    { id: 'a0', lo: 15, hi: 75 }, { id: 'b0', lo: 8, hi: 24 },
    { id: 'ys', lo: 952, hi: 966 }, { id: 'zs', lo: -204, hi: -190 }, { id: 'w', lo: 100, hi: 167 }, { id: 't', lo: 6, hi: 14 },
    { id: 'phc', lo: 40, hi: 320 }, { id: 'd1', lo: -40, hi: 40 }, { id: 'd2', lo: -40, hi: 40 }, { id: 'd4', lo: -40, hi: 40 },
    { id: 'yo', lo: 815, hi: 850 }, { id: 'ac', lo: 30, hi: 45 }, { id: 'bc', lo: 4, hi: 6.5 }, { id: 'nc', lo: 2, hi: 6 }
  ],
  build(x) {
    const g = named(this.genes, x);
    // Gallery: symmetric about the window side; its height half ag by phi (26..180..334).
    // Its bottom is open over the kidneys; the walls stand 1.5 mm over the floor. At the window
    // it stays low enough for the nozzle to rise to the slot.
    const base = FLOOR + 1.5 + PRINT.wall;
    const ag2 = Math.min(g.ag2, (g.ys - 26 - base) / 2);
    const agAt = (p) => {
      const u = Math.abs(180 - p) / 154;
      return u > 0.5 ? g.ag1 + (g.ag0 - g.ag1) * (u - 0.5) * 2 : ag2 + (g.ag1 - ag2) * u * 2;
    };
    const gpts = [];
    for (let p = 26; p <= 334 + 1e-9; p += 11) gpts.push(cyl(g.rg, p, base + agAt(p)));
    const gsec = gpts.map((_, i) => { const p = 26 + 11 * i; return { at: i / (gpts.length - 1), a: agAt(p), b: g.bg, n: 4 }; });
    const gallery = branch({ points: gpts, wall: PRINT.wall, normal: 'radial', ends: ['closed', 'closed'], samples: 3, sections: gsec });
    const top = base + 2 * agAt(180);
    const nozzle = branch({
      points: [cyl(g.rg, 180, top - 4), cyl(g.rg, 180, top + 4), [0, g.ys - 14, g.zs], [0, g.ys, g.zs]],
      wall: PRINT.wall, normal: 'radial', ends: ['open', 'open'], samples: 10,
      sections: [{ at: 0, a: g.a0, b: g.b0, n: 3 }, { at: 0.35, a: g.a0, b: g.b0, n: 3 }, { at: 0.85, a: g.w / 2, b: g.t / 2, n: 6 }, { at: 1, a: g.w / 2, b: g.t / 2, n: 6 }]
    });
    const pc = g.phc;
    const camera = branch({
      // Out of the gallery's inner side, across the head floor 14 mm over it and down a short way
      // into the free ring r 75..92 beside the lens, wide and flat (user 2026-12-12: with the
      // rotating tube's side windows closed no tube down to the camera).
      points: [cyl(g.rg - g.bg + 3, pc, base + agAt(pc)), cyl(118, pc + g.d1, FLOOR + 14), cyl(86, pc + g.d2, FLOOR + 14), cyl(84, pc + g.d2, FLOOR - 12), cyl(83, pc + g.d4, g.yo)],
      wall: PRINT.wall, normal: 'radial', ends: ['open', 'open'], samples: 10,
      sections: [{ at: 0, a: g.ac, b: g.bc, n: g.nc }]
    });
    return [{ id: 'head-gallery', frame: 'rotating', br: gallery, skip: [0, 0], open: true }, { id: 'head-nozzle', frame: 'rotating', br: nozzle, skip: [8, 0] }, { id: 'head-camera', frame: 'rotating', br: camera, skip: [8, 0] }];
  },
  evaluate(x, ctx) {
    const g = named(this.genes, x);
    const parts = this.build(x);
    const [gal, noz, cam] = parts.map((p) => p.br);
    const galA = L.sectionArea((gal.samples[0].a + gal.samples[Math.floor(gal.samples.length / 2)].a) / 2, g.bg, 4);
    const galDh = (4 * galA) / L.sectionPerimeter(gal.samples[Math.floor(gal.samples.length / 2)].a, g.bg, 4);
    const arcLoss = (q, deg) => {
      const v = q / 3600 / (galA * 1e-6);
      const len = (Math.abs(deg) * D2R * g.rg) / 1000;
      const dh = galDh / 1000;
      return L.darcy((L.AIR.rho * v * dh) / L.AIR.mu, dh) * (len / dh) * 0.5 * L.AIR.rho * v * v;
    };
    const vIn = (br) => ctx.q / 3600 / (L.sectionArea(br.samples[0].a, br.samples[0].b, br.samples[0].n) * 1e-6);
    // Each path's drop at the full flow; a path's drop scales about as q^1.9, so the split and
    // the common drop follow in closed form.
    const E = 1.9;
    const dpNoz = L.branchLoss(noz, ctx.q).dp + 0.6 * 0.5 * L.AIR.rho * vIn(noz) ** 2;
    const dpCam = L.branchLoss(cam, ctx.q).dp + 0.6 * 0.5 * L.AIR.rho * vIn(cam) ** 2;
    let sum = 0;
    let shareErr = 0;
    const perTheta = [];
    THETAS.forEach((th) => {
      const pe = 180 - th;
      const A1 = arcLoss(ctx.q, 180 - pe) + dpNoz;
      const A2 = arcLoss(ctx.q, g.phc - pe) + dpCam;
      const ratio = Math.pow(A1 / A2, 1 / E);
      const share = ratio / (1 + ratio);
      const dp = A1 * Math.pow(1 - share, E);
      const ov = overlapDeg(th);
      const comm = L.orificeLoss(ctx.q, (ov / 360) * 2 * Math.PI * 151.5 * (KID.r1 - KID.r0), 0.65);
      sum += dp;
      shareErr += (share - ctx.cameraShare) ** 2;
      perTheta.push({ theta: th, dp: +dp.toFixed(1), cameraShare: +share.toFixed(2), transfer: +comm.toFixed(1), overlapDeg: +ov.toFixed(0) });
    });
    const pen = penalties(parts, ctx.space);
    // The gallery must cover the kidneys radially.
    const cover = Math.max(0, g.rg - g.bg - KID.r0) + Math.max(0, KID.r1 - (g.rg + g.bg));
    const dp = sum / THETAS.length;
    const f = dp + W.share * (shareErr / THETAS.length) + pen.p + W.section * cover;
    return { f, report: { dp: +dp.toFixed(1), perTheta, slot: { w: +g.w.toFixed(0), t: +g.t.toFixed(1), y: +g.ys.toFixed(1), z: +g.zs.toFixed(1) }, parts: pen.rep, cover: +cover.toFixed(1), penalty: +pen.p.toFixed(1) } };
  }
};

// ---------------------------------------------------------------------------------------------
// Return: in at the tower bottom (a bell mouth in the motor space), up past the motor deck and the
// cable cassette's tray between the tray's wall (r 139) and the lining (r 155) on the box side (a
// flat wide section bent round the axis; user 2026-12-14), then up the annulus to the conduit stub
// at phi 0 (fittings/stubs.js).
// The air reaches the motor space from the annulus through the cassette and the tray's
// perforated floor past the deck's edge.
const ret = {
  id: 'return', frame: 'stationary',
  genes: [
    { id: 'rs', lo: 138, hi: 162 }, { id: 'ps', lo: -30, hi: 30 }, { id: 'ys', lo: 252, hi: 300 },
    { id: 'rw', lo: 147, hi: 148 }, { id: 'pw', lo: -12, hi: 12 }, { id: 'yw0', lo: 334, hi: 348 }, { id: 'yw1', lo: 404, hi: 416 },
    { id: 'rm', lo: 125, hi: 150 }, { id: 'pm', lo: -25, hi: 25 }, { id: 'ym', lo: 470, hi: 600 },
    { id: 'a1', lo: 20, hi: 60 }, { id: 'b1', lo: 8, hi: 18 }, { id: 'n1', lo: 1.2, hi: 4 },
    { id: 'af', lo: 90, hi: 150 }, { id: 'bf', lo: 3, hi: 5 }, { id: 'nf', lo: 2, hi: 8 },
    { id: 'a2', lo: 15, hi: 60 }, { id: 'b2', lo: 8, hi: 18 }, { id: 'n2', lo: 1.2, hi: 4 }
  ],
  build(x) {
    const g = named(this.genes, x);
    const points = [cyl(g.rs, g.ps, g.ys), cyl(g.rs, g.ps, g.ys + 12), cyl(g.rw, g.pw, g.yw0), cyl(g.rw, g.pw, g.yw1), cyl(g.rm, g.pm, g.ym), cyl(140, 0, ST.ret.y - 10), cyl(150, 0, ST.ret.y), cyl(174, 0, ST.ret.y)];
    // the sections at the points, by their share of the polyline's length
    const acc = [0];
    for (let i = 1; i < points.length; i++) acc.push(acc[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]));
    const u = acc.map((v) => v / acc[acc.length - 1]);
    const br = branch({
      points, wall: PRINT.wall, normal: 'radial', bend: true, ends: ['open', 'open'], samples: 12,
      sections: [
        { at: 0, a: g.a1 + 6, b: g.b1 + 4, n: g.n1 }, { at: u[1], a: g.a1, b: g.b1, n: g.n1 },
        { at: u[2], a: g.af, b: g.bf, n: g.nf }, { at: u[3], a: g.af, b: g.bf, n: g.nf },
        { at: u[4], a: g.a2, b: g.b2, n: g.n2 }, { at: u[5], a: g.a2, b: g.b2, n: g.n2 },
        { at: 1, a: ST.ret.rIn, b: ST.ret.rIn, n: 2 }
      ]
    });
    return [{ id: 'return-collector', frame: 'stationary', br, skip: [0, 30] }];
  },
  evaluate(x, ctx) {
    const parts = this.build(x);
    const r = L.branchLoss(parts[0].br, ctx.q, { exit: false, kInlet: 0.1 });
    const pen = penalties(parts, ctx.space);
    return { f: r.dp + pen.p, report: { dp: +r.dp.toFixed(1), parts: pen.rep, vMax: +r.vMax.toFixed(2), penalty: +pen.p.toFixed(1) } };
  }
};

module.exports = { supply, supply2, head, return: ret, overlapDeg, cyl, MANIFOLD, KID, THETAS, FLOOR };
