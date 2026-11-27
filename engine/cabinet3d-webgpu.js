window.Wiring = window.Wiring || {};

// Experimental WebGPU renderer of the cabinet 3D view (View > Renderer). WebGL stays the default
// and is untouched; the choice is kept in the page address (?renderer=webgpu, which wins) and in
// this browser (Wiring.cabinet3dChoice), and takes effect by a reload. With WebGPU chosen, the
// page loads three's WebGPU bundle (cabinet3d-webgpu-boot.js), asks for an adapter and hands the
// stage a WebGPURenderer (reversed depth buffer, the full device pixel ratio); without
// navigator.gpu, an adapter or a real WebGPU backend it falls back to WebGL and says why. On WebGPU:
//   - the engine's scene is drawn as it is (the core classes are shared); the surface presets
//     become node materials before every frame, as they appear (cabinet3d-webgpu-materials.js:
//     the working view's patterns and generated sets, with Render the photographic sets), the
//     materials and points other modules mark for it are rebuilt (cabinet3d-webgpu-marked.js,
//     cabinet3d-webgpu-site.js), the section clips the unit through a clipping group and its
//     caps keep their stencil (the pass has one);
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
  // The same node renderer on three's WebGL 2 backend (the fallback for browsers without WebGPU,
  // and the check mode of headless software browsers): ?backend=webgl2 in the page address, or
  // KEY + '-webgl2' = '1' in localStorage.
  function forceWebgl2() {
    try {
      if (new URLSearchParams(window.location.search).get('backend') === 'webgl2') return true;
    } catch (err) {
      // no address to read: storage below
    }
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
        note = 'WebGPU renderer on its WebGL 2 backend (the fallback without WebGPU)';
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
    const K = Wiring.cabinet3dWebgpuMarked;
    if (!C) return;
    const swap = [];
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
      // points wider than a pixel become sprites (WebGPU points are one pixel)
      if (o.isPoints && K && o.parent && o.material && o.material.userData && o.material.userData.gpu && o.material.userData.gpu.kind === 'px-points') {
        swap.push(o);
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
      const mark = src.userData && src.userData.gpu;
      let n = null;
      if (mark && mark.kind === 'cap-foam') n = K ? K.material(src) : null;
      else if (mark) n = Wiring.cabinet3dWebgpuSite ? Wiring.cabinet3dWebgpuSite.convert(o) : null;
      else n = C.convert(src, o, textures);
      if (!n || n === now) return;
      n.clippingPlanes = now.clippingPlanes;
      n.clipIntersection = now.clipIntersection;
      n.clipShadows = now.clipShadows;
      o.userData.gpuFrom = { source: src, node: n };
      o.material = n;
    });
    swap.forEach((o) => {
      const s = K.points(o);
      o.parent.add(s);
      o.parent.remove(o);
    });
    if (K) K.sync();
  }

  // The section plane on WebGPU: three's WebGPU renderer clips by ClippingGroup, not by the
  // materials' clipping planes the section sets (cabinet3d-cut.js). The unit's sections move into
  // one clipping group and the cap writers into another inside the cap root (the cap quads stay
  // outside: they lie on the plane); both take the section's planes before every frame.
  function sectionClipping(stage) {
    const { WGPU } = window.THREE_GPU;
    const unit = new WGPU.ClippingGroup();
    unit.name = 'webgpu-section-clip';
    stage.scene.add(unit);
    Object.values(stage.sections).forEach((g) => unit.add(g));
    const writers = new WGPU.ClippingGroup();
    writers.name = 'webgpu-cap-writers';
    return () => {
      const planes = stage.clipPlanes && stage.clipPlanes.length ? stage.clipPlanes : null;
      [unit, writers].forEach((g) => {
        g.enabled = !!planes;
        g.clippingPlanes = planes || [];
      });
      const root = stage.scene.children.find((o) => o.userData && o.userData.capRoot);
      if (!root) return;
      if (writers.parent !== root) root.add(writers);
      root.children.filter((c) => c.userData.capSource).forEach((w) => writers.add(w));
    };
  }

  // three's ACES filmic curve (exposure 1) on a linear colour [r, g, b]
  function aces(c) {
    const k = 1 / 0.6;
    const v = [c[0] * k, c[1] * k, c[2] * k];
    const i = [
      0.59719 * v[0] + 0.35458 * v[1] + 0.04823 * v[2],
      0.076 * v[0] + 0.90834 * v[1] + 0.01566 * v[2],
      0.0284 * v[0] + 0.13383 * v[1] + 0.83777 * v[2]
    ].map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
    return [
      1.60475 * i[0] - 0.53108 * i[1] - 0.07367 * i[2],
      -0.10208 * i[0] + 1.10813 * i[1] - 0.00605 * i[2],
      -0.00327 * i[0] - 0.07276 * i[1] + 1.07602 * i[2]
    ].map((x) => Math.max(0, Math.min(1, x)));
  }

  // The colour that the working view's ACES tone mapping turns into the wanted one: WebGPU tone
  // maps the cleared background with the frame, WebGL clears to the colour as given.
  function untoned(colour) {
    const want = [colour.r, colour.g, colour.b].map((x) => Math.min(x, 0.985));
    const x = want.slice();
    // Newton steps on each channel with its own slope (the curve's cross-talk is small)
    for (let n = 0; n < 40; n++) {
      const f = aces(x);
      for (let k = 0; k < 3; k++) {
        const y = x.slice();
        y[k] += 1e-3;
        const slope = Math.max(0.01, (aces(y)[k] - f[k]) / 1e-3);
        x[k] = Math.max(0, Math.min(20, x[k] + (want[k] - f[k]) / slope));
      }
    }
    return new THREE.Color().setRGB(x[0], x[1], x[2]);
  }

  // mean time of n frames of the WebGL stage drawn back to back (ms); a one-pixel read waits for
  // the drawing after the warm-up and after the last frame
  function glFrameTime(stage, n) {
    const gl = stage.renderer.getContext();
    const px = new Uint8Array(4);
    const draw = () => Wiring.cabinet3dStage.render(stage);
    for (let i = 0; i < 3; i++) draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return (performance.now() - t0) / n;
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
    // View > Frame time: either renderer, the view as it is (for the side-by-side comparison)
    const measureBtn = el('[data-gpu-measure]');
    if (measureBtn) {
      measureBtn.addEventListener('click', () => {
        measureBtn.disabled = true;
        const N = 30;
        const done = (ms) => {
          measureBtn.disabled = false;
          const size = stage.renderer.getDrawingBufferSize(new THREE.Vector2());
          const rendered = active ? stage.webgpu && stage.webgpu.render && stage.webgpu.render.isOn() : stage.rendered && stage.rendered.isOn();
          const text = `${active ? 'WebGPU' : 'WebGL'}: ${ms.toFixed(1)} ms a frame at ${size.x} x ${size.y}${rendered ? ' with Render on' : ''} (${N} frames back to back)`;
          if (noteEl) {
            noteEl.textContent = note ? `${note}. ${text}` : text;
            noteEl.hidden = false;
          }
        };
        if (active) stage.webgpu.frameTime(N).then(done, () => { measureBtn.disabled = false; });
        else done(glFrameTime(stage, N));
      });
    }
    if (!active) return { active: () => false, note: () => note };

    const renderer = stage.renderer;
    // the background as WebGL shows it (the view sets it again on a theme change)
    const plainClear = renderer.setClearColor.bind(renderer);
    renderer.setClearColor = (c, alpha) => plainClear(renderer.toneMapping === THREE.ACESFilmicToneMapping ? untoned(new THREE.Color(c)) : c, alpha);
    plainClear(untoned(renderer.getClearColor(new THREE.Color())), renderer.getClearAlpha());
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
    const clipSync = sectionClipping(stage);
    stage.beforeRender.push(() => {
      convertScene(stage, textures);
      clipSync();
    });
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
          Wiring.cabinet3dStage.render(stage);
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
