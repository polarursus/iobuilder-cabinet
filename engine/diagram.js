window.Wiring = window.Wiring || {};

Wiring.diagram = (function () {
  'use strict';

  const HEADER_H = 38;
  const GRID = 10;
  const FONT_SANS = "'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif";
  const ZOOM_MIN = 0.25;
  const ZOOM_MAX = 2.5;
  // Printed sheet size in CSS pixels. A map sheet, whose computed size can be taller than wide,
  // is also kept within the height of one A3 landscape page (277 mm printable).
  const PRINT_WIDTH_PX = 1480;
  const PRINT_HEIGHT_PX = 1000;

  let shapes = null;
  let graph = null;
  let paper = null;
  let viewport = null;
  let model = null;
  let state = null;
  let sheet = null;
  // Scene of the connection map while a map sheet is shown (map-scene.js), else null.
  let scene = null;
  let callbacks = {};
  let zoom = 1;
  let labelMode = 'detail';
  let focusId = null;
  let zoomBeforePrint = null;
  let clickTimer = null;
  const CLICK_DELAY_MS = 420;
  // Pan, zoom, detail card and touch input (diagram-interact.js), null before mount.
  let interact = null;

  function defineShapes() {
    const dia = joint.dia;

    // Text wrapped by JointJS needs its font as attributes: the wrapper measures with
    // attributes only, CSS classes are not applied to the measuring node.
    const Device = dia.Element.define('wiring.Device', {
      attrs: {
        body: { width: 'calc(w)', height: 'calc(h)', class: 'd-body' },
        header: { width: 'calc(w)', height: HEADER_H, class: 'd-head' },
        tag: { x: 9, y: 13, class: 'd-tag', textVerticalAnchor: 'middle' },
        xref: { x: 'calc(w-9)', y: 13, class: 'd-xref', textAnchor: 'end', textVerticalAnchor: 'middle' },
        name: {
          x: 9, y: 28, class: 'd-name', textVerticalAnchor: 'middle',
          fontFamily: FONT_SANS, fontSize: 13, fontWeight: 600
        },
        type: {
          x: 9, y: HEADER_H + 9, class: 'd-type', textVerticalAnchor: 'top',
          fontFamily: FONT_SANS, fontSize: 11.5, fontWeight: 400, lineHeight: '1.2em'
        },
        memo: { class: 'd-memo', textVerticalAnchor: 'top', lineHeight: '1.45em' }
      }
    }, {
      markup: [
        { tagName: 'rect', selector: 'body' },
        { tagName: 'rect', selector: 'header' },
        { tagName: 'text', selector: 'tag' },
        { tagName: 'text', selector: 'xref' },
        { tagName: 'text', selector: 'name' },
        { tagName: 'text', selector: 'type' },
        { tagName: 'text', selector: 'memo' }
      ]
    });

    const Sheet = dia.Element.define('wiring.Sheet', { z: -1 }, { markup: [] });

    // All four paths follow the routed connection; the stripe draws tracer colours
    // (green on yellow, white on blue), the hit path widens the pointer target.
    const Wire = dia.Link.define('wiring.Wire', {
      z: 3,
      attrs: {
        halo: { connection: true, class: 'w-halo' },
        line: { connection: true, class: 'w-line' },
        stripe: { connection: true, class: 'w-stripe' },
        hit: { connection: true, class: 'w-hit' }
      }
    }, {
      markup: [
        { tagName: 'path', selector: 'halo', attributes: { fill: 'none' } },
        { tagName: 'path', selector: 'line', attributes: { fill: 'none' } },
        { tagName: 'path', selector: 'stripe', attributes: { fill: 'none' } },
        { tagName: 'path', selector: 'hit', attributes: { fill: 'none' } }
      ],
      defaultLabel: {
        markup: [{ tagName: 'text', selector: 'labelText' }],
        attrs: { labelText: { class: 'w-label', textAnchor: 'middle', textVerticalAnchor: 'middle' } },
        position: { distance: 0.5 }
      }
    });

    const map = Wiring.mapView ? Wiring.mapView.defineShapes(dia) : {};
    return Object.assign({
      Device,
      Sheet,
      Wire,
      namespace: Object.assign({}, joint.shapes, { wiring: Object.assign({ Device, Sheet, Wire }, map) })
    }, map);
  }

  function pinGroup(labelPosition) {
    return {
      position: { name: 'absolute' },
      markup: [{ tagName: 'rect', selector: 'pin' }],
      attrs: {
        pin: { x: -4, y: -4, width: 8, height: 8, class: 'pin' },
        pinLabel: { class: 'pin-label' }
      },
      label: {
        markup: [{ tagName: 'text', selector: 'pinLabel' }],
        position: labelPosition
      }
    };
  }

  function pinGroups() {
    return {
      l: pinGroup({ name: 'right', args: { x: 9 } }),
      r: pinGroup({ name: 'left', args: { x: -9 } }),
      t: pinGroup({ name: 'bottom', args: { y: 13 } }),
      b: pinGroup({ name: 'top', args: { y: -10 } })
    };
  }

  function memoAttrs(dev) {
    if (!dev.memo) return { text: '' };
    const right = dev.memoAlign === 'right';
    return {
      text: dev.memo.join('\n'),
      x: right ? dev.w - 10 : dev.w / 2,
      y: dev.memoY || HEADER_H + 50,
      textAnchor: right ? 'end' : 'middle'
    };
  }

  function xrefText(dev) {
    const others = sheet.overview ? dev.sheets : dev.sheets.filter((id) => id !== sheet.id);
    return others.map((id) => `/${id}`).join(' ');
  }

  function deviceCell(dev, pos) {
    return new shapes.Device({
      id: dev.id,
      position: { x: pos.x, y: pos.y },
      size: { width: dev.w, height: dev.h },
      attrs: {
        body: { class: `d-body g-${dev.group} loc-${dev.location}` },
        header: { class: `d-head g-${dev.group}` },
        tag: { text: `-${dev.id}` },
        xref: { text: xrefText(dev) },
        name: { text: dev.name, textWrap: { width: -18, height: null, maxLineCount: 1, ellipsis: true } },
        type: { text: dev.type, textWrap: { width: -18, height: null, maxLineCount: 2, ellipsis: true } },
        memo: memoAttrs(dev)
      },
      ports: {
        groups: pinGroups(),
        items: dev.pins.map((p) => {
          const idle = !sheet.usedPins.has(`${dev.id}.${p.id}`);
          const base = p.kind === 'conn' ? 'pin pin-conn' : 'pin';
          return {
            id: p.id,
            group: p.side,
            args: Wiring.model.pinOffset(dev, p),
            attrs: {
              pin: { class: idle ? `${base} pin-idle` : base },
              pinLabel: { text: p.label || p.id, class: idle ? 'pin-label pin-idle' : 'pin-label' }
            }
          };
        })
      }
    });
  }

  function sheetCell() {
    const count = model.sheetDefs.length;
    const markup = [];
    const attrs = {};
    Wiring.sheetFrame.primitives(model.meta, sheet, count).forEach((p, i) => {
      const selector = `n${i}`;
      markup.push({ tagName: p.tag, selector });
      attrs[selector] = Object.assign({}, p.attrs, p.text !== undefined ? { text: p.text } : {});
    });
    return new shapes.Sheet({
      id: '__sheet',
      position: { x: 0, y: 0 },
      size: { width: sheet.width, height: sheet.height },
      markup,
      attrs
    });
  }

  function wireText(link) {
    if (labelMode === 'id') return link.tag;
    const len = Wiring.model.fmtLen(link.length);
    if (link.type === 'bundle') return `${link.tag} · ${len}`;
    return [link.tag, link.sectionShort, len].filter(Boolean).join(' · ');
  }

  function wireAttrs(link) {
    return {
      line: { class: `w-line k-${link.kind} c-${link.color}` },
      stripe: { class: `w-stripe k-${link.kind} s-${link.color}` }
    };
  }

  // Reading must not create entries: an untouched sheet must leave the state unchanged.
  function readBucket(key) {
    return (state[key] && state[key][sheet.id]) || {};
  }

  function writeBucket(key) {
    if (!state[key][sheet.id]) state[key][sheet.id] = {};
    return state[key][sheet.id];
  }

  function wireCell(link) {
    return new shapes.Wire({
      id: link.id,
      source: { id: link.fromRef.dev, port: link.fromRef.pin },
      target: { id: link.toRef.dev, port: link.toRef.pin },
      vertices: readBucket('vertices')[link.id] || [],
      attrs: wireAttrs(link),
      labels: [{
        position: readBucket('labels')[link.id] || { distance: 0.5 },
        attrs: { labelText: { text: wireText(link) } }
      }]
    });
  }

  function buildCells() {
    if (scene) return [sheetCell()].concat(Wiring.mapView.cells(shapes, scene, model, labelMode));
    const cells = [sheetCell()];
    const devById = new Map(model.devices.map((d) => [d.id, d]));
    sheet.devIds.forEach((id) => cells.push(deviceCell(devById.get(id), sheet.positions[id])));
    const linkById = new Map(model.links.map((l) => [l.id, l]));
    sheet.linkIds.forEach((id) => cells.push(wireCell(linkById.get(id))));
    return cells;
  }

  // A map sheet has a computed layout: nothing on it moves. On a touch screen a finger pans the
  // sheet; devices are lifted by a long press instead (diagram-interact.js).
  function interactiveFor(cellView) {
    const cell = cellView.model;
    const type = cell.get('type');
    if (type === 'wiring.Sheet' || type === 'wiring.MapBlock' || type === 'wiring.MapWire') return false;
    const touch = !!interact && interact.touchNow();
    if (cell.isLink()) {
      return { labelMove: !touch, linkMove: false, arrowheadMove: false, vertexAdd: false, vertexMove: false, vertexRemove: false };
    }
    return { elementMove: !touch, addLinkFromMagnet: false };
  }

  function notifyLayout() {
    if (callbacks.onLayoutChange) callbacks.onLayoutChange();
  }

  function snap(v) {
    return Math.round(v / GRID) * GRID;
  }

  const isMapWire = (view) => view.model.get('type') === 'wiring.MapWire';
  // Table row of a map link: its own model link, or the cable it fans out of.
  const rowOf = (view) => (isMapWire(view) ? view.model.get('linkId') || view.model.get('group') : view.model.id);

  function bindEvents() {
    paper.on('link:mouseenter', (linkView) => {
      if (isMapWire(linkView)) {
        setHot(rowOf(linkView), true);
        if (callbacks.onWireHot) callbacks.onWireHot(rowOf(linkView), true);
        return;
      }
      if (!linkView.hasTools()) {
        linkView.addTools(new joint.dia.ToolsView({
          tools: [new joint.linkTools.Vertices({ vertexAdding: false })]
        }));
      }
      linkView.showTools();
      setHot(linkView.model.id, true);
      if (callbacks.onWireHot) callbacks.onWireHot(linkView.model.id, true);
    });
    paper.on('link:mouseleave', (linkView) => {
      if (isMapWire(linkView)) {
        setHot(rowOf(linkView), false);
        if (callbacks.onWireHot) callbacks.onWireHot(rowOf(linkView), false);
        return;
      }
      linkView.hideTools();
      setHot(linkView.model.id, false);
      if (callbacks.onWireHot) callbacks.onWireHot(linkView.model.id, false);
    });
    // The single-click action (scroll to the checklist row) waits briefly so that a
    // double-click (add a bend point) can cancel it.
    paper.on('link:pointerclick', (linkView, evt) => {
      clearTimeout(clickTimer);
      if (interact && interact.touchNow()) {
        interact.tapWire(linkView, evt);
        return;
      }
      if (evt && evt.detail > 1) return;
      const id = rowOf(linkView);
      clickTimer = setTimeout(() => {
        if (callbacks.onWireClick) callbacks.onWireClick(id);
      }, CLICK_DELAY_MS);
    });
    paper.on('link:pointerdblclick', (linkView, evt, x, y) => {
      clearTimeout(clickTimer);
      if (!isMapWire(linkView)) linkView.addVertex(snap(x), snap(y));
    });
    paper.on('element:pointerclick', (elementView, evt) => {
      const cell = elementView.model;
      const id = cell.get('type') === 'wiring.MapBlock' ? cell.get('device') : cell.id;
      focusDevice(!id || focusId === id ? null : id);
      if (interact && interact.touchNow()) interact.tapElement(elementView, evt);
    });
    paper.on('blank:pointerclick', () => {
      focusDevice(null);
      if (interact) interact.tapBlank();
    });

    graph.on('change:position', (cell) => {
      if (cell.get('type') !== 'wiring.Device') return;
      const pos = Object.assign({}, cell.position());
      writeBucket('positions')[cell.id] = pos;
      sheet.positions[cell.id] = pos;
      notifyLayout();
    });
    graph.on('change:vertices', (link) => {
      if (scene) return;
      const vertices = link.vertices();
      if (vertices.length) writeBucket('vertices')[link.id] = vertices;
      else if (readBucket('vertices')[link.id]) delete state.vertices[sheet.id][link.id];
      notifyLayout();
    });
    graph.on('change:labels', (link) => {
      if (scene) return;
      const label = link.label(0);
      if (!label || !label.position) return;
      if (JSON.stringify(readBucket('labels')[link.id] || { distance: 0.5 }) === JSON.stringify(label.position)) return;
      writeBucket('labels')[link.id] = label.position;
      notifyLayout();
    });
  }

  // Without the interaction modules the sheet still draws, with native scrolling only.
  function attachInteraction(host) {
    if (!Wiring.diagramInteract || !Wiring.sheetPanZoom || !Wiring.sheetPopup || !Wiring.sheetInfo) return;
    interact = Wiring.diagramInteract.attach({
      paper,
      viewport,
      host: host.closest('#drawing-area') || viewport.parentElement,
      scene: () => scene,
      model: () => model,
      sheet: () => sheet,
      getZoom: () => zoom,
      setZoom: (z) => {
        setZoom(z);
        return zoom;
      },
      limits: () => ({ min: minZoom(), max: ZOOM_MAX }),
      rowOf,
      setHot,
      onWireHot: (id, on) => { if (callbacks.onWireHot) callbacks.onWireHot(id, on); },
      onWireClick: (id) => { if (callbacks.onWireClick) callbacks.onWireClick(id); },
      onUserZoom: () => { if (callbacks.onUserZoom) callbacks.onUserZoom(); },
      onPreviewZoom: (z) => { if (callbacks.onZoom) callbacks.onZoom(z); },
      snap
    });
  }

  // The sheet to draw; a map sheet takes its size from the computed map. If the map cannot be
  // built the sheet falls back to the plain overview (devices at their data.js positions).
  function resolveSheet(sheetId) {
    const found = model.sheets.find((x) => x.id === sheetId) || model.sheets[0];
    scene = null;
    if (found.map && Wiring.mapScene && Wiring.mapView) {
      try {
        scene = Wiring.mapScene.get(found.map);
      } catch (err) {
        console.error('Overview map failed', err);
      }
    }
    return scene ? Object.assign({}, found, Wiring.mapView.sheetSize(scene)) : found;
  }

  function mount(host, viewportEl, m, s, sheetId, cb) {
    model = m;
    state = s;
    callbacks = cb || {};
    viewport = viewportEl;
    sheet = resolveSheet(sheetId);
    shapes = defineShapes();
    graph = new joint.dia.Graph({}, { cellNamespace: shapes.namespace });
    paper = new joint.dia.Paper({
      el: host,
      model: graph,
      width: sheet.width,
      height: sheet.height,
      gridSize: GRID,
      drawGrid: { name: 'dot', args: { color: '#c3ccd6', thickness: 1 } },
      drawGridSize: 20,
      background: { color: '#ffffff' },
      cellViewNamespace: shapes.namespace,
      frozen: true,
      sorting: joint.dia.Paper.sorting.APPROX,
      defaultRouter: {
        name: 'manhattan',
        args: { step: GRID, padding: 14, maximumLoops: 6000, excludeTypes: ['wiring.Sheet'] }
      },
      defaultConnector: { name: 'jumpover', args: { size: 5, jump: 'arc' } },
      defaultConnectionPoint: { name: 'anchor' },
      linkPinning: false,
      restrictTranslate: true,
      validateMagnet: () => false,
      interactive: interactiveFor,
      // Taps are told from drags by distance (sheet-panzoom.js), not by a count of moves.
      clickThreshold: Infinity,
      guard: (evt) => !!interact && interact.guard(evt)
    });
    graph.resetCells(buildCells());
    bindEvents();
    attachInteraction(host);
    paper.unfreeze();
  }

  function showSheet(m, s, sheetId) {
    model = m;
    state = s;
    if (!graph) return;
    if (interact) {
      interact.panzoom.stop();
      interact.popup.hide();
    }
    sheet = resolveSheet(sheetId);
    focusDevice(null);
    graph.resetCells(buildCells());
    setZoom(zoom);
  }

  function refresh(m) {
    model = m;
    if (!graph) return;
    if (interact) interact.popup.hide();
    if (scene) {
      Wiring.mapView.refresh(graph, scene, m);
      return;
    }
    m.links.forEach((l) => {
      const cell = l.valid ? graph.getCell(l.id) : null;
      if (!cell) return;
      cell.attr(wireAttrs(l));
      cell.label(0, { attrs: { labelText: { text: wireText(l) } } });
    });
  }

  function viewOf(id) {
    const cell = graph ? graph.getCell(id) : null;
    return cell ? paper.findViewByModel(cell) : null;
  }

  // On a map sheet the cores fanning out of a cable light up with it.
  function setHot(id, on) {
    const views = [viewOf(id)];
    if (scene && graph) graph.getLinks().forEach((l) => { if (l.get('group') === id && l.id !== id) views.push(paper.findViewByModel(l)); });
    views.forEach((view) => { if (view) view.el.classList.toggle('is-hot', !!on); });
  }

  function focusDevice(id) {
    if (!paper) return;
    focusId = id;
    paper.el.classList.toggle('focus-mode', !!id);
    graph.getLinks().forEach((link) => {
      const view = paper.findViewByModel(link);
      if (!view) return;
      const devices = link.get('devices');
      const hit = !!id && (devices ? devices.includes(id) : link.source().id === id || link.target().id === id);
      view.el.classList.toggle('is-focus', hit);
    });
    graph.getElements().forEach((el) => {
      const view = paper.findViewByModel(el);
      const dev = el.get('type') === 'wiring.MapBlock' ? el.get('device') : el.id;
      if (view) view.el.classList.toggle('is-focus', !!id && dev === id);
    });
  }

  // The smallest zoom also shows the whole sheet in the viewport, however narrow it is.
  function minZoom() {
    if (!viewport || !sheet || !viewport.clientWidth || !viewport.clientHeight) return ZOOM_MIN;
    return Math.min(ZOOM_MIN, (viewport.clientWidth - 2) / sheet.width, (viewport.clientHeight - 2) / sheet.height);
  }

  // unclamped: printing may go below the smallest zoom to keep a large sheet on one page.
  // Scaling the paper redraws nothing: only its transform and size change.
  function setZoom(z, unclamped) {
    if (!paper) return;
    zoom = Math.min(ZOOM_MAX, unclamped ? z : Math.max(minZoom(), z));
    paper.scale(zoom, zoom);
    paper.setDimensions(Math.round(sheet.width * zoom), Math.round(sheet.height * zoom));
    if (callbacks.onZoom) callbacks.onZoom(zoom);
  }

  // Zoom buttons keep the middle of the visible part of the sheet in place.
  function zoomBy(factor) {
    if (interact) interact.panzoom.zoomBy(factor, true);
    else setZoom(zoom * factor);
  }

  function fit() {
    if (!viewport) return;
    if (interact) interact.panzoom.stop();
    setZoom((viewport.clientWidth - 2) / sheet.width);
  }

  function setLabelMode(mode) {
    labelMode = mode;
    if (!paper) return;
    paper.el.classList.toggle('labels-off', mode === 'off');
    if (scene) Wiring.mapView.setLabels(graph, scene, mode);
    else if (mode !== 'off') refresh(model);
  }

  function printMode(on) {
    if (!paper) return;
    if (interact) interact.panzoom.stop();
    if (on) {
      zoomBeforePrint = zoom;
      const z = PRINT_WIDTH_PX / sheet.width;
      if (scene) setZoom(Math.min(z, PRINT_HEIGHT_PX / sheet.height), true);
      else setZoom(z);
    } else if (zoomBeforePrint !== null) {
      setZoom(zoomBeforePrint);
      zoomBeforePrint = null;
    }
  }

  // Swaps the state object the diagram writes layout changes into, without redrawing.
  function setState(s) {
    state = s;
  }

  function hasLink(id) {
    return !!(graph && graph.getCell(id));
  }

  return {
    mount,
    showSheet,
    refresh,
    setHot,
    focusDevice,
    // A zoom set from outside ends a running zoom gesture first.
    setZoom: (z, unclamped) => {
      if (interact) interact.panzoom.stop();
      setZoom(z, unclamped);
    },
    zoomBy,
    fit,
    setLabelMode,
    printMode,
    setState,
    hasLink,
    isMap: () => !!scene,
    hidePopup: () => { if (interact) interact.popup.hide(); },
    getZoom: () => zoom
  };
})();
