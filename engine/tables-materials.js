window.Wiring = window.Wiring || {};

// Material schedule: single-core wire (with the stock on hand, target "stock"), cables,
// ferrules, markers and the cabinet hardware, one data table each.
Wiring.tablesMaterials = (function () {
  'use strict';

  const M = Wiring.model;
  const U = Wiring.ui;
  const C = Wiring.gridCells;
  const esc = U.esc;
  const f1 = (v) => M.fmtNum(Math.round(v * 10) / 10);

  const grids = {};

  const BLOCKS = [
    { key: 'wire', title: 'Single-core wire (EN 50525-2-31, cut lengths from the wire list)', wide: true },
    { key: 'cables', title: 'Cables' },
    { key: 'ferrules', title: 'Ferrules (DIN 46228-4 colour code) and ring lugs (DIN 46237)' },
    { key: 'markers', title: 'Markers' },
    { key: 'hardware', title: 'Terminal blocks, rail, ducts, fuses (from the cabinet layout)', wide: true }
  ];

  const qty = (field, title, extra) => Object.assign({ field, title, width: 96, align: 'right', cls: 'c-num c-strong' }, extra || {});

  function wireColumns() {
    return [
      { field: 'wireType', title: 'Type', width: 92, cls: 'c-mono', bottomCalc: () => 'Total', bottomCalcFormatter: (cell) => esc(cell.getValue()) },
      { field: 'mm2', title: 'Cross-section', width: 116, align: 'right', cls: 'c-num', format: (v) => `${esc(M.fmtNum(v))} mm²` },
      { field: 'color', title: 'Colour', minWidth: 150, grow: 2, cls: 'c-color', format: (v, d) => C.colorText(v, `${v} · ${d.colorName}`) },
      { field: 'count', title: 'Wires', width: 76, align: 'right', cls: 'c-num' },
      {
        field: 'length', title: 'Length', width: 96, align: 'right', cls: 'c-num', format: (v) => `${esc(f1(v))} m`,
        bottomCalc: 'sum', bottomCalcFormatter: (cell) => `${esc(f1(cell.getValue() || 0))} m`
      },
      { field: 'required', title: '+20 % reserve', width: 116, align: 'right', cls: 'c-num', format: (v) => `${esc(f1(v))} m` },
      {
        field: 'onHand', title: 'On hand [m]', width: 112, align: 'right', cls: 'c-num',
        format: (v) => (v ? esc(M.fmtNum(v)) : '<span class="muted">0</span>'),
        edit: { type: 'decimal', label: 'On hand in metres', target: 'stock', placeholder: () => '0' }
      },
      qty('toOrder', 'To order', { format: (v) => (v ? `${esc(M.fmtNum(v))} m` : '<span class="muted">-</span>') })
    ];
  }

  function wireRows(mat) {
    return mat.wires.map((w) => ({
      id: w.key,
      wireType: w.wireType,
      mm2: w.mm2,
      color: w.color,
      colorName: M.COLOR_NAMES[w.color] || '',
      count: w.count,
      length: w.length,
      required: w.required,
      onHand: w.onHand || null,
      toOrder: w.toOrder
    }));
  }

  function cableColumns() {
    return [
      { field: 'tag', title: 'Cable', width: 82, cls: 'c-tag' },
      { field: 'name', title: 'Name', minWidth: 160, grow: 3, cls: 'c-wrap' },
      { field: 'spec', title: 'Type', minWidth: 150, grow: 3, cls: 'c-wrap' },
      { field: 'length', title: 'Length', width: 92, align: 'right', cls: 'c-num', format: (v) => esc(M.fmtLen(v)) },
      { field: 'state', title: 'Status', width: 108, format: (v) => C.pill(v) },
      { field: 'action', title: 'Action', width: 80, format: (v) => (v ? `<strong>${esc(v)}</strong>` : '<span class="muted">-</span>') }
    ];
  }

  function cableRows(mat) {
    return mat.cables.map((c) => ({ id: c.id, tag: `-${c.id}`, name: c.name, spec: c.spec, length: c.length, state: c.state, action: c.toBuy ? 'buy' : '' }));
  }

  function ferruleColumns() {
    return [
      { field: 'kind', title: 'Kind', width: 80 },
      { field: 'size', title: 'Size', width: 112, align: 'right', cls: 'c-num', format: (v, d) => (d.range ? `${esc(d.range)} mm\u00b2` : `${d.kind === 'twin' ? '2×' : ''}${esc(M.fmtNum(v))} mm²`) },
      { field: 'color', title: 'Colour', minWidth: 80, grow: 1 },
      { field: 'count', title: 'Needed', width: 84, align: 'right', cls: 'c-num' },
      qty('order', 'Order (+20 % / +3)', { width: 130 })
    ];
  }

  function ferruleRows(mat) {
    const ferrules = mat.ferrules.map((f) => ({ id: `${f.twin ? 'twin' : 'single'}:${f.size}`, kind: f.twin ? 'twin' : 'single', size: f.size, color: f.color, count: f.count, order: f.order }));
    const lugs = (mat.lugs || []).map((g) => ({ id: `lug:${g.lug}:${g.color}`, kind: `lug ${g.lug}`, size: 0, range: g.range, color: g.color, count: g.count, order: g.order }));
    return ferrules.concat(lugs);
  }

  function markerColumns() {
    return [
      { field: 'item', title: 'Item', minWidth: 200, grow: 4, cls: 'c-wrap' },
      qty('count', 'Qty', { width: 80 })
    ];
  }

  function markerRows(mat) {
    return mat.markers.map((m, i) => ({ id: `marker:${i}`, item: m.item, count: m.count }));
  }

  function hardwareColumns() {
    return [
      { field: 'item', title: 'Item', minWidth: 180, grow: 3, cls: 'c-wrap' },
      { field: 'detail', title: 'Detail', minWidth: 180, grow: 3, cls: 'c-wrap' },
      { field: 'size', title: 'Size', width: 120, align: 'right', cls: 'c-num' },
      qty('count', 'Qty', { width: 80 })
    ];
  }

  function hardwareRows(mat) {
    const rows = mat.terminals.map((t) => ({ id: `part:${t.key}`, item: t.name, detail: t.example || '', size: `${M.fmtNum(t.w)} mm`, count: t.count }));
    const cutList = (pieces) => pieces.map((q) => `${q.id} ${M.fmtNum(q.length)}`).join(', ');
    rows.push({ id: 'rail', item: 'TS 35 × 7.5 rail', detail: `cut to ${cutList(mat.rail.pieces)} mm (${M.fmtNum(mat.rail.total)} mm)`, size: `${M.fmtNum(mat.rail.stock)} mm bar`, count: mat.rail.bars });
    mat.ducts.forEach((d) => rows.push({ id: `duct:${d.size}`, item: `Wire duct ${d.size} mm with cover`, detail: `duct and cover cut to ${cutList(d.pieces)} mm (${M.fmtNum(d.total)} mm)`, size: `${M.fmtNum(d.stock)} mm length`, count: d.lengths }));
    mat.fuses.forEach((f) => rows.push({ id: `fuse:${f.rating}`, item: `Fuse 5 × 20 mm ${f.rating}`, detail: `${f.refs.join(', ')} + ${f.spare} spare`, size: '', count: f.count + f.spare }));
    rows.push({ id: 'enclosure', item: 'Enclosure', detail: mat.enclosure, size: '', count: 1 });
    return rows;
  }

  const SPECS = {
    wire: { columns: wireColumns, rows: wireRows },
    cables: { columns: cableColumns, rows: cableRows },
    ferrules: { columns: ferruleColumns, rows: ferruleRows },
    markers: { columns: markerColumns, rows: markerRows },
    hardware: { columns: hardwareColumns, rows: hardwareRows }
  };

  function attach(el) {
    el.innerHTML = BLOCKS.map((b) => `<section class="mat-block${b.wide ? ' is-wide' : ''}" aria-labelledby="mat-${b.key}-title">
        <h3 class="mat-title" id="mat-${b.key}-title">${esc(b.title)}</h3>
        <div class="mat-grid" id="mat-${b.key}"></div>
      </section>`).join('');
    BLOCKS.forEach((b) => {
      grids[b.key] = Wiring.grid.create(`mat-${b.key}`, {
        host: document.getElementById(`mat-${b.key}`),
        label: b.title,
        columns: SPECS[b.key].columns(),
        toolbar: false,
        className: 'grid-compact'
      });
    });
  }

  function update(mat) {
    Object.keys(SPECS).forEach((k) => { if (grids[k]) grids[k].setRows(SPECS[k].rows(mat)); });
  }

  return { attach, update };
})();
