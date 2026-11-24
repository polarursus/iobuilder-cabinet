window.Wiring = window.Wiring || {};

// Estimate of the air study's values at any outside environment (Wiring.siteEnv fields), between
// the computed runs: the project's fast model (Wiring.siteClimate: network(env), valuesOf(summary),
// params(env), envOfCase(id), keys) corrected by the residual (solver minus fast model) of the
// computed runs, weighted by inverse squared distance in the model's parameter space and only
// between runs of the same regime of the climate unit. estimate(env) answers
//   state     'computed' (env is a computed run), 'calibrated' (inside the span of the runs of
//             its regime), 'extrapolated', 'uncalibrated' (no run of its regime) or 'loading'
//   run       the computed run's id when state is 'computed'
//   basis     [{ id, title, weight }] the runs whose residual went in
//   values    the model's keys (pane margins, mirror, lens, camera, motor, unit power, loop)
//             plus unitMode (the model's regimeLabel); note: what the estimate leaves out
// snapPoints() lists the computed runs with their env; calibrate(points) takes { id, title, env,
// summary } directly (Node); load() reads them by GET (Wiring.simResults) and leaves out the runs
// whose site changed since they were computed (stale), which staleRuns() lists with the reason.
Wiring.simEstimate = (function () {
  'use strict';

  const SPAN_TOL = 0.35;
  const model = () => Wiring.siteClimate;
  let points = [];
  let stale = [];
  let loaded = null;

  const same = (a, b, tol) => Math.abs(a - b) <= tol;
  function envEqual(a, b) {
    return same(a.dayOfYear, b.dayOfYear, 1) && same(a.hour, b.hour, 0.25) && same(a.tOut, b.tOut, 0.25) && same(a.rh, b.rh, 1)
      && same(a.cloud, b.cloud, 0.02) && same(a.wind, b.wind, 0.1) && Math.abs(Math.log(a.visibility / b.visibility)) <= 0.05
      && (a.precip || {}).kind === (b.precip || {}).kind && same((a.precip || {}).rate || 0, (b.precip || {}).rate || 0, 0.1);
  }

  // Points of the computed runs: their env, regime, solver values and residual.
  function calibrate(list) {
    const M = model();
    points = list.filter((r) => r.env && r.summary).map((r) => {
      const cfd = M.valuesOf(r.summary);
      const net = M.network(r.env);
      const residual = {};
      M.keys.forEach(({ key }) => { residual[key] = cfd.values[key] - net.values[key]; });
      return { id: r.id, title: r.title, env: r.env, regime: cfd.regime, cfd: cfd.values, residual, p: M.params(r.env) };
    });
    return points;
  }

  // The runs of the index with an env (from the run or its case), their summaries by GET.
  function load(force) {
    const R = Wiring.simResults;
    const M = model();
    if (!R || !M) return Promise.resolve([]);
    if (loaded && !force) return loaded;
    loaded = (force && R.reload ? R.reload() : R.loadIndex()).then((index) => {
      const runs = ((index && index.runs) || []).filter((r) => !r.variant).map((r) => Object.assign({}, r, { env: r.env || (r.case ? M.envOfCase(r.case) : null) })).filter((r) => r.env);
      stale = runs.filter((r) => r.stale).map((r) => ({ id: r.id, title: r.title, reason: r.stale }));
      return Promise.all(runs.filter((r) => !r.stale).map((r) => R.loadSummary(r).then((summary) => Object.assign({}, r, { summary }), () => null)));
    }).then((list) => calibrate(list.filter(Boolean)));
    return loaded;
  }

  function snapPoints() {
    return points.map((p) => ({ id: p.id, title: p.title, env: JSON.parse(JSON.stringify(p.env)), regime: p.regime }));
  }

  // Label of the unit's mode: the project's (regimeLabel), else by the sign of its power.
  function unitMode(regime, w) {
    const M = model();
    if (M && M.regimeLabel) return M.regimeLabel(regime, w);
    return w > 1 ? 'heating' : w < -1 ? 'cooling' : 'idle';
  }

  function estimate(env, pool) {
    const M = model();
    const list = pool || points;
    if (!M) return { state: 'uncalibrated', basis: [], values: null, note: 'No climate model for this project.' };
    if (!pool && !loaded) load();
    const exact = list.find((p) => envEqual(p.env, env));
    if (exact) {
      return { state: 'computed', run: exact.id, basis: [{ id: exact.id, title: exact.title, weight: 1 }], regime: exact.regime, values: Object.assign({}, exact.cfd, { unitMode: unitMode(exact.regime, exact.cfd.unitW) }), note: 'Computed run.' };
    }
    const net = M.network(env);
    const p = M.params(env);
    const peers = list.filter((q) => q.regime === net.regime);
    const values = Object.assign({}, net.values);
    if (!peers.length) {
      values.unitMode = unitMode(net.regime, values.unitW);
      return { state: points.length || pool ? 'uncalibrated' : 'loading', basis: [], regime: net.regime, values, note: `No computed run in the ${net.regime} regime: the fast model alone. ${M.notModelled}` };
    }
    const w = peers.map((q) => 1 / (q.p.reduce((s, v, i) => s + (v - p[i]) ** 2, 0) + 1e-6));
    const sum = w.reduce((a, b) => a + b, 0);
    M.keys.forEach(({ key }) => { values[key] = net.values[key] + peers.reduce((s, q, i) => s + w[i] * q.residual[key], 0) / sum; });
    values.unitMode = unitMode(net.regime, values.unitW);
    const inside = p.every((v, i) => {
      const xs = peers.map((q) => q.p[i]);
      return v >= Math.min(...xs) - SPAN_TOL && v <= Math.max(...xs) + SPAN_TOL;
    });
    return {
      state: inside ? 'calibrated' : 'extrapolated',
      basis: peers.map((q, i) => ({ id: q.id, title: q.title, weight: w[i] / sum })).sort((a, b) => b.weight - a.weight),
      regime: net.regime, values,
      note: `Fast model corrected by the residual of ${peers.length} computed run${peers.length > 1 ? 's' : ''} in the ${net.regime} regime. ${M.notModelled}`
    };
  }

  // Error of the estimate at each computed run with that run left out.
  function leaveOneOut() {
    return points.map((q) => {
      const est = estimate(q.env, points.filter((r) => r !== q));
      const err = {};
      model().keys.forEach(({ key }) => { err[key] = est.values ? est.values[key] - q.cfd[key] : NaN; });
      return { id: q.id, state: est.state, basis: est.basis.map((b) => b.id), error: err };
    });
  }

  return { load, ready: () => loaded || load(), calibrate, snapPoints, staleRuns: () => stale.slice(), estimate, leaveOneOut };
})();
