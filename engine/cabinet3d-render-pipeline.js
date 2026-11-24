window.Wiring = window.Wiring || {};

// Frame of the rendered 3D view (cabinet3d-render.js), drawn through its own targets:
//   1 the scene into a half float target with a float depth and stencil texture (the section caps
//     need the stencil; the float depth with three's reversed depth buffer keeps millimetre
//     layers apart at any distance)
//   2 ground-truth ambient occlusion from that depth (GTAOPass, normals rebuilt from the depth,
//     Poisson denoised), multiplied into the image
//   3 height fog with the sun's in-scattering and lamp halos (cabinet3d-fog.js)
//   4 bloom of the brightest parts (lamps, the sun's glints)
//   5 temporal accumulation: while nothing moves, each frame is drawn with a sub-pixel camera
//     offset (Halton) and the sun moved within its disc, and averaged with the frames before, up
//     to FRAMES; the edges, soft shadows and the occlusion noise settle
//   6 ACES tone mapping to sRGB with dithering, then FXAA while the view moves (no accumulation)
// Wet paved ground first gets its mirror image (cabinet3d-reflect.js), with the same jitter.
// create(stage) -> { draw(frame), reset(), done(), dispose() }; frame: { look, sunDir (world),
// groundY, lamps, sun (the light, moved for the jitter), sunRadius (rad), reflect: { pass, y,
// wet, hide } }.
Wiring.cabinet3dRenderPipeline = (function () {
  'use strict';

  const FRAMES = 48;

  // Tone mapping (three's ACES fit with its exposure scale), sRGB, and triangular noise of about
  // one 8-bit step against banding.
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
      'float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }',
      'void main() {',
      '\tvec3 c = srgb( aces( texture2D( tDiffuse, vUv ).rgb ) );',
      '\tfloat n = hash( gl_FragCoord.xy ) + hash( gl_FragCoord.yx + 17.0 ) - 1.0;',
      '\tgl_FragColor = vec4( c + n / 255.0, 1.0 );',
      '}'
    ].join('\n')
  };

  const ACCUMULATE_SHADER = {
    uniforms: { tNew: { value: null }, tAcc: { value: null }, weight: { value: 1 } },
    vertexShader: OUTPUT_SHADER.vertexShader,
    fragmentShader: [
      'uniform sampler2D tNew;',
      'uniform sampler2D tAcc;',
      'uniform float weight;',
      'varying vec2 vUv;',
      'void main() {',
      '\tgl_FragColor = mix( texture2D( tAcc, vUv ), texture2D( tNew, vUv ), weight );',
      '}'
    ].join('\n')
  };

  // Halton (2, 3) point k, centred on 0.
  function halton(k, base) {
    let f = 1;
    let r = 0;
    for (let i = k; i > 0; i = Math.floor(i / base)) {
      f /= base;
      r += f * (i % base);
    }
    return r - 0.5;
  }

  function create(stage) {
    const { renderer, scene, camera } = stage;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const depth = new THREE.DepthTexture(size.x, size.y, THREE.FloatType);
    depth.format = THREE.DepthStencilFormat;
    const beauty = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthTexture: depth, stencilBuffer: true });
    const target = () => new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
    const a = target();
    const b = target();
    let accRead = target();
    let accWrite = target();
    const ldr = new THREE.WebGLRenderTarget(size.x, size.y, { depthBuffer: false });

    const gtao = new THREE.GTAOPass(scene, camera, size.x, size.y);
    gtao.setGBuffer(depth);
    // Sizes in millimetres (the scene's unit): the occlusion reaches 50 cm, thin parts 20 cm deep.
    gtao.updateGtaoMaterial({ radius: 500, thickness: 200, distanceExponent: 1.6, distanceFallOff: 1, scale: 1.4, samples: 16 });
    gtao.updatePdMaterial({ samples: 16, rings: 2, radius: 6 });
    const fog = Wiring.cabinet3dFog.create(depth);
    const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.28, 0.45, 1.6);
    const acc = new THREE.ShaderPass(ACCUMULATE_SHADER);
    const output = new THREE.ShaderPass(OUTPUT_SHADER);
    const fxaa = new THREE.ShaderPass(THREE.FXAAShader);
    fxaa.material.uniforms.resolution.value.set(1 / size.x, 1 / size.y);

    let n = 0;
    const current = new THREE.Vector2();
    const sunSave = new THREE.Vector3();
    const jitterAxis = new THREE.Vector3();

    function resize() {
      renderer.getDrawingBufferSize(current);
      if (current.x === size.x && current.y === size.y) return;
      size.copy(current);
      [beauty, a, b, accRead, accWrite, ldr].forEach((t) => t.setSize(size.x, size.y));
      gtao.setSize(size.x, size.y);
      bloom.setSize(size.x, size.y);
      fxaa.material.uniforms.resolution.value.set(1 / size.x, 1 / size.y);
      n = 0;
    }

    // The sun moved within its disc for the soft shadow of the accumulation.
    function jitterSun(sun, dir, radius, k) {
      sunSave.copy(sun.position);
      if (!k || !radius) return;
      jitterAxis.set(halton(k, 5), 0, halton(k, 7)).cross(dir);
      if (jitterAxis.lengthSq() < 1e-12) return;
      jitterAxis.normalize();
      sun.position.copy(dir).applyAxisAngle(jitterAxis, radius * Math.sqrt(halton(k, 2) + 0.5));
    }

    function draw(f) {
      resize();
      const still = n > 0;
      if (still) camera.setViewOffset(size.x, size.y, halton(n, 2), halton(n, 3), size.x, size.y);
      if (f.sun) jitterSun(f.sun, f.sunDir, f.sunRadius, n);
      camera.updateMatrixWorld();
      if (f.reflect) f.reflect.pass.render(f.reflect.y, f.reflect.wet, f.reflect.hide);

      renderer.setRenderTarget(beauty);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);
      gtao.render(renderer, a, beauty);
      fog.update(stage, f.look, f.groundY, f.sunDir, f.lamps);
      fog.pass.render(renderer, b, a);
      bloom.render(renderer, null, b);

      acc.uniforms.tNew.value = b.texture;
      acc.uniforms.tAcc.value = accRead.texture;
      acc.uniforms.weight.value = 1 / (n + 1);
      acc.render(renderer, accWrite, null);
      const t = accRead;
      accRead = accWrite;
      accWrite = t;

      output.uniforms.exposure.value = f.look.exposure;
      if (still) {
        output.renderToScreen = true;
        output.render(renderer, null, accRead);
      } else {
        output.renderToScreen = false;
        output.render(renderer, ldr, accRead);
        fxaa.renderToScreen = true;
        fxaa.render(renderer, null, ldr);
      }
      if (still) camera.clearViewOffset();
      if (f.sun) f.sun.position.copy(sunSave);
      n = Math.min(n + 1, FRAMES);
    }

    function dispose() {
      [beauty, a, b, accRead, accWrite, ldr].forEach((t) => t.dispose());
      depth.dispose();
      gtao.dispose();
      bloom.dispose();
      [acc, output, fxaa, fog.pass].forEach((p) => p.dispose());
    }

    return { draw, reset: () => { n = 0; }, done: () => n >= FRAMES, frames: () => n, dispose, passes: () => ({ gtao, bloom, fog }) };
  }

  return { create, FRAMES };
})();
