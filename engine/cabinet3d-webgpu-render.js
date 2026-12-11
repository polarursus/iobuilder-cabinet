window.Wiring = window.Wiring || {};

// View > Render on the WebGPU renderer (cabinet3d-webgpu.js): the same switch as on WebGL, kept
// across reloads (Wiring.cabinet3dChoice: ?render=1 and storage). It draws the site's
// surroundings with the WebGL scenery code (cabinet3d-webgpu-site.js: map, terrain, orthophoto,
// measured buildings, trees, grass swaying in the wind, traffic and the aircraft model, lamps;
// Layers > Surroundings) under the sky of the shared site environment (Wiring.siteEnv turned into
// a look by cabinet3d-weather.js; cabinet3d-webgpu-sky.js: daylight, clouds drifting with the
// wind, the night sky, baked in bands and prefiltered as the light), the sun from the place and
// the local time as a cascaded shadow light whose range follows the view (three's SunLight, the
// WebGL settings; no sun shadows while the section is on), a reflection probe beside the unit as
// the image light, the photographic texture sets on the presets that name one, and the frame
// pipeline of cabinet3d-webgpu-pipeline.js (occlusion, height fog with the lamp halos, bloom,
// accumulation while the view stands still and, with a floor on the new frame's weight, while
// the clouds drift or the grass sways; tone mapping and the grade). A project without a site
// gets a paved ground disc. Rain and snow (cabinet3d-webgpu-precip.js, stepped on the GPU), wet,
// snowy and frosted surfaces (the materials' weather) and the mirror image on wet paving
// (cabinet3d-webgpu-reflect.js) follow the weather. With the site, the Place section moves the
// unit on the map and the Arrival section plays the taxi-in with the camera's view inset in the
// corner (rendered on its own and laid over the frame). Photo stays on WebGL; the note says so.
//   attach(stage, container, model, { onTextures(on) }) -> { isOn(), set(on), frames() } or null
Wiring.cabinet3dWebgpuRender = (function () {
  'use strict';

  const FAR = 1.6e6;
  // with a mapped site the ground reaches the horizon
  const SITE_FAR = 4e7;
  const SHADOW_SITE = 90000;
  const SHADOW_RANGE = 30000;
  const SHADOW_MAX = 600000;
  const SUN_DISC = 0.0047;
  const PAVED_Y = -4;
  const GROUND_R = 1.5e6;
  const MISSING = 'Photo stays on WebGL';

  // Not cast or received shadows: the sky, lines, points, see-through and unlit surfaces.
  function noShadow(o) {
    if (o.isPoints || o.isLine || o.isSprite || o.userData.sky) return true;
    if (!o.isMesh) return false;
    const m = o.material;
    return !m || Array.isArray(m) || m.transparent || m.colorWrite === false || !!m.isMeshBasicMaterial || !!m.isMeshBasicNodeMaterial;
  }

  // a fixed midday look for a project without a place
  const PLAIN = {
    day: 1, cloud: 0, ambient: 0.2, exposure: 1.3, lights: 0, surface: { wet: 0, snow: 0, frost: 0 },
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
    const sceneryBtn = container.querySelector('[data-render="scenery"]');
    const attribution = container.querySelector('[data-attribution]');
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
    let last = 0;
    let animating = false;
    let skyEnv = null;
    let sceneryOn = true;
    const hasSite = !!(S && S.location && model && model.site);
    if (sceneryBtn && hasSite) sceneryBtn.hidden = false;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function build(site) {
      const { SunLight } = window.THREE_GPU;
      const group = new THREE.Group();
      group.name = 'webgpu-render';
      const scenery = site ? site.scenery : null;
      if (scenery) {
        scenery.group.visible = sceneryOn;
        group.add(scenery.group);
      }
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
      if (!scenery || !scenery.ground || !scenery.ground.length) group.add(ground);
      const sun = new SunLight(0xfff4e5, LIGHT);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 100;
      sun.shadow.camera.far = SHADOW_RANGE;
      sun.shadow.bias = -0.0002;
      sun.shadow.normalBias = 3;
      sun.shadow.radius = 2;
      group.add(sun);
      const precip = Wiring.cabinet3dWebgpuPrecip.create(stage, groundY);
      group.add(precip.group);
      const reflect = Wiring.cabinet3dWebgpuReflect.create(stage);
      return { group, sky, sun, ground, scenery, precip, reflect, lamps: scenery ? scenery.lamps() : [], pipeline: Wiring.cabinet3dWebgpuPipeline.create(stage) };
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
      // a paused view takes no new probe: it is taken once the view draws again
      if (stage.paused) {
        scheduleProbe();
        return;
      }
      probeLast = performance.now();
      const { WGPU } = window.THREE_GPU;
      if (!probe) {
        const target = new WGPU.CubeRenderTarget(256, { type: THREE.HalfFloatType });
        probe = { target, camera: new THREE.CubeCamera(50, FAR, target), pmrem: new WGPU.PMREMGenerator(renderer), env: null };
        probe.camera.position.copy(probeAt);
      }
      const hide = Object.values(stage.sections).concat(built.precip.group, stage.cut && stage.cut.objects ? stage.cut.objects() : [])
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
      const M = Wiring.cabinet3dMaterials;
      if (M && M.setWeather) M.setWeather(look.surface || null);
      const windTo = new THREE.Vector3(look.precip.windTo[0], 0, look.precip.windTo[1]).transformDirection(frame);
      built.precip.set(look.precip, look.precip.wind, [windTo.x, windTo.z]);
      if (built.scenery) {
        built.scenery.setWeather({ lights: look.lights });
        built.scenery.setDryness(look.grassDry || 0);
        built.scenery.setWind([look.precip.windTo[0], look.precip.windTo[1]], look.precip.wind);
      }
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
    const swaying = () => !!built && !!built.scenery && sceneryOn && built.scenery.animated();
    const falling = () => !!built && sceneryOn && built.precip.active();
    const moving = () => drifting() || swaying() || falling();
    const windWorld = new THREE.Vector3();
    function tick(now) {
      raf = 0;
      if (!on || !built) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      if (!stage.paused) {
        const own = swaying() || falling();
        if (built.precip.active()) built.precip.tick(dt);
        if (built.scenery) built.scenery.tick(now / 1000);
        windWorld.set(look.precip.windTo[0], 0, look.precip.windTo[1]).transformDirection(frame).multiplyScalar(look.precip.wind);
        const drift = drifting() && built.sky.tick(now / 1000, [windWorld.x, windWorld.z]);
        if (own || drift || built.sky.pending()) {
          animating = true;
          if (plainRequest) plainRequest();
        }
      }
      if (moving() && !reduced) raf = requestAnimationFrame(tick);
      else animating = false;
    }
    function animate() {
      if (raf || reduced || !moving()) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    }

    function renderFrame() {
      const b = built;
      camera.updateMatrixWorld();
      if (b.sky.bakeStep()) nextFrame();
      const cut = stage.cut && stage.cut.isOn && stage.cut.isOn();
      b.sun.castShadow = b.sun.visible && !cut;
      b.sun.position.copy(sunDir);
      const site = b.scenery && b.scenery.site;
      b.sun.shadow.camera.far = Math.min(SHADOW_MAX, Math.max(site ? SHADOW_SITE : SHADOW_RANGE, 6 * camera.position.distanceTo(stage.controls.target)));
      if (b.scenery) {
        if (sceneryOn) b.scenery.update(camera);
        if (b.scenery.syncOrtho) b.scenery.syncOrtho();
        Wiring.cabinet3dWebgpuSite.frame(b.scenery);
        // grass that came into view starts swaying
        if (!raf) animate();
      }
      const wet = sceneryOn || !b.scenery ? (look.surface ? look.surface.wet : 0) : 0;
      const mirrorHide = (b.scenery ? b.scenery.ground : [b.ground]).concat(b.precip.group);
      b.pipeline.draw({
        look, groundY, lamps: sceneryOn && look.lights > 0.01 ? b.lamps : [], animated: animating || !!(b.arrival && b.arrival.playing()), sun: b.sun, sunDir, sunRadius: SUN_DISC,
        before: () => b.reflect.render(groundY + PAVED_Y, wet, mirrorHide, b.sun, b.sky.dome)
      });
      if (b.arrival && sceneryOn) b.arrival.afterRender();
      if (!b.pipeline.done()) nextFrame();
    }

    // The arrival camera's view in the corner: drawn into its own target, then laid over the
    // frame with the working view's ACES tone mapping, as the WebGL inset is drawn.
    let inset = null;
    function drawInset(cam, rect) {
      const { WGPU, TSL: T } = window.THREE_GPU;
      const ratio = renderer.getPixelRatio();
      const w = Math.max(1, Math.round(rect.w * ratio));
      const h = Math.max(1, Math.round(rect.h * ratio));
      if (!inset) {
        const target = new WGPU.RenderTarget(w, h, { type: THREE.HalfFloatType });
        const pipe = new (WGPU.RenderPipeline || WGPU.PostProcessing)(renderer);
        pipe.outputColorTransform = false;
        pipe.outputNode = T.vec4(T.sRGBTransferOETF(T.clamp(T.acesFilmicToneMapping(T.texture(target.texture).rgb, T.float(1)), T.vec3(0), T.vec3(1))), 1);
        inset = { target, pipe };
      }
      if (inset.target.width !== w || inset.target.height !== h) inset.target.setSize(w, h);
      const auto = built ? built.sun.shadow.autoUpdate : true;
      if (built) built.sun.shadow.autoUpdate = false;
      const kept = renderer.getRenderTarget();
      renderer.setRenderTarget(inset.target);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      const size = renderer.getSize(new THREE.Vector2());
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      // the WebGPU renderer's viewport counts from the top, the inset's rectangle from the bottom
      renderer.setViewport(rect.x, size.y - rect.y - rect.h, rect.w, rect.h);
      inset.pipe.render();
      renderer.setViewport(0, 0, size.x, size.y);
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(kept);
      if (built) built.sun.shadow.autoUpdate = auto;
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
        if (attribution) attribution.hidden = true;
        camera.far = saved.far;
        camera.updateProjectionMatrix();
        ['hemi', 'key', 'fill'].forEach((k) => {
          stage.lights[k].intensity = saved.lights[k];
          stage.lights[k].color.copy(saved.colours[k]);
        });
        saved = null;
      }
      if (hooks && hooks.onTextures) hooks.onTextures(false);
      if (built && built.arrival) {
        built.arrival.dispose();
        built.arrival = null;
      }
      if (built && built.place) built.place.enable(false);
      const M = Wiring.cabinet3dMaterials;
      if (M && M.setWeather) M.setWeather(null);
      say('');
      if (stage.reapply) stage.reapply();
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
      if (stage.setToggles) stage.setToggles({ door: true, dooropen: false });
      say('Loading the texture sets');
      if (hasSite) say('Loading the texture sets and the site');
      const P = Wiring.cabinet3dPbr;
      busy = busy || Promise.all([
        P ? P.load(renderer).catch(() => null) : null,
        !built && hasSite ? Wiring.cabinet3dWebgpuSite.build(S, frame) : null
      ]);
      busy.then(([, site]) => {
        busy = null;
        if (!on || mine !== version) return;
        if (!built) {
          built = build(site);
          built.aircraft = site ? site.aircraft : null;
        }
        const L = stage.lights;
        saved = {
          environment: scene.environment, far: camera.far,
          lights: { hemi: L.hemi.intensity, key: L.key.intensity, fill: L.fill.intensity },
          colours: { hemi: L.hemi.color.clone(), key: L.key.color.clone(), fill: L.fill.color.clone() }
        };
        scene.add(built.group);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        camera.far = built.scenery && built.scenery.site ? SITE_FAR : FAR;
        camera.updateProjectionMatrix();
        if (attribution) attribution.hidden = !(built.scenery && built.scenery.site && sceneryOn);
        setShadowFlags();
        if (hooks && hooks.onTextures) hooks.onTextures(true);
        if (built.scenery && built.scenery.site && Wiring.cabinet3dPlace) {
          if (!built.place) built.place = Wiring.cabinet3dPlace.attach(stage, container, { scenery: built.scenery, frame, env });
          if (built.place) built.place.enable(true);
        }
        if (!built.arrival && built.scenery && built.scenery.site && S.arrival && Wiring.cabinet3dArrival) {
          built.arrival = Wiring.cabinet3dArrival.attach(stage, container, { spec: S, site: built.scenery.site, group: built.scenery.group, frame, model: built.aircraft, say, drawInset });
        }
        stage.renderHook = renderFrame;
        hookRequests(true);
        applyEnv(env ? env.get() : null);
      }, (err) => {
        busy = null;
        if (mine !== version) return;
        on = false;
        toggle.setAttribute('aria-pressed', 'false');
        if (stage.reapply) stage.reapply();
        say(`Render is off: ${err && err.message ? err.message : 'it did not start'}`);
      });
    }

    toggle.addEventListener('click', () => setOn(!on));
    if (sceneryBtn && hasSite) {
      sceneryBtn.addEventListener('click', () => {
        sceneryOn = !sceneryOn;
        sceneryBtn.setAttribute('aria-pressed', String(sceneryOn));
        if (built && built.scenery) built.scenery.group.visible = sceneryOn;
        if (attribution) attribution.hidden = !(on && built && built.scenery && built.scenery.site && sceneryOn);
        if (on) scheduleProbe();
        animate();
        stage.requestRender();
      });
    }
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
