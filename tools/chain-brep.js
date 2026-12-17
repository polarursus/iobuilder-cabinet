#!/usr/bin/env node
// The lh-mvp cable chain for printing: writes chain.json (the link's sizes from
// projects/lh-mvp/cable-chain.js and its pivots in the bed's plane round the bed's middle) into
// the output folder and prints the FreeCAD command that builds the solids from it
// (tools/chain-brep.py).
//   node tools/chain-brep.js --out <folder> [--pose spiral|home]
// spiral (default): printed in place on a loose spiral whose joints stay PRINT_GAP clear of both
// stops (at its home pose the joints come within 0.1 mm of the stop faces and would fuse); home:
// as the chain lies at home (cassette-chain.js), for the view of the installed coil.
// The pivots are mirrored when the chain winds the other way, so that the link's frame (x along,
// y outwards, z up) stays right-handed: the printed coil is then the installed one turned over.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const a = process.argv.slice(2);
const out = a[a.indexOf('--out') + 1];
if (a.indexOf('--out') < 0 || !out) {
  console.error('usage: node tools/chain-brep.js --out <folder>');
  process.exit(1);
}
const ctx = { window: { Wiring: {} }, Math, console };
ctx.Wiring = ctx.window.Wiring;
vm.createContext(ctx);
['cassette.js', 'cassette-chain.js', 'cable-chain.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(ROOT, 'projects', 'lh-mvp', f), 'utf8'), ctx, { filename: f }));
const CH = ctx.Wiring.cableChain;
const KC = ctx.Wiring.cableCassetteChain;
if (!KC) throw new Error('no published chain study (node tools/loopgen-run.js --publish-chain)');
const PRINT_GAP = 0.4;
const pose = a.indexOf('--pose') >= 0 ? a[a.indexOf('--pose') + 1] : 'spiral';
let pv;
let spiral = null;
if (pose === 'home') {
  pv = CH.pivots(CH.pivotLine(KC.frames.find((f) => f.deg === 0).pts), CH.count);
} else {
  // the stop faces nearest the pivot are the inner faces of the walls (n = +-cavity / 2): a
  // joint keeps PRINT_GAP there from both stops; an Archimedean spiral from the radius that
  // gives that joint, the turns the link's thickness and 3 mm apart (the hub end piece runs straight off the spiral), turning right outwards
  const face = CH.LINK.cavity / 2;
  const maxDeg = CH.stopDeg - (PRINT_GAP / face) * (180 / Math.PI);
  const r0 = Math.ceil(CH.LINK.pitch / (maxDeg * Math.PI / 180));
  const b = CH.t + 3;
  const line = [];
  for (let u = 0; line.length < 2 || CH.lengthOf(line) < CH.length + 20; u += 0.002) {
    const r = r0 + (b * u) / (2 * Math.PI);
    line.push([r * Math.cos(-u), r * Math.sin(-u)]);
  }
  pv = CH.pivots(line, CH.count);
  const ang = CH.jointAngles(pv);
  spiral = { r0, turnPitch: b, maxDeg: Math.round(maxDeg * 100) / 100, joints: [Math.min(...ang), Math.max(...ang)].map((v) => Math.round(v * 100) / 100), revolutions: Math.round((line.length * 0.002 / (2 * Math.PI)) * 100) / 100 };
}
const k = Math.floor(pv.length / 2);
const s = [pv[k + 1][0] - pv[k][0], pv[k + 1][1] - pv[k][1]];
const mid = [(pv[k][0] + pv[k + 1][0]) / 2, (pv[k][1] + pv[k + 1][1]) / 2];
const mirrored = -s[1] * mid[0] + s[0] * mid[1] < 0;
if (mirrored) pv = pv.map((p) => [p[0], -p[1]]);
const xs = pv.map((p) => p[0]);
const ys = pv.map((p) => p[1]);
const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
const data = {
  link: CH.LINK, nIn: CH.nIn, nOut: CH.nOut, t: CH.t, h: CH.h, discR: CH.discR, cutR: CH.cutR, ear: CH.ear,
  stopDeg: CH.stopDeg, channelN: CH.channelN, strip: CH.STRIP, plug: CH.PLUG, count: CH.count, mirrored,
  study: KC.run, pose, spiral, printGap: PRINT_GAP, pivots: pv.map((p) => [Math.round((p[0] - c[0]) * 1000) / 1000, Math.round((p[1] - c[1]) * 1000) / 1000])
};
fs.mkdirSync(out, { recursive: true });
const file = path.join(path.resolve(out), 'chain.json');
fs.writeFileSync(file, JSON.stringify(data, null, 1));
console.log(`written ${file}: ${CH.count} links of ${CH.LINK.pitch} mm, ${pose === 'home' ? 'at home' : `on a spiral from r ${spiral.r0} mm, ${spiral.revolutions} turns, joints ${spiral.joints.join('..')} deg`} (study ${KC.run})${mirrored ? ', mirrored' : ''}`);
console.log(`next: env CHAIN_JSON=${file} CHAIN_OUT=${path.resolve(out)} /snap/bin/freecad.cmd ${path.join(ROOT, 'tools', 'chain-brep.py')}`);
