window.Wiring = window.Wiring || {};

// Renderer, camera and controls of the 3D cabinet view. Frames are drawn on demand (one per
// change); a paused stage (its section hidden) draws nothing and catches up when resumed.
Wiring.cabinet3dStage = (function () {
  'use strict';

  // Direction from the target to the camera. Side looks from the left, so the door is on the
  // right as on the 2D side view; top looks down with the door at the bottom of the picture
  // (a small z keeps the camera off the vertical, where the orbit controls have no heading).
  const VIEWS = { front: [0, 0, 1], side: [-1, 0, 0], iso: [1, 0.75, 1.35], top: [0, 1, 0.001] };

  const EXPOSURE = 1.0;
  // Light intensities are written as factors of LIGHT: in three's physical units a directional
  // light of intensity pi makes a white matte face turned to it as bright as white (radiance 1).
  const LIGHT = Math.PI;

  // The near plane follows the viewing distance: with near at 1 mm the depth buffer cannot tell
  // a 2 mm wall from the lining behind it a few metres away, and the lining shows through.
  function fitClip(stage) {
    const { camera, controls } = stage;
    const near = Math.min(60, Math.max(1, camera.position.distanceTo(controls.target) / 150));
    if (Math.abs(near - camera.near) / camera.near < 0.05) return;
    camera.near = near;
    camera.updateProjectionMatrix();
  }

  // stage.renderHook (cabinet3d-render.js) draws the frame through its own passes when set.
  function render(stage) {
    stage.beforeRender.forEach((fn) => fn());
    if (stage.renderHook) stage.renderHook();
    else stage.renderer.render(stage.scene, stage.camera);
    stage.labelRenderer.render(stage.scene, stage.camera);
  }

  function requestRender(stage) {
    if (stage.paused) {
      stage.dirty = true;
      return;
    }
    if (stage.queued) return;
    stage.queued = true;
    requestAnimationFrame(() => {
      stage.queued = false;
      if (stage.paused) {
        stage.dirty = true;
        return;
      }
      render(stage);
    });
  }

  // A hidden host has no size; the renderer keeps its last size until it is shown again.
  function resize(stage) {
    const w = stage.host.clientWidth;
    const h = stage.host.clientHeight;
    if (!w || !h) return false;
    stage.renderer.setSize(w, h);
    stage.labelRenderer.setSize(w, h);
    stage.camera.aspect = w / h;
    stage.camera.updateProjectionMatrix();
    requestRender(stage);
    return true;
  }

  function create(host) {
    // A stencil buffer for the section caps (three's default has none) and a reversed depth
    // buffer where the GPU has EXT_clip_control (the rendered view's float depth then keeps
    // millimetre layers apart at any distance).
    // (or the experimental WebGPU renderer when it was chosen and came up, cabinet3d-webgpu.js)
    const gpu = Wiring.cabinet3dWebgpu && Wiring.cabinet3dWebgpu.active() ? Wiring.cabinet3dWebgpu.takeRenderer() : null;
    const renderer = gpu || new THREE.WebGLRenderer({ antialias: true, stencil: true, reversedDepthBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = EXPOSURE;
    host.appendChild(renderer.domElement);
    const labelRenderer = new THREE.CSS2DRenderer();
    labelRenderer.domElement.className = 'label-layer';
    host.appendChild(labelRenderer.domElement);

    // Image-based light from the studio room for the physically based materials
    // (cabinet3d-materials.js); a low hemisphere and a key light give the shapes their sides.
    const scene = new THREE.Scene();
    if (gpu) scene.environment = Wiring.cabinet3dWebgpu.environment(renderer);
    else if (Wiring.studioRoom) scene.environment = Wiring.studioRoom.environment(renderer, 'cabinet');
    const hemi = new THREE.HemisphereLight(0xffffff, 0x80868e, 0.35 * LIGHT);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 0.95 * LIGHT);
    key.position.set(0.6, 1, 1.3);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.25 * LIGHT);
    fill.position.set(-1, 0.3, 0.4);
    scene.add(fill);

    const camera = new THREE.PerspectiveCamera(35, 1, 1, 50000);
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    const stage = {
      host, renderer, labelRenderer, scene, camera, controls,
      sections: {}, labels: [], beforeRender: [], bounds: new THREE.Box3(), lights: { hemi, key, fill },
      queued: false, paused: false, dirty: false
    };
    stage.requestRender = () => requestRender(stage);
    controls.addEventListener('change', () => {
      fitClip(stage);
      requestRender(stage);
    });
    if (Wiring.cabinet3dZoom) Wiring.cabinet3dZoom.attach(stage);
    return stage;
  }

  function setPaused(stage, paused) {
    stage.paused = paused;
    if (paused) return;
    const sized = resize(stage);
    if (stage.dirty || !sized) requestRender(stage);
    stage.dirty = false;
  }

  // name: a preset of VIEWS, or the direction [x, y, z] from the target to the camera.
  function setView(stage, name) {
    const { camera, controls, bounds } = stage;
    const dir = new THREE.Vector3().fromArray(Array.isArray(name) ? name : VIEWS[name]).normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right);
    const c = bounds.getCenter(new THREE.Vector3());
    const ext = { r: 0, u: 0, f: 0 };
    [bounds.min, bounds.max].forEach((a) => [bounds.min, bounds.max].forEach((b) => [bounds.min, bounds.max].forEach((z) => {
      const v = new THREE.Vector3(a.x, b.y, z.z).sub(c);
      ext.r = Math.max(ext.r, Math.abs(v.dot(right)));
      ext.u = Math.max(ext.u, Math.abs(v.dot(up)));
      ext.f = Math.max(ext.f, Math.abs(v.dot(dir)));
    })));
    // Fit the projected extents at the nearest face of the bounds, with a small margin.
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(ext.u / tanV, ext.r / (tanV * camera.aspect)) * 1.1 + ext.f;
    camera.up.set(0, 1, 0);
    camera.position.copy(c).addScaledVector(dir, dist);
    controls.target.copy(c);
    controls.update();
    requestRender(stage);
  }

  // Turns the view to box: the orbit target moves to its centre and the camera along its
  // present direction to the distance that fits the box, eased over FRAME_MS (at once with
  // reduced motion). A drag that starts meanwhile stops the move where it is.
  const FRAME_MS = 420;

  function frameBox(stage, box) {
    const { camera, controls } = stage;
    if (stage.paused || box.isEmpty()) return;
    cancelAnimationFrame(stage.frameMove || 0);
    const centre = box.getCenter(new THREE.Vector3());
    const dir = camera.position.clone().sub(controls.target).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    // Extents of the box across, up and along the view, from its centre; at least 40 mm.
    const ext = { r: 40, u: 40, f: 0 };
    [box.min, box.max].forEach((a) => [box.min, box.max].forEach((b) => [box.min, box.max].forEach((z) => {
      const v = new THREE.Vector3(a.x, b.y, z.z).sub(centre);
      ext.r = Math.max(ext.r, Math.abs(v.dot(right)));
      ext.u = Math.max(ext.u, Math.abs(v.dot(up)));
      ext.f = Math.max(ext.f, Math.abs(v.dot(dir)));
    })));
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(ext.u / tanV, ext.r / (tanV * camera.aspect)) * 1.12 + ext.f;
    const toPos = centre.clone().addScaledVector(dir, distance);
    const fromPos = camera.position.clone();
    const fromTarget = controls.target.clone();
    const apply = (e) => {
      camera.position.lerpVectors(fromPos, toPos, e);
      controls.target.lerpVectors(fromTarget, centre, e);
      controls.update();
      requestRender(stage);
    };
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      apply(1);
      return;
    }
    const start = performance.now();
    const stop = () => {
      cancelAnimationFrame(stage.frameMove || 0);
      controls.removeEventListener('start', stop);
    };
    controls.addEventListener('start', stop);
    const tick = (now) => {
      const t = Math.min(1, (now - start) / FRAME_MS);
      apply(t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
      if (t < 1) stage.frameMove = requestAnimationFrame(tick);
      else controls.removeEventListener('start', stop);
    };
    stage.frameMove = requestAnimationFrame(tick);
  }

  return { create, render, requestRender, resize, setPaused, setView, frameBox, LIGHT };
})();
