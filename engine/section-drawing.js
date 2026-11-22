window.Wiring = window.Wiring || {};

// Drawing section: the sheet tabs, the JointJS paper of the wiring sheets, the cabinet layout
// sheet, zoom and label tools and sheet printing. The paper is mounted on the first visit and
// only drawn while the section is visible (a hidden paper has no size to fit and no text to
// measure); data changes made meanwhile are applied when it is shown again.
Wiring.sectionDrawing = (function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const sheetDefs = Wiring.sheets;
  const LABEL_MODES = [
    { mode: 'detail', text: 'Labels: full' },
    { mode: 'id', text: 'Labels: number' },
    { mode: 'off', text: 'Labels: off' }
  ];
  const FONT_FACES = [
    '400 12px "Barlow Semi Condensed"',
    '600 13px "Barlow Semi Condensed"',
    '400 10px "IBM Plex Mono"',
    '500 10px "IBM Plex Mono"',
    '600 12px "IBM Plex Mono"'
  ];
  // Width in CSS pixels of a sheet printed on A3 landscape (diagram.js prints at the same width).
  const PRINT_WIDTH_PX = 1480;

  // app: { model(), state(), cab, calc, onLayoutChange, setRowsHot, revealRow }
  let app = null;
  let activeSheet = '1';
  let drawnSheet = null;
  let visible = false;
  let diagramReady = false;
  let mountTried = false;
  let mounting = null;
  let labelModeIndex = 0;
  // 'refresh' (wire attributes) or 'redraw' (whole sheet) waiting for the next show.
  let stale = null;
  // The zoom follows the viewport width until the user zooms; then it is kept.
  let fitMode = true;
  let cabinetZoomBeforePrint = null;
  // Pan, zoom and detail card of the cabinet sheet (cabinet-interact.js).
  let cabinetInteract = null;

  const sheetDef = (id) => sheetDefs.find((s) => s.id === id);
  const isCabinet = () => sheetDef(activeSheet).kind === 'cabinet';
  const isMap = () => !!sheetDef(activeSheet).map;
  const routeOf = (id) => Wiring.shellSections.routeOfSheet(id);

  function updateZoomReadout(z) {
    $('zoom-value').textContent = `${Math.round(z * 100)}%`;
  }

  function renderTabs() {
    const U = Wiring.ui;
    $('sheet-tabs').innerHTML = sheetDefs.map((s) => `<a role="tab" id="tab-${s.id}" href="#${routeOf(s.id)}" data-sheet="${s.id}"
      aria-label="Sheet ${s.id}: ${U.esc(s.short)}" title="${U.esc(s.title)}" aria-controls="drawing-area"><span class="tab-no">/${s.id}</span> <span class="tab-name">${U.esc(s.short)}</span></a>`).join('');
    markTabs();
  }

  // Updated in place, so a tab activated from the keyboard keeps the focus.
  function markTabs() {
    $('drawing-area').setAttribute('aria-labelledby', `tab-${activeSheet}`);
    $('sheet-tabs').querySelectorAll('[role="tab"]').forEach((tab) => {
      const on = tab.dataset.sheet === activeSheet;
      tab.setAttribute('aria-selected', String(on));
      if (on) tab.removeAttribute('tabindex');
      else tab.setAttribute('tabindex', '-1');
    });
  }

  function syncTools() {
    const cabinet = isCabinet();
    $('viewport').hidden = cabinet;
    $('cabinet-viewport').hidden = !cabinet;
    $('label-mode').disabled = cabinet;
    $('reset-layout').disabled = cabinet || isMap();
    $('legend').hidden = cabinet;
    $('drawing-hint').hidden = isMap() || cabinet;
    const drill = cabinet && sheetDef(activeSheet).variant === 'drill';
    $('cabinet-hint').hidden = !cabinet || drill;
    $('drill-hint').hidden = !drill;
    $('map-hint').hidden = !isMap();
  }

  function fit() {
    stopCabinetGesture();
    if (isCabinet()) updateZoomReadout(Wiring.cabinetView.fit($('cabinet-viewport')));
    else if (diagramReady) Wiring.diagram.fit();
  }

  function draw(withFit) {
    syncTools();
    if (cabinetInteract) cabinetInteract.popup.hide();
    const model = app.model();
    if (isCabinet()) {
      Wiring.cabinetView.render(model, app.cab, app.calc, sheetDef(activeSheet));
      drawnSheet = activeSheet;
    } else if (diagramReady) {
      Wiring.diagram.showSheet(model, app.state(), activeSheet);
      drawnSheet = activeSheet;
      if (isMap() && app.onMapDrawn) app.onMapDrawn();
    }
    if (withFit) fit();
    else if (isCabinet()) updateZoomReadout(Wiring.cabinetView.getZoom());
  }

  function waitForFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const loads = Promise.all(FONT_FACES.map((f) => document.fonts.load(f).catch(() => null)));
    return Promise.race([loads, new Promise((resolve) => setTimeout(resolve, 2000))]);
  }

  function mountDiagram() {
    if (!window.joint) {
      $('paper').innerHTML = '<p class="paper-error">The drawing engine (vendor/joint-4.0.4.min.js) did not load. Tables and the cabinet layout still work.</p>';
      return;
    }
    const firstWiring = isCabinet() ? '1' : activeSheet;
    Wiring.diagram.mount($('paper'), $('viewport'), app.model(), app.state(), firstWiring, {
      onLayoutChange: app.onLayoutChange,
      onWireHot: app.setRowsHot,
      onWireClick: app.revealRow,
      onZoom: updateZoomReadout,
      onUserZoom: () => { fitMode = false; }
    });
    if (labelModeIndex) Wiring.diagram.setLabelMode(LABEL_MODES[labelModeIndex].mode);
    diagramReady = true;
    drawnSheet = firstWiring;
    if (sheetDef(firstWiring).map && app.onMapDrawn) app.onMapDrawn();
  }

  // Mounts the paper once the drawing fonts are in (text is measured when it is drawn); a
  // section left before that is mounted on its next visit.
  function ensureMounted() {
    if (mountTried) return Promise.resolve(true);
    if (!mounting) mounting = waitForFonts();
    return mounting.then(() => {
      if (!visible) return false;
      if (!mountTried) {
        mountTried = true;
        mountDiagram();
      }
      return true;
    });
  }

  function selectSheet(id) {
    if (!sheetDef(id) || id === activeSheet) return false;
    activeSheet = id;
    Wiring.storage.setPref('activeSheet', id);
    markTabs();
    return true;
  }

  function show(sec) {
    visible = true;
    const changed = selectSheet(sec.sheet);
    syncTools();
    ensureMounted().then((ok) => {
      if (!ok || !visible) return;
      const model = app.model();
      if (changed) fitMode = true;
      if (drawnSheet !== activeSheet || stale === 'redraw') {
        draw(fitMode);
      } else {
        if (stale === 'refresh' && diagramReady && !isCabinet()) Wiring.diagram.refresh(model);
        if (fitMode) fit();
      }
      stale = null;
    });
  }

  function hide() {
    visible = false;
    if (diagramReady) Wiring.diagram.hidePopup();
    if (cabinetInteract) cabinetInteract.popup.hide();
  }

  // Wire attributes changed (wire list edits).
  function refresh(model) {
    if (!diagramReady) return;
    if (visible && !isCabinet()) Wiring.diagram.refresh(model);
    else if (stale !== 'redraw') stale = 'refresh';
  }

  // The whole sheet must be drawn again (state replaced, layout reset).
  function redraw(withFit) {
    if (visible && (diagramReady || isCabinet())) draw(!!withFit);
    else stale = 'redraw';
  }

  function zoomBy(factor) {
    fitMode = false;
    if (isCabinet()) {
      if (cabinetInteract) cabinetInteract.panzoom.zoomBy(factor, true);
      else updateZoomReadout(Wiring.cabinetView.setZoom(Wiring.cabinetView.getZoom() * factor));
    } else if (diagramReady) {
      Wiring.diagram.zoomBy(factor);
    }
  }

  function zoomFit() {
    fitMode = true;
    fit();
  }

  function stopCabinetGesture() {
    if (cabinetInteract) cabinetInteract.panzoom.stop();
  }

  function zoomActual() {
    fitMode = false;
    stopCabinetGesture();
    if (isCabinet()) updateZoomReadout(Wiring.cabinetView.setZoom(1));
    else if (diagramReady) Wiring.diagram.setZoom(1);
  }

  // Keys on a focused viewport: + and - zoom, 0 fits the sheet, 1 shows it at 100 %; the
  // arrow keys scroll it.
  function onViewportKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = { '+': () => zoomBy(1.2), '=': () => zoomBy(1.2), '-': () => zoomBy(1 / 1.2), '0': zoomFit, '1': zoomActual }[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  }

  function attachCabinetInteraction() {
    if (!Wiring.cabinetInteract || !Wiring.sheetPanZoom) return;
    const viewport = $('cabinet-viewport');
    cabinetInteract = Wiring.cabinetInteract.attach({
      viewport,
      host: $('drawing-area'),
      model: () => app.model(),
      calc: () => app.calc,
      getZoom: () => Wiring.cabinetView.getZoom(),
      setZoom: (z) => {
        const applied = Wiring.cabinetView.setZoom(z);
        updateZoomReadout(applied);
        return applied;
      },
      limits: () => Wiring.cabinetView.limits(),
      onUserZoom: () => { fitMode = false; },
      onPreviewZoom: updateZoomReadout
    });
  }

  function beforePrint() {
    stopCabinetGesture();
    if (isCabinet()) {
      cabinetZoomBeforePrint = Wiring.cabinetView.getZoom();
      Wiring.cabinetView.setZoom(PRINT_WIDTH_PX / sheetDef(activeSheet).width);
    } else if (diagramReady) {
      Wiring.diagram.printMode(true);
    }
  }

  function afterPrint() {
    if (isCabinet()) {
      if (cabinetZoomBeforePrint !== null) updateZoomReadout(Wiring.cabinetView.setZoom(cabinetZoomBeforePrint));
      cabinetZoomBeforePrint = null;
    } else if (diagramReady) {
      Wiring.diagram.printMode(false);
    }
  }

  function bindTools() {
    // Tab list keys: arrows move the focus, Home and End go to the first and last tab, Space
    // opens the focused tab like Enter.
    $('sheet-tabs').addEventListener('keydown', (e) => {
      const tabs = [...$('sheet-tabs').querySelectorAll('[role="tab"]')];
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const next = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
      if (e.key === ' ') {
        e.preventDefault();
        tabs[i].click();
      } else if (next !== undefined) {
        e.preventDefault();
        tabs[next].focus();
      }
    });
    $('zoom-in').addEventListener('click', () => zoomBy(1.2));
    $('zoom-out').addEventListener('click', () => zoomBy(1 / 1.2));
    $('zoom-fit').addEventListener('click', zoomFit);
    $('zoom-100').addEventListener('click', zoomActual);
    $('label-mode').addEventListener('click', (e) => {
      labelModeIndex = (labelModeIndex + 1) % LABEL_MODES.length;
      const m = LABEL_MODES[labelModeIndex];
      e.currentTarget.textContent = m.text;
      if (diagramReady) Wiring.diagram.setLabelMode(m.mode);
    });
    $('print').addEventListener('click', () => window.print());
    $('viewport').addEventListener('keydown', onViewportKey);
    $('cabinet-viewport').addEventListener('keydown', onViewportKey);
  }

  function attach(appApi) {
    app = appApi;
    const saved = Wiring.storage.getPref('activeSheet', '1');
    activeSheet = sheetDef(saved) ? saved : '1';
    renderTabs();
    syncTools();
    Wiring.cabinetView.mount($('cabinet-host'));
    attachCabinetInteraction();
    bindTools();
    Wiring.shell.register('drawing', { show, hide, beforePrint, afterPrint, route: () => routeOf(activeSheet) });
  }

  return {
    attach,
    refresh,
    redraw,
    setHot: (id, on) => { if (diagramReady) Wiring.diagram.setHot(id, on); },
    setState: (s) => { if (diagramReady) Wiring.diagram.setState(s); },
    activeSheet: () => activeSheet,
    isMap
  };
})();
