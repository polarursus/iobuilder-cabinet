globalThis.Wiring = globalThis.Wiring || {};

// Finite-volume advection and diffusion rates on the MAC grid, for the cell-centred
// temperature and the three face-centred velocity components. Advection is in flux form with
// a van Leer limited upwind reconstruction (second order away from extrema, bounded, exactly
// conservative); next to a solid or the domain edge it falls back to first-order upwind.
// Every routine adds rates (per second) into dq.
Wiring.cfdAdvect = (function () {
  'use strict';

  // Fluxes through the control-volume faces along axis a of a field with node dimensions N.
  // vel holds the advecting velocity on those faces, dimensions N with N[a] + 1, in the same
  // lexicographic order. valid (or null) marks nodes that hold a value; inflow is the value
  // carried in through the two end faces (a number, or an array indexed like vel).
  function fluxAxis(q, N, a, vel, valid, inflow, invh, dq) {
    const Nx = N[0];
    const Ny = N[1];
    const M0 = Nx + (a === 0 ? 1 : 0);
    const M1 = Ny + (a === 1 ? 1 : 0);
    const M2 = N[2] + (a === 2 ? 1 : 0);
    const sn = a === 0 ? 1 : a === 1 ? Nx : Nx * Ny;
    const La = N[a];
    const inArr = typeof inflow === 'number' ? null : inflow;
    const inNum = typeof inflow === 'number' ? inflow : 0;
    let f = 0;
    for (let k = 0; k < M2; k++) {
      for (let j = 0; j < M1; j++) {
        for (let i = 0; i < M0; i++, f++) {
          const vf = vel[f];
          if (vf === 0) continue;
          const p = a === 0 ? i : a === 1 ? j : k;
          const nR = i + Nx * (j + Ny * k);
          const nL = nR - sn;
          const hasL = p > 0;
          const hasR = p < La;
          let qf;
          if (vf > 0) {
            if (!hasL || (valid && !valid[nL])) {
              qf = inArr ? inArr[f] : inNum;
            } else {
              const qU = q[nL];
              qf = qU;
              if (hasR && p > 1 && (!valid || (valid[nR] && valid[nL - sn]))) {
                const d1 = qU - q[nL - sn];
                const d2 = q[nR] - qU;
                if (d1 * d2 > 0) qf = qU + (d1 * d2) / (d1 + d2);
              }
            }
          } else if (!hasR || (valid && !valid[nR])) {
            qf = inArr ? inArr[f] : inNum;
          } else {
            const qU = q[nR];
            qf = qU;
            if (hasL && p < La - 1 && (!valid || (valid[nL] && valid[nR + sn]))) {
              const d1 = qU - q[nR + sn];
              const d2 = q[nL] - qU;
              if (d1 * d2 > 0) qf = qU + (d1 * d2) / (d1 + d2);
            }
          }
          const flux = vf * qf * invh;
          if (hasL) dq[nL] -= flux;
          if (hasR) dq[nR] += flux;
        }
      }
    }
  }

  // High-order part of the advective flux along axis a: the limited flux minus the upwind
  // flux, added explicitly as a deferred correction to an implicit upwind step.
  function correctionAxis(q, N, a, vel, valid, invh, dq) {
    const Nx = N[0];
    const Ny = N[1];
    const M0 = Nx + (a === 0 ? 1 : 0);
    const M1 = Ny + (a === 1 ? 1 : 0);
    const M2 = N[2] + (a === 2 ? 1 : 0);
    const sn = a === 0 ? 1 : a === 1 ? Nx : Nx * Ny;
    const La = N[a];
    let f = 0;
    for (let k = 0; k < M2; k++) {
      for (let j = 0; j < M1; j++) {
        for (let i = 0; i < M0; i++, f++) {
          const vf = vel[f];
          if (vf === 0) continue;
          const p = a === 0 ? i : a === 1 ? j : k;
          if (vf > 0 ? p < 2 || p > La - 1 : p < 1 || p > La - 2) continue;
          const nR = i + Nx * (j + Ny * k);
          const nL = nR - sn;
          let d1;
          let d2;
          if (vf > 0) {
            if (valid && !(valid[nL] && valid[nR] && valid[nL - sn])) continue;
            d1 = q[nL] - q[nL - sn];
            d2 = q[nR] - q[nL];
          } else {
            if (valid && !(valid[nL] && valid[nR] && valid[nR + sn])) continue;
            d1 = q[nR] - q[nR + sn];
            d2 = q[nL] - q[nR];
          }
          if (d1 * d2 <= 0) continue;
          const flux = (vf * (d1 * d2)) / (d1 + d2) * invh;
          dq[nL] -= flux;
          dq[nR] += flux;
        }
      }
    }
  }

  // Implicit (backward Euler) upwind advection and diffusion, solved in place by symmetric
  // Gauss-Seidel sweeps: q (1/dt + outflow/h + kappa/h^2) = qStar/dt + inflow and neighbour
  // terms. vel[a]: advecting velocity on the control-volume faces along a (dimensions N with
  // N[a] + 1); free[n] === 1 marks the nodes to solve; valid (or null) the nodes a neighbour
  // value may come from; ends[a] = [low, high] as in diffuseAxis; inflow[a]: value carried in
  // through the domain ends (number or face array).
  function implicitSweeps(q, qStar, N, vel, kappa, free, valid, h, ends, inflow, dt, sweeps) {
    const Nx = N[0];
    const Ny = N[1];
    const Nz = N[2];
    const s1 = Nx;
    const s2 = Nx * Ny;
    const ih = [1 / h[0], 1 / h[1], 1 / h[2]];
    const ih2 = [ih[0] * ih[0], ih[1] * ih[1], ih[2] * ih[2]];
    const idt = 1 / dt;
    const vx = vel[0];
    const vy = vel[1];
    const vz = vel[2];
    const inNum = inflow.map((x) => (typeof x === 'number' ? x : 0));
    const inArr = inflow.map((x) => (typeof x === 'number' ? null : x));
    const node = (i, j, k, n) => {
      let diag = idt;
      let rhs = qStar[n] * idt;
      const kn = kappa[n];
      // x faces: dims (Nx+1, Ny, Nz)
      const fx = i + (Nx + 1) * (j + Ny * k);
      let out = -vx[fx];
      if (i > 0) {
        const m = n - 1;
        if (out > 0) diag += out * ih[0];
        else if (!valid || valid[m]) rhs -= out * ih[0] * q[m];
        if (!valid || valid[m]) {
          const kk = 0.5 * (kn + kappa[m]) * ih2[0];
          diag += kk;
          rhs += kk * q[m];
        }
      } else {
        if (out > 0) diag += out * ih[0];
        else rhs -= out * ih[0] * (inArr[0] ? inArr[0][fx] : inNum[0]);
        const e = ends[0][0];
        if (e !== null) {
          diag += 2 * kn * ih2[0];
          if (e !== 'noslip') rhs += 2 * kn * ih2[0] * e;
        }
      }
      out = vx[fx + 1];
      if (i < Nx - 1) {
        const m = n + 1;
        if (out > 0) diag += out * ih[0];
        else if (!valid || valid[m]) rhs -= out * ih[0] * q[m];
        if (!valid || valid[m]) {
          const kk = 0.5 * (kn + kappa[m]) * ih2[0];
          diag += kk;
          rhs += kk * q[m];
        }
      } else {
        if (out > 0) diag += out * ih[0];
        else rhs -= out * ih[0] * (inArr[0] ? inArr[0][fx + 1] : inNum[0]);
        const e = ends[0][1];
        if (e !== null) {
          diag += 2 * kn * ih2[0];
          if (e !== 'noslip') rhs += 2 * kn * ih2[0] * e;
        }
      }
      // y faces: dims (Nx, Ny+1, Nz)
      const fy = i + Nx * (j + (Ny + 1) * k);
      out = -vy[fy];
      if (j > 0) {
        const m = n - s1;
        if (out > 0) diag += out * ih[1];
        else if (!valid || valid[m]) rhs -= out * ih[1] * q[m];
        if (!valid || valid[m]) {
          const kk = 0.5 * (kn + kappa[m]) * ih2[1];
          diag += kk;
          rhs += kk * q[m];
        }
      } else {
        if (out > 0) diag += out * ih[1];
        else rhs -= out * ih[1] * (inArr[1] ? inArr[1][fy] : inNum[1]);
        const e = ends[1][0];
        if (e !== null) {
          diag += 2 * kn * ih2[1];
          if (e !== 'noslip') rhs += 2 * kn * ih2[1] * e;
        }
      }
      out = vy[fy + Nx];
      if (j < Ny - 1) {
        const m = n + s1;
        if (out > 0) diag += out * ih[1];
        else if (!valid || valid[m]) rhs -= out * ih[1] * q[m];
        if (!valid || valid[m]) {
          const kk = 0.5 * (kn + kappa[m]) * ih2[1];
          diag += kk;
          rhs += kk * q[m];
        }
      } else {
        if (out > 0) diag += out * ih[1];
        else rhs -= out * ih[1] * (inArr[1] ? inArr[1][fy + Nx] : inNum[1]);
        const e = ends[1][1];
        if (e !== null) {
          diag += 2 * kn * ih2[1];
          if (e !== 'noslip') rhs += 2 * kn * ih2[1] * e;
        }
      }
      // z faces: dims (Nx, Ny, Nz+1)
      const fz = n;
      out = -vz[fz];
      if (k > 0) {
        const m = n - s2;
        if (out > 0) diag += out * ih[2];
        else if (!valid || valid[m]) rhs -= out * ih[2] * q[m];
        if (!valid || valid[m]) {
          const kk = 0.5 * (kn + kappa[m]) * ih2[2];
          diag += kk;
          rhs += kk * q[m];
        }
      } else {
        if (out > 0) diag += out * ih[2];
        else rhs -= out * ih[2] * (inArr[2] ? inArr[2][fz] : inNum[2]);
        const e = ends[2][0];
        if (e !== null) {
          diag += 2 * kn * ih2[2];
          if (e !== 'noslip') rhs += 2 * kn * ih2[2] * e;
        }
      }
      out = vz[fz + s2];
      if (k < Nz - 1) {
        const m = n + s2;
        if (out > 0) diag += out * ih[2];
        else if (!valid || valid[m]) rhs -= out * ih[2] * q[m];
        if (!valid || valid[m]) {
          const kk = 0.5 * (kn + kappa[m]) * ih2[2];
          diag += kk;
          rhs += kk * q[m];
        }
      } else {
        if (out > 0) diag += out * ih[2];
        else rhs -= out * ih[2] * (inArr[2] ? inArr[2][fz + s2] : inNum[2]);
        const e = ends[2][1];
        if (e !== null) {
          diag += 2 * kn * ih2[2];
          if (e !== 'noslip') rhs += 2 * kn * ih2[2] * e;
        }
      }
      q[n] = rhs / diag;
    };
    for (let sweep = 0; sweep < sweeps; sweep++) {
      if (sweep % 2 === 0) {
        let n = 0;
        for (let k = 0; k < Nz; k++) for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++, n++) {
          if (free[n] === 1) node(i, j, k, n);
        }
      } else {
        let n = Nx * Ny * Nz - 1;
        for (let k = Nz - 1; k >= 0; k--) for (let j = Ny - 1; j >= 0; j--) for (let i = Nx - 1; i >= 0; i--, n--) {
          if (free[n] === 1) node(i, j, k, n);
        }
      }
    }
  }

  // Diffusion along axis a between neighbouring nodes with coefficient kappa (per node,
  // averaged on the face). ends[0], ends[1]: treatment of the two domain ends for nodes that
  // are not on them: 'noslip' (ghost = -q, wall half a node away), a number (fixed value half a
  // node away) or null (no flux).
  function diffuseAxis(q, N, a, kappa, valid, invh2, ends, dq) {
    const Nx = N[0];
    const Ny = N[1];
    const sn = a === 0 ? 1 : a === 1 ? Nx : Nx * Ny;
    const La = N[a];
    const e0 = ends[0];
    const e1 = ends[1];
    let n = 0;
    for (let k = 0; k < N[2]; k++) {
      for (let j = 0; j < Ny; j++) {
        for (let i = 0; i < Nx; i++, n++) {
          if (valid && !valid[n]) continue;
          const p = a === 0 ? i : a === 1 ? j : k;
          if (p < La - 1) {
            const m = n + sn;
            if (!valid || valid[m]) {
              const flux = 0.5 * (kappa[n] + kappa[m]) * (q[m] - q[n]) * invh2;
              dq[n] += flux;
              dq[m] -= flux;
            }
          }
          if (p === 0 && e0 !== null) {
            if (e0 === 'noslip') dq[n] -= 2 * kappa[n] * q[n] * invh2;
            else dq[n] += 2 * kappa[n] * (e0 - q[n]) * invh2;
          }
          if (p === La - 1 && e1 !== null) {
            if (e1 === 'noslip') dq[n] -= 2 * kappa[n] * q[n] * invh2;
            else dq[n] += 2 * kappa[n] * (e1 - q[n]) * invh2;
          }
        }
      }
    }
  }

  // Advecting velocity on the control-volume faces of field s (0 u, 1 v, 2 w) along axis a.
  // Same axis: mean of the two neighbouring nodes. Other axis: the a-velocity at that edge,
  // the mean of the two cells on either side along s.
  function cvVelocity(g, vel, s, a, out) {
    const n = [g.nx, g.ny, g.nz];
    const N = n.slice();
    N[s] += 1;
    const M = N.slice();
    M[a] += 1;
    const comp = vel[a];
    const C = n.slice();
    C[a] += 1;
    let f = 0;
    if (a === s) {
      const sn = a === 0 ? 1 : a === 1 ? N[0] : N[0] * N[1];
      for (let k = 0; k < M[2]; k++) for (let j = 0; j < M[1]; j++) for (let i = 0; i < M[0]; i++, f++) {
        const p = a === 0 ? i : a === 1 ? j : k;
        if (p === 0 || p === N[a]) {
          out[f] = 0;
          continue;
        }
        const nR = i + N[0] * (j + N[1] * k);
        out[f] = 0.5 * (comp[nR - sn] + comp[nR]);
      }
      return out;
    }
    const cs = s === 0 ? 1 : s === 1 ? C[0] : C[0] * C[1];
    for (let k = 0; k < M[2]; k++) for (let j = 0; j < M[1]; j++) for (let i = 0; i < M[0]; i++, f++) {
      const ps = s === 0 ? i : s === 1 ? j : k;
      const idx = i + C[0] * (j + C[1] * k);
      if (ps === 0) out[f] = comp[idx];
      else if (ps === n[s]) out[f] = comp[idx - cs];
      else out[f] = 0.5 * (comp[idx - cs] + comp[idx]);
    }
    return out;
  }

  // Node values of a cell field on the faces of axis s: mean of the two cells (or the one cell
  // at the domain edge).
  function cellToFaces(g, cellVal, s, out) {
    const n = [g.nx, g.ny, g.nz];
    const N = n.slice();
    N[s] += 1;
    const cs = s === 0 ? 1 : s === 1 ? g.nx : g.nx * g.ny;
    let f = 0;
    for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++, f++) {
      const p = s === 0 ? i : s === 1 ? j : k;
      const c = (s === 0 ? Math.min(i, g.nx - 1) : i) + g.nx * ((s === 1 ? Math.min(j, g.ny - 1) : j) + g.ny * (s === 2 ? Math.min(k, g.nz - 1) : k));
      if (p === 0 || p === n[s]) out[f] = cellVal[c];
      else out[f] = 0.5 * (cellVal[c] + cellVal[c - cs]);
    }
    return out;
  }

  // Velocity magnitude at the cell centres from the face values.
  function cellSpeed(g, u, v, w, out) {
    const { nx, ny, nz } = g;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = i + nx * (j + ny * k);
      const fx = i + (nx + 1) * (j + ny * k);
      const fy = i + nx * (j + (ny + 1) * k);
      const uc = 0.5 * (u[fx] + u[fx + 1]);
      const vc = 0.5 * (v[fy] + v[fy + nx]);
      const wc = 0.5 * (w[c] + w[c + nx * ny]);
      out[c] = Math.sqrt(uc * uc + vc * vc + wc * wc);
    }
    return out;
  }

  return { fluxAxis, correctionAxis, implicitSweeps, diffuseAxis, cvVelocity, cellToFaces, cellSpeed };
})();
