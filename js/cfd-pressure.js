globalThis.Wiring = globalThis.Wiring || {};

// Pressure projection on the MAC grid: solves A phi = -div(u*) over the air cells, A being the
// negative 7-point Laplacian with zero normal gradient at closed faces and phi = 0 on vent
// faces, then u = u* - grad(phi). phi = p dt / rho. Conjugate gradients with a modified
// incomplete Cholesky MIC(0) preconditioner (Bridson, Fluid Simulation for Computer
// Graphics), warm-started from the previous phi.
Wiring.cfdPressure = (function () {
  'use strict';

  const F = () => Wiring.cfdVoxel.FACE;
  const TAU = 0.97;
  const SAFETY = 0.25;

  // Air regions connected through open faces; a region without a vent has a pressure level of
  // its own, which one pinned cell fixes.
  function regions(g, fluid, flags, venty) {
    const { nx, ny, nz } = g;
    const [fu, fv, fw] = flags;
    const id = new Int32Array(g.n).fill(-1);
    const list = [];
    const stack = new Int32Array(g.n);
    for (let start = 0; start < g.n; start++) {
      if (!fluid[start] || id[start] >= 0) continue;
      const r = { cells: 0, vent: false, first: start };
      const rid = list.length;
      list.push(r);
      let top = 0;
      stack[top++] = start;
      id[start] = rid;
      while (top) {
        const c = stack[--top];
        r.cells++;
        if (venty[c]) r.vent = true;
        const i = c % nx;
        const j = Math.floor(c / nx) % ny;
        const k = Math.floor(c / (nx * ny));
        const push = (q) => {
          if (id[q] < 0) {
            id[q] = rid;
            stack[top++] = q;
          }
        };
        if (i > 0 && fu[i + (nx + 1) * (j + ny * k)] === 1) push(c - 1);
        if (i < nx - 1 && fu[i + 1 + (nx + 1) * (j + ny * k)] === 1) push(c + 1);
        if (j > 0 && fv[i + nx * (j + (ny + 1) * k)] === 1) push(c - nx);
        if (j < ny - 1 && fv[i + nx * (j + 1 + (ny + 1) * k)] === 1) push(c + nx);
        if (k > 0 && fw[i + nx * (j + ny * k)] === 1) push(c - nx * ny);
        if (k < nz - 1 && fw[i + nx * (j + ny * (k + 1))] === 1) push(c + nx * ny);
      }
    }
    return { id, list };
  }

  function create(g, vox) {
    const { nx, ny, nz, n } = g;
    const nxy = nx * ny;
    const o = nxy;
    const len = n + 2 * o;
    const [fu, fv, fw] = vox.flags;
    const fluid = vox.fluid;
    const ix = 1 / (g.hx * g.hx);
    const iy = 1 / (g.hy * g.hy);
    const iz = 1 / (g.hz * g.hz);
    const diag = new Float64Array(len);
    const ax = new Float64Array(len);
    const ay = new Float64Array(len);
    const az = new Float64Array(len);
    const venty = new Uint8Array(n);
    const VENT = F().VENT;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) {
      const t = fu[i + (nx + 1) * (j + ny * k)];
      const c = i + nx * (j + ny * k);
      if (t === 1) {
        diag[o + c] += ix;
        diag[o + c - 1] += ix;
        ax[o + c - 1] = ix;
      } else if (t === VENT) {
        const cc = i === 0 ? c : c - 1;
        diag[o + cc] += 2 * ix;
        venty[cc] = 1;
      }
    }
    for (let k = 0; k < nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) {
      const t = fv[i + nx * (j + (ny + 1) * k)];
      const c = i + nx * (j + ny * k);
      if (t === 1) {
        diag[o + c] += iy;
        diag[o + c - nx] += iy;
        ay[o + c - nx] = iy;
      } else if (t === VENT) {
        const cc = j === 0 ? c : c - nx;
        diag[o + cc] += 2 * iy;
        venty[cc] = 1;
      }
    }
    for (let k = 0; k <= nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const t = fw[i + nx * (j + ny * k)];
      const c = i + nx * (j + ny * k);
      if (t === 1) {
        diag[o + c] += iz;
        diag[o + c - nxy] += iz;
        az[o + c - nxy] = iz;
      } else if (t === VENT) {
        const cc = k === 0 ? c : c - nxy;
        diag[o + cc] += 2 * iz;
        venty[cc] = 1;
      }
    }
    const reg = regions(g, fluid, vox.flags, venty);
    // A pinned cell adds to its diagonal; with a compatible right-hand side the solution only
    // shifts by a constant, so the velocity correction is unchanged.
    reg.list.forEach((r) => {
      if (!r.vent) diag[o + r.first] += Math.min(ix, iy, iz);
    });
    // Isolated air cells with no open face get a unit diagonal and stay at phi = 0.
    for (let c = 0; c < n; c++) if (fluid[c] && diag[o + c] === 0) diag[o + c] = 1;

    const precon = new Float64Array(len);
    for (let c = 0; c < n; c++) {
      if (!fluid[c]) continue;
      const a = o + c;
      const pi = precon[a - 1];
      const pj = precon[a - nx];
      const pk = precon[a - nxy];
      const ai = ax[a - 1] * pi;
      const aj = ay[a - nx] * pj;
      const ak = az[a - nxy] * pk;
      let e = diag[a] - ai * ai - aj * aj - ak * ak
        - TAU * (ax[a - 1] * (ay[a - 1] + az[a - 1]) * pi * pi
          + ay[a - nx] * (ax[a - nx] + az[a - nx]) * pj * pj
          + az[a - nxy] * (ax[a - nxy] + ay[a - nxy]) * pk * pk);
      if (e < SAFETY * diag[a]) e = diag[a];
      precon[a] = 1 / Math.sqrt(e);
    }

    const phi = new Float64Array(len);
    const r = new Float64Array(len);
    const z = new Float64Array(len);
    const s = new Float64Array(len);
    const q = new Float64Array(len);
    const b = new Float64Array(len);
    const regionSum = new Float64Array(reg.list.length);
    const regionCells = Float64Array.from(reg.list.map((x) => x.cells));

    function applyA(x, out) {
      for (let c = 0; c < n; c++) {
        const a = o + c;
        out[a] = diag[a] * x[a]
          - ax[a] * x[a + 1] - ax[a - 1] * x[a - 1]
          - ay[a] * x[a + nx] - ay[a - nx] * x[a - nx]
          - az[a] * x[a + nxy] - az[a - nxy] * x[a - nxy];
      }
    }

    function applyM(rr, out) {
      for (let c = 0; c < n; c++) {
        const a = o + c;
        if (!fluid[c]) continue;
        const t = rr[a] + ax[a - 1] * precon[a - 1] * q[a - 1]
          + ay[a - nx] * precon[a - nx] * q[a - nx]
          + az[a - nxy] * precon[a - nxy] * q[a - nxy];
        q[a] = t * precon[a];
      }
      for (let c = n - 1; c >= 0; c--) {
        const a = o + c;
        if (!fluid[c]) continue;
        const t = q[a] + ax[a] * precon[a] * out[a + 1]
          + ay[a] * precon[a] * out[a + nx]
          + az[a] * precon[a] * out[a + nxy];
        out[a] = t * precon[a];
      }
    }

    function dot(x, y) {
      let sum = 0;
      for (let a = o; a < o + n; a++) sum += x[a] * y[a];
      return sum;
    }

    function maxAbs(x) {
      let m = 0;
      for (let a = o; a < o + n; a++) {
        const v = Math.abs(x[a]);
        if (v > m) m = v;
      }
      return m;
    }

    // b holds -div(u*); returns the iterations and the final max residual (= max divergence).
    function solve(tol, maxIt) {
      regionSum.fill(0);
      for (let c = 0; c < n; c++) if (fluid[c]) regionSum[reg.id[c]] += b[o + c];
      for (let c = 0; c < n; c++) {
        if (!fluid[c]) continue;
        const rid = reg.id[c];
        if (!reg.list[rid].vent) b[o + c] -= regionSum[rid] / regionCells[rid];
      }
      applyA(phi, q);
      for (let a = o; a < o + n; a++) r[a] = b[a] - q[a];
      let res = maxAbs(r);
      if (res <= tol) return { iterations: 0, residual: res };
      q.fill(0);
      applyM(r, z);
      s.set(z);
      let sigma = dot(z, r);
      let it = 0;
      for (it = 1; it <= maxIt; it++) {
        applyA(s, z);
        const den = dot(s, z);
        if (!(Math.abs(den) > 0)) break;
        const alpha = sigma / den;
        for (let a = o; a < o + n; a++) {
          phi[a] += alpha * s[a];
          r[a] -= alpha * z[a];
        }
        res = maxAbs(r);
        if (res <= tol) break;
        q.fill(0);
        applyM(r, z);
        const sigmaNew = dot(z, r);
        const beta = sigmaNew / sigma;
        sigma = sigmaNew;
        for (let a = o; a < o + n; a++) s[a] = z[a] + beta * s[a];
      }
      return { iterations: Math.min(it, maxIt), residual: res };
    }

    // Projects u, v, w (face arrays) in place; fan and closed faces keep their values.
    function project(u, v, w, tol, maxIt) {
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = i + nx * (j + ny * k);
        if (!fluid[c]) {
          b[o + c] = 0;
          continue;
        }
        const fx = i + (nx + 1) * (j + ny * k);
        const fy = i + nx * (j + (ny + 1) * k);
        const fz = c;
        b[o + c] = -((u[fx + 1] - u[fx]) / g.hx + (v[fy + nx] - v[fy]) / g.hy + (w[fz + nxy] - w[fz]) / g.hz);
      }
      const info = solve(tol, maxIt);
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) {
        const f = i + (nx + 1) * (j + ny * k);
        const t = fu[f];
        const c = i + nx * (j + ny * k);
        if (t === 1) u[f] -= (phi[o + c] - phi[o + c - 1]) / g.hx;
        else if (t === VENT) u[f] -= i === 0 ? (2 * phi[o + c]) / g.hx : (-2 * phi[o + c - 1]) / g.hx;
      }
      for (let k = 0; k < nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) {
        const f = i + nx * (j + (ny + 1) * k);
        const t = fv[f];
        const c = i + nx * (j + ny * k);
        if (t === 1) v[f] -= (phi[o + c] - phi[o + c - nx]) / g.hy;
        else if (t === VENT) v[f] -= j === 0 ? (2 * phi[o + c]) / g.hy : (-2 * phi[o + c - nx]) / g.hy;
      }
      for (let k = 0; k <= nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const f = i + nx * (j + ny * k);
        const t = fw[f];
        const c = f;
        if (t === 1) w[f] -= (phi[o + c] - phi[o + c - nxy]) / g.hz;
        else if (t === VENT) w[f] -= k === 0 ? (2 * phi[o + c]) / g.hz : (-2 * phi[o + c - nxy]) / g.hz;
      }
      return info;
    }

    function divergenceMax(u, v, w) {
      let m = 0;
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = i + nx * (j + ny * k);
        if (!fluid[c]) continue;
        const fx = i + (nx + 1) * (j + ny * k);
        const fy = i + nx * (j + (ny + 1) * k);
        const d = Math.abs((u[fx + 1] - u[fx]) / g.hx + (v[fy + nx] - v[fy]) / g.hy + (w[c + nxy] - w[c]) / g.hz);
        if (d > m) m = d;
      }
      return m;
    }

    // phi scales with dt; a changed time step rescales the warm start.
    function rescale(f) {
      for (let a = o; a < o + n; a++) phi[a] *= f;
    }

    return { project, divergenceMax, rescale, regions: reg.list.length, closedRegions: reg.list.filter((x) => !x.vent).length, phi, offset: o };
  }

  return { create };
})();
