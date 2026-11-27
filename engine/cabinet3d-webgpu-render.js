window.Wiring = window.Wiring || {};

// View > Render on the WebGPU renderer (cabinet3d-webgpu.js): the same switch as on WebGL, kept
// across reloads (Wiring.cabinet3dChoice: ?render=1 and storage). So far it draws the unit
// under the sky of the shared site environment (Wiring.siteEnv turned into a look by
// cabinet3d-weather.js; cabinet3d-webgpu-sky.js: daylight, clouds drifting with the wind, the
// night sky, baked in bands and prefiltered as the light), the sun from the place and the local
// time as a cascaded shadow light whose range follows the view (three's SunLight, the WebGL
// settings; no sun shadows while the section is on), a paved ground, a reflection probe beside
// the unit as the image light, the photographic texture sets on the presets that name one, and
// the frame pipeline of cabinet3d-webgpu-pipeline.js (occlusion, height fog, bloom,
// accumulation while the view stands still and, with a floor on the new frame's weight, while
// the clouds drift; tone mapping and the grade). Not yet on WebGPU: the site (map, terrain,
// photo, buildings, trees, grass, traffic, lamps), rain, snow and the wet, snowy and frosted
// surfaces, and Photo; the note says so.
//   attach(stage, container, model, { onTextures(on) }) -> { isOn(), set(on), frames() } or null
Wiring.cabinet3dWebgpuRender = (function () {
  'use strict';

  const FAR = 1.6e6;
  const SHADOW_RANGE = 30000;
  const SHADOW_MAX = 600000;
  const SUN_DISC = 0.0047;
  const PAVED_Y = -4;
  const GROUND_R = 1.5e6;
  const MISSING = 'not yet on WebGPU: the site, rain and snow, wet and snowy surfaces, and Photo';

  // Not cast or received shadows: the sky, lines, points, see-through and unlit surfaces.
  function noShadow(o) {
    if (o.isPoints || o.isLine || o.isSprite || o.userData.sky) return true;
    if (!o.isMesh) return false;
    const m = o.material;
    return !m || Array.isArray(m) || m.transparent || m.colorWrite === false || !!m.isMeshBasicMaterial || !!m.isMeshBasicNodeMaterial;
  }

  // a fixed midday look for a project without a place
  const PLAIN = {
    day: 1, cloud: 0, ambient: 0.2, exposure: 1.3, lights: 0,
    sun: { elevation: 45, azimuth: 180, dir: [0.45, 0.75, 0.48], intensity: 0.8, colour: [1, 0.96, 0.9] },
    fog: { density: 1e-7, falloff: 1 / 1500000, colour: [0.72, 0.76, 0.8] },
    precip: { kind: 'none', rate: 0, wind: 0, windTo: [0, 1] }
  };

  function attach(stage, container, model, hooks) {
    const box = container.querySelector('[data-render-group]');
    const toggle = box && box.querySelector('[data-render="toggle"]');
    if (!toggle) return null;
    box.hidden = false;
    const photoBtn = box.querySelector('[data-render="photo"]');
    if (photoBtn) {
      photoBtn.hidden = true;
      photoBtn.disabled = true;
    }
    toggle.title = `Rendered look on WebGPU: the sky and the sun of the environment below, sun shadows, ambient occlusion, the photographic texture sets and anti-aliasing (slower); ${MISSING}`;
    const noteEl = box.querySelector('.c3d-render-note');
    const say = (text) => {
      if (!noteEl) return;
      noteEl.textContent = text;
      noteEl.hidden = !text;
    };
    const C = Wiring.cabinet3dChoice;
    const S = Wiring.scenery;
    const env = Wiring.siteEnv;
    const W = Wiring.renderWeather;
    const LIGHT = Wiring.cabinet3dStage.LIGHT || Math.PI;
    const { renderer, scene, camera } = stage;
    const frame = model && model.site && model.site.frame ? new THREE.Matrix4().fromArray(model.site.frame) : new THREE.Matrix4();
    const groundY = new THREE.Vector3(0, 0, 0).applyMatrix4(frame).y;
    const sunDir = new THREE.Vector3(0, 1, 0);
    let on = false;
    let built = null;
    let look = null;
    let saved = null;
    let busy = null;
    let version = 0;
    let plainRequest = null;
    let accRaf = 0;
    let raf = 0;
    let animating = false;
    let skyEnv = null;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function build() {
      const { SunLight } = window.THREE_GPU;
      const group = new THREE.Group();
      group.name = 'webgpu-render';
      const sky = Wiring.cabinet3dWebgpuSky.create(renderer);
      sky.onEnvironment((tex) => {
        skyEnv = tex;
        if (on) scheduleProbe();
      });
      group.add(sky.dome);
      // the paved ground around the unit, in its own Y-up frame for the texture set's joints
      const M = Wiring.cabinet3dMaterials;
      const geo = new THREE.CircleGeometry(GROUND_R, 128).rotateX(-Math.PI / 2);
      const ground = new THREE.Mesh(geo, M ? M.material('concrete', '#9a9890', { context: true }) : new THREE.MeshStandardMaterial({ color: 0x9a9890, roughness: 0.9 }));
      ground.position.y = groundY + PAVED_Y;
      ground.receiveShadow = true;
      ground.name = 'webgpu-ground';
      group.add(ground);
      const sun = new SunLight(0xfff4e5, LIGHT);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 100;
      sun.shadow.camera.far = SHADOW_RANGE;
      sun.shadow.bias = -0.0002;
      sun.shadow.normalBias = 3;
      sun.shadow.radius = 2;
      group.add(sun);
      return { group, sky, sun, ground, pipeline: Wiring.cabinet3dWebgpuPipeline.create(stage) };
    }

    // Reflection probe, as in WebGL: the sky and the ground seen from beside the unit (the unit
    // and the overlays left out), prefiltered, as the scene's image light, so the ground's bounce
    // lights the unit from below; taken again after a change of the environment, at most every
    // PROBE_MS.
    const PROBE_MS = 2500;
    const probeAt = new THREE.Vector3(0, 1800, 0).applyMatrix4(frame);
    let probe = null;
    let probeTimer = 0;
    let probeLast = 0;
    function updateProbe() {
      probeTimer = 0;
      if (!on || !built || !skyEnv) return;
      probeLast = performance.now();
      const { WGPU } = window.THREE_GPU;
      if (!probe) {
        const target = new WGPU.CubeRenderTarget(256, { type: THREE.HalfFloatType });
        probe = { target, camera: new THREE.CubeCamera(50, FAR, target), pmrem: new WGPU.PMREMGenerator(renderer), env: null };
        probe.camera.position.copy(probeAt);
      }
      const hide = Object.values(stage.sections).concat(stage.cut && stage.cut.objects ? stage.cut.objects() : [])
        .concat(scene.children.filter((o) => /^(sim-|cfd-)/.test(o.name) || o.userData.meter));
      const shown = hide.map((o) => o.visible);
      hide.forEach((o) => { o.visible = false; });
      const kept = renderer.getRenderTarget();
      scene.environment = skyEnv;
      probe.camera.update(renderer, scene);
      renderer.setRenderTarget(kept);
      hide.forEach((o, i) => { o.visible = shown[i]; });
      const env = probe.pmrem.fromCubemap(probe.target.texture);
      if (probe.env) probe.env.dispose();
      probe.env = env;
      scene.environment = env.texture;
      stage.requestRender();
    }
    function scheduleProbe() {
      if (probeTimer) return;
      probeTimer = setTimeout(updateProbe, Math.max(30, PROBE_MS - (performance.now() - probeLast)));
    }

    function describe() {
      if (!look) return;
      const cut = stage.cut && stage.cut.isOn && stage.cut.isOn();
      const sunText = S && S.location ? `Sun ${Math.round(look.sun.elevation)} deg ${look.sun.elevation >= 0 ? 'up' : 'below the horizon'}, azimuth ${Math.round(look.sun.azimuth)} deg` : 'A fixed midday sun (the project has no place)';
      say(`${sunText}${cut && built.sun.visible ? '; no sun shadows while the section is on' : ''}; ${MISSING}`);
    }

    function applyEnv(e) {
      if (!on || !built) return;
      look = S && S.location && W && e ? W.look(e, S) : PLAIN;
      sunDir.set(look.sun.dir[0], look.sun.dir[1], look.sun.dir[2]).transformDirection(frame);
      built.sky.update(look, sunDir);
      if (!skyEnv && built.sky.environment()) skyEnv = built.sky.environment();
      scene.environment = probe && probe.env ? probe.env.texture : skyEnv;
      const sun = built.sun;
      sun.visible = look.sun.intensity > 0.003;
      sun.intensity = look.sun.intensity * LIGHT;
      sun.color.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]);
      const L = stage.lights;
      // the sky's image-based light carries the daylight; the hemisphere light only lifts the night
      L.hemi.intensity = look.ambient * LIGHT * (0.15 + 0.85 * (1 - look.day));
      L.hemi.color.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]).lerp(new THREE.Color(1, 1, 1), 0.5);
      L.key.intensity = 0;
      L.fill.intensity = 0;
      scheduleProbe();
      animate();
      describe();
      stage.requestRender();
    }

    function nextFrame() {
      if (accRaf || stage.paused) return;
      accRaf = requestAnimationFrame(() => {
        accRaf = 0;
        if (on && built && plainRequest) plainRequest();
      });
    }

    // any change asked from outside starts the accumulation again; refinement asks through
    // plainRequest
    function hookRequests(hook) {
      if (hook && !plainRequest) {
        plainRequest = stage.requestRender;
        stage.requestRender = () => {
          if (built) built.pipeline.reset();
          plainRequest();
        };
      } else if (!hook && plainRequest) {
        stage.requestRender = plainRequest;
        plainRequest = null;
      }
    }
    stage.controls.addEventListener('change', () => { if (on && built) built.pipeline.reset(); });

    // The clouds drift with the wind: a new bake now and then, its bands one per frame, and the
    // frames keep the accumulation going with a floor on their weight instead of starting it again.
    const drifting = () => !!look && look.cloud > 0.01 && !!look.precip && look.precip.wind > 0;
    const windWorld = new THREE.Vector3();
    function tick(now) {
      raf = 0;
      if (!on || !built) return;
      if (!stage.paused) {
        windWorld.set(look.precip.windTo[0], 0, look.precip.windTo[1]).transformDirection(frame).multiplyScalar(look.precip.wind);
        const drift = drifting() && built.sky.tick(now / 1000, [windWorld.x, windWorld.z]);
        if (drift || built.sky.pending()) {
          animating = true;
          if (plainRequest) plainRequest();
        }
      }
      if (drifting() && !reduced) raf = requestAnimationFrame(tick);
      else animating = false;
    }
    function animate() {
      if (raf || reduced || !drifting()) return;
      raf = requestAnimationFrame(tick);
    }

    function renderFrame() {
      const b = built;
      camera.updateMatrixWorld();
      if (b.sky.bakeStep()) nextFrame();
      const cut = stage.cut && stage.cut.isOn && stage.cut.isOn();
      b.sun.castShadow = b.sun.visible && !cut;
      b.sun.position.copy(sunDir);
      b.sun.shadow.camera.far = Math.min(SHADOW_MAX, Math.max(SHADOW_RANGE, 6 * camera.position.distanceTo(stage.controls.target)));
      b.pipeline.draw({ look, groundY, lamps: [], animated: animating, sun: b.sun, sunDir, sunRadius: SUN_DISC });
      if (!b.pipeline.done()) nextFrame();
    }

    function setShadowFlags() {
      Object.values(stage.sections).forEach((s) => s.traverse((o) => {
        if (!o.isMesh && !o.isPoints && !o.isLine) return;
        const cast = !noShadow(o);
        o.castShadow = cast;
        o.receiveShadow = cast;
      }));
    }

    function off() {
      on = false;
      version++;
      toggle.setAttribute('aria-pressed', 'false');
      if (accRaf) cancelAnimationFrame(accRaf);
      if (raf) cancelAnimationFrame(raf);
      accRaf = 0;
      raf = 0;
      animating = false;
      if (probeTimer) clearTimeout(probeTimer);
      probeTimer = 0;
      stage.renderHook = null;
      hookRequests(false);
      if (built && saved) {
        scene.remove(built.group);
        scene.environment = saved.environment;
        renderer.shadowMap.enabled = false;
        camera.far = saved.far;
        camera.updateProjectionMatrix();
        ['hemi', 'key', 'fill'].forEach((k) => {
          stage.lights[k].intensity = saved.lights[k];
          stage.lights[k].color.copy(saved.colours[k]);
        });
        saved = null;
      }
      if (hooks && hooks.onTextures) hooks.onTextures(false);
      say('');
      stage.requestRender();
    }

    function setOn(value) {
      if (!!value === on) return;
      C.keepRender(!!value);
      if (!value) {
        off();
        return;
      }
      on = true;
      const mine = ++version;
      toggle.setAttribute('aria-pressed', 'true');
      say('Loading the texture sets');
      const P = Wiring.cabinet3dPbr;
      busy = busy || (P ? P.load(renderer).catch(() => null) : Promise.resolve());
      busy.then(() => {
        busy = null;
        if (!on || mine !== version) return;
        if (!built) built = build();
        const L = stage.lights;
        saved = {
          environment: scene.environment, far: camera.far,
          lights: { hemi: L.hemi.intensity, key: L.key.intensity, fill: L.fill.intensity },
          colours: { hemi: L.hemi.color.clone(), key: L.key.color.clone(), fill: L.fill.color.clone() }
        };
        scene.add(built.group);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        camera.far = FAR;
        camera.updateProjectionMatrix();
        setShadowFlags();
        if (hooks && hooks.onTextures) hooks.onTextures(true);
        stage.renderHook = renderFrame;
        hookRequests(true);
        applyEnv(env ? env.get() : null);
      }, (err) => {
        busy = null;
        if (mine !== version) return;
        on = false;
        toggle.setAttribute('aria-pressed', 'false');
        say(`Render is off: ${err && err.message ? err.message : 'it did not start'}`);
      });
    }

    toggle.addEventListener('click', () => setOn(!on));
    if (env && env.onChange) env.onChange((e) => applyEnv(e));
    if (stage.cut && stage.cut.onChange) stage.cut.onChange(() => { if (on && built) describe(); });
    // Render chosen before the reload comes back on
    if (C.render()) setTimeout(() => setOn(true), 0);

    return {
      isOn: () => on,
      set: setOn,
      ready: () => on && !busy && !!built && !!look,
      frames: () => (built ? built.pipeline.frames() : 0),
      grade: (g) => { if (built) built.pipeline.setGrade(g); stage.requestRender(); }
    };
  }

  return { attach };
})();
