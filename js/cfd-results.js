globalThis.Wiring = globalThis.Wiring || {};

// Results of a CFD run: air temperatures (mean, extremes, by height), every heat source with
// its surface and surrounding air temperature, the heat through each enclosure face and each
// opening, and the energy balance. Time averages are used when the run collected them.
Wiring.cfdResults = (function () {
  'use strict';

  const round = (v, d) => {
    const f = Math.pow(10, d === undefined ? 2 : d);
    return Math.round(v * f) / f;
  };

  function fieldsOf(solver) {
    const a = solver.averages;
    if (a && a.count > 0) {
      const k = 1 / a.count;
      const sc = (arr) => Float64Array.from(arr, (x) => x * k);
      return { T: sc(a.T), u: sc(a.u), v: sc(a.v), w: sc(a.w), averaged: true, window: a.count };
    }
    const f = solver.fields;
    return { T: f.T, u: f.u, v: f.v, w: f.w, averaged: false, window: 0 };
  }

  // Mean air temperature of every horizontal layer of cells (bottom up).
  function layers(g, fluid, T) {
    const out = [];
    for (let j = 0; j < g.ny; j++) {
      let s = 0;
      let m = 0;
      for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
        const c = i + g.nx * (j + g.ny * k);
        if (!fluid[c]) continue;
        s += T[c];
        m++;
      }
      out.push(m ? s / m : NaN);
    }
    return out;
  }

  // Layer mean at a relative height (0 floor, 1 roof), linear between layer centres.
  function atHeight(g, lay, rel) {
    const y = rel * g.ny - 0.5;
    const j0 = Math.max(0, Math.min(g.ny - 1, Math.floor(y)));
    const j1 = Math.min(g.ny - 1, j0 + 1);
    const t = Math.max(0, Math.min(1, y - j0));
    return lay[j0] * (1 - t) + lay[j1] * t;
  }

  function summary(solver) {
    const g = solver.grid;
    const vox = solver.vox;
    const fluid = vox.fluid;
    const fs = fieldsOf(solver);
    const T = fs.T;
    let sum = 0;
    let m = 0;
    let tMax = -Infinity;
    let tMin = Infinity;
    let at = null;
    for (let c = 0; c < g.n; c++) {
      if (!fluid[c]) continue;
      sum += T[c];
      m++;
      if (T[c] > tMax) {
        tMax = T[c];
        at = c;
      }
      if (T[c] < tMin) tMin = T[c];
    }
    const speed = new Float64Array(g.n);
    Wiring.cfdAdvect.cellSpeed(g, fs.u, fs.v, fs.w, speed);
    let vMax = 0;
    let vSum = 0;
    for (let c = 0; c < g.n; c++) {
      if (!fluid[c]) continue;
      vSum += speed[c];
      if (speed[c] > vMax) vMax = speed[c];
    }
    const lay = layers(g, fluid, T);
    const thirds = [0, 1, 2].map((b) => {
      const j0 = Math.floor((b * g.ny) / 3);
      const j1 = Math.floor(((b + 1) * g.ny) / 3);
      const part = lay.slice(j0, j1).filter((x) => !Number.isNaN(x));
      return part.reduce((a, x) => a + x, 0) / Math.max(part.length, 1);
    });
    const ix = at % g.nx;
    const iy = Math.floor(at / g.nx) % g.ny;
    const iz = Math.floor(at / (g.nx * g.ny));
    const amb = solver.ambient.T;
    const out = {
      grid: { nx: g.nx, ny: g.ny, nz: g.nz, cellMm: g.h.map((x) => round(x * 1000, 1)), airCells: vox.fluidCells },
      run: { steps: solver.state.step, time: round(solver.state.time, 1), converged: solver.state.converged, reason: solver.state.reason, averaged: fs.averaged, window: round(fs.window, 1) },
      ambient: amb,
      air: {
        mean: round(sum / m),
        max: round(tMax),
        min: round(tMin),
        maxAt: Wiring.cfdGrid.centreMm(g, ix, iy, iz).map((x) => Math.round(x)),
        bottom: round(thirds[0]),
        middle: round(thirds[1]),
        top: round(thirds[2]),
        at050: round(atHeight(g, lay, 0.5)),
        at075: round(atHeight(g, lay, 0.75)),
        at100: round(atHeight(g, lay, 1)),
        speedMax: round(vMax, 3),
        speedMean: round(vSum / m, 3)
      },
      layers: lay.map((x) => round(x)),
      notes: solver.notes.slice()
    };
    const ex = solver.exchange;
    if (!ex) return out;
    const a = solver.averages;
    const useAvg = a && a.count > 0;
    const k = useAvg ? 1 / a.count : 1;
    out.devices = ex.srcs.map((s, n) => {
      const d = useAvg ? a.dev[n] : Object.assign({ tDev: ex.nodes.tDev[n] }, ex.devices[n]);
      return {
        id: s.id,
        label: s.label,
        watts: s.watts,
        surface: round(d.tDev * k),
        air: round(d.tAdj * k),
        airMax: round(d.tAdjMax * k),
        airSpeed: round(d.vAdj * k, 3),
        convection: round(d.conv * k),
        radiation: round(d.rad * k),
        plate: round(d.plate * k),
        resolved: s.contact.cells.length > 0
      };
    });
    const wallT = useAvg ? Float64Array.from(a.wall, (x) => x * k) : ex.nodes.tWall;
    const wallQ = useAvg ? Float64Array.from(a.wallQ, (x) => x * k) : ex.nodes.qWallOut;
    const W = vox.walls;
    out.faces = Wiring.cfdGrid.FACES.map((name, f) => {
      let area = 0;
      let tA = 0;
      let q = 0;
      for (let e = 0; e < W.count; e++) {
        if (W.face[e] !== f) continue;
        area += W.area[e];
        tA += W.area[e] * wallT[e];
        q += wallQ[e];
      }
      return { face: name, area: round(area, 4), inner: area ? round(tA / area) : null, heat: round(q) };
    });
    const bal = solver.balance();
    out.openings = (bal.perPatch || []).map((p) => ({ id: p.id, kind: p.kind, flowM3h: round(p.flow * 3600, 1), enthalpyW: round(p.enthalpy) }));
    const b = useAvg ? { pIn: a.bal.pIn * k, walls: a.bal.walls * k, vents: a.bal.vents * k, imbalance: a.bal.imbalance * k } : bal;
    out.balance = {
      inW: round(b.pIn),
      wallsW: round(b.walls),
      openingsW: round(b.vents),
      imbalancePct: b.pIn > 0 ? round((100 * b.imbalance) / b.pIn) : 0
    };
    if (solver.exchange.nodes.tPlate.length) {
      const tp = solver.exchange.nodes.tPlate;
      out.plate = { mean: round(tp.reduce((x, y) => x + y, 0) / tp.length), max: round(Math.max(...tp)) };
    }
    out.mrt = round(ex.tMrt);
    return out;
  }

  // Temperature and in-plane velocity on a plane of cells: axis 0, 1 or 2 and the cell index
  // along it. Solid cells carry NaN.
  function slice(solver, axis, index) {
    const g = solver.grid;
    const fs = fieldsOf(solver);
    const n = [g.nx, g.ny, g.nz];
    const plane = [0, 1, 2].filter((a) => a !== axis);
    const A = n[plane[0]];
    const B = n[plane[1]];
    const T = new Float32Array(A * B);
    const va = new Float32Array(A * B);
    const vb = new Float32Array(A * B);
    const comp = [fs.u, fs.v, fs.w];
    const ijk = [0, 0, 0];
    ijk[axis] = Math.max(0, Math.min(n[axis] - 1, index));
    const centred = (a, i, j, k) => {
      if (a === 0) {
        const f = i + (g.nx + 1) * (j + g.ny * k);
        return 0.5 * (comp[0][f] + comp[0][f + 1]);
      }
      if (a === 1) {
        const f = i + g.nx * (j + (g.ny + 1) * k);
        return 0.5 * (comp[1][f] + comp[1][f + g.nx]);
      }
      const f = i + g.nx * (j + g.ny * k);
      return 0.5 * (comp[2][f] + comp[2][f + g.nx * g.ny]);
    };
    for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) {
      ijk[plane[0]] = a;
      ijk[plane[1]] = b;
      const c = ijk[0] + g.nx * (ijk[1] + g.ny * ijk[2]);
      const x = a + A * b;
      if (!solver.vox.fluid[c]) {
        T[x] = NaN;
        continue;
      }
      T[x] = fs.T[c];
      va[x] = centred(plane[0], ijk[0], ijk[1], ijk[2]);
      vb[x] = centred(plane[1], ijk[0], ijk[1], ijk[2]);
    }
    return { axis, index: ijk[axis], plane, width: A, height: B, cell: plane.map((p) => g.h[p] * 1000), T, va, vb };
  }

  // Cell fields for drawing, as transferable typed arrays: temperature and the cell-centred
  // velocity (x, y, z per cell); solid cells have NaN temperature and zero velocity.
  function fieldPack(solver) {
    const g = solver.grid;
    const fs = fieldsOf(solver);
    const T = new Float32Array(g.n);
    const vel = new Float32Array(3 * g.n);
    const { nx, ny, nz } = g;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = i + nx * (j + ny * k);
      if (!solver.vox.fluid[c]) {
        T[c] = NaN;
        continue;
      }
      T[c] = fs.T[c];
      const fx = i + (nx + 1) * (j + ny * k);
      const fy = i + nx * (j + (ny + 1) * k);
      vel[3 * c] = 0.5 * (fs.u[fx] + fs.u[fx + 1]);
      vel[3 * c + 1] = 0.5 * (fs.v[fy] + fs.v[fy + nx]);
      vel[3 * c + 2] = 0.5 * (fs.w[c] + fs.w[c + nx * ny]);
    }
    return { nx, ny, nz, cellMm: g.h.map((x) => x * 1000), T, vel, owner: Int16Array.from(solver.vox.owner) };
  }

  return { summary, slice, fieldPack };
})();
