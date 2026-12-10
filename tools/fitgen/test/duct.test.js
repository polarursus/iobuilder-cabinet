'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { branch, field, wallField } = require('../duct.js');
const { surfaceNets, volume } = require('../mesh.js');

const round = (r) => [{ at: 0, a: r, b: r, n: 2 }];
const straight = (L) => [[0, 0, 0], [0, 0, L / 2], [0, 0, L]];

test('the air of a straight D80 duct, closed at both ends, has the cylinder volume', () => {
  const b = branch({ points: straight(300), sections: round(40), wall: 2, normal: 'up', ends: ['closed', 'closed'] });
  const f = field([b], { h: 2 });
  const m = surfaceNets(f.air, f.grid);
  const exact = Math.PI * 40 * 40 * 300;
  assert.ok(Math.abs(volume(m) / exact - 1) < 0.02, `air ${volume(m).toFixed(0)} vs ${exact.toFixed(0)}`);
});

test('the wall of an open D80 x 2 duct has the tube volume', () => {
  const b = branch({ points: straight(30), sections: round(40), wall: 2, normal: 'up', ends: ['open', 'open'] });
  const f = field([b], { h: 0.5 });
  const m = surfaceNets(wallField(f), f.grid);
  const exact = Math.PI * (42 * 42 - 40 * 40) * 30;
  assert.ok(Math.abs(volume(m) / exact - 1) < 0.05, `wall ${volume(m).toFixed(0)} vs ${exact.toFixed(0)}`);
});

test('a branch joining a duct leaves no wall inside the duct', () => {
  const A = branch({ points: straight(300), sections: round(40), wall: 2, normal: 'up', ends: ['closed', 'closed'] });
  const B = branch({ points: [[0, 0, 150], [100, 0, 150], [200, 0, 150]], sections: round(20), wall: 2, normal: 'up', ends: ['open', 'open'] });
  const f = field([A, B], { h: 1, blend: 3 });
  const w = wallField(f);
  const g = f.grid;
  const at = (x, y, z) => Math.round((x - g.origin[0]) / g.h) + g.nx * (Math.round((y - g.origin[1]) / g.h) + g.ny * Math.round((z - g.origin[2]) / g.h));
  // Where B's wall ring (r 20..22 about the x axis) lies inside A's air: air, not wall.
  assert.ok(w[at(30, 21, 150)] > 0, `wall field ${w[at(30, 21, 150)]}`);
  // B's own wall further out stays wall.
  assert.ok(w[at(120, 21, 150)] < 0, `wall field ${w[at(120, 21, 150)]}`);
});
