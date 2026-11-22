window.Wiring = window.Wiring || {};

// Thermal simulation section: scenario buttons, the verdict with the key figures, the devices
// against their ratings, the 24 h chart, the front-view temperature map, the faces, the heat
// balance and the IEC/TR 60890 hand calculation, then the inputs (Wiring.thermalForm). The
// settings live in state.thermal (Wiring.thermalParams.normalize); app.js passes the page hooks
// in attach(): state(), save(thermal) (stores and saves it) and status(text). The model runs
// when the section is shown or an input changes, and once in idle time for the drawer badge.
Wiring.thermalView = (function () {
  'use strict';

  const P = () => Wiring.thermalParams;
  const M = () => Wiring.thermalModel;
  const Form = () => Wiring.thermalForm;
  const esc = (s) => Wiring.ui.esc(s);
  const t1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const w0 = (v) => String(Math.round(v));
  const hh = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  const STATUS_TEXT = { ok: 'OK', warn: 'Check', fail: 'Over the limit' };
  const PILL = { ok: 'pill-ok', warn: 'pill-warn', fail: 'th-pill-fail' };

  let root = null;
  let app = null;
  let cab = null;
  let calc = null;
  let shown = false;
  let computedFor = null;
  let cfg = null;
  let result = null;
  let armed = null;

  function saved() {
    return P().normalize(app.state().thermal);
  }

  function skeleton() {
    const presets = P().PRESETS.map((p) => `<button type="button" class="th-preset" data-th-preset="${p.key}" title="${esc(p.title)}" aria-pressed="false">${esc(p.label)}</button>`).join('');
    root.innerHTML = `<div class="block-head">
        <h2 id="thermal-title">Thermal simulation</h2>
        <p>Inside temperature of the enclosure from the heat of its devices, the surrounding air, the sun and the airflow: IEC/TR 60890 cooling surface, extended with sky, wind, sunshine and a 24-hour run. The inputs are below the results.</p>
        <button type="button" class="block-action" data-th-cmd="reset">Reset all inputs</button>
        <button type="button" class="block-action" data-action="print-section">Print</button>
      </div>
      <div class="th-presets" role="group" aria-label="Scenario"><span class="th-presets-label">Scenario</span>${presets}</div>
      <div class="th-verdict" data-th-out="verdict" aria-live="polite"></div>
      <div class="th-results">
        <div class="th-panel th-wide" data-th-out="devices"></div>
        <figure class="th-panel th-chart-panel"><figcaption data-th-out="chart-title"></figcaption><div data-th-out="chart"></div></figure>
        <figure class="th-panel th-map-panel"><figcaption data-th-out="map-title"></figcaption><div data-th-out="map"></div></figure>
      </div>
      <div class="th-details calc-sheets" data-th-out="details"></div>
      <div class="th-cfd" data-th-out="cfd"></div>
      <h3 class="th-heading" id="thermal-inputs">Inputs</h3>
      <p class="th-inputs-note">Empty fields use the default shown greyed; an orange field overrides it. Clear a field to go back to its default. The inputs are saved with the drawing data.</p>
      <div data-th-out="form"></div>
      <p class="hint">Lumped model, not a flow simulation: one mixed air volume whose temperature rises in a straight line from the bottom to the top (IEC/TR 60890, factor c), the outer surface of every exposed face, and the plate with the devices as one heat store. Each face carries k · b of IEC/TR 60890; 40 % of that resistance is taken to sit outside the wall and follows natural convection, wind and the long-wave exchange with the sky and the ground, so still air without sun gives the IEC result. Sunshine from the ASHRAE clear-sky model for the date and place, on each face by its direction; the transparent door lets the given share in. Fans: straight fan curve against the outlet opening; natural draught: stack effect through the inlet and the outlet in series. A device sees the air at its height: devices lit through the door get warmer than shown, and the airflow at a single device is not modelled. The 24-hour run starts from the steady state at midnight, settles for one day and records the second.</p>`;
    Form().build(root.querySelector('[data-th-out="form"]'));
  }

  function compute() {
    const s = saved();
    const key = JSON.stringify(s);
    if (key === computedFor && result) return false;
    cfg = P().resolve(s, cab, calc);
    result = M().run(cfg);
    computedFor = key;
    badge();
    return true;
  }

  function worst() {
    const order = { fail: 2, warn: 1, ok: 0 };
    return result.devices.reduce((a, d) => (order[d.status] > order[a] ? d.status : a), 'ok');
  }

  function badge() {
    const level = worst();
    const top = Math.max(...result.transient.tTop);
    const count = result.devices.filter((d) => d.status === level).length;
    const label = level === 'ok'
      ? `Air at the top up to ${t1(top)} °C; every device within its rating`
      : `Air at the top up to ${t1(top)} °C; ${count} device${count > 1 ? 's' : ''} ${level === 'fail' ? 'over the limit' : 'to check'}`;
    Wiring.shell.setBadge('thermal', `${Math.round(top)}°`, { ok: 'ok', warn: 'warn', fail: 'error' }[level], label);
  }

  // ' at 14:00' when the conditions change over the day, '' when they are constant.
  function at() {
    return cfg.outdoor || cfg.ambient.mode === 'daily' ? ` at ${hh(result.hour)}` : '';
  }

  function figure(label, value) {
    return `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
  }

  function findings() {
    const st = result.steady;
    const out = [];
    const sun = st.heat.solarAbs + st.heat.solarIn;
    if (sun > 1) {
      const share = Math.round((100 * sun) / (sun + st.heat.devices + st.heat.fan));
      out.push(`At ${hh(result.hour)} the sun adds ${w0(sun)} W (${share} % of the heat)${st.heat.solarIn > 1 ? `, ${w0(st.heat.solarIn)} W of it through the door; shade the door or fit a solar control film` : ''}.`);
    }
    const req = result.required;
    const fanQ = st.flow.forced * 3600;
    if (req.q === Infinity) out.push(`No airflow keeps the air at the top at ${req.limit} °C: the air outside is at ${t1(req.tAmb)} °C.`);
    else if (cfg.air.mode === 'fans' && req.q * 3600 > fanQ + 0.05) out.push(`The fans deliver ${t1(fanQ)} m³/h; ${t1(req.q * 3600)} m³/h keep the air at the top at ${req.limit} °C.`);
    else if (cfg.air.mode !== 'fans' && req.q > 0) out.push(`A fan of at least ${t1(req.q * 3600)} m³/h (at the operating point) keeps the air at the top at ${req.limit} °C.`);
    if (cfg.air.mode === 'fans' && cfg.air.thermostat === null && result.devices.some((d) => d.low < d.min + 5)) out.push('The fan runs all the time; with a thermostat it would stop in the cold and keep the heat of the devices inside.');
    return out;
  }

  function verdict() {
    const st = result.steady;
    const tr = result.transient;
    const level = worst();
    const hot = result.devices.slice().sort((a, b) => a.margin - b.margin)[0];
    const flagged = result.devices.filter((d) => d.status !== 'ok');
    const head = level === 'ok'
      ? 'Every device stays within its rating.'
      : flagged.slice(0, 3).map((d) => `-${d.ref} ${d.label}: ${d.reasons[0]}`).join('; ') + (flagged.length > 3 ? `; and ${flagged.length - 3} more` : '') + '.';
    const sun = st.heat.solarAbs + st.heat.solarIn;
    const vMean = st.flow.total / (cfg.enc.h * cfg.enc.d);
    const req = result.required;
    const daily = cfg.ambient.mode === 'daily' || cfg.outdoor;
    const figs = [
      figure(daily ? `Outside air at ${hh(result.hour)}` : 'Outside air', `${t1(st.tAmb)} °C`),
      figure('Inside air, mean', `${t1(st.tAir)} °C`),
      figure('Top / bottom', `${t1(st.tTop)} / ${t1(st.tBottom)} °C`),
      daily ? figure('Top, 24 h peak', `${t1(Math.max(...tr.tTop))} °C`) : '',
      figure('Heat inside', `${t1(st.heat.devices + st.heat.fan)} W`),
      cfg.outdoor ? figure('Sun on the enclosure', `${w0(sun)} W`) : '',
      figure('Airflow', `${t1(st.flow.total * 3600)} m³/h, ${vMean.toFixed(2)} m/s`),
      figure('Leaves with the air / walls', `${w0(st.heat.vent)} / ${w0(st.heat.walls)} W`),
      figure('Hottest wall surface', `${t1(Math.max(...st.faces.filter((f) => f.tSurf !== null).map((f) => f.tSurf)))} °C`),
      figure(`Airflow for ≤ ${req.limit} °C at the top`, req.q === Infinity ? 'not reachable' : `${t1(req.q * 3600)} m³/h`)
    ].join('');
    const notes = findings().map((n) => `<li>${esc(n)}</li>`).join('');
    const where = daily ? `Steady state at ${hh(result.hour)}, the hottest hour (no heat storage); the 24-hour run below includes it.` : 'Steady state.';
    return `<p class="th-verdict-head"><span class="pill ${PILL[level]}">${esc(STATUS_TEXT[level])}</span> <strong>${esc(head)}</strong> Least margin to the rated maximum: -${esc(hot.ref)} ${esc(hot.label)}, ${t1(hot.peak)} °C against ${hot.max} °C (${t1(hot.margin)} K).</p>
      <dl class="th-figures">${figs}</dl>
      <p class="th-verdict-note">${esc(where)}</p>${notes ? `<ul class="th-findings">${notes}</ul>` : ''}`;
  }

  function devicesTable() {
    const rows = result.devices.map((d) => `<tr>
      <td class="tag">-${esc(d.ref)}</td>
      <td>${esc(d.label)}<span class="th-sub-note">${esc(d.note)}</span></td>
      <td class="num">${Math.round(d.z * 100)} %</td>
      <td class="num">${t1(d.steady)} °C</td>
      <td class="num">${t1(d.peak)} °C</td>
      <td class="num">${t1(d.low)} °C</td>
      <td class="num">${d.min} to ${d.max} °C</td>
      <td class="num">${t1(d.margin)} K</td>
      <td><span class="pill ${PILL[d.status]}">${esc(STATUS_TEXT[d.status])}</span>${d.reasons.length ? `<span class="th-sub-note">${esc(d.reasons.join('; '))}</span>` : ''}</td>
    </tr>`).join('');
    return `<div class="table-wrap"><table class="grid compact th-devices">
      <caption>Devices against their rated ambient: the air at the height of the device</caption>
      <thead><tr><th scope="col">Device</th><th scope="col">Rating basis</th><th scope="col">Height</th><th scope="col">${at() ? `At ${hh(result.hour)}` : 'Steady'}</th><th scope="col">24 h peak</th><th scope="col">24 h low</th><th scope="col">Rated</th><th scope="col">Margin</th><th scope="col">Status</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function chart() {
    const tr = result.transient;
    const C = Wiring.thermalChart;
    const hot = result.devices.slice().sort((a, b) => a.margin - b.margin)[0];
    const series = [
      { label: 'Outside air', values: tr.tAmb, cls: 'th-s-amb', dash: true },
      { label: 'Inside air, mean', values: tr.tAir, cls: 'th-s-air' },
      { label: 'Inside air, top', values: tr.tTop, cls: 'th-s-top' },
      { label: `At -${hot.ref} (least margin)`, values: tr.devices[hot.ref], cls: 'th-s-dev' }
    ];
    if (cfg.outdoor) series.push({ label: 'Hottest wall surface', values: tr.tSurfMax, cls: 'th-s-wall' });
    const limits = [{ value: cfg.air.limit, label: `limit ${cfg.air.limit} °C`, cls: '' }];
    if (hot.max !== cfg.air.limit) limits.push({ value: hot.max, label: `-${hot.ref} max ${hot.max} °C`, cls: 'is-device' });
    let html = C.temperatures({ hours: tr.hour, series, limits, title: 'Temperatures over 24 hours' }) + C.legend(series);
    if (cfg.outdoor) html += `<p class="th-chart-sub">Sunshine absorbed on the faces and let in through the door</p>${C.sun({ hours: tr.hour, values: tr.solar, title: 'Sunshine on the enclosure over 24 hours' })}`;
    return html;
  }

  function map() {
    const st = result.steady;
    const top = Math.max(st.tTop, ...result.devices.map((d) => d.steady));
    return Wiring.thermalMap.render({
      cab,
      items: Wiring.thermalScene.items(cab, calc),
      devices: result.devices,
      tempAt: (z) => M().airAt(st.tAir, st.tAmb, st.c, z),
      lo: Math.min(st.tAmb, st.tBottom),
      hi: Math.max(top, st.tAmb + 1),
      airMode: cfg.air.mode,
      title: 'Front view of the enclosure, devices tinted by the air temperature at their height'
    });
  }

  function details() {
    const st = result.steady;
    const exposure = { exposed: 'exposed', covered: 'against a wall', adjacent: 'next to an enclosure', floor: 'floor (not counted)' };
    const faceRows = st.faces.map((f) => `<tr><td>${esc(f.label)}</td><td>${esc(exposure[f.exposure])}</td><td class="num">${f.b}</td><td class="num">${f.area.toFixed(3)}</td><td class="num">${w0(f.irr)}</td><td class="num">${f.tSurf === null ? '' : `${t1(f.tSurf)} °C`}</td></tr>`).join('');
    const h = st.heat;
    const balance = [
      ['Devices and supplies', h.devices], ['Fan motors', h.fan], ['Sun absorbed on the faces', h.solarAbs], ['Sun through the door', h.solarIn], ['Active cooling', -h.cooling]
    ].filter(([, v]) => Math.abs(v) > 0.005).map(([l, v]) => `<tr><td>${esc(l)}</td><td class="num">${t1(v)} W</td></tr>`).join('');
    const out = `<tr><td>Carried out by the air</td><td class="num">${t1(h.vent)} W</td></tr><tr><td>Through the walls, from the inside air</td><td class="num">${t1(h.walls)} W</td></tr>`;
    const i = result.iec;
    const terms = i.terms.map((t) => `${t.b} · ${t.area.toFixed(3)}`).join(' + ');
    const fan = i.fan === Infinity ? 'not reachable' : `${t1(i.fan)} m³/h`;
    return `<div class="table-wrap"><table class="grid compact"><caption>Faces${at()} (b: IEC/TR 60890 surface factor)</caption>
        <thead><tr><th scope="col">Face</th><th scope="col">Exposure</th><th scope="col">b</th><th scope="col">Area m²</th><th scope="col">Sun W/m²</th><th scope="col">Surface</th></tr></thead><tbody>${faceRows}</tbody></table></div>
      <div class="table-wrap"><table class="grid compact"><caption>Heat balance of the inside air${at()}</caption>
        <thead><tr><th scope="col">Heat</th><th scope="col">Power</th></tr></thead><tbody>${balance}<tr class="total"><td colspan="2">Leaves</td></tr>${out}</tbody></table></div>
      <div class="calc-card">
        <h3>Hand check, IEC/TR 60890 (still air, no sun, sealed)</h3>
        <p class="formula">Ae = Σ b · A = ${esc(terms)} = ${i.Ae.toFixed(3)} m²</p>
        <p class="formula">ΔT = P / (k · Ae) = ${t1(i.P)} / (${i.k} · ${i.Ae.toFixed(3)}) = ${t1(i.delta)} K</p>
        <p class="note">This model for the same case: ${t1(i.modelDelta)} K above the ${t1(i.tAmb)} °C air.</p>
        <p class="formula">V = 3.1 · (P − k · Ae · ΔT) / ΔT with ΔT = ${t1(i.dLimit)} K (limit ${cfg.air.limit} °C, air ${t1(i.tAmb)} °C): ${fan}</p>
        <p class="note">The fan formula holds the mean air; the airflow in the figures above holds the air at the top, with the sun and the openings.</p>
      </div>`;
  }

  function presetState() {
    const v = P().values(saved(), cab);
    root.querySelectorAll('[data-th-preset]').forEach((b) => {
      const p = P().PRESETS.find((x) => x.key === b.dataset.thPreset);
      b.setAttribute('aria-pressed', String(!!p && Object.entries(p.values).every(([k, val]) => v[k] === val)));
    });
  }

  function render() {
    const out = (k) => root.querySelector(`[data-th-out="${k}"]`);
    const level = worst();
    const box = out('verdict');
    box.className = `th-verdict is-${level}`;
    box.innerHTML = verdict();
    out('devices').innerHTML = devicesTable();
    out('chart-title').textContent = `24 hours: ${cfg.outdoor ? 'outside air cycle and sunshine' : cfg.ambient.mode === 'daily' ? 'room air cycle' : 'constant room air'}`;
    out('chart').innerHTML = chart();
    out('map-title').textContent = `Air at the height of each device${at()}`;
    out('map').innerHTML = map();
    out('details').innerHTML = details();
    Form().update(out('form'), saved(), cab, cfg);
    presetState();
    if (Wiring.cfdPanel) Wiring.cfdPanel.refresh();
  }

  function refresh(force) {
    if (!shown) return;
    if (compute() || force) render();
  }

  function store(next) {
    app.save(P().compact(next, cab));
    refresh(true);
  }

  function onChange(e) {
    const el = e.target;
    if (!el.dataset) return;
    const read = el.dataset.thKey ? Form().readField(el, saved()) : el.dataset.thSrc ? Form().readSource(el, saved()) : null;
    if (!read) return;
    if (read.error) {
      el.setAttribute('aria-invalid', 'true');
      app.status(read.error);
      return;
    }
    el.removeAttribute('aria-invalid');
    if (read.next) store(read.next);
  }

  function onKey(e) {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('input[type="text"]')) e.target.blur();
  }

  function applyPreset(key) {
    const p = P().PRESETS.find((x) => x.key === key);
    if (!p) return;
    const s = saved();
    store({ values: Object.assign({}, s.values, p.values), sources: s.sources });
    app.status(`Scenario: ${p.label}.`);
  }

  function reset(button) {
    if (armed !== button) {
      armed = button;
      button.dataset.label = button.textContent;
      button.textContent = 'Sure? Click again';
      button.classList.add('armed');
      setTimeout(() => {
        if (armed !== button) return;
        armed = null;
        button.textContent = button.dataset.label;
        button.classList.remove('armed');
      }, 3000);
      return;
    }
    armed = null;
    button.textContent = button.dataset.label;
    button.classList.remove('armed');
    store({ values: {}, sources: {} });
    app.status('Thermal inputs back to their defaults.');
  }

  function onClick(e) {
    const preset = e.target.closest('[data-th-preset]');
    if (preset) {
      applyPreset(preset.dataset.thPreset);
      return;
    }
    const cmd = e.target.closest('[data-th-cmd]');
    if (cmd && cmd.dataset.thCmd === 'reset' && e.detail <= 1) reset(cmd);
  }

  function idle(fn) {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 3000 });
    else setTimeout(fn, 400);
  }

  function attach(el, hooks) {
    root = el;
    app = hooks;
    cab = Wiring.cabinet;
    calc = Wiring.cabinetCalc.compute(cab);
    skeleton();
    root.addEventListener('change', onChange);
    root.addEventListener('keydown', onKey);
    root.addEventListener('click', onClick);
    Wiring.shell.register('thermal', {
      show: () => {
        shown = true;
        refresh(true);
      },
      hide: () => {
        shown = false;
        if (Wiring.cfdPanel) Wiring.cfdPanel.hide();
      },
      onData: () => {
        if (shown) refresh(false);
        else if (computedFor !== null && computedFor !== JSON.stringify(saved())) idle(() => { if (!shown) compute(); });
      }
    });
    idle(() => {
      if (!result) compute();
    });
  }

  // Plain data of the current settings for another model: the configuration, the geometry
  // with the heat per device, and the last result when the section has run.
  function snapshot() {
    const c = P().resolve(saved(), cab, calc);
    return { config: c, scene: Wiring.thermalScene.scene(cab, calc, c), result: computedFor === JSON.stringify(saved()) ? result : null };
  }

  return { attach, snapshot };
})();
