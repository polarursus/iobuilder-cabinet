window.Wiring = window.Wiring || {};

// Filter bar of the purchasing list: search, category, supplier, status, price and grouping,
// the fold and re-apply commands, and the bar for a common status of the selected rows. The
// view object lives in app.js; this module reads it and proposes new views through
// getView / setView.
Wiring.bomFilters = (function () {
  'use strict';

  const V = Wiring.bomView;
  const U = Wiring.ui;
  const SEARCH_DELAY = 150;

  const optionCache = new WeakMap();

  function q(bar, name) {
    return bar.querySelector(`[data-bom-view="${name}"]`);
  }

  // A filter value that no longer occurs is kept as an option, so the view does not change
  // behind the user's back. allLabel null: no "all" entry.
  function fillSelect(select, items, current, allLabel) {
    const list = current && !items.some((i) => i.value === current) ? items.concat([{ value: current, label: `${current} (0)` }]) : items;
    const head = allLabel === null ? '' : `<option value="">${U.esc(allLabel)}</option>`;
    const html = `${head}${list.map((i) => `<option value="${U.esc(i.value)}">${U.esc(i.label)}</option>`).join('')}`;
    if (optionCache.get(select) !== html) {
      select.innerHTML = html;
      optionCache.set(select, html);
    }
    select.value = current;
  }

  function update(bar, bom, view, summary) {
    if (!bar) return;
    const opts = V.options(bom);
    fillSelect(q(bar, 'group'), opts.group, view.group, 'All categories');
    fillSelect(q(bar, 'supplier'), opts.supplier, view.supplier, 'All suppliers');
    fillSelect(q(bar, 'status'), opts.status, view.status, 'All statuses');
    fillSelect(q(bar, 'price'), V.PRICE_FILTERS, view.price, 'All rows');
    fillSelect(q(bar, 'groupBy'), V.groupByOptions().map((g) => ({ value: g.key, label: g.title })), view.groupBy, null);
    const search = q(bar, 'search');
    if (document.activeElement !== search && search.value !== view.search) search.value = view.search;

    bar.querySelector('[data-bom-cmd="clear"]').disabled = !summary.filtered;
    const fold = bar.querySelector('[data-bom-cmd="fold"]');
    // Grouped rows that the filters let through always form groups, also before the table
    // has built them.
    fold.hidden = view.groupBy === 'none' || !summary.count;
    fold.textContent = summary.groups.allClosed ? 'Expand all' : 'Collapse all';
    bar.querySelector('[data-bom-cmd="reapply"]').hidden = !summary.stale;
    bar.querySelector('[data-cell="shown"]').innerHTML = summary.filtered
      ? `<b>${summary.count}</b> of ${summary.total} rows · <b>${Wiring.tablesBom.money(summary.net)}</b> net shown`
      : `<b>${summary.total}</b> rows`;
    const csv = document.getElementById('bom-csv');
    if (csv) csv.textContent = summary.filtered ? `CSV · ${summary.count} rows` : 'BOM CSV';
  }

  function showSelection(el, keys) {
    if (!el) return;
    el.hidden = !keys.length;
    const count = el.querySelector('[data-cell="selected"]');
    if (count) count.textContent = `${keys.length} row${keys.length === 1 ? '' : 's'} selected`;
  }

  function attach(bar, api) {
    let timer = null;
    const set = (patch) => api.setView(Object.assign({}, api.getView(), patch));

    bar.addEventListener('input', (e) => {
      if (e.target.dataset.bomView !== 'search') return;
      clearTimeout(timer);
      timer = setTimeout(() => set({ search: e.target.value }), SEARCH_DELAY);
    });
    bar.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.target.dataset.bomView !== 'search' || !e.target.value) return;
      clearTimeout(timer);
      e.target.value = '';
      set({ search: '' });
    });
    bar.addEventListener('change', (e) => {
      const field = e.target.dataset.bomView;
      if (!field || field === 'search') return;
      set({ [field]: e.target.value });
    });
    bar.addEventListener('click', (e) => {
      const button = e.target.closest('[data-bom-cmd]');
      if (!button) return;
      switch (button.dataset.bomCmd) {
        case 'clear':
          clearTimeout(timer);
          api.setView(V.clearFilters(api.getView()));
          break;
        case 'fold':
          api.fold(button.textContent === 'Expand all');
          break;
        case 'reapply':
          api.reapply();
          break;
        default:
          break;
      }
    });
  }

  return { update, attach, showSelection };
})();
