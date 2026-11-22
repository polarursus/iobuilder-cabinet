window.Wiring = window.Wiring || {};

// Flow simulation (CFD) block of the thermal section: its own settings (grid, opening
// positions; state.thermalCfd), run and stop, the convergence while it runs, then the lumped
// and the CFD results side by side and every heat source with the air around it. The inputs
// come from the thermal simulation (Wiring.thermalView.snapshot); results stay in memory
// (Wiring.cfdRun). app.js passes the hooks: state(), save(thermalCfd), status(text).
Wiring.cfdPanel = (function () {
  'use strict';

  const P = () => Wiring.cfdParams;
  const Run = () => Wiring.cfdRun;
  const esc = (s) => Wiring.ui.esc(s);
  const t1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const w1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const sci = (v) => (v > 0 && Number.isFinite(v) ? v.toExponential(1) : '0');
  const STATUS_TEXT = { ok: 'OK', warn: 'Check', fail: 'Over the limit' };
  const PILL = { ok: 'pill-ok', warn: 'pill-warn', fail: 'th-pill-fail' };

  let root = null;
  let app = null;
  let cab = null;
  let calc = null;
  let model = null;
  let shown = false;

  function ctx() {
    model = model || Wiring.cabinet3d.layout(cab, calc, Wiring.data.devices);
    return { drawn: Wiring.cfdScene.drawnOpenings(model), size: [cab.enclosure.w, cab.enclosure.h, cab.enclosure.d] };
  }

  function saved() {
    return P().normalize(app.state().thermalCfd);
  }

  function inputKey() {
    return JSON.stringify({ thermal: Wiring.thermalParams.normalize(app.state().thermal), cfd: saved() });
  }

  function fieldHtml(f) {
    const id = `cfd-f-${f.key}`;
    if (f.type === 'bool') return `<label class="th-check" data-cfd-row="${f.key}" for="${id}"><input id="${id}" type="checkbox" data-cfd-key="${f.key}"> ${esc(f.label)}</label>`;
    const control = f.type === 'select'
      ? `<select id="${id}" data-cfd-key="${f.key}">${f.options.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('')}</select>`
      : `<span class="th-input"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-cfd-key="${f.key}"><span class="th-unit">${esc(f.unit)}</span></span>`;
    return `<label class="th-field" data-cfd-row="${f.key}" for="${id}"><span class="th-label" data-cfd-label="${f.key}">${esc(f.label)}</span>${control}</label>`;
  }

  function skeleton() {
    const fields = P().FIELDS;
    const group = (title, keys) => `<fieldset class="th-group"><legend>${esc(title)}</legend>${fields.filter((f) => keys.includes(f.key)).map(fieldHtml).join('')}</fieldset>`;
    root.innerHTML = `<h3 class="th-heading" id="cfd-title">Flow simulation (CFD)</h3>
      <p class="th-inputs-note">The air flow inside the drawn cabinet, cell by cell, from the same inputs as above: heat of every device, fan airflow, room or outside air, sun and wind. It shows where the warm air collects and how much air reaches each device. The run takes place in the browser; the result is not saved.</p>
      <div class="th-groups cfd-settings">
        ${group('Grid', ['cell'])}
        ${group('Openings', ['fanFace', 'fanA', 'fanB', 'outletFace', 'outletA', 'outletB', 'cableHole'])}
      </div>
      <div class="cfd-actions">
        <button type="button" class="block-action cfd-run" data-cfd-cmd="run">Run flow simulation</button>
        <button type="button" class="block-action" data-cfd-cmd="cancel" hidden>Stop</button>
        <button type="button" class="block-action" data-cfd-cmd="show3d" disabled>Show in 3D</button>
        <span class="cfd-status" data-cfd-out="status" aria-live="polite"></span>
      </div>
      <div class="cfd-live" data-cfd-out="live" hidden></div>
      <div class="cfd-result" data-cfd-out="result"></div>`;
  }

  function setInput(el, value, placeholder, overridden) {
    if (document.activeElement !== el) el.value = value;
    el.placeholder = placeholder;
    el.classList.toggle('is-override', overridden);
  }

  function updateForm() {
    P().fieldStates(saved(), ctx()).forEach((st) => {
      const f = st.field;
      const row = root.querySelector(`[data-cfd-row="${f.key}"]`);
      const el = root.querySelector(`[data-cfd-key="${f.key}"]`);
      if (!row || !el) return;
      row.hidden = !st.shown;
      if (st.axis !== null) root.querySelector(`[data-cfd-label="${f.key}"]`).textContent = `${f.label}, ${P().AXIS_TEXT[st.axis]}`;
      if (f.type === 'select') {
        el.value = String(st.value);
        el.classList.toggle('is-override', st.overridden);
      } else if (f.type === 'bool') {
        el.checked = !!st.value;
      } else {
        setInput(el, st.overridden ? String(st.value) : '', String(st.def), st.overridden);
      }
    });
  }

  function readField(el) {
    const f = P().FIELDS.find((x) => x.key === el.dataset.cfdKey);
    if (!f) return null;
    const values = Object.assign({}, saved().values);
    if (f.type === 'select') {
      const opt = f.options.find((o) => String(o[0]) === el.value);
      if (!opt) return null;
      values[f.key] = opt[0];
      // A new face starts from its default position.
      if (f.key === 'fanFace') { delete values.fanA; delete values.fanB; }
      if (f.key === 'outletFace') { delete values.outletA; delete values.outletB; }
    } else if (f.type === 'bool') {
      values[f.key] = el.checked;
    } else {
      const text = el.value.trim();
      if (text === '') delete values[f.key];
      else {
        const v = Wiring.ui.parseDecimal(text);
        if (!Number.isFinite(v) || v < 0 || v > 5000) return { error: `"${text}" is not a position in mm (0 to 5000); the stored value is kept.` };
        values[f.key] = v;
      }
    }
    return { next: { values } };
  }

  function onChange(e) {
    const el = e.target;
    if (!el.dataset || !el.dataset.cfdKey) return;
    const read = readField(el);
    if (!read) return;
    if (read.error) {
      el.setAttribute('aria-invalid', 'true');
      app.status(read.error);
      return;
    }
    el.removeAttribute('aria-invalid');
    app.save(P().compact(read.next, ctx()));
    update();
  }

  function run() {
    let job;
    try {
      const settings = P().resolve(saved(), ctx());
      job = Wiring.cfdLink.build(Wiring.thermalView.snapshot(), settings, cab, calc, Wiring.data.devices);
    } catch (err) {
      app.status(`The flow simulation could not be set up: ${err.message}`);
      return;
    }
    job.key = inputKey();
    if (Run().start(job)) app.status('Flow simulation started.');
  }

  function onClick(e) {
    const cmd = e.target.closest('[data-cfd-cmd]');
    if (!cmd || !root.contains(cmd)) return;
    if (cmd.dataset.cfdCmd === 'run') run();
    else if (cmd.dataset.cfdCmd === 'cancel') Run().cancel();
    else if (cmd.dataset.cfdCmd === 'show3d') {
      if (Wiring.cfdOverlay) Wiring.cfdOverlay.enable();
      Wiring.shell.go('3d');
    }
  }

  function liveHtml(r) {
    const h = r.history;
    const last = h[h.length - 1];
    const grid = r.grid ? `${r.grid.nx} × ${r.grid.ny} × ${r.grid.nz} cells, ${r.grid.airCells} with air` : 'building the grid';
    const text = last
      ? `Step ${last.step}, ${t1(last.time)} s simulated; temperature change ${sci(last.resT)} K/s, energy imbalance ${t1(100 * Math.abs(last.imbalance || 0))} %; ${Math.round(r.msPerStep || 0)} ms per step.`
      : 'Starting.';
    return `<p class="cfd-live-text">${esc(grid)}. ${esc(text)}</p>${Wiring.cfdChart.render(h, 'Convergence of the running flow simulation')}`;
  }

  // Status of a heat source from the air around it against its rating.
  function deviceStatus(d, rating) {
    if (!rating) return { level: 'ok', reasons: [] };
    const reasons = [];
    let level = 'ok';
    if (d.air > rating.max) {
      level = 'fail';
      reasons.push(`air around it ${t1(d.air)} °C, rated ${rating.max} °C`);
    } else if (d.air > rating.max - 5) {
      level = 'warn';
      reasons.push(`less than 5 K below its ${rating.max} °C rating`);
    }
    if (d.airMax > rating.max && level === 'ok') {
      level = 'warn';
      reasons.push(`warmest air next to it ${t1(d.airMax)} °C`);
    }
    if (rating.airflow && d.airSpeed < rating.airflow) {
      if (level === 'ok') level = 'warn';
      reasons.push(`air speed ${d.airSpeed.toFixed(2)} m/s, needs ${rating.airflow} m/s`);
    }
    return { level, reasons };
  }

  function nearestDevice(res, at) {
    if (!model) return null;
    let best = null;
    model.items.forEach((it) => {
      if (it.kind !== 'device' || !it.ref) return;
      const d = Math.hypot(...[0, 1, 2].map((a) => Math.max(it.box.min[a] - at[a], 0, at[a] - it.box.max[a])));
      if (!best || d < best.d) best = { d, ref: it.ref };
    });
    return best && best.d < 60 ? best.ref : null;
  }

  function resultHtml(res) {
    const s = res.summary;
    const m = res.meta;
    const stale = res.key !== inputKey();
    const at = m.daily ? ` at ${String(Math.floor(m.hour)).padStart(2, '0')}:${String(Math.round((m.hour % 1) * 60)).padStart(2, '0')}` : '';
    const near = nearestDevice(res, s.air.maxAt);
    const fig = (label, value) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
    const flows = s.openings.filter((o) => o.flowM3h > 0).map((o) => `${t1(o.flowM3h)} m³/h`).join(', ');
    const figs = [
      fig(`Outside air${at}`, `${t1(m.tAmb)} °C`),
      fig('Inside air, mean: lumped / CFD', `${t1(m.lumped.mean)} / ${t1(s.air.mean)} °C`),
      fig('Top: lumped / CFD', `${t1(m.lumped.top)} / ${t1(s.air.top)} °C`),
      fig('Bottom: lumped / CFD', `${t1(m.lumped.bottom)} / ${t1(s.air.bottom)} °C`),
      fig('Warmest air', `${t1(s.air.max)} °C${near ? ` at -${esc(near)}` : ''}`),
      fig('Air through the openings', flows || 'none'),
      fig('Heat in / walls / air out', `${w1(s.balance.inW)} / ${w1(s.balance.wallsW)} / ${w1(s.balance.openingsW)} W`)
    ].join('');
    const rows = (s.devices || []).slice().sort((a, b) => b.watts - a.watts).map((d) => {
      const rating = (m.ratings || []).find((r) => r.ref === d.id);
      const lum = (m.lumped.devices || []).find((x) => x.ref === d.id);
      const st = deviceStatus(d, rating);
      return `<tr>
        <td><span class="tag">${esc(/^[A-Z]{2}\d/.test(d.id) ? `-${d.id}` : d.id)}</span><span class="th-sub-note">${esc((m.labels || {})[d.id] || '')}</span></td>
        <td class="num">${w1(d.watts)} W</td>
        <td class="num">${t1(d.air)} °C<span class="th-sub-note">warmest ${t1(d.airMax)} °C</span></td>
        <td class="num">${lum ? `${t1(lum.steady)} °C` : ''}</td>
        <td class="num">${t1(d.surface)} °C</td>
        <td class="num">${d.airSpeed.toFixed(2)} m/s</td>
        <td class="num">${rating ? `${rating.max} °C${rating.airflow ? `<span class="th-sub-note">with ${rating.airflow} m/s</span>` : ''}` : ''}</td>
        <td>${rating ? `<span class="pill ${PILL[st.level]}">${esc(STATUS_TEXT[st.level])}</span>${st.reasons.length ? `<span class="th-sub-note">${esc(st.reasons.join('; '))}</span>` : ''}` : ''}</td>
      </tr>`;
    }).join('');
    const notes = (res.notes || []).map((n) => `<li>${esc(n)}</li>`).join('');
    const run = `${res.grid ? `${res.grid.cellMm.map((x) => t1(x)).join(' × ')} mm cells, ${res.grid.airCells} with air` : ''}; ${s.run.steps} steps, ${t1(s.run.time)} s simulated in ${t1(res.wallSeconds)} s; ${res.complete ? (s.run.converged ? 'steady' : `stopped at the ${s.run.reason}`) : 'stopped by hand'}; energy imbalance ${t1(Math.abs(s.balance.imbalancePct))} %${s.run.averaged ? `, averaged over the last ${t1(s.run.window)} s` : ''}.`;
    const openings = s.openings.map((o) => `${o.id} ${o.kind === 'fan' ? 'fan' : 'opening'}: ${t1(Math.abs(o.flowM3h))} m³/h ${o.flowM3h < 0 ? 'in' : 'out'}`).join('; ');
    return `${stale ? '<p class="cfd-stale">The inputs changed after this run; run it again for current results.</p>' : ''}
      <dl class="th-figures cfd-figures">${figs}</dl>
      <div class="table-wrap"><table class="grid compact th-devices cfd-devices">
        <caption>Heat sources and the air around them in the flow simulation (mean over the air cells touching the device)</caption>
        <thead><tr><th scope="col">Device</th><th scope="col">Heat</th><th scope="col">Air around it</th><th scope="col">Lumped, at its height</th><th scope="col">Surface</th><th scope="col">Air speed</th><th scope="col">Rated</th><th scope="col">Status</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <figure class="th-panel th-chart-panel cfd-conv"><figcaption>Convergence</figcaption>${Wiring.cfdChart.render(res.history, 'Convergence of the flow simulation')}</figure>
      <p class="cfd-run-info">${esc(run)} ${esc(openings)}</p>
      ${notes ? `<ul class="th-findings">${notes}</ul>` : ''}
      <p class="hint">Coarse flow simulation: incompressible air with buoyancy on a uniform grid; the turbulent mixing comes from the zero-equation indoor-air model of Chen and Xu, the heat transfer at the walls and the devices from the same convection correlations as the lumped model with the local air speed. Devices are boxes that give off their heat at their surface (the PC with fins counted as 2.5 times its box surface) and by radiation; the plate conducts heat to the back wall. Fans blow their operating-point airflow through a Ø88 mm opening. The figures are reliable for where the warm air goes and which device sits in it; single degrees depend on the grid, so compare the medium or fine grid before a decision.</p>`;
  }

  function update() {
    if (!root || !shown) return;
    updateForm();
    const st = Run().state();
    const running = !!st.running;
    root.querySelector('[data-cfd-cmd="run"]').hidden = running;
    root.querySelector('[data-cfd-cmd="cancel"]').hidden = !running;
    root.querySelector('[data-cfd-cmd="show3d"]').disabled = !st.result;
    const live = root.querySelector('[data-cfd-out="live"]');
    live.hidden = !running;
    if (running) live.innerHTML = liveHtml(st.running);
    const status = root.querySelector('[data-cfd-out="status"]');
    if (running) status.textContent = 'Running';
    else if (Run().error() && !st.result) status.textContent = Run().error();
    else status.textContent = '';
    root.querySelector('[data-cfd-out="result"]').innerHTML = st.result
      ? resultHtml(st.result)
      : '<p class="cfd-empty">No flow simulation yet. The coarse grid takes a few seconds; the finer grids take longer and show more detail.</p>';
  }

  function onRun(event) {
    if (event === 'error') app.status(Run().error());
    else if (event === 'done') app.status('Flow simulation finished.');
    else if (event === 'cancelled') app.status('Flow simulation stopped; the result shows the state it reached.');
    if (!shown) return;
    if (event === 'progress') {
      const st = Run().state();
      const live = root.querySelector('[data-cfd-out="live"]');
      if (st.running && live) live.innerHTML = liveHtml(st.running);
      return;
    }
    update();
  }

  // host: the thermal section; the block fills its [data-th-out="cfd"] placeholder.
  function attach(host, hooks) {
    root = host.querySelector('[data-th-out="cfd"]');
    if (!root) return;
    app = hooks;
    cab = Wiring.cabinet;
    calc = Wiring.cabinetCalc.compute(cab);
    skeleton();
    root.addEventListener('change', onChange);
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches && e.target.matches('input[type="text"]')) e.target.blur();
    });
    Run().on(onRun);
  }

  // Called by the thermal view after it rendered; the section is visible then.
  function refresh() {
    shown = true;
    update();
  }

  function hide() {
    shown = false;
  }

  return { attach, refresh, hide };
})();
