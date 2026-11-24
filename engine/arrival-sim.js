window.Wiring = window.Wiring || {};

// Taxiing aircraft along a path and a camera head tracking its tyres (pure computation, also run
// in Node). Units: plan mm for positions, metres and seconds for speeds, degrees for angles.
//   path(ways, from, to)   one polyline from OSM lines in order (each turned to continue the one
//                          before), cut at the points nearest from and to (plan [x, z])
//   run(o) -> { samples, summary }   o: {
//     path       [[x, z], ...] mm
//     height     (x, z) -> mm, the ground
//     speed      { straight, turn } kt, turnRadius [full turn speed below, straight above] m,
//                accel m/s2 (speeding up and slowing down)
//     aircraft   { wheelbase m, tyres: { name: { at: [x, y, z] m in the aircraft frame (x forward,
//                y up, z right, origin on the ground under the nose gear), d: diameter m } } }
//     camera     { at: [x, z] mm, lens: mm above the site ground, travel, over (limit switches
//                beyond it), rate deg/s (planning), halfV, halfH deg, blocked: [[phi0, phi1]] site
//                frame (phi from +Z towards +X, head angle = phi - 180) }
//     sequence   tyre names tracked in turn; the switches fall half-way between the moments the
//                tyres pass closest to the camera
//     dt         s
//     occluded   optional (from, to, pose, opts) -> null | { kind, id, name, height }: the line of
//                sight test (arrival-occlusion.js) }
// The nose wheel follows the path; the main gear trails it at the wheelbase (it cuts the corner
// like a towed axle). A sample: t, s (m along), v (m/s), nose and main [x, z], heading [fx, fz],
// target, tyre [x, y, z] mm, head (deg), rate (deg/s), accel (deg/s2), dist (m), elev (deg, the
// tyre centre against the horizontal optical axis), edgeLow (deg, its lower edge), fill (tyre
// diameter / frame height), inSector,
// inField (vertically), blocked, occl (what hides the tyre), cmd (the head limited to the planning
// rate).
Wiring.arrivalSim = (function () {
  'use strict';

  const KT = 0.514444;
  const D = 180 / Math.PI;
  const wrap = (a) => {
    let x = a;
    while (x <= -180) x += 360;
    while (x > 180) x -= 360;
    return x;
  };

  function path(ways, from, to) {
    const pts = [];
    ways.forEach((w) => {
      let p = w.slice();
      if (pts.length) {
        const end = pts[pts.length - 1];
        const d0 = Math.hypot(p[0][0] - end[0], p[0][1] - end[1]);
        const d1 = Math.hypot(p[p.length - 1][0] - end[0], p[p.length - 1][1] - end[1]);
        if (d1 < d0) p = p.reverse();
        if (Math.min(d0, d1) < 500) p = p.slice(1);
      } else if (ways[1]) {
        const n = ways[1];
        const near = (q) => Math.min(Math.hypot(q[0] - n[0][0], q[1] - n[0][1]), Math.hypot(q[0] - n[n.length - 1][0], q[1] - n[n.length - 1][1]));
        if (near(p[0]) < near(p[p.length - 1])) p = p.reverse();
      }
      pts.push(...p);
    });
    // resample every metre, then cut at the points nearest from and to
    const res = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = res[res.length - 1];
      const b = pts[i];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.floor(l / 1000);
      for (let k = 1; k <= n; k++) res.push([a[0] + ((b[0] - a[0]) * k * 1000) / l, a[1] + ((b[1] - a[1]) * k * 1000) / l]);
      if (l - n * 1000 > 1) {
        const last = res[res.length - 1];
        if (Math.hypot(b[0] - last[0], b[1] - last[1]) > 1) res.push(b);
      }
    }
    const nearest = (q) => res.reduce((best, p, i) => (Math.hypot(p[0] - q[0], p[1] - q[1]) < best.d ? { d: Math.hypot(p[0] - q[0], p[1] - q[1]), i } : best), { d: Infinity, i: 0 }).i;
    const i0 = from ? nearest(from) : 0;
    const i1 = to ? nearest(to) : res.length - 1;
    return res.slice(Math.min(i0, i1), Math.max(i0, i1) + 1);
  }

  function run(o) {
    const P = o.path;
    const n = P.length;
    // arc length (m) and curvature over +-10 m
    const s = [0];
    for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) / 1000);
    const head = (i, j) => Math.atan2(P[j][0] - P[i][0], P[j][1] - P[i][1]);
    const radius = P.map((_, i) => {
      const a = Math.max(0, i - 10);
      const b = Math.min(n - 1, i + 10);
      if (b - a < 4) return Infinity;
      const m = Math.floor((a + b) / 2);
      const d = Math.abs(wrap((head(m, b) - head(a, m)) * D)) / D;
      return d > 1e-6 ? (s[b] - s[a]) / d : Infinity;
    });
    const sp = o.speed;
    const vs = sp.straight * KT;
    const vt = sp.turn * KT;
    const [r1, r2] = sp.turnRadius || [150, 400];
    const v = radius.map((r) => (r <= r1 ? vt : r >= r2 ? vs : vt + ((vs - vt) * (r - r1)) / (r2 - r1)));
    const acc = sp.accel || 0.4;
    for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * acc * (s[i] - s[i - 1])));
    for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * acc * (s[i + 1] - s[i])));
    // time along the path
    const tAt = [0];
    for (let i = 1; i < n; i++) tAt.push(tAt[i - 1] + (s[i] - s[i - 1]) / Math.max(0.2, (v[i] + v[i - 1]) / 2));
    const T = tAt[n - 1];
    const dt = o.dt || 0.05;
    const A = o.aircraft;
    const wb = A.wheelbase * 1000;
    const C = o.camera;
    const at = (t) => {
      let i = 1;
      while (i < n - 1 && tAt[i] < t) i++;
      const f = Math.max(0, Math.min(1, (t - tAt[i - 1]) / ((tAt[i] - tAt[i - 1]) || 1)));
      return { p: [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f], s: s[i - 1] + (s[i] - s[i - 1]) * f, v: v[i - 1] + (v[i] - v[i - 1]) * f };
    };
    // main gear trailing the nose wheel
    const d0 = [P[1][0] - P[0][0], P[1][1] - P[0][1]];
    const l0 = Math.hypot(d0[0], d0[1]) || 1;
    let main = [P[0][0] - (d0[0] / l0) * wb, P[0][1] - (d0[1] / l0) * wb];
    const raw = [];
    for (let t = 0; t <= T + 1e-9; t += dt) {
      const q = at(t);
      const dx = q.p[0] - main[0];
      const dz = q.p[1] - main[1];
      const dl = Math.hypot(dx, dz) || 1;
      main = [q.p[0] - (dx / dl) * wb, q.p[1] - (dz / dl) * wb];
      const f = [dx / dl, dz / dl];
      const right = [-f[1], f[0]];
      const tyres = {};
      Object.entries(A.tyres).forEach(([name, ty]) => {
        const x = q.p[0] + (f[0] * ty.at[0] + right[0] * ty.at[2]) * 1000;
        const z = q.p[1] + (f[1] * ty.at[0] + right[1] * ty.at[2]) * 1000;
        tyres[name] = { x, y: o.height(x, z) + ty.at[1] * 1000, z, d: ty.d };
      });
      raw.push({ t, s: q.s, v: q.v, nose: q.p, main: main.slice(), heading: f, tyres });
    }
    // geometry of each tyre seen from the camera
    const look = (ty) => {
      const dx = ty.x - C.at[0];
      const dz = ty.z - C.at[1];
      const horiz = Math.hypot(dx, dz);
      const phi = ((Math.atan2(dx, dz) * D) + 360) % 360;
      const head = wrap(phi - 180);
      const dy = ty.y - C.lens;
      const dist = Math.hypot(horiz, dy) / 1000;
      const elev = Math.atan2(dy, horiz) * D;
      const edgeLow = Math.atan2(dy - (ty.d * 1000) / 2, horiz) * D;
      const frameH = 2 * dist * Math.tan(C.halfV / D);
      const blocked = (C.blocked || []).some(([a, b]) => [-360, 0, 360].some((k) => phi + k >= a && phi + k <= b));
      return { phi, head, dist, elev, edgeLow, fill: ty.d / frameH, blocked };
    };
    // the moments each tyre passes closest
    const seq = o.sequence;
    const closest = seq.map((name) => raw.reduce((best, r) => {
      const g = look(r.tyres[name]);
      return g.dist < best.d ? { d: g.dist, t: r.t } : best;
    }, { d: Infinity, t: 0 }));
    const switches = seq.slice(1).map((_, k) => (closest[k].t + closest[k + 1].t) / 2);
    // left and right main gear pass together: split their shared window evenly
    for (let k = 0; k < switches.length; k++) {
      if (Math.abs(closest[k + 1].t - closest[k].t) < 1) {
        const prev = k ? switches[k - 1] : 0;
        const next = k + 1 < switches.length ? switches[k + 1] : T;
        switches[k] = closest[k].t + (Math.min(next, T) - closest[k].t) / 2;
        if (switches[k] <= prev) switches[k] = (prev + next) / 2;
      }
    }
    const samples = raw.map((r) => {
      const k = switches.filter((x) => r.t >= x).length;
      const name = seq[Math.min(k, seq.length - 1)];
      const g = look(r.tyres[name]);
      return Object.assign(r, { target: name, tyre: [r.tyres[name].x, r.tyres[name].y, r.tyres[name].z], d: r.tyres[name].d }, g, {
        inSector: Math.abs(g.head) <= C.travel,
        inField: Math.abs(g.elev) <= C.halfV
      });
    });
    // line of sight to the tracked tyre (o.occluded, arrival-occlusion.js): the sight ends a metre
    // short of the tyre centre, outside its own gear
    if (o.occluded) {
      const p0 = [C.at[0], C.lens, C.at[1]];
      samples.forEach((x) => {
        const q = x.tyre;
        const d = Math.hypot(p0[0] - q[0], p0[1] - q[1], p0[2] - q[2]) || 1;
        const k = 1000 / d;
        const end = [q[0] + (p0[0] - q[0]) * k, q[1] + (p0[1] - q[1]) * k, q[2] + (p0[2] - q[2]) * k];
        const pose = { nose: x.nose, heading: x.heading };
        x.occl = o.occluded(p0, end, pose);
        x.occlNoBuildings = x.occl && x.occl.kind === 'building' ? o.occluded(p0, end, pose, { noBuildings: true }) : x.occl;
      });
    }
    // needed rate and acceleration within each tracked stretch (a switch is a slew, not tracking)
    const H = samples.map((x) => x.head);
    samples.forEach((x, i) => {
      const a = Math.max(0, i - 2);
      const b = Math.min(samples.length - 1, i + 2);
      const same = samples[a].target === x.target && samples[b].target === x.target;
      x.rate = same ? wrap(H[b] - H[a]) / (samples[b].t - samples[a].t) : null;
    });
    samples.forEach((x, i) => {
      const a = Math.max(0, i - 2);
      const b = Math.min(samples.length - 1, i + 2);
      x.accel = x.rate !== null && samples[a].rate !== null && samples[b].rate !== null ? (samples[b].rate - samples[a].rate) / (samples[b].t - samples[a].t) : null;
    });
    // the head as commanded: following the target at no more than the planning rate
    let cmd = samples.length ? Math.max(-C.travel - C.over, Math.min(C.travel + C.over, samples[0].head)) : 0;
    samples.forEach((x) => {
      const want = Math.max(-C.travel, Math.min(C.travel, x.head));
      const step = C.rate * dt;
      cmd += Math.max(-step, Math.min(step, want - cmd));
      x.cmd = cmd;
      x.onTarget = Math.abs(cmd - x.head) < C.halfH;
    });
    // summary: the occluders, each with its stretch of time
    function occlusionList(list) {
      const out = [];
      list.forEach((x) => {
        if (!x.occl) return;
        const key = `${x.occl.kind}:${x.occl.id || ''}`;
        const last = out[out.length - 1];
        if (last && last.key === key && x.t - last.to <= dt * 1.5) last.to = x.t;
        else out.push({ key, kind: x.occl.kind, id: x.occl.id, name: x.occl.name, height: x.occl.height, measured: !!x.occl.measured, from: x.t, to: x.t, target: x.target });
      });
      return out;
    }
    const tracked = samples.filter((x) => x.rate !== null);
    const peak = (f) => tracked.reduce((m, x) => (f(x) !== null && Math.abs(f(x)) > Math.abs(m.v) ? { v: f(x), x } : m), { v: 0, x: null });
    const pr = peak((x) => x.rate);
    const pa = peak((x) => x.accel);
    const viewBase = (x) => x.inSector && x.inField && !x.blocked && x.onTarget;
    const view = (x) => viewBase(x) && !x.occl;
    const viewNoBuildings = (x) => viewBase(x) && !x.occlNoBuildings;
    const perTyre = {};
    seq.forEach((name) => {
      const mine = samples.filter((x) => x.target === name);
      const seen = mine.filter(view);
      perTyre[name] = {
        from: mine.length ? mine[0].t : null, to: mine.length ? mine[mine.length - 1].t : null,
        inView: seen.length * dt, inViewNoBuildings: mine.filter(viewNoBuildings).length * dt,
        occluded: occlusionList(mine), closest: closest[seq.indexOf(name)].d,
        fillAtClosest: Math.max(0, ...mine.map((x) => x.fill)),
        elevRange: mine.length ? [Math.min(...mine.map((x) => x.elev)), Math.max(...mine.map((x) => x.elev))] : null,
        lowEdgeOut: mine.filter((x) => x.edgeLow < -C.halfV).length * dt
      };
    });
    // where the path leaves (or enters) the sector, for the nose wheel's line of sight
    const edges = [];
    for (let i = 1; i < raw.length; i++) {
      const a = look({ x: raw[i - 1].nose[0], y: 0, z: raw[i - 1].nose[1], d: 1 });
      const b = look({ x: raw[i].nose[0], y: 0, z: raw[i].nose[1], d: 1 });
      if ((Math.abs(a.head) <= C.travel) !== (Math.abs(b.head) <= C.travel)) edges.push({ t: raw[i].t, s: raw[i].s, at: raw[i].nose.slice(), head: b.head, leaves: Math.abs(b.head) > C.travel });
    }
    const slews = switches.map((t) => {
      const i = samples.findIndex((x) => x.t >= t);
      if (i < 1) return null;
      const jump = wrap(samples[i].head - samples[i - 1].head);
      return { t, from: samples[i - 1].target, to: samples[i].target, jump, time: Math.abs(jump) / C.rate };
    }).filter(Boolean);
    const summary = {
      duration: T, length: s[n - 1], speedRange: [Math.min(...v), Math.max(...v)],
      minRadius: Math.min(...radius),
      peakRate: pr.v, peakRateAt: pr.x ? { t: pr.x.t, target: pr.x.target, dist: pr.x.dist } : null,
      peakAccel: pa.v, peakAccelAt: pa.x ? { t: pa.x.t, target: pa.x.target } : null,
      headRange: [Math.min(...H), Math.max(...H)], perTyre, switches, slews, edges,
      inView: samples.filter(view).length * dt, inViewNoBuildings: samples.filter(viewNoBuildings).length * dt,
      inViewGeometric: samples.filter(viewBase).length * dt, occluded: occlusionList(samples),
      overRate: Math.abs(pr.v) > C.rate
    };
    return { samples, summary, dt };
  }

  // Options of run() for a project's arrival (scenery.js arrival) on its OpenStreetMap features:
  // spec, features (osm-site.js), plan(E, N) -> [x, z] mm, height(x, z) mm, camera: { lens mm,
  // travel, over, rate, halfV, halfH, blocked } (tower data), location { lat, lon } (the site
  // point). The spec's from and to are east-north metres from its origin { lat, lon } when it
  // gives one (the path then stays on the ground when the site point moves), else from the site.
  const EARTH = 6378137;
  function configure(o) {
    const a = o.spec;
    let off = [0, 0];
    if (a.origin && o.location) {
      const k = (Math.PI / 180) * EARTH;
      off = [(a.origin.lon - o.location.lon) * k * Math.cos((o.location.lat * Math.PI) / 180), (a.origin.lat - o.location.lat) * k];
    }
    const at = (p) => (p ? o.plan(p[0] + off[0], p[1] + off[1]) : null);
    const byId = new Map(o.features.lines.map((l) => [l.id, l]));
    const ways = a.ways.map((id) => byId.get(id)).filter(Boolean).map((l) => l.points);
    if (ways.length < a.ways.length) throw new Error(`arrival: ${a.ways.length - ways.length} of the ways are not in the map`);
    return {
      path: path(ways, at(a.from), at(a.to)),
      height: o.height, speed: a.speed, aircraft: a.aircraft, sequence: a.sequence, dt: a.dt || 0.05,
      occluded: o.occluded || null,
      camera: Object.assign({ at: [0, 0] }, o.camera, a.camera || {})
    };
  }

  return { path, run, configure, KT };
})();
