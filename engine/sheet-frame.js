window.Wiring = window.Wiring || {};

// Drawing frame shared by the JointJS sheets and the cabinet SVG: border, zone grid
// (columns 1..8, rows A..E) and the title block in the lower right corner.
Wiring.sheetFrame = (function () {
  'use strict';

  const MARGIN = 18;
  const OUTER = 4;
  const COLS = 8;
  const ROWS = 5;
  const TB_W = 540;
  const TB_H = 114;

  function zoneOf(sheet, x, y) {
    const innerW = sheet.width - 2 * MARGIN;
    const innerH = sheet.height - 2 * MARGIN;
    const col = Math.min(COLS, Math.max(1, Math.floor(((x - MARGIN) / innerW) * COLS) + 1));
    const row = Math.min(ROWS, Math.max(1, Math.floor(((y - MARGIN) / innerH) * ROWS) + 1));
    return `${String.fromCharCode(64 + row)}${col}`;
  }

  function titleCells(meta, sheet, count) {
    return [
      { x: 0, y: 0, w: 150, h: 42, value: meta.company, cls: 's-company' },
      { x: 150, y: 0, w: 390, h: 42, label: 'TITLE', value: meta.title, cls: 's-title' },
      { x: 0, y: 42, w: 150, h: 36, label: 'DRAWING NO.', value: meta.drawingNo, cls: 's-mono' },
      { x: 150, y: 42, w: 230, h: 36, label: 'SHEET CONTENT', value: sheet.title },
      { x: 380, y: 42, w: 70, h: 36, label: 'REV.', value: meta.revision, cls: 's-mono' },
      { x: 450, y: 42, w: 90, h: 36, label: 'SHEET', value: `${sheet.id} / ${count}`, cls: 's-mono' },
      { x: 0, y: 78, w: 150, h: 36, label: 'DATE', value: meta.date, cls: 's-mono' },
      { x: 150, y: 78, w: 230, h: 36, label: 'PROJECT', value: meta.project },
      { x: 380, y: 78, w: 160, h: 36, label: 'STATUS', value: meta.state, cls: 's-mono' }
    ];
  }

  // Returns plain SVG primitives: { tag, attrs, text? } with SVG attribute names.
  function primitives(meta, sheet, count) {
    const W = sheet.width;
    const H = sheet.height;
    const out = [];
    const zoneText = (x, y, text) => out.push({
      tag: 'text',
      attrs: { x, y, class: 's-zone', 'text-anchor': 'middle', 'dominant-baseline': 'central' },
      text
    });

    out.push({ tag: 'rect', attrs: { x: OUTER, y: OUTER, width: W - 2 * OUTER, height: H - 2 * OUTER, class: 's-outer' } });
    out.push({ tag: 'rect', attrs: { x: MARGIN, y: MARGIN, width: W - 2 * MARGIN, height: H - 2 * MARGIN, class: 's-frame' } });

    const innerW = W - 2 * MARGIN;
    const innerH = H - 2 * MARGIN;
    for (let i = 0; i < COLS; i++) {
      const cx = MARGIN + (innerW * (i + 0.5)) / COLS;
      zoneText(cx, (OUTER + MARGIN) / 2, String(i + 1));
      zoneText(cx, H - (OUTER + MARGIN) / 2, String(i + 1));
      if (i > 0) {
        const x = MARGIN + (innerW * i) / COLS;
        out.push({ tag: 'line', attrs: { x1: x, y1: OUTER, x2: x, y2: MARGIN, class: 's-tick' } });
        out.push({ tag: 'line', attrs: { x1: x, y1: H - MARGIN, x2: x, y2: H - OUTER, class: 's-tick' } });
      }
    }
    for (let j = 0; j < ROWS; j++) {
      const cy = MARGIN + (innerH * (j + 0.5)) / ROWS;
      const letter = String.fromCharCode(65 + j);
      zoneText((OUTER + MARGIN) / 2, cy, letter);
      zoneText(W - (OUTER + MARGIN) / 2, cy, letter);
      if (j > 0) {
        const y = MARGIN + (innerH * j) / ROWS;
        out.push({ tag: 'line', attrs: { x1: OUTER, y1: y, x2: MARGIN, y2: y, class: 's-tick' } });
        out.push({ tag: 'line', attrs: { x1: W - MARGIN, y1: y, x2: W - OUTER, y2: y, class: 's-tick' } });
      }
    }

    const tx = W - MARGIN - TB_W;
    const ty = H - MARGIN - TB_H;
    titleCells(meta, sheet, count).forEach((c) => {
      out.push({ tag: 'rect', attrs: { x: tx + c.x, y: ty + c.y, width: c.w, height: c.h, class: 's-cell' } });
      if (c.label) {
        out.push({ tag: 'text', attrs: { x: tx + c.x + 7, y: ty + c.y + 11, class: 's-label', 'dominant-baseline': 'central' }, text: c.label });
      }
      out.push({
        tag: 'text',
        attrs: { x: tx + c.x + 7, y: ty + c.y + (c.label ? c.h - 12 : c.h / 2), class: c.cls || 's-value', 'dominant-baseline': 'central' },
        text: c.value
      });
    });
    return out;
  }

  function titleBlockRect(sheet) {
    return { x: sheet.width - MARGIN - TB_W, y: sheet.height - MARGIN - TB_H, w: TB_W, h: TB_H };
  }

  return { primitives, zoneOf, titleBlockRect };
})();
