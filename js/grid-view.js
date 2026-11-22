window.Wiring = window.Wiring || {};

// View rules of the data tables (Wiring.grid): the per-viewer preferences of a table (column
// widths, sorting, search text, toolbar filters, grouping, folded groups), the row filter they
// make up, and the column sorter that keeps groups in their order.
Wiring.gridView = (function () {
  'use strict';

  const PREF_PREFIX = 'grid.';
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

  const isEmpty = (v) => v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v));

  // Case and accent insensitive, so "kabel" also finds the accented spelling.
  function fold(s) {
    return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function terms(text) {
    return fold(text).split(/\s+/).filter(Boolean);
  }

  // Groups keep their order under any column sort (rank first); empty values sort last in
  // both directions and ties keep the given order. Tabulator swaps the rows for a descending
  // sort, so rank, empties and ties are multiplied by the direction to stay put.
  function sorterFor(valueOf) {
    return (a, b, aRow, bRow, column, dir) => {
      const sign = dir === 'desc' ? -1 : 1;
      const da = aRow.getData();
      const db = bRow.getData();
      const rank = ((da._rank || 0) - (db._rank || 0)) * sign;
      if (rank) return rank;
      const va = valueOf ? valueOf(da) : a;
      const vb = valueOf ? valueOf(db) : b;
      const ea = isEmpty(va);
      const eb = isEmpty(vb);
      if (ea || eb) return ea && eb ? (da._i - db._i) * sign : (ea ? 1 : -1) * sign;
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : collator.compare(String(va), String(vb));
      return c || (da._i - db._i) * sign;
    };
  }

  function loadView(g) {
    const raw = Wiring.storage.getPref(PREF_PREFIX + g.name, null);
    const v = raw && typeof raw === 'object' ? raw : {};
    const fields = new Set(g.def.columns.map((c) => c.field));
    const filters = {};
    (g.def.filters || []).forEach((f) => {
      const val = v.filters && typeof v.filters[f.key] === 'string' ? v.filters[f.key] : '';
      filters[f.key] = f.dynamic || f.options.some((o) => o.value === val) ? val : '';
    });
    const groupings = g.def.groupings ? g.def.groupings.options : [];
    const grouping = groupings.some((o) => o.value === v.grouping) ? v.grouping : (groupings.length ? groupings[0].value : '');
    const widths = {};
    Object.entries(v.widths && typeof v.widths === 'object' ? v.widths : {}).forEach(([k, w]) => {
      if (fields.has(k) && Number.isFinite(w) && w >= 30 && w <= 2000) widths[k] = Math.round(w);
    });
    const sort = (Array.isArray(v.sort) ? v.sort : []).filter((s) => s && fields.has(s.field) && (s.dir === 'asc' || s.dir === 'desc'));
    return {
      search: typeof v.search === 'string' ? v.search : '',
      filters,
      widths,
      sort: sort.slice(0, 1),
      grouping,
      closed: (Array.isArray(v.closed) ? v.closed : []).filter((k) => typeof k === 'string')
    };
  }

  function saveView(g) {
    Wiring.storage.setPref(PREF_PREFIX + g.name, g.view);
  }

  function searchText(g, data) {
    if (g.def.searchText) return g.def.searchText(data);
    return g.def.columns.map((c) => data[c.field]).filter((v) => typeof v === 'string' || typeof v === 'number').join(' ');
  }

  function rowPasses(g, data) {
    const list = terms(g.view.search);
    if (list.length) {
      const hay = fold(searchText(g, data));
      if (!list.every((t) => hay.includes(t))) return false;
    }
    const failsToolbar = (g.def.filters || []).some((f) => g.view.filters[f.key] && !f.test(data, g.view.filters[f.key]));
    if (failsToolbar) return false;
    return g.def.filter ? g.def.filter(data) : true;
  }

  function isFiltered(g) {
    return !!g.view.search || Object.values(g.view.filters).some(Boolean) || !!(g.def.isFiltered && g.def.isFiltered());
  }

  return { fold, sorterFor, loadView, saveView, rowPasses, isFiltered };
})();
