// Worker thread of the cable loop study: solves one design over the travel (cassette.js sweep, or
// helix.js for a design of kind 'helix') and returns its summary without the frames; a design
// with `chain` also returns the cable chain's joint angles over the frames (chain.js).
'use strict';
const { parentPort } = require('worker_threads');
const C = require('./cassette.js');
const H = require('./helix.js');
const CHAIN = require('./chain.js');

parentPort.on('message', ({ id, design, opts }) => {
  try {
    if (design.kind === 'helix') {
      const s = H.sweep(design, opts);
      const travel = s.frames.filter((f) => Math.abs(f.deg) <= opts.travel + 1e-9);
      parentPort.postMessage({
        id,
        r: {
          ok: s.ok, rMin: s.rMin, dkMax: s.dkMax, dkBound: s.dkBound, dtw: s.dtw, L: s.L,
          tubeMax: Math.max(...travel.map((f) => f.tube)), wallMax: Math.max(...travel.map((f) => f.wall)),
          reached: s.reached
        }
      });
      return;
    }
    const s = C.sweep(design, opts);
    const travel = s.frames.filter((f) => Math.abs(f.deg) <= opts.travel + 1e-9);
    const j = design.chain && s.ok ? CHAIN.joints(s.frames, null, design.chain) : null;
    parentPort.postMessage({
      id,
      r: {
        ok: s.ok, rMin: s.rMin, dkMax: s.dkMax, dkBound: s.dkBound, torque: s.torque,
        hubMax: Math.max(...travel.map((f) => f.hub)), wallMax: Math.max(...travel.map((f) => f.wall)),
        reached: s.reached, joints: j
      }
    });
  } catch (e) {
    parentPort.postMessage({ id, r: { ok: false, error: String(e && e.message) } });
  }
});
