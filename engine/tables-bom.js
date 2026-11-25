window.Wiring = window.Wiring || {};

// Purchasing list as a data table: quantities come from the drawing, part numbers, suppliers,
// links, prices, currencies, pack sizes, status and notes are edited in the cells (target
// "bom"). A saved edit that overrides a default is marked on its cell and the row offers
// "Defaults"; rows are selected for a common status; custom rows (not on the drawing) are
// added, edited and deleted through the item dialog (bom-form.js). For several units the list
// shows the quantity per unit and for all units (line totals are for all units); with
// procurementColumns the defaults add stock, lead time and source.
Wiring.tablesBom = (function () {
  'use strict';

  const M = Wiring.model;
  const U = Wiring.ui;
  const C = Wiring.gridCells;
  const B = Wiring.bom;
  const V = Wiring.bomView;
  const esc = U.esc;
  const huf = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
  const defaults = () => Wiring.bomDefaults || {};
  const multi = () => B.unitCount() > 1;
  const procurement = () => !!defaults().procurementColumns;

  let grid = null;
  let view = V.normalize(null);
  let groupedBy = null;
  let selected = [];
  let hooks = {};

  // HUF per EUR while the defaults show the totals in EUR (displayCurrency), else null.
  let eurRate = null;

  // Thin space as thousands separator, so a shown number typed back is not read as a decimal.
  function money(v) {
    if (v === null || v === undefined) return '-';
    if (eurRate) return `${huf.format(Math.round(v / eurRate)).replace(/,/g, '\u2009')} EUR`;
    return `${huf.format(Math.round(v)).replace(/,/g, '\u2009')} Ft`;
  }

  function setDisplayRate(bom) {
    eurRate = defaults().displayCurrency === 'EUR' && bom && bom.rate ? bom.rate : null;
  }

  function eur(v, rate) {
    return `${huf.format(Math.round(v / rate)).replace(/,/g, '\u2009')} EUR`;
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch (e) {
      return url;
    }
  }

  function changedOf(d, field) {
    return d.changed.find((c) => c.field === field) || null;
  }

  function changedTitle(d, field) {
    const c = changedOf(d, field);
    if (!c) return '';
    return `Changed from the default${c.def === null || c.def === '' ? ' (empty)' : `: ${c.def}`}`;
  }

  const marked = (field) => ({
    cellClass: (d) => [changedOf(d, field) ? 'is-changed' : ''],
    cellTitle: (d) => changedTitle(d, field)
  });

  // ---- rows --------------------------------------------------------------------------------

  function rowsOf(bom) {
    const by = view.groupBy;
    const ids = new Set(bom.rows.map((r) => V.groupIdOf(r, by)));
    const rank = new Map(V.groupOrder(bom, by, ids).map((id, i) => [id, i]));
    return bom.rows.map((r, i) => {
      const gid = V.groupIdOf(r, by);
      return {
        key: r.key,
        group: r.group,
        item: r.item || '',
        spec: r.spec || '',
        custom: !!r.custom,
        qty: r.qty,
        qtyOverride: r.qtyOverride,
        autoQty: r.autoQty,
        qtyAll: r.qtyAll,
        perOrder: !!r.perOrder,
        estimate: !!r.estimate,
        responsibility: r.responsibility || '',
        stock: r.stock || '',
        leadTime: r.leadTime || '',
        source: r.source || '',
        unit: r.unit || '',
        units: r.units,
        mfrPart: r.mfrPart || '',
        supplier: r.supplier || '',
        url: r.url || '',
        urlOk: !!r.urlOk,
        price: r.price,
        currency: r.currency || 'HUF',
        pack: r.pack,
        lineHuf: r.lineHuf,
        unitHuf: r.price === null ? null : r.price * B.rateOf(bom.rates, r.currency),
        unpriced: r.lineHuf === null && r.qty > 0,
        status: r.status || 'to order',
        note: r.note || '',
        changed: (r.changed || []).map((c) => ({ field: c.field, def: c.def })),
        actions: `${r.custom ? 'own' : ''}:${(r.changed || []).map((c) => c.field).join(',')}`,
        _gid: gid,
        _group: `${by}:${gid}`,
        _rank: by === 'none' ? 0 : rank.get(gid),
        _order: i
      };
    }).sort((a, b) => a._rank - b._rank || a._order - b._order);
  }

  // ---- cells -------------------------------------------------------------------------------

  function itemCell(v, d) {
    const cat = view.groupBy !== 'group' ? `<span class="bom-cat">${esc(d.group)}</span>` : '';
    const own = d.custom ? '<span class="bom-own" title="Added here, not on the drawing">own item</span>' : '';
    return C.lines([`${cat}<strong>${esc(v || 'Unnamed item')}</strong>${own}`, d.spec ? C.clamp(`<span class="muted">${esc(d.spec)}</span>`, 2) : '']);
  }

  function qtyCell(v, d) {
    const unit = d.unit ? ` <span class="unit">${esc(d.unit)}</span>` : '';
    const est = d.estimate ? '<span class="bom-est" title="Estimate: the conductors are not routed yet, so this is not an order quantity">est.</span>' : '';
    const once = d.perOrder && multi() ? '<span class="bom-est" title="Once for the whole order, not per unit">order</span>' : '';
    if (v === null || v === undefined) return `<span class="is-auto" title="From the drawing">${esc(M.fmtNum(d.autoQty))}</span>${unit}${est}${once}`;
    return `${esc(M.fmtNum(v))}${unit}${est}${once}`;
  }

  function qtyAllCell(v, d) {
    const unit = d.unit ? ` <span class="unit">${esc(d.unit)}</span>` : '';
    return `${esc(M.fmtNum(v))}${unit}`;
  }

  function linkCell(v, d) {
    if (!v) return '';
    if (!d.urlOk) return `<span class="url-bad" title="Not an http or https link">${esc(v)}</span>`;
    return `<a class="open-link" href="${esc(v)}" target="_blank" rel="noopener noreferrer" title="${esc(v)}">${esc(hostOf(v))}</a>`;
  }

  function priceCell(v, d) {
    if (v === null || v === undefined) return d.qty > 0 ? '<span class="price-missing">no price</span>' : '<span class="muted">-</span>';
    return esc(M.fmtNum(v));
  }

  function totalTitle(d) {
    if (d.lineHuf === null) return d.qty > 0 ? 'Enter a net unit price to get the line total' : '';
    const packs = d.pack && d.pack > 1 ? `${M.fmtNum(d.units)} packs of ${M.fmtNum(d.pack)}` : M.fmtNum(d.units);
    const scope = multi() ? (d.perOrder ? ' (once for the order)' : ` (${M.fmtNum(B.unitCount())} units)`) : '';
    return `${packs} \u00d7 ${M.fmtNum(d.price)} ${d.currency}${scope}`;
  }

  function statusCell(v) {
    return `<span class="bom-status st-${U.domId(v)}">${esc(v)}</span>`;
  }

  function actionsCell(v, d) {
    const reset = d.changed.length
      ? `<button type="button" class="row-action" data-action="bom-reset" data-id="${esc(d.key)}" title="${esc(`Back to the default ${d.changed.map((c) => c.field).join(', ')}`)}">Defaults</button>`
      : '';
    const own = d.custom
      ? `<button type="button" class="row-action" data-action="bom-edit" data-id="${esc(d.key)}">Edit</button><button type="button" class="row-action row-danger" data-action="bom-delete" data-id="${esc(d.key)}">Delete</button>`
      : '';
    return `<span class="row-actions">${reset}${own}</span>`;
  }

  function procurementColumns() {
    if (!procurement()) return [];
    const text = (field, title, label, width) => Object.assign({ field, title, minWidth: width, grow: 1, cls: 'c-wrap', edit: { type: 'text', label } }, marked(field), {
      format: (v) => (v ? C.clamp(esc(v), 3) : ''),
      cellTitle: (d) => [d[field], changedTitle(d, field)].filter(Boolean).join('\n')
    });
    return [
      text('stock', 'Stock', 'Stock (as seen at the source)', 90),
      text('leadTime', 'Lead time', 'Lead time', 80),
      text('source', 'Source', 'Source of the price and stock', 150)
    ];
  }

  function columns() {
    const all = multi()
      ? [{ field: 'qtyAll', title: `Qty, ${M.fmtNum(B.unitCount())} units`, width: 92, headerWrap: true, align: 'right', cls: 'c-num', format: qtyAllCell }]
      : [];
    return [
      {
        formatter: 'rowSelection', titleFormatter: 'rowSelection', sortable: false, resizable: false, frozen: true, htmlOutput: false,
        tabulator: { titleFormatterParams: { rowRange: 'active' }, hozAlign: 'center', headerHozAlign: 'center', width: 38, minWidth: 38, cssClass: 'c-select' }
      },
      { field: 'item', title: 'Item', minWidth: 210, grow: 4, frozen: true, cls: 'c-wrap c-item', format: itemCell, cellTitle: (d) => (d.spec ? `${d.item}\n${d.spec}` : '') },
      {
        field: 'qtyOverride', title: 'Qty', width: 82, align: 'right', cls: 'c-num', sortValue: (d) => d.qty, format: qtyCell,
        edit: { type: 'decimal', field: 'qty', label: multi() ? 'Quantity per unit (empty: from the drawing)' : 'Quantity (empty: from the drawing)', placeholder: (d) => M.fmtNum(d.autoQty) }
      },
      ...all,
      Object.assign({ field: 'mfrPart', title: 'Part number', minWidth: 140, grow: 2, cls: 'c-wrap', edit: { type: 'text', label: 'Manufacturer part number' } }, marked('mfrPart')),
      Object.assign({
        field: 'supplier', title: 'Supplier', minWidth: 100, grow: 1, sortValue: (d) => (V.supplierKey(d) === V.NO_SUPPLIER ? null : V.supplierKey(d)),
        edit: { type: 'list', free: true, label: 'Supplier' }
      }, marked('supplier')),
      Object.assign({ field: 'url', title: 'Link', minWidth: 96, grow: 1, format: linkCell, edit: { type: 'url', label: 'Link (https://...)' } }, marked('url')),
      Object.assign({
        field: 'price', title: 'Net unit price', width: 104, headerWrap: true, align: 'right', cls: 'c-num', sortValue: (d) => d.unitHuf, format: priceCell,
        edit: { type: 'decimal', label: 'Net unit price' }
      }, marked('price')),
      Object.assign({
        field: 'currency', title: 'Cur.', width: 64,
        edit: { type: 'list', label: 'Currency', values: B.CURRENCIES.map((c) => ({ value: c, label: c })) }
      }, marked('currency')),
      Object.assign({
        field: 'pack', title: 'Pack', width: 62, align: 'right', cls: 'c-num', format: (v) => (v ? esc(M.fmtNum(v)) : '<span class="muted">1</span>'),
        edit: { type: 'decimal', label: 'Pack size', placeholder: () => '1' }
      }, marked('pack')),
      {
        field: 'lineHuf', title: 'Line total', width: 110, align: 'right', cls: 'c-num c-strong',
        format: (v, d) => (v === null ? `<span class="${d.qty > 0 ? 'price-missing' : 'muted'}">-</span>` : esc(money(v))),
        cellTitle: totalTitle
      },
      {
        field: 'status', title: 'Status', width: 104, sortValue: (d) => { const i = B.STATUSES.indexOf(d.status); return i < 0 ? B.STATUSES.length : i; },
        format: statusCell, edit: { type: 'list', label: 'Status', values: B.STATUSES.map((s) => ({ value: s, label: s })) }
      },
      ...procurementColumns(),
      Object.assign({ field: 'note', title: 'Note', minWidth: 130, grow: 3, edit: { type: 'text', label: 'Note' } }, marked('note'), {
        cellTitle: (d) => [d.note, changedTitle(d, 'note')].filter(Boolean).join('\n')
      }),
      { field: 'actions', title: '', width: 112, minWidth: 80, sortable: false, cls: 'c-actions c-wrap', htmlOutput: false, format: actionsCell }
    ];
  }

  function groupHeader(key, count, data) {
    const gid = data.length ? data[0]._gid : String(key).replace(/^[^:]*:/, '');
    const unpriced = data.filter((d) => d.unpriced).length;
    const sum = data.reduce((a, d) => a + (d.lineHuf || 0), 0);
    return `<span class="grp-title">${esc(V.groupTitle(gid, view.groupBy))}</span><span class="count">${count}</span>${unpriced ? `<span class="grp-unpriced">${unpriced} without price</span>` : ''}<span class="group-sum">${esc(money(sum))}</span>`;
  }

  // ---- public ------------------------------------------------------------------------------

  // h: { onSelect(keys), onStale(on), onClearFilters() }
  function attach(host, h) {
    hooks = h || {};
    grid = Wiring.grid.create('bom', {
      host,
      label: 'bill of materials',
      index: 'key',
      columns: columns(),
      editTarget: 'bom',
      maxHeight: 'min(78vh, 1100px)',
      className: 'grid-bom',
      groupBy: () => view.groupBy !== 'none',
      groupHeader,
      toolbar: false,
      selectable: true,
      filter: (d) => V.matches(d, view),
      isFiltered: () => V.isFiltered(view),
      rowAttrs: (d) => ({ id: `bom-${U.domId(d.key)}`, cls: [`status-${U.domId(d.status)}`, d.unpriced ? 'is-unpriced' : '', d.custom ? 'is-custom' : ''] }),
      onSelect: (data) => {
        selected = data.map((d) => d.key);
        if (hooks.onSelect) hooks.onSelect(selected);
      },
      onStale: (on) => { if (hooks.onStale) hooks.onStale(on); },
      // A row to reveal is hidden by the filters of the filter bar: they are cleared.
      onClear: () => { if (hooks.onClearFilters) hooks.onClearFilters(); }
    });
  }

  function update(bom, nextView) {
    setDisplayRate(bom);
    const regroup = !!nextView && nextView.groupBy !== groupedBy;
    if (nextView) view = nextView;
    if (!grid) return;
    grid.setRows(rowsOf(bom), { reorder: regroup });
    if (regroup) {
      grid.setGrouping(view.groupBy !== 'none');
      groupedBy = view.groupBy;
    }
  }

  // A new view: filters are applied again, a new grouping orders the rows again.
  function setView(bom, nextView) {
    if (nextView.groupBy !== groupedBy) {
      update(bom, nextView);
      return;
    }
    view = nextView;
    if (grid) grid.refreshFilter();
  }

  // Count and net value of the rows the filters let through.
  function summary(bom) {
    const shown = bom.rows.filter((r) => V.matches(r, view));
    return {
      count: shown.length,
      total: bom.rows.length,
      net: shown.reduce((a, r) => a + (r.lineHuf || 0), 0),
      filtered: V.isFiltered(view),
      groups: grid ? grid.groupsState() : { count: 0, allClosed: false },
      stale: grid ? grid.isStale() : false
    };
  }

  // What kind of list this is, when it is not a plain purchasing list of one unit.
  function renderMode(bom) {
    const el = document.getElementById('bom-mode');
    if (!el) return;
    const parts = [];
    if (!Wiring.settings.hasRoutes()) parts.push('Cost estimate: the parts are placed but no conductor is routed, so the wire and cable quantities are estimates (marked est.), not order quantities.');
    if (multi()) parts.push(`Quantities are per unit; the line totals are for ${M.fmtNum(bom.units)} units, and a line marked order counts once for the whole order.`);
    el.hidden = !parts.length;
    el.textContent = parts.join(' ');
  }

  function renderTotals(el, rateInput, usdRateInput, bom) {
    setDisplayRate(bom);
    renderMode(bom);
    const t = bom.totals;
    // The second figure of a chip: EUR under HUF totals, HUF under EUR totals.
    const sub = (v) => (eurRate ? `${huf.format(Math.round(v)).replace(/,/g, '\u2009')} Ft` : eur(v, bom.rate));
    el.innerHTML = [
      `<span class="chip"><b>${money(t.net)}</b> net${multi() ? ` for ${M.fmtNum(bom.units)} units` : ''} <span class="chip-sub">${sub(t.net)}</span></span>`,
      multi() ? `<span class="chip"><b>${eur(t.perUnit, bom.rate)}</b> per unit</span>` : '',
      t.estimateNet ? `<span class="chip chip-warn" title="Wire and cable rows without routes: estimated lengths">${eur(t.estimateNet, bom.rate)} of it estimated</span>` : '',
      `<span class="chip"><b>${money(t.gross)}</b> gross (VAT ${Math.round(bom.vat * 100)} %)</span>`,
      `<span class="chip"><b>${money(t.openNet)}</b> still to order <span class="chip-sub">${sub(t.openNet)}</span></span>`,
      t.unpriced ? `<span class="chip chip-warn"><b>${t.unpriced}</b> ${t.unpriced === 1 ? 'row' : 'rows'} without price</span>` : '<span class="chip chip-ok">every row priced</span>',
      '<span class="chip">shipping not included</span>'
    ].filter(Boolean).join('');
    [[rateInput, 'rate'], [usdRateInput, 'usdRate']].forEach(([input, field]) => {
      if (!input) return;
      const c = (bom.rateChanges || []).find((x) => x.field === field);
      input.classList.toggle('is-changed', !!c);
      input.title = c ? `Changed from the default: ${M.fmtNum(c.def)}` : '';
      if (document.activeElement === input) return;
      input.value = bom[field];
      input.removeAttribute('aria-invalid');
    });
    const reset = document.getElementById('bom-reset-all');
    const n = resetCount(bom);
    if (reset && !reset.classList.contains('armed')) {
      reset.disabled = !n;
      reset.textContent = n ? `Reset all overrides (${n})` : 'No overrides';
    }
  }

  // Overrides that "Reset all overrides" drops: rows with a changed default plus changed rates.
  function resetCount(bom) {
    return bom ? bom.totals.overrides + (bom.totals.rateOverrides || 0) : 0;
  }

  // Exports the rows the filters let through, in the order shown; folded groups are included.
  function csv(bom) {
    const cell = (v) => {
      const s = String(v ?? '');
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const byKey = new Map(bom.rows.map((r) => [r.key, r]));
    const keys = grid ? grid.activeData().map((d) => d.key) : bom.rows.filter((r) => V.matches(r, view)).map((r) => r.key);
    const many = multi();
    const proc = procurement();
    const header = ['Group', 'Item', 'Specification', many ? 'Qty per unit' : 'Qty', ...(many ? [`Qty ${bom.units} units`, 'Once per order'] : []), 'Unit', 'Manufacturer part no.', 'Supplier', 'Link', 'Net unit price', 'Currency', 'Pack', 'Line total HUF', ...(proc ? ['Line total EUR'] : []), 'Status',
      ...(proc ? ['Responsibility', 'Stock', 'Lead time', 'Source', 'Estimate'] : []), 'Note'];
    const rows = keys.map((k) => byKey.get(k)).filter(Boolean).map((r) => [
      r.group, r.item, r.spec, U.csvNum(r.qty), ...(many ? [U.csvNum(r.qtyAll), r.perOrder ? 'yes' : ''] : []), r.unit, r.mfrPart, r.supplier, r.url,
      U.csvNum(r.price), r.currency, U.csvNum(r.pack), r.lineHuf === null ? '' : Math.round(r.lineHuf), ...(proc ? [r.lineHuf === null ? '' : U.csvNum(Math.round((r.lineHuf / bom.rate) * 100) / 100)] : []), r.status,
      ...(proc ? [V.responsibilityTitle(r.responsibility), r.stock, r.leadTime, r.source, r.estimate ? 'yes' : ''] : []), r.note
    ]);
    return { text: [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n'), count: rows.length };
  }

  return {
    attach,
    update,
    setView,
    summary,
    renderTotals,
    resetCount,
    csv,
    money,
    selected: () => selected.slice(),
    clearSelection: () => { if (grid) grid.clearSelection(); },
    reapply: () => { if (grid) grid.reapply(); },
    setAllGroups: (open) => { if (grid) grid.setAllGroups(open); },
    reveal: (key) => Wiring.grid.reveal('bom', key)
  };
})();
