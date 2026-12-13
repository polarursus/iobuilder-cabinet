// Worker thread of the cable loop study: solves one cassette design over the travel
// (cassette.js sweep) and returns its summary without the frames.
'use strict';
const { parentPort } = require('worker_threads');
const C = require('./cassette.js');

parentPort.on('message', ({ id, design, opts }) => {
  try {
    const s = C.sweep(design, opts);
    const travel = s.frames.filter((f) => Math.abs(f.deg) <= opts.travel + 1e-9);
    parentPort.postMessage({
      id,
      r: {
        ok: s.ok, rMin: s.rMin, dkMax: s.dkMax, dkBound: s.dkBound, torque: s.torque,
        hubMax: Math.max(...travel.map((f) => f.hub)), wallMax: Math.max(...travel.map((f) => f.wall)),
        reached: Math.min(Math.max(0, ...s.frames.map((f) => f.deg)), -Math.min(0, ...s.frames.map((f) => f.deg)))
      }
    });
  } catch (e) {
    parentPort.postMessage({ id, r: { ok: false, error: String(e && e.message) } });
  }
});
