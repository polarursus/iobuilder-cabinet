'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { branch } = require('../duct.js');
const { AIR, ROUGH, branchLoss, splitFlow, sectionArea } = require('../loss.js');

const round = (r) => [{ at: 0, a: r, b: r, n: 2 }];
const dyn = (v) => 0.5 * AIR.rho * v * v;

test('a superellipse with n 2 has the ellipse area', () => {
  assert.ok(Math.abs(sectionArea(30, 20, 2) / (Math.PI * 600) - 1) < 1e-6);
  assert.ok(sectionArea(30, 20, 12) > 0.95 * 2400 && sectionArea(30, 20, 12) < 2400);
});

test('a straight D50 pipe, 1 m, 30 m3/h loses the Darcy-Weisbach friction', () => {
  const b = branch({ points: [[0, 0, 0], [0, 0, 500], [0, 0, 1000]], sections: round(25), wall: 2, normal: 'up' });
  const r = branchLoss(b, 30, { bends: false, area: false, exit: false });
  const v = 30 / 3600 / (Math.PI * 0.025 * 0.025);
  const re = (AIR.rho * v * 0.05) / AIR.mu;
  const f = 0.25 / Math.pow(Math.log10(ROUGH / (3.7 * 0.05) + 5.74 / Math.pow(re, 0.9)), 2);
  const exact = f * (1 / 0.05) * dyn(v);
  assert.ok(Math.abs(r.dp / exact - 1) < 0.02, `${r.dp} vs ${exact}`);
});

test('a smooth 90 deg bend at R/D 1.5 loses about 0.17 dynamic heads', () => {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const th = (Math.PI / 2) * (i / 8); pts.push([75 - 75 * Math.cos(th), 0, 75 * Math.sin(th)]); }
  const b = branch({ points: pts, sections: round(25), wall: 2, normal: 'up', samples: 16 });
  const r = branchLoss(b, 30, { friction: false, area: false, exit: false });
  const v = 30 / 3600 / (Math.PI * 0.025 * 0.025);
  const k = r.dp / dyn(v);
  assert.ok(k > 0.15 && k < 0.25, `K ${k}`);
});

test('a sudden expansion loses about Borda-Carnot', () => {
  const b = branch({ points: [[0, 0, 0], [0, 0, 50], [0, 0, 51], [0, 0, 100]], sections: [{ at: 0, a: 20, b: 20, n: 2 }, { at: 0.5, a: 20, b: 20, n: 2 }, { at: 0.51, a: 40, b: 40, n: 2 }, { at: 1, a: 40, b: 40, n: 2 }], wall: 2, normal: 'up', samples: 2 });
  const r = branchLoss(b, 30, { friction: false, bends: false, exit: false });
  const v1 = 30 / 3600 / (Math.PI * 0.02 * 0.02);
  const k = r.dp / dyn(v1);
  assert.ok(k > 0.45 && k < 0.65, `K ${k}`);
});

test('parallel paths share the flow by their resistance', () => {
  const s = splitFlow([(q) => 2 * q * q, (q) => 4 * q * q], 30);
  assert.ok(Math.abs(s.q[0] + s.q[1] - 30) < 1e-6);
  assert.ok(Math.abs(s.q[0] / s.q[1] - Math.SQRT2) < 1e-3, `${s.q}`);
});
