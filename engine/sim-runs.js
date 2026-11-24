window.Wiring = window.Wiring || {};

// Runs of the air study on demand, through the local server's job runner (serve.py,
// tools/sim_jobs.py): request(env) posts an outside environment (Wiring.siteEnv fields) and
// resolves with the job; status(id) and cancel(id) follow and stop it; watch(id, onUpdate) polls
// until the job ends. When a run is done the results index and the estimator load again and the
// window gets a 'sim-runs-changed' event with the job, so the Air result lists the new run.
Wiring.simRuns = (function () {
  'use strict';

  const ENDED = ['done', 'failed', 'cancelled'];
  const project = () => (Wiring.projectLoader && Wiring.projectLoader.entry ? Wiring.projectLoader.entry.id : null);

  function reply(r) {
    return r.json().then((body) => {
      if (!r.ok && r.status !== 202) throw Object.assign(new Error(body.error || `HTTP ${r.status}`), { status: r.status, job: body.job || null });
      return body;
    });
  }

  function request(env) {
    const id = project();
    if (!id) return Promise.reject(new Error('no project'));
    return fetch(`/api/sim/run?project=${encodeURIComponent(id)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(env)
    }).then(reply);
  }

  function status(job) {
    return fetch(`/api/sim/jobs/${encodeURIComponent(job)}`, { cache: 'no-store' }).then(reply);
  }

  function cancel(job) {
    return fetch(`/api/sim/jobs/${encodeURIComponent(job)}`, { method: 'DELETE' }).then(reply);
  }

  // Polls a job every intervalMs (2 s) and calls onUpdate(job) each time; resolves with the
  // ended job. A finished run reloads the results and the estimator first.
  function watch(job, onUpdate, intervalMs) {
    return new Promise((resolve, reject) => {
      const tick = () => status(job).then((s) => {
        if (onUpdate) onUpdate(s);
        if (!ENDED.includes(s.state)) {
          setTimeout(tick, intervalMs || 2000);
          return;
        }
        const reload = () => (Wiring.simEstimate ? Wiring.simEstimate.load(true) : Wiring.simResults.reload());
        const after = s.state === 'done' && Wiring.simResults ? reload() : Promise.resolve();
        after.then(() => {
          if (s.state === 'done') window.dispatchEvent(new CustomEvent('sim-runs-changed', { detail: s }));
          resolve(s);
        }, () => resolve(s));
      }, reject);
      tick();
    });
  }

  return { request, status, cancel, watch };
})();
