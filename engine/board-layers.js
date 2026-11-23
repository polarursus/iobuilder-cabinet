window.Wiring = window.Wiring || {};

// Layer view of a board (section-board.js): the SVG of every layer, exported on one page frame
// (tools/pcb-view-export.py), stacked in one box and drawn through one shared viewBox, so they
// stay aligned and sharp at any zoom. Each layer has its own colour (the SVGs draw in
// currentColor), opacity and visibility. Wheel zooms at the pointer, drag pans, double click fits
// the board; a click on a part selects it. highlight(refs) outlines parts from the positions
// (page millimetres, as the SVGs).
Wiring.boardLayers = (function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function create(view, list, base, manifest, positions, onPick) {
    view.innerHTML = '';
    list.innerHTML = '';
    const page = manifest.page || { viewBox: [0, 0, 297, 210] };
    const o = manifest.outline || { x0: page.viewBox[0], y0: page.viewBox[1], x1: page.viewBox[2], y1: page.viewBox[3] };
    let vb = [o.x0, o.y0, o.x1 - o.x0, o.y1 - o.y0];
    const svgs = [];
    const overlay = document.createElementNS(NS, 'svg');
    overlay.setAttribute('class', 'bv-hl');

    function apply() {
      // The viewBox keeps the box's aspect ratio, so a page millimetre maps the same on every layer.
      const r = view.getBoundingClientRect();
      const aspect = r.width && r.height ? r.width / r.height : 1.5;
      const cx = vb[0] + vb[2] / 2;
      const cy = vb[1] + vb[3] / 2;
      let w = vb[2];
      let h = vb[3];
      if (w / h > aspect) h = w / aspect;
      else w = h * aspect;
      vb = [cx - w / 2, cy - h / 2, w, h];
      const text = vb.map((v) => v.toFixed(3)).join(' ');
      svgs.forEach((s) => s.setAttribute('viewBox', text));
      overlay.setAttribute('viewBox', text);
    }

    function fit() {
      const m = 6;
      vb = [o.x0 - m, o.y0 - m, o.x1 - o.x0 + 2 * m, o.y1 - o.y0 + 2 * m];
      apply();
    }

    // Page millimetres under a client point.
    function toPage(x, y) {
      const r = view.getBoundingClientRect();
      return [vb[0] + ((x - r.left) / r.width) * vb[2], vb[1] + ((y - r.top) / r.height) * vb[3]];
    }

    const rows = manifest.layers.map((layer, i) => {
      const holder = document.createElement('div');
      holder.className = 'bv-layer';
      holder.style.color = layer.colour;
      holder.style.opacity = layer.opacity;
      holder.hidden = !layer.on;
      holder.style.zIndex = String(i + 1);
      view.appendChild(holder);
      fetch(`${base}/${layer.file}`).then((r) => (r.ok ? r.text() : '')).then((text) => {
        holder.innerHTML = text.replace(/^[\s\S]*?(<svg)/, '$1');
        const svg = holder.querySelector('svg');
        if (!svg) return;
        svg.setAttribute('preserveAspectRatio', 'none');
        svgs.push(svg);
        apply();
      });
      return { layer, holder };
    });
    overlay.setAttribute('preserveAspectRatio', 'none');
    overlay.style.zIndex = String(rows.length + 2);
    view.appendChild(overlay);
    svgs.push(overlay);

    list.innerHTML = rows.map(({ layer }, i) => `<li>
        <label><input type="checkbox" data-layer="${i}" ${layer.on ? 'checked' : ''}> <span class="bv-swatch" style="background:${esc(layer.colour)}"></span>${esc(layer.id)}</label>
        <input type="color" data-colour="${i}" value="${esc(layer.colour)}" aria-label="Colour of ${esc(layer.id)}">
        <input type="range" data-opacity="${i}" min="0" max="1" step="0.05" value="${layer.opacity}" aria-label="Opacity of ${esc(layer.id)}">
      </li>`).join('');
    list.addEventListener('input', (e) => {
      const t = e.target;
      const row = rows[Number(t.dataset.layer ?? t.dataset.colour ?? t.dataset.opacity)];
      if (!row) return;
      if (t.dataset.layer !== undefined) row.holder.hidden = !t.checked;
      if (t.dataset.colour !== undefined) {
        row.holder.style.color = t.value;
        t.closest('li').querySelector('.bv-swatch').style.background = t.value;
      }
      if (t.dataset.opacity !== undefined) row.holder.style.opacity = t.value;
    });

    view.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [px, py] = toPage(e.clientX, e.clientY);
      const k = Math.exp((e.deltaY > 0 ? 1 : -1) * 0.15);
      vb = [px - (px - vb[0]) * k, py - (py - vb[1]) * k, vb[2] * k, vb[3] * k];
      apply();
    }, { passive: false });
    let drag = null;
    view.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, vb: vb.slice(), moved: false };
      view.setPointerCapture(e.pointerId);
    });
    view.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const r = view.getBoundingClientRect();
      const dx = ((e.clientX - drag.x) / r.width) * drag.vb[2];
      const dy = ((e.clientY - drag.y) / r.height) * drag.vb[3];
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 3) drag.moved = true;
      vb = [drag.vb[0] - dx, drag.vb[1] - dy, drag.vb[2], drag.vb[3]];
      apply();
    });
    view.addEventListener('pointerup', (e) => {
      const was = drag;
      drag = null;
      if (!was || was.moved || !onPick) return;
      const [px, py] = toPage(e.clientX, e.clientY);
      const hit = positions.filter((p) => p.box && px >= p.box[0] && px <= p.box[2] && py >= p.box[1] && py <= p.box[3])
        .sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]))[0];
      if (hit) onPick(hit.ref);
    });
    view.addEventListener('dblclick', fit);
    if (typeof window.ResizeObserver === 'function') new ResizeObserver(apply).observe(view);

    // Outlines the parts and brings them into view (zooming out only when they do not fit).
    function highlight(refs) {
      overlay.innerHTML = '';
      const found = positions.filter((p) => refs.includes(p.ref) && p.box);
      if (!found.length) return 0;
      const pad = 0.6;
      found.forEach((p) => {
        const [x0, y0, x1, y1] = p.box;
        const rect = document.createElementNS(NS, 'rect');
        rect.setAttribute('x', x0 - pad);
        rect.setAttribute('y', y0 - pad);
        rect.setAttribute('width', x1 - x0 + 2 * pad);
        rect.setAttribute('height', y1 - y0 + 2 * pad);
        rect.setAttribute('class', p.side === 'B' ? 'bv-hl-box bv-hl-back' : 'bv-hl-box');
        overlay.appendChild(rect);
        const label = document.createElementNS(NS, 'text');
        label.setAttribute('x', x0);
        label.setAttribute('y', y0 - 1.2);
        label.setAttribute('class', 'bv-hl-text');
        label.textContent = p.ref;
        overlay.appendChild(label);
      });
      const xs = found.flatMap((p) => [p.box[0], p.box[2]]);
      const ys = found.flatMap((p) => [p.box[1], p.box[3]]);
      const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const inside = b[0] >= vb[0] && b[2] <= vb[0] + vb[2] && b[1] >= vb[1] && b[3] <= vb[1] + vb[3];
      if (!inside) {
        const w = Math.max(vb[2], b[2] - b[0] + 20);
        const h = Math.max(vb[3], b[3] - b[1] + 20);
        vb = [(b[0] + b[2]) / 2 - w / 2, (b[1] + b[3]) / 2 - h / 2, w, h];
        apply();
      }
      return found.length;
    }

    fit();
    return { fit, highlight };
  }

  return { create };
})();
