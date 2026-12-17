// The lh-mvp cable chain (projects/lh-mvp/cable-chain.js) in Node, for the loop study: the link
// sizes and the joint angles of a solved band shape (the chain's pivots on its centre line).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PROJECT = path.resolve(__dirname, '..', '..', 'projects', 'lh-mvp');
let CH = null;
let K = null;

function load() {
  if (CH) return { CH, K };
  const ctx = { window: { Wiring: {} }, Math, console };
  ctx.Wiring = ctx.window.Wiring;
  vm.createContext(ctx);
  ['cassette.js', 'cable-chain.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(PROJECT, f), 'utf8'), ctx, { filename: f }));
  // (the published chain study is not loaded: the link count follows each solved design)
  CH = ctx.Wiring.cableChain;
  K = ctx.Wiring.cableCassette;
  return { CH, K };
}

// Links of a solved design: its pivot line at home over the pitch.
function linksOf(frames) {
  const { CH: c } = load();
  const home = frames.reduce((b, f) => (Math.abs(f.deg) < Math.abs(b.deg) ? f : b));
  return Math.round(c.lengthOf(c.pivotLine(home.pts)) / c.LINK.pitch);
}

// The smallest and largest joint angle (deg, positive towards the axis) over the frames, and the
// largest gap between the last pivot and the clamp, for a chain of n links (default: linksOf).
function joints(frames, n) {
  const { CH: c } = load();
  const links = n || linksOf(frames);
  let lo = Infinity;
  let hi = -Infinity;
  let endErr = 0;
  frames.forEach((f) => {
    const line = c.pivotLine(f.pts);
    const pv = c.pivots(line, links);
    const a = c.jointAngles(pv);
    lo = Math.min(lo, ...a);
    hi = Math.max(hi, ...a);
    const end = line[line.length - 1];
    const last = pv[pv.length - 1];
    endErr = Math.max(endErr, Math.hypot(end[0] - last[0], end[1] - last[1]));
  });
  return { lo, hi, endErr, links };
}

module.exports = { load, linksOf, joints };
