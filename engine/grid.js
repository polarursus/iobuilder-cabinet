window.Wiring = window.Wiring || {};

// Data tables of the list sections, on Tabulator (vendor/tabulator-6.4.0). A table is built the
// first time its section is shown (a hidden table cannot lay out its columns) and is fed plain
// row objects through setRows(): rows whose content changed are updated in place, the cell
// being edited is never redrawn, and filters, sorting and grouping are applied again only on
// request (reapply), so an edit never moves the row away under the pointer. Column widths,
// sorting, the search text, toolbar filters and folded groups are per-viewer preferences.
//
// Rows hold plain values, plus _group (group key) and _rank (group order) in a grouped table;
// the grid adds _i, the position in the array given to setRows, which is the default order.
// A cell edit is sent as a bubbling 'grid-edit' event from the table element with detail
// { target, id, field, value, restore() }: value as typed, restore() puts the old value back.
Wiring.grid = (function () {
  'use strict';

  const C = () => Wiring.gridCells;
  const V = () => Wiring.gridView;
  const Bar = () => Wiring.gridBar;
  const grids = new Map();

  function signature(row) {
    return JSON.stringify(row);
  }

  // ---- columns -----------------------------------------------------------------------------

  function cellRenderer(g, col) {
    return (cell) => {
      const data = cell.getData();
      const el = cell.getElement();
      if (col.cellClass) {
        (el._gridCls || []).forEach((c) => el.classList.remove(c));
        const add = col.cellClass(data).filter(Boolean);
        add.forEach((c) => el.classList.add(c));
        el._gridCls = add;
      }
      if (col.cellTitle) {
        const t = col.cellTitle(data);
        if (t) el.title = t;
        else el.removeAttribute('title');
      }
      const value = cell.getValue();
      if (col.format) return col.format(value, data, cell);
      return C().esc(value);
    };
  }

  // Phone widths: only narrow columns stay frozen and no column asks for more than a third
  // of the screen, so the table scrolls sideways with room to read.
  const NARROW_QUERY = '(max-width: 640px)';
  const NARROW_FROZEN_MAX = 110;
  const NARROW_MIN_WIDTH = 150;

  function isNarrow() {
    return typeof window.matchMedia === 'function' && window.matchMedia(NARROW_QUERY).matches;
  }

  function columnDef(g, col) {
    const sortable = col.sortable !== false && !!col.field;
    const def = {
      title: col.title,
      field: col.field,
      headerSort: sortable,
      formatter: col.formatter || cellRenderer(g, col),
      resizable: col.resizable !== false
    };
    if (sortable) def.sorter = V().sorterFor(col.sortValue);
    if (col.formatterParams) def.formatterParams = col.formatterParams;
    if (col.vertAlign) def.vertAlign = col.vertAlign;
    if (col.print) def.formatterHtmlOutput = (cell) => col.print(cell.getValue(), cell.getData());
    if (col.htmlOutput === false) def.htmlOutput = false;
    if (col.titleFormatter) def.titleFormatter = col.titleFormatter;
    if (col.width) def.width = col.width;
    if (g.view.widths[col.field]) def.width = g.view.widths[col.field];
    if (col.minWidth) def.minWidth = g.narrow ? Math.min(col.minWidth, NARROW_MIN_WIDTH) : col.minWidth;
    if (col.maxWidth) def.maxWidth = col.maxWidth;
    if (col.grow) def.widthGrow = col.grow;
    if (col.align) {
      def.hozAlign = col.align;
      def.headerHozAlign = col.align;
    }
    if (col.cls) def.cssClass = col.cls;
    if (col.bottomCalc) def.bottomCalc = col.bottomCalc;
    if (col.bottomCalcFormatter) def.bottomCalcFormatter = col.bottomCalcFormatter;
    if (col.frozen && !(g.narrow && (col.width || col.minWidth || 0) > NARROW_FROZEN_MAX)) def.frozen = true;
    if (col.tooltip) def.headerTooltip = col.tooltip;
    if (col.headerWrap) def.headerWordWrap = true;
    if (col.variableHeight) def.variableHeight = true;
    if (col.edit) {
      Object.assign(def, C().editor(col.edit));
      if (col.edit.when) def.editable = (cell) => !!col.edit.when(cell.getData());
    }
    return Object.assign(def, col.tabulator || {});
  }

  // ---- rows --------------------------------------------------------------------------------

  function applyRow(g, row) {
    const el = row.getElement();
    if (!el || !g.def.rowAttrs) return;
    const a = g.def.rowAttrs(row.getData()) || {};
    if (a.id) el.id = a.id;
    else el.removeAttribute('id');
    if (a.link) el.dataset.link = a.link;
    else delete el.dataset.link;
    (el._gridCls || []).forEach((c) => el.classList.remove(c));
    const add = (a.cls || []).filter(Boolean);
    add.forEach((c) => el.classList.add(c));
    el._gridCls = add;
  }

  function editingCellEl(g) {
    return g.table ? g.table.element.querySelector('.tabulator-cell.tabulator-editing') : null;
  }

  // Redraws the cells of a row that update() left alone (their own value did not change, but
  // their text can depend on other fields), never the cell being edited.
  function refreshRow(g, row, oldValues) {
    row.getCells().forEach((cell) => {
      const field = cell.getField();
      if (!field || cell.getElement().classList.contains('tabulator-editing')) return;
      if (oldValues[field] !== cell.getValue()) return;
      cell.setValue(cell.getValue());
    });
    applyRow(g, row);
    if (row.getElement() && row.getElement().offsetParent !== null) row.normalizeHeight();
  }

  function activeFocusId(g) {
    const el = document.activeElement;
    return el && el.id && g.table && g.table.element.contains(el) ? el.id : null;
  }

  function restoreFocus(id) {
    if (!id || (document.activeElement && document.activeElement.id === id)) return;
    const el = document.getElementById(id);
    if (el) el.focus({ preventScroll: true });
  }

  function orderedRows(g) {
    return g.rows.slice();
  }

  function sortChanged(g, before, after) {
    const sorters = g.table.getSorters();
    return sorters.some((s) => {
      const col = g.cols.get(s.field);
      const valueOf = col && col.sortValue ? col.sortValue : (d) => d[s.field];
      return valueOf(before) !== valueOf(after);
    });
  }

  function setStale(g, on) {
    if (g.stale === on) return;
    g.stale = on;
    if (g.els.reapply) g.els.reapply.hidden = !on;
    if (g.def.onStale) g.def.onStale(on);
  }

  // Brings the built, visible table in line with g.rows.
  function apply(g, force) {
    const reorder = force || takeReorder(g);
    g.dirty = false;
    const key = g.index;
    const editEl = editingCellEl(g);
    const current = g.table.getRows();
    const ids = new Set(current.map((r) => r.getIndex()));
    const same = !reorder && ids.size === g.rows.length && g.rows.every((r) => ids.has(r[key]));
    const focusId = activeFocusId(g);
    if (!same) {
      if (editEl) {
        g.pending = true;
        g.reorder = g.reorder || reorder;
        return;
      }
      g.pending = false;
      g.sigs = new Map(g.rows.map((r) => [r[key], signature(r)]));
      g.table.replaceData(orderedRows(g));
      setStale(g, false);
      restoreFocus(focusId);
      return;
    }
    const editRow = editEl ? editEl.closest('.tabulator-row') : null;
    let stale = g.stale;
    let pending = false;
    let changed = false;
    g.rows.forEach((r) => {
      const sig = signature(r);
      if (g.sigs.get(r[key]) === sig) return;
      const row = g.table.getRow(r[key]);
      if (!row) return;
      if (editRow && row.getElement() === editRow) {
        pending = true;
        return;
      }
      const before = row.getData();
      const oldValues = Object.assign({}, before);
      const wasActive = g.active.has(r[key]);
      if (wasActive !== V().rowPasses(g, r) || before._group !== r._group || sortChanged(g, before, r)) stale = true;
      row.update(r);
      refreshRow(g, row, oldValues);
      g.sigs.set(r[key], sig);
      changed = true;
    });
    if (changed) refreshGroupHeaders(g);
    g.pending = pending;
    setStale(g, stale);
    restoreFocus(focusId);
  }

  // Group titles carry counts and sums of their rows: redrawn in place after row updates.
  function refreshGroupHeaders(g) {
    if (!g.def.groupBy || !g.table.options.groupBy) return;
    g.table.getGroups().forEach((group) => {
      const el = group.getElement();
      const head = el && el.querySelector('.grp-head');
      if (!head) return;
      const rows = group.getRows();
      head.innerHTML = g.def.groupHeader(group.getKey(), rows.length, rows.map((r) => r.getData()), group);
    });
  }

  function flushPending(g) {
    if (!g.pending || !g.built || !isShown(g) || editingCellEl(g)) return;
    apply(g, false);
  }

  function isShown(g) {
    return !!g.section && !g.section.hidden && !g.host.closest('[hidden]');
  }

  // ---- edits -------------------------------------------------------------------------------

  function onCellEdited(g, cell) {
    const col = g.cols.get(cell.getField());
    if (!col || !col.edit) return;
    const data = cell.getRow().getData();
    const detail = {
      target: col.edit.target || g.def.editTarget,
      id: data[g.def.editId || g.index],
      field: col.edit.field || col.field,
      value: cell.getValue(),
      restore: () => cell.restoreOldValue()
    };
    g.table.element.dispatchEvent(new CustomEvent('grid-edit', { bubbles: true, detail }));
    setTimeout(() => flushPending(g), 0);
  }

  // ---- build -------------------------------------------------------------------------------

  // Sortable headers take the keyboard focus; Enter or Space sorts like a click.
  function keyboardHeaders(g) {
    g.table.getColumns().forEach((col) => {
      const el = col.getElement();
      if (!el.classList.contains('tabulator-sortable')) return;
      el.tabIndex = 0;
      el.addEventListener('keydown', (e) => {
        if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        el.click();
      });
    });
  }

  // Enter or F2 on a focused cell opens its editor; after Enter or Esc in an editor the cell
  // keeps the focus, so the table can be worked from the keyboard.
  function onKeyDown(g, e) {
    const cellEl = e.target.closest && e.target.closest('.tabulator-cell');
    if (!cellEl) return;
    if (cellEl.classList.contains('tabulator-editing')) {
      if (e.key === 'Enter' || e.key === 'Escape') {
        setTimeout(() => {
          const a = document.activeElement;
          if ((!a || a === document.body) && cellEl.isConnected) cellEl.focus({ preventScroll: true });
        }, 0);
      }
      return;
    }
    if (e.target !== cellEl || (e.key !== 'Enter' && e.key !== 'F2') || !cellEl.classList.contains('tabulator-editable')) return;
    const rowEl = cellEl.closest('.tabulator-row');
    const row = g.table.getRows().find((r) => r.getElement() === rowEl);
    const cell = row && row.getCell(cellEl.getAttribute('tabulator-field'));
    if (!cell) return;
    e.preventDefault();
    cell.edit();
  }

  function build(g) {
    const def = g.def;
    if (typeof window.Tabulator !== 'function') {
      const msg = document.createElement('p');
      msg.className = 'paper-error grid-missing';
      msg.textContent = 'The table engine (vendor/tabulator-6.4.0/tabulator.min.js) did not load, so this table cannot be shown. Start ./wiring.sh once to fetch it; the drawing and the other sections still work.';
      g.host.appendChild(msg);
      g.table = { missing: true };
      g.resolveReady();
      return;
    }
    const el = document.createElement('div');
    el.className = `grid-table${def.className ? ` ${def.className}` : ''}`;
    el.setAttribute('aria-label', def.label || g.name);
    g.host.appendChild(el);
    g.sigs = new Map(g.rows.map((r) => [r[g.index], signature(r)]));
    g.reorder = false;
    g.narrow = isNarrow();
    const opts = {
      data: orderedRows(g),
      index: g.index,
      columns: def.columns.map((c) => columnDef(g, c)),
      layout: def.layout || 'fitColumns',
      renderVertical: 'basic',
      renderHorizontal: 'basic',
      placeholder: def.placeholder || 'No rows match the filters.',
      headerSortElement: '<span class="grid-sort" aria-hidden="true"></span>',
      columnDefaults: { headerSortTristate: true, headerWordWrap: true, minWidth: 40 },
      rowFormatter: (row) => applyRow(g, row),
      // The HTML copy for printing must not run the row formatter: Tabulator 6.4 would point
      // the live row's getElement() at the copied row for good.
      rowFormatterHtmlOutput: false,
      initialSort: g.view.sort.map((s) => ({ column: s.field, dir: s.dir })),
      initialFilter: [{ field: (data) => V().rowPasses(g, data) }],
      selectableRows: def.selectable ? 'highlight' : false,
      editTriggerEvent: 'click'
    };
    if (def.maxHeight) opts.maxHeight = def.maxHeight;
    if (def.groupBy) {
      const grouped = typeof def.groupBy === 'function' ? def.groupBy() : true;
      opts.groupBy = grouped ? (data) => data._group : false;
      opts.groupHeader = (value, count, data, group) => `<span class="grp-head">${def.groupHeader(value, count, data, group)}</span>`;
      opts.groupHeaderHtmlOutput = (value, count, data, group) => def.groupHeader(value, count, data, group);
      opts.groupStartOpen = (value) => !g.view.closed.includes(String(value));
      opts.groupToggleElement = 'arrow';
    }
    if (def.columnCalcs) opts.columnCalcs = def.columnCalcs;
    const table = new Tabulator(el, opts);
    g.table = table;
    table.on('tableBuilt', () => {
      g.built = true;
      // Tabulator gives every table body the same id; each table gets its own.
      const body = el.querySelector('[id="tabulator-table-body"]');
      if (body) {
        body.id = `grid-${g.name}-rows`;
        el.setAttribute('aria-owns', body.id);
      }
      keyboardHeaders(g);
      Bar().updateFold(g);
      g.resolveReady();
      if (g.dirty || g.pending) apply(g, false);
    });
    table.on('dataFiltered', (filters, rows) => {
      g.active = new Set(rows.map((r) => r.getIndex()));
      Bar().updateCount(g);
      if (def.onFiltered) def.onFiltered(rows.map((r) => r.getData()));
    });
    table.on('dataSorted', (sorters) => {
      const next = sorters.map((s) => ({ field: s.field, dir: s.dir })).slice(0, 1);
      if (JSON.stringify(next) === JSON.stringify(g.view.sort)) return;
      g.view.sort = next;
      V().saveView(g);
    });
    table.on('columnResized', (col) => {
      g.view.widths[col.getField()] = Math.round(col.getWidth());
      V().saveView(g);
    });
    table.on('groupVisibilityChanged', (group, visible) => {
      const key = String(group.getKey());
      g.view.closed = g.view.closed.filter((k) => k !== key).concat(visible ? [] : [key]);
      V().saveView(g);
      Bar().updateFold(g);
    });
    table.on('dataGrouped', () => setTimeout(() => Bar().updateFold(g), 0));
    table.on('cellEdited', (cell) => onCellEdited(g, cell));
    table.on('cellEditCancelled', () => setTimeout(() => flushPending(g), 0));
    if (def.selectable) table.on('rowSelectionChanged', (data) => def.onSelect(data));
    el.addEventListener('focusout', () => setTimeout(() => flushPending(g), 0), true);
    el.addEventListener('keydown', (e) => onKeyDown(g, e), true);
    // A link in a cell opens as a link; the cell under it does not start an edit.
    el.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('.tabulator-cell a[href]')) e.stopPropagation();
    }, true);
  }

  // ---- print -------------------------------------------------------------------------------

  // A filtered table prints the filters above it, so the paper says which rows it holds.
  function filterNote(g) {
    if (!V().isFiltered(g)) return '';
    const esc = C().esc;
    const parts = (g.def.filters || []).map((f) => {
      const value = g.view.filters[f.key];
      const option = value ? f.options.find((o) => o.value === value) : null;
      return option ? `${esc(f.label)}: <b>${esc(option.label)}</b>` : '';
    }).filter(Boolean);
    if (g.view.search) parts.push(`search: <b>${esc(g.view.search)}</b>`);
    return `<p class="grid-print-filter">${parts.join(' · ')}${parts.length ? ' · ' : ''}${g.active.size} of ${g.rows.length} rows</p>`;
  }

  // The whole table prints as a plain HTML table (every row the filters let through, folded
  // groups folded), so the page can break it and the browser fits the columns to the paper.
  function beforePrint(g) {
    if (!g.table || !g.built || !isShown(g)) return;
    afterPrint(g);
    const holder = document.createElement('div');
    holder.className = 'grid-print';
    holder.innerHTML = filterNote(g) + g.table.getHtml('active', false, { columnGroups: false, rowGroups: true, columnCalcs: true });
    g.table.element.parentNode.insertBefore(holder, g.table.element);
    g.printEl = holder;
  }

  function afterPrint(g) {
    if (g.printEl && g.printEl.parentNode) g.printEl.parentNode.removeChild(g.printEl);
    g.printEl = null;
  }

  // ---- public ------------------------------------------------------------------------------

  // def: { host, label, index, columns, rowAttrs(data), groupBy, groupHeader(value, count,
  // data), toolbar: { placeholder } or false, filters: [{ key, label, options, test, dynamic }],
  // groupings: { label, options, onChange(value) } (the owner regroups the rows),
  // filter(data), isFiltered(), searchText(data), editTarget, editId, maxHeight, layout,
  // className, placeholder, selectable, onSelect(data), onFiltered(data), onStale(on),
  // onClear(), columnCalcs }. Column: { field, title, width, minWidth, grow, align, cls,
  // format(value, data, cell), print(value, data), cellClass(data), cellTitle(data),
  // sortable, sortValue(data), frozen, tooltip, edit: { type, values, label, when(data),
  // target, field, placeholder(data) } }.
  function create(name, def) {
    const g = {
      name,
      def,
      index: def.index || 'id',
      host: def.host,
      section: def.host.closest('[data-section]'),
      cols: new Map(def.columns.filter((c) => c.field).map((c) => [c.field, c])),
      rows: [],
      sigs: new Map(),
      active: new Set(),
      table: null,
      built: false,
      dirty: false,
      pending: false,
      stale: false,
      els: {},
      printEl: null
    };
    g.ready = new Promise((resolve) => { g.resolveReady = resolve; });
    g.view = V().loadView(g);
    grids.set(name, g);
    if (def.toolbar) Bar().build(g, { reapply });
    return handle(g);
  }

  function setRows(g, rows, opts) {
    rows.forEach((r, i) => { r._i = i; });
    g.rows = rows;
    if (opts && opts.reorder) g.reorder = true;
    if (!g.table) {
      g.active = new Set(rows.filter((r) => V().rowPasses(g, r)).map((r) => r[g.index]));
      Bar().updateCount(g);
      return;
    }
    if (!g.built || !isShown(g)) {
      g.dirty = true;
      return;
    }
    apply(g, false);
  }

  function takeReorder(g) {
    const r = !!g.reorder;
    g.reorder = false;
    return r;
  }

  function reapply(g) {
    if (!g.table || !g.built) return;
    g.sigs = new Map(g.rows.map((r) => [r[g.index], signature(r)]));
    g.pending = false;
    g.table.replaceData(orderedRows(g));
    setStale(g, false);
  }

  function show(g) {
    if (!g.table) {
      build(g);
      return;
    }
    if (g.built && (g.dirty || g.pending)) apply(g, false);
  }

  // Opens the row for reveal: drops the filters only if they hide it and unfolds its group.
  // Resolves with the row element, or null.
  function prepareReveal(g, id) {
    return g.ready.then(() => {
      if (!g.built) return null;
      const row = g.table.getRow(id);
      if (!row) return null;
      if (!g.active.has(row.getIndex())) {
        Bar().clearFilters(g);
        if (g.def.onRevealHidden) g.def.onRevealHidden(row.getData());
      }
      const group = row.getGroup && row.getGroup();
      if (group && !group.isVisible()) group.show();
      return row.getElement();
    });
  }

  function handle(g) {
    return {
      name: g.name,
      setRows: (rows, opts) => setRows(g, rows, opts),
      rows: () => g.rows,
      has: (id) => g.rows.some((r) => String(r[g.index]) === String(id)),
      table: () => (g.built ? g.table : null),
      ready: () => g.ready,
      refreshFilter: () => {
        if (g.table && g.built) g.table.refreshFilter();
        else setRows(g, g.rows);
      },
      // Rows in the order shown, filtered, folded groups included.
      activeData: () => (g.table && g.built
        ? g.table.getRows('active').map((r) => r.getData())
        : g.rows.filter((r) => V().rowPasses(g, r))),
      reapply: () => reapply(g),
      setAllGroups: (open) => Bar().setAllGroups(g, open),
      groupsState: () => {
        const groups = g.table && g.built ? g.table.getGroups() : [];
        return { count: groups.length, allClosed: groups.length > 0 && groups.every((gr) => !gr.isVisible()) };
      },
      setGrouping: (on) => {
        if (!g.table || !g.built) return;
        g.table.setGroupBy(on ? (data) => data._group : false);
      },
      clearSelection: () => { if (g.table && g.built) g.table.deselectRow(); },
      isStale: () => g.stale,
      reveal: (id) => prepareReveal(g, id),
      setFilterOptions: (key, options) => Bar().setFilterOptions(g, key, options),
      grouping: () => g.view.grouping,
      view: () => g.view
    };
  }

  function inSection(sectionId) {
    return [...grids.values()].filter((g) => g.section && g.section.id === sectionId);
  }

  // Shell adapter calls for the sections that hold tables.
  function sectionShown(sectionId) {
    inSection(sectionId).forEach(show);
  }

  function sectionReady(sectionId) {
    return Promise.all(inSection(sectionId).map((g) => g.ready));
  }

  // Element id of a row anchor (#chk-row-<n>, #row-<cable>) when a table of the section holds it.
  function elementId(key, sectionId) {
    for (const g of inSection(sectionId)) {
      if (!g.def.rowAttrs) continue;
      const row = g.rows.find((r) => (g.def.rowAttrs(r) || {}).id === key);
      if (row) return key;
    }
    return null;
  }

  // Applies the edit in an open cell editor (before printing, exports, leaving the page).
  function commitEdit() {
    const el = document.activeElement;
    if (el && el.closest && el.closest('.tabulator-cell.tabulator-editing')) el.blur();
  }

  function reveal(name, id) {
    const g = grids.get(name);
    if (!g) return Promise.resolve(null);
    const sec = Wiring.shellSections.list().find((s) => s.el === g.section.id);
    if (sec) Wiring.shell.go(sec.route, { keepScroll: true });
    return prepareReveal(g, id).then((el) => {
      if (el) Wiring.shell.reveal(el);
      return el;
    });
  }

  return {
    create,
    get: (name) => (grids.has(name) ? handle(grids.get(name)) : null),
    sectionShown,
    sectionReady,
    elementId,
    beforePrint: (sectionId) => inSection(sectionId).forEach(beforePrint),
    afterPrint: (sectionId) => inSection(sectionId).forEach(afterPrint),
    commitEdit,
    reveal,
    fold: (s) => V().fold(s)
  };
})();
