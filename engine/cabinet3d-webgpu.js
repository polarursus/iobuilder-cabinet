window.Wiring = window.Wiring || {};

// Experimental WebGPU renderer of the cabinet 3D view (View > Renderer). WebGL stays the default
// and is untouched; the choice is kept in this browser (localStorage) and in the page address
// (?renderer=webgpu), and takes effect by a reload. With WebGPU chosen, the page loads three's WebGPU bundle (cabinet3d-webgpu-boot.js),
// asks for an adapter and hands the stage a WebGPURenderer; without navigator.gpu, an adapter or
// a real WebGPU backend it falls back to WebGL and says why. On WebGPU:
//   - the engine's scene is drawn as it is (the core classes are shared); the surface presets
//     become node materials (cabinet3d-webgpu-materials.js) before every frame, as they appear;
//   - the image light is the studio room again, prefiltered by WebGPU's PMREM;
//   - the WebGL Render and Photo switches step aside for Render core (WebGPU): the Preetham sky
//     model (SkyMesh) drawn as the background and, prefiltered, as the image light, the sun from the place and
//     the hour (three's SunLight with cascaded shadows), a ground disc, PBR Neutral tone mapping,
//     and a node pipeline of ambient occlusion (GTAO), temporal reprojection (TRAA, the history
//     settling over ACCUMULATE frames while the camera stands still) and bloom.
//   Not on WebGPU (they are GLSL): the WebGL Render view (OSM site, terrain, orthophoto, weather,
//   wet ground, grass, trees, clouds, fog, rain and snow, arrival, the camera inset), Photo.
//   attach(stage, container, model) -> { active(), note(), frameTime(n) } (always, for the choice)
Wiring.cabinet3dWebgpu = (function () {
  'use strict';

  const KEY = 'iobuilder-c3d-renderer';
  // Resolved against this script's own URL: import() from a classic script in an opaque-origin
  // page (a sandboxed microsite) has no base URL and refuses a relative specifier.
  const BOOT = new URL('./cabinet3d-webgpu-boot.js', (document.currentScript && document.currentScript.src) || document.baseURI).href;
  const LIGHT = Math.PI;
  // frames drawn after the camera stops, for the temporal history to settle
  const ACCUMULATE = 32;

  // The choice also rides in the page address (?renderer=webgpu), which wins over the stored
  // one: a sandboxed microsite's storage does not survive the reload that applies it.
  const PARAM = 'renderer';
  function fromAddress() {
    try {
      const v = new URLSearchParams(window.location.search).get(PARAM);
      return v === 'webgpu' || v === 'webgl' ? v : null;
    } catch (err) {
      return null;
    }
  }

  let wanted = fromAddress();
  if (!wanted) {
    try {
      wanted = localStorage.getItem(KEY) === 'webgpu' ? 'webgpu' : 'webgl';
    } catch (err) {
      wanted = 'webgl';
    }
  }
  let active = false;
  let note = '';
  let prepared = null;
  let lostNote = '';
  let lostHandler = null;

  function setChoice(v) {
    const pick = v === 'webgpu' ? 'webgpu' : 'webgl';
    try {
      localStorage.setItem(KEY, pick);
    } catch (err) {
      // storage refused: the address below carries the choice
    }
    const url = new URL(window.location.href);
    url.searchParams.set(PARAM, pick);
    window.location.replace(url.href);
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
      const renderer = new WGPU.WebGPURenderer({ antialias: true, stencil: true, forceWebGL: forced });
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
  function convertScene(stage) {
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
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.isNodeMaterial) return;
      const n = C.convert(o.material, o);
      if (!n) return;
      if (o.material.clippingPlanes) n.clippingPlanes = o.material.clippingPlanes;
      o.material = n;
    });
  }

  function attach(stage, container, model) {
    const el = (s) => container.querySelector(s);
    const choiceBtns = [...container.querySelectorAll('[data-gpu]')];
    const noteEl = el('[data-gpu-note]');
    const coreBtn = el('[data-gpu-render]');
    choiceBtns.forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.gpu === wanted));
      b.addEventListener('click', () => { if (b.dataset.gpu !== wanted) setChoice(b.dataset.gpu); });
    });
    if (noteEl) {
      noteEl.textContent = note;
      noteEl.hidden = !note;
    }
    if (!active) return { active: () => false, note: () => note };

    // a lost device: the note says so and the view stops drawing (no error on every frame)
    lostHandler = (text) => {
      if (noteEl) {
        noteEl.textContent = text;
        noteEl.hidden = false;
      }
      stage.renderHook = () => {};
    };
    if (lostNote) lostHandler(lostNote);
    stage.beforeRender.push(() => convertScene(stage));
    // the WebGL rendered view and the path tracer are GLSL: their switches step aside
    ['[data-render="toggle"]', '[data-render="photo"]'].forEach((s) => {
      const b = el(s);
      if (b) {
        b.hidden = true;
        b.disabled = true;
      }
    });
    if (coreBtn) coreBtn.hidden = false;

    const { WGPU, TSL: T, ao, denoise, bloom, traa, SunLight, SkyMesh } = window.THREE_GPU;
    const renderer = stage.renderer;
    const frame = model && model.site && model.site.frame ? new THREE.Matrix4().fromArray(model.site.frame) : new THREE.Matrix4();
    let core = null;

    function sunDirection() {
      const S = Wiring.scenery;
      const W = Wiring.renderWeather;
      const env = Wiring.siteEnv ? Wiring.siteEnv.get() : null;
      if (S && W && env) {
        const look = W.look(env, S);
        if (look && look.sun && look.sun.dir) return { dir: new THREE.Vector3().fromArray(look.sun.dir).transformDirection(frame), look };
      }
      return { dir: new THREE.Vector3(0.5, 0.8, 0.3).normalize(), look: null };
    }

    function coreOn() {
      const saved = {
        environment: stage.scene.environment, background: stage.scene.background, far: stage.camera.far,
        tone: renderer.toneMapping, exposure: renderer.toneMappingExposure,
        lights: { hemi: stage.lights.hemi.intensity, key: stage.lights.key.intensity, fill: stage.lights.fill.intensity }
      };
      const group = new THREE.Group();
      group.name = 'webgpu-core';
      const groundY = new THREE.Vector3(0, 0, 0).applyMatrix4(frame).y;
      // the sky model drawn as the background (at the far plane), and prefiltered as the light
      const sky = new SkyMesh();
      sky.scale.setScalar(4e6);
      group.add(sky);
      const ground = new THREE.Mesh(new THREE.CircleGeometry(400000, 96), new WGPU.MeshStandardNodeMaterial({ color: 0x9a9890, roughness: 0.9 }));
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = groundY - 4;
      ground.receiveShadow = true;
      group.add(ground);
      // the cascades as in the WebGL rendered view (mm): out to a few times the orbit distance
      const sun = new SunLight(0xfff4e5, 3 * LIGHT);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 100;
      sun.shadow.camera.far = Math.max(30000, 6 * stage.camera.position.distanceTo(stage.controls.target));
      sun.shadow.bias = -0.0002;
      sun.shadow.normalBias = 3;
      group.add(sun);
      stage.scene.add(group);
      stage.camera.far = 1e7;
      stage.camera.updateProjectionMatrix();
      renderer.shadowMap.enabled = true;
      // the sky model's radiance wants about half the exposure of the studio view
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 0.34;
      Object.values(stage.sections).forEach((s) => s.traverse((o) => {
        if (!o.isMesh || !o.material || o.material.transparent) return;
        o.castShadow = true;
        o.receiveShadow = true;
      }));
      stage.lights.key.intensity = 0;
      stage.lights.fill.intensity = 0;
      stage.lights.hemi.intensity = 0.15 * LIGHT;
      // the sky, its prefiltered light and the sun from the place and the hour
      const envScene = new THREE.Scene();
      const envSky = new SkyMesh();
      // inside the prefilter's cube camera (near 0.1, far 100)
      envSky.scale.setScalar(50);
      envScene.add(envSky);
      const pmrem = new WGPU.PMREMGenerator(renderer);
      function applySun() {
        const s = sunDirection();
        [sky, envSky].forEach((k) => {
          k.sunPosition.value.copy(s.dir);
          k.turbidity.value = s.look ? Math.max(2, Math.min(10, 2 + 8 * (s.look.haze || 0))) : 3;
          k.cloudCoverage.value = s.look && s.look.cloud !== undefined ? s.look.cloud : 0.2;
        });
        sun.position.copy(s.dir).multiplyScalar(1);
        sun.intensity = s.dir.y > 0 ? 1.2 * LIGHT : 0;
        if (core && core.envTarget) core.envTarget.dispose();
        const target = pmrem.fromScene(envScene, 0.02);
        stage.scene.environment = target.texture;
        stage.scene.background = null;
        // less sky light than the model gives keeps the white coat from turning blue
        stage.scene.environmentIntensity = 0.35;
        if (core) core.envTarget = target;
        stage.requestRender();
        return target;
      }
      // node pipeline: the scene with its normals, ambient occlusion, bloom
      const scenePass = T.pass(stage.scene, stage.camera);
      scenePass.setMRT(T.mrt({ output: T.output, normal: (T.packNormalToRGB || T.directionToColor)(T.normalView), velocity: T.velocity }));
      const colour = scenePass.getTextureNode('output');
      const normal = T.sample((uv) => (T.unpackRGBToNormal || T.colorToDirection)(scenePass.getTextureNode('normal').sample(uv)));
      const depth = scenePass.getTextureNode('depth');
      const aoPass = ao(depth, normal, stage.camera);
      aoPass.resolutionScale = 0.5;
      // the scene is in millimetres: radius and thickness of the occlusion to match
      aoPass.radius.value = 150;
      aoPass.thickness.value = 40;
      // denoised, and none on the sky
      const smooth = denoise(aoPass.getTextureNode(), depth, normal, stage.camera);
      const occlusion = T.mix(T.float(1), smooth.r, T.step(depth.r, T.float(0.99999)));
      const lit = T.vec4(colour.rgb.mul(occlusion), colour.a);
      // temporal reprojection: the frames add up while the camera stands still (TRAA jitters the
      // camera each frame and keeps the history), then bloom on the settled image
      const settled = traa ? traa(lit, depth, scenePass.getTextureNode('velocity'), stage.camera) : lit;
      const pipeline = new (WGPU.RenderPipeline || WGPU.PostProcessing)(renderer);
      pipeline.outputNode = settled.add(bloom(settled, 0.15, 0.4, 0.9));
      core = { group, saved, pipeline, envTarget: null, pmrem };
      core.envTarget = applySun();
      core.unwatch = Wiring.siteEnv && Wiring.siteEnv.onChange ? Wiring.siteEnv.onChange(() => applySun()) : null;
      // while the camera stands still, ACCUMULATE more frames are drawn so the history converges
      let still = 0;
      const moved = () => { still = 0; };
      stage.controls.addEventListener('change', moved);
      core.unmove = () => stage.controls.removeEventListener('change', moved);
      stage.renderHook = () => {
        pipeline.render();
        if (traa && ++still < ACCUMULATE) stage.requestRender();
      };
      stage.requestRender();
    }

    function coreOff() {
      if (!core) return;
      const s = core.saved;
      stage.scene.remove(core.group);
      if (core.unwatch) core.unwatch();
      if (core.unmove) core.unmove();
      stage.scene.environment = s.environment;
      stage.scene.background = s.background;
      stage.camera.far = s.far;
      stage.camera.updateProjectionMatrix();
      renderer.toneMapping = s.tone;
      renderer.toneMappingExposure = s.exposure;
      renderer.shadowMap.enabled = false;
      Object.entries(s.lights).forEach(([k, v]) => { stage.lights[k].intensity = v; });
      stage.renderHook = null;
      core = null;
      stage.requestRender();
    }

    if (coreBtn) {
      coreBtn.addEventListener('click', () => {
        if (core) coreOff();
        else coreOn();
        coreBtn.setAttribute('aria-pressed', String(!!core));
      });
    }

    return {
      active: () => true,
      note: () => note,
      // mean time of n frames drawn back to back (ms), waiting for the GPU after the last
      frameTime: async (n) => {
        const draw = () => (stage.renderHook ? stage.renderHook() : renderer.render(stage.scene, stage.camera));
        // WebGL 2 backend: a one-pixel read waits for the drawing (finish alone may not)
        const px = new Uint8Array(4);
        const wait = () => {
          if (renderer.backend.device) return renderer.backend.device.queue.onSubmittedWorkDone();
          const gl = renderer.backend.gl;
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return Promise.resolve();
        };
        convertScene(stage);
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
