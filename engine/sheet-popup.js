window.Wiring = window.Wiring || {};

// Detail card of the drawing sheets, in a corner of the viewport so it does not cover the
// drawing: the top right one, or the next corner that leaves the pointer uncovered. A mouse or
// pen shows it by pointing (it keeps its content while the target stays the same); touch
// screens show it on a tap through showAt(). It closes when the pointer leaves, on Escape, on
// a tap elsewhere and while the sheet is panned or zoomed.
//
// attach(viewport, host, opts): host is the positioned element the card lives in;
// opts.targetAt(element) returns { key, info: () => sheetInfo description } or null;
// opts.onHide(target) runs when a shown card closes.
Wiring.sheetPopup = (function () {
  'use strict';

  // Gap between two targets that does not close the card, so it does not flicker between
  // neighbouring pins and wires.
  const GRACE_MS = 90;
  // Distance of the card from the viewport edges, and the margin around it that the pointer
  // must keep for the card to stay in a corner.
  const INSET = 8;
  const POINTER_GAP = 12;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function chipHtml(d) {
    if (!d.chip) return '';
    if (d.wire) return `<span class="swatch sw-${esc(d.chip)}" aria-hidden="true"></span>`;
    return `<span class="hc-chip ${esc(d.chip)}" aria-hidden="true"></span>`;
  }

  function pinsHtml(d) {
    if (!d.pins || !d.pins.length) return '';
    const rows = d.pins.map((p) => {
      const ends = p.ends.length ? p.ends : [{ tag: '', color: '', far: '' }];
      return ends.map((e, i) => `<tr${p.hot ? ' class="is-hot"' : ''}>
          <th scope="row">${i ? '' : esc(p.pin)}</th>
          <td>${e.color ? `<span class="swatch sw-${esc(e.color)}" aria-hidden="true"></span>` : ''}${esc(e.tag)}</td>
          <td>${esc(e.far)}</td></tr>`).join('');
    }).join('');
    return `<table class="hc-pins"><thead><tr><th scope="col">Pin</th><th scope="col">Wire</th><th scope="col">Other end</th></tr></thead><tbody>${rows}</tbody></table>`
      + (d.more ? `<p class="hc-more">+ ${d.more} more pin${d.more === 1 ? '' : 's'} with wires</p>` : '');
  }

  function cardHtml(d) {
    return `<p class="hc-kicker">${chipHtml(d)}${esc(d.kicker)}</p>
      <p class="hc-title">${esc(d.title)}</p>
      ${d.rows.length ? `<dl class="hc-rows">${d.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
      ${pinsHtml(d)}
      ${d.hint ? `<p class="hc-hint">${esc(d.hint)}</p>` : ''}`;
  }

  function attach(viewport, host, opts) {
    const card = document.createElement('div');
    card.className = 'hover-card sheet-card';
    card.hidden = true;
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    host.appendChild(card);

    let current = null;
    let touchMode = false;
    let frame = 0;
    let graceTimer = 0;
    let suspended = false;

    // The visible part of the viewport inside its scroll bars: it may reach below the window.
    function visibleRect() {
      const r = viewport.getBoundingClientRect();
      const x0 = r.left + viewport.clientLeft;
      const y0 = r.top + viewport.clientTop;
      const left = Math.max(x0, 0);
      const top = Math.max(y0, 0);
      const right = Math.min(x0 + viewport.clientWidth, window.innerWidth || r.right);
      const bottom = Math.min(y0 + viewport.clientHeight, window.innerHeight || r.bottom);
      return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
    }

    // Top right, top left, bottom right, bottom left: the first corner whose card leaves the
    // pointer (x, y) uncovered; the top right one when every corner covers it.
    function place(x, y) {
      const h0 = host.getBoundingClientRect();
      const vp = visibleRect();
      card.style.maxWidth = `${Math.max(180, Math.min(360, vp.width - 2 * INSET))}px`;
      card.style.maxHeight = `${Math.max(120, vp.height - 2 * INSET)}px`;
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const lefts = [Math.max(vp.left + INSET, vp.right - INSET - w), vp.left + INSET];
      const tops = [vp.top + INSET, Math.max(vp.top + INSET, vp.bottom - INSET - h)];
      const corners = [[lefts[0], tops[0]], [lefts[1], tops[0]], [lefts[0], tops[1]], [lefts[1], tops[1]]];
      const clear = ([cx, cy]) => x < cx - POINTER_GAP || x > cx + w + POINTER_GAP || y < cy - POINTER_GAP || y > cy + h + POINTER_GAP;
      const [cx, cy] = corners.find(clear) || corners[0];
      card.style.left = `${cx - h0.left}px`;
      card.style.top = `${cy - h0.top}px`;
    }

    function show(target, x, y) {
      clearTimeout(graceTimer);
      if (!current || current.key !== target.key) {
        const d = target.info();
        if (!d) return;
        if (touchMode && target.touchHint) d.hint = target.touchHint;
        if (!touchMode && target.mouseHint) d.hint = target.mouseHint;
        card.innerHTML = cardHtml(d);
        if (current && opts.onHide) opts.onHide(current);
        current = target;
      }
      card.hidden = false;
      place(x, y);
    }

    function hide() {
      clearTimeout(graceTimer);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (!current) return;
      const was = current;
      current = null;
      card.hidden = true;
      if (opts.onHide) opts.onHide(was);
    }

    function hideSoon() {
      clearTimeout(graceTimer);
      if (current) graceTimer = setTimeout(hide, GRACE_MS);
    }

    viewport.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || suspended || e.buttons) return;
      const el = e.target;
      const x = e.clientX;
      const y = e.clientY;
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        touchMode = false;
        const target = opts.targetAt(el);
        if (target) show(target, x, y);
        else hideSoon();
      });
    });
    viewport.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') hideSoon();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && current) hide();
    });

    return {
      // A tap on a target: shows its card, or closes it when it already shows that target.
      // Returns true when the card is now open.
      toggleAt(target, x, y) {
        touchMode = true;
        if (!target || (current && current.key === target.key)) {
          hide();
          return false;
        }
        show(target, x, y);
        return true;
      },
      hide,
      // While suspended (a pan, pinch or drag in progress) pointing shows nothing.
      suspend(on) {
        suspended = !!on;
        if (on) hide();
      },
      key: () => (current ? current.key : null),
      isTouch: () => touchMode && !!current
    };
  }

  return { attach };
})();
