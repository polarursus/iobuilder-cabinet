window.Wiring = window.Wiring || {};

// Photo mode of the rendered view (View > Photo, while Render is on): a progressive path-traced
// image of the scene (three-gpu-pathtracer through engine/three-photo-boot.js), refined sample by
// sample while the camera stands still; while it moves, the rendered view shows and the tracing
// waits STILL_MS after the last move. The tracer takes the scene's meshes and their standard
// materials (colour, roughness, metalness, opacity), lit by the rendered view's sky and clouds
// (without the sun disc) and a directional light for the computed sun. It does not take
// the section plane, the overlays (air result, paths), the texture sets (they live in shader code
// of the rendered view; the ground gets flat colours), the grass blades, trees, aircraft and
// vehicles (instanced), fog, rain or snow: the note says so. Labels stay on top.
//   create(stage, ctx) -> { start(look, sunDir, sky), stop(), moved(), draw(), active(), tracing(),
//     done(), samples() }
//   ctx: { hide: () => [Object3D], ground: () => [Mesh], groundColour(mesh) -> Color, say(text) }
Wiring.cabinet3dPhoto = (function () {
  'use strict';

  // Resolved against this script's own URL: import() from a classic script in an opaque-origin
  // page (a sandboxed microsite) has no base URL and refuses a relative specifier.
  const BOOT = new URL('./three-photo-boot.js', (document.currentScript && document.currentScript.src) || document.baseURI).href;
  const STILL_MS = 400;
  const MAX_SAMPLES = 512;

  let boot = null;
  const loadTracer = () => {
    if (!boot) {
      boot = import(BOOT);
      boot.catch(() => { boot = null; });
    }
    return boot;
  };

  function create(stage, ctx) {
    const { renderer, scene, camera } = stage;
    let tracer = null;
    let on = false;
    let still = true;
    let timer = 0;
    let saved = null;

    function restore() {
      if (!saved) return;
      scene.remove(saved.light);
      saved.light.dispose();
      saved.hidden.forEach(([o, v]) => { o.visible = v; });
      saved.swapped.forEach(([m, mat]) => { m.material = mat; });
      scene.environment = saved.environment;
      scene.background = saved.background;
      if (saved.sky) saved.sky.dispose();
      renderer.toneMappingExposure = saved.exposure;
      saved = null;
    }

    // sky: the rendered view's sky as an equirectangular texture without its sun disc
    // (cabinet3d-sky.js snapshot), or null.
    function start(look, sunDir, sky) {
      if (on) return Promise.resolve();
      on = true;
      ctx.say('Photo: loading the path tracer');
      return loadTracer().then(() => new Promise((resolve) => {
        // Let the note show before the scene is gathered (it can take a few seconds).
        setTimeout(() => {
          if (!on) return resolve();
          if (!tracer) {
            tracer = new THREE.WebGLPathTracer(renderer);
            tracer.minSamples = 1;
            tracer.fadeDuration = 0;
            tracer.renderDelay = 0;
            tracer.rasterizeScene = false;
            tracer.bounces = 6;
            tracer.filterGlossyFactor = 0.5;
          }
          const light = new THREE.DirectionalLight(new THREE.Color().setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]), look.sun.intensity * Math.PI);
          light.position.copy(sunDir).multiplyScalar(100000);
          light.visible = look.sun.intensity > 0.003;
          saved = { light, hidden: [], swapped: [], environment: scene.environment, background: scene.background, sky: null, exposure: renderer.toneMappingExposure };
          ctx.hide().forEach((o) => {
            saved.hidden.push([o, o.visible]);
            o.visible = false;
          });
          ctx.ground().forEach((m) => {
            saved.swapped.push([m, m.material]);
            m.material = new THREE.MeshStandardMaterial({ color: ctx.groundColour(m), roughness: Math.max(0.15, 0.9 - 0.7 * look.surface.wet), metalness: 0 });
          });
          if (sky) {
            saved.sky = sky;
            scene.environment = saved.sky;
            scene.background = saved.sky;
          }
          scene.add(light);
          renderer.toneMappingExposure = look.exposure;
          tracer.setScene(scene, camera);
          const unsupported = look.precip.kind !== 'none' || look.fog.density > 2e-6;
          const cut = stage.cut && stage.cut.isOn && stage.cut.isOn();
          ctx.say(`Photo: path traced while the camera stands still${cut ? '; the section plane is not traced (the whole unit shows)' : ''}${unsupported ? '; rain, snow and fog are not traced' : ''}; texture sets, grass, trees, aircraft and vehicles, the air result and the overlays are not traced`);
          resolve();
        }, 30);
      }));
    }

    function stop() {
      on = false;
      clearTimeout(timer);
      restore();
    }

    // The camera moved: the rendered view shows until it stands still again.
    function moved() {
      if (!on) return;
      still = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        still = true;
        if (tracer && on) tracer.updateCamera();
        stage.requestRender();
      }, STILL_MS);
    }

    function draw() {
      tracer.renderSample();
    }

    return {
      start,
      stop,
      moved,
      draw,
      active: () => on && !!tracer && !!saved,
      tracing: () => on && !!tracer && !!saved && still,
      done: () => !!tracer && tracer.samples >= MAX_SAMPLES,
      samples: () => (tracer ? Math.floor(tracer.samples) : 0)
    };
  }

  return { create };
})();
