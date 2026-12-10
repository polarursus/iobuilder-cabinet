'use strict';

const test = require('node:test');
const assert = require('node:assert');
const F = require('../features.js');

const at = (r, phi, y) => [r * Math.sin(phi * Math.PI / 180), y, r * Math.cos(phi * Math.PI / 180)];

test('an arc slab is negative inside, positive outside its span and its radii', () => {
  const s = F.arcSlab(100, 120, 0, 10, 170, 190);
  assert.ok(s(...at(110, 180, 5)) < 0);
  assert.ok(s(...at(110, 200, 5)) > 0);
  assert.ok(s(...at(130, 180, 5)) > 0);
});

test('the signed arc distance is negative inside the arc', () => {
  assert.ok(F.arcSigned(180, 170, 190, 100) < 0);
  assert.ok(F.arcSigned(200, 170, 190, 100) > 0);
  assert.ok(Math.abs(F.arcSigned(180, 170, 190, 100) + 10 * Math.PI / 180 * 100) < 1e-9);
});

test('a kidney slot is negative along its arc and at its round ends only', () => {
  const k = F.kidney(150, 20, 170, 190, 0, 10);
  assert.ok(k(...at(150, 180, 5)) < 0);
  assert.ok(k(...at(150, 172, 5)) < 0);
  assert.ok(k(...at(165, 180, 5)) > 0);
});
