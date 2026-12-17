// The lh-mvp cable chains in Node, for the loop study: the printed chain
// (projects/lh-mvp/cable-chain.js, id 'printed') and the bought CPS015.15.R38
// (cable-chain-cps.js, id 'cps015'): their link sizes and the joint angles of a solved band shape
// (the chain's pivots on its centre line).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PROJECT = path.resolve(__dirname, '..', '..', 'projects', 'lh-mvp');
let W = null;

function load() {
  if (W) return W;
  const ctx = { window: { Wiring: {} }, Math, console };
  ctx.Wiring = ctx.window.Wiring;
  vm.createContext(ctx);
  // (the published chain studies are not loaded: the link count follows each solved design)
  ['cassette.js', 'cable-chain.js', 'cable-chain-cps.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(PROJECT, f), 'utf8'), ctx, { filename: f }));
  W = { K: ctx.Wiring.cableCassette, chains: { printed: ctx.Wiring.cableChain, cps015: ctx.Wiring.cableChainCps } };
  return W;
}

// The chain of an id (true, from runs before the CPS chain: the printed one).
function chainOf(id) {
  const c = load().chains[id === true || !id ? 'printed' : id];
  if (!c) throw new Error(`no cable chain ${id}`);
  return c;
}

// Links of a solved design: its pivot line at home over the pitch.
function linksOf(frames, id) {
  const c = chainOf(id);
  const home = frames.reduce((b, f) => (Math.abs(f.deg) < Math.abs(b.deg) ? f : b));
  return Math.round(c.lengthOf(c.pivotLine(home.pts)) / c.LINK.pitch);
}

// The smallest and largest joint angle (deg, positive towards the axis) over the frames, and the
// largest gap between the last pivot and the clamp, for a chain of n links (default: linksOf).
function joints(frames, n, id) {
  const c = chainOf(id);
  const links = n || linksOf(frames, id);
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

module.exports = { load, chainOf, linksOf, joints };
