// Real-coded genetic algorithm that evaluates a whole generation at once (so the evaluation can
// run in parallel): tournament selection, BLX-alpha crossover, Gaussian mutation shrinking over
// the generations, elitism, a partial restart round the best when it stalls. Minimises.
//   await evolve({ genes: [{ lo, hi }], evaluate: async (xs) -> [f], pop, generations, seed,
//                  start: [x], onGeneration: (g, best, pop) }) -> { best: { x, f }, history }
'use strict';

const { mulberry32 } = require('../fitgen/ga.js');

async function evolve(o) {
  const rnd = mulberry32(o.seed || 1);
  const G = o.genes;
  const n = G.length;
  const P = o.pop || 24;
  const clamp = (x) => x.map((v, i) => Math.min(G[i].hi, Math.max(G[i].lo, v)));
  const random = () => G.map((g) => g.lo + rnd() * (g.hi - g.lo));
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  let pop = (o.start || []).slice(0, P).map(clamp);
  while (pop.length < P) pop.push(random());
  let fit = await o.evaluate(pop);
  const history = [];
  let best = { x: pop[0], f: Infinity };
  let stall = 0;
  const gens = o.generations || 20;
  for (let g = 0; g < gens; g++) {
    const order = fit.map((f, i) => i).sort((a, b) => fit[a] - fit[b]);
    if (fit[order[0]] < best.f - 1e-12) {
      best = { x: pop[order[0]].slice(), f: fit[order[0]] };
      stall = 0;
    } else stall++;
    history.push(best.f);
    if (o.onGeneration) o.onGeneration(g, best, pop.map((x, i) => ({ x, f: fit[i] })));
    if (g === gens - 1) break;
    const pick = () => {
      let w = Math.floor(rnd() * P);
      for (let k = 0; k < 2; k++) {
        const c = Math.floor(rnd() * P);
        if (fit[c] < fit[w]) w = c;
      }
      return pop[w];
    };
    const sigma = 0.12 * (1 - g / gens) + 0.02;
    const next = order.slice(0, 2).map((i) => pop[i].slice());
    if (stall >= 5) {
      // Restart half the population round the best.
      while (next.length < P / 2) next.push(clamp(best.x.map((v, i) => v + gauss() * 0.05 * (G[i].hi - G[i].lo))));
      while (next.length < P) next.push(random());
      stall = 0;
    }
    while (next.length < P) {
      const a = pick();
      const b = pick();
      const child = a.map((v, i) => {
        const lo = Math.min(v, b[i]);
        const hi = Math.max(v, b[i]);
        const d = hi - lo;
        let c = lo - 0.5 * d + rnd() * 2 * d;
        if (rnd() < 1.5 / n) c += gauss() * sigma * (G[i].hi - G[i].lo);
        return c;
      });
      next.push(clamp(child));
    }
    pop = next;
    fit = await o.evaluate(pop);
  }
  return { best, history };
}

module.exports = { evolve };
