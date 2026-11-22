// Web Worker that runs one CFD case at a time. Messages in: { cmd: 'run', id, scene, options,
// initial? }, { cmd: 'cancel' }, { cmd: 'slice', axis, index }. Messages out: start,
// progress (a few per second, with the new history records), done / cancelled (summary,
// history and the cell fields), slice and error.
importScripts('cfd-props.js', 'cfd-grid.js', 'cfd-voxel.js', 'cfd-pressure.js', 'cfd-advect.js', 'cfd-thermal.js', 'cfd-solver.js', 'cfd-results.js');

let solver = null;
let runId = null;
let cancelled = false;
const BUDGET_MS = 200;

function finish(type) {
  const R = Wiring.cfdResults;
  const pack = R.fieldPack(solver);
  self.postMessage({ type, id: runId, summary: R.summary(solver), history: solver.history, windows: solver.windows, fields: pack }, [pack.T.buffer, pack.vel.buffer, pack.owner.buffer]);
}

function loop() {
  try {
    if (cancelled) {
      finish('cancelled');
      return;
    }
    const from = solver.history.length;
    const t0 = Date.now();
    solver.advance(BUDGET_MS);
    self.postMessage({ type: 'progress', id: runId, state: Object.assign({}, solver.state), records: solver.history.slice(from), msPerStep: (Date.now() - t0) / Math.max(1, solver.history.length - from) });
    if (solver.state.done) finish('done');
    else setTimeout(loop, 0);
  } catch (err) {
    self.postMessage({ type: 'error', id: runId, message: String((err && err.message) || err) });
  }
}

self.onmessage = (e) => {
  const m = e.data || {};
  if (m.cmd === 'cancel') {
    cancelled = true;
    return;
  }
  if (m.cmd === 'slice') {
    if (!solver) return;
    const s = Wiring.cfdResults.slice(solver, m.axis, m.index);
    self.postMessage({ type: 'slice', id: runId, slice: s }, [s.T.buffer, s.va.buffer, s.vb.buffer]);
    return;
  }
  if (m.cmd !== 'run') return;
  try {
    cancelled = false;
    runId = m.id;
    const opts = Object.assign({}, m.options || {}, m.initial ? { initial: m.initial } : {});
    solver = Wiring.cfdSolver.create(m.scene, opts);
    const g = solver.grid;
    self.postMessage({ type: 'start', id: runId, grid: { nx: g.nx, ny: g.ny, nz: g.nz, cellMm: g.h.map((x) => x * 1000), airCells: solver.vox.fluidCells }, notes: solver.notes });
    setTimeout(loop, 0);
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String((err && err.message) || err) });
  }
};
