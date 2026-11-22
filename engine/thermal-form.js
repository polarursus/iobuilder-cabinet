window.Wiring = window.Wiring || {};

// Inputs of the thermal section: one fieldset per group of Wiring.thermalParams.FIELDS and the
// table of heat sources. Built once; update() fills in the values, the defaults (greyed
// placeholders), the overridden fields and which fields apply. read*() turn an edited input
// into the next saved settings, or an error text.
Wiring.thermalForm = (function () {
  'use strict';

  const P = () => Wiring.thermalParams;
  const esc = (s) => Wiring.ui.esc(s);
  const num = (v) => (v === null || v === undefined ? '' : String(Math.round(v * 1000) / 1000));
  const w1 = (v) => (Math.round(v * 10) / 10).toFixed(1);

  function fieldHtml(f) {
    const id = `th-f-${f.key}`;
    const hint = f.hint ? `<span class="th-hint">${esc(f.hint)}</span>` : '';
    if (f.type === 'bool') {
      return `<label class="th-check" data-th-row="${f.key}" for="${id}"><input id="${id}" type="checkbox" data-th-key="${f.key}"> ${esc(f.label)}</label>`;
    }
    const control = f.type === 'select'
      ? `<select id="${id}" data-th-key="${f.key}">${f.options.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('')}</select>`
      : `<span class="th-input"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-th-key="${f.key}">${f.unit ? `<span class="th-unit">${esc(f.unit)}</span>` : ''}</span>`;
    return `<label class="th-field" data-th-row="${f.key}" for="${id}"><span class="th-label">${esc(f.label)}</span>${control}${hint}</label>`;
  }

  function sourceRow(s) {
    const cell = (field, label) => `<td class="num"><input class="th-src-input" id="th-s-${s.id}-${field}" type="text" inputmode="decimal" autocomplete="off" data-th-src="${s.id}" data-th-field="${field}" aria-label="${esc(`${s.label}: ${label}`)}"></td>`;
    return `<tr data-th-src-row="${s.id}">
      <td class="tag">${esc(/^[A-Z]{2}\d/.test(s.ref) ? `-${s.ref}` : s.ref)}</td>
      <td>${esc(s.label)}${s.supply ? `<span class="th-sub-note">from -${esc(s.supply)}</span>` : ''}</td>
      ${cell('full', 'full load, W')}${cell('idle', 'idle, W')}${cell('load', 'load factor')}
      <td class="num" data-th-cell="w"></td>
      <td class="th-basis">${esc(s.note)}</td>
    </tr>`;
  }

  function build(host) {
    const fields = P().FIELDS;
    const groups = P().GROUPS.map((g) => {
      const list = fields.filter((f) => f.group === g.key);
      const note = g.note ? `<p class="th-group-note">${esc(g.note())}</p>` : '';
      const body = g.key === 'shade' ? `<div class="th-checks">${list.map(fieldHtml).join('')}</div>` : list.map(fieldHtml).join('');
      return `<fieldset class="th-group" data-th-group="${g.key}"><legend>${esc(g.title)}</legend>${note}${body}</fieldset>`;
    }).join('');
    const sources = P().SOURCES;
    const head = '<thead><tr><th scope="col">Device</th><th scope="col">Heat source</th><th scope="col">Full load W</th><th scope="col">Idle W</th><th scope="col">Load 0-1</th><th scope="col">Heat W</th><th scope="col">Basis</th></tr></thead>';
    const supplyRows = P().SUPPLIES.map((s) => `<tr class="th-computed"><td class="tag">-${esc(s.ref)}</td><td>${esc(s.label)}</td><td colspan="3" class="th-basis" data-th-cell="sup-${s.ref}"></td><td class="num" data-th-cell="sup-w-${s.ref}"></td><td class="th-basis">${esc(s.note)}</td></tr>`).join('');
    host.innerHTML = `<div class="th-groups">${groups}</div>
      <div class="table-wrap th-sources-wrap">
        <table class="grid compact th-sources">
          <caption>Heat sources. P = idle + (full − idle) × load. Empty fields use the default shown greyed.</caption>
          ${head}
          <tbody>
            <tr class="th-group-row"><th colspan="7" scope="rowgroup">Inside the enclosure</th></tr>
            ${sources.filter((s) => s.where === 'inside').map(sourceRow).join('')}
            ${supplyRows}
            <tr class="th-computed"><td class="tag">fans</td><td>Fan motors in the air stream</td><td colspan="3" class="th-basis">from Airflow and cooling</td><td class="num" data-th-cell="fan-w"></td><td class="th-basis">Running fans only</td></tr>
            <tr class="total"><td colspan="5">Heat inside the enclosure</td><td class="num" data-th-cell="total-w"></td><td></td></tr>
            <tr class="th-group-row"><th colspan="7" scope="rowgroup">Outside, fed from the supplies (only their supply loss stays inside)</th></tr>
            ${sources.filter((s) => s.where === 'outside').map(sourceRow).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function setInput(el, value, placeholder, overridden) {
    if (document.activeElement !== el) el.value = value;
    el.placeholder = placeholder;
    el.classList.toggle('is-override', overridden);
  }

  function update(host, saved, cab, cfg) {
    const states = P().fieldStates(saved, cab);
    const values = {};
    states.forEach((s) => { values[s.field.key] = s.value; });
    states.forEach(({ field: f, value, def, overridden }) => {
      const row = host.querySelector(`[data-th-row="${f.key}"]`);
      const el = host.querySelector(`[data-th-key="${f.key}"]`);
      if (!row || !el) return;
      row.hidden = !!(f.show && !f.show(values));
      if (f.type === 'select') {
        el.value = value;
        el.classList.toggle('is-override', overridden);
      } else if (f.type === 'bool') {
        el.checked = !!value;
      } else {
        setInput(el, overridden ? num(value) : '', def === null ? 'auto' : num(def), overridden);
      }
    });
    P().GROUPS.forEach((g) => {
      const box = host.querySelector(`[data-th-group="${g.key}"]`);
      if (box) box.hidden = ![...box.querySelectorAll('[data-th-row]')].some((r) => !r.hidden);
    });
    const s = P().normalize(saved);
    cfg.heat.sources.forEach((src) => {
      const row = host.querySelector(`[data-th-src-row="${src.id}"]`);
      if (!row) return;
      const base = P().SOURCES.find((x) => x.id === src.id);
      const e = s.sources[src.id] || {};
      ['full', 'idle', 'load'].forEach((k) => {
        const el = row.querySelector(`[data-th-field="${k}"]`);
        setInput(el, e[k] !== undefined ? num(e[k]) : '', num(base[k]), e[k] !== undefined);
      });
      row.querySelector('[data-th-cell="w"]').textContent = w1(src.w);
    });
    cfg.heat.supplies.forEach((sup) => {
      const info = host.querySelector(`[data-th-cell="sup-${sup.ref}"]`);
      if (info) info.textContent = `output ${w1(sup.out)} W, ${Math.round(sup.load * 100)} % of ${sup.rated} W`;
      const w = host.querySelector(`[data-th-cell="sup-w-${sup.ref}"]`);
      if (w) w.textContent = w1(sup.w);
    });
    host.querySelector('[data-th-cell="fan-w"]').textContent = w1(cfg.fanHeat);
    host.querySelector('[data-th-cell="total-w"]').textContent = w1(cfg.heat.inside + cfg.fanHeat);
  }

  function parse(raw, f) {
    const text = String(raw).trim();
    if (text === '') return { empty: true };
    let v = Wiring.ui.parseDecimal(text);
    if (f.step === 1 && Number.isFinite(v)) v = Math.round(v);
    const ok = Number.isFinite(v) && (f.min === undefined || v >= f.min) && (f.max === undefined || v <= f.max);
    return ok ? { value: v } : { error: `"${text}" is not valid for ${f.label.toLowerCase()} (${f.min} to ${f.max}${f.unit ? ` ${f.unit}` : ''}); the stored value is kept.` };
  }

  // Returns { next } (settings to save) or { error }.
  function readField(el, saved) {
    const f = P().FIELDS.find((x) => x.key === el.dataset.thKey);
    if (!f) return {};
    const s = P().normalize(saved);
    const values = Object.assign({}, s.values);
    if (f.type === 'select') values[f.key] = el.value;
    else if (f.type === 'bool') values[f.key] = el.checked;
    else {
      const p = parse(el.value, f);
      if (p.error) return { error: p.error };
      if (p.empty) delete values[f.key];
      else values[f.key] = p.value;
    }
    return { next: { values, sources: s.sources } };
  }

  function readSource(el, saved) {
    const id = el.dataset.thSrc;
    const field = el.dataset.thField;
    const src = P().SOURCES.find((x) => x.id === id);
    if (!src) return {};
    const limits = field === 'load' ? { label: 'a load factor', min: 0, max: 1.5 } : { label: 'a power in W', min: 0, max: 99999 };
    const p = parse(el.value, limits);
    if (p.error) return { error: p.error };
    const s = P().normalize(saved);
    const entry = Object.assign({}, s.sources[id]);
    if (p.empty) delete entry[field];
    else entry[field] = p.value;
    const sources = Object.assign({}, s.sources, { [id]: entry });
    if (!Object.keys(entry).length) delete sources[id];
    return { next: { values: s.values, sources } };
  }

  return { build, update, readField, readSource };
})();
