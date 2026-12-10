'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { evolve } = require('../ga.js');

const rosenbrock = (x) => {
  let f = 0;
  for (let i = 0; i + 1 < x.length; i++) f += 100 * (x[i + 1] - x[i] * x[i]) ** 2 + (1 - x[i]) ** 2;
  return f;
};
const genes = Array.from({ length: 4 }, () => ({ lo: -2, hi: 2 }));

test('Rosenbrock in 4-D comes under 1e-3 within 300 generations', () => {
  const r = evolve({ genes, fitness: rosenbrock, pop: 60, generations: 300, seed: 7 });
  assert.ok(r.best.f < 1e-3, `f ${r.best.f}`);
  r.best.x.forEach((v) => assert.ok(Math.abs(v - 1) < 0.05, `x ${r.best.x}`));
});

test('the same seed gives the same result', () => {
  const a = evolve({ genes, fitness: rosenbrock, pop: 30, generations: 40, seed: 3, polish: false });
  const b = evolve({ genes, fitness: rosenbrock, pop: 30, generations: 40, seed: 3, polish: false });
  assert.deepStrictEqual(a.best, b.best);
});
