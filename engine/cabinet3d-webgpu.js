window.Wiring = window.Wiring || {};

// Experimental WebGPU renderer of the cabinet 3D view (View > Renderer). WebGL stays the default
// and is untouched; the choice is kept in the page address (?renderer=webgpu, which wins) and in
// this browser (Wiring.cabinet3dChoice), and takes effect by a reload. With WebGPU chosen, the
// page loads three's WebGPU bundle (cabinet3d-webgpu-boot.js), asks for an adapter and hands the
// stage a WebGPURenderer (reversed depth buffer, the full device pixel ratio); without
// navigator.gpu, an adapter or a real WebGPU backend it falls back to WebGL and says why. On WebGPU:
//   - the engine's scene is drawn as it is (the core classes are shared); the surface presets
//     become node materials before every frame, as they appear (cabinet3d-webgpu-materials.js:
//     the working view's patterns and generated sets, with Render the photographic sets);
//   - the image light of the working view is the studio room, prefiltered by WebGPU's PMREM;
//   - View > Render is the WebGPU rendered view (cabinet3d-webgpu-render.js); Photo steps aside.
//   attach(stage, container, model) -> { active(), note(), render, frameTime(n) } (always, for
//   the choice)
Wiring.cabinet3dWebgpu = (function () {
  'use strict';

  const KEY = 'iobuilder-c3d-renderer';
  // Resolved against this script's own URL: import() from a classic script in an opaque-origin
  // page (a sandboxed microsite) has no base URL and refuses a relative specifier.
  const BOOT = new URL('./cabinet3d-webgpu-boot.js', (document.currentScript && document.currentScript.src) || document.baseURI).href;
  const PARAM = 'renderer';
  // the drawing buffer follows the device pixel ratio up to this
  const MAX_RATIO = 3;
  const ratio = () => Math.min(window.devicePixelRatio || 1, MAX_RATIO);

  const wanted = Wiring.cabinet3dChoice.get(PARAM, KEY, ['webgpu', 'webgl']) || 'webgl';
  let active = false;
  let note = '';
  let prepared = null;
  let lostNote = '';
  let lostHandler = null;

  // The choice applies by a reload; the address carries it (and Render's state, ?render=1)
  // where storage does not survive the reload.
  function setChoice(v) {
    const pick = v === 'webgpu' ? 'webgpu' : 'webgl';
    try {
      localStorage.setItem(KEY, pick);
    } catch (err) {
      // storage refused: the address carries the choice
    }
    window.location.replace(Wiring.cabinet3dChoice.href(PARAM, pick));
  }

  // Before the stage is made: the WebGPU modules, an adapter, an initialised renderer.
  // For checks without a WebGPU device (headless software browsers): the same node renderer on
  // three's WebGL 2 backend, set by hand in localStorage (KEY + '-webgl2' = '1').
  function forceWebgl2() {
    try {
      return localStorage.getItem(`${KEY}-webgl2`) === '1';
    } catch (err) {
      return false;
    }
  }

  async function prepare() {
    if (wanted !== 'webgpu') return null;
    try {
      const forced = forceWebgl2();
      if (!forced && !navigator.gpu) throw new Error('this browser has no WebGPU (navigator.gpu)');
      const adapter = forced ? null : await navigator.gpu.requestAdapter();
      if (!forced && !adapter) throw new Error('no WebGPU adapter');
      await import(BOOT);
      const { WGPU } = window.THREE_GPU;
      const renderer = new WGPU.WebGPURenderer({ antialias: true, stencil: true, reversedDepthBuffer: true, forceWebGL: forced });
      await renderer.init();
      if (!forced && (!renderer.backend || !renderer.backend.isWebGPUBackend)) {
        renderer.dispose();
        throw new Error('three fell back to its WebGL 2 backend');
      }
      prepared = renderer;
      active = true;
      if (forced) {
        note = 'WebGPU renderer on its WebGL 2 backend (check mode)';
        return null;
      }
      // a lost device ends the WebGPU drawing: said in the note and the console
      renderer.backend.device.lost.then((info) => {
        console.warn(`WebGPU device lost (${info.reason}): ${info.message}`);
        lostNote = `the WebGPU device was lost (${info.reason || 'unknown'}: ${info.message || ''}); choose WebGL or reload`;
        if (lostHandler) lostHandler(lostNote);
      });
      renderer.backend.device.addEventListener('uncapturederror', (e) => console.warn(`WebGPU error: ${e.error && e.error.message}`));
      const info = adapter.info || {};
      note = `WebGPU (experimental) on ${[info.vendor, info.architecture].filter(Boolean).join(' ') || 'this adapter'}`;
    } catch (err) {
      active = false;
      note = `WebGPU was chosen but is not available here (${err.message}): drawn with WebGL.`;
    }
    return null;
  }

  // the renderer for the stage, once
  function takeRenderer() {
    const r = prepared;
    prepared = null;
    return r;
  }

  // The studio room (as studio-room.js) prefiltered by WebGPU's PMREM.
  function environment(renderer) {
    const { WGPU } = window.THREE_GPU;
    const room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.2, 0.205, 0.215), side: THREE.BackSide })));
    [[7, 5, 0, 4.9, 0, Math.PI / 2, 0, 2.4], [3.5, 3, 4.9, 2.0, 1.5, 0, -Math.PI / 2, 1.9], [4, 2.5, -4.9, 1.0, 0, 0, Math.PI / 2, 0.9],
      [5, 2.5, 0, 1.8, 4.9, 0, Math.PI, 1.3], [5, 2, 0, 1.2, -4.9, 0, 0, 0.7], [8, 8, 0, -4.9, 0, -Math.PI / 2, 0, 0.3]].forEach(([w, h, x, y, z, rx, ry, l]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(l, l, l), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      room.add(m);
    });
    const pmrem = new WGPU.PMREMGenerator(renderer);
    const tex = pmrem.fromScene(room, 0.04).texture;
    return tex;
  }

  // The surface presets as node materials, before every frame (meshes added later included).
  // A mesh remembers the source it was converted from, so the look can change (textures: Render
  // on) and a material set on it later is converted in turn; clipping follows the mesh's current
  // material, where the section sets it.
  function convertScene(stage, textures) {
    const C = Wiring.cabinet3dWebgpuMaterials;
    if (!C) return;
    stage.scene.traverse((o) => {
      // WebGPU draws no LineLoop: closed outlines become a line through their first point again
      if (o.isLineLoop && o.geometry && o.geometry.attributes.position && !o.userData.gpuClosed) {
        const p = o.geometry.attributes.position;
        const a = Array.from(p.array).concat([p.getX(0), p.getY(0), p.getZ(0)]);
        o.geometry = o.geometry.clone();
        o.geometry.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
        o.isLineLoop = false;
        o.userData.gpuClosed = true;
        return;
      }
      // the section caps are stencil work this renderer does not do yet: left out
      if (o.userData.capRoot) {
        o.visible = false;
        return;
      }
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
      const now = o.material;
      const from = o.userData.gpuFrom;
      let src = now;
      if (now.isNodeMaterial) {
        if (!from || from.node !== now) return;
        src = from.source;
      }
      const n = C.convert(src, o, textures);
      if (!n || n === now) return;
      n.clippingPlanes = now.clippingPlanes;
      n.clipIntersection = now.clipIntersection;
      n.clipShadows = now.clipShadows;
      o.userData.gpuFrom = { source: src, node: n };
      o.material = n;
    });
  }

  function attach(stage, container, model) {
    const el = (s) => container.querySelector(s);
    const choiceBtns = [...container.querySelectorAll('[data-gpu]')];
    const noteEl = el('[data-gpu-note]');
    choiceBtns.forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.gpu === wanted));
      b.addEventListener('click', () => { if (b.dataset.gpu !== wanted) setChoice(b.dataset.gpu); });
    });
    if (noteEl) {
      noteEl.textContent = note;
      noteEl.hidden = !note;
    }
    if (!active) return { active: () => false, note: () => note };

    const renderer = stage.renderer;
    // the full device pixel ratio, followed when the window moves to another screen or zooms
    const watchRatio = () => {
      renderer.setPixelRatio(ratio());
      Wiring.cabinet3dStage.resize(stage);
      try {
        window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener('change', watchRatio, { once: true });
      } catch (err) {
        // no media query for the ratio: it stays as set
      }
    };
    watchRatio();

    // a lost device: the note says so and the view stops drawing (no error on every frame)
    lostHandler = (text) => {
      if (noteEl) {
        noteEl.textContent = text;
        noteEl.hidden = false;
      }
      stage.renderHook = () => {};
    };
    if (lostNote) lostHandler(lostNote);
    let textures = false;
    stage.beforeRender.push(() => convertScene(stage, textures));
    const R = Wiring.cabinet3dWebgpuRender;
    const render = R ? R.attach(stage, container, model, { onTextures: (on) => { textures = on; } }) : null;

    return {
      active: () => true,
      note: () => note,
      render,
      // mean time of n frames drawn back to back (ms), waiting for the GPU after the last; each
      // draw is a frame of its own for the node passes (they update once per frame)
      frameTime: async (n) => {
        const nodeFrame = renderer._nodes && renderer._nodes.nodeFrame;
        const draw = () => {
          if (nodeFrame) nodeFrame.update();
          if (stage.renderHook) stage.renderHook();
          else renderer.render(stage.scene, stage.camera);
        };
        // WebGL 2 backend: a one-pixel read waits for the drawing (finish alone may not)
        const px = new Uint8Array(4);
        const wait = () => {
          if (renderer.backend.device) return renderer.backend.device.queue.onSubmittedWorkDone();
          const gl = renderer.backend.gl;
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return Promise.resolve();
        };
        convertScene(stage, textures);
        // warm up: the pipelines compile on the first frames
        for (let i = 0; i < 6; i++) {
          draw();
          await wait();
        }
        const t0 = performance.now();
        for (let i = 0; i < n; i++) draw();
        await wait();
        return (performance.now() - t0) / n;
      }
    };
  }

  return { prepare, takeRenderer, environment, attach, active: () => active, wanted: () => wanted, note: () => note };
})();
