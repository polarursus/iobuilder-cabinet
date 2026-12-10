'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { buildSpace, edt } = require('../space.js');

const D2R = Math.PI / 180;
// 120 x 40 x 120 mm around the axis, 2 mm cells.
const grid = { nx: 60, ny: 20, nz: 60, h: 2, origin: [-60, 0, -60] };
const at = (x, y, z) => Math.floor((x - grid.origin[0]) / grid.h) + grid.nx * (Math.floor((y - grid.origin[1]) / grid.h) + grid.ny * Math.floor((z - grid.origin[2]) / grid.h));

function boxOcc(x0, x1, z0, z1, y0, y1) {
  const occ = new Uint8Array(grid.nx * grid.ny * grid.nz);
  for (let z = z0 + 1; z < z1; z += 2) for (let y = y0 + 1; y < y1; y += 2) for (let x = x0 + 1; x < x1; x += 2) occ[at(x, y, z)] = 1;
  return occ;
}
const polar = (r, deg, y) => [r * Math.sin(deg * D2R), y, r * Math.cos(deg * D2R)];

// Rotating block at phi 0 (r 22..28, +-3 mm wide); stationary block at phi 180.
const rotating = boxOcc(-4, 4, 22, 28, 10, 30);
const stationary = boxOcc(-4, 4, -28, -22, 10, 30);
const band = [{ y0: 0, y1: 40, rMax: 55 }];
const space = buildSpace({
  grid, occ: { stationary, rotating }, travelDeg: 95, clearance: 0,
  envelope: { stationary: band, rotating: band },
  seeds: { stationary: [[0, 20, 40]], rotating: [[0, 20, -40]] }
});

test('the rotating block sweeps through the stationary frame over the travel only', () => {
  assert.strictEqual(space.free('stationary', ...polar(25, 90, 20)), false);
  assert.strictEqual(space.free('stationary', ...polar(25, -90, 20)), false);
  assert.strictEqual(space.free('stationary', ...polar(25, 125, 20)), true);
});

test('the stationary block sweeps through the rotating frame, mirrored', () => {
  assert.strictEqual(space.free('rotating', ...polar(25, 90, 20)), false);
  assert.strictEqual(space.free('rotating', ...polar(25, 55, 20)), true);
});

test('own-frame parts block only where they stand', () => {
  assert.strictEqual(space.free('stationary', ...polar(25, 180, 20)), false);
  assert.strictEqual(space.free('rotating', ...polar(25, 0, 20)), false);
});

test('clearance to the swept parts is measured', () => {
  const d = space.dist('stationary', ...polar(25, 125, 20));
  assert.ok(d.other >= 8 && d.other <= 16, `other ${d.other}`);
  assert.strictEqual(space.free('stationary', ...polar(25, 125, 20), 30), false);
});

test('the distance transform is Euclidean in mm', () => {
  const occ = new Uint8Array(grid.nx * grid.ny * grid.nz);
  occ[at(1, 21, 1)] = 1;
  const d = edt(occ, grid);
  assert.ok(Math.abs(d[at(11, 21, 1)] - 10) <= 1, `${d[at(11, 21, 1)]}`);
  assert.ok(Math.abs(d[at(7, 21, 9)] - 10) <= 1, `${d[at(7, 21, 9)]}`);
});

test('the envelope and the flood keep the ducts in the bore', () => {
  assert.strictEqual(space.free('stationary', 0, 20, 58), false);
  assert.strictEqual(space.free('stationary', 0, 20, 40), true);
});
