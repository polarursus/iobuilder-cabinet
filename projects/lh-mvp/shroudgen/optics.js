// Stray light at the lens front for a shroud design (projects/lh-mvp/tower-shroud.js make(opts)):
// sun rays enter through the window pane, are traced through the window block and its clamp frame,
// the shroud, the mirror and the lens front, and the light that reaches the lens front after it
// has been scattered by a surface other than the mirror is summed. Light outside the camera's
// field that reaches the front element still makes veiling glare and flare inside the lens, so
// the shroud, like a lens hood, should keep it away.
//
// With opts.front the rain hood or the sun hood stands in front of the window and the rays start
// in front of it (so it shades the pane and scatters light into it).
// Chain frame (the tower's own, as tower-shroud.js before the lift). Surfaces:
//   shroud     the drawn prims (assembly-geom.js triangles), bare PPS-CF or painted (`finish`)
//   gasket     EPDM foam
//   window     the window block and its clamp frame (cad/TOWER_WINDOW), machined aluminium
//              (or black anodised: `windowFinish`)
//   mirror     the face plane inside the scanned outline, specular 95 %
//   lens       the front element as a disc r 72 at Y 978 (the detector), the hood bayonet and the
//              barrel black
// Reflection model (estimates, not measured): diffuse part kd, a specular lobe (Phong exponent)
// with Schlick Fresnel from f0 for the dielectrics, a flat f0 for the aluminium.
// Sun directions: elevations and azimuths outside the camera's field (1.6 x 2.4 deg), each the
// same weight; rays uniform over the pane, common random numbers for every design.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const R = path.resolve(__dirname, '../../..');
const BVH = require(path.join(R, 'tools/lib/ray-bvh.js'));
const GV = require(path.join(R, 'tools/lib/glb-voxel.js'));
const SP = require(path.join(R, 'tools/lib/sim-project.js'));

const MAT = { shroud: 0, gasket: 1, window: 2, mirror: 3, black: 4, detector: 5, white: 6 };
const FINISH = {
  bare: { kd: 0.05, f0: 0.045, exp: 25, spec: 1 },
  paint: { kd: 0.04, f0: 0.04, exp: 6, spec: 0.5 }
};
const WINDOW_FINISH = {
  machined: { kd: 0.08, f0: 0.65, exp: 40, metal: true },
  anodised: { kd: 0.05, f0: 0.05, exp: 30, spec: 1 }
};
const OTHER = {
  white: { kd: 0.8, f0: 0.04, exp: 10, spec: 1 },
  gasket: { kd: 0.04, f0: 0.02, exp: 3, spec: 1 },
  black: { kd: 0.04, f0: 0.04, exp: 10, spec: 1 }
};
const SUN = { elevations: [2, 6, 15, 30, 50], azimuths: [0, 10, 25, 45, 65] };
const FOV = { h: 1.22, v: 0.82 };
const LENS = { y: 978, r: 72, lip: 982, rLip: 83.4, barrel: 950 };
const PANE = { z: -175.4, x: 84, yc: 1056.7, half: 84 };

let base = null;

