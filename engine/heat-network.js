globalThis.Wiring = globalThis.Wiring || {};

// Steady thermal network: nodes at a fixed temperature (boundaries) or free, conductances between
// two nodes (W/K), heat sources on free nodes (W) and air streams that carry rho * cp * Q (W/K)
// from one node into the next (upwind: the stream leaves a node at that node's temperature).
// Linear, solved directly. Temperatures in degC.
//   const net = Wiring.heatNetwork.create();
//   net.fixed('amb', 45); net.node('air'); net.link('air', 'amb', 2.5); net.heat('air', 30);
//   net.stream('supply', 'air', 10); net.solve() -> { T: { id: degC }, flow(a, b) W from a to b }
Wiring.heatNetwork = (function () {
  'use strict';

  function solveLinear(M, r) {
    const n = r.length;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      if (Math.abs(M[p][c]) < 1e-12) throw new Error('heat network: a free node has no path to a fixed temperature');
      [M[c], M[p]] = [M[p], M[c]];
      [r[c], r[p]] = [r[p], r[c]];
      for (let i = c + 1; i < n; i++) {
        const f = M[i][c] / M[c][c];
        if (!f) continue;
        for (let k = c; k < n; k++) M[i][k] -= f * M[c][k];
        r[i] -= f * r[c];
      }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let s = r[i];
      for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k];
      x[i] = s / M[i][i];
    }
    return x;
  }

  function create() {
    const fixedT = new Map();
    const free = [];
    const links = [];
    const streams = [];
    const sources = new Map();
    const known = (id) => fixedT.has(id) || free.includes(id);
    const check = (id) => { if (!known(id)) throw new Error(`heat network: unknown node ${id}`); };

    const api = {
      fixed(id, t) { fixedT.set(id, t); return api; },
      node(id) { if (!known(id)) free.push(id); return api; },
      link(a, b, g) { check(a); check(b); if (g > 0) links.push([a, b, g]); return api; },
      heat(id, w) { check(id); sources.set(id, (sources.get(id) || 0) + w); return api; },
      stream(from, to, c) { check(from); check(to); if (c > 0) streams.push([from, to, c]); return api; },
      solve() {
        const n = free.length;
        const idx = new Map(free.map((id, i) => [id, i]));
        const M = Array.from({ length: n }, () => new Array(n).fill(0));
        const r = free.map((id) => sources.get(id) || 0);
        const add = (id, other, g) => {
          const i = idx.get(id);
          if (i === undefined) return;
          M[i][i] += g;
          if (idx.has(other)) M[i][idx.get(other)] -= g;
          else r[i] += g * fixedT.get(other);
        };
        links.forEach(([a, b, g]) => { add(a, b, g); add(b, a, g); });
        // A stream into node b brings c * T(a) and leaves b at T(b).
        streams.forEach(([a, b, c]) => add(b, a, c));
        const x = solveLinear(M, r);
        const T = Object.fromEntries([...fixedT.entries(), ...free.map((id, i) => [id, x[i]])]);
        const flow = (a, b) => links.filter((l) => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a)).reduce((s, [, , g]) => s + g * (T[a] - T[b]), 0);
        return { T, flow };
      }
    };
    return api;
  }

  return { create, solveLinear };
})();
