(function () {
  'use strict';

  const M = Wiring.model;
  const U = Wiring.ui;
  const D = Wiring.sectionDrawing;
  const data = Wiring.data;
  const sheetDefs = Wiring.sheets;
  const cab = Wiring.cabinet;
  const $ = (id) => document.getElementById(id);

  const NUMERIC_FIELDS = ['length', 'onHand', 'rate', 'price', 'pack', 'qty'];
  const INVALID = Symbol('invalid');

  let state = null;
  let model = null;
  const calc = Wiring.cabinetCalc.compute(cab);
  const hasLayout = Wiring.settings.hasLayout();
  const hasRoutes = Wiring.settings.hasRoutes();
  const hasBom = Wiring.settings.hasBom();
  let lastMat = null;
  let lastBom = null;
  let saveTimer = null;
  let renderTimer = null;
  let refreshDiagram = false;
  let statusTimer = null;
  let bomView = Wiring.bomView.normalize(Wiring.storage.getPref('bomView', null));

  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => Wiring.storage.save(state), 250);
  }

  function persistNow(opts) {
    clearTimeout(saveTimer);
    Wiring.storage.save(state, opts);
  }

  function showSaveStatus(s) {
    const el = $('save-status');
    if (!el) return;
    el.textContent = s.text;
    el.className = `save-status save-${s.kind}`;
  }

  function showStatus(text) {
    const el = $('status');
    el.textContent = text;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { el.textContent = ''; }, 5000);
  }

  // The connection map takes about half a second to build, so its warnings join the list only
  // once the map is built: on the first visit of the map sheet, or when the browser is idle.
  let mapWarnings = false;

  function buildModel() {
    const lengths = Wiring.cabinetLengths ? Wiring.cabinetLengths.lengths() : null;
    const m = M.build(data, sheetDefs, state, { lengths });
    if (!hasLayout) m.warnings.unshift({ level: 'warn', text: 'No enclosure layout yet: the 3D view, the cabinet sheets, the conductor routes and lengths, the dimensioning, the thermal model and the purchasing quantities are not available. Lengths show as not known.' });
    else if (!hasRoutes) m.warnings.unshift({ level: 'warn', text: `Placement layout only: the enclosure and the parts are placed, no conductor is routed yet, so the conductor lengths, the thermal model and the purchasing quantities are not available. Lengths show as not known.${hasBom ? ' The bill of materials is a cost estimate: its wire and cable quantities are estimates, not orders.' : ''}` });
    else if (Wiring.cabinetLengths && !lengths) m.warnings.unshift({ level: 'error', text: 'The cabinet 3D layout failed, so the wire lengths are the estimates of data.js, not the routes: do not cut by them.' });
    if (Wiring.mapScene && mapWarnings) m.warnings = m.warnings.concat(Wiring.mapScene.warningsFor(sheetDefs));
    m.stats.warnings = m.warnings.length;
    return m;
  }

  function loadMapWarnings() {
    if (mapWarnings) return;
    mapWarnings = true;
    rebuild();
    U.restoreFocus(() => Wiring.tablesMisc.renderSummary($('summary'), $('warnings'), model));
    notifyData();
  }

  function rebuild() {
    model = buildModel();
  }

  // The shell updates the drawer counts and the sections that read the data.
  function notifyData() {
    Wiring.shell.dataChanged({ model, state, bom: lastBom });
  }

  // Filter bar, totals and the reset button of the purchasing list.
  function refreshBomBar() {
    if (!lastBom) return;
    Wiring.bomFilters.update($('bom-filters'), lastBom, bomView, Wiring.tablesBom.summary(lastBom));
    Wiring.tablesBom.renderTotals($('bom-totals'), $('bom-rate-input'), $('bom-usd-rate-input'), lastBom);
  }

  function renderBom() {
    if (!hasBom) {
      lastBom = null;
      notifyData();
      return;
    }
    lastBom = Wiring.bom.build(model, lastMat, state.bom);
    Wiring.tablesBom.update(lastBom, bomView);
    refreshBomBar();
    reapplyArmed();
    notifyData();
  }

  function setBomView(view) {
    bomView = Wiring.bomView.normalize(view);
    Wiring.storage.setPref('bomView', bomView);
    if (!lastBom) return;
    Wiring.tablesBom.setView(lastBom, bomView);
    refreshBomBar();
  }

  // The tables only receive their rows here; each one redraws the rows that changed.
  function renderTables() {
    U.restoreFocus(() => Wiring.tablesMisc.renderSummary($('summary'), $('warnings'), model));
    Wiring.tablesChecklist.update(model, state.checks);
    Wiring.tablesWires.update(model);
    Wiring.tablesMisc.update(model);
    if (hasBom) lastMat = Wiring.materials.compute(model, calc, cab, state);
    if (hasRoutes) Wiring.tablesMaterials.update(lastMat);
    renderBom();
    notifyData();
  }

  // Deferred so the element that receives focus next (Tab, click) is already focused and
  // can be restored after the tables are rebuilt.
  // While a pointer is down the render waits for pointerup, so the click that moved focus
  // away from the edited field still reaches its (not yet replaced) target.
  let pointerDown = false;
  let renderPending = false;

  let resetDiagram = false;

  function runRender() {
    renderPending = false;
    rebuild();
    renderTables();
    if (resetDiagram) D.redraw(false);
    else if (refreshDiagram) D.refresh(model);
    refreshDiagram = false;
    resetDiagram = false;
  }

  function scheduleRender(withDiagram, reset) {
    refreshDiagram = refreshDiagram || !!withDiagram;
    resetDiagram = resetDiagram || !!reset;
    renderPending = true;
    clearTimeout(renderTimer);
    if (!pointerDown) renderTimer = setTimeout(runRender, 0);
  }

  // Exports and print read the model: run a pending render first.
  function flushRender() {
    if (!renderPending) return;
    clearTimeout(renderTimer);
    runRender();
  }

  function onLayoutChange() {
    persist();
    scheduleRender(false);
  }

  // Only the primary button holds back rendering; menus and dropdowns can swallow the
  // matching pointerup, so the flag is also cleared when focus or visibility changes.
  function onPointerDown(e) {
    if (e.button === 0) pointerDown = true;
  }

  function releasePointer() {
    if (pointerDown) onPointerUp();
  }

  function onPointerUp() {
    pointerDown = false;
    if (renderPending) {
      clearTimeout(renderTimer);
      renderTimer = setTimeout(runRender, 0);
    }
  }

  function fillMeta() {
    const meta = data.meta;
    $('meta-no').textContent = meta.drawingNo;
    $('meta-rev').textContent = meta.revision;
    $('meta-date').textContent = meta.date;
    $('meta-state').textContent = meta.state;
  }

  function setRowsHot(id, on) {
    [`row-${U.domId(id)}`, `chk-row-${U.domId(id)}`].forEach((rowId) => {
      const row = document.getElementById(rowId);
      if (row) row.classList.toggle('is-hot', !!on);
    });
  }

  // Switches to the checklist (or the wire or cable list) and flashes the row.
  function revealRow(id) {
    const name = ['checklist', 'wires', 'cables'].find((n) => {
      const g = Wiring.grid.get(n);
      return g && g.has(id);
    });
    if (name) Wiring.grid.reveal(name, id);
  }

  // A typed or chosen value as the state stores it, '' for an emptied field, INVALID for text
  // that is not a number in a numeric field.
  function parseValue(field, raw) {
    if (typeof raw === 'boolean') return raw;
    if (NUMERIC_FIELDS.includes(field)) {
      const v = typeof raw === 'number' ? raw : U.parseDecimal(raw);
      if (v === '') return '';
      if (Number.isNaN(v) || v < 0 || (field === 'rate' && v === 0)) return INVALID;
      return v;
    }
    if (field === 'mm2') return Number(raw);
    return raw === null || raw === undefined ? '' : String(raw);
  }

  // Applies one field of a page input (tick box, exchange rate) to the state.
  function applyField(input) {
    const { target, id, field } = input.dataset;
    const value = input.type === 'checkbox' ? input.checked : parseValue(field, input.value);
    if (value === INVALID) {
      input.setAttribute('aria-invalid', 'true');
      showStatus(`"${input.value}" is not a number; the stored value is kept.`);
      return null;
    }
    input.removeAttribute('aria-invalid');
    return applyValue(target, id, field, value);
  }

  // Applies one value to the state. Returns 'bom' for BOM-only edits, 'full' when the tables
  // must be updated, null when nothing changed.
  function applyValue(target, id, field, value) {
    if (target === 'wire' || target === 'cable') {
      const bucket = target === 'cable' ? state.cableEdits : state.wireEdits;
      bucket[id] = Object.assign({}, bucket[id], { [field]: value === '' ? null : value });
      return 'full';
    }
    if (target === 'check') {
      const link = model ? model.links.find((l) => l.id === id) : null;
      state.checks[id] = link
        ? Object.assign({}, M.checkOf(state.checks, link), { [field]: value, at: M.connectionOf(link) })
        : Object.assign({}, state.checks[id], { [field]: value });
      return 'full';
    }
    if (target === 'stock') {
      if (value) state.stock[id] = value;
      else delete state.stock[id];
      return 'full';
    }
    if (target === 'bom') {
      state.bom = Wiring.bom.applyEdit(state.bom, id, field, value);
      return 'bom';
    }
    if (target === 'bom-rate') {
      state.bom = Object.assign({}, state.bom, { rate: value === '' ? null : value });
      return 'bom';
    }
    if (target === 'bom-usd-rate') {
      state.bom = Object.assign({}, state.bom, { usdRate: value === '' ? null : value });
      return 'bom';
    }
    return null;
  }

  function afterEdit(kind, target) {
    persist();
    if (kind === 'bom') renderBom();
    else scheduleRender(target === 'wire' || target === 'cable');
  }

  function onFieldChange(e) {
    const input = e.target.closest('[data-target]');
    if (!input) return;
    const kind = applyField(input);
    if (kind) afterEdit(kind, input.dataset.target);
  }

  // A cell edited in a data table (Wiring.grid 'grid-edit' event).
  function onGridEdit(e) {
    const d = e.detail;
    const value = parseValue(d.field, d.value);
    if (value === INVALID) {
      d.restore();
      showStatus(`"${d.value}" is not a number; the stored value is kept.`);
      return;
    }
    const kind = applyValue(d.target, d.id, d.field, value);
    if (kind) afterEdit(kind, d.target);
  }

  let hotRow = null;

  function onRowOver(e) {
    const row = e.target.closest('.tabulator-row[data-link]');
    const next = row && row.dataset.link ? row : null;
    if (next === hotRow) return;
    if (hotRow) {
      setRowsHot(hotRow.dataset.link, false);
      D.setHot(hotRow.dataset.link, false);
    }
    hotRow = next;
    if (hotRow) {
      setRowsHot(hotRow.dataset.link, true);
      D.setHot(hotRow.dataset.link, true);
    }
  }

  // Called after the storage layer merged this window's edits with another window's.
  // Edits made here since the last save are merged on top of the result.
  function adoptState(next, preMerge) {
    Wiring.grid.commitEdit();
    clearTimeout(saveTimer);
    const el = document.activeElement;
    if (el && el.dataset && el.dataset.target) applyField(el);
    const merged = preMerge ? Wiring.storage.merge3(preMerge, state, next) : next;
    state = Wiring.storage.normalize(merged);
    D.setState(state);
    Wiring.storage.save(state);
    scheduleRender(false, true);
  }

  // Keyboard shortcuts (Ctrl+P) and buttons must see the value being typed.
  function commitActiveField() {
    Wiring.grid.commitEdit();
    const el = document.activeElement;
    if (el && el.dataset && el.dataset.target && applyField(el)) {
      persist();
      scheduleRender(true);
    }
  }

  function resetSheetLayout() {
    const sheet = D.activeSheet();
    if (D.isMap()) return;
    delete state.positions[sheet];
    delete state.vertices[sheet];
    delete state.labels[sheet];
    persistNow();
    rebuild();
    renderTables();
    D.redraw(false);
    showStatus(`Layout of sheet ${sheet} reset.`);
  }

  function clearTicks() {
    state.checks = {};
    persistNow();
    rebuild();
    renderTables();
    showStatus('All ticks cleared.');
  }

  // Armed confirm buttons are keyed by action and id, so a button re-created by a
  // re-render stays armed.
  const armed = new Map();
  const armKey = (button) => `${button.dataset.action}:${button.dataset.id || ''}`;
  const findButton = (key) => {
    const [action, id] = key.split(/:(.*)/s);
    return [...document.querySelectorAll(`[data-action="${action}"]`)].find((b) => (b.dataset.id || '') === id) || null;
  };

  function reapplyArmed() {
    armed.forEach((entry, key) => {
      const b = findButton(key);
      if (b) {
        b.textContent = entry.label;
        b.classList.add('armed');
      }
    });
  }

  function confirmClick(button, action, label) {
    const key = armKey(button);
    if (armed.has(key)) {
      const entry = armed.get(key);
      clearTimeout(entry.timer);
      armed.delete(key);
      button.classList.remove('armed');
      button.textContent = entry.original;
      action();
      return;
    }
    const original = button.textContent;
    const text = label || 'Sure? Click again';
    button.textContent = text;
    button.classList.add('armed');
    armed.set(key, {
      original,
      label: text,
      timer: setTimeout(() => {
        armed.delete(key);
        const b = findButton(key);
        if (b) {
          b.textContent = original;
          b.classList.remove('armed');
        }
      }, 3000)
    });
  }

  function onAction(e) {
    const button = e.target.closest('[data-action]');
    if (!button) return;
    // The second click of a double click must not count as the confirmation.
    if (e.detail > 1) return;
    if (Wiring.appBom.onAction(button)) return;
    switch (button.dataset.action) {
      case 'print-section':
        window.print();
        break;
      case 'import-apply':
        Wiring.appFiles.applyImport();
        break;
      case 'import-cancel':
        Wiring.appFiles.cancelImport();
        break;
      case 'offer-apply':
        Wiring.appFiles.acceptOffer();
        break;
      case 'offer-download':
        Wiring.appFiles.downloadOffer();
        break;
      case 'offer-discard':
        confirmClick(button, Wiring.appFiles.discardOffer);
        break;
      case 'reset-layout':
        confirmClick(button, resetSheetLayout);
        break;
      case 'clear-ticks':
        confirmClick(button, clearTicks);
        break;
      default:
        break;
    }
  }

  // Commits the field being edited and saves. On pagehide the page is going away, so the
  // pending state is sent with a keepalive request; when it is only hidden it is sent now.
  function onPageHide(closing) {
    Wiring.grid.commitEdit();
    const el = document.activeElement;
    if (el && el.dataset && el.dataset.target) applyField(el);
    persistNow();
    if (closing) Wiring.storage.flushNow();
    else Wiring.storage.flushSoon();
  }

  // Replaces the whole state (import, recovered edits) and draws everything again.
  function replaceState(next, persistOpts) {
    state = next;
    if (persistOpts) persistNow(persistOpts);
    rebuild();
    renderTables();
    D.redraw(false);
  }

  function bindToolbar() {
    Wiring.appFiles.attach({
      state: () => state,
      model: () => model,
      commit: () => {
        commitActiveField();
        flushRender();
      },
      replace: replaceState,
      status: showStatus,
      calc,
      cab
    });
    Wiring.shell.onBeforePrint(() => {
      commitActiveField();
      flushRender();
    });
    window.addEventListener('pagehide', () => onPageHide(true));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        releasePointer();
        onPageHide(false);
      }
    });
    window.addEventListener('beforeunload', (e) => {
      Wiring.grid.commitEdit();
      const el = document.activeElement;
      if (el && el.dataset && el.dataset.target) {
        applyField(el);
        persistNow();
      }
      if (Wiring.storage.hasUnsaved()) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('pointercancel', onPointerUp, true);
    document.addEventListener('contextmenu', releasePointer, true);
    window.addEventListener('blur', releasePointer);
    document.body.addEventListener('change', onFieldChange);
    document.body.addEventListener('grid-edit', onGridEdit);
    document.body.addEventListener('click', onAction);
    document.body.addEventListener('mouseover', onRowOver);
  }

  function setModeTexts() {
    const shared = Wiring.storage.getMode() === 'server';
    $('hint-layout').textContent = shared ? `each sheet keeps its own layout in ${Wiring.storage.FILE}, shared by every window` : 'each sheet keeps its own layout in this browser';
    $('checklist-note').textContent = shared
      ? `One row per connection, grouped by sheet. Ticks are saved to ${Wiring.storage.FILE} and shown in every window.`
      : 'One row per connection, grouped by sheet. Ticks are kept in this browser and in the JSON export.';
  }

  function attachTables() {
    Wiring.tablesChecklist.attach($('checklist-table'), $('checklist-progress'));
    Wiring.tablesWires.attach($('wire-table'));
    Wiring.tablesMisc.attach({ cables: $('cable-table'), devices: $('device-table'), open: $('open-items') });
    Wiring.tablesMaterials.attach($('materials'));
    Wiring.tablesBom.attach($('bom-table'), {
      onSelect: (keys) => Wiring.bomFilters.showSelection($('bom-bulk'), keys),
      onStale: () => refreshBomBar(),
      onClearFilters: () => setBomView(Wiring.bomView.clearFilters(bomView))
    });
    Wiring.appBom.attach({
      state: () => state,
      bom: () => lastBom,
      view: () => bomView,
      setBom: (next) => {
        state.bom = next;
        persist();
        renderBom();
      },
      commit: () => {
        commitActiveField();
        flushRender();
      },
      confirm: confirmClick,
      status: showStatus
    });
    Wiring.sectionTables.attach();
    if (!hasRoutes) return;
    Wiring.thermalView.attach($('section-thermal'), {
      state: () => state,
      save: (next) => {
        state.thermal = next;
        persist();
      },
      status: showStatus
    });
    if (Wiring.cfdPanel) {
      Wiring.cfdPanel.attach($('section-thermal'), {
        state: () => state,
        save: (next) => {
          state.thermalCfd = next;
          persist();
        },
        status: showStatus
      });
    }
  }

  function start(initial) {
    state = initial;
    setModeTexts();
    model = buildModel();
    D.attach({ model: () => model, state: () => state, cab, calc, onLayoutChange, setRowsHot, revealRow, onMapDrawn: loadMapWarnings });
    Wiring.sectionSchematic.attach();
    if (Wiring.sectionBoard) Wiring.sectionBoard.attach();
    Wiring.section3d.attach($('section-3d'), {
      meter: {
        get: () => state.meter,
        save: (next) => {
          state.meter = next;
          persist();
        }
      }
    });
    Wiring.tablesMisc.renderGroupLegend($('legend-groups'));
    attachTables();
    renderTables();
    if (hasLayout) Wiring.tablesCabinet.renderCabinet($('cabinet-calc'), calc, cab);
    bindToolbar();
    Wiring.bomFilters.attach($('bom-filters'), {
      getView: () => bomView,
      setView: setBomView,
      fold: (open) => {
        Wiring.tablesBom.setAllGroups(open);
        refreshBomBar();
      },
      reapply: () => {
        Wiring.tablesBom.reapply();
        refreshBomBar();
      }
    });
    Wiring.shell.start();
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(loadMapWarnings);
  }

  // Saved data the page cannot show leaves a message instead of a blank page.
  function startFailed(err) {
    console.error('Start failed', err);
    showSaveStatus({
      kind: 'error',
      text: `The saved drawing data could not be opened (${err && err.message ? err.message : err}). Clear this page's data in the browser, or restore ${Wiring.storage.FILE} from a copy, then reload.`
    });
  }

  fillMeta();
  Wiring.storage.init({ onStatus: showSaveStatus, onState: adoptState, onOffer: Wiring.appFiles.showOffer }).then(start).catch(startFailed);
})();
