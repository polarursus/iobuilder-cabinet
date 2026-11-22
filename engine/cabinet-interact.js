window.Wiring = window.Wiring || {};

// Pointer handling of the cabinet layout sheet (/7, cabinet-view.js): pan and zoom as on the
// other sheets (sheet-panzoom.js) and the detail card of the devices and terminal blocks it
// draws (elements with data-ref; terminal blocks also carry data-rail and data-index of their
// place in the calculated rail).
Wiring.cabinetInteract = (function () {
  'use strict';

  // ctx: { viewport, host, model(), calc(), getZoom(), setZoom(z), limits(), onUserZoom(),
  //        onPreviewZoom(z) }
  function attach(ctx) {
    const I = () => Wiring.sheetInfo;
    const content = () => ctx.viewport.querySelector('svg') || ctx.viewport.firstElementChild;

    function targetAt(el) {
      const node = el && el.closest ? el.closest('[data-ref]') : null;
      if (!node) return null;
      const model = ctx.model();
      const ref = node.getAttribute('data-ref');
      const railId = node.getAttribute('data-rail');
      if (railId) {
        const rail = (ctx.calc().rails || []).find((r) => r.id === railId);
        const item = rail ? rail.placed[Number(node.getAttribute('data-index'))] : null;
        if (item && item.kind === 'part') {
          return { key: `${railId}:${node.getAttribute('data-index')}`, info: () => I().describeTerminal(model, item, railId) };
        }
      }
      if (!model.devices.some((d) => d.id === ref)) return null;
      return { key: `dev:${ref}`, info: () => I().describeDevice(model, ref, {}) };
    }

    const popup = Wiring.sheetPopup.attach(ctx.viewport, ctx.host, { targetAt });
    const panzoom = Wiring.sheetPanZoom.attach(ctx.viewport, {
      content,
      getZoom: ctx.getZoom,
      setZoom: ctx.setZoom,
      limits: ctx.limits,
      isBlank: (el) => !targetAt(el),
      onUserZoom: ctx.onUserZoom,
      onPreviewZoom: ctx.onPreviewZoom,
      onGesture: (phase) => (phase === 'wheel' ? popup.hide() : popup.suspend(phase === 'start'))
    });

    // A tap shows the card of what it hit; a mouse shows it by pointing.
    ctx.viewport.addEventListener('click', (e) => {
      if (panzoom.pointerType() !== 'touch' || panzoom.consumed()) return;
      popup.toggleAt(targetAt(e.target), e.clientX, e.clientY);
    });

    return { panzoom, popup };
  }

  return { attach };
})();
