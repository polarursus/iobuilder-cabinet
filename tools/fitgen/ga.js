// Real-coded genetic algorithm with a seeded random source: tournament selection, BLX-alpha
// crossover, Gaussian mutation shrinking over the generations, elitism, a partial restart round
// the best when it stalls, and a Nelder-Mead polish of the best at the end. Minimises.
//   evolve({ genes: [{ lo, hi }], fitness: (x) -> number, pop, generations, seed, start: [x],
//            onGeneration: (g, best) }) -> { best: { x, f }, history: [f per generation] }
'use strict';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nelderMead(f, x0, step, iters) {
  const n = x0.length;
  let simplex = [x0.slice()];
  for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += step; simplex.push(x); }
  let vals = simplex.map(f);
  for (let it = 0; it < iters; it++) {
    const order = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
    simplex = order.map((i) => simplex[i]);
    vals = order.map((i) => vals[i]);
    const c = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += simplex[i][j] / n;
    const w = simplex[n];
    const r = c.map((v, j) => v + (v - w[j]));
    const fr = f(r);
    if (fr < vals[0]) {
      const e = c.map((v, j) => v + 2 * (v - w[j]));
      const fe = f(e);
      if (fe < fr) { simplex[n] = e; vals[n] = fe; } else { simplex[n] = r; vals[n] = fr; }
    } else if (fr < vals[n - 1]) {
      simplex[n] = r; vals[n] = fr;
    } else {
      const k = c.map((v, j) => v + 0.5 * (w[j] - v));
      const fk = f(k);
      if (fk < vals[n]) { simplex[n] = k; vals[n] = fk; } else {
        for (let i = 1; i <= n; i++) { simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j])); vals[i] = f(simplex[i]); }
      }
    }
  }
  const best = vals.indexOf(Math.min(...vals));
  return { x: simplex[best], f: vals[best] };
}

function evolve(opts) {
  const G = opts.genes;
  const n = G.length;
  const rnd = mulberry32(opts.seed || 1);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const clamp = (u) => Math.min(1, Math.max(0, u));
  const toX = (u) => u.map((v, i) => G[i].lo + v * (G[i].hi - G[i].lo));
  const fromX = (x) => x.map((v, i) => clamp((v - G[i].lo) / (G[i].hi - G[i].lo || 1)));
  const fit = (u) => opts.fitness(toX(u));
  const popN = opts.pop || 60;
  const gens = opts.generations || 200;
  let pop = [];
  (opts.start || []).forEach((x) => pop.push(fromX(x)));
  while (pop.length < popN) pop.push(Array.from({ length: n }, () => rnd()));
  let vals = pop.map(fit);
  const history = [];
  let bestF = Infinity;
  let stall = 0;
  const tour = () => {
    let b = Math.floor(rnd() * popN);
    for (let k = 0; k < 2; k++) { const c = Math.floor(rnd() * popN); if (vals[c] < vals[b]) b = c; }
    return pop[b];
  };
  for (let g = 0; g < gens; g++) {
    const order = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
    const sigma = 0.15 * Math.pow(0.02 / 0.15, g / Math.max(1, gens - 1));
    const next = [pop[order[0]], pop[order[1]]];
    const pm = Math.max(1 / n, 0.1);
    while (next.length < popN) {
      const a = tour();
      const b = tour();
      const child = a.map((v, i) => {
        const lo = Math.min(v, b[i]);
        const hi = Math.max(v, b[i]);
        const d = (hi - lo) * 0.3;
        let c = rnd() < 0.9 ? lo - d + rnd() * (hi - lo + 2 * d) : v;
        if (rnd() < pm) c += sigma * gauss();
        return clamp(c);
      });
      next.push(child);
    }
    pop = next;
    vals = pop.map(fit);
    const bi = vals.indexOf(Math.min(...vals));
    if (vals[bi] < bestF - 1e-12) { bestF = vals[bi]; stall = 0; } else stall++;
    if (stall > 25) {
      const best = pop[bi];
      for (let i = 0; i < popN; i++) if (i !== bi && rnd() < 0.5) { pop[i] = best.map((v) => clamp(v + 0.1 * gauss())); vals[i] = fit(pop[i]); }
      stall = 0;
    }
    history.push(bestF);
    if (opts.onGeneration) opts.onGeneration(g, { x: toX(pop[bi]), f: vals[bi] });
  }
  const bi = vals.indexOf(Math.min(...vals));
  let best = { x: toX(pop[bi]), f: vals[bi] };
  if (opts.polish !== false) {
    const p = nelderMead((u) => fit(u.map(clamp)), pop[bi], 0.02, opts.polishIters || 60 * n);
    if (p.f < best.f) best = { x: toX(p.x.map(clamp)), f: p.f };
  }
  return { best, history };
}

module.exports = { evolve, mulberry32, nelderMead };
