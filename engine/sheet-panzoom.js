window.Wiring = window.Wiring || {};

// Pan and zoom of a drawing sheet inside its scrolling viewport, for mouse, pen and touch.
// A drag pans where canPan allows it, two fingers zoom around their midpoint and pan at the
// same time, the wheel zooms around the pointer where wheelZooms() allows it (Ctrl + wheel and
// a trackpad pinch always do), and a double click or double tap on empty paper zooms in. The
// sheet is scaled by setZoom without being drawn again; the scroll offsets of the viewport
// carry the translation, so its scroll bars and keyboard scrolling keep working. While a pinch,
// a wheel burst or a zoom animation runs, the sheet is only scaled as a picture (a CSS transform
// the compositor applies without painting the drawing again); the real scale is set once the
// gesture settles.
//
// attach(viewport, opts) with opts:
//   content()            element that holds the scaled sheet (its top left = sheet origin)
//   getZoom()            current scale
//   setZoom(z)           applies a scale (clamped by limits) and returns the applied one
//   limits()             { min, max }
//   canPan(target, type) whether a drag that starts on target pans the sheet
//   wheelZooms()         whether a plain wheel turn zooms (else it scrolls)
//   isBlank(target)      whether target is empty paper (double click / double tap zoom)
//   longPress(target, x, y) touch only: returns { move(x, y), end() } to drag something
//                        after the finger rested, or null
//   onUserZoom()         the user changed the zoom
//   onPreviewZoom(z)     the scale shown while a zoom gesture runs
//   onGesture(phase)     'start' when a pan, pinch or drag begins, 'end' when it is over
Wiring.sheetPanZoom = (function () {
  'use strict';

  // Movement in CSS pixels that turns a press into a drag.
  const SLOP = { mouse: 4, pen: 6, touch: 10 };
  const DOUBLE_MS = 320;
  const DOUBLE_SLOP = 30;
  const LONG_PRESS_MS = 450;
  // A touch pan released faster than this (px per ms) glides on and slows down.
  const FLING_MIN = 0.35;
  const FLING_DECAY = 0.94;
  const FLING_STOP = 0.02;
  const ANIM_MS = 200;
  const WHEEL_MAX = 150;
  const DOUBLE_FACTOR = 2;
  // A wheel burst sets the real scale this long after its last turn.
  const WHEEL_SETTLE_MS = 160;

  const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = () => (window.performance && performance.now ? performance.now() : Date.now());
  const raf = (fn) => (window.requestAnimationFrame ? requestAnimationFrame(fn) : setTimeout(fn, 16));
  const caf = (id) => (window.cancelAnimationFrame ? cancelAnimationFrame(id) : clearTimeout(id));

  function attach(viewport, options) {
    const opts = Object.assign({
      canPan: () => true,
      wheelZooms: () => false,
      isBlank: () => true,
      longPress: null,
      onUserZoom: () => {},
      onPreviewZoom: () => {},
      onGesture: () => {}
    }, options);
    const pointers = new Map();
    // The press in progress, or the last one (kept until the next press so that click handlers
    // running after pointerup can ask whether it was a tap).
    let g = null;
    let lastTap = null;
    let frame = 0;
    let glide = 0;
    let anim = 0;
    let pressTimer = 0;
    let settleTimer = 0;
    // Zoom shown as a picture: { z0 real scale, z shown scale, t translation in CSS pixels }.
    let pv = null;

    const clamp = (z) => {
      const { min, max } = opts.limits();
      return Math.min(max, Math.max(min, z));
    };

    const shownZoom = () => (pv ? pv.z : opts.getZoom());

    // Sheet point under a client point, as the sheet is shown now (with a preview scale).
    function sheetPoint(x, y) {
      const r = opts.content().getBoundingClientRect();
      const z = shownZoom();
      return { x: (x - r.left) / z, y: (y - r.top) / z };
    }

    function previewStart() {
      if (pv) return;
      const z = opts.getZoom();
      pv = { z0: z, z, t: { x: 0, y: 0 } };
      const el = opts.content();
      el.style.transformOrigin = '0 0';
      viewport.classList.add('is-zooming');
    }

    // Shows the sheet at scale z with the sheet point p under the client point (x, y). The
    // untransformed origin is read again each time, so a scroll offset the browser clamps
    // meanwhile is made up for on the next frame.
    function previewAt(z, p, x, y) {
      previewStart();
      const el = opts.content();
      const r = el.getBoundingClientRect();
      const ox = r.left - pv.t.x;
      const oy = r.top - pv.t.y;
      pv.z = clamp(z);
      pv.t = { x: x - ox - p.x * pv.z, y: y - oy - p.y * pv.z };
      el.style.transform = `translate(${pv.t.x}px, ${pv.t.y}px) scale(${pv.z / pv.z0})`;
      opts.onPreviewZoom(pv.z);
    }

    // Sets the real scale of a preview, keeping the sheet point in the middle of the viewport
    // where it is.
    function commit() {
      clearTimeout(settleTimer);
      if (!pv) return;
      const vr = viewport.getBoundingClientRect();
      const cx = vr.left + vr.width / 2;
      const cy = vr.top + vr.height / 2;
      const p = sheetPoint(cx, cy);
      const z = pv.z;
      const el = opts.content();
      el.style.transform = '';
      viewport.classList.remove('is-zooming');
      pv = null;
      const applied = opts.setZoom(clamp(z));
      const r = el.getBoundingClientRect();
      viewport.scrollLeft += r.left + p.x * applied - cx;
      viewport.scrollTop += r.top + p.y * applied - cy;
    }

    function stopMotion() {
      caf(glide);
      caf(anim);
      glide = 0;
      anim = 0;
    }

    function zoomAt(z, x, y, animate) {
      stopMotion();
      const p = sheetPoint(x, y);
      const from = shownZoom();
      const to = clamp(z);
      if (!animate || reducedMotion() || Math.abs(Math.log(to / from)) < 0.01) {
        previewAt(to, p, x, y);
        commit();
        return;
      }
      const t0 = now();
      const step = () => {
        const t = Math.min(1, (now() - t0) / ANIM_MS);
        const ease = 1 - Math.pow(1 - t, 3);
        previewAt(from * Math.pow(to / from, ease), p, x, y);
        if (t < 1) {
          anim = raf(step);
        } else {
          anim = 0;
          commit();
        }
      };
      anim = raf(step);
    }

    function setClasses() {
      const panning = !!g && g.active && (g.type === 'pan' || g.type === 'pinch');
      viewport.classList.toggle('is-panning', panning);
    }

    function begin(type) {
      g.type = type;
      g.moved = true;
      clearTimeout(pressTimer);
      setClasses();
      opts.onGesture('start');
    }

    function startPinch() {
      const [a, b] = [...pointers.values()];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (g && g.type === 'drag' && g.drag) g.drag.end();
      g = Object.assign(g || {}, {
        type: 'pinch', active: true, moved: true, pointerType: 'touch',
        d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), z0: shownZoom(), p0: sheetPoint(mx, my)
      });
      clearTimeout(pressTimer);
      setClasses();
      opts.onGesture('start');
    }

    // Continues a pinch as a pan with the finger that stays down.
    function pinchToPan() {
      commit();
      const [p] = [...pointers.values()];
      Object.assign(g, { type: 'pan', x0: p.x, y0: p.y, sl0: viewport.scrollLeft, st0: viewport.scrollTop, samples: [] });
    }

    function apply() {
      frame = 0;
      if (!g || !g.active) return;
      if (g.type === 'pan') {
        const p = pointers.get(g.id) || [...pointers.values()][0];
        if (!p) return;
        viewport.scrollLeft = g.sl0 - (p.x - g.x0);
        viewport.scrollTop = g.st0 - (p.y - g.y0);
      } else if (g.type === 'pinch' && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        previewAt(g.z0 * Math.hypot(a.x - b.x, a.y - b.y) / g.d0, g.p0, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
    }

    function schedule() {
      if (!frame) frame = raf(apply);
    }

    function velocity(samples) {
      const t = now();
      const recent = samples.filter((s) => t - s.t < 90);
      if (recent.length < 2) return { x: 0, y: 0 };
      const a = recent[0];
      const b = recent[recent.length - 1];
      const dt = Math.max(1, b.t - a.t);
      return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
    }

    function fling(v) {
      let vx = v.x;
      let vy = v.y;
      let t0 = now();
      const step = () => {
        const t = now();
        const dt = Math.min(48, t - t0);
        t0 = t;
        viewport.scrollLeft -= vx * dt;
        viewport.scrollTop -= vy * dt;
        const k = Math.pow(FLING_DECAY, dt / 16);
        vx *= k;
        vy *= k;
        glide = Math.hypot(vx, vy) > FLING_STOP ? raf(step) : 0;
      };
      glide = raf(step);
    }

    function onDown(e) {
      if (viewport.hidden) return;
      const type = e.pointerType || 'mouse';
      if (type === 'mouse' && e.button !== 0 && e.button !== 1) return;
      stopMotion();
      if (pv && !(g && g.active && g.type === 'pinch')) commit();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && type !== 'mouse') {
        startPinch();
        return;
      }
      if (pointers.size > 1) return;
      g = {
        id: e.pointerId, type: 'press', active: true, moved: false, doubled: false, pointerType: type,
        target: e.target, x0: e.clientX, y0: e.clientY, t0: now(),
        sl0: viewport.scrollLeft, st0: viewport.scrollTop, samples: [],
        canPan: e.button === 1 || !!opts.canPan(e.target, type)
      };
      if (e.button === 1) e.preventDefault();
      clearTimeout(pressTimer);
      if (type === 'touch' && opts.longPress) {
        const press = g;
        pressTimer = setTimeout(() => {
          if (g !== press || g.type !== 'press' || !g.active) return;
          const drag = opts.longPress(press.target, press.x0, press.y0);
          if (!drag) return;
          g.drag = drag;
          begin('drag');
          if (navigator.vibrate) {
            try { navigator.vibrate(12); } catch (err) { /* vibration is optional */ }
          }
        }, LONG_PRESS_MS);
      }
    }

    function onMove(e) {
      const p = pointers.get(e.pointerId);
      if (!p || !g || !g.active) return;
      // A mouse button released outside the window sends no pointerup.
      if (e.pointerType === 'mouse' && !e.buttons) {
        onUp(e);
        return;
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (g.type === 'press') {
        if (Math.hypot(p.x - g.x0, p.y - g.y0) <= (SLOP[g.pointerType] || SLOP.mouse)) return;
        if (g.canPan) {
          // The pan starts from where the pointer is now, so it does not jump by the slop.
          Object.assign(g, { x0: p.x, y0: p.y, sl0: viewport.scrollLeft, st0: viewport.scrollTop });
          begin('pan');
        } else {
          g.type = 'other';
          g.moved = true;
          clearTimeout(pressTimer);
        }
      }
      if (g.type === 'pan') {
        if (e.cancelable) e.preventDefault();
        g.samples.push({ t: now(), x: p.x, y: p.y });
        if (g.samples.length > 8) g.samples.shift();
        schedule();
      } else if (g.type === 'pinch') {
        if (e.cancelable) e.preventDefault();
        schedule();
      } else if (g.type === 'drag') {
        g.drag.move(p.x, p.y);
      }
    }

    function tap(e) {
      const t = now();
      const blank = !!opts.isBlank(g.target);
      if (blank && lastTap && t - lastTap.t < DOUBLE_MS && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < DOUBLE_SLOP) {
        lastTap = null;
        g.doubled = true;
        const z = shownZoom();
        const { max } = opts.limits();
        const target = z >= max * 0.98 ? z / (DOUBLE_FACTOR * DOUBLE_FACTOR) : z * DOUBLE_FACTOR;
        zoomAt(target, e.clientX, e.clientY, true);
        opts.onUserZoom();
        return;
      }
      lastTap = blank ? { t, x: e.clientX, y: e.clientY } : null;
    }

    function onUp(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (!g || !g.active) return;
      if (g.type === 'pinch') {
        if (pointers.size === 1) pinchToPan();
        else if (pointers.size === 0) {
          commit();
          end(e, false);
        }
        return;
      }
      if (pointers.size) return;
      end(e, e.type !== 'pointercancel');
    }

    function end(e, normal) {
      clearTimeout(pressTimer);
      const was = g.type;
      if (frame) {
        caf(frame);
        apply();
      }
      g.active = false;
      if (was === 'drag' && g.drag) g.drag.end();
      if (was === 'pan' && g.pointerType === 'touch' && normal) {
        const v = velocity(g.samples);
        if (Math.hypot(v.x, v.y) > FLING_MIN) fling(v);
      }
      if (!g.moved && normal) tap(e);
      setClasses();
      if (was === 'pan' || was === 'pinch' || was === 'drag') opts.onGesture('end');
    }

    function onWheel(e) {
      if (viewport.hidden) return;
      const pinch = e.ctrlKey || e.metaKey;
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!pinch && (e.shiftKey || sideways || !opts.wheelZooms())) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.clientHeight : 1;
      const dy = Math.max(-WHEEL_MAX, Math.min(WHEEL_MAX, e.deltaY * unit));
      // A trackpad pinch arrives as Ctrl + wheel in small steps; a wheel notch is about 100.
      const rate = pinch && Math.abs(dy) < 30 ? 0.012 : 0.0018;
      stopMotion();
      previewAt(shownZoom() * Math.exp(-dy * rate), sheetPoint(e.clientX, e.clientY), e.clientX, e.clientY);
      clearTimeout(settleTimer);
      settleTimer = setTimeout(commit, WHEEL_SETTLE_MS);
      opts.onUserZoom();
      opts.onGesture('wheel');
    }

    viewport.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    viewport.addEventListener('wheel', onWheel, { passive: false });

    return {
      zoomAt,
      // Zoom by a factor around the middle of the visible part of the sheet.
      zoomBy: (factor, animate) => {
        const r = viewport.getBoundingClientRect();
        zoomAt(shownZoom() * factor, r.left + r.width / 2, r.top + r.height / 2, animate);
      },
      // True when the last press panned, pinched, dragged or was the second tap of a double
      // tap: its click must not act.
      consumed: () => !!g && (g.moved || g.doubled),
      pointerType: () => (g ? g.pointerType : 'mouse'),
      busy: () => !!g && g.active && g.type !== 'press',
      // Ends gliding and animation and sets the real scale of a running preview.
      stop: () => {
        stopMotion();
        commit();
      }
    };
  }

  return { attach };
})();
