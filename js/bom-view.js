window.Wiring = window.Wiring || {};

// View of the purchasing list: the filters, the grouping and the group order, as pure
// functions over the output of Wiring.bom.build(). The view is a per-viewer preference, not
// part of the saved state; the table engine applies it (tables-bom.js).
Wiring.bomView = (function () {
  'use strict';

  const GROUP_BY = [
    { key: 'group', title: 'Category' },
    { key: 'supplier', title: 'Supplier' },
    { key: 'status', title: 'Status' },
    { key: 'none', title: 'No grouping' }
  ];
  const PRICE_FILTERS = [
    { value: 'priced', label: 'With price' },
    { value: 'unpriced', label: 'Without price' }
  ];
  const FILTER_FIELDS = ['search', 'group', 'supplier', 'status', 'price'];
  // Supplier key of rows with an empty supplier field; a trimmed name never starts with a space.
  const NO_SUPPLIER = ' none';

  function defaults() {
    return { search: '', group: '', supplier: '', status: '', price: '', groupBy: 'group' };
  }

  function normalize(view) {
    const src = view && typeof view === 'object' ? view : {};
    const v = defaults();
    FILTER_FIELDS.forEach((k) => { if (typeof src[k] === 'string') v[k] = src[k]; });
    if (GROUP_BY.some((g) => g.key === src.groupBy)) v.groupBy = src.groupBy;
    if (!PRICE_FILTERS.some((p) => p.value === v.price)) v.price = '';
    return v;
  }

  const fold = (s) => Wiring.grid.fold(s);

  function supplierKey(row) {
    return String(row.supplier || '').trim() || NO_SUPPLIER;
  }

  function supplierTitle(key) {
    return key === NO_SUPPLIER ? 'No supplier' : key;
  }

  function isFiltered(view) {
    return FILTER_FIELDS.some((k) => view[k] !== '');
  }

  function clearFilters(view) {
    const v = Object.assign({}, view);
    FILTER_FIELDS.forEach((k) => { v[k] = ''; });
    return v;
  }

  function matches(row, view) {
    if (view.group && row.group !== view.group) return false;
    if (view.supplier && supplierKey(row) !== view.supplier) return false;
    if (view.status && row.status !== view.status) return false;
    if (view.price === 'priced' && row.lineHuf === null) return false;
    if (view.price === 'unpriced' && row.lineHuf !== null) return false;
    const terms = fold(view.search).split(/\s+/).filter(Boolean);
    if (!terms.length) return true;
    const hay = fold([row.item, row.spec, row.mfrPart, row.supplier, row.note, row.group, row.status, row.url].join(' '));
    return terms.every((t) => hay.includes(t));
  }

  function groupIdOf(row, by) {
    if (by === 'supplier') return supplierKey(row);
    if (by === 'status') return row.status;
    if (by === 'group') return row.group;
    return 'all';
  }

  function groupTitle(id, by) {
    if (by === 'supplier') return supplierTitle(id);
    if (by === 'none') return 'All items';
    return id;
  }

  // Group ids in their display order: categories as in the drawing, statuses in workflow
  // order, suppliers by name with "No supplier" last.
  function groupOrder(bom, by, ids) {
    if (by === 'group') return bom.groups.filter((g) => ids.has(g)).concat([...ids].filter((g) => !bom.groups.includes(g)));
    if (by === 'status') {
      const known = Wiring.bom.STATUSES.filter((s) => ids.has(s));
      return known.concat([...ids].filter((s) => !known.includes(s)).sort());
    }
    if (by === 'supplier') {
      return [...ids].sort((a, b) => {
        if (a === NO_SUPPLIER || b === NO_SUPPLIER) return a === NO_SUPPLIER ? 1 : -1;
        return a.localeCompare(b, 'hu', { sensitivity: 'base' });
      });
    }
    return [...ids];
  }

  // Option lists for the filter bar, with row counts over the whole list.
  function options(bom) {
    const count = (fn) => {
      const m = new Map();
      bom.rows.forEach((r) => m.set(fn(r), (m.get(fn(r)) || 0) + 1));
      return m;
    };
    const groups = count((r) => r.group);
    const suppliers = count(supplierKey);
    const statuses = count((r) => r.status);
    const list = (ids, m, title) => ids.map((id) => ({ value: id, label: `${title(id)} (${m.get(id)})` }));
    return {
      group: list(groupOrder(bom, 'group', new Set(groups.keys())), groups, (id) => id),
      supplier: list(groupOrder(bom, 'supplier', new Set(suppliers.keys())), suppliers, supplierTitle),
      status: list(groupOrder(bom, 'status', new Set(statuses.keys())), statuses, (id) => id)
    };
  }

  return {
    GROUP_BY, PRICE_FILTERS, NO_SUPPLIER, normalize, matches, options, isFiltered, clearFilters,
    groupIdOf, groupTitle, groupOrder, supplierKey
  };
})();
