'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { buildSpace } = require('../space.js');
const { branch } = require('../duct.js');
const { clearancePenalty, ceilingWidth, overhangPenalty, pieces, sectionPenalty } = require('../constraints.js');

const grid = { nx: 60, ny: 50, nz: 60, h: 2, origin: [-60, 0, -60] };
const occ = () => new Uint8Array(grid.nx * grid.ny * grid.nz);
const at = (x, y, z) => Math.floor((x - grid.origin[0]) / 2) + grid.nx * (Math.floor((y - grid.origin[1]) / 2) + grid.ny * Math.floor((z - grid.origin[2]) / 2));
// A rotating post at phi 0, r 20..26, the full height.
const rotating = occ();
for (let y = 1; y < 100; y += 2) for (let z = 21; z < 26; z += 2) for (let x = -3; x < 4; x += 2) rotating[at(x, y, z)] = 1;
const band = [{ y0: 0, y1: 100, rMax: 55 }];
const space = buildSpace({ grid, occ: { stationary: occ(), rotating }, travelDeg: 95, clearance: 5, envelope: { stationary: band, rotating: band }, seeds: { stationary: [[0, 50, -45]], rotating: [[0, 50, -45]] } });
const round = (r) => [{ at: 0, a: r, b: r, n: 2 }];

test('a duct through the swept post is penalised, one beside it is not', () => {
  const through = branch({ points: [[30, 10, 0], [30, 50, 0], [30, 90, 0]], sections: round(5), wall: 2, normal: 'up' });
  const beside = branch({ points: [[0, 10, -45], [0, 50, -45], [0, 90, -45]], sections: round(5), wall: 2, normal: 'up' });
  assert.ok(clearancePenalty(through, 'stationary', space).penalty > 0);
  assert.strictEqual(clearancePenalty(beside, 'stationary', space).penalty, 0);
});

test('a horizontal round duct has a ceiling to bridge, an upright one has none', () => {
  const flat = branch({ points: [[0, 50, 0], [100, 50, 0], [200, 50, 0]], sections: round(20), wall: 2, normal: 'up' });
  const upright = branch({ points: [[0, 0, 0], [0, 100, 0], [0, 200, 0]], sections: round(20), wall: 2, normal: [1, 0, 0] });
  const w = ceilingWidth(flat.samples[5], 64);
  assert.ok(w > 25 && w < 35, `ceiling ${w}`);
  assert.ok(overhangPenalty(flat).penalty > 0);
  assert.strictEqual(overhangPenalty(upright).maxCeiling, 0);
});

test('a diamond section (n 1) bridges little lying down', () => {
  const diamond = branch({ points: [[0, 50, 0], [100, 50, 0], [200, 50, 0]], sections: [{ at: 0, a: 20, b: 20, n: 1 }], wall: 2, normal: 'up' });
  assert.ok(overhangPenalty(diamond).maxCeiling < 12, `${overhangPenalty(diamond).maxCeiling}`);
});

test('a 400 mm duct needs two pieces for a 300 mm printer', () => {
  const long = branch({ points: [[0, 0, 0], [0, 200, 0], [0, 400, 0]], sections: round(20), wall: 2, normal: [1, 0, 0] });
  const r = pieces(long, 300);
  assert.strictEqual(r.pieces.length, 2);
  assert.strictEqual(r.joints, 1);
  assert.ok(r.pieces.every((p) => p.size.every((v) => v <= 300)));
});

test('sections under the minimum half-width are penalised', () => {
  const thin = branch({ points: [[0, 0, 0], [0, 50, 0], [0, 100, 0]], sections: [{ at: 0, a: 4, b: 20, n: 2 }], wall: 2, normal: [1, 0, 0] });
  assert.ok(sectionPenalty(thin, 6) > 0);
  assert.strictEqual(sectionPenalty(thin, 4), 0);
});

test('a bend tighter than the duct is wide is penalised', () => {
  const { foldPenalty } = require('../constraints.js');
  const pts = (R) => { const out = []; for (let i = 0; i <= 8; i++) { const th = (Math.PI / 2) * (i / 8); out.push([R - R * Math.cos(th), 0, R * Math.sin(th)]); } return out; };
  const tight = branch({ points: pts(20), sections: round(30), wall: 2, normal: 'up' });
  const easy = branch({ points: pts(100), sections: round(30), wall: 2, normal: 'up' });
  assert.ok(foldPenalty(tight).penalty > 0);
  assert.strictEqual(foldPenalty(easy).penalty, 0);
});
