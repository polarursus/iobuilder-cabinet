window.Wiring = window.Wiring || {};

// Assembly checklist: one row per connection, grouped by the sheet it is drawn on, with a tick
// box per assembly step (target "check", handled by the page's change listener) and the
// overall progress bar above the table.
Wiring.tablesChecklist = (function () {
  'use strict';

  const M = Wiring.model;
  const U = Wiring.ui;
  const C = Wiring.gridCells;
  const W = Wiring.tablesWires;
  const esc = U.esc;

  let grid = null;
  let progressEl = null;
  const groups = new Map();

  function linkOrder(a, b) {
    const rank = { wire: 0, core: 1, bundle: 2 };
    if (rank[a.type] !== rank[b.type]) return rank[a.type] - rank[b.type];
    const na = Number(a.tag);
    const nb = Number(b.tag);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.tag.localeCompare(b.tag);
  }

  function rowOf(link, checks, key, rank) {
    const c = M.checkOf(checks, link);
    const from = W.ferrule(link, 'from');
    const to = W.ferrule(link, 'to');
    const row = {
      id: link.id,
      tag: link.tag,
      zone: link.zone || '',
      fromName: link.fromName,
      toName: link.toName,
      typeText: W.typeText(link),
      section: link.type === 'bundle' ? '' : link.section || '',
      color: link.color,
      colorLabel: link.color === 'CABLE' ? 'cable' : link.color,
      length: link.length === '' || link.length === undefined ? null : link.length,
      ferFrom: from.text,
      ferTo: to.text,
      ferFromBad: from.conflict,
      ferToBad: to.conflict,
      _group: key,
      _rank: rank
    };
    M.CHECK_STEPS.forEach((s) => { row[`s_${s.key}`] = !!c[s.key]; });
    row.done = M.CHECK_STEPS.every((s) => row[`s_${s.key}`]);
    return row;
  }

  function rowsOf(model, checks) {
    const rows = [];
    groups.clear();
    model.sheets.filter((s) => !s.overview).forEach((s, i) => {
      const links = model.links.filter((l) => l.valid && l.sheet === s.id).sort(linkOrder);
      if (!links.length) return;
      const key = `sheet:${s.id}`;
      const list = links.map((l) => rowOf(l, checks, key, i));
      groups.set(key, { sheet: s.id, title: s.title, total: list.length, done: list.filter((r) => r.done).length });
      rows.push(...list);
    });
    return rows;
  }

  function groupHeader(key) {
    const g = groups.get(key);
    if (!g) return esc(key);
    return `<span class="grp-title">Sheet ${C.sheetLink(g.sheet)} · ${esc(g.title)}</span><span class="count">${g.done} / ${g.total}</span>`;
  }

  function ferrules(d) {
    const one = (text, bad) => `<span class="${bad ? 'ferrule-conflict' : ''}">${esc(text)}</span>`;
    return C.lines([one(d.ferFrom, d.ferFromBad), one(d.ferTo, d.ferToBad)]);
  }

  function columns() {
    const steps = M.CHECK_STEPS.map((s) => ({
      field: `s_${s.key}`, title: s.title, width: 78, align: 'center', cls: 'c-tick', sortable: false, headerWrap: true,
      format: (v, d) => C.tick(d.id, s, v),
      print: (v) => C.tickPrint(v)
    }));
    return [
      { field: 'tag', title: 'Wire', width: 76, frozen: true, cls: 'c-tag', sortValue: (d) => W.tagOrder(d.tag) },
      { field: 'zone', title: 'Zone', width: 66, cls: 'c-mono' },
      { field: 'fromName', title: 'From', minWidth: 130, grow: 2, cls: 'c-term', cellTitle: (d) => d.fromName },
      { field: 'toName', title: 'To', minWidth: 130, grow: 2, cls: 'c-term', cellTitle: (d) => d.toName },
      { field: 'typeText', title: 'Type / cross-section', minWidth: 130, grow: 1, format: (v, d) => C.lines([`<span class="mono">${esc(v)}</span>`, esc(d.section)]) },
      { field: 'colorLabel', title: 'Colour', width: 96, cls: 'c-color', format: (v, d) => C.colorText(d.color, v) },
      { field: 'length', title: 'Length', width: 84, align: 'right', cls: 'c-num', format: (v) => esc(M.fmtLen(v)) },
      { field: 'ferFrom', title: 'Ferrules from / to', minWidth: 150, cls: 'c-ferrule', sortable: false, format: (v, d) => ferrules(d) }
    ].concat(steps);
  }

  const SHOW = [
    { value: '', label: 'All connections' },
    { value: 'open', label: 'Not complete' },
    { value: 'done', label: 'Complete' }
  ];

  function renderProgress(p) {
    if (!progressEl) return;
    const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
    progressEl.setAttribute('aria-valuemax', String(p.total));
    progressEl.setAttribute('aria-valuenow', String(p.done));
    progressEl.innerHTML = `<div class="progress-bar" style="width:${pct}%"></div>
      <span class="progress-text">${p.done} of ${p.total} connections complete</span>`;
  }

  function attach(host, progress) {
    progressEl = progress;
    grid = Wiring.grid.create('checklist', {
      host,
      label: 'assembly checklist',
      columns: columns(),
      maxHeight: 'min(78vh, 1100px)',
      groupBy: true,
      groupHeader,
      rowAttrs: (d) => ({ id: `chk-row-${U.domId(d.id)}`, link: d.id, cls: [d.done ? 'done' : ''] }),
      toolbar: { placeholder: 'Wire, terminal, zone' },
      filters: [{ key: 'show', label: 'Show', options: SHOW, test: (d, v) => (v === 'done' ? d.done : !d.done) }],
      searchText: (d) => [d.tag, d.zone, d.fromName, d.toName, d.typeText, d.section, d.colorLabel].join(' ')
    });
  }

  function update(model, checks) {
    renderProgress(model.progress);
    if (grid) grid.setRows(rowsOf(model, checks));
  }

  return { attach, update };
})();
