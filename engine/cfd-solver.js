globalThis.Wiring = globalThis.Wiring || {};

// Incompressible Boussinesq solver on the MAC grid, for a Web Worker or node. Per step:
// exchange with the walls, the plate and the devices (cfdThermal), explicit temperature and
// momentum updates (cfdAdvect), buoyancy, then the pressure projection (cfdPressure).
// Steady mode marches in pseudo-time with node heat capacities left out and a global energy
// correction; transient mode keeps the real capacities. The time step follows the advective,
// diffusive and buoyant limits.
// Turbulence: the zero-equation indoor-air model of Chen and Xu (1998), nu_t = 0.03874 |V| l
// with l the distance to the nearest surface, Pr_t = 0.9. It stands in for the unresolved
// mixing of a flow at Ra 1e8..1e9 on a grid of 7.5..20 mm.
Wiring.cfdSolver = (function () {
  'use strict';

  const AD = () => Wiring.cfdAdvect;
  const CHEN_XU = 0.03874;

  const DEFAULTS = {
    cell: 10,
    mode: 'steady',
    scheme: 'implicit',
    sweeps: 2,
    turbulence: 'chen-xu',
    prT: 0.9,
    cfl: null,
    maxDt: 0.5,
    divTol: 1e-5,
    pcgMaxIt: 500,
    energyRelax: 0.7,
    correctEvery: 20,
    tolT: 2e-3,
    tolE: 0.01,
    holdSteps: 50,
    minTime: 5,
    maxTime: 300,
    maxSteps: 200000,
    window: 2,
    tolWindow: 0.1,
    fluid: null
  };

  function create(scene, options) {
    const opts = Object.assign({}, DEFAULTS, options || {});
    const g = Wiring.cfdGrid.create(scene.size, opts.cell);
    const vox = Wiring.cfdVoxel.voxelize(g, scene);
    const amb = scene.ambient || { T: 25 };
    const tInit = typeof scene.tInit === 'number' ? scene.tInit : amb.T;
    const air = Wiring.cfdProps.air(amb.T + 10);
    const fl = Object.assign({ nu: air.nu, alpha: air.alpha, beta: air.beta, rhoCp: air.rhoCp, k: air.k, gravity: Wiring.cfdProps.GRAVITY }, opts.fluid || {});
    const { nx, ny, nz, n } = g;
    const h = g.h;
    const dimsU = [nx + 1, ny, nz];
    const dimsV = [nx, ny + 1, nz];
    const dimsW = [nx, ny, nz + 1];
    const dimsC = [nx, ny, nz];
    const fieldDims = [dimsU, dimsV, dimsW];
    const faceSpec = Wiring.cfdGrid.FACES.map((name) => (scene.faces && scene.faces[name]) || {});
    const slip = faceSpec.map((f) => !!f.slip);
    const fixedT = faceSpec.map((f) => (f.type === 'fixed' ? f.T : null));
    const fluid = vox.fluid;
    const flags = vox.flags;

    const T = new Float64Array(n).fill(tInit);
    const u = new Float64Array(g.nu);
    const v = new Float64Array(g.nv);
    const w = new Float64Array(g.nw);
    const vel = [u, v, w];
    const dT = new Float64Array(n);
    const dq = [new Float64Array(g.nu), new Float64Array(g.nv), new Float64Array(g.nw)];
    const kFace = [new Float64Array(g.nu), new Float64Array(g.nv), new Float64Array(g.nw)];
    const cvSize = (s, a) => fieldDims[s].reduce((m, x, b) => m * (x + (a === b ? 1 : 0)), 1);
    const cv = [0, 1, 2].map((s) => [0, 1, 2].map((a) => new Float64Array(cvSize(s, a))));
    const implicit = opts.scheme === 'implicit';
    const cfl = typeof opts.cfl === 'number' ? opts.cfl : implicit ? (opts.mode === 'steady' ? 4 : 2) : 0.45;
    const tOld = new Float64Array(n);
    const velOld = [new Float64Array(g.nu), new Float64Array(g.nv), new Float64Array(g.nw)];
    const speed = new Float64Array(n);
    const nuCell = new Float64Array(n).fill(fl.nu);
    const alphaCell = new Float64Array(n).fill(fl.alpha);
    const qAir = new Float64Array(n);
    const tIn = [new Float64Array(g.nu).fill(amb.T), new Float64Array(g.nv).fill(amb.T), new Float64Array(g.nw).fill(amb.T)];
    const hasVent = vox.patches.some((p) => p.kind !== 'fan');

    let fanHeat = 0;
    vox.patches.forEach((p) => {
      p.tIn = amb.T;
      if (p.kind !== 'fan' || !p.face.length) return;
      const flow = p.flow || 0;
      const heat = p.heat || 0;
      fanHeat += heat;
      p.tIn = amb.T + (flow > 0 ? heat / (fl.rhoCp * flow) : 0);
      const speedIn = flow / p.area;
      for (let x = 0; x < p.face.length; x++) {
        vel[p.axis][p.face[x]] = p.inward * speedIn;
      }
    });
    vox.patches.forEach((p) => {
      for (let x = 0; x < p.face.length; x++) tIn[p.axis][p.face[x]] = p.tIn;
    });

    const pressure = Wiring.cfdPressure.create(g, vox);
    const exchange = scene.noExchange ? null : Wiring.cfdThermal.create(g, vox, scene, fl, { mode: opts.mode, tInit });
    const notes = vox.notes.slice();
    if (pressure.closedRegions && vox.patches.some((p) => p.kind === 'fan')) {
      const ventless = vox.patches.filter((p) => p.kind === 'fan').length && !hasVent;
      if (ventless) notes.push('fans without an outlet: the fan flow cannot leave the enclosure');
    }

    // Starting point from an earlier run on the same grid (e.g. a steady state before the fan
    // stops): temperatures, velocities and node temperatures; the face conditions of this
    // scene are then imposed and the velocities projected again.
    function restore(snap) {
      if (!snap || snap.n !== n || snap.nu !== g.nu) return false;
      T.set(snap.T);
      u.set(snap.u);
      v.set(snap.v);
      w.set(snap.w);
      for (let s = 0; s < 3; s++) {
        const fs = flags[s];
        const arr = vel[s];
        for (let f = 0; f < arr.length; f++) if (fs[f] === 0) arr[f] = 0;
      }
      vox.patches.forEach((p) => {
        if (p.kind !== 'fan' || !p.face.length) return;
        for (let x = 0; x < p.face.length; x++) vel[p.axis][p.face[x]] = p.inward * ((p.flow || 0) / p.area);
      });
      if (exchange && snap.nodes) {
        ['tWall', 'tPlate', 'tDev'].forEach((key) => {
          if (snap.nodes[key] && snap.nodes[key].length === exchange.nodes[key].length) exchange.nodes[key].set(snap.nodes[key]);
        });
      }
      pressure.project(u, v, w, 1e-6, 2000);
      return true;
    }

    function snapshot() {
      return {
        n,
        nu: g.nu,
        T: Float64Array.from(T),
        u: Float64Array.from(u),
        v: Float64Array.from(v),
        w: Float64Array.from(w),
        nodes: exchange ? { tWall: Float64Array.from(exchange.nodes.tWall), tPlate: Float64Array.from(exchange.nodes.tPlate), tDev: Float64Array.from(exchange.nodes.tDev) } : null
      };
    }

    if (opts.initial && !restore(opts.initial)) notes.push('the starting state does not match this grid; started from rest');

    const st = { step: 0, time: 0, dt: 0, done: false, converged: false, hold: 0, reason: '' };
    const history = [];
    const win = { cur: null, prev: null };
    const windows = [];
    let last = { imbalance: 0, pIn: 0, walls: 0, vents: 0, outFlow: 0 };

    function tRefNow() {
      if (hasVent || !exchange) return typeof opts.tRef === 'number' ? opts.tRef : amb.T;
      let s = 0;
      let m = 0;
      for (let c = 0; c < n; c++) if (fluid[c]) { s += T[c]; m++; }
      return m ? s / m : amb.T;
    }

    function turbulence() {
      AD().cellSpeed(g, u, v, w, speed);
      if (opts.turbulence !== 'chen-xu') return;
      for (let c = 0; c < n; c++) {
        if (!fluid[c]) continue;
        const nt = CHEN_XU * speed[c] * vox.wallDist[c];
        nuCell[c] = fl.nu + nt;
        alphaCell[c] = fl.alpha + nt / opts.prT;
      }
    }

    function momentumEnds(s, a) {
      if (a === s) return [null, null];
      return [slip[2 * a] ? null : 'noslip', slip[2 * a + 1] ? null : 'noslip'];
    }

    function timeStep(tRef) {
      let adv = 0;
      let kMax = 0;
      let dTmax = 0;
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = i + nx * (j + ny * k);
        if (!fluid[c]) continue;
        const fx = i + (nx + 1) * (j + ny * k);
        const fy = i + nx * (j + (ny + 1) * k);
        const a = Math.max(Math.abs(u[fx]), Math.abs(u[fx + 1])) / h[0]
          + Math.max(Math.abs(v[fy]), Math.abs(v[fy + nx])) / h[1]
          + Math.max(Math.abs(w[c]), Math.abs(w[c + nx * ny])) / h[2];
        if (a > adv) adv = a;
        const kap = Math.max(nuCell[c], alphaCell[c]);
        if (kap > kMax) kMax = kap;
        const d = Math.abs(T[c] - tRef);
        if (d > dTmax) dTmax = d;
      }
      const diff = implicit ? 0 : 2 * kMax * (1 / (h[0] * h[0]) + 1 / (h[1] * h[1]) + 1 / (h[2] * h[2]));
      let dt = cfl / Math.max(adv + diff, 1e-9);
      const hMin = Math.min(h[0], h[1], h[2]);
      if (dTmax > 0) dt = Math.min(dt, Math.min(cfl, 1) * Math.sqrt(hMin / (fl.gravity * fl.beta * dTmax)));
      if (exchange) {
        const r = exchange.maxRate();
        if (r > 0) dt = Math.min(dt, 0.5 / r);
      }
      dt = Math.min(dt, opts.maxDt);
      if (typeof opts.dt === 'number') dt = opts.dt;
      if (st.dt > 0) dt = Math.min(dt, 1.2 * st.dt);
      return dt;
    }

    function stepOnce() {
      const tRef = tRefNow();
      turbulence();
      const dt = timeStep(tRef);
      if (st.dt > 0 && dt !== st.dt) pressure.rescale(dt / st.dt);
      st.dt = dt;

      tOld.set(T);
      for (let s = 0; s < 3; s++) velOld[s].set(vel[s]);
      const tEnds = [0, 1, 2].map((a) => [fixedT[2 * a], fixedT[2 * a + 1]]);

      // Temperature: heat from the nodes, then advection and diffusion.
      dT.fill(0);
      if (exchange) {
        exchange.sources(T, speed, qAir, dt);
        const inv = 1 / (fl.rhoCp * g.cellVolume);
        for (let c = 0; c < n; c++) if (fluid[c]) dT[c] += qAir[c] * inv;
      }
      if (implicit) {
        for (let a = 0; a < 3; a++) AD().correctionAxis(T, dimsC, a, vel[a], fluid, 1 / h[a], dT);
        for (let c = 0; c < n; c++) dT[c] = fluid[c] ? T[c] + dt * dT[c] : T[c];
        AD().implicitSweeps(T, dT, dimsC, vel, alphaCell, fluid, fluid, h, tEnds, tIn, dt, opts.sweeps);
      } else {
        for (let a = 0; a < 3; a++) {
          AD().fluxAxis(T, dimsC, a, vel[a], fluid, tIn[a], 1 / h[a], dT);
          AD().diffuseAxis(T, dimsC, a, alphaCell, fluid, 1 / (h[a] * h[a]), tEnds[a], dT);
        }
        for (let c = 0; c < n; c++) if (fluid[c]) T[c] += dt * dT[c];
      }
      let sT = 0;
      let mT = 0;
      for (let c = 0; c < n; c++) {
        if (!fluid[c]) continue;
        const d = (T[c] - tOld[c]) / dt;
        sT += d * d;
        mT++;
      }

      // Momentum from the old velocities (and the old temperatures for buoyancy).
      for (let s = 0; s < 3; s++) {
        AD().cellToFaces(g, nuCell, s, kFace[s]);
        for (let a = 0; a < 3; a++) AD().cvVelocity(g, velOld, s, a, cv[s][a]);
      }
      for (let s = 0; s < 3; s++) {
        const N = fieldDims[s];
        const d = dq[s];
        d.fill(0);
        for (let a = 0; a < 3; a++) {
          if (implicit) {
            AD().correctionAxis(velOld[s], N, a, cv[s][a], null, 1 / h[a], d);
          } else {
            AD().fluxAxis(velOld[s], N, a, cv[s][a], null, 0, 1 / h[a], d);
            AD().diffuseAxis(velOld[s], N, a, kFace[s], null, 1 / (h[a] * h[a]), momentumEnds(s, a), d);
          }
        }
      }
      const gb = fl.gravity * fl.beta;
      for (let k = 0; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
        const f = i + nx * (j + (ny + 1) * k);
        if (flags[1][f] !== 1) continue;
        const c = i + nx * (j + ny * k);
        dq[1][f] += gb * (0.5 * (tOld[c] + tOld[c - nx]) - tRef);
      }
      let sU = 0;
      let mU = 0;
      for (let s = 0; s < 3; s++) {
        const fs = flags[s];
        const arr = vel[s];
        const d = dq[s];
        if (implicit) {
          for (let f = 0; f < arr.length; f++) d[f] = fs[f] === 1 ? arr[f] + dt * d[f] : arr[f];
          AD().implicitSweeps(arr, d, fieldDims[s], cv[s], kFace[s], fs, null, h, [0, 1, 2].map((a) => momentumEnds(s, a)), [0, 0, 0], dt, opts.sweeps);
        } else {
          for (let f = 0; f < arr.length; f++) if (fs[f] === 1) arr[f] += dt * d[f];
        }
        for (let f = 0; f < arr.length; f++) {
          if (fs[f] !== 1) continue;
          const r = (arr[f] - velOld[s][f]) / dt;
          sU += r * r;
          mU++;
        }
      }
      const info = pressure.project(u, v, w, opts.divTol / dt, opts.pcgMaxIt);

      st.step++;
      st.time += dt;
      const rec = {
        step: st.step,
        time: st.time,
        dt,
        resT: Math.sqrt(sT / Math.max(mT, 1)),
        resU: Math.sqrt(sU / Math.max(mU, 1)),
        div: info.residual,
        pcg: info.iterations
      };
      if (exchange) {
        last = exchange.balance(T, vel, vox.patches, fanHeat);
        rec.imbalance = last.pIn > 0 ? last.imbalance / last.pIn : 0;
        if (opts.mode === 'steady' && st.step % opts.correctEvery === 0 && Math.abs(rec.imbalance) > 0.002) {
          rec.shift = exchange.correct(T, fluid, last.imbalance, last.outFlow, opts.energyRelax);
        }
      }
      history.push(rec);
      checkDone(rec);
      if (!st.done) accumulate();
      return rec;
    }

    // Steady mode compares consecutive windows of simulated time; the fields, device and
    // balance values are time-averaged over each window, and the result is the mean of the
    // last two, which also covers a flow that keeps oscillating.
    function newWindow() {
      return {
        t: 0,
        T: new Float64Array(n),
        u: new Float64Array(g.nu),
        v: new Float64Array(g.nv),
        w: new Float64Array(g.nw),
        dev: exchange ? exchange.devices.map(() => ({ tDev: 0, tAdj: 0, tAdjMax: 0, vAdj: 0, conv: 0, rad: 0, plate: 0 })) : [],
        bal: { pIn: 0, walls: 0, vents: 0, imbalance: 0 },
        wall: exchange ? new Float64Array(exchange.nodes.tWall.length) : null,
        wallQ: exchange ? new Float64Array(exchange.nodes.qWallOut.length) : null,
        tMean: 0
      };
    }

    function accumulate() {
      if (opts.mode !== 'steady' || !(opts.window > 0)) return;
      if (!win.cur) win.cur = newWindow();
      const a = win.cur;
      const wgt = st.dt;
      let tm = 0;
      let m = 0;
      for (let c = 0; c < n; c++) {
        a.T[c] += wgt * T[c];
        if (fluid[c]) {
          tm += T[c];
          m++;
        }
      }
      a.tMean += (wgt * tm) / Math.max(m, 1);
      for (let f = 0; f < g.nu; f++) a.u[f] += wgt * u[f];
      for (let f = 0; f < g.nv; f++) a.v[f] += wgt * v[f];
      for (let f = 0; f < g.nw; f++) a.w[f] += wgt * w[f];
      if (exchange) {
        exchange.devices.forEach((d, x) => {
          const ad = a.dev[x];
          ad.tDev += wgt * exchange.nodes.tDev[x];
          ['tAdj', 'tAdjMax', 'vAdj', 'conv', 'rad', 'plate'].forEach((key) => { ad[key] += wgt * d[key]; });
        });
        ['pIn', 'walls', 'vents', 'imbalance'].forEach((key) => { a.bal[key] += wgt * last[key]; });
        const tw = exchange.nodes.tWall;
        const qw = exchange.nodes.qWallOut;
        for (let e = 0; e < tw.length; e++) {
          a.wall[e] += wgt * tw[e];
          a.wallQ[e] += wgt * qw[e];
        }
      }
      a.t += wgt;
      if (a.t < opts.window) return;
      const k = 1 / a.t;
      const rec = { time: st.time, tMean: a.tMean * k, dev: a.dev.map((d) => d.tDev * k), imbalance: a.bal.pIn > 0 ? a.bal.imbalance / a.bal.pIn : 0 };
      windows.push(rec);
      win.prev = a;
      win.cur = null;
      if (st.time < opts.minTime || windows.length < 2) return;
      const before = windows[windows.length - 2];
      const dMean = Math.abs(rec.tMean - before.tMean);
      const dDev = rec.dev.reduce((mx, t, x) => Math.max(mx, Math.abs(t - before.dev[x])), 0);
      if (dMean < opts.tolWindow && dDev < 2 * opts.tolWindow && (!exchange || Math.abs(rec.imbalance) < opts.tolE)) {
        st.done = true;
        st.converged = true;
        st.reason = 'converged';
      }
    }

    // Time averages for the results: the last two complete windows (or what there is).
    function averages() {
      const parts = [win.prev, win.cur].filter((x) => x && x.t > 0);
      if (!parts.length) return { count: 0 };
      const out = newWindow();
      parts.forEach((p) => {
        ['T', 'u', 'v', 'w'].forEach((key) => { for (let x = 0; x < out[key].length; x++) out[key][x] += p[key][x]; });
        if (out.wall) for (let e = 0; e < out.wall.length; e++) { out.wall[e] += p.wall[e]; out.wallQ[e] += p.wallQ[e]; }
        out.dev.forEach((d, x) => Object.keys(d).forEach((key) => { d[key] += p.dev[x][key]; }));
        Object.keys(out.bal).forEach((key) => { out.bal[key] += p.bal[key]; });
        out.t += p.t;
      });
      out.count = out.t;
      return out;
    }

    function checkDone(rec) {
      if (!Number.isFinite(rec.resT) || !Number.isFinite(rec.resU)) {
        st.done = true;
        st.reason = 'diverged';
        return;
      }
      if (st.time >= opts.maxTime) {
        st.done = true;
        st.reason = 'time limit';
        return;
      }
      if (st.step >= opts.maxSteps) {
        st.done = true;
        st.reason = 'step limit';
        return;
      }
      if (opts.mode !== 'steady' || st.time < opts.minTime) return;
      const ok = rec.resT < opts.tolT && (!exchange || Math.abs(rec.imbalance) < opts.tolE);
      st.hold = ok ? st.hold + 1 : 0;
      if (st.hold >= opts.holdSteps) {
        st.done = true;
        st.converged = true;
        st.reason = 'converged';
      }
    }

    // Runs steps until done or until budgetMs (wall clock) is used up; returns the last record.
    function advance(budgetMs) {
      const t0 = Date.now();
      let rec = null;
      while (!st.done) {
        rec = stepOnce();
        if (typeof budgetMs === 'number' && Date.now() - t0 >= budgetMs) break;
      }
      return rec;
    }

    return {
      grid: g,
      vox,
      fluidProps: fl,
      options: opts,
      ambient: amb,
      state: st,
      history,
      notes,
      fields: { T, u, v, w, speed, nuCell },
      get averages() { return averages(); },
      windows,
      exchange,
      pressure,
      patches: vox.patches,
      fanHeat,
      step: stepOnce,
      snapshot,
      advance,
      balance: () => last
    };
  }

  return { create, DEFAULTS };
})();
