window.Wiring = window.Wiring || {};

// Multimeter check beside the 3D view: the aside shows the plan of meter-plan.js as a list to
// work through with a meter, one step at a time. The wire check measures every conductor end to
// end in two passes (from either end), the short check the pairs of nets that must not
// conduct. The step in hand is drawn in the view: its conductors kept drawn
// (cabinet3d-paths.js), the meter with its probes on the two points (cabinet3d-meter.js), and
// the view turned to them unless Follow is off. Results are ticked per step (OK or fault) and
// saved through store (state.meter: wire and short, by step key; a wire result keeps the
// connection it was measured on and lapses when the conductor is relinked). The mode, pass,
// step in hand and Follow are kept in this browser.
Wiring.cabinet3dMeasure = (function () {
  'use strict';

  const PREF = 'measure3d';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (Wiring.model ? Wiring.model.fmtNum(n) : String(n));
  const RESET_MS = 3000;

  function readPref() {
    const p = (Wiring.storage && Wiring.storage.getPref(PREF, null)) || {};
    return {
      mode: p.mode === 'short' ? 'short' : 'wire',
      pass: p.pass === 'ba' ? 'ba' : 'ab',
      at: p.at && typeof p.at === 'object' ? p.at : {},
      follow: p.follow !== false
    };
  }

  function conductorText(step) {
    const names = (Wiring.model && Wiring.model.COLOR_NAMES) || {};
    const noun = step.type === 'wire' ? `Wire ${step.tag}` : `Core ${step.core} of -${step.cable}`;
    const colour = step.color && step.color !== 'CORE' && step.color !== 'CABLE' ? names[step.color] || step.color : '';
    const size = Number(step.mm2) > 0 ? `${fmt(step.mm2)} mm²` : '';
    return { noun, detail: [colour, size].filter(Boolean).join(', '), fn: step.fn || '' };
  }

  // opts: { root, paths, toggles, frame (enclosure frame of the 3D layout), store: { get, save } }.
  // Returns { setActive(on), refresh(), active() }.
  function attach(stage, opts) {
    const root = opts.root;
    const button = root.querySelector('[data-measure]');
    const aside = root.querySelector('.c3d-parts');
    const box = root.querySelector('.c3d-measure');
    if (!button || !aside || !box || !opts.paths) {
      if (button) button.hidden = true;
      return { setActive() {}, refresh() {}, active: () => false };
    }
    const paths = opts.paths;
    const store = opts.store || { get: () => ({}), save() {} };
    let view = readPref();
    let plan = null;
    let meter = null;
    let active = false;
    let owned = [];
    let doorBefore = null;
    let resetArmed = 0;
    let scrollToCurrent = false;
    const byEnd = new Map();
    const byPin = new Map();

    const savePref = () => { if (Wiring.storage) Wiring.storage.setPref(PREF, view); };

    function exitOf(meta) {
      const e = Number(meta.exit) || 0;
      return meta.at.map((v, i) => v + meta.dir[i] * e);
    }

    // The plan needs the stubs: the points walk and the probes go where the conductors leave
    // their clamps.
    function ensurePlan() {
      if (plan) return plan;
      const positions = new Map();
      (stage.wireStubs || []).forEach((m) => {
        const meta = m.userData.meta;
        byEnd.set(`${meta.id}|${meta.end}`, m);
        if (!byPin.has(meta.end)) byPin.set(meta.end, []);
        byPin.get(meta.end).push(m);
        if (!positions.has(meta.end)) positions.set(meta.end, { pos: exitOf(meta), where: meta.where });
      });
      plan = Wiring.meterPlan.build({ data: Wiring.data, calc: Wiring.cabinetCalc.compute(Wiring.cabinet), positions });
      meter = Wiring.cabinet3dMeter.create(stage);
      return plan;
    }

    const passOf = (key) => plan.wire.passes.find((p) => p.key === key) || plan.wire.passes[0];
    const steps = () => (view.mode === 'wire' ? passOf(view.pass).steps : plan.shorts.steps);
    const listKey = () => (view.mode === 'wire' ? `wire:${view.pass}` : 'short');

    function saved() {
      const m = store.get() || {};
      return { wire: Object.assign({}, m.wire), short: Object.assign({}, m.short) };
    }

    function resultOf(step, all) {
      const bucket = step.pass ? all.wire : all.short;
      const r = bucket[step.key];
      if (!r || typeof r !== 'object') return null;
      if (step.pass && r.at !== step.at) return null;
      return r.r === 'ok' || r.r === 'bad' ? r.r : null;
    }

    function counts(list, all) {
      const c = { ok: 0, bad: 0, total: list.length };
      list.forEach((s) => {
        const r = resultOf(s, all);
        if (r) c[r] += 1;
      });
      return c;
    }

    function currentIndex() {
      const list = steps();
      const i = list.findIndex((s) => s.key === view.at[listKey()]);
      return i < 0 ? 0 : i;
    }

    /* The view */

    function probe(point, step, home) {
      const own = step.pass ? byEnd.get(`${step.id}|${point.ref}`) : (byPin.get(point.ref) || [])[0];
      if (own) return { at: exitOf(own.userData.meta), dir: own.userData.meta.dir, stub: own };
      // A far end outside the enclosure: where the route leaves it.
      if (home) {
        const far = paths.farAt(home);
        if (far) return { at: far, dir: [0, 0, 1], stub: null };
      }
      return null;
    }

    function release() {
      if (owned.length) paths.release(owned);
      owned = [];
    }

    function highlight(step) {
      release();
      if (!step) {
        if (meter) meter.hide();
        return;
      }
      let red;
      let black;
      let keepers;
      if (step.pass) {
        const homeStub = byEnd.get(`${step.id}|${step.home.ref}`) || null;
        const awayStub = byEnd.get(`${step.id}|${step.away.ref}`) || null;
        black = probe(step.home, step, awayStub);
        red = probe(step.away, step, homeStub);
        keepers = [homeStub || awayStub].filter(Boolean);
      } else {
        red = probe(step.a, step, null);
        black = probe(step.b, step, null);
        keepers = [].concat(byPin.get(step.a.ref) || [], byPin.get(step.b.ref) || []);
      }
      if (keepers.length) owned = paths.keep(keepers);
      if (!red || !black) {
        meter.hide();
        return;
      }
      const redPoint = step.pass ? step.away : step.a;
      const blackPoint = step.pass ? step.home : step.b;
      meter.show({
        red: Object.assign(red, { text: `red ${redPoint.name}` }),
        black: Object.assign(black, { text: `black ${blackPoint.name}` }),
        reading: step.pass ? 'beep' : 'open',
        frame: opts.frame,
        camera: stage.camera
      });
      if (view.follow) {
        const frameBox = meter.box();
        frameBox.expandByPoint(new THREE.Vector3().fromArray(red.at));
        frameBox.expandByPoint(new THREE.Vector3().fromArray(black.at));
        Wiring.cabinet3dStage.frameBox(stage, frameBox);
      }
    }

    /* The panel */

    function notesHtml(notes) {
      if (!notes.length) return '';
      const item = (n) => `<li class="mz-note mz-note-${esc(n.kind || 'load')}">${esc(n.text || n)}</li>`;
      return `<ul class="mz-notes">${notes.map(item).join('')}</ul>`;
    }

    function pointHtml(cls, title, point, net) {
      return `<div class="mz-probe ${cls}"><span class="mz-probe-dot" aria-hidden="true"></span>`
        + `<span class="mz-probe-role">${esc(title)}</span>`
        + `<span class="mz-probe-name">${esc(point.name)}</span>`
        + `${point.where ? `<span class="mz-probe-where">${esc(point.where)}</span>` : ''}`
        + `${net ? `<span class="mz-probe-net">${esc(net)}</span>` : ''}</div>`;
    }

    function wireCard(step, i, n, r) {
      const c = conductorText(step);
      const many = step.home.count > 1 ? `<p class="mz-count">${step.home.count} conductors land on this point: check that each sits in the clamp.</p>` : '';
      return `<p class="mz-kicker">Step ${i + 1} of ${n} · ${esc(passOf(view.pass).title)}</p>`
        + `<p class="mz-what"><span class="c3d-chip" style="background:${esc(stubFill(step))}"></span><b>${esc(c.noun)}</b>${c.detail ? ` · ${esc(c.detail)}` : ''}</p>`
        + `${c.fn ? `<p class="mz-fn">${esc(c.fn)}</p>` : ''}`
        + `<div class="mz-probes">${pointHtml('mz-black', 'Black, stays here', step.home)}${pointHtml('mz-red', 'Red', step.away)}</div>`
        + many
        + '<p class="mz-expect"><b>Good:</b> a beep, close to 0 Ω.</p>'
        + actions(r, 'OK', 'Fault', 'it beeps', 'no beep')
        + notesHtml(step.notes);
    }

    function shortCard(step, i, n, r) {
      const group = plan.shorts.groups.find((g) => g.key === step.group) || {};
      const condition = group.condition
        ? `<p class="mz-condition"><b>First:</b> ${esc(group.condition)} Undo it after the last check of this group.</p>` : '';
      return `<p class="mz-kicker">Check ${i + 1} of ${n} · ${esc(group.title || '')}</p>`
        + condition
        + `<p class="mz-fn">${esc(step.reason)}</p>`
        + `<div class="mz-probes">${pointHtml('mz-red', 'Red', step.a, step.netA)}${pointHtml('mz-black', 'Black', step.b, step.netB)}</div>`
        + '<p class="mz-expect"><b>Good:</b> no beep, the display shows OL.</p>'
        + actions(r, 'No short', 'Short', 'no beep', 'it beeps')
        + notesHtml(step.notes);
    }

    function stubFill(step) {
      const stub = byEnd.get(`${step.id}|${step.home.ref}`) || byEnd.get(`${step.id}|${step.away.ref}`);
      return stub ? stub.userData.meta.fill : 'transparent';
    }

    function actions(r, okText, badText, okHint, badHint) {
      return '<div class="mz-actions">'
        + `<button type="button" class="mz-ok" data-mz-mark="ok" aria-pressed="${r === 'ok'}" title="${esc(okHint)}">${esc(okText)}</button>`
        + `<button type="button" class="mz-bad" data-mz-mark="bad" aria-pressed="${r === 'bad'}" title="${esc(badHint)}">${esc(badText)}</button>`
        + '</div>'
        + '<div class="mz-nav">'
        + '<button type="button" data-mz-step="-1">Back</button>'
        + '<button type="button" data-mz-step="1">Next</button>'
        + '<button type="button" data-mz-step="todo" title="The next step without a result">Next open</button>'
        + `<label class="mz-follow" for="mz-follow"><input id="mz-follow" type="checkbox" data-mz-follow${view.follow ? ' checked' : ''}> Follow</label>`
        + '</div>';
    }

    function markBox(r) {
      return `<span class="mz-mark${r ? ` mz-mark-${r}` : ''}" aria-label="${r === 'ok' ? 'good' : r === 'bad' ? 'fault' : 'open'}">${r === 'bad' ? '×' : ''}</span>`;
    }

    function rowHtml(step, index, current, all) {
      const r = resultOf(step, all);
      const text = step.pass
        ? `<span class="mz-row-main">${esc(step.tag)}</span><span class="mz-row-sub">to ${esc(step.away.name)}</span>`
        : `<span class="mz-row-main">${esc(step.a.name)} / ${esc(step.b.name)}</span>`;
      return `<li><button type="button" class="mz-row${index === current ? ' is-current' : ''}" data-mz-go="${index}"${index === current ? ' aria-current="step"' : ''}>${markBox(r)}${text}</button></li>`;
    }

    function listHtml(list, current, all) {
      const out = [];
      let group = null;
      list.forEach((step, i) => {
        const key = step.pass ? step.home.node : step.group;
        if (key !== group) {
          if (group !== null) out.push('</ul></li>');
          group = key;
          let head;
          if (step.pass) {
            head = `<span>${esc(step.home.name)}</span>${step.home.where ? `<small>${esc(step.home.where)}</small>` : ''}`;
          } else {
            const g = plan.shorts.groups.find((x) => x.key === step.group) || {};
            head = `<span>${esc(g.title || '')}</span>${g.hint ? `<small>${esc(g.hint)}</small>` : ''}`;
          }
          out.push(`<li class="mz-group"><p class="mz-group-head">${head}</p><ul>`);
        }
        out.push(rowHtml(step, i, current, all));
      });
      if (group !== null) out.push('</ul></li>');
      return `<ol class="mz-list">${out.join('')}</ol>`;
    }

    function progressHtml(c) {
      const pct = (n) => (c.total ? (100 * n) / c.total : 0);
      const open = c.total - c.ok - c.bad;
      return `<div class="mz-progress"><div class="mz-bar" role="img" aria-label="${c.ok} good, ${c.bad} faults, ${open} open">`
        + `<span class="mz-bar-ok" style="width:${pct(c.ok)}%"></span><span class="mz-bar-bad" style="width:${pct(c.bad)}%"></span></div>`
        + `<p>${c.ok} of ${c.total} good${c.bad ? `, <b class="mz-bad-count">${c.bad} ${c.bad === 1 ? 'fault' : 'faults'}</b>` : ''}, ${open} open</p></div>`;
    }

    function headHtml(all) {
      const tab = (mode, text) => `<button type="button" role="tab" data-mz-mode="${mode}" aria-selected="${view.mode === mode}">${text}</button>`;
      let passes = '';
      if (view.mode === 'wire') {
        passes = `<div class="mz-passes" role="group" aria-label="Pass">${plan.wire.passes.map((p) => {
          const c = counts(p.steps, all);
          return `<button type="button" data-mz-pass="${p.key}" aria-pressed="${view.pass === p.key}"><b>${esc(p.title)}</b> <span>${esc(p.sub)}</span> <span class="mz-pass-count">${c.ok + c.bad}/${c.total}</span></button>`;
        }).join('')}</div>`;
      }
      const anything = Object.keys(all.wire).length || Object.keys(all.short).length;
      const condition = `<details class="mz-cond"${anything ? '' : ' open'}><summary>Before you start</summary><ol>${plan.condition.map((t) => `<li>${esc(t)}</li>`).join('')}<li>Do the wire check first: the short check counts on the conductors being right.</li></ol></details>`;
      return `<div class="mz-tabs" role="tablist" aria-label="Check">${tab('wire', 'Wire check')}${tab('short', 'Short check')}</div>${passes}${condition}`;
    }

    function footHtml() {
      const skipped = view.mode === 'wire' && plan.wire.skipped.length
        ? `<p class="mz-skipped">Not measured end to end: ${plan.wire.skipped.map((s) => esc(s.tag)).join(', ')}. ${esc([...new Set(plan.wire.skipped.map((s) => s.why.split(': ').slice(1).join(': ')))].join('; '))}; the function test at first power-on covers them.</p>`
        : '';
      return `<div class="mz-foot"><button type="button" data-mz-reset${resetArmed ? ' class="armed"' : ''}>${resetArmed ? 'Sure? Click again' : 'Clear this list'}</button></div>${skipped}`;
    }

    function render() {
      if (!active) return;
      const list = steps();
      const all = saved();
      const i = currentIndex();
      const step = list[i];
      const oldList = box.querySelector('.mz-list-wrap');
      const scroll = oldList && box.dataset.list === listKey() ? oldList.scrollTop : 0;
      box.dataset.list = listKey();
      const card = !step ? '<p class="mz-empty">Nothing to measure.</p>'
        : step.pass ? wireCard(step, i, list.length, resultOf(step, all)) : shortCard(step, i, list.length, resultOf(step, all));
      box.innerHTML = `<div class="mz-head">${headHtml(all)}${progressHtml(counts(list, all))}</div>`
        + `<div class="mz-card" aria-live="polite">${card}</div>`
        + `<div class="mz-list-wrap">${listHtml(list, i, all)}${footHtml()}</div>`;
      const wrap = box.querySelector('.mz-list-wrap');
      wrap.scrollTop = scroll;
      if (scrollToCurrent) {
        scrollToCurrent = false;
        const row = wrap.querySelector('.mz-row.is-current');
        if (row) reveal(wrap, row);
      }
    }

    // Scrolls the list only, not the page, so the row in hand shows below the sticky head.
    function reveal(wrap, row) {
      const r = row.getBoundingClientRect();
      const w = wrap.getBoundingClientRect();
      const head = wrap.querySelector('.mz-group-head');
      const top = w.top + (head ? head.offsetHeight : 0);
      if (r.top < top) wrap.scrollTop -= top - r.top;
      else if (r.bottom > w.bottom) wrap.scrollTop += r.bottom - w.bottom;
    }

    function go(index) {
      const list = steps();
      if (!list.length) return;
      const i = Math.max(0, Math.min(list.length - 1, index));
      view.at[listKey()] = list[i].key;
      savePref();
      scrollToCurrent = true;
      render();
      highlight(list[i]);
    }

    function nextOpen(from) {
      const list = steps();
      const all = saved();
      for (let k = 1; k <= list.length; k++) {
        const j = (from + k) % list.length;
        if (!resultOf(list[j], all)) return j;
      }
      return -1;
    }

    function mark(r) {
      const list = steps();
      const i = currentIndex();
      const step = list[i];
      if (!step) return;
      const all = saved();
      const bucket = step.pass ? all.wire : all.short;
      if (resultOf(step, all) === r) delete bucket[step.key];
      else bucket[step.key] = step.pass ? { r, at: step.at } : { r };
      store.save(all);
      // A good result moves on to the next open step; a fault stays for a note or a retry.
      if (bucket[step.key] && r === 'ok') {
        const j = nextOpen(i);
        if (j >= 0 && j > i) {
          go(j);
          return;
        }
      }
      render();
    }

    function reset() {
      const all = saved();
      const bucket = view.mode === 'wire' ? all.wire : all.short;
      steps().forEach((s) => { delete bucket[s.key]; });
      store.save(all);
      render();
    }

    function onClick(e) {
      const t = e.target.closest('button, input');
      if (!t || !box.contains(t)) return;
      const d = t.dataset;
      if (d.mzMode) {
        view.mode = d.mzMode;
        savePref();
        go(currentIndex());
      } else if (d.mzPass) {
        view.pass = d.mzPass;
        savePref();
        go(currentIndex());
      } else if (d.mzMark) {
        mark(d.mzMark);
      } else if (d.mzStep === 'todo') {
        const j = nextOpen(currentIndex());
        if (j >= 0) go(j);
      } else if (d.mzStep) {
        go(currentIndex() + Number(d.mzStep));
      } else if (d.mzGo !== undefined) {
        go(Number(d.mzGo));
      } else if (d.mzReset !== undefined) {
        if (resetArmed) {
          clearTimeout(resetArmed);
          resetArmed = 0;
          reset();
        } else {
          resetArmed = setTimeout(() => {
            resetArmed = 0;
            render();
          }, RESET_MS);
          render();
        }
      }
    }

    function onChange(e) {
      if (!e.target.matches('[data-mz-follow]')) return;
      view.follow = e.target.checked;
      savePref();
      if (view.follow) highlight(steps()[currentIndex()]);
    }

    // The aside switches to the list; the door goes while measuring (the probes reach in),
    // every wire shows and a wire search ends.
    function setActive(on) {
      if (on === active) return;
      active = on;
      button.setAttribute('aria-pressed', String(on));
      aside.classList.toggle('is-measuring', on);
      box.hidden = !on;
      if (on) {
        ensurePlan();
        if (stage.clearWireFind) stage.clearWireFind();
        if (opts.toggles.state.scope !== 'all') {
          const all = root.querySelector('[data-scope="all"]');
          if (all) all.click();
        }
        if (!opts.toggles.state.wires) opts.toggles.set('wires', true);
        doorBefore = opts.toggles.state.door;
        if (doorBefore) opts.toggles.set('door', false);
        go(currentIndex());
      } else {
        release();
        if (meter) meter.hide();
        if (doorBefore && !opts.toggles.state.door) opts.toggles.set('door', true);
        doorBefore = null;
        box.innerHTML = '';
      }
    }

    button.addEventListener('click', () => setActive(!active));
    box.addEventListener('click', onClick);
    box.addEventListener('change', onChange);

    return { setActive, refresh: render, active: () => active };
  }

  return { attach };
})();
