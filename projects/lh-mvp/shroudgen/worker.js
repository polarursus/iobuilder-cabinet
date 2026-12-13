// Worker thread of tools/shroudgen-run.js: scores optics designs (optics.js) sent by the runner.
'use strict';

const { parentPort } = require('worker_threads');
const optics = require('./optics.js');

parentPort.on('message', async (job) => {
  try {
    const r = await optics.evaluate(job.opts);
    parentPort.postMessage({ id: job.id, ok: true, r: { score: r.score, scat: r.scat, near: r.near, direct: r.direct, perSun: r.perSun, triangles: r.triangles } });
  } catch (e) {
    parentPort.postMessage({ id: job.id, ok: false, error: String((e && e.stack) || e) });
  }
});
