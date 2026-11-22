window.Wiring = window.Wiring || {};

// Toolbar of a data table (Wiring.grid): search, filters, the grouping choice, row count, the
// re-apply, clear, fold and print buttons. Works on the grid's internal record g;
// actions.reapply(g) applies filters, sorting and grouping again. A filter marked dynamic gets
// its options from the table owner (setFilterOptions), as they follow the data.
Wiring.gridBar = (function () {
  'use strict';

  const V = () => Wiring.gridView;
  const SEARCH_DELAY = 150;

  function updateCount(g) {
    if (!g.els.count) return;
    const total = g.rows.length;
    const shown = g.active.size;
    g.els.count.innerHTML = V().isFiltered(g) ? `<b>${shown}</b> of ${total} rows` : `<b>${total}</b> rows`;
    if (g.els.clear) g.els.clear.hidden = !V().isFiltered(g);
  }

  function updateFold(g) {
    if (!g.els.fold || !g.table) return;
    const groups = g.table.getGroups ? g.table.getGroups() : [];
    g.els.fold.hidden = !groups.length;
    g.els.fold.textContent = groups.length && groups.every((gr) => !gr.isVisible()) ? 'Expand all' : 'Collapse all';
  }

  function setSearch(g, text) {
    g.view.search = text;
    V().saveView(g);
    if (g.table && g.built) g.table.refreshFilter();
    else updateCount(g);
  }

  function clearFilters(g) {
    g.view.search = '';
    Object.keys(g.view.filters).forEach((k) => { g.view.filters[k] = ''; });
    if (g.els.search) g.els.search.value = '';
    (g.els.selects || []).forEach((s) => { s.value = ''; });
    if (g.def.onClear) g.def.onClear();
    V().saveView(g);
    if (g.table && g.built) g.table.refreshFilter();
  }

  function optionsHtml(options) {
    const esc = Wiring.gridCells.esc;
    return options.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
  }

  // New options of a dynamic filter; a chosen value that is gone falls back to all rows.
  function setFilterOptions(g, key, options) {
    const f = (g.def.filters || []).find((x) => x.key === key);
    if (!f) return;
    f.options = options;
    const value = g.view.filters[key] || '';
    const keep = options.some((o) => o.value === value);
    const select = (g.els.selects || []).find((s) => s.dataset.gridFilter === key);
    if (select) {
      select.innerHTML = optionsHtml(options);
      select.value = keep ? value : '';
    }
    if (keep) return;
    g.view.filters[key] = '';
    V().saveView(g);
    if (g.table && g.built) g.table.refreshFilter();
    else updateCount(g);
  }

  // Folding one group rebuilds the group list, so each group is looked up again by its key.
  function setAllGroups(g, open) {
    if (!g.table || !g.built) return;
    g.table.getGroups().map((gr) => gr.getKey()).forEach((key) => {
      const gr = g.table.getGroups().find((x) => x.getKey() === key);
      if (gr && gr.isVisible() !== open) {
        if (open) gr.show();
        else gr.hide();
      }
    });
    updateFold(g);
  }

  function buildBar(g, actions) {
    const tb = g.def.toolbar;
    const bar = document.createElement('div');
    bar.className = 'grid-bar';
    bar.setAttribute('role', 'search');
    bar.setAttribute('aria-label', `Filter the ${g.def.label || g.name}`);
    const esc = Wiring.gridCells.esc;
    const id = `grid-${g.name}`;
    const selects = (g.def.filters || []).map((f) => `<label class="grid-field" for="${id}-f-${f.key}"><span class="grid-label">${esc(f.label)}</span>
        <select id="${id}-f-${f.key}" data-grid-filter="${esc(f.key)}">${optionsHtml(f.options)}</select></label>`).join('');
    const gr = g.def.groupings;
    const grouping = gr ? `<label class="grid-field" for="${id}-group"><span class="grid-label">${esc(gr.label || 'Group by')}</span>
        <select id="${id}-group" data-grid-group>${optionsHtml(gr.options)}</select></label>` : '';
    bar.innerHTML = `<label class="grid-search" for="${id}-search"><span class="grid-label">Search</span>
        <input id="${id}-search" type="search" placeholder="${esc(tb.placeholder || 'Search')}" autocomplete="off" spellcheck="false"></label>
      ${selects}
      ${grouping}
      <p class="grid-count" aria-live="polite"></p>
      <div class="grid-actions">
        <button type="button" class="block-action grid-reapply" hidden>Edited rows moved: re-apply</button>
        <button type="button" class="block-action grid-clear" hidden>Clear filters</button>
        ${g.def.groupBy ? '<button type="button" class="block-action grid-fold" hidden>Collapse all</button>' : ''}
        <button type="button" class="block-action" data-action="print-section">Print</button>
      </div>`;
    g.host.insertBefore(bar, g.host.firstChild);
    g.els = {
      bar,
      search: bar.querySelector('input[type="search"]'),
      selects: [...bar.querySelectorAll('select[data-grid-filter]')],
      group: bar.querySelector('select[data-grid-group]'),
      count: bar.querySelector('.grid-count'),
      reapply: bar.querySelector('.grid-reapply'),
      clear: bar.querySelector('.grid-clear'),
      fold: bar.querySelector('.grid-fold')
    };
    g.els.search.value = g.view.search;
    g.els.selects.forEach((s) => { s.value = g.view.filters[s.dataset.gridFilter] || ''; });
    let timer = null;
    g.els.search.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => setSearch(g, g.els.search.value), SEARCH_DELAY);
    });
    g.els.search.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !g.els.search.value) return;
      e.preventDefault();
      clearTimeout(timer);
      g.els.search.value = '';
      setSearch(g, '');
    });
    g.els.selects.forEach((s) => s.addEventListener('change', () => {
      g.view.filters[s.dataset.gridFilter] = s.value;
      V().saveView(g);
      if (g.table && g.built) g.table.refreshFilter();
    }));
    if (g.els.group) {
      g.els.group.value = g.view.grouping;
      g.els.group.addEventListener('change', () => {
        g.view.grouping = g.els.group.value;
        V().saveView(g);
        gr.onChange(g.view.grouping);
      });
    }
    g.els.reapply.addEventListener('click', () => actions.reapply(g));
    g.els.clear.addEventListener('click', () => clearFilters(g));
    if (g.els.fold) g.els.fold.addEventListener('click', () => setAllGroups(g, g.els.fold.textContent === 'Expand all'));
  }

  return { build: buildBar, updateCount, updateFold, clearFilters, setAllGroups, setFilterOptions };
})();
