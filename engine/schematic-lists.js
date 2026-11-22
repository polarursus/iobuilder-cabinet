window.Wiring = window.Wiring || {};

// Generated pages of the schematic set besides the terminal diagrams: cover sheet, table of
// contents, cable list, device list and the bill of materials summary. Row builders return
// table rows for Wiring.schematicTable.
Wiring.schematicLists = (function () {
  'use strict';

  const F = () => Wiring.schematicFrame;
  const TX = () => Wiring.schematicText;
  const CI = () => Wiring.schematicCircuit;
  const devOf = (ref) => String(ref).slice(0, Math.max(0, String(ref).indexOf('.')));
  const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true });

  const TOC_COLUMNS = [
    { key: 'page', title: 'Page', w: 14, align: 'right' },
    { key: 'title', title: 'Content', w: 80 },
    { key: 'kind', title: 'Type', w: 32 },
    { key: 'devices', title: 'Devices and strips', w: 131, wrap: 2 }
  ];
  const CABLE_COLUMNS = [
    { key: 'cable', title: 'Cable', w: 16, bold: true },
    { key: 'desc', title: 'Name, type / core and function', w: 96, wrap: 3 },
    { key: 'cores', title: 'Cores mm\u00b2', w: 24 },
    { key: 'len', title: 'Length', w: 13, align: 'right' },
    { key: 'from', title: 'From', w: 38 },
    { key: 'to', title: 'To', w: 38 },
    { key: 'pages', title: 'Drawn at', w: 32, wrap: 2 }
  ];
  const DEVICE_COLUMNS = [
    { key: 'des', title: 'Designation', w: 19, bold: true },
    { key: 'name', title: 'Name', w: 46, wrap: 2 },
    { key: 'type', title: 'Type and part', w: 104, wrap: 3 },
    { key: 'loc', title: 'Location', w: 30, wrap: 2 },
    { key: 'pages', title: 'Drawn at', w: 34, wrap: 2 },
    { key: 'state', title: 'State', w: 24 }
  ];
  // Customer edition: the type without the purchasing part text and without the order state.
  const DEVICE_COLUMNS_CUSTOMER = [
    { key: 'des', title: 'Designation', w: 19, bold: true },
    { key: 'name', title: 'Name', w: 50, wrap: 2 },
    { key: 'type', title: 'Type', w: 124, wrap: 3 },
    { key: 'loc', title: 'Location', w: 30, wrap: 2 },
    { key: 'pages', title: 'Drawn at', w: 34, wrap: 2 }
  ];
  const BOM_COLUMNS = [
    { key: 'item', title: 'Item', w: 92, wrap: 2 },
    { key: 'mfr', title: 'Manufacturer part / specification', w: 78, wrap: 2 },
    { key: 'qty', title: 'Qty', w: 14, align: 'right' },
    { key: 'unit', title: 'Unit', w: 18 },
    { key: 'supplier', title: 'Supplier', w: 33, wrap: 2 },
    { key: 'status', title: 'Status', w: 22 }
  ];
  const KIND_TITLES = {
    cover: 'Cover sheet', toc: 'Contents', circuit: 'Circuit diagram', terminals: 'Terminal diagram',
    cables: 'Cable list', devices: 'Device list', bom: 'Bill of materials'
  };

  function tocRows(pages) {
    return pages.map((p) => ({ type: 'row', cells: { page: String(p.number), title: p.title, kind: KIND_TITLES[p.kind] || p.kind, devices: p.contents || '' } }));
  }

  const fmtNum = (n) => (n === null || n === undefined || n === '' ? '' : String(Math.round(Number(n) * 100) / 100));

  function cableRows(ctx, refOfPort) {
    const rows = [];
    ctx.data.cables.forEach((c) => {
      const conns = ctx.conns.filter((x) => x.cable === c);
      const ports = conns.flatMap((x) => {
        const pick = ctx.ends.get(x.tag);
        return [pick.from, pick.to].filter(Boolean);
      });
      const pages = [...new Set(ports.map((p) => p.page.number))].sort((a, b) => a - b).map((n) => `/${n}`).join(' ');
      const fromDevs = [...new Set(conns.map((x) => devOf(x.from)))].map((d) => `-${d}`).join(', ');
      const toDevs = [...new Set(conns.map((x) => devOf(x.to)))].map((d) => `-${d}`).join(', ');
      rows.push({
        type: 'row', strong: false, bold: false,
        cells: {
          cable: `-${c.id}`, desc: [c.name, c.spec], cores: Wiring.schematicAnnot.coreListing(c) || (c.mode === 'bundle' ? 'cable' : ''),
          len: c.length ? `${fmtNum(c.length)} m` : '', from: fromDevs, to: toDevs, pages
        }
      });
      if (c.mode === 'cores' || conns.some((x) => x.type === 'bundle core')) {
        conns.forEach((x, i) => {
          const pick = ctx.ends.get(x.tag);
          rows.push({
            type: 'row', indent: true, strong: i === conns.length - 1,
            cells: {
              desc: x.fn && x.fn !== x.core ? `${x.core}  ${x.fn}` : String(x.core), cores: fmtNum(x.mm2),
              from: CI().targetText(ctx, x.from), to: CI().targetText(ctx, x.to),
              pages: [...new Set([pick.from, pick.to].map((p) => (p ? refOfPort(p) : '?')))].join(' ')
            }
          });
        });
      } else {
        rows[rows.length - 1].strong = true;
      }
    });
    return rows;
  }

  function deviceRows(ctx, refsOfDevice) {
    const M = Wiring.model || {};
    const groups = M.DEVICE_GROUPS || [{ key: null, title: 'Devices' }];
    const locations = new Map((M.LOCATIONS || []).map((l) => [l.key, l.title]));
    const typeOf = (d) => (ctx.edition === 'customer' ? d.type : [d.type, d.part]);
    const rows = [];
    groups.forEach((g) => {
      const list = ctx.data.devices.filter((d) => (g.key === null ? true : d.group === g.key));
      if (!list.length) return;
      rows.push({ type: 'group', text: `${g.title}${g.classes ? ` (${g.classes})` : ''}` });
      list.slice().sort((a, b) => natural(a.id, b.id)).forEach((d) => rows.push({
        type: 'row',
        cells: {
          des: `-${d.id}`, name: d.name, type: typeOf(d), loc: locations.get(d.location || 'plate') || d.location || 'plate',
          pages: refsOfDevice(d.id).join(' ') || 'not drawn', state: d.state || ''
        }
      }));
    });
    const known = new Set(groups.map((g) => g.key));
    const rest = ctx.data.devices.filter((d) => groups[0].key !== null && !known.has(d.group));
    if (rest.length) {
      rows.push({ type: 'group', text: 'Other devices' });
      rest.forEach((d) => rows.push({ type: 'row', cells: { des: `-${d.id}`, name: d.name, type: typeOf(d), loc: d.location || 'plate', pages: refsOfDevice(d.id).join(' '), state: d.state || '' } }));
    }
    return rows;
  }

  // Purchasing rows: with the page state (stock, bill of materials edits) when the set is built
  // inside the wiring page, else with the defaults of bom-defaults.js.
  function bomRows(ctx) {
    const W = Wiring;
    if (!W.model || !W.bom || !W.materials || !W.sheets) return null;
    const state = ctx.state || W.model.emptyState();
    const model = W.model.build(ctx.data, W.sheets, state, { lengths: W.cabinetLengths ? W.cabinetLengths.lengths() : null });
    const mat = W.materials.compute(model, ctx.calc, ctx.cab, state);
    const bom = W.bom.build(model, mat, ctx.state ? ctx.state.bom : null);
    const rows = [];
    bom.groups.forEach((g) => {
      rows.push({ type: 'group', text: g });
      bom.rows.filter((r) => r.group === g).forEach((r) => rows.push({
        type: 'row',
        cells: { item: r.item, mfr: r.mfrPart || r.spec || '', qty: fmtNum(r.qty), unit: r.unit || '', supplier: r.supplier || '', status: r.status || '' }
      }));
    });
    return rows;
  }

  function text(x, y, value, size, o) {
    return Object.assign({ t: 'text', x, y, text: String(value), size, anchor: 'middle', vb: 'top' }, o || {});
  }

  function cover(ctx, page) {
    const A = F().AREA;
    const m = ctx.meta;
    const out = F().frame(m, page);
    const cx = A.x + A.w / 2;
    out.push(text(cx, A.y + 14, m.company || '', 5, { bold: true }));
    out.push(text(cx, A.y + 24, m.project || '', 4));
    out.push(text(cx, A.y + 40, TX().fit(m.title || '', 7.5, A.w - 20, true), 7.5, { bold: true }));
    out.push(text(cx, A.y + 52, 'Electrical schematic', 4.5));
    const rows = [
      ['Drawing number', m.drawingNo], ['Revision', m.revision], ['Date', m.date], ['Status', m.state],
      ['Pages', String(page.count)], ['Devices', String(ctx.data.devices.length)],
      ['Conductors', `${ctx.data.wires.length} single wires, ${ctx.data.cables.length} cables`]
    ];
    const tx = cx - 55;
    let y = A.y + 66;
    rows.forEach(([k, v]) => {
      out.push({ t: 'rect', x: tx, y, w: 110, h: 6.4, s: 'grid' });
      out.push(text(tx + 2, y + 3.2, k, 2.4, { anchor: 'start', vb: 'mid' }));
      out.push(text(tx + 40, y + 3.2, v || '', 2.6, { anchor: 'start', vb: 'mid', bold: true }));
      y += 6.4;
    });
    out.push(text(cx, y + 6, 'Designations per IEC 81346-2, graphical symbols per IEC 60617, terminal markings per EN 60445,', 2.2));
    out.push(text(cx, y + 9.4, 'documentation per IEC 61082-1. Cross-references give page.column; conductors are numbered as in the wire list.', 2.2));
    const rx = A.x + A.w - 150;
    const ry = A.y + A.h - 22;
    const cols = [['Rev.', 18], ['Date', 26], ['Change', 66], ['Drawn', 20], ['Checked', 20]];
    out.push(text(rx, ry - 4, 'Revisions', 2.4, { anchor: 'start', bold: true }));
    let x = rx;
    const vals = [m.revision, m.date, m.state || '', m.drawn || '', m.checked || ''];
    cols.forEach(([title, w], i) => {
      out.push({ t: 'rect', x, y: ry, w, h: 6, fillColor: '#e4e7eb' });
      out.push({ t: 'rect', x, y: ry, w, h: 6, s: 'grid' });
      out.push({ t: 'rect', x, y: ry + 6, w, h: 6, s: 'grid' });
      out.push(text(x + 1.5, ry + 3, title, 1.9, { anchor: 'start', vb: 'mid', bold: true }));
      out.push(text(x + 1.5, ry + 9, TX().fit(vals[i] || '', 1.9, w - 3), 1.9, { anchor: 'start', vb: 'mid' }));
      x += w;
    });
    return out;
  }

  return { tocRows, cableRows, deviceRows, bomRows, cover, TOC_COLUMNS, CABLE_COLUMNS, DEVICE_COLUMNS, DEVICE_COLUMNS_CUSTOMER, BOM_COLUMNS };
})();
