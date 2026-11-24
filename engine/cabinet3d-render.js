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
// says why. View > Photo traces the view progressively while the camera stands still
// (cabinet3d-photo.js).
Wiring.cabinet3dRender = (function () {
  'use strict';

  const BOOT = './three-render-boot.js';
  const DEFAULT_SKY = 'vendor/polyhaven/qwantani_noon_puresky_2k.hdr';
  const FAR = 1.6e6;
  const WORK_FAR = 50000;
  const SHADOW_RANGE = 30000;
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
    let hdr = null;
    let busy = null;
    let version = 0;
    let look = null;
    let sceneryOn = true;
    let raf = 0;
    let last = 0;
    let accRaf = 0;
    let plainRequest = null;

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
      const scenery = Wiring.sceneryGeom.build(S, S.north);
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
      sky.onEnvironment((tex) => {
        if (!on) return;
        scene.environment = tex;
        stage.requestRender();
      });
      const precip = Wiring.cabinet3dPrecip.create(stage, groundY);
      const reflect = Wiring.cabinet3dReflect.create(stage);
      // Photo mode leaves out what the tracer cannot take; the ground gets the average colour of
      // its texture set.
      const P = Wiring.cabinet3dPbr;
      const photo = Wiring.cabinet3dPhoto.create(stage, {
        hide: () => [sky.dome, precip.group, sun]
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

    const sunDir = new THREE.Vector3(0, 1, 0);

    function renderFrame() {
      const b = built;
      camera.updateMatrixWorld();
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
      const wet = sceneryOn ? look.surface.wet : 0;
      b.pipeline.draw({
        look, sunDir, groundY, lamps: sceneryOn && look.lights > 0.01 ? b.lamps : [], sun: b.sun, sunRadius: SUN_DISC,
        reflect: { pass: b.reflect, y: groundY + PAVED_Y, wet, hide: b.scenery.ground.concat(b.precip.group) }
      });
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
        built.photo.start(look, sunDir, hdr).then(() => stage.requestRender());
      } else {
        built.photo.stop();
        photoBtn.title = photoTitle;
        describe();
        stage.requestRender();
      }
    }

    function tick(now) {
      raf = 0;
      if (!on || !built) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      if (!stage.paused && built.precip.tick(dt)) stage.requestRender();
      if (built.precip.active() && !reduced) raf = requestAnimationFrame(tick);
    }

    function animate() {
      if (raf || reduced || !built || !built.precip.active()) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    }

    function applyEnv(e) {
      if (!on || !built) return;
      if (photoBtn && photoBtn.getAttribute('aria-pressed') === 'true') setPhoto(false);
      look = Wiring.renderWeather.look(e, S);
      sunDir.set(look.sun.dir[0], look.sun.dir[1], look.sun.dir[2]).transformDirection(frame);
      built.sky.update(look, sunDir, hdr);
      const sun = built.sun;
      sun.visible = look.sun.intensity > 0.003;
      sun.intensity = look.sun.intensity * LIGHT;
      sun.color.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]);
      const L = stage.lights;
      L.hemi.intensity = look.ambient * LIGHT;
      L.hemi.color.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]).lerp(new THREE.Color(1, 1, 1), 0.5);
      L.key.intensity = 0;
      L.fill.intensity = 0;
      built.scenery.setWeather({ lights: look.lights });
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
      say('Loading the render passes, the sky and the textures');
      busy = busy || loadAddons().then(() => {
        if (!built) built = build();
        const jobs = [];
        if (!hdr) jobs.push(Wiring.cabinet3dSky.load(S.sky || DEFAULT_SKY).then((h) => { hdr = h; }));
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
        camera.far = FAR;
        camera.updateProjectionMatrix();
        if (M && M.setRendered) M.setRendered(true);
        recompile();
        setShadowFlags();
        if (stage.cut && stage.cut.refresh) stage.cut.refresh();
        stage.renderHook = renderFrame;
        hookRequests(true);
        if (photoBtn) photoBtn.disabled = false;
        applyEnv(env.get());
        if (built.sky.environment()) scene.environment = built.sky.environment();
      }, (err) => {
        busy = null;
        if (mine !== version) return;
        on = false;
        toggle.setAttribute('aria-pressed', 'false');
        say(`Render is off: ${err && err.message ? err.message : 'the render passes did not load'}`);
      });
    }

    toggle.addEventListener('click', () => setOn(!on));
    if (photoBtn) photoBtn.addEventListener('click', () => setPhoto(photoBtn.getAttribute('aria-pressed') !== 'true'));
    if (sceneryBtn) {
      sceneryBtn.addEventListener('click', () => {
        sceneryOn = !sceneryOn;
        sceneryBtn.setAttribute('aria-pressed', String(sceneryOn));
        if (built) built.scenery.group.visible = sceneryOn;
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
      photoSamples: () => (built ? built.photo.samples() : 0)
    };
  }

  return { attach };
})();
