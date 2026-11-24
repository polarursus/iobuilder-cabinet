window.Wiring = window.Wiring || {};

// Environment and air controls of the 3D panel: sliders for the shared site environment
// (Wiring.siteEnv: date, time of day, outside temperature, humidity, cloud cover, precipitation,
// wind, visibility), the air estimate for it and the status strip that says whether the air
// shown is computed or estimated. The sliders snap to the values of the computed runs (snap
// points of Wiring.simEstimate, else the runs of the study index with the project's case
// environments, Wiring.scenery.caseEnv keyed by the case id that starts each run id). An
// environment equal to a computed run's selects that run in the air result; choosing a run sets
// the environment. For any other environment the estimate (Wiring.simEstimate.estimate) is
// shown, with Compute this (Wiring.simRuns.request) when the service is there.
Wiring.cabinet3dEnvPanel = (function () {
  'use strict';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = () => Wiring.sunPosition;
  const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
  const DIMS = [
    { key: 'dayOfYear', label: 'Date', icon: 'mdi-calendar-month-outline', min: 1, max: 365, step: 1, tol: 5, fmt: (v) => (P() ? P().dayLabel(v) : String(v)) },
    { key: 'hour', label: 'Time of day', icon: 'mdi-clock-outline', min: 0, max: 24, step: 0.25, tol: 0.5, fmt: hhmm },
    { key: 'tOut', label: 'Outside', icon: 'mdi-thermometer', min: -30, max: 50, step: 0.5, tol: 1.5, fmt: (v) => `${v.toFixed(1)} \u00b0C` },
    { key: 'rh', label: 'Humidity', icon: 'mdi-water-percent', min: 0, max: 100, step: 1, tol: 3, fmt: (v) => `${Math.round(v)} %` },
    { key: 'cloud', label: 'Cloud cover', icon: 'mdi-weather-cloudy', min: 0, max: 1, step: 0.01, tol: 0.04, fmt: (v) => `${Math.round(v * 100)} %` },
    { key: 'wind', label: 'Wind', icon: 'mdi-weather-windy', min: 0, max: 25, step: 0.5, tol: 0.6, fmt: (v) => `${v.toFixed(1)} m/s` },
    { key: 'visibility', label: 'Visibility', icon: 'mdi-weather-fog', min: 0.05, max: 30, log: true, tol: 0.05, fmt: (v) => (v < 1 ? `${Math.round(v * 1000)} m` : `${v.toFixed(v < 10 ? 1 : 0)} km`) }
  ];
  const KINDS = [['none', 'None', 'mdi-weather-sunny'], ['drizzle', 'Drizzle', 'mdi-weather-partly-rainy'], ['rain', 'Rain', 'mdi-weather-pouring'], ['snow', 'Snow', 'mdi-weather-snowy-heavy']];
  // Labels of the estimate's values: the project's climate model keys, else the key itself.
  function labelOf(key) {
    if (key === 'unitMode') return ['Climate unit', ''];
    const k = ((Wiring.siteClimate && Wiring.siteClimate.keys) || []).find((x) => x.key === key);
    if (!k) return [key, ''];
    const unit = k.unit === 'C' ? '\u00b0C' : k.unit === 'm3/h' ? 'm\u00b3/h' : k.unit;
    return [k.label, unit];
  }
  const BADGES = {
    computed: ['ok', 'mdi-check-circle-outline', 'Computed'],
    calibrated: ['info', 'mdi-approximately-equal', 'Estimated'],
    extrapolated: ['warn', 'mdi-alert-outline', 'Extrapolated'],
    uncalibrated: ['warn', 'mdi-alert-outline', 'Fast model only'],
    loading: ['off', 'mdi-timer-sand', 'Loading'],
    none: ['off', 'mdi-help-circle-outline', 'No estimate']
  };

  // Slider position (0..1000) of a value and back.
  const toPos = (d, v) => (d.log ? (Math.log(v / d.min) / Math.log(d.max / d.min)) * 1000 : ((v - d.min) / (d.max - d.min)) * 1000);
  const fromPos = (d, x) => {
    const f = Math.max(0, Math.min(1000, x)) / 1000;
    if (d.log) return d.min * Math.pow(d.max / d.min, f);
    const v = d.min + f * (d.max - d.min);
    return Math.round(v / d.step) * d.step;
  };
  const near = (d, a, b) => (d.log ? Math.abs(Math.log(a / b)) <= d.tol * Math.log(d.max / d.min) : Math.abs(a - b) <= d.tol);
  const same = (d, a, b) => (d.log ? Math.abs(a - b) <= 0.005 * Math.max(a, b) : Math.abs(a - b) <= d.step / 2 + 1e-9);

  function attach(stage, container, model) {
    const section = container.querySelector('[data-env-panel]');
    const airSection = container.querySelector('[data-air-section]');
    const env = Wiring.siteEnv;
    const S = Wiring.scenery;
    if (!section || !env || !model.site) return null;
    section.hidden = false;
    const body = section.querySelector('[data-env-body]');
    const estBox = container.querySelector('[data-air-estimate]');
    const strip = {
      badge: container.querySelector('[data-air-status-badge]'),
      text: container.querySelector('[data-air-status-text]'),
      env: container.querySelector('[data-env-summary]')
    };
    const runSelect = container.querySelector('[data-sim="run"]');
    const simGroup = container.querySelector('[data-sim-group]');
    const simToggle = container.querySelector('[data-sim="toggle"]');
    let snap = true;
    let index = null;
    let selecting = false;
    let job = null;
    let jobText = '';
    let estReady = false;
    let points = [];

    // Snap points: the estimator's computed runs, else the index runs with the project's case
    // environments.
    function loadPoints() {
      const E = Wiring.simEstimate;
      if (E && typeof E.snapPoints === 'function') {
        try {
          const list = (E.snapPoints() || []).filter((p) => p.env).map((p) => ({ run: p.id, env: p.env, label: p.title || runLabel(p.id) }));
          if (list.length) {
            points = list;
            return;
          }
        } catch (err) {
          console.error('simEstimate.snapPoints failed', err);
        }
      }
      const cases = (S && S.caseEnv) || {};
      points = ((index && index.runs) || []).filter((r) => !r.stale).map((r) => {
        const key = Object.keys(cases).find((k) => r.id === k || r.id.startsWith(`${k}.`));
        return key ? { run: r.id, env: cases[key], label: `${r.group}: ${r.label}` } : null;
      }).filter(Boolean);
    }

    const equalEnv = (a, b) => DIMS.every((d) => same(d, a[d.key], b[d.key])) && (a.precip || {}).kind === (b.precip || {}).kind
      && Math.abs(((a.precip || {}).rate || 0) - ((b.precip || {}).rate || 0)) < 0.05;
    const exactPoint = (e) => points.find((p) => equalEnv(e, p.env)) || null;

    // The estimator's answer; an environment equal to a computed run's (also one known only from
    // the project's case environments) is that run, and an estimator that has loaded without any
    // run of its own answers from its fast model only.
    function estimate(e) {
      const E = Wiring.simEstimate;
      let est = null;
      if (E && typeof E.estimate === 'function') {
        try {
          est = E.estimate(e);
        } catch (err) {
          console.error('simEstimate.estimate failed', err);
        }
      }
      const p = exactPoint(e);
      if (p && (!est || est.state !== 'computed')) {
        return { state: 'computed', run: p.run, basis: [{ id: p.run, weight: 1 }], values: est && est.state === 'computed' ? est.values : null, note: '' };
      }
      if (est && est.state === 'loading' && estReady) return Object.assign({}, est, { state: 'uncalibrated' });
      return est;
    }

    /* Rows */
    const rows = new Map();
    body.innerHTML = '';
    const snapRow = document.createElement('div');
    snapRow.innerHTML = '<button type="button" class="c3d-switch" aria-pressed="true" title="The sliders snap to the values of the computed runs"><i class="mdi mdi-magnet" aria-hidden="true"></i><span>Snap to computed runs</span></button>';
    const snapBtn = snapRow.firstChild;
    snapBtn.addEventListener('click', () => {
      snap = !snap;
      snapBtn.setAttribute('aria-pressed', String(snap));
    });
    body.appendChild(snapBtn);
    DIMS.forEach((d) => {
      const row = document.createElement('div');
      row.className = 'c3d-env-row';
      const id = `c3d-env-${d.key}`;
      row.innerHTML = `<label for="${id}"><i class="mdi ${d.icon}" aria-hidden="true"></i><span>${esc(d.label)}</span></label><output for="${id}"></output>`
        + `<div class="c3d-env-track"><input type="range" class="c3d-range" id="${id}" min="0" max="1000" step="${d.log ? 1 : Math.max(1, (d.step / (d.max - d.min)) * 1000)}"><div class="c3d-env-marks"></div></div>`;
      const input = row.querySelector('input');
      input.addEventListener('input', () => {
        let v = fromPos(d, Number(input.value));
        if (snap) {
          const hit = points.map((p) => p.env[d.key]).find((pv) => typeof pv === 'number' && near(d, v, pv));
          if (hit !== undefined) v = hit;
        }
        env.set({ [d.key]: v }, 'panel');
      });
      body.appendChild(row);
      rows.set(d.key, { d, row, input, out: row.querySelector('output'), marks: row.querySelector('.c3d-env-marks') });
    });
    // Precipitation: kind and rate.
    const pre = document.createElement('div');
    pre.innerHTML = `<p class="c3d-sub">Precipitation</p><div class="c3d-seg c3d-env-kinds" role="group" aria-label="Kind of precipitation">${KINDS.map(([k, t, icon]) => `<button type="button" class="btn" data-kind="${k}" title="${t}"><i class="mdi ${icon}" aria-hidden="true"></i><span>${t}</span></button>`).join('')}</div>`
      + '<div class="c3d-env-row"><label for="c3d-env-rate"><i class="mdi mdi-water" aria-hidden="true"></i><span>Rate</span></label><output for="c3d-env-rate"></output><div class="c3d-env-track"><input type="range" class="c3d-range" id="c3d-env-rate" min="0" max="1000"></div></div>';
    body.appendChild(pre);
    const rate = pre.querySelector('#c3d-env-rate');
    const rateOut = pre.querySelector('output');
    pre.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
      const kind = b.dataset.kind;
      const cur = env.precip.rate || 0;
      env.set({ precip: { kind, rate: kind === 'none' ? 0 : cur || (kind === 'drizzle' ? 0.5 : kind === 'snow' ? 1.5 : 3) } }, 'panel');
    }));
    rate.addEventListener('input', () => env.set({ precip: { kind: env.precip.kind, rate: Math.round((Number(rate.value) / 1000) * 20 * 2) / 2 } }, 'panel'));
    // Jumps to the computed runs.
    const jumps = document.createElement('div');
    body.appendChild(jumps);

    function drawMarks() {
      rows.forEach(({ d, marks }) => {
        const vals = [...new Set(points.map((p) => p.env[d.key]).filter((v) => typeof v === 'number'))];
        marks.innerHTML = vals.map((v) => `<i style="left:${(toPos(d, v) / 10).toFixed(2)}%" title="${esc(d.fmt(v))}"></i>`).join('');
      });
      const seen = new Set();
      const list = points.filter((p) => !seen.has(p.run) && seen.add(p.run));
      jumps.innerHTML = list.length ? `<p class="c3d-sub">Computed runs</p><div class="c3d-seg">${list.map((p, i) => `<button type="button" class="btn" data-jump="${i}" title="${esc(p.label)}">${esc(String(p.label).split(':')[0])}</button>`).join('')}</div>` : '';
      jumps.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
        const p = list[Number(b.dataset.jump)];
        env.set(p.env, 'run');
        selectRun(p.run);
      }));
    }

    function summary(e) {
      const kind = e.precip.kind === 'none' ? (e.cloud > 0.7 ? 'overcast' : e.cloud > 0.25 ? 'cloudy' : 'clear') : `${e.precip.kind} ${e.precip.rate} mm/h`;
      return `${DIMS[0].fmt(e.dayOfYear)} ${hhmm(e.hour)} \u00b7 ${e.tOut.toFixed(1)} \u00b0C \u00b7 ${Math.round(e.rh)} % \u00b7 ${kind} \u00b7 wind ${e.wind.toFixed(1)} m/s \u00b7 ${DIMS[6].fmt(e.visibility)}`;
    }

    function selectRun(run) {
      if (!runSelect || !run || runSelect.value === run || ![...runSelect.options].some((o) => o.value === run)) return;
      runSelect.value = run;
      selecting = true;
      try {
        runSelect.dispatchEvent(new Event('change', { bubbles: true }));
      } finally {
        selecting = false;
      }
    }

    function runLabel(id) {
      const r = ((index && index.runs) || []).find((x) => x.id === id);
      return r ? `${r.group}, ${r.label}` : id;
    }

    function drawEstimate(e) {
      const est = estimate(e);
      const shown = simToggle && simToggle.getAttribute('aria-pressed') === 'true';
      const state = est ? est.state : 'none';
      const badge = BADGES[state] || ['off', 'mdi-help-circle-outline', state];
      if (strip.badge) {
        strip.badge.className = `badge ${badge[0]}`;
        strip.badge.innerHTML = `<i class="mdi ${badge[1]}" aria-hidden="true"></i><span>${esc(badge[2])}</span>`;
      }
      let text;
      if (!index) text = 'No air study for this project';
      else if (state === 'computed') text = `Air ${shown ? 'shown' : 'of'}: computed run ${runLabel(est.run)}`;
      else if (state === 'none') text = Wiring.simEstimate ? 'No estimate for this environment' : 'Not a computed run; the estimate is not available yet';
      else if (state === 'loading') text = 'Loading the computed runs for the estimate';
      else {
        const top = (est.basis || []).slice().sort((a, b) => b.weight - a.weight)[0];
        const how = { calibrated: 'estimated', extrapolated: 'extrapolated beyond the computed runs', uncalibrated: 'from the fast model only (no computed run in this regime)' }[state] || 'estimated';
        text = `Air values ${how}${shown && top ? `; the overlay shows the nearest computed run, ${runLabel(top.id)}` : ''}`;
      }
      if (strip.text) strip.text.textContent = text;
      if (strip.env) strip.env.textContent = summary(e);
      if (!estBox) return;
      const values = est && est.values && typeof est.values === 'object' ? Object.entries(est.values) : [];
      const fmtVal = (key, v) => {
        const unit = labelOf(key)[1];
        if (v && typeof v === 'object') return `${v.value ?? ''}${v.unit ? ` ${v.unit}` : ''}`;
        return typeof v === 'number' ? `${v.toFixed(Math.abs(v) < 10 ? 1 : 0)}${unit ? ` ${unit}` : ''}` : String(v);
      };
      const canCompute = state !== 'computed' && Wiring.simRuns && typeof Wiring.simRuns.request === 'function';
      estBox.innerHTML = `<div class="c3d-est"><div class="c3d-est-head"><span class="badge ${badge[0]}"><i class="mdi ${badge[1]}" aria-hidden="true"></i><span>${esc(badge[2])}</span></span>`
        + `<span class="c3d-note">${esc(state === 'computed' ? runLabel(est.run) : 'for the environment set above')}</span></div>`
        + (values.length ? `<table class="grid"><tbody>${values.filter(([, v]) => v !== null && v !== undefined && !(typeof v === 'number' && Number.isNaN(v))).map(([k, v]) => `<tr><td>${esc(labelOf(k)[0])}</td><td class="num">${esc(fmtVal(k, v))}</td></tr>`).join('')}</tbody></table>` : '')
        + (est && est.note ? `<p class="c3d-note">${esc(est.note)}</p>` : '')
        + (state !== 'computed' && state !== 'loading' ? `<div class="c3d-seg"><button type="button" class="btn primary" data-compute ${canCompute && !job ? '' : 'disabled'} title="${canCompute ? 'Run the air study for this environment on the local server (an 8 mm run)' : 'The compute service is not available'}"><i class="mdi mdi-play-circle-outline" aria-hidden="true"></i><span>Compute this</span></button></div><p class="c3d-note" data-compute-status>${esc(jobText)}</p>` : '')
        + '</div>';
      const btn = estBox.querySelector('[data-compute]');
      if (btn && canCompute) btn.addEventListener('click', () => compute(btn));
      if (est && shown) {
        const top = state === 'computed' ? est.run : ((est.basis || []).slice().sort((a, b) => b.weight - a.weight)[0] || {}).id;
        selectRun(top);
      }
    }

    // A requested run: its progress under the button until it ends; a finished run reloads the
    // estimator and the result list (Wiring.simRuns.watch), and the sliders snap to it.
    function jobLine(j) {
      if (!j) return '';
      if (j.state === 'running' || j.state === 'starting') return `Computing: iteration ${j.iteration || 0} of ${j.maxIter || '?'}`;
      if (j.state === 'done') return 'Computed: the run is in the list';
      if (j.state === 'failed') return `The run failed${j.error ? `: ${j.error}` : ''}`;
      return `Run ${j.state}`;
    }
    function compute(btn) {
      btn.disabled = true;
      jobText = 'Asking the local server for the run';
      const status = estBox.querySelector('[data-compute-status]');
      if (status) status.textContent = jobText;
      Promise.resolve(Wiring.simRuns.request(env.get())).then((j) => {
        job = j;
        jobText = jobLine(j);
        drawEstimate(env.get());
        return Wiring.simRuns.watch ? Wiring.simRuns.watch(j.id, (st) => {
          jobText = jobLine(st);
          const el = estBox.querySelector('[data-compute-status]');
          if (el) el.textContent = jobText;
        }) : j;
      }).then((st) => {
        job = null;
        jobText = jobLine(st);
        drawEstimate(env.get());
      }, (err) => {
        job = null;
        jobText = `The run could not be asked for: ${err && err.message ? err.message : err}`;
        drawEstimate(env.get());
      });
    }

    function draw(e, source) {
      rows.forEach(({ d, input, out, row }) => {
        if (source !== 'panel' || document.activeElement !== input) input.value = String(Math.round(toPos(d, e[d.key])));
        out.textContent = d.fmt(e[d.key]);
        row.classList.toggle('is-snapped', points.some((p) => same(d, p.env[d.key], e[d.key])));
      });
      pre.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === e.precip.kind)));
      rate.disabled = e.precip.kind === 'none';
      rate.value = String(Math.round((e.precip.rate / 20) * 1000));
      rateOut.textContent = `${e.precip.rate.toFixed(1)} mm/h`;
      drawEstimate(e);
    }

    env.onChange((e, source) => draw(e, source));
    // A run chosen in the air result sets the environment.
    if (runSelect) {
      runSelect.addEventListener('change', () => {
        if (selecting) return;
        const p = points.find((x) => x.run === runSelect.value);
        if (p && !equalEnv(env.get(), p.env)) env.set(p.env, 'run');
      });
    }
    if (simToggle) simToggle.addEventListener('click', () => setTimeout(() => drawEstimate(env.get()), 0));
    // The air section shows with the study (the result group) or with an estimator.
    const showAir = () => { if (airSection) airSection.hidden = !(index || Wiring.simEstimate); };
    if (simGroup && typeof MutationObserver === 'function') new MutationObserver(showAir).observe(simGroup, { attributes: true, attributeFilter: ['hidden'] });
    const R = Wiring.simResults;
    const E = Wiring.simEstimate;
    const refresh = () => {
      const idx = R && R.dir() ? R.loadIndex() : Promise.resolve(null);
      const est = E && typeof E.ready === 'function' ? Promise.resolve(E.ready()).catch(() => null) : Promise.resolve(null);
      return Promise.all([idx, est]).then(([i]) => {
        estReady = true;
        index = i && i.runs && i.runs.length ? i : null;
        loadPoints();
        drawMarks();
        showAir();
        draw(env.get(), 'load');
      });
    };
    refresh();
    window.addEventListener('sim-runs-changed', () => { refresh(); });
    loadPoints();
    drawMarks();
    showAir();
    draw(env.get(), 'load');

    return { refresh: () => { loadPoints(); drawMarks(); draw(env.get(), 'refresh'); } };
  }

  return { attach };
})();
