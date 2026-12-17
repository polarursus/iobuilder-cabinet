window.Wiring = window.Wiring || {};

// Flying through the 3D view with the keyboard (the WASD button). While it is on, W and S move the
// camera along the line of sight, A and D sideways, Q straight up and E straight down, Shift moves
// faster, and a drag turns the camera where it stands instead of orbiting; the wheel keeps zooming
// and a click keeps selecting. The speed grows with the distance from the unit, so the approach
// slows down by itself. Keys are taken by their place on the keyboard and left alone while a text
// field has the focus. Escape ends it (an open dropdown closes first).
//
// The orbit controls keep owning the camera: a step moves the camera and the orbit target together
// and calls their update(), so every listener of their change event (near plane, labels, rendered
// view, photo) follows as in an orbit. The target stays REACH in front of the camera, farther when
// the camera is away from the unit, which is also where orbiting goes on when flying ends.
Wiring.cabinet3dFly = (function () {
  'use strict';

  // Key code -> share of the step to the right, up and forwards.
  const MOVES = { KeyW: [0, 0, 1], KeyS: [0, 0, -1], KeyA: [-1, 0, 0], KeyD: [1, 0, 0], KeyQ: [0, 1, 0], KeyE: [0, -1, 0] };
  // mm/s at the unit, and what every mm of distance from it adds.
  const SPEED = 500;
  const SPEED_PER_MM = 0.6;
  const FAST = 4;
  // Time constant of speeding up and slowing down, s; the rest below STILL (mm/s) is dropped.
  const EASE = 0.08;
  const STILL = 5;
  const MAX_FRAME = 0.1;
  // Camera to orbit target, mm.
  const REACH = 750;
  const MAX_REACH = 20000;
  // Radians per dragged pixel; the steepest look up or down.
  const TURN = 0.0026;
  const MAX_PITCH = (89 * Math.PI) / 180;
  const HINT_MS = 8000;

  const typing = (el) => !!(el && el.closest && el.closest('input:not([type="range"]):not([type="checkbox"]), select, textarea, [contenteditable="true"]'));

  // opts: { panel: the controls' shell (cabinet3d-panel.js), onMove(): the camera sets off }
  function attach(stage, container, opts) {
    const o = opts || {};
    const { camera, controls } = stage;
    const canvas = stage.renderer.domElement;
    const buttons = [...container.querySelectorAll('[data-fly]')];
    if (!buttons.length) return null;
    const hint = container.querySelector('[data-fly-hint]');
    const reduced = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const UP = new THREE.Vector3(0, 1, 0);
    const look = new THREE.Vector3();
    const right = new THREE.Vector3();
    const want = new THREE.Vector3();
    const velocity = new THREE.Vector3();
    const held = new Set();
    let on = false;
    let fast = false;
    let frame = 0;
    let last = 0;
    let drag = null;
    let hintTimer = 0;

    const away = () => stage.bounds.distanceToPoint(camera.position);

    // Puts the orbit target in front of the camera along look and hands both to the controls.
    function aim() {
      controls.target.copy(camera.position).addScaledVector(look, Math.min(MAX_REACH, REACH + away()));
      controls.update();
    }

    // A move or a turn of the camera stops a running one (cabinet3d-stage.js frameBox).
    function setOff() {
      controls.dispatchEvent({ type: 'start' });
      if (o.onMove) o.onMove();
    }

    function step(dt) {
      camera.getWorldDirection(look);
      right.crossVectors(look, UP).normalize();
      want.set(0, 0, 0);
      held.forEach((code) => {
        const [r, u, f] = MOVES[code];
        want.addScaledVector(right, r).addScaledVector(UP, u).addScaledVector(look, f);
      });
      const driven = want.lengthSq() > 1e-6;
      if (driven) want.normalize().multiplyScalar((SPEED + SPEED_PER_MM * away()) * (fast ? FAST : 1));
      else want.set(0, 0, 0);
      velocity.lerp(want, reduced && reduced.matches ? 1 : 1 - Math.exp(-dt / EASE));
      if (!driven && velocity.length() < STILL) velocity.set(0, 0, 0);
      if (!velocity.lengthSq()) return false;
      camera.position.addScaledVector(velocity, dt);
      aim();
      return true;
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      velocity.set(0, 0, 0);
      stage.flying = false;
    }

    function tick(now) {
      frame = 0;
      if (stage.paused) {
        held.clear();
        stop();
        return;
      }
      const dt = last ? Math.min(MAX_FRAME, (now - last) / 1000) : 1 / 60;
      last = now;
      if (step(dt) || held.size) frame = requestAnimationFrame(tick);
      else stop();
    }

    function start() {
      if (frame) return;
      stage.flying = true;
      setOff();
      frame = requestAnimationFrame(tick);
    }

    function turn(dx, dy) {
      camera.getWorldDirection(look);
      const yaw = Math.atan2(look.x, look.z) - dx * TURN;
      const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, Math.asin(Math.max(-1, Math.min(1, look.y))) - dy * TURN));
      look.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      aim();
    }

    function setHint(shown) {
      clearTimeout(hintTimer);
      if (!hint) return;
      hint.hidden = !shown;
      if (shown) hintTimer = setTimeout(() => { hint.hidden = true; }, HINT_MS);
    }

    function set(value) {
      if (value === on) return;
      on = value;
      controls.enableRotate = !on;
      controls.enablePan = !on;
      held.clear();
      drag = null;
      stop();
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(on)));
      setHint(on);
    }

    buttons.forEach((b) => {
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => set(!on));
    });

    window.addEventListener('keydown', (e) => {
      if (!on || stage.paused || typing(e.target)) return;
      if (e.key === 'Escape') {
        // in the browser's own fullscreen the key only leaves that
        if (document.fullscreenElement) return;
        e.stopImmediatePropagation();
        if (!(o.panel && o.panel.close(true))) set(false);
        return;
      }
      fast = e.shiftKey;
      if (!MOVES[e.code] || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      held.add(e.code);
      start();
    }, true);
    window.addEventListener('keyup', (e) => {
      fast = e.shiftKey;
      held.delete(e.code);
    }, true);
    window.addEventListener('blur', () => held.clear());

    // The grips of the section plane and of Place keep their press from the canvas, so a drag that
    // starts on one of them does not turn the camera. A second finger ends the turn (pinch).
    canvas.addEventListener('pointerdown', (e) => {
      if (!on) return;
      drag = drag || controls.enabled === false ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (drag) setOff();
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (dx || dy) turn(dx, dy);
    });
    const release = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);

    return { set, active: () => on };
  }

  return { attach };
})();
