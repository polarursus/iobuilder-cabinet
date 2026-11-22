window.Wiring = window.Wiring || {};

// A4 landscape drawing frame of the schematic set (ISO 5457 margins: 20 mm filing margin on the
// left, 10 mm elsewhere): column bands 0-9 on top and bottom, row letters A-F on both sides and
// the title block along the bottom edge. Page-definition coordinates are mm inside the drawing
// area, origin at its top left corner.
Wiring.schematicFrame = (function () {
  'use strict';

  const FRAME = { x1: 20, y1: 10, x2: 287, y2: 200 };
  const BAND = 5;
  const TITLE_H = 24;
  const AREA = { x: FRAME.x1 + BAND, y: FRAME.y1 + BAND, w: FRAME.x2 - FRAME.x1 - 2 * BAND, h: FRAME.y2 - FRAME.y1 - TITLE_H - 2 * BAND };
  const COLS = 10;
  const ROWS = 6;
  const COL_W = AREA.w / COLS;
  const ROW_H = AREA.h / ROWS;
  const T = Wiring.schematicText;

  const columnOf = (x) => Math.min(COLS - 1, Math.max(0, Math.floor(x / COL_W)));
  const toPage = (x, y) => [AREA.x + x, AREA.y + y];

  function text(x, y, value, size, o) {
    return Object.assign({ t: 'text', x, y, text: String(value), size, anchor: 'start', vb: 'mid' }, o || {});
  }

  function bands(out) {
    const yTop = FRAME.y1 + BAND / 2;
    const yBottom = AREA.y + AREA.h + BAND / 2;
    for (let i = 0; i < COLS; i++) {
      const cx = AREA.x + (i + 0.5) * COL_W;
      out.push(text(cx, yTop, i, 2.5, { anchor: 'middle' }));
      out.push(text(cx, yBottom, i, 2.5, { anchor: 'middle' }));
      if (i > 0) {
        const x = AREA.x + i * COL_W;
        out.push({ t: 'line', x1: x, y1: FRAME.y1, x2: x, y2: AREA.y, s: 'cell' });
        out.push({ t: 'line', x1: x, y1: AREA.y + AREA.h, x2: x, y2: AREA.y + AREA.h + BAND, s: 'cell' });
      }
    }
    for (let j = 0; j < ROWS; j++) {
      const cy = AREA.y + (j + 0.5) * ROW_H;
      const letter = String.fromCharCode(65 + j);
      out.push(text(FRAME.x1 + BAND / 2, cy, letter, 2.5, { anchor: 'middle' }));
      out.push(text(FRAME.x2 - BAND / 2, cy, letter, 2.5, { anchor: 'middle' }));
      if (j > 0) {
        const y = AREA.y + j * ROW_H;
        out.push({ t: 'line', x1: FRAME.x1, y1: y, x2: AREA.x, y2: y, s: 'cell' });
        out.push({ t: 'line', x1: AREA.x + AREA.w, y1: y, x2: FRAME.x2, y2: y, s: 'cell' });
      }
    }
  }

  function cell(out, x, y, w, h, label, value, o) {
    const opt = o || {};
    out.push({ t: 'rect', x, y, w, h, s: 'cell' });
    if (label) out.push(text(x + 1.2, y + 1.6, label, 1.5, { vb: 'mid' }));
    if (value === undefined || value === null || value === '') return;
    const size = opt.size || 2.5;
    const shown = T.fit(value, size, w - 2.6, opt.bold);
    const vy = label ? y + h - Math.min(3.2, h / 2 - 0.6) : y + h / 2;
    const anchor = opt.center ? 'middle' : 'start';
    out.push(text(opt.center ? x + w / 2 : x + 1.4, vy, shown, size, { bold: opt.bold, anchor }));
  }

  // meta: data.js meta; page: { title, number, count }.
  function titleBlock(out, meta, page) {
    const y = FRAME.y2 - TITLE_H;
    const r = TITLE_H / 3;
    cell(out, 20, y, 44, 2 * r, 'COMPANY', meta.company, { bold: true, size: 3.0 });
    cell(out, 20, y + 2 * r, 44, r, 'STATUS', meta.state);
    cell(out, 64, y, 40, r, 'DATE', meta.date);
    cell(out, 64, y + r, 40, r, 'DRAWN', meta.drawn || '');
    cell(out, 64, y + 2 * r, 40, r, 'CHECKED', meta.checked || '');
    cell(out, 104, y, 56, r, 'PROJECT', meta.project);
    cell(out, 160, y, 56, r, 'DOCUMENT', meta.title);
    cell(out, 104, y + r, 112, 2 * r, 'PAGE CONTENT', page.title, { bold: true, size: 3.6 });
    cell(out, 216, y, 46, 2 * r, 'DRAWING NO.', meta.drawingNo, { bold: true, size: 3.0 });
    cell(out, 216, y + 2 * r, 46, r, 'REVISION', meta.revision);
    cell(out, 262, y, 25, 2 * r, 'PAGE', page.number, { bold: true, size: 5, center: true });
    cell(out, 262, y + 2 * r, 25, r, '', `of ${page.count}`, { center: true, size: 2.4 });
  }

  // Function texts above column ranges: [{ from, to, text }] in column numbers (to exclusive).
  function headers(out, list) {
    (list || []).forEach((h) => {
      const x1 = AREA.x + h.from * COL_W + 1.5;
      const x2 = AREA.x + h.to * COL_W - 1.5;
      const shown = T.fit(h.text, 2.2, x2 - x1);
      out.push(text((x1 + x2) / 2, AREA.y + 3.4, shown, 2.2, { anchor: 'middle' }));
      out.push({ t: 'poly', pts: [[x1, AREA.y + 4.8], [x1, AREA.y + 6.2], [x2, AREA.y + 6.2], [x2, AREA.y + 4.8]], s: 'thin' });
    });
  }

  function frame(meta, page) {
    const out = [];
    out.push({ t: 'rect', x: FRAME.x1, y: FRAME.y1, w: FRAME.x2 - FRAME.x1, h: FRAME.y2 - FRAME.y1, s: 'frame' });
    out.push({ t: 'rect', x: AREA.x, y: AREA.y, w: AREA.w, h: AREA.h, s: 'cell' });
    out.push({ t: 'line', x1: FRAME.x1, y1: AREA.y + AREA.h + BAND, x2: FRAME.x2, y2: AREA.y + AREA.h + BAND, s: 'cell' });
    bands(out);
    titleBlock(out, meta, page);
    return out;
  }

  // Order of '/page.column' references: by page, then by column.
  function compareRefs(a, b) {
    const [pa, ca] = String(a).slice(1).split('.').map(Number);
    const [pb, cb] = String(b).slice(1).split('.').map(Number);
    return pa - pb || ca - cb;
  }

  return { frame, headers, columnOf, toPage, compareRefs, AREA };
})();
