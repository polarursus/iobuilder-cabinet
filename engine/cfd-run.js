window.Wiring = window.Wiring || {};

// Runs the flow simulation in a Web Worker (engine/cfd-worker.js) and keeps the last result in
// memory for the thermal page and the 3D view; nothing of it is saved. Listeners get
// (event, state): 'start', 'progress', 'done', 'cancelled', 'error'.
Wiring.cfdRun = (function () {
  'use strict';

  const WORKER_URL = 'engine/cfd-worker.js';

  let worker = null;
  let running = null;
  let last = null;
  let seq = 0;
  let errorText = '';
  const listeners = new Set();

  function emit(event) {
    listeners.forEach((fn) => {
      try {
        fn(event, state());
      } catch (err) {
        console.error('CFD listener failed', err);
      }
    });
  }

  function state() {
    return { running, result: last };
  }

  function stopWorker() {
    if (worker) worker.terminate();
    worker = null;
  }

  function onMessage(e) {
    const m = e.data || {};
    if (!running || m.id !== running.id) return;
    if (m.type === 'start') {
      running.grid = m.grid;
      running.notes = m.notes || [];
      emit('start');
    } else if (m.type === 'progress') {
      running.history.push(...m.records);
      running.state = m.state;
      running.msPerStep = m.msPerStep;
      emit('progress');
    } else if (m.type === 'done' || m.type === 'cancelled') {
      const r = running;
      last = {
        id: r.id,
        key: r.key,
        meta: r.meta,
        options: r.options,
        grid: r.grid,
        summary: m.summary,
        fields: m.fields,
        history: m.history,
        windows: m.windows,
        complete: m.type === 'done',
        wallSeconds: (Date.now() - r.started) / 1000,
        notes: (r.meta.notes || []).concat(m.summary.notes || [])
      };
      running = null;
      emit(m.type);
    } else if (m.type === 'error') {
      running = null;
      stopWorker();
      errorText = `The flow simulation stopped: ${m.message}`;
      emit('error');
    }
  }

  // job = { scene, options, meta, key } from Wiring.cfdLink.build plus the input key.
  function start(job) {
    cancel(true);
    if (typeof window.Worker !== 'function') {
      errorText = 'This browser cannot run the flow simulation (no Web Worker).';
      emit('error');
      return false;
    }
    try {
      if (!worker) {
        worker = new window.Worker(WORKER_URL);
        worker.onmessage = onMessage;
        worker.onerror = (err) => {
          errorText = location.protocol === 'file:'
            ? 'The flow simulation needs the local server: open the page through ./wiring.sh.'
            : `The flow simulation stopped: ${(err && err.message) || 'worker error'}`;
          running = null;
          stopWorker();
          emit('error');
        };
      }
    } catch (err) {
      errorText = location.protocol === 'file:'
        ? 'The flow simulation needs the local server: open the page through ./wiring.sh.'
        : `The flow simulation could not start: ${err.message}`;
      stopWorker();
      emit('error');
      return false;
    }
    seq += 1;
    running = { id: seq, key: job.key, meta: job.meta, options: job.options, history: [], state: null, grid: null, started: Date.now() };
    worker.postMessage({ cmd: 'run', id: seq, scene: job.scene, options: job.options });
    emit('queued');
    return true;
  }

  // A cancelled run still reports the fields it reached; quiet: replaced by a new run.
  function cancel(quiet) {
    if (!running) return;
    if (quiet) {
      running = null;
      stopWorker();
      return;
    }
    worker.postMessage({ cmd: 'cancel' });
  }

  function on(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return { start, cancel, on, state, error: () => errorText };
})();
