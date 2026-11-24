window.Wiring = window.Wiring || {};

// Rendered look of the cabinet 3D view: the toolbar group [data-render-group] has Render (off by
// default) and a weather picker. Off, the working view stays exactly as it was. On, the frame is
// drawn through passes (three.js add-ons in vendor/, loaded on the first switch on): the scene
// with the site's scenery (Wiring.scenery, scenery-geom.js) under the sky of the chosen weather
// (cabinet3d-sky.js), the sun from the place and time (sun-position.js) with soft shadows fitted
// to the site bounds, ambient occlusion (SSAOPass, its beauty target with a stencil buffer so the
// section caps stay), ACES tone mapping to sRGB and anti-aliasing (4x multisampling, FXAA where
// WebGL 2 is missing). Wiring.scenery: { location: { lat, lon }, north: [x, z] (site frame),
// sky (HDR file, default the vendored one), weather: { key: { title, time (ISO, UTC), sky:
// 'clear' | 'night' | 'fog', skyColours ({ zenith, horizon, ground, stars } over the drawn sky's
// defaults), sun (share of the full sun), haze (0..1), visibility (m, fog),
// ground ('dry' | 'frost' | 'wet'), lights (0..1), ambient, exposure } }, defaultWeather, plus
// the scenery-geom.js data }. The weather keys are the flow study's case ids: choosing a run of
// the air result picks the weather whose key starts its id. The place is used here only, for the
// sun. While the section plane is on, the sun casts no shadow (shadow maps are not clipped, so
// the cut-away half would shade the rest); the note says so. A failure switches Render off and
// says why.
Wiring.cabinet3dRender = (function () {
  'use strict';

  const ADDONS = ['CopyShader', 'EffectComposer', 'ShaderPass', 'SimplexNoise', 'SSAOShader', 'SSAOPass', 'FXAAShader', 'RGBELoader'];
  const DEFAULT_SKY = 'vendor/polyhaven/qwantani_noon_puresky_2k.hdr';
  const FAR = 1.6e6;
  const WORK_FAR = 50000;
  const SUN = 1.0;
  const CLEAR_VISIBILITY = 3500;
  const SKIES = {
    night: { zenith: [0.004, 0.006, 0.016], horizon: [0.02, 0.024, 0.035], ground: [0.012, 0.012, 0.014], stars: 1 },
    fog: { zenith: [0.5, 0.52, 0.54], horizon: [0.56, 0.58, 0.6], ground: [0.4, 0.41, 0.42], stars: 0 }
  };

  // Tone mapping (three's ACES fit, with its exposure scale) and sRGB, for the last pass to a
  // target: the renderer applies neither when it draws into a target.
  const OUTPUT_SHADER = {
    uniforms: { tDiffuse: { value: null }, exposure: { value: 1 } },
    vertexShader: 'varying vec2 vUv;\nvoid main() {\n\tvUv = uv;\n\tgl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );\n}',
    fragmentShader: [
      'uniform sampler2D tDiffuse;',
      'uniform float exposure;',
      'varying vec2 vUv;',
      'vec3 fit( vec3 v ) {',
      '\tvec3 a = v * ( v + 0.0245786 ) - 0.000090537;',
      '\tvec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;',
      '\treturn a / b;',
      '}',
      'vec3 aces( vec3 c ) {',
      '\tconst mat3 inM = mat3( vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 ) );',
      '\tconst mat3 outM = mat3( vec3( 1.60475, -0.10208, -0.00327 ), vec3( -0.53108, 1.10813, -0.07276 ), vec3( -0.07367, -0.00605, 1.07602 ) );',
      '\treturn clamp( outM * fit( inM * ( c * exposure / 0.6 ) ), 0.0, 1.0 );',
      '}',
      'vec3 srgb( vec3 c ) {',
      '\treturn mix( pow( c, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), c * 12.92, vec3( lessThanEqual( c, vec3( 0.0031308 ) ) ) );',
      '}',
      // Triangular noise of about one 8-bit step, so smooth skies and fog do not band.
      'float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }',
      'void main() {',
      '\tvec4 t = texture2D( tDiffuse, vUv );',
      '\tvec3 c = srgb( aces( t.rgb ) );',
      '\tfloat n = hash( gl_FragCoord.xy ) + hash( gl_FragCoord.yx + 17.0 ) - 1.0;',
      '\tgl_FragColor = vec4( c + n / 255.0, 1.0 );',
      '}'
    ].join('\n')
  };

  let addonsLoading = null;
  function loadAddons() {
    if (!addonsLoading) {
      addonsLoading = ADDONS.reduce((p, name) => p.then(() => new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.src = `vendor/three-0.147.0/${name}.js`;
        el.async = false;
        el.onload = () => resolve();
        el.onerror = () => reject(new Error(`${el.src} did not load`));
        document.head.appendChild(el);
      })), Promise.resolve());
      addonsLoading.catch(() => { addonsLoading = null; });
    }
    return addonsLoading;
  }

  // Not part of the normal and depth pass of the ambient occlusion: lines, points, see-through and
  // unlit surfaces (overlays, section caps and their stencil writers).
  function skipInNormals(o) {
    if (o.isPoints || o.isLine || o.isSprite) return true;
    if (!o.isMesh) return false;
    const m = o.material;
    return !m || Array.isArray(m) || m.transparent || m.colorWrite === false || !!m.isMeshBasicMaterial;
  }

  function attach(stage, container, model) {
    const box = container.querySelector('[data-render-group]');
    if (!box) return null;
    box.hidden = true;
    const S = Wiring.scenery;
    const weathers = (S && S.weather) || null;
    if (!S || !weathers || !model.site || !S.location) return null;
    box.hidden = false;
    const toggle = box.querySelector('[data-render="toggle"]');
    const select = box.querySelector('[data-render="weather"]');
    const note = box.querySelector('.c3d-render-note');
    const keys = Object.keys(weathers);
    select.innerHTML = keys.map((k) => `<option value="${k}">${String(weathers[k].title || k).replace(/[&<>"]/g, '')}</option>`).join('');
    let weather = S.defaultWeather && weathers[S.defaultWeather] ? S.defaultWeather : keys[0];
    select.value = weather;

    const { renderer, scene, camera } = stage;
    const frame = new THREE.Matrix4().fromArray(model.site.frame);
    let on = false;
    let built = null;
    let hdr = null;
    let busy = null;
    let exposure = 1;
    let version = 0;

    const say = (text) => {
      if (!note) return;
      note.textContent = text || '';
      note.hidden = !text;
    };

    function setShadowFlags() {
      Object.values(stage.sections).forEach((section) => section.traverse((o) => {
        if (!o.isMesh || skipInNormals(o)) return;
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
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      const webgl2 = renderer.capabilities.isWebGL2;
      const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
      const composer = new THREE.EffectComposer(renderer, target);
      const ssao = new THREE.SSAOPass(scene, camera, size.x, size.y);
      ssao.beautyRenderTarget.dispose();
      ssao.beautyRenderTarget = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, stencilBuffer: true, samples: webgl2 ? 4 : 0 });
      ssao.ssaoMaterial.uniforms.tDiffuse.value = ssao.beautyRenderTarget.texture;
      ssao.kernelRadius = 60;
      ssao.kernelSize = 16;
      ssao.kernel.length = 0;
      ssao.generateSampleKernel();
      ssao.ssaoMaterial.defines.KERNEL_SIZE = 16;
      ssao.ssaoMaterial.uniforms.kernel.value = ssao.kernel;
      ssao.ssaoMaterial.needsUpdate = true;
      const cache = ssao._visibilityCache;
      ssao.overrideVisibility = function () {
        scene.traverse((o) => {
          cache.set(o, o.visible);
          if (skipInNormals(o)) o.visible = false;
        });
      };
      composer.addPass(ssao);
      const output = new THREE.ShaderPass(OUTPUT_SHADER);
      composer.addPass(output);
      const fxaa = new THREE.ShaderPass(THREE.FXAAShader);
      fxaa.enabled = !webgl2;
      composer.addPass(fxaa);

      const scenery = Wiring.sceneryGeom.build(S, S.north);
      scenery.group.applyMatrix4(frame);
      const sun = new THREE.DirectionalLight(0xfff4e5, SUN);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 2;
      scene.add(sun.target);
      return { composer, ssao, output, fxaa, scenery, sun, size: new THREE.Vector2(), fit: '', saved: null };
    }

    // Shadow camera around the bounds of the view (they grow with the exploded view).
    const sphere = new THREE.Sphere();
    const sunDir = new THREE.Vector3(0, 1, 0);
    function fitShadow() {
      stage.bounds.getBoundingSphere(sphere);
      const key = `${sphere.center.x.toFixed(0)}|${sphere.center.y.toFixed(0)}|${sphere.center.z.toFixed(0)}|${sphere.radius.toFixed(0)}|${sunDir.x.toFixed(3)}|${sunDir.z.toFixed(3)}`;
      if (key === built.fit) return;
      built.fit = key;
      const r = sphere.radius * 1.15;
      const sun = built.sun;
      sun.target.position.copy(sphere.center);
      sun.position.copy(sphere.center).addScaledVector(sunDir, r * 2);
      const cam = sun.shadow.camera;
      cam.left = -r;
      cam.right = r;
      cam.top = r;
      cam.bottom = -r;
      cam.near = r * 0.5;
      cam.far = r * 3.5;
      cam.updateProjectionMatrix();
    }

    function renderFrame() {
      const b = built;
      renderer.getDrawingBufferSize(b.size);
      if (b.size.x !== b.composer.renderTarget1.width || b.size.y !== b.composer.renderTarget1.height) {
        b.composer.setPixelRatio(1);
        b.composer.setSize(b.size.x, b.size.y);
        b.fxaa.material.uniforms.resolution.value.set(1 / b.size.x, 1 / b.size.y);
      }
      const u = b.ssao.ssaoMaterial.uniforms;
      u.cameraNear.value = camera.near;
      u.cameraFar.value = camera.far;
      u.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
      u.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
      b.ssao.minDistance = 0.5 / (camera.far - camera.near);
      b.ssao.maxDistance = 250 / (camera.far - camera.near);
      b.output.uniforms.exposure.value = exposure;
      const cut = stage.cut && stage.cut.isOn && stage.cut.isOn();
      b.sun.castShadow = b.sun.visible && !cut;
      if (b.sun.castShadow) fitShadow();
      b.composer.render();
    }

    function applyWeather() {
      if (!on || !built) return;
      const w = weathers[weather];
      const P = Wiring.sunPosition;
      const sp = P.position(S.location.lat, S.location.lon, new Date(w.time));
      const d = P.direction(sp.azimuth, sp.elevation, S.north || [0, 1]);
      sunDir.set(d[0], d[1], d[2]).transformDirection(frame);
      const clear = (w.sky || 'clear') === 'clear';
      const drawn = Object.assign({}, SKIES[w.sky] || SKIES.fog, w.skyColours || {});
      const sky = clear && hdr ? Wiring.cabinet3dSky.day(renderer, hdr, [sunDir.x, sunDir.y, sunDir.z], w.haze || 0)
        : Wiring.cabinet3dSky.gradient(renderer, drawn);
      const fogColour = new THREE.Color().setRGB(...(w.sky === 'fog' ? drawn.horizon : [0.62, 0.66, 0.7]));
      scene.background = w.sky === 'fog' ? fogColour : sky.background;
      scene.environment = sky.environment;
      // Visibility in metres: the weather's, else from the haze; a clear day still fades the
      // horizon a little (aerial perspective).
      const vis = w.visibility || (w.haze ? 6000 * (1 - w.haze) + 1500 : CLEAR_VISIBILITY);
      scene.fog = vis ? new THREE.FogExp2(fogColour, 1.98 / (vis * 1000)) : null;
      built.sun.visible = clear && sp.elevation > 0;
      built.sun.intensity = SUN * (w.sun === undefined ? 1 : w.sun);
      built.fit = '';
      const L = stage.lights;
      L.hemi.intensity = w.ambient === undefined ? 0.2 : w.ambient;
      L.key.intensity = 0;
      L.fill.intensity = 0;
      built.scenery.setWeather({ ground: w.ground, lights: w.lights || 0 });
      exposure = w.exposure || 1;
      setShadowFlags();
      const where = built.sun.visible ? `; sun ${Math.round(sp.elevation)} deg up, azimuth ${Math.round(sp.azimuth)} deg` : '';
      say(`${w.title || weather}${where}`);
      stage.requestRender();
    }

    function setOn(value) {
      if (value === on) return;
      if (!value) {
        on = false;
        toggle.setAttribute('aria-pressed', 'false');
        stage.renderHook = null;
        if (built) {
          const s = built.saved;
          scene.remove(built.scenery.group, built.sun, built.sun.target);
          scene.background = null;
          scene.environment = s.environment;
          scene.fog = null;
          renderer.shadowMap.enabled = false;
          camera.far = WORK_FAR;
          camera.updateProjectionMatrix();
          ['hemi', 'key', 'fill'].forEach((k) => { stage.lights[k].intensity = s.lights[k]; });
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
      say('Loading the render passes and the sky');
      busy = busy || loadAddons().then(() => {
        if (!built) built = build();
        if (!hdr) return Wiring.cabinet3dSky.load(S.sky || DEFAULT_SKY).then((h) => { hdr = h; });
        return null;
      });
      busy.then(() => {
        busy = null;
        if (!on || mine !== version) return;
        built.saved = { environment: scene.environment, lights: { hemi: stage.lights.hemi.intensity, key: stage.lights.key.intensity, fill: stage.lights.fill.intensity } };
        scene.add(built.scenery.group, built.sun, built.sun.target);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        camera.far = FAR;
        camera.updateProjectionMatrix();
        recompile();
        if (stage.cut && stage.cut.refresh) stage.cut.refresh();
        stage.renderHook = renderFrame;
        applyWeather();
      }, (err) => {
        busy = null;
        if (mine !== version) return;
        on = false;
        toggle.setAttribute('aria-pressed', 'false');
        say(`Render is off: ${err && err.message ? err.message : 'the render passes did not load'}`);
      });
    }

    function pick(key) {
      if (!weathers[key] || key === weather) return;
      weather = key;
      select.value = key;
      applyWeather();
    }

    toggle.addEventListener('click', () => setOn(!on));
    select.addEventListener('change', () => pick(select.value));
    // The air result's run names its study case: its weather follows.
    const runSelect = container.querySelector('[data-sim="run"]');
    const followRun = () => {
      const id = runSelect && runSelect.value;
      if (!id) return;
      const key = keys.find((k) => id === k || id.startsWith(`${k}.`));
      if (key) pick(key);
    };
    if (runSelect) runSelect.addEventListener('change', followRun);
    const simToggle = container.querySelector('[data-sim="toggle"]');
    if (simToggle) simToggle.addEventListener('click', followRun);
    // A section switched on or off changes the shadows and the note.
    if (stage.cut && stage.cut.onChange) {
      stage.cut.onChange((st) => {
        if (!on || !built) return;
        const w = weathers[weather];
        say(`${w.title || weather}${st.on && built.sun.visible ? '; no sun shadows while the section is on' : ''}`);
      });
    }

    return {
      isOn: () => on,
      set: setOn,
      weather: () => weather,
      pick,
      ready: () => on && !busy && !!built
    };
  }

  return { attach };
})();
