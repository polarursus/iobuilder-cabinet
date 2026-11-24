window.Wiring = window.Wiring || {};

// Rendered look of the cabinet 3D view: View > Render (off by default) in the side panel. Off, the
// working view stays exactly as it was. On, the frame is drawn through passes (three.js add-ons in
// vendor/, loaded on the first switch on): the scene with the site's surroundings (Wiring.scenery,
// scenery-geom.js; Layers > Surroundings) under the sky of the shared site environment
// (Wiring.siteEnv, turned into a look by cabinet3d-weather.js: sky dome and its image-based light
// in cabinet3d-sky.js), the sun computed from the place and the time with soft shadows fitted to
// the view bounds, rain or snow (cabinet3d-precip.js), wet, snowy or frosted surfaces (the
// materials' weather), then ambient occlusion (SSAOPass; its beauty target is half float with a
// stencil buffer, so the section caps stay), height fog with the sun's in-scattering and lamp
// halos (cabinet3d-fog.js), ACES tone mapping to sRGB with dithering, and anti-aliasing (4x
// multisampling; FXAA where WebGL 2 is missing). While the section plane is on, the sun casts no
// shadow (shadow maps are not clipped, so the cut-away half would shade the rest). A failure
// switches Render off and says why.
Wiring.cabinet3dRender = (function () {
  'use strict';

  const ADDONS = ['CopyShader', 'EffectComposer', 'ShaderPass', 'SimplexNoise', 'SSAOShader', 'SSAOPass', 'FXAAShader', 'RGBELoader'];
  const DEFAULT_SKY = 'vendor/polyhaven/qwantani_noon_puresky_2k.hdr';
  const FAR = 1.6e6;
  const WORK_FAR = 50000;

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

  // Not part of the normal and depth pass of the ambient occlusion: the sky, lines, points,
  // see-through and unlit surfaces (overlays, section caps and their stencil writers).
  function skipInNormals(o) {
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
    const sceneryBtn = container.querySelector('[data-render="scenery"]');
    if (sceneryBtn) sceneryBtn.hidden = false;
    const note = box.querySelector('.c3d-render-note');
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const M = Wiring.cabinet3dMaterials;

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
      const fog = Wiring.cabinet3dFog.create(ssao.normalRenderTarget.depthTexture);
      composer.addPass(fog.pass);
      const output = new THREE.ShaderPass(OUTPUT_SHADER);
      composer.addPass(output);
      const fxaa = new THREE.ShaderPass(THREE.FXAAShader);
      fxaa.enabled = !webgl2;
      composer.addPass(fxaa);

      const scenery = Wiring.sceneryGeom.build(S, S.north);
      scenery.group.applyMatrix4(frame);
      const sun = new THREE.DirectionalLight(0xfff4e5, 1);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 2;
      const sky = Wiring.cabinet3dSky.create(renderer);
      sky.onEnvironment((tex) => {
        if (!on) return;
        scene.environment = tex;
        stage.requestRender();
      });
      const precip = Wiring.cabinet3dPrecip.create(stage, groundY);
      return { composer, ssao, fog, output, fxaa, scenery, lamps: scenery.lamps(), sun, sky, precip, size: new THREE.Vector2(), fit: '', saved: null };
    }

    // Shadow camera around the bounds of the view (they grow with the exploded view).
    const sphere = new THREE.Sphere();
    const sunDir = new THREE.Vector3(0, 1, 0);
    function fitShadow() {
      stage.bounds.getBoundingSphere(sphere);
      const key = `${sphere.center.x.toFixed(0)}|${sphere.center.y.toFixed(0)}|${sphere.center.z.toFixed(0)}|${sphere.radius.toFixed(0)}|${sunDir.x.toFixed(3)}|${sunDir.y.toFixed(3)}|${sunDir.z.toFixed(3)}`;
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
      camera.updateMatrixWorld();
      const u = b.ssao.ssaoMaterial.uniforms;
      u.cameraNear.value = camera.near;
      u.cameraFar.value = camera.far;
      u.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
      u.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
      b.ssao.minDistance = 0.5 / (camera.far - camera.near);
      b.ssao.maxDistance = 250 / (camera.far - camera.near);
      if (look) {
        b.output.uniforms.exposure.value = look.exposure;
        b.fog.update(stage, look, groundY, sunDir, sceneryOn ? b.lamps : []);
      }
      const cut = stage.cut && stage.cut.isOn && stage.cut.isOn();
      b.sun.castShadow = b.sun.visible && !cut;
      if (b.sun.castShadow) fitShadow();
      b.composer.render();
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
      look = Wiring.renderWeather.look(e, S);
      sunDir.set(look.sun.dir[0], look.sun.dir[1], look.sun.dir[2]).transformDirection(frame);
      built.sky.update(look, sunDir, hdr);
      const sun = built.sun;
      sun.visible = look.sun.intensity > 0.003;
      sun.intensity = look.sun.intensity;
      sun.color.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]);
      built.fit = '';
      const L = stage.lights;
      L.hemi.intensity = look.ambient;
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
        stage.renderHook = null;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        if (built && built.saved) {
          const s = built.saved;
          scene.remove(built.scenery.group, built.sun, built.sun.target, built.sky.dome, built.precip.group);
          scene.background = null;
          scene.environment = s.environment;
          scene.fog = null;
          renderer.shadowMap.enabled = false;
          camera.far = WORK_FAR;
          camera.updateProjectionMatrix();
          ['hemi', 'key', 'fill'].forEach((k) => {
            stage.lights[k].intensity = s.lights[k];
            stage.lights[k].color.copy(s.colours[k]);
          });
          if (M && M.setWeather) M.setWeather(null);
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
        const L = stage.lights;
        built.saved = {
          environment: scene.environment,
          lights: { hemi: L.hemi.intensity, key: L.key.intensity, fill: L.fill.intensity },
          colours: { hemi: L.hemi.color.clone(), key: L.key.color.clone(), fill: L.fill.color.clone() }
        };
        built.scenery.group.visible = sceneryOn;
        scene.add(built.scenery.group, built.sun, built.sun.target, built.sky.dome, built.precip.group);
        scene.background = null;
        scene.fog = null;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        camera.far = FAR;
        camera.updateProjectionMatrix();
        recompile();
        setShadowFlags();
        if (stage.cut && stage.cut.refresh) stage.cut.refresh();
        stage.renderHook = renderFrame;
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
      look: () => look
    };
  }

  return { attach };
})();
