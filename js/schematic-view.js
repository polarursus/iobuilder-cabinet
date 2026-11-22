window.Wiring = window.Wiring || {};

// Puts a built schematic set (schematic.js) on the page: the stacked A4 sheets, the page index
// and the self-check panel. els: { pages, meta, jump, state, summary, check, details }.
Wiring.schematicView = (function () {
  'use strict';

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function list(title, items, cls) {
    if (!items.length) return '';
    return `<div class="sch-check-group ${cls}"><h3>${esc(title)} <span>${items.length}</span></h3><ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
  }

  // Problems that make the set incomplete; warnings are counted apart.
  function problemCount(check) {
    return check.errors.length + check.missing.length + check.devicesNotDrawn.length;
  }

  function renderCheck(els, check, source) {
    const problems = problemCount(check);
    const c = check.coverage;
    els.state.textContent = problems ? `${problems} to fix` : (check.warnings.length ? `${check.warnings.length} warnings` : 'complete');
    els.state.className = `sch-badge ${problems ? 'is-error' : check.warnings.length ? 'is-warn' : 'is-ok'}`;
    els.summary.textContent = `Placed from ${source}: ${c.wires} wires, ${c.cores} cable cores, ${c.bundles} bundle cables.`;
    els.check.innerHTML = [
      list('Conductor ends not placed on any page', check.missing, 'is-error'),
      list('Devices with conductors but no symbol', check.devicesNotDrawn, 'is-error'),
      list('Errors', check.errors, 'is-error'),
      list('Warnings', check.warnings, 'is-warn')
    ].join('') || '<p class="sch-check-ok">Every wire, cable core and cable of data.js appears in the drawing, and the page definitions match the data.</p>';
    if (problems) els.details.open = true;
  }

  function fillIndex(els, pages) {
    const keep = els.jump.value;
    els.jump.innerHTML = pages.map((p) => `<option value="sch-page-${p.number}">${p.number} \u00b7 ${esc(p.title)}</option>`).join('');
    if (keep && pages.some((p) => `sch-page-${p.number}` === keep)) els.jump.value = keep;
  }

  // result: Wiring.schematic.build() output; source names the data in the check summary.
  function render(els, result, meta, source) {
    els.meta.textContent = `${meta.drawingNo} \u00b7 rev. ${meta.revision} \u00b7 ${meta.date} \u00b7 ${meta.state} \u00b7 ${result.pages.length} pages`;
    els.pages.innerHTML = result.pages
      .map((p) => `<section class="sch-page" id="sch-page-${p.number}" aria-label="Page ${p.number}: ${esc(p.title)}">${p.svg}</section>`)
      .join('');
    fillIndex(els, result.pages);
    renderCheck(els, result.check, source || 'data.js');
  }

  function renderError(els, err) {
    els.pages.innerHTML = `<p class="sch-error">The schematic set could not be built: ${esc(err.message)}</p>`;
    els.state.textContent = 'not built';
    els.state.className = 'sch-badge is-error';
  }

  return { render, renderError, problemCount };
})();
