window.Wiring = window.Wiring || {};

// Rendered look of the cabinet 3D view: View > Render (off by default) in the side panel. Off, the
// working view stays exactly as it was. On (three.js add-ons through engine/three-render-boot.js,
// loaded on the first switch on): the site's surroundings (Wiring.scenery, scenery-geom.js;
// Layers > Surroundings) under the sky of the shared site environment (Wiring.siteEnv, turned
// into a look by cabinet3d-weather.js; sky dome and its image-based light in cabinet3d-sky.js),
// the sun from the place and the local time as a cascaded shadow light fitted to the view
// (three's SunLight: two cascades over the first SHADOW_RANGE of the view), rain or snow
// (cabinet3d-precip.js), wet, snowy or frosted surfaces with the photographic texture sets
// (cabinet3d-materials.js) and the mirror image on wet paving (cabinet3d-reflect.js), drawn
// through cabinet3d-render-pipeline.js (occlusion, fog, bloom,
// accumulation while the view stands still, tone mapping). The section plane cuts only the unit
// (cabinet3d-cut.js); while it is on the sun casts no shadow (shadow maps are not clipped, so the
// cut-away half would shade the rest), which the note says. A failure switches Render off and
// says why. Render on or off is kept across reloads (cabinet3d-choice.js). View > Photo traces the
// view progressively while the camera stands still (cabinet3d-photo.js).
Wiring.cabinet3dRender = (function () {
  'use strict';

  // Resolved against this script's own URL: import() from a classic script in an opaque-origin
  // page (a sandboxed microsite) has no base URL and refuses a relative specifier.
  const BOOT = new URL('./three-render-boot.js', (document.currentScript && document.currentScript.src) || document.baseURI).href;
  const FAR = 1.6e6;
  // With a mapped site the ground reaches the horizon.
  const SITE_FAR = 4e7;
  const WORK_FAR = 50000;
  // The sun's cascades cover the view out to a few times the orbit distance, between these.
  const SHADOW_RANGE = 30000;
  const SHADOW_MAX = 600000;
  const SHADOW_SITE = 90000;
  const SUN_DISC = 0.0047;
  // Height of the paved ground in the site frame (scenery areas), the plane of its mirror image.
  const PAVED_Y = -4;

  let boot = null;
  const loadAddons = () => {
    if (!boot) {
      boot = import(BOOT);
      boot.catch(() => { boot = null; });
    }
    return boot;
  };

  // Not cast or received shadows: the sky, lines, points, see-through and unlit surfaces.
  function noShadow(o) {
    if (o.isPoints || o.isLine || o.isSprite || o.userData.sky) return true;
    if (!o.isMesh) return false;
    const m = o.material;
    return !m || Array.isArray(m) || m.transparent || m.colorWrite === false || !!m.isMeshBasicMaterial;
  }

  function attach(stage, container, model) {
    // on the WebGPU renderer the same switch drives its own rendered view (cabinet3d-webgpu-render.js)
    if (Wiring.cabinet3dWebgpu && Wiring.cabinet3dWebgpu.active()) return null;
    const box = container.querySelector('[data-render-group]');
    if (!box) return null;
    box.hidden = true;
    const S = Wiring.scenery;
    const env = Wiring.siteEnv;
    if (!S || !S.location || !model.site || !env) return null;
    box.hidden = false;
    const toggle = box.querySelector('[data-render="toggle"]');
    const photoBtn = box.querySelector('[data-render="photo"]');
    const photoTitle = photoBtn ? photoBtn.title : '';
    const sceneryBtn = container.querySelector('[data-render="scenery"]');
    const attribution = container.querySelector('[data-attribution]');
    if (sceneryBtn) sceneryBtn.hidden = false;
    const note = box.querySelector('.c3d-render-note');
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const M = Wiring.cabinet3dMaterials;
    const LIGHT = Wiring.cabinet3dStage.LIGHT || Math.PI;

    const { renderer, scene, camera } = stage;
    const frame = new THREE.Matrix4().fromArray(model.site.frame);
    const groundY = new THREE.Vector3(0, 0, 0).applyMatrix4(frame).y;
    let on = false;
    let built = null;
    let busy = null;
    let version = 0;
    let look = null;
    let sceneryOn = true;
    let raf = 0;
    let last = 0;
    let accRaf = 0;
    let plainRequest = null;
    let osmRaw = null;
    let terrain = null;
    let aircraft = null;
    let ortho = null;
    let measuredBuildings = null;
    let skyEnv = null;
    let probe = null;
    let probeTimer = 0;
    let probeLast = 0;

    const say = (text) => {
      if (!note) return;
      note.textContent = text || '';
      note.hidden = !text;
    };

    function setShadowFlags() {
      Object.values(stage.sections).forEach((section) => section.traverse((o) => {
        if (!o.isMesh || noShadow(o)) return;
        o.castShadow = true;
        o.receiveShadow = true;
      }));
    }

    function recompile() {
      scene.traverse((o) => {
        [].concat(o.material || []).forEach((m) => { m.needsUpdate = true; });
      });
    }

    function build() {
      const scenery = Wiring.sceneryGeom.build(S, S.north, osmRaw, { terrain, aircraft, ortho, buildings: measuredBuildings });
      // the photo's pixel copies served the build (paint check, roof colours)
      if (ortho) ortho.release();
      scenery.group.applyMatrix4(frame);
      const sun = new THREE.SunLight(0xfff4e5, LIGHT);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 100;
      sun.shadow.camera.far = SHADOW_RANGE;
      sun.shadow.bias = -0.0002;
      sun.shadow.normalBias = 3;
      sun.shadow.radius = 2;
      const sky = Wiring.cabinet3dSky.create(renderer);
      // The sky's light feeds the reflection probe, which lights the scene.
      sky.onEnvironment((tex) => {
        skyEnv = tex;
        if (on) scheduleProbe();
      });
      const precip = Wiring.cabinet3dPrecip.create(stage, groundY);
      const reflect = Wiring.cabinet3dReflect.create(stage);
      // Photo mode leaves out what the tracer cannot take; the ground gets the average colour of
      // its texture set.
      const P = Wiring.cabinet3dPbr;
      const photo = Wiring.cabinet3dPhoto.create(stage, {
        hide: () => [sky.dome, precip.group, sun]
          .concat(scenery.site ? [scenery.site.grass.group, scenery.site.trees.group, scenery.site.traffic.group, scenery.site.glow] : [])
          .concat(scenery.group.children.filter((c) => c.name === 'arrival'))
          .concat(stage.cut && stage.cut.objects ? stage.cut.objects() : [])
          .concat(scene.children.filter((o) => /^(sim-|cfd-)/.test(o.name) || o.userData.meter)),
        ground: () => scenery.ground,
        groundColour: (m) => {
          const set = P && P.SETS[m.material.userData.preset];
          const t = set && set.target;
          return t ? new THREE.Color(`rgb(${t[0]}, ${t[1]}, ${t[2]})`) : m.material.color.clone();
        },
        say
      });
      return { pipeline: Wiring.cabinet3dRenderPipeline.create(stage), scenery, lamps: scenery.lamps(), sun, sky, precip, reflect, photo, saved: null };
    }

    // Reflection probe: the surroundings seen from beside the unit (the unit, the weather and the
    // overlays left out), prefiltered, as the scene's image-based light: metal and glass mirror
    // the apron, the buildings and the sky, and the ground's bounce lights the unit from below.
    // Taken again after a change of the environment, at most every PROBE_MS.
    const PROBE_MS = 2500;
    const probeAt = new THREE.Vector3(0, 1800, 0).applyMatrix4(frame);
    function updateProbe() {
      probeTimer = 0;
      if (!on || !built || !skyEnv) return;
      probeLast = performance.now();
      if (!probe) {
        const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
        probe = { target, camera: new THREE.CubeCamera(50, SITE_FAR, target), pmrem: new THREE.PMREMGenerator(renderer), env: null };
        probe.camera.position.copy(probeAt);
        scene.add(probe.camera);
      }
      const hide = Object.values(stage.sections).concat(built.precip.group, stage.cut && stage.cut.objects ? stage.cut.objects() : [])
        .concat(scene.children.filter((o) => /^(sim-|cfd-)/.test(o.name) || o.userData.meter));
      const shown = hide.map((o) => o.visible);
      hide.forEach((o) => { o.visible = false; });
      const autoShadow = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      const kept = renderer.getRenderTarget();
      scene.environment = skyEnv;
      probe.camera.update(renderer, scene);
      renderer.setRenderTarget(kept);
      renderer.shadowMap.autoUpdate = autoShadow;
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

    const sunDir = new THREE.Vector3(0, 1, 0);

    function renderFrame() {
      const b = built;
      camera.updateMatrixWorld();
      // the sky's drifting clouds come in bands, one per frame
      if (b.sky.bakeStep()) nextFrame();
      if (b.photo.tracing()) {
        b.photo.draw();
        const k = b.photo.samples();
        if (photoBtn && k % 16 === 0) photoBtn.title = `Path-traced photo: ${k} samples`;
        if (!b.photo.done()) nextFrame();
        return;
      }
      const cut = stage.cut && stage.cut.isOn && stage.cut.isOn();
      b.sun.castShadow = b.sun.visible && !cut;
      b.sun.position.copy(sunDir);
      b.sun.shadow.camera.far = Math.min(SHADOW_MAX, Math.max(b.scenery.site ? SHADOW_SITE : SHADOW_RANGE, 6 * camera.position.distanceTo(stage.controls.target)));
      if (sceneryOn) b.scenery.update(camera);
      if (b.scenery.syncOrtho) b.scenery.syncOrtho();
      // grass that came into view starts swaying
      if (!raf) animate();
      const wet = sceneryOn ? look.surface.wet : 0;
      b.pipeline.draw({
        look, sunDir, groundY, animated: b.animating || !!(b.arrival && b.arrival.playing()), lamps: sceneryOn && look.lights > 0.01 ? b.lamps : [], sun: b.sun, sunRadius: SUN_DISC,
        reflect: { pass: b.reflect, y: groundY + PAVED_Y, wet, hide: b.scenery.ground.concat(b.precip.group) }
      });
      if (b.arrival && sceneryOn) b.arrival.afterRender();
      // While the view stands still the next frames refine the image (accumulation).
      if (!b.pipeline.done()) nextFrame();
    }

    function nextFrame() {
      if (accRaf || stage.paused) return;
      accRaf = requestAnimationFrame(() => {
        accRaf = 0;
        if (on && built && plainRequest) plainRequest();
      });
    }

    // Any change asked from outside (orbit, a toggle, a moving overlay) starts the accumulation
    // again; the refinement frames ask through plainRequest.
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
    stage.controls.addEventListener('change', () => {
      if (!on || !built) return;
      built.pipeline.reset();
      built.photo.moved();
    });

    function setPhoto(value) {
      if (!built || !photoBtn) return;
      photoBtn.setAttribute('aria-pressed', String(value));
      if (value) {
        built.photo.start(look, sunDir, built.sky.snapshot()).then(() => stage.requestRender());
      } else {
        built.photo.stop();
        photoBtn.title = photoTitle;
        describe();
        stage.requestRender();
      }
    }

    // Rain, snow and the swaying grass move on their own: their frames keep the accumulation
    // going with a floor on the new frame's weight (cabinet3d-render-pipeline.js) instead of
    // starting it again.
    const drifting = () => !!look && look.cloud > 0.01 && look.precip.wind > 0;
    const moving = () => !!built && ((sceneryOn && (built.precip.active() || built.scenery.animated())) || drifting());
    const windWorld = new THREE.Vector3();
    function tick(now) {
      raf = 0;
      if (!on || !built) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      if (!stage.paused) {
        const own = sceneryOn && (built.precip.active() || built.scenery.animated());
        if (built.precip.active()) built.precip.tick(dt);
        built.scenery.tick(now / 1000);
        windWorld.set(look.precip.windTo[0], 0, look.precip.windTo[1]).transformDirection(frame).multiplyScalar(look.precip.wind);
        const drift = drifting() && built.sky.tick(now / 1000, [windWorld.x, windWorld.z]);
        if (own || drift || built.sky.pending()) {
          built.animating = true;
          if (plainRequest) plainRequest();
        }
      }
      if (moving() && !reduced) raf = requestAnimationFrame(tick);
      else built.animating = false;
    }

    function animate() {
      if (raf || reduced || !moving()) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    }

    function applyEnv(e) {
      if (!on || !built) return;
      if (photoBtn && photoBtn.getAttribute('aria-pressed') === 'true') setPhoto(false);
      look = Wiring.renderWeather.look(e, S);
      sunDir.set(look.sun.dir[0], look.sun.dir[1], look.sun.dir[2]).transformDirection(frame);
      built.sky.update(look, sunDir);
      const sun = built.sun;
      sun.visible = look.sun.intensity > 0.003;
      sun.intensity = look.sun.intensity * LIGHT;
      sun.color.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]);
      const L = stage.lights;
      // The sky's image-based light carries the daylight; the hemisphere light only lifts the night.
      L.hemi.intensity = look.ambient * LIGHT * (0.15 + 0.85 * (1 - look.day));
      L.hemi.color.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]).lerp(new THREE.Color(1, 1, 1), 0.5);
      L.key.intensity = 0;
      L.fill.intensity = 0;
      built.scenery.setWeather({ lights: look.lights });
      built.scenery.setDryness(look.grassDry || 0);
      const windPlan = new THREE.Vector3(look.precip.windTo[0], 0, look.precip.windTo[1]);
      built.scenery.setWind([windPlan.x, windPlan.z], look.precip.wind);
      if (M && M.setWeather) M.setWeather(look.surface);
      const windTo = new THREE.Vector3(look.precip.windTo[0], 0, look.precip.windTo[1]).transformDirection(frame);
      built.precip.set(look.precip, look.precip.wind, [windTo.x, windTo.z]);
      animate();
      describe();
      stage.requestRender();
    }

    function describe() {
      if (!look) return;
      const cut = stage.cut && stage.cut.isOn && stage.cut.isOn();
      say(`Sun ${Math.round(look.sun.elevation)} deg ${look.sun.elevation >= 0 ? 'up' : 'below the horizon'}, azimuth ${Math.round(look.sun.azimuth)} deg${cut && built.sun.visible ? '; no sun shadows while the section is on' : ''}`);
    }

    function setOn(value) {
      if (value === on) return;
      if (!value) {
        on = false;
        toggle.setAttribute('aria-pressed', 'false');
        if (built) setPhoto(false);
        if (built && built.arrival) {
          built.arrival.dispose();
          built.arrival = null;
        }
        if (built && built.place) built.place.enable(false);
        if (photoBtn) photoBtn.disabled = true;
        stage.renderHook = null;
        hookRequests(false);
        if (raf) cancelAnimationFrame(raf);
        if (accRaf) cancelAnimationFrame(accRaf);
        raf = 0;
        accRaf = 0;
        if (built && built.saved) {
          const s = built.saved;
          scene.remove(built.scenery.group, built.sun, built.sky.dome, built.precip.group);
          scene.environment = s.environment;
          if (attribution) attribution.hidden = true;
          renderer.shadowMap.enabled = false;
          camera.far = WORK_FAR;
          camera.updateProjectionMatrix();
          ['hemi', 'key', 'fill'].forEach((k) => {
            stage.lights[k].intensity = s.lights[k];
            stage.lights[k].color.copy(s.colours[k]);
          });
          if (M && M.setWeather) M.setWeather(null);
          if (M && M.setRendered) M.setRendered(false);
          recompile();
          if (stage.cut && stage.cut.refresh) stage.cut.refresh();
        }
        say('');
        stage.requestRender();
        return;
      }
      on = true;
      const mine = ++version;
      toggle.setAttribute('aria-pressed', 'true');
      say('Loading the render passes, the sky, the textures and the site map');
      // the site map, its terrain, its orthophoto and the aircraft model, before the surroundings
      // are built (without the photo the ground keeps its texture sets)
      const sources = () => (built ? null : Promise.all([
        S.osm && S.osm.file && !osmRaw ? Promise.all([
          Wiring.osmSite.load(S.osm.file),
          S.osm.detail && S.osm.detail.file ? Wiring.osmSite.load(S.osm.detail.file).catch(() => null) : null
        ]).then(([main, detail]) => { osmRaw = { main, detail }; }, () => { osmRaw = null; }) : null,
        S.terrain && S.terrain.file && Wiring.siteTerrain && !terrain ? Wiring.siteTerrain.load(S.terrain.file, S.location).then((t) => { terrain = t; }) : null,
        S.osm && S.osm.traffic && S.osm.traffic.model && Wiring.sceneryAircraftModel && !aircraft ? Wiring.sceneryAircraftModel.load(S.osm.traffic.model).then((m) => { aircraft = m; }) : null,
        S.ortho && S.ortho.file && Wiring.siteOrtho && !ortho ? Wiring.siteOrtho.load(S.ortho.file, { gain: S.ortho.gain, location: S.location }).then((x) => { ortho = x; }, () => { ortho = null; }) : null,
        S.terrain && S.terrain.buildings && !measuredBuildings ? fetch(S.terrain.buildings, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((x) => { measuredBuildings = x; }, () => { measuredBuildings = null; }) : null
      ]));
      busy = busy || loadAddons().then(sources).then(() => {
        if (!built) built = build();
        const jobs = [];
        if (M && M.loadTextures) jobs.push(M.loadTextures());
        return Promise.all(jobs);
      });
      busy.then(() => {
        busy = null;
        if (!on || mine !== version) return;
        const L = stage.lights;
        built.saved = {
          environment: scene.environment,
          lights: { hemi: L.hemi.intensity, key: L.key.intensity, fill: L.fill.intensity },
          colours: { hemi: L.hemi.color.clone(), key: L.key.color.clone(), fill: L.fill.color.clone() }
        };
        built.scenery.group.visible = sceneryOn;
        scene.add(built.scenery.group, built.sun, built.sky.dome, built.precip.group);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        camera.far = built.scenery.site ? SITE_FAR : FAR;
        camera.updateProjectionMatrix();
        if (attribution) attribution.hidden = !(built.scenery.site && sceneryOn);
        if (M && M.setRendered) M.setRendered(true);
        recompile();
        setShadowFlags();
        if (stage.cut && stage.cut.refresh) stage.cut.refresh();
        stage.renderHook = renderFrame;
        hookRequests(true);
        if (photoBtn) photoBtn.disabled = false;
        if (built.scenery.site && Wiring.cabinet3dPlace) {
          if (!built.place) built.place = Wiring.cabinet3dPlace.attach(stage, container, { scenery: built.scenery, frame, env });
          if (built.place) built.place.enable(true);
        }
        if (!built.arrival && built.scenery.site && S.arrival && Wiring.cabinet3dArrival) {
          built.arrival = Wiring.cabinet3dArrival.attach(stage, container, { spec: S, site: built.scenery.site, group: built.scenery.group, frame, model: aircraft, say });
        }
        applyEnv(env.get());
        if (built.sky.environment()) {
          skyEnv = built.sky.environment();
          scene.environment = skyEnv;
          scheduleProbe();
        }
      }, (err) => {
        busy = null;
        if (mine !== version) return;
        on = false;
        toggle.setAttribute('aria-pressed', 'false');
        say(`Render is off: ${err && err.message ? err.message : 'the render passes did not load'}`);
      });
    }

    // the choice is kept across reloads (?render=1 and storage, Wiring.cabinet3dChoice)
    const C = Wiring.cabinet3dChoice;
    toggle.addEventListener('click', () => {
      setOn(!on);
      if (C) C.keepRender(on);
    });
    if (C && C.render()) setTimeout(() => setOn(true), 0);
    if (photoBtn) photoBtn.addEventListener('click', () => setPhoto(photoBtn.getAttribute('aria-pressed') !== 'true'));
    if (sceneryBtn) {
      sceneryBtn.addEventListener('click', () => {
        sceneryOn = !sceneryOn;
        sceneryBtn.setAttribute('aria-pressed', String(sceneryOn));
        if (built) built.scenery.group.visible = sceneryOn;
        if (attribution) attribution.hidden = !(on && built && built.scenery.site && sceneryOn);
        if (on) scheduleProbe();
        animate();
        stage.requestRender();
      });
    }
    env.onChange((e) => applyEnv(e));
    // A section switched on or off changes the shadows and the note.
    if (stage.cut && stage.cut.onChange) stage.cut.onChange(() => { if (on && built) describe(); });

    return {
      isOn: () => on,
      set: setOn,
      ready: () => on && !busy && !!built && !!look,
      look: () => look,
      frames: () => (built ? built.pipeline.frames() : 0),
      scene: () => (built ? { scenery: built.scenery, sun: built.sun, sky: built.sky, sunDir, passes: built.pipeline.passes() } : null),
      photo: (value) => setPhoto(value),
      grade: (g) => { if (built) built.pipeline.setGrade(g); stage.requestRender(); },
      photoSamples: () => (built ? built.photo.samples() : 0)
    };
  }

  return { attach };
})();