// Project modules and the three.js geometry builder, once per process.
async function init() {
  if (base) return base;
  const THREE = await import(path.join(R, 'vendor/three-0.187.0/build/three.module.js'));
  const W = SP.loadProject(SP.registry().projects.find((p) => p.id === 'lh-mvp'), {});
  const ctx = { window: { Wiring: {} }, THREE, console, Math };
  ctx.Wiring = ctx.window.Wiring;
  vm.createContext(ctx);
  ['engine/loft-shape.js', 'engine/assembly-geom.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(R, f), 'utf8'), ctx, { filename: f }));
  const AG = ctx.window.Wiring.assemblyGeom;
  const fixed = { pos: [], mat: [] };
  const add = (tris, m) => tris.forEach((t) => { fixed.pos.push(...t[0], ...t[1], ...t[2]); fixed.mat.push(m); });
  ['window-block', 'window-clamp-frame'].forEach((id) => add(GV.triangles(path.join(R, 'cad/TOWER_WINDOW', `${id}.glb`)), MAT.window));
  add(mirrorTris(W.towerShroud), MAT.mirror);
  lensTris().forEach(([tris, m]) => add(tris, m));
  base = { THREE, W, AG, fixed, dz: W.towerParams.dz };
  return base;
}

function mirrorTris(S) {
  const M = S.M;
  const out = [];
  const n = 96;
  const c = [M.cx, M.y0 - M.k * M.cz, M.cz];
  for (let i = 0; i < n; i++) {
    const p = (k) => {
      const a = (2 * Math.PI * k) / n;
      const x = M.cx + M.r * Math.sin(a);
      const z = M.cz + M.r * Math.cos(a);
      return [x, M.y0 - M.k * z, z];
    };
    out.push([c, p(i), p(i + 1)]);
  }
  return out;
}

function lensTris() {
  const n = 64;
  const ring = (r, y) => Array.from({ length: n + 1 }, (_, i) => [r * Math.sin((2 * Math.PI * i) / n), y, r * Math.cos((2 * Math.PI * i) / n)]);
  const disc = [];
  const lip = [];
  const wall = [];
  const inner = [];
  const rd = ring(LENS.r, LENS.y);
  const r0 = ring(LENS.r, LENS.lip);
  const r1 = ring(LENS.rLip, LENS.lip);
  const r2 = ring(LENS.rLip, LENS.barrel);
  for (let i = 0; i < n; i++) {
    disc.push([[0, LENS.y, 0], rd[i], rd[i + 1]]);
    lip.push([r0[i], r1[i], r1[i + 1]], [r0[i], r1[i + 1], r0[i + 1]]);
    wall.push([r1[i], r2[i], r2[i + 1]], [r1[i], r2[i + 1], r1[i + 1]]);
    inner.push([rd[i], r0[i], r0[i + 1]], [rd[i], r0[i + 1], rd[i + 1]]);
  }
  return [[disc, MAT.detector], [lip, MAT.black], [wall, MAT.black], [inner, MAT.black]];
}

// The scene for one design.
function scene(opts) {
  const { AG, W, fixed, dz } = base;
  const prims = W.towerShroud.make(opts.design).prims();
  const pos = fixed.pos.slice();
  const mat = fixed.mat.slice();
  prims.forEach((spec) => {
    const m = spec.material === 'foam-black' ? MAT.gasket : MAT.shroud;
    AG.build(spec).forEach((g) => {
      const src = g.index ? g.toNonIndexed() : g;
      const a = src.attributes.position.array;
      for (let i = 0; i + 8 < a.length; i += 9) {
        for (let k = 0; k < 9; k += 3) pos.push(a[i + k], a[i + k + 1] - dz, a[i + k + 2]);
        mat.push(m);
      }
    });
  });
  // In front of the window (opts.front): 'rain' the MI rain hood (powder white), or { hood: length,
  // opts } the sun hood (tower-sunhood.js make options: its black liner and baffles, the white
  // wall and flange). The
  // rays then start on a plane in front of it (front.z), aimed at the pane.
  let front = null;
  if (opts.front === 'rain') {
    GV.triangles(path.join(R, 'cad/TOWER_MI-24678/mi-rain-hood.glb')).forEach((t) => { pos.push(...t[0], ...t[1], ...t[2]); mat.push(MAT.white); });
    front = { z: -290 };
  } else if (opts.front && opts.front.hood) {
    const H = W.towerSunHood.make(Object.assign({ length: opts.front.hood }, opts.front.opts || {}));
    H.prims().forEach((spec) => {
      const m = spec.material === 'pps-black' ? MAT.black : MAT.white;
      AG.build(spec).forEach((g) => {
        const src = g.index ? g.toNonIndexed() : g;
        const a = src.attributes.position.array;
        for (let i = 0; i + 8 < a.length; i += 9) {
          for (let k = 0; k < 9; k += 3) pos.push(a[i + k], a[i + k + 1] - dz, a[i + k + 2]);
          mat.push(m);
        }
      });
    });
    front = { z: H.z1 - 5 };
  }
  return { bvh: BVH.build(pos), mat: Uint8Array.from(mat), front };
}

// Seeded uniform random numbers.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// An orthonormal frame round n.
function frame(n) {
  const t = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = norm([n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]);
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  return [u, v];
}
// A direction round axis a: cosine-weighted (exp 1) or a Phong lobe of exponent exp.
function lobe(a, exp, rnd) {
  const c = Math.pow(rnd(), 1 / (exp + 1));
  const s = Math.sqrt(Math.max(0, 1 - c * c));
  const ph = 2 * Math.PI * rnd();
  const [u, v] = frame(a);
  return norm([s * Math.cos(ph) * u[0] + s * Math.sin(ph) * v[0] + c * a[0], s * Math.cos(ph) * u[1] + s * Math.sin(ph) * v[1] + c * a[1], s * Math.cos(ph) * u[2] + s * Math.sin(ph) * v[2] + c * a[2]]);
}

function surface(m, opts) {
  if (m === MAT.shroud) return FINISH[opts.finish || 'bare'];
  if (m === MAT.window) return WINDOW_FINISH[opts.windowFinish || 'machined'];
  if (m === MAT.gasket) return OTHER.gasket;
  return OTHER.black;
}

// Trace the rays of one sun direction; returns the scattered and direct power at the lens front
// (fractions of the power through the pane) and the scattered power within 10 deg of its axis.
function traceSun(sc, opts, elev, azim, nRays, seed) {
  const e = (elev * Math.PI) / 180;
  const a = (azim * Math.PI) / 180;
  const d0 = norm([Math.sin(a) * Math.cos(e), -Math.sin(e), Math.cos(a) * Math.cos(e)]);
  const rnd = rng(seed);
  let scat = 0;
  let near = 0;
  let direct = 0;
  for (let r = 0; r < nRays; r++) {
    let o = [(rnd() * 2 - 1) * PANE.x, PANE.yc + (rnd() * 2 - 1) * PANE.half, PANE.z];
    if (sc.front) {
      // Start in front of the hood, on the ray that would reach this point of the pane.
      const back = (PANE.z - sc.front.z) / d0[2];
      o = [o[0] - d0[0] * back, o[1] - d0[1] * back, sc.front.z];
    }
    let d = d0;
    let w = 1;
    let scattered = 0;
    for (let bounce = 0; bounce < 14 && w > 1e-5; bounce++) {
      const h = sc.bvh.cast(o, d);
      if (!h) break;
      const p = [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t];
      const m = sc.mat[h.tri];
      let n = h.n;
      if (dot(n, d) > 0) n = [-n[0], -n[1], -n[2]];
      if (m === MAT.detector) {
        if (d[1] < 0) {
          if (scattered) {
            scat += w;
            if (-d[1] > Math.cos((10 * Math.PI) / 180)) near += w;
          } else direct += w;
        }
        break;
      }
      const cosi = -dot(d, n);
      const refl = [d[0] + 2 * cosi * n[0], d[1] + 2 * cosi * n[1], d[2] + 2 * cosi * n[2]];
      if (m === MAT.mirror) {
        // Only the face (its normal down and towards the window) reflects.
        if (h.n[1] > 0 ? dot(h.n, d) < 0 : dot(h.n, d) > 0) break;
        w *= 0.95;
        o = p;
        d = refl;
        continue;
      }
      const s = surface(m, opts);
      const F = s.metal ? s.f0 : (s.f0 + (1 - s.f0) * Math.pow(1 - cosi, 5)) * s.spec;
      const Rt = F + (1 - F) * s.kd;
      w *= Rt;
      scattered++;
      let nd;
      if (rnd() < F / Rt) {
        nd = lobe(norm(refl), s.exp, rnd);
        if (dot(nd, n) <= 0) break;
      } else nd = lobe(n, 1, rnd);
      o = [p[0] + n[0] * 1e-4, p[1] + n[1] * 1e-4, p[2] + n[2] * 1e-4];
      d = nd;
    }
  }
  return { scat: scat / nRays, near: near / nRays, direct: direct / nRays };
}

// Stray light of a design: { score, scat, near, direct, perSun }. The score is the scattered
// power plus three times its part within 10 deg of the axis, averaged over the sun directions,
// in ppm of the power through the pane.
async function evaluate(opts) {
  await init();
  const sc = scene(opts);
  const nRays = opts.rays || 20000;
  const perSun = [];
  let k = 0;
  SUN.elevations.forEach((el) => SUN.azimuths.forEach((az) => {
    if (el < FOV.v && az < FOV.h) return;
    perSun.push(Object.assign({ el, az }, traceSun(sc, opts, el, az, nRays, 1000 + 7919 * k++)));
  }));
  const mean = (key) => perSun.reduce((s, q) => s + q[key], 0) / perSun.length;
  const scat = mean('scat') * 1e6;
  const near = mean('near') * 1e6;
  return { score: scat + 3 * near, scat, near, direct: mean('direct') * 1e6, perSun, triangles: sc.bvh.triangles };
}

module.exports = { init, evaluate, scene, SUN, FINISH, WINDOW_FINISH };
