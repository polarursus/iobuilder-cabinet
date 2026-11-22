window.Wiring = window.Wiring || {};

// Wire list: single wires grouped by circuit kind, then the cores of every cable that lands
// core by core. Cross-section, colour, length, length source and note of single wires are
// edited in the table (target "wire"); cores show their cable's values. A single wire without a
// typed length is cut to its route in the cabinet 3D layout (length source 'routed',
// cabinet-lengths.js), unless data.js gives its length as 'measured' (cut and fitted); the
// length cell's tooltip gives the route. The Cabling filter
// keeps the internal or the external conductors (cabinet-scope.js), the Spool filter the single
// wires cut from one spool; Group by puts the single wires under their circuit kind or their
// spool. The printed list carries a tick box in front of every row.
Wiring.tablesWires = (function () {
  'use strict';

  const M = Wiring.model;
  const U = Wiring.ui;
  const C = Wiring.gridCells;
  const esc = U.esc;

  let grid = null;
  let lastModel = null;
  const groupTitles = new Map();
  const spoolGroups = new Set();

  const GROUPINGS = [
    { value: 'circuit', label: 'Circuit' },
    { value: 'spool', label: 'Spool' }
  ];
  const collator = new Intl.Collator('en', { numeric: true });

  // Spool of a single wire: type, cross-section and colour, the same key as the single-core wire
  // rows of the material schedule (model.js collectStock); cores have none.
  function spoolKey(link) {
    return link.type === 'wire' ? `${link.wireType}|${link.mm2}|${link.color}` : '';
  }

  function spoolTitle(link) {
    const parts = [link.wireType, link.mm2 ? `${M.fmtNum(link.mm2)} mm²` : '', `${link.color} ${M.COLOR_NAMES[link.color] || ''}`.trim()];
    return parts.filter(Boolean).join(' · ');
  }

  // Spools of the single wires, thin to thick, then by colour; each with its wires by number.
  function spoolsOf(singles) {
    const map = new Map();
    singles.forEach((l) => {
      const key = spoolKey(l);
      if (!map.has(key)) map.set(key, { key, link: l, links: [] });
      map.get(key).links.push(l);
    });
    const list = [...map.values()].sort((a, b) => (a.link.mm2 || 0) - (b.link.mm2 || 0)
      || collator.compare(String(a.link.color), String(b.link.color))
      || collator.compare(String(a.link.wireType), String(b.link.wireType)));
    list.forEach((s) => s.links.sort((a, b) => collator.compare(String(a.tag), String(b.tag))));
    return list;
  }

  function spoolOptions(model) {
    const spools = spoolsOf(model.links.filter((l) => l.type === 'wire'));
    return [{ value: '', label: 'All spools' }].concat(spools.map((s) => ({ value: s.key, label: `${spoolTitle(s.link)} (${s.links.length})` })));
  }

  function typeText(link) {
    if (link.type === 'bundle') return link.cable.spec || '';
    if (link.type === 'core') return `${link.cable.id} core`;
    return link.wireType;
  }

  function ferrule(link, end) {
    const f = link.ferrules ? link.ferrules[end] : null;
    return { text: M.ferruleText(f), conflict: !!(f && f.conflict) };
  }

  // Marker of a conductor end: the wire number (CABLE/CORE for a core) on a printed PVC marker
  // tube of the conductor's cross-section (data.js note 'Labels', BOM marker rows); the 4 mm²
  // bonding wires carry it on a cable tie, and the 0.75 mm² tube sits loose on thinner cores,
  // where a 2 mm heat-shrink tube fits.
  function markerOf(link) {
    const mm2 = Number(link.mm2);
    let carrier = '';
    if (mm2 >= 4) carrier = 'on a cable tie';
    else if (mm2 >= 2.5) carrier = 'tube 2.5 mm²';
    else if (mm2 >= 1.5) carrier = 'tube 1.5 mm²';
    else if (mm2 >= 1) carrier = 'tube 1 mm²';
    else if (mm2 >= 0.5) carrier = 'tube 0.75 mm²';
    else if (mm2 > 0) carrier = 'heat-shrink 2 mm or tube 0.75 mm²';
    return { text: String(link.tag), carrier };
  }

  function tagOrder(tag) {
    const n = Number(tag);
    return Number.isNaN(n) ? String(tag) : n;
  }

  function scopeOf(link, onPlate) {
    if (!onPlate) return '';
    return Wiring.cabinetScope.isInternal(onPlate, link.from, link.to) ? 'internal' : 'external';
  }

  function rowOf(link, group, rank, onPlate) {
    const from = ferrule(link, 'from');
    const to = ferrule(link, 'to');
    const marker = markerOf(link);
    return {
      id: link.id,
      tag: link.tag,
      kind: link.type,
      sheet: link.sheet || '',
      zone: link.zone || '',
      fn: link.fn || '',
      fromName: link.fromName,
      toName: link.toName,
      typeText: typeText(link),
      mm2: link.mm2,
      section: link.section || '',
      color: link.color,
      colorName: M.COLOR_NAMES[link.color] || link.color,
      length: link.length === '' || link.length === undefined ? null : link.length,
      routeLength: link.routeLength ?? null,
      bridge: !!link.bridge,
      status: link.status || '',
      cable: link.cable ? link.cable.id : '',
      ferFrom: from.text,
      ferTo: to.text,
      ferFromBad: from.conflict,
      ferToBad: to.conflict,
      marker: marker.text,
      markerCarrier: marker.carrier,
      scope: scopeOf(link, onPlate),
      spool: spoolKey(link),
      note: link.note || '',
      _group: group,
      _rank: rank
    };
  }

  function rowsOf(model) {
    const rows = [];
    groupTitles.clear();
    const onPlate = Wiring.cabinetScope ? Wiring.cabinetScope.cabinetPlateRefs() : null;
    const singles = model.links.filter((l) => l.type === 'wire');
    let rank = 0;
    spoolGroups.clear();
    if (grid && grid.grouping() === 'spool') {
      spoolsOf(singles).forEach((s) => {
        const key = `spool:${s.key}`;
        groupTitles.set(key, spoolTitle(s.link));
        spoolGroups.add(key);
        s.links.forEach((l) => rows.push(rowOf(l, key, rank, onPlate)));
        rank += 1;
      });
    } else {
      M.WIRE_KINDS.forEach((k) => {
        const key = `kind:${k.kind}`;
        groupTitles.set(key, k.title);
        singles.filter((l) => l.kind === k.kind).forEach((l) => rows.push(rowOf(l, key, rank, onPlate)));
        rank += 1;
      });
    }
    model.cables.filter((c) => c.mode === 'cores').forEach((c) => {
      const key = `cable:${c.id}`;
      groupTitles.set(key, `-${c.id} · ${c.name} · cores`);
      model.links.filter((l) => l.type === 'core' && l.cable.id === c.id)
        .forEach((l) => rows.push(rowOf(l, key, rank, onPlate)));
      rank += 1;
    });
    return rows;
  }

  const isWire = (d) => d.kind === 'wire';

  function ferrules(d) {
    const one = (text, bad) => `<span class="${bad ? 'ferrule-conflict' : ''}">${esc(text)}</span>`;
    return C.lines([one(d.ferFrom, d.ferFromBad), one(d.ferTo, d.ferToBad)]);
  }

  function marker(d) {
    return C.lines([`<span class="mono">${esc(d.marker)}</span>`, d.markerCarrier ? `<span class="muted">${esc(d.markerCarrier)}</span>` : '']);
  }

  function columns() {
    return [
      {
        field: 'done', title: 'Done', width: 50, sortable: false, cls: 'c-tick c-done', align: 'center',
        print: () => C.tickPrint(false), tabulator: { visible: false, htmlOutput: true }
      },
      { field: 'tag', title: 'Wire', width: 74, frozen: true, cls: 'c-tag', sortValue: (d) => tagOrder(d.tag) },
      { field: 'view3d', title: '3D', width: 54, sortable: false, resizable: false, htmlOutput: false, cls: 'c-3d', format: (v, d) => C.link3d(d.tag) },
      { field: 'sheet', title: 'Sheet', width: 84, cls: 'c-mono', sortValue: (d) => `${d.sheet} ${d.zone}`,
        format: (v, d) => (d.sheet ? `${C.sheetLink(d.sheet)}${d.zone ? ` ${esc(d.zone)}` : ''}` : '') },
      { field: 'fn', title: 'Function', minWidth: 150, grow: 3, cellTitle: (d) => d.fn },
      { field: 'fromName', title: 'From', minWidth: 130, grow: 2, cls: 'c-term', cellTitle: (d) => d.fromName },
      { field: 'toName', title: 'To', minWidth: 130, grow: 2, cls: 'c-term', cellTitle: (d) => d.toName },
      { field: 'typeText', title: 'Type', minWidth: 92, cls: 'c-mono c-type' },
      {
        field: 'mm2', title: 'Cross-section', width: 116,
        format: (v, d) => esc(isWire(d) ? `${M.fmtNum(v)} mm²` : d.section),
        edit: { type: 'list', label: 'Cross-section', when: isWire, values: M.SECTIONS.map((s) => ({ value: s, label: `${M.fmtNum(s)} mm²` })) }
      },
      {
        field: 'color', title: 'Colour', width: 148, cls: 'c-color', sortValue: (d) => d.colorName,
        format: (v, d) => C.colorText(v, isWire(d) ? `${v} · ${d.colorName}` : d.colorName),
        edit: {
          type: 'list', label: 'Colour', when: isWire,
          values: M.WIRE_COLORS.map((c) => ({ value: c, label: `${c} · ${M.COLOR_NAMES[c]}` })),
          item: (value, label) => C.colorText(value, label)
        }
      },
      { field: 'ferFrom', title: 'Ferrules from / to', minWidth: 150, cls: 'c-ferrule', sortable: false, format: (v, d) => ferrules(d) },
      { field: 'marker', title: 'Marker, both ends', minWidth: 130, sortValue: (d) => tagOrder(d.marker), cellTitle: (d) => d.markerCarrier, format: (v, d) => marker(d) },
      {
        field: 'length', title: 'Length [m]', width: 104, align: 'right', cls: 'c-num',
        format: (v, d) => (isWire(d) ? esc(M.fmtNum(v)) : `${esc(M.fmtNum(v))} <span class="muted">(${esc(d.cable)})</span>`),
        cellTitle: lengthTitle,
        edit: { type: 'decimal', label: 'Length in metres', when: isWire }
      },
      {
        field: 'status', title: 'Length source', width: 118, htmlOutput: false,
        format: (v) => `<span class="${U.LENGTH_CLASS[v] || ''}">${esc(v)}</span>`,
        edit: { type: 'list', label: 'Length source', when: isWire, values: M.STATUSES.map((s) => ({ value: s, label: s })) }
      },
      { field: 'note', title: 'Note', minWidth: 140, grow: 2, cellTitle: (d) => d.note, edit: { type: 'text', label: 'Note', when: isWire } }
    ];
  }

  function lengthTitle(d) {
    if (d.routeLength === null) return '';
    if (d.status !== 'routed') return `3D route ${M.fmtNum(d.routeLength)} m`;
    const L = Wiring.cabinetLengths;
    return d.bridge
      ? `Bridge: 3D route ${M.fmtNum(d.routeLength)} m + ${L.STRIP} mm at each end`
      : `3D route ${M.fmtNum(d.routeLength)} m + ${Math.round(L.DUCT_SHARE * 100)} % + ${L.END_RESERVE} mm at each end`;
  }

  // A spool group also gives the length cut from it.
  function groupHeader(key, count, data) {
    let total = '';
    if (spoolGroups.has(key)) {
      const sum = (data || []).reduce((a, d) => a + (Number(d.length) || 0), 0);
      total = ` · ${M.fmtNum(Math.round(sum * 100) / 100)} m`;
    }
    const cls = spoolGroups.has(key) ? 'grp-title grp-spool' : 'grp-title';
    return `<span class="${cls}">${esc(groupTitles.get(key) || key)}</span><span class="count">${count}${total}</span>`;
  }

  function attach(host) {
    grid = Wiring.grid.create('wires', {
      host,
      label: 'wire list',
      columns: columns(),
      editTarget: 'wire',
      maxHeight: 'min(78vh, 1100px)',
      groupBy: true,
      groupHeader,
      rowAttrs: (d) => ({ id: `row-${U.domId(d.id)}`, link: d.id, cls: [d.kind === 'core' ? 'is-core' : ''] }),
      toolbar: { placeholder: 'Wire, terminal, function, note' },
      filters: [
        { key: 'scope', label: 'Cabling', options: Wiring.cabinetScope.OPTIONS, test: (d, v) => d.scope === v },
        { key: 'spool', label: 'Spool', options: [{ value: '', label: 'All spools' }], dynamic: true, test: (d, v) => d.spool === v }
      ],
      groupings: { label: 'Group by', options: GROUPINGS, onChange: () => { if (lastModel) grid.setRows(rowsOf(lastModel), { reorder: true }); } },
      searchText: (d) => [d.tag, d.fn, d.fromName, d.toName, d.typeText, d.section, d.color, d.colorName, d.status, d.note, d.cable, d.zone, d.ferFrom, d.ferTo, d.markerCarrier].join(' ')
    });
  }

  function update(model) {
    lastModel = model;
    if (!grid) return;
    grid.setFilterOptions('spool', spoolOptions(model));
    grid.setRows(rowsOf(model));
  }

  return { attach, update, typeText, ferrule, tagOrder, markerOf };
})();
