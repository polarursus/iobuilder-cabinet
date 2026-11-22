window.Wiring = window.Wiring || {};

// Summary chips and warnings, the element type legend, and the cable list, device list and
// open items tables. Cable length, length source and note are edited in the table (target
// "cable").
Wiring.tablesMisc = (function () {
  'use strict';

  const M = Wiring.model;
  const U = Wiring.ui;
  const C = Wiring.gridCells;
  const esc = U.esc;

  const grids = {};

  function renderSummary(el, warningsEl, model) {
    const s = model.stats;
    const p = model.progress;
    const chips = [
      `<span class="chip"><b>${s.devices}</b> devices</span>`,
      `<span class="chip"><b>${s.wires}</b> wires · ${esc(M.fmtLen(Math.round(s.wireLength * 100) / 100))}</span>`,
      `<span class="chip"><b>${s.cables}</b> cables · ${esc(M.fmtLen(Math.round(s.cableLength * 100) / 100))}</span>`,
      `<span class="chip chip-est"><b>${s.estimated}</b> estimated lengths</span>`,
      `<a class="chip" href="#checklist"><b>${p.done} / ${p.total}</b> connections ticked</a>`
    ];
    if (s.toVerify) chips.push(`<span class="chip chip-warn"><b>${s.toVerify}</b> to verify</span>`);
    if (s.warnings) chips.push(`<a class="chip chip-warn" href="#warnings"><b>${s.warnings}</b> warnings</a>`);
    el.innerHTML = chips.join('');

    if (!model.warnings.length) {
      warningsEl.hidden = true;
      warningsEl.innerHTML = '';
      return;
    }
    warningsEl.hidden = false;
    warningsEl.innerHTML = `<h3>Warnings</h3><ul>${model.warnings.map((w) => `<li class="w-${esc(w.level)}">${esc(w.text)}</li>`).join('')}</ul>`;
  }

  // Element types and locations, with the same fills and outlines as the sheets.
  function renderGroupLegend(el) {
    const groups = M.DEVICE_GROUPS.map((g) => `<li><span class="group-chip g-${esc(g.key)}"></span>${esc(g.title)} <span class="muted">${esc(g.classes)}</span></li>`);
    const places = M.LOCATIONS.map((l) => `<li><span class="group-chip loc-${esc(l.key)}"></span>${esc(l.title)}</li>`);
    el.innerHTML = groups.concat(places).join('');
  }

  // ---- cable list --------------------------------------------------------------------------

  function cableRows(model) {
    return model.cables.map((c) => {
      const link = model.links.find((l) => l.type === 'bundle' && l.id === c.id);
      const cores = (c.cores || []).map((k) => ({ core: k.core, fn: k.fn || '', to: k.to ? `-${k.to.replace('.', ':')}` : '' }));
      return {
        id: c.id,
        tag: `-${c.id}`,
        mode: c.mode,
        name: c.name || '',
        route: link ? `${link.fromName} to ${link.toName}` : '',
        spec: c.spec || '',
        length: c.length === '' || c.length === undefined ? null : c.length,
        routeLength: c.routeLength ?? null,
        short: !!c.short,
        status: c.status || '',
        shielded: c.shielded ? 'yes' : 'no',
        state: c.state || '',
        cores,
        coresText: cores.map((k) => `${k.core} ${k.fn} ${k.to}`).join(' '),
        note: c.note || ''
      };
    });
  }

  function coreList(cores) {
    if (!cores.length) return '<span class="muted">factory connectors</span>';
    return `<ul class="cores">${cores.map((k) => `<li><span class="mono">${esc(k.core)}</span> ${esc(k.fn)}${k.to ? ` · <span class="term">${esc(k.to)}</span>` : ''}</li>`).join('')}</ul>`;
  }

  function cableColumns() {
    return [
      { field: 'tag', title: 'Cable', width: 82, frozen: true, cls: 'c-tag' },
      { field: 'view3d', title: '3D', width: 54, sortable: false, resizable: false, htmlOutput: false, cls: 'c-3d', format: (v, d) => C.link3d(d.id) },
      { field: 'name', title: 'Name', minWidth: 170, grow: 2, cls: 'c-wrap', format: (v, d) => C.lines([`<strong>${esc(v)}</strong>`, d.route ? `<span class="term">${esc(d.route)}</span>` : '']) },
      { field: 'spec', title: 'Type', minWidth: 150, grow: 2, cls: 'c-wrap', format: (v) => C.clamp(esc(v), 3), cellTitle: (d) => d.spec },
      {
        field: 'length', title: 'Length [m]', width: 104, align: 'right', cls: 'c-num',
        format: (v, d) => (d.short ? `<span class="len-check">${esc(M.fmtNum(v))} too short</span>` : esc(M.fmtNum(v))),
        cellTitle: (d) => (d.routeLength === null ? '' : `3D route in the cabinet ${M.fmtNum(d.routeLength)} m`),
        edit: { type: 'decimal', label: 'Length in metres' }
      },
      {
        field: 'status', title: 'Length source', width: 118,
        format: (v) => `<span class="${U.LENGTH_CLASS[v] || ''}">${esc(v)}</span>`,
        edit: { type: 'list', label: 'Length source', values: M.STATUSES.map((s) => ({ value: s, label: s })) }
      },
      { field: 'shielded', title: 'Shielded', width: 82 },
      { field: 'state', title: 'Procurement', width: 108, format: (v) => C.pill(v) },
      { field: 'coresText', title: 'Cores', minWidth: 200, grow: 2, cls: 'c-wrap', sortable: false, format: (v, d) => coreList(d.cores) },
      { field: 'note', title: 'Note', minWidth: 170, grow: 3, cls: 'c-wrap', format: (v) => C.clamp(esc(v), 3), cellTitle: (d) => d.note, edit: { type: 'text', label: 'Note' } }
    ];
  }

  // ---- device list -------------------------------------------------------------------------

  function deviceRows(model) {
    const rank = new Map(M.DEVICE_GROUPS.map((g, i) => [g.key, i]));
    const rows = model.devices.map((d) => ({
      id: d.id,
      tag: `-${d.id}`,
      group: d.group,
      location: d.location,
      name: d.name || '',
      part: d.part || d.type || '',
      source: d.source || '',
      sheets: d.sheets || [],
      sheetsText: (d.sheets || []).join(' '),
      state: d.state || 'open',
      _group: d.group,
      _rank: rank.has(d.group) ? rank.get(d.group) : M.DEVICE_GROUPS.length
    }));
    return rows.sort((a, b) => a._rank - b._rank);
  }

  function deviceColumns() {
    return [
      {
        field: 'tag', title: 'Device', width: 104, frozen: true, cls: 'c-tag',
        format: (v, d) => `<span class="group-chip g-${esc(d.group)} loc-${esc(d.location)}" aria-hidden="true"></span>${esc(v)}`
      },
      { field: 'name', title: 'Name', minWidth: 180, grow: 3, cls: 'c-wrap', format: (v) => `<strong>${esc(v)}</strong>` },
      { field: 'part', title: 'Type / part number', minWidth: 180, grow: 3, cls: 'c-wrap' },
      { field: 'source', title: 'Source, note', minWidth: 160, grow: 3, cls: 'c-wrap' },
      { field: 'sheetsText', title: 'Sheets', width: 120, cls: 'c-mono', sortValue: (d) => Number(d.sheets[0]) || null, format: (v, d) => d.sheets.map((s) => C.sheetLink(s)).join(' ') },
      { field: 'state', title: 'Status', width: 104, format: (v) => C.pill(v) }
    ];
  }

  function deviceGroupTitle(key) {
    const g = M.DEVICE_GROUPS.find((x) => x.key === key);
    return g ? g.title : key;
  }

  // ---- open items --------------------------------------------------------------------------

  function openRows(model) {
    return (model.openItems || []).map((o, i) => ({ id: i + 1, topic: o.topic || '', text: o.text || '' }));
  }

  function openColumns() {
    return [
      { field: 'id', title: 'No.', width: 62, align: 'right', cls: 'c-num' },
      { field: 'topic', title: 'Topic', width: 190, cls: 'c-wrap', format: (v) => `<strong>${esc(v)}</strong>` },
      { field: 'text', title: 'Item', minWidth: 260, grow: 6, cls: 'c-wrap c-text', sortable: false }
    ];
  }

  function attach(els) {
    grids.cables = Wiring.grid.create('cables', {
      host: els.cables,
      label: 'cable list',
      columns: cableColumns(),
      editTarget: 'cable',
      rowAttrs: (d) => ({ id: `row-${U.domId(d.id)}`, link: d.mode === 'bundle' ? d.id : '' }),
      toolbar: { placeholder: 'Cable, name, type, core, terminal' },
      searchText: (d) => [d.tag, d.name, d.route, d.spec, d.status, d.state, d.coresText, d.note].join(' ')
    });
    grids.devices = Wiring.grid.create('devices', {
      host: els.devices,
      label: 'device list',
      columns: deviceColumns(),
      groupBy: true,
      groupHeader: (key, count) => `<span class="grp-title">${esc(deviceGroupTitle(key))}</span><span class="count">${count}</span>`,
      rowAttrs: (d) => ({ id: `dev-row-${U.domId(d.id)}` }),
      toolbar: { placeholder: 'Device, name, part number, source' },
      searchText: (d) => [d.tag, d.name, d.part, d.source, d.state, deviceGroupTitle(d.group)].join(' ')
    });
    grids.open = Wiring.grid.create('open', {
      host: els.open,
      label: 'open items',
      columns: openColumns(),
      toolbar: { placeholder: 'Topic or text' },
      searchText: (d) => `${d.topic} ${d.text}`
    });
  }

  function update(model) {
    if (grids.cables) grids.cables.setRows(cableRows(model));
    if (grids.devices) grids.devices.setRows(deviceRows(model));
    if (grids.open) grids.open.setRows(openRows(model));
  }

  return { attach, update, renderSummary, renderGroupLegend };
})();
