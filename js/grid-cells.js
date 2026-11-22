window.Wiring = window.Wiring || {};

// Cell helpers of the data tables: escaping, the in-cell editors (text, decimal, list) and the
// small pieces of markup the tables share (sheet links, tick boxes, colour swatches).
Wiring.gridCells = (function () {
  'use strict';

  const U = Wiring.ui;
  const esc = U.esc;

  // Text and decimal editor: Enter or leaving the field applies, Esc cancels, an unchanged
  // text applies nothing. The value goes to the table as typed; the page parses it.
  function textEditor(edit) {
    return function (cell, onRendered, success, cancel) {
      const input = document.createElement('input');
      input.type = edit.type === 'url' ? 'url' : 'text';
      input.className = `grid-input${edit.type === 'decimal' ? ' grid-input-num' : ''}`;
      input.autocomplete = 'off';
      input.spellcheck = false;
      if (edit.type === 'decimal') input.inputMode = 'decimal';
      const raw = cell.getValue();
      const start = raw === null || raw === undefined ? '' : String(raw);
      input.value = start;
      const ph = edit.placeholder ? edit.placeholder(cell.getData()) : '';
      if (ph !== null && ph !== undefined && ph !== '') input.placeholder = String(ph);
      input.setAttribute('aria-label', edit.label || cell.getColumn().getDefinition().title || '');
      let done = false;
      const commit = () => {
        if (done) return;
        done = true;
        if (input.value === start) cancel();
        else success(input.value);
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          done = true;
          cancel();
        }
      });
      input.addEventListener('blur', commit);
      onRendered(() => {
        input.focus({ preventScroll: true });
        input.select();
      });
      return input;
    };
  }

  // { editor, editorParams } for a column edit spec: type 'text', 'url', 'decimal' or 'list'
  // (values: [{ value, label }] or a function of the row data; free: other values allowed,
  // with the column's values as suggestions).
  function editor(edit) {
    if (edit.type !== 'list') return { editor: textEditor(edit) };
    const params = {
      autocomplete: !!edit.free,
      freetext: !!edit.free,
      allowEmpty: !!edit.free,
      clearable: false,
      elementAttributes: { 'aria-label': edit.label || '' }
    };
    if (edit.free) {
      params.listOnEmpty = true;
      params.valuesLookup = 'all';
      params.sort = 'asc';
      params.emptyValue = '';
    } else {
      params.values = edit.values;
    }
    if (edit.item) params.itemFormatter = (label, value) => edit.item(value, label);
    return { editor: 'list', editorParams: params };
  }

  function sheetLink(id) {
    const route = Wiring.shellSections ? Wiring.shellSections.routeOfSheet(id) : `sheet-${id}`;
    return `<a class="sheet-ref" href="#${esc(route)}">/${esc(id)}</a>`;
  }

  // Tick box handled by the page's change listener (data-target="check").
  function tick(id, step, checked) {
    return `<label class="tick"><input type="checkbox" ${U.fieldAttrs('check', id, step.key)}${checked ? ' checked' : ''}>
      <span class="box" aria-hidden="true"></span><span class="sr">${esc(step.title)}</span></label>`;
  }

  // Link that opens the cabinet 3D view with a wire, core or cable shown (section-3d.js).
  function link3d(tag) {
    return `<a class="link-3d" href="#3d" data-wire3d="${esc(tag)}" title="Show ${esc(tag)} in the cabinet 3D view">3D</a>`;
  }

  function tickPrint(checked) {
    return `<span class="tick-print${checked ? ' is-on' : ''}" aria-label="${checked ? 'done' : 'open'}"></span>`;
  }

  function colorText(color, name) {
    return `${U.swatch(color)}<span>${esc(name || color)}</span>`;
  }

  // Long text cut to n lines; the full text is in the cell's hover title or its editor.
  function clamp(html, n) {
    return `<span class="clamp" style="-webkit-line-clamp:${n}">${html}</span>`;
  }

  function lines(list) {
    return list.filter((s) => s !== null && s !== undefined && s !== '').map((s) => `<span class="cell-line">${s}</span>`).join('');
  }

  return { esc, editor, sheetLink, link3d, tick, tickPrint, colorText, lines, clamp, swatch: U.swatch, pill: U.pill };
})();
