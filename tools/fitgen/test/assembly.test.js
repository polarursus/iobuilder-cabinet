'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { pieces, post } = require('../assembly.js');
const { branch } = require('../duct.js');

const spec = { points: [[0, 0, 0], [0, 200, 0], [0, 400, 0]], sections: [{ at: 0, a: 20, b: 10, n: 2 }], wall: 2, normal: [1, 0, 0], ends: ['open', 'open'] };

test('a branch cut once gives two pieces, the first running on as a spigot', () => {
  const r = pieces(spec, [200], { L: 12, gap: 0.3 });
  assert.strictEqual(r.pieces.length, 2);
  const a = branch(r.pieces[0].spec);
  const b = branch(r.pieces[1].spec);
  assert.ok(Math.abs(a.length - 212) < 1, `first ${a.length}`);
  assert.ok(Math.abs(b.length - 200) < 1, `second ${b.length}`);
  assert.strictEqual(r.pieces[0].sleeve, null);
  const sl = branch(r.pieces[1].sleeve);
  assert.ok(Math.abs(sl.samples[0].a - 22.3) < 1e-6 && Math.abs(sl.length - 12) < 1, `sleeve ${sl.samples[0].a} ${sl.length}`);
});

test('a post is solid along its axis and hollow at its far end', () => {
  const f = post([0, 0, 0], [0, 0, 1], 20, { r: 5, hole: 2.8, depth: 9 });
  assert.ok(f(0, 0, 5) < 0);
  assert.ok(f(0, 0, 15) > 0);
  assert.ok(f(4, 0, 15) < 0);
  assert.ok(f(0, 0, 25) > 0);
});
