window.Wiring = window.Wiring || {};

// Cabinet 3D section. three.js (vendor/) is loaded on the first visit, as ES modules through
// engine/three-boot.js, and the view is built then; while the section is hidden the view draws
// nothing. A link with data-wire3d="84" (the 3D links of the wire and cable lists, href #3d)
// opens the section with that wire, core or cable in the wire finder (cabinet3d-find.js). The
// wires carry the lengths of the lists (model.js), which the detail card and the kept list show.
Wiring.section3d = (function () {
  'use strict';

  // three.js r187 as ES modules (import map in wiring.html), bound to the global THREE namespace
  // by engine/three-boot.js.
  // Colour management is on (three's default): sRGB colours are made linear for the lighting and
  // the views write sRGB.
  // Resolved against this script's own URL: import() from a classic script in an opaque-origin
  // page (a sandboxed microsite) has no base URL and refuses a relative specifier.
  const BOOT = new URL('./three-boot.js', (document.currentScript && document.currentScript.src) || document.baseURI).href;

  let container = null;
  let loading = null;
  let view = null;
  let visible = false;
  let pendingWire = null;
  let links = null;
  let context = null;

  function loadThree() {
    if (!loading) {
      loading = window.THREE && THREE.OrbitControls ? Promise.resolve() : import(BOOT);
      // the experimental WebGPU renderer, when chosen (cabinet3d-webgpu.js), before the stage
      if (Wiring.cabinet3dWebgpu) loading = loading.then(() => Wiring.cabinet3dWebgpu.prepare());
      // A failed load is tried again on the next visit.
      loading.catch(() => { loading = null; });
    }
    return loading;
  }

  function setStatus(text) {
    const el = container.querySelector('.c3d-display-status');
    if (el) el.textContent = text;
  }

  function start() {
    setStatus('Loading the 3D view');
    Wiring.shell.setBadge('3d', 'loading', '', 'three.js is loading');
    loadThree().then(() => {
      setStatus('');
      Wiring.shell.setBadge('3d', '', '');
      if (view) return;
      try {
        view = Wiring.cabinet3dView.init(container, context) || { show() {}, hide() {} };
      } catch (err) {
        view = { show() {}, hide() {} };
        setStatus(`The 3D view could not be built: ${err.message}`);
        Wiring.shell.setBadge('3d', 'error', 'error', err.message);
        console.error('Cabinet 3D failed', err);
        return;
      }
      if (links && view.setLengths) view.setLengths(links);
      if (visible) {
        view.show();
        applyPending();
      } else {
        view.hide();
      }
    }, (err) => {
      // Browsers do not load ES modules from file:// pages.
      setStatus(location.protocol === 'file:'
        ? 'The 3D view needs the local server (three.js loads as ES modules): open the page through ./wiring.sh'
        : `three.js did not load (${err.message}); expected in vendor/three-0.187.0/.`);
      Wiring.shell.setBadge('3d', 'error', 'error', err.message);
    });
  }

  function applyPending() {
    if (pendingWire === null || !view || !view.findWire) return;
    const text = pendingWire;
    pendingWire = null;
    view.findWire(text);
  }

  function show() {
    visible = true;
    if (view) {
      view.show();
      applyPending();
    } else {
      start();
    }
  }

  // Runs before the link navigates to #3d (capture phase, so a table that stops the click
  // still lets it through); a click that opens a new tab or window is left alone.
  function onWireLink(e) {
    if (e.defaultPrevented || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[data-wire3d]');
    if (!a) return;
    pendingWire = a.dataset.wire3d;
    if (visible) applyPending();
  }

  function hide() {
    visible = false;
    if (view) view.hide();
  }

  // ctx: { meter: { get, save } } for the multimeter results (cabinet3d-measure.js).
  function attach(el, ctx) {
    container = el;
    context = ctx || null;
    document.addEventListener('click', onWireLink, true);
    Wiring.shell.register('3d', {
      show,
      hide,
      onData: (info) => {
        links = info.model ? info.model.links : null;
        if (view && view.setLengths && links) view.setLengths(links);
        if (view && view.refreshMeasure) view.refreshMeasure();
      },
      beforePrint: () => { if (view && view.snapshot) view.snapshot(); },
      afterPrint: () => { if (view && view.clearSnapshot) view.clearSnapshot(); }
    });
  }

  return { attach, stage: () => (view && view.stage) || null, loadThree };
})();
