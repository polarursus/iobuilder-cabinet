window.Wiring = window.Wiring || {};

// Wheel and touchpad zoom of the 3D view, in place of the fixed steps of OrbitControls: the
// step follows the size of the wheel delta, eases out over a few frames and keeps the point
// under the pointer in place. Camera and orbit target scale about a point on the pointer ray
// (in the plane through the target across the view), so the whole ray stays under the pointer
// and the target follows towards what is zoomed at. Touch pinch stays with OrbitControls.
Wiring.cabinet3dZoom = (function () {
  'use strict';

  // Log scale per wheel pixel: about 8 % for a mouse wheel notch (100 px). A touchpad pinch
  // arrives as wheel events with ctrlKey and small deltas.
  const PER_PIXEL = 0.0008;
  const PER_PIXEL_PINCH = 0.008;
  const LINE_PX = 16;
  const PAGE_PX = 400;
  const MAX_EVENT_STEP = 0.5;
  // Share of the remaining zoom applied per 60 Hz frame; the rest below DONE is applied at once.
  const EASE = 0.3;
  const DONE = 0.002;
  // Camera to target, mm.
  const MIN_DISTANCE = 15;
  const MAX_DISTANCE = 20000;

  function attach(stage) {
    const { camera, controls, host } = stage;
    const canvas = stage.renderer.domElement;
    const reduced = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const pointer = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    const plane = new THREE.Plane();
    const normal = new THREE.Vector3();
    const anchor = new THREE.Vector3();
    let pending = 0;
    let frame = 0;
    let last = 0;

    function anchorPoint() {
      camera.getWorldDirection(normal);
      plane.setFromNormalAndCoplanarPoint(normal, controls.target);
      raycaster.setFromCamera(pointer, camera);
      if (!raycaster.ray.intersectPlane(plane, anchor)) anchor.copy(controls.target);
      return anchor;
    }

    // Scales camera and target about the anchor by exp(step), within the distance limits.
    function apply(step) {
      const dist = camera.position.distanceTo(controls.target);
      if (!(dist > 0)) return;
      const s = Math.exp(Math.min(Math.log(MAX_DISTANCE / dist), Math.max(Math.log(MIN_DISTANCE / dist), step)));
      if (Math.abs(s - 1) < 1e-6) return;
      const p = anchorPoint();
      camera.position.sub(p).multiplyScalar(s).add(p);
      controls.target.sub(p).multiplyScalar(s).add(p);
      controls.update();
    }

    function tick(now) {
      frame = 0;
      const dt = last ? Math.min(100, now - last) : 1000 / 60;
      last = now;
      let step = pending * (1 - Math.pow(1 - EASE, dt / (1000 / 60)));
      if (Math.abs(pending - step) < DONE) step = pending;
      pending -= step;
      apply(step);
      if (pending) frame = requestAnimationFrame(tick);
      else last = 0;
    }

    host.addEventListener('wheel', (e) => {
      if (controls.enabled === false || controls.enableZoom === false || stage.paused) return;
      e.preventDefault();
      e.stopPropagation();
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const px = e.deltaY * (e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? PAGE_PX : 1);
      const step = Math.max(-MAX_EVENT_STEP, Math.min(MAX_EVENT_STEP, px * (e.ctrlKey ? PER_PIXEL_PINCH : PER_PIXEL)));
      if (reduced && reduced.matches) {
        apply(step);
        return;
      }
      pending += step;
      if (!frame) frame = requestAnimationFrame(tick);
    }, { capture: true, passive: false });
  }

  return { attach };
})();
