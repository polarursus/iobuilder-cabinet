window.Wiring = window.Wiring || {};

// Cabinet 3D section. three.js (vendor/) is loaded on the first visit, by adding its script
// tags once in order, and the view is built then; while the section is hidden the view draws
// nothing. A link with data-wire3d="84" (the 3D links of the wire and cable lists, href #3d)
// opens the section with that wire, core or cable in the wire finder (cabinet3d-find.js). The
// wires carry the lengths of the lists (model.js), which the detail card and the kept list show.
Wiring.section3d = (function () {
  'use strict';

  // Each script with the global it defines; a script whose global is already there is skipped.
  const SCRIPTS = [
    { src: 'vendor/three-0.147.0/three.min.js', ready: () => !!window.THREE },
    { src: 'vendor/three-0.147.0/OrbitControls.js', ready: () => !!(window.THREE && THREE.OrbitControls) },
    { src: 'vendor/three-0.147.0/CSS2DRenderer.js', ready: () => !!(window.THREE && THREE.CSS2DRenderer) },
    { src: 'vendor/three-0.147.0/GLTFLoader.js', ready: () => !!(window.THREE && THREE.GLTFLoader) }
  ];

  let container = null;
  let loading = null;
  let view = null;
  let visible = false;
  let pendingWire = null;
  let links = null;
  let context = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.async = false;
      el.dataset.lazy = '3d';
      el.onload = () => resolve();
      el.onerror = () => reject(new Error(`${src} did not load`));
      document.head.appendChild(el);
    });
  }

  function loadThree() {
    if (!loading) {
      // Colour management on: sRGB colours are turned linear for the lighting and the views
      // encode their output back to sRGB (cabinet3d-stage.js, board-3d.js).
      loading = SCRIPTS.reduce((p, s) => p.then(() => (s.ready() ? null : loadScript(s.src))), Promise.resolve())
        .then(() => { THREE.ColorManagement.legacyMode = false; });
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
      setStatus(`three.js did not load (${err.message}); expected in vendor/three-0.147.0/.`);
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
