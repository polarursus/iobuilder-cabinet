window.Wiring = window.Wiring || {};

// Pointer handling of the JointJS sheets (diagram.js): pan and zoom (sheet-panzoom.js), the
// detail card (sheet-popup.js, sheet-info.js) and touch input. With a mouse or pen a device
// drag on sheets 2-6 is JointJS's own and a drag on empty paper or a wire pans; on the map a
// drag pans from anywhere. On a touch screen one finger always pans, two fingers zoom, a
// finger resting on a device lifts it to be dragged, and a tap shows the card of what it hit:
// a second tap on the same wire opens its checklist row.
Wiring.diagramInteract = (function () {
  'use strict';

  const I = () => Wiring.sheetInfo;

  // ctx: { paper, viewport, host, scene(), model(), sheet(), getZoom(), setZoom(z), limits(),
  //        rowOf(view), setHot(id, on), onWireHot(id, on), onWireClick(id), onUserZoom(),
  //        onPreviewZoom(z), snap(v) }
  function attach(ctx) {
    const { paper, viewport } = ctx;

    const typeOf = (view) => (view && view.model ? view.model.get('type') : '');
    const viewAt = (el) => (el && el.closest ? paper.findView(el) : null);

    function isBlank(el) {
      const type = typeOf(viewAt(el));
      return !type || type === 'wiring.Sheet';
    }

    function isDraggable(el) {
      if (!el || !el.closest) return false;
      if (el.closest('.joint-tools') || el.closest('.joint-link .label')) return true;
      return typeOf(viewAt(el)) === 'wiring.Device';
    }

    function routeOf(id) {
      const scene = ctx.scene();
      return scene ? scene.routes.find((r) => Wiring.mapParts.wireId(r) === id) || null : null;
    }

    function blockInfo(cell) {
      const scene = ctx.scene();
      const model = ctx.model();
      const block = scene ? scene.blocks.find((b) => `map:${b.id}` === cell.id) : null;
      if (block && (block.kind === 'terminal' || (!block.device && block.part))) {
        return I().describeTerminal(model, Object.assign({ ref: block.device }, block), block.rail);
      }
      if (block && block.kind === 'reserve') {
        return { kicker: 'Reserved space', title: block.label || 'Reserve', rows: [['Location', block.rail ? `rail ${block.rail}` : '']].filter(([, v]) => v), pins: [] };
      }
      const ref = cell.get('device');
      return ref ? I().describeDevice(model, ref, {}) : null;
    }

    // Card target of the element under the pointer, or null.
    function targetAt(el) {
      const view = viewAt(el);
      if (!view) return null;
      const cell = view.model;
      const model = ctx.model();
      switch (typeOf(view)) {
        case 'wiring.Device': {
          const port = el.closest('.joint-port');
          const portEl = port && (port.querySelector('[port]') || port);
          const pin = portEl ? portEl.getAttribute('port') : null;
          return {
            key: `dev:${cell.id}:${pin || ''}`,
            info: () => I().describeDevice(model, cell.id, { sheet: ctx.sheet(), pin }),
            mouseHint: 'Click to highlight its wires.'
          };
        }
        case 'wiring.MapBlock':
          return { key: cell.id, info: () => blockInfo(cell), mouseHint: cell.get('device') ? 'Click to highlight its wires.' : '' };
        case 'wiring.Wire': {
          const link = model.links.find((l) => l.id === cell.id);
          return link ? { key: cell.id, row: cell.id, info: () => I().describeLink(model, link), mouseHint: 'Click to open its checklist row.', touchHint: 'Tap the wire again to open its checklist row.' } : null;
        }
        case 'wiring.MapWire': {
          const route = routeOf(cell.id);
          const link = route && route.linkId ? model.links.find((l) => l.id === route.linkId) : null;
          if (!route) return null;
          const row = ctx.rowOf(view);
          return {
            key: cell.id,
            row,
            info: () => I().describeLink(model, link, route),
            mouseHint: row ? 'Click to open its checklist row.' : '',
            touchHint: row ? 'Tap the wire again to open its checklist row.' : ''
          };
        }
        default:
          return null;
      }
    }

    let hotRow = null;
    function setTouchHot(row) {
      if (hotRow === row) return;
      if (hotRow) {
        ctx.setHot(hotRow, false);
        ctx.onWireHot(hotRow, false);
      }
      hotRow = row;
      if (hotRow) {
        ctx.setHot(hotRow, true);
        ctx.onWireHot(hotRow, true);
      }
    }

    const popup = Wiring.sheetPopup.attach(viewport, ctx.host, {
      targetAt,
      onHide: (target) => { if (target && target.row && target.row === hotRow) setTouchHot(null); }
    });

    // Long press on a device of sheets 2-6: the device follows the finger, snapped to the grid
    // and kept on the sheet.
    function lift(el, x, y) {
      if (ctx.scene()) return null;
      const view = viewAt(el);
      if (typeOf(view) !== 'wiring.Device') return null;
      const cell = view.model;
      const start = Object.assign({}, cell.position());
      const p0 = paper.clientToLocalPoint(x, y);
      popup.hide();
      view.el.classList.add('is-lifted');
      return {
        move(cx, cy) {
          const p = paper.clientToLocalPoint(cx, cy);
          const size = cell.size();
          const sheet = ctx.sheet();
          const nx = Math.min(sheet.width - size.width, Math.max(0, ctx.snap(start.x + p.x - p0.x)));
          const ny = Math.min(sheet.height - size.height, Math.max(0, ctx.snap(start.y + p.y - p0.y)));
          const now = cell.position();
          if (now.x !== nx || now.y !== ny) cell.position(nx, ny);
        },
        end() {
          view.el.classList.remove('is-lifted');
        }
      };
    }

    const panzoom = Wiring.sheetPanZoom.attach(viewport, {
      content: () => paper.el,
      getZoom: ctx.getZoom,
      setZoom: ctx.setZoom,
      limits: ctx.limits,
      canPan: (el, type) => !!ctx.scene() || type === 'touch' || !isDraggable(el),
      wheelZooms: () => !!ctx.scene(),
      isBlank,
      longPress: lift,
      onUserZoom: ctx.onUserZoom,
      onPreviewZoom: ctx.onPreviewZoom,
      onGesture: (phase) => (phase === 'wheel' ? popup.hide() : popup.suspend(phase === 'start'))
    });

    const touchNow = () => panzoom.pointerType() === 'touch';

    // JointJS asks before acting on an event: clicks of a press that moved, double taps (the
    // pan module zooms on them) and second fingers are not for it.
    function guard(evt) {
      const type = evt && evt.type;
      if (type === 'dbltap') return true;
      if (type === 'click' || type === 'dblclick') return panzoom.consumed();
      const oe = evt && evt.originalEvent;
      return type === 'touchstart' && !!oe && !!oe.touches && oe.touches.length > 1;
    }

    const at = (evt) => ({ x: evt.clientX, y: evt.clientY });

    // Touch taps; mouse clicks keep their direct actions in diagram.js.
    function tapWire(view, evt) {
      const target = targetAt(evt.target) || null;
      if (!target) return;
      if (popup.key() === target.key) {
        popup.hide();
        if (target.row) ctx.onWireClick(target.row);
        return;
      }
      const p = at(evt);
      popup.toggleAt(target, p.x, p.y);
      setTouchHot(target.row || null);
    }

    function tapElement(view, evt) {
      const p = at(evt);
      popup.toggleAt(targetAt(evt.target), p.x, p.y);
    }

    return {
      panzoom,
      popup,
      guard,
      touchNow,
      tapWire,
      tapElement,
      tapBlank: () => popup.hide()
    };
  }

  return { attach };
})();
