window.Wiring = window.Wiring || {};

// Schematic section: the A4 schematic set is built on the first visit, from data.js with the
// edits of this page applied (wire list, cable list, stock and bill of materials), and built
// again when those edits change. Printing from this section gives the A4 sheets only
// (css/schematic.css, named page "schematic").
Wiring.sectionSchematic = (function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const REBUILD_DELAY_MS = 300;

  let els = null;
  let edition = /(?:^|[?&])edition=customer(?:&|$)/.test(location.search) ? 'customer' : 'internal';
  let state = null;
  let signature = null;
  let dirty = true;
  let visible = false;
  let timer = null;

  // data.js with the wire and cable edits of the state, as model.js applies them.
  function liveData(s) {
    const data = Wiring.data;
    if (!s) return data;
    return Object.assign({}, data, {
      wires: data.wires.map((w) => Object.assign({}, w, s.wireEdits[w.id] || {})),
      cables: data.cables.map((c) => Object.assign({}, c, s.cableEdits[c.id] || {}))
    });
  }

  function badge(result) {
    const problems = Wiring.schematicView.problemCount(result.check);
    if (problems) Wiring.shell.setBadge('schematic', `${problems} to fix`, 'error', 'The self-check found problems');
    else Wiring.shell.setBadge('schematic', `${result.pages.length} p.`, '', `${result.pages.length} A4 pages`);
  }

  function build() {
    clearTimeout(timer);
    dirty = false;
    try {
      const result = Wiring.schematic.build({ data: liveData(state), state, edition });
      Wiring.schematicView.render(els, result, result.ctx.meta, state ? 'data.js and the edits on this page' : 'data.js');
      badge(result);
    } catch (err) {
      Wiring.schematicView.renderError(els, err);
      Wiring.shell.setBadge('schematic', 'error', 'error', err.message);
      console.error('Schematic set failed', err);
    }
  }

  function show() {
    visible = true;
    if (dirty) build();
  }

  function hide() {
    visible = false;
  }

  // The set reads data.js and these parts of the state only.
  function onData(info) {
    if (!info || !info.state) return;
    state = info.state;
    const s = state;
    const next = JSON.stringify([s.wireEdits, s.cableEdits, s.stock, s.bom]);
    if (next === signature) return;
    signature = next;
    dirty = true;
    if (visible) {
      clearTimeout(timer);
      timer = setTimeout(build, REBUILD_DELAY_MS);
    }
  }

  function jumpTo() {
    const el = $(els.jump.value);
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }

  function attach() {
    els = {
      pages: $('sch-pages'),
      meta: $('sch-meta'),
      jump: $('sch-jump'),
      state: $('sch-check-state'),
      summary: $('sch-check-summary'),
      check: $('sch-check'),
      details: $('sch-check-details')
    };
    els.jump.addEventListener('change', jumpTo);
    const customer = $('sch-customer');
    customer.checked = edition === 'customer';
    customer.addEventListener('change', () => {
      edition = customer.checked ? 'customer' : 'internal';
      dirty = true;
      if (visible) build();
    });
    $('sch-print').addEventListener('click', () => window.print());
    Wiring.shell.register('schematic', {
      show,
      hide,
      onData,
      // Page links: #sch-page-N, and #page-N of the former standalone schematic page.
      elementId: (id) => {
        const m = /^(?:sch-)?page-(\d+)$/.exec(id);
        return m ? `sch-page-${m[1]}` : null;
      },
      beforePrint: () => { if (dirty) build(); }
    });
  }

  return { attach, build, isDirty: () => dirty };
})();
