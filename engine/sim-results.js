window.Wiring = window.Wiring || {};

// Results of the native flow and heat solver (tools/sim/) for a project whose registry entry
// has "sim": { dir }: GET <dir>/index.json (the runs and their notes, tools/sim-run.js), then per
// run its summary and its 3D field (<stem>.field.json and <stem>.field.bin: a bit per cell of
// the grid for air, then per air cell the temperature as uint8 over tLo..tHi and the three
// velocity components as int8, sign * 127 sqrt(|v| / vMax)). Nothing is written. The field is
// in the assembly frame of the site (mm); cell (i, j, k) is i + nx (j + ny k).
Wiring.simResults = (function () {
  'use strict';

  let indexPromise = null;
  const runs = new Map();
  const POP = new Uint8Array(256).map((_, b) => { let c = 0; for (let x = b; x; x >>= 1) c += x & 1; return c; });

  const dir = () => {
    const e = Wiring.projectLoader && Wiring.projectLoader.entry;
    return e && e.sim && e.sim.dir ? e.sim.dir.replace(/\/$/, '') : null;
  };

  function getJson(url) {
    return fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null), () => null);
  }

  // Why a run no longer fits: its model (geometry and solver inputs, fingerprints from the
  // export, tools/lib/sim-geometry.js) is not the study's current one (fp, the index's
  // fingerprint), or the site inputs recorded with it differ from the current ones (the
  // project's climate model siteChanged(site, env)); null when it fits.
  function staleOf(run, fp) {
    if (fp && (fp.geometry || fp.model)) {
      if (!run.geometry && !run.model) return 'computed before its model was recorded';
      if (fp.geometry && run.geometry !== fp.geometry) return 'the geometry of the tower or the box changed since it was computed';
      const model = (fp.models && fp.models[run.id]) || fp.model;
      if (model && run.model !== model) return 'the model (loads, fans, materials) changed since it was computed';
    }
    const M = Wiring.siteClimate;
    if (!M || typeof M.siteChanged !== 'function') return null;
    const env = run.env || (run.case && M.envOfCase ? M.envOfCase(run.case) : null);
    try {
      return M.siteChanged(run.site || null, env) || null;
    } catch (err) {
      return null;
    }
  }

  // Index of the results, or null when the project has none; the runs computed on demand
  // (<dir>/ondemand/index.json, tools/sim-env-run.js) follow the study's runs. A run whose site
  // changed since it was computed carries the reason as stale.
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = !dir() ? Promise.resolve(null) : Promise.all([getJson(`${dir()}/index.json`), getJson(`${dir()}/ondemand/index.json`)]).then(([main, extra]) => {
        if (!main && !extra) return null;
        const index = Object.assign({ runs: [] }, main || {});
        const fp = (main && main.fingerprint) || null;
        index.runs = (index.runs || []).concat((extra && extra.runs) || []).map((r) => {
          const stale = staleOf(r, fp);
          return stale ? Object.assign({}, r, { stale }) : r;
        });
        return index;
      });
    }
    return indexPromise;
  }

  // Forgets what was loaded (after an on-demand run), then loads the index again.
  function reload() {
    indexPromise = null;
    runs.clear();
    return loadIndex();
  }

  // Summary of one run of the index, without its field.
  function loadSummary(run) {
    return getJson(`${dir()}/${run.summary}`);
  }

  // Field of one run: lookups by cell, no copy of the stored values.
  function decode(meta, buf) {
    const [nx, ny, nz] = meta.dims;
    const n = nx * ny * nz;
    const h = meta.cellMm;
    const o = meta.origin;
    const bits = new Uint8Array(buf, 0, meta.bitBytes);
    const vals = new Uint8Array(buf, meta.bitBytes, meta.count * 4);
    // Air cells before each byte of the bit set: the rank of a cell is its value index.
    const before = new Uint32Array(bits.length);
    let acc = 0;
    for (let b = 0; b < bits.length; b++) {
      before[b] = acc;
      acc += POP[bits[b]];
    }
    const isAir = (c) => c >= 0 && c < n && (bits[c >> 3] >> (c & 7)) & 1;
    const slot = (c) => before[c >> 3] + POP[bits[c >> 3] & ((1 << (c & 7)) - 1)];
    const tScale = (meta.tHi - meta.tLo) / 255;
    const vq = (q) => {
      const s = q > 127 ? q - 256 : q;
      const a = s / 127;
      return (s < 0 ? -a * a : a * a) * meta.vMax;
    };
    const T = (c) => meta.tLo + vals[4 * slot(c)] * tScale;
    const vel = (c, out) => {
      const s = 4 * slot(c);
      out[0] = vq(vals[s + 1]);
      out[1] = vq(vals[s + 2]);
      out[2] = vq(vals[s + 3]);
      return out;
    };
    const cellOf = (x, y, z) => {
      const i = Math.floor((x - o[0]) / h);
      const j = Math.floor((y - o[1]) / h);
      const k = Math.floor((z - o[2]) / h);
      return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k);
    };
    // Every air cell, for picking random start points.
    const air = new Uint32Array(meta.count);
    let m = 0;
    for (let c = 0; c < n; c++) if ((bits[c >> 3] >> (c & 7)) & 1) air[m++] = c;
    // Colour range of the run from the histogram of the stored temperatures: the 0.5th to the
    // 99.5th percentile, so a few sunlit or heated cells do not wash out the rest; rounded to
    // half a kelvin.
    const hist = new Uint32Array(256);
    for (let i = 0; i < meta.count; i++) hist[vals[4 * i]]++;
    const pct = (q) => {
      let need = q * meta.count;
      for (let b = 0; b < 256; b++) {
        need -= hist[b];
        if (need <= 0) return meta.tLo + b * tScale;
      }
      return meta.tHi;
    };
    const lo = Math.floor(pct(0.005) * 2) / 2;
    const hi = Math.ceil(pct(0.995) * 2) / 2;
    return {
      cellMm: h, origin: o, dims: meta.dims, count: meta.count, vMax: meta.vMax, inlets: meta.inlets || [],
      isAir, T, vel, cellOf, air,
      centre: (c, out) => {
        out[0] = o[0] + ((c % nx) + 0.5) * h;
        out[1] = o[1] + ((Math.floor(c / nx) % ny) + 0.5) * h;
        out[2] = o[2] + (Math.floor(c / (nx * ny)) + 0.5) * h;
        return out;
      },
      range: { lo, hi: hi > lo ? hi : lo + 1 }
    };
  }

  // { run, summary, field } of one run of the index.
  function loadRun(run) {
    if (!runs.has(run.id)) {
      const base = dir();
      const p = Promise.all([getJson(`${base}/${run.summary}`), run.field ? getJson(`${base}/${run.field}`) : null]).then(([summary, meta]) => {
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

  // The layer of cells that the plane (axis 0..2 of the site frame, at mm) passes through:
  // temperature (NaN where there is no air) and the two in-plane velocity components, u along
  // the lower of the other two axes, v along the higher, u fastest; null outside the grid.
  function plane(field, axis, at) {
    const dims = field.dims;
    const layer = Math.floor((at - field.origin[axis]) / field.cellMm);
    if (layer < 0 || layer >= dims[axis]) return null;
    const [ua, va] = [0, 1, 2].filter((k) => k !== axis);
    const nu = dims[ua];
    const nv = dims[va];
    const T = new Float32Array(nu * nv);
    const U = new Float32Array(nu * nv);
    const V = new Float32Array(nu * nv);
    const stride = [1, dims[0], dims[0] * dims[1]];
    const v = [0, 0, 0];
    for (let b = 0; b < nv; b++) {
      for (let a = 0; a < nu; a++) {
        const c = layer * stride[axis] + a * stride[ua] + b * stride[va];
        const i = a + nu * b;
        if (!field.isAir(c)) {
          T[i] = NaN;
          continue;
        }
        T[i] = field.T(c);
        field.vel(c, v);
        U[i] = v[ua];
        V[i] = v[va];
      }
    }
    return { axis, layer, at, u: ua, v: va, nu, nv, T, U, V };
  }

  return { dir, loadIndex, reload, loadRun, loadSummary, plane, staleOf };
})();
