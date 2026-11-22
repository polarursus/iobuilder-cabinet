window.Wiring = window.Wiring || {};

// Tables of the generated pages (contents, terminal diagrams, cable and device lists, BOM):
// row heights from wrapped cell text, pagination with the header repeated on every page and
// '(continued)' group rows, and a jumper column drawn as bars between bridged terminals.
Wiring.schematicTable = (function () {
  'use strict';

  const TX = () => Wiring.schematicText;
  const F = () => Wiring.schematicFrame;
  const SIZE = 1.9;
  const LINE = 2.45;
  const PAD = 1.5;
  const HEAD_H = 5;
  const GROUP_H = 5.2;
  const SEP_H = 1.2;

  // A cell holds at most col.wrap lines. Each entry of an array value starts a line of its own
  // and wraps onto further lines while lines are left for the entries after it.
  function cellLines(col, value) {
    if (value === undefined || value === null || value === '') return [];
    if (col.kind === 'bridge') return [];
    const size = col.size || SIZE;
    const maxW = col.w - 2 * PAD + 0.4;
    const max = col.wrap || 1;
    if (!Array.isArray(value)) return TX().wrap(String(value), size, maxW, max, col.bold);
    const parts = value.filter(Boolean).slice(0, max);
    const lines = [];
    parts.forEach((v, i) => {
      const left = max - lines.length - (parts.length - 1 - i);
      lines.push(...TX().wrap(String(v), size, maxW, Math.max(1, left), col.bold));
    });
    return lines;
  }

  function rowHeight(columns, row) {
    if (row.type === 'group') return GROUP_H;
    if (row.type === 'sep') return SEP_H;
    const n = Math.max(1, ...columns.map((c) => cellLines(c, row.cells[c.key]).length));
    return n * LINE + PAD;
  }

  // Splits rows into pages of at most `height` mm (header excluded). A separator never opens
  // a page (it uses the slack below the table), and a group title never closes one.
  function paginate(columns, rows, height) {
    const pages = [];
    let cur = [];
    let used = 0;
    let group = null;
    rows.forEach((row) => {
      const h = rowHeight(columns, row);
      if (cur.length && used + h > height && !(row.type === 'sep' && used + h <= height + SEP_H + 0.1)) {
        const carried = cur[cur.length - 1].type === 'group' ? cur.pop() : null;
        if (cur.length) pages.push(cur);
        cur = carried ? [carried] : [];
        used = carried ? GROUP_H : 0;
        if (group && row.type !== 'group' && !carried) {
          const cont = Object.assign({}, group, { text: `${group.text} (continued)` });
          cur.push(cont);
          used += GROUP_H;
        }
      }
      if (row.type === 'group') group = row;
      cur.push(row);
      used += h;
    });
    if (cur.length) pages.push(cur);
    return pages;
  }

  function text(x, y, value, size, o) {
    return Object.assign({ t: 'text', x, y, text: String(value), size, anchor: 'start', vb: 'top' }, o || {});
  }

  // Draws one page of rows inside box { x, y, w } (page coordinates).
  function render(columns, rows, box, opts) {
    const o = opts || {};
    const out = [];
    const xs = [box.x];
    columns.forEach((c) => xs.push(xs[xs.length - 1] + c.w));
    const right = xs[xs.length - 1];
    let y = box.y;
    out.push({ t: 'rect', x: box.x, y, w: right - box.x, h: HEAD_H, fillColor: '#e4e7eb' });
    columns.forEach((c, i) => {
      const x = c.align === 'right' ? xs[i + 1] - PAD : xs[i] + PAD;
      out.push(text(x, y + HEAD_H / 2, TX().fit(c.title, SIZE, c.w - 2 * PAD, true), SIZE, { bold: true, vb: 'mid', anchor: c.align === 'right' ? 'end' : 'start' }));
    });
    out.push({ t: 'line', x1: box.x, y1: y, x2: right, y2: y, s: 'cell' });
    y += HEAD_H;
    out.push({ t: 'line', x1: box.x, y1: y, x2: right, y2: y, s: 'cell' });
    const top = box.y;
    const spans = [[top, y]];
    rows.forEach((row) => {
      const h = rowHeight(columns, row);
      if (row.type === 'row') spans.push([y, y + h]);
      if (row.type === 'group') {
        out.push(text(box.x + PAD, y + h / 2, TX().fit(row.text, 2.2, right - box.x - 2 * PAD, true), 2.2, { bold: true, vb: 'mid' }));
        y += h;
        out.push({ t: 'line', x1: box.x, y1: y, x2: right, y2: y, s: 'thin' });
        return;
      }
      if (row.type === 'sep') {
        out.push({ t: 'rect', x: box.x, y, w: right - box.x, h, fillColor: '#c9ced4' });
        y += h;
        return;
      }
      columns.forEach((c, i) => {
        if (c.kind === 'bridge') {
          bridgeCell(out, row.cells[c.key], xs[i], y, c.w, h);
          return;
        }
        const lines = cellLines(c, row.cells[c.key]);
        const size = c.size || SIZE;
        lines.forEach((l, k) => {
          const x = c.align === 'right' ? xs[i + 1] - PAD : xs[i] + PAD + (row.indent && i === (o.indentCol || 0) ? 3 : 0);
          out.push(text(x, y + PAD / 2 + 0.25 + k * LINE, l, size, { bold: row.bold || c.bold, anchor: c.align === 'right' ? 'end' : 'start' }));
        });
      });
      y += h;
      out.push({ t: 'line', x1: box.x, y1: y, x2: right, y2: y, s: row.strong ? 'thin' : 'grid' });
    });
    // Column rules run through header and data rows only; group titles span the full width.
    xs.forEach((x, i) => {
      if (i === 0 || i === xs.length - 1) {
        out.push({ t: 'line', x1: x, y1: top, x2: x, y2: y, s: 'cell' });
        return;
      }
      spans.forEach(([a, b]) => out.push({ t: 'line', x1: x, y1: a, x2: x, y2: b, s: 'grid' }));
    });
    out.push({ t: 'line', x1: box.x, y1: y, x2: right, y2: y, s: 'cell' });
    return { prims: out, bottom: y };
  }

  // marks: [{ lane, first, last }]: dot per bridged terminal, bar towards its neighbours.
  function bridgeCell(out, marks, x, y, w, h) {
    (marks || []).forEach((m) => {
      const cx = x + 3 + m.lane * 4;
      const cy = y + h / 2;
      out.push({ t: 'circle', cx, cy, r: 0.6, s: null, fill: true });
      if (!m.first) out.push({ t: 'line', x1: cx, y1: y, x2: cx, y2: cy, s: 'bold' });
      if (!m.last) out.push({ t: 'line', x1: cx, y1: cy, x2: cx, y2: y + h, s: 'bold' });
    });
  }

  const AREA_BOX = () => ({ x: F().AREA.x, y: F().AREA.y + 2, w: F().AREA.w });
  const AREA_HEIGHT = () => F().AREA.h - 4 - HEAD_H;

  return { paginate, render, AREA_BOX, AREA_HEIGHT };
})();
