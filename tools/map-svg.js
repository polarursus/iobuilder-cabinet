// Standalone SVG of the overview connection map: the drawing frame plus the parts of
// engine/map-parts.js, with the page stylesheet embedded, laid out as on the JointJS paper.
// Used by tools/check-map.js --svg.
'use strict';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (v) => (typeof v === 'number' ? String(Math.round(v * 100) / 100) : v);

function element(p) {
  const attrs = Object.entries(p.attrs || {}).map(([k, v]) => `${k}="${esc(num(v))}"`).join(' ');
  return p.text === undefined ? `<${p.tag} ${attrs}/>` : `<${p.tag} ${attrs}>${esc(p.text)}</${p.tag}>`;
}

// Polyline with corners rounded to radius r, as the 'rounded' JointJS connector draws them.
function pathOf(points, r) {
  let d = `M ${num(points[0][0])} ${num(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1];
    const [cx, cy] = points[i];
    const [nx, ny] = points[i + 1];
    const l1 = Math.hypot(cx - px, cy - py);
    const l2 = Math.hypot(nx - cx, ny - cy);
    const k = Math.min(r, l1 / 2, l2 / 2);
    const a = [cx - ((cx - px) / (l1 || 1)) * k, cy - ((cy - py) / (l1 || 1)) * k];
    const b = [cx + ((nx - cx) / (l2 || 1)) * k, cy + ((ny - cy) / (l2 || 1)) * k];
    d += ` L ${num(a[0])} ${num(a[1])} Q ${num(cx)} ${num(cy)} ${num(b[0])} ${num(b[1])}`;
  }
  const last = points[points.length - 1];
  return `${d} L ${num(last[0])} ${num(last[1])}`;
}

// Point and direction at a distance along a polyline (negative: from its end).
function along(points, distance) {
  const pts = distance < 0 ? points.slice().reverse() : points;
  let left = Math.abs(distance);
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1];
    const [x2, y2] = pts[i];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (left <= len || i === pts.length - 1) {
      const t = len ? Math.min(1, left / len) : 0;
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, vertical: Math.abs(x2 - x1) < 1e-6 };
    }
    left -= len;
  }
  return { x: pts[0][0], y: pts[0][1], vertical: false };
}

function render(scene, model, css) {
  const W = global.Wiring;
  const parts = W.mapParts.build(scene, model);
  const def = W.sheets.find((s) => s.map) || W.sheets[0];
  const sheet = Object.assign({}, def, W.mapView ? W.mapView.sheetSize(scene) : {
    width: scene.width + 2 * parts.offset,
    height: scene.height + 2 * parts.offset - W.sheetFrame.titleBlockRect({ width: 0, height: 0 }).y
  });
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}" height="${sheet.height}" viewBox="0 0 ${sheet.width} ${sheet.height}">`);
  out.push(`<style>${css}</style>`);
  out.push(`<rect x="0" y="0" width="${sheet.width}" height="${sheet.height}" fill="#ffffff"/>`);
  out.push(`<g class="joint-type-wiring-sheet">${W.sheetFrame.primitives(model.meta, sheet, model.sheetDefs.length).map(element).join('')}</g>`);
  out.push(`<g class="joint-type-wiring-sheet">${parts.backdrop.map(element).join('')}</g>`);
  parts.blocks.forEach((b) => {
    out.push(`<g class="joint-element joint-type-wiring-mapblock" data-id="${esc(b.id)}" transform="translate(${num(b.x)} ${num(b.y)})">${b.prims.map(element).join('')}</g>`);
  });
  out.push(`<g class="joint-type-wiring-sheet">${parts.overlay.map(element).join('')}</g>`);
  parts.wires.forEach((w) => {
    const d = pathOf(w.points, 3);
    const tags = w.tags.map((t) => {
      const at = along(w.points, t.distance);
      const rot = at.vertical ? ` transform="rotate(-90 ${num(at.x)} ${num(at.y)})"` : '';
      return `<text class="w-label m-tag" x="${num(at.x)}" y="${num(at.y)}" text-anchor="middle" dominant-baseline="central"${rot}>${esc(t.text)}</text>`;
    }).join('');
    out.push(`<g class="joint-link joint-type-wiring-mapwire" data-id="${esc(w.id)}"><title>${esc(w.tip)}</title>`
      + `<path class="w-halo" fill="none" d="${d}"/><path class="${w.classes.line}" fill="none" d="${d}"/><path class="${w.classes.stripe}" fill="none" d="${d}"/>${tags}</g>`);
  });
  out.push('</svg>');
  return out.join('\n');
}

module.exports = { render };
