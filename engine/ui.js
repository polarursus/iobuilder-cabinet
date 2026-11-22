window.Wiring = window.Wiring || {};

Wiring.ui = (function () {
  'use strict';

  const STATE_CLASS = {
    ordered: 'pill-ok',
    proposed: 'pill-info',
    planned: 'pill-muted',
    open: 'pill-warn',
    'in kit?': 'pill-warn'
  };

  const LENGTH_CLASS = {
    routed: 'len-route',
    estimated: 'len-est',
    measured: 'len-ok',
    factory: 'len-fixed',
    'to verify': 'len-check'
  };

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function domId(s) {
    return String(s).replace(/[^A-Za-z0-9_-]/g, '_');
  }

  function pill(text) {
    return `<span class="pill ${STATE_CLASS[text] || 'pill-muted'}">${esc(text)}</span>`;
  }

  function okPill(ok, yes, no) {
    return `<span class="pill ${ok ? 'pill-ok' : 'pill-warn'}">${esc(ok ? yes || 'OK' : no || 'check')}</span>`;
  }

  function swatch(color) {
    return `<span class="swatch sw-${esc(color)}" aria-hidden="true"></span>`;
  }

  function fieldAttrs(target, id, name) {
    return `id="${target}-${domId(id)}-${name}" data-target="${target}" data-id="${esc(id)}" data-field="${name}"`;
  }

  // Accepts decimal comma or point and spaces as thousands separators. Returns '' for an
  // empty field and NaN for text that is not a number.
  function parseDecimal(raw) {
    const s = String(raw ?? '').replace(/[\s\u00a0]/g, '').replace(',', '.');
    if (s === '') return '';
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function csvNum(n) {
    return n === null || n === undefined || n === '' ? '' : String(n).replace('.', Wiring.settings.get('csv.decimal', '.'));
  }

  function restoreFocus(fn) {
    const active = document.activeElement && document.activeElement.id;
    fn();
    if (active) {
      const el = document.getElementById(active);
      if (el) el.focus();
    }
  }

  return { esc, domId, pill, okPill, swatch, fieldAttrs, parseDecimal, csvNum, restoreFocus, LENGTH_CLASS };
})();
