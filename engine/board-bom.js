window.Wiring = window.Wiring || {};

// BOM table of a board (section-board.js): the rows of bom.json (KiCad BOM joined with the
// board spec's parts, tools/pcb-view-export.py) in a Tabulator table with header filters. A click
// on a row hands its references to onRow (the layer view outlines them); select(ref) picks the row
// of a part clicked in the layer view.
Wiring.boardBom = (function () {
  'use strict';

  const money = (v) => (typeof v === 'number' ? v.toFixed(2) : '');
  const currencyOf = (rows) => (rows.find((r) => r.currency) || { currency: 'EUR' }).currency;

  function create(el, rows, onRow) {
    el.innerHTML = '';
    const currency = currencyOf(rows);
    const data = rows.map((r, i) => Object.assign({ id: i, refText: (r.refs || []).join(' ') }, r));
    if (typeof window.Tabulator !== 'function') {
      el.textContent = 'The table library (vendor/tabulator) did not load.';
      return { select() {} };
    }
    const table = new Tabulator(el, {
      data,
      index: 'id',
      layout: 'fitColumns',
      height: '420px',
      selectableRows: 1,
      initialSort: [{ column: 'refText', dir: 'asc' }],
      columns: [
        { title: 'References', field: 'refText', headerFilter: 'input', minWidth: 200, widthGrow: 3, formatter: 'textarea' },
        { title: 'Qty', field: 'qty', hozAlign: 'right', width: 56 },
        { title: 'Value', field: 'value', headerFilter: 'input', minWidth: 110, widthGrow: 2 },
        { title: 'Footprint', field: 'footprint', headerFilter: 'input', minWidth: 120, widthGrow: 2, formatter: (c) => String(c.getValue() || '').replace(/^[^:]*:/, '') },
        { title: 'Manufacturer', field: 'mfr', headerFilter: 'input', minWidth: 100 },
        { title: 'MPN', field: 'mpn', headerFilter: 'input', minWidth: 120, widthGrow: 2 },
        { title: 'LCSC', field: 'lcsc', headerFilter: 'input', width: 90 },
        { title: 'Assembly', field: 'assembly', headerFilter: 'input', width: 110 },
        { title: 'Class', field: 'jlc_class', width: 90 },
        { title: `Unit ${currency}`, field: 'unit_price', hozAlign: 'right', width: 80, formatter: (c) => money(c.getValue()) },
        { title: `Total ${currency}`, field: 'total_price', hozAlign: 'right', width: 86, formatter: (c) => money(c.getValue()), bottomCalc: 'sum', bottomCalcFormatter: (c) => money(c.getValue()) }
      ]
    });
    table.on('rowClick', (e, row) => onRow(row.getData().refs || []));

    function select(ref) {
      const hit = data.find((r) => (r.refs || []).includes(ref));
      if (!hit) return;
      table.deselectRow();
      table.selectRow(hit.id);
      table.scrollToRow(hit.id, 'center', false).catch(() => {});
    }

    return { select, table };
  }

  // Total of the known prices and the number of rows without one.
  function summary(rows) {
    const priced = rows.filter((r) => typeof r.total_price === 'number');
    return { total: priced.reduce((s, r) => s + r.total_price, 0), currency: currencyOf(rows), unpriced: rows.length - priced.length };
  }

  return { create, summary };
})();
