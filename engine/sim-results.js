window.Wiring = window.Wiring || {};

// Results of the native flow and heat solver (tools/sim/) for a project whose registry entry
// has "sim": { dir }: GET <dir>/index.json (the runs and their notes, tools/sim-run.js), then per
// run its summary and its slices (<stem>.slices.json with the planes, <stem>.slices.bin with per
// cell uint16 temperature ((T + 50) * 100, 65535 outside) and the two in-plane velocity
// components as int16 mm/s, u fastest). Nothing is written. Slices are in the assembly frame of
// the site (mm).
Wiring.simResults = (function () {
  'use strict';

  let indexPromise = null;
  const runs = new Map();

  const dir = () => {
    const e = Wiring.projectLoader && Wiring.projectLoader.entry;
    return e && e.sim && e.sim.dir ? e.sim.dir.replace(/\/$/, '') : null;
  };

  function getJson(url) {
    return fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null), () => null);
  }

  // Index of the results, or null when the project has none.
  function loadIndex() {
    if (!indexPromise) indexPromise = dir() ? getJson(`${dir()}/index.json`) : Promise.resolve(null);
    return indexPromise;
  }

  function decode(meta, buf) {
    const slices = meta.slices.map((s) => {
      const m = s.nu * s.nv;
      const tq = new Uint16Array(buf, s.offset, m);
      const vu = new Int16Array(buf, s.offset + 2 * m, m);
      const vv = new Int16Array(buf, s.offset + 4 * m, m);
      const T = new Float32Array(m);
      const U = new Float32Array(m);
      const V = new Float32Array(m);
      for (let i = 0; i < m; i++) {
        T[i] = tq[i] === 65535 ? NaN : tq[i] / 100 - 50;
        U[i] = vu[i] / 1000;
        V[i] = vv[i] / 1000;
      }
      return Object.assign({}, s, { T, U, V });
    });
    // Colour range of the run: from the 0.5th to the 99.5th percentile of all stored cells, so
    // a few sunlit or heated cells do not wash out the rest; rounded to half a kelvin.
    const sample = [];
    slices.forEach((s) => {
      const step = Math.max(1, Math.floor(s.T.length / 20000));
      for (let i = 0; i < s.T.length; i += step) if (!Number.isNaN(s.T[i])) sample.push(s.T[i]);
    });
    sample.sort((a, b) => a - b);
    const at = (q) => (sample.length ? sample[Math.min(sample.length - 1, Math.floor(q * (sample.length - 1)))] : 0);
    const lo = Math.floor(at(0.005) * 2) / 2;
    const hi = Math.ceil(at(0.995) * 2) / 2;
    return { cellMm: meta.cellMm, origin: meta.origin, dims: meta.dims, slices, range: { lo, hi: hi > lo ? hi : lo + 1 } };
  }

  // { run, summary, field } of one run of the index.
  function loadRun(run) {
    if (!runs.has(run.id)) {
      const base = dir();
      const p = Promise.all([getJson(`${base}/${run.summary}`), getJson(`${base}/${run.slices}`)]).then(([summary, meta]) => {
        if (!meta) return { run, summary, field: null };
        return fetch(`${base}/${meta.bin}`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((buf) => ({ run, summary, field: buf ? decode(meta, buf) : null }));
      });
      p.catch(() => runs.delete(run.id));
      runs.set(run.id, p);
    }
    return runs.get(run.id);
  }

  // Stored slice of the axis ('x', 'y', 'z') nearest to the position (mm).
  function nearest(field, axis, at) {
    let best = null;
    field.slices.forEach((s) => {
      if (s.axis !== axis) return;
      if (!best || Math.abs(s.at - at) < Math.abs(best.at - at)) best = s;
    });
    return best;
  }

  return { dir, loadIndex, loadRun, nearest };
})();
