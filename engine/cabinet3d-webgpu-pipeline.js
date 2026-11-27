window.Wiring = window.Wiring || {};

// Frame pipeline of the rendered view on WebGPU, as cabinet3d-render-pipeline.js draws it in
// WebGL (same constants), in three's node passes at the full drawing-buffer size:
//   1. the scene with its view normals (one pass, two targets); ground-truth ambient occlusion
//      (GTAO, sizes in mm, its noise turned every frame) denoised, none on the sky; height fog
//      with the lamp halos (cabinet3d-webgpu-fog.js); bloom;
//   2. accumulation: while the view stands still each frame is drawn with the camera moved by a
//     sub-pixel Halton offset and the sun moved within its disc, and blended into a half-float
//     history with weight 1 / (n + 1), up to FRAMES: an exact mean, so edges, soft shadows and the
//     occlusion noise settle sharp; any change starts it again (reset), and frames of things
//     moving on their own (animated) keep a floor on the new frame's weight;
//   3. output: exposure, PBR Neutral tone mapping (or ACES, AgX), the grade of the WebGL view
//     (saturation, cool shadows and warm highlights, contrast about the middle of the sRGB
//     range, a faint vignette), sRGB and dithering; FXAA on the first frame after a change,
//     which is not jittered.
// draw(f): f = { look (cabinet3d-weather.js: exposure, fog), groundY, lamps, gain (on the
//   scene's light before the passes), animated, sun, sunDir, sunRadius (rad), before() (after
//   the jitter) }; reset(), done(),
//   frames(), setGrade(g), dispose()
Wiring.cabinet3dWebgpuPipeline = (function () {
  'use strict';

  const FRAMES = 48;
  const ANIMATED_WEIGHT = 0.25;
  const TONES = { aces: 0, agx: 1, neutral: 2 };
  const GRADE = { tone: 'neutral', saturation: 1.0, contrast: 1.04, warmth: 0.5, vignette: 0.12 };

  // Halton point k in base b, centred on 0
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
    const { WGPU, TSL: T, ao, denoise, bloom, fxaa } = window.THREE_GPU;
    const { renderer, scene, camera } = stage;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const history = new WGPU.RenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });

    // a stencil with the depth: the section caps count the parts' faces in it
    const depthStencil = new THREE.DepthTexture();
    depthStencil.format = THREE.DepthStencilFormat;
    depthStencil.type = renderer.reversedDepthBuffer ? THREE.FloatType : THREE.UnsignedInt248Type;
    const scenePass = T.pass(scene, camera, { stencilBuffer: true, depthTexture: depthStencil });
    scenePass.setMRT(T.mrt({ output: T.output, normal: T.packNormalToRGB(T.normalView) }));
    const colour = scenePass.getTextureNode('output');
    const depth = scenePass.getTextureNode('depth');
    const normal = T.sample((uv) => T.unpackRGBToNormal(scenePass.getTextureNode('normal').sample(uv)));
    const gtao = ao(depth, normal, camera);
    // the WebGL pass's sizes (mm): the occlusion reaches 50 cm, thin parts 20 cm deep
    gtao.radius.value = 500;
    gtao.thickness.value = 200;
    gtao.distanceExponent.value = 1.6;
    gtao.distanceFallOff.value = 1;
    gtao.scale.value = 1.4;
    gtao.samples.value = 16;
    gtao.useTemporalFiltering = true;
    const smooth = denoise(gtao.getTextureNode(), depth, normal, camera);
    // the sky writes no depth: the cleared value (0 with a reversed depth buffer)
    const sky = renderer.reversedDepthBuffer ? depth.r.lessThanEqual(1e-7) : depth.r.greaterThanEqual(0.9999999);
    const occlusion = T.select(sky, T.float(1), smooth.r);
    const gain = T.uniform(1);
    const lit = colour.rgb.mul(occlusion).mul(gain);
    const fog = Wiring.cabinet3dWebgpuFog ? Wiring.cabinet3dWebgpuFog.create() : null;
    const fogged = fog ? fog.apply(lit, depth.r, sky) : lit;
    const glow = bloom(fogged, 0.28, 0.45, 1.6);
    const weight = T.uniform(1);
    // the history takes the new frame by blending: history * (1 - w) + frame * w
    const blend = new WGPU.NodeMaterial();
    blend.fragmentNode = T.vec4(fogged.add(glow.rgb), weight);
    blend.transparent = true;
    blend.blending = THREE.NormalBlending;
    blend.depthTest = false;
    blend.depthWrite = false;
    const blendQuad = new WGPU.QuadMesh(blend);
    blendQuad.name = 'accumulate';

    const U = {
      exposure: T.uniform(1), tone: T.uniform(TONES[GRADE.tone], 'int'), saturation: T.uniform(GRADE.saturation),
      contrast: T.uniform(GRADE.contrast), warmth: T.uniform(GRADE.warmth), vignette: T.uniform(GRADE.vignette)
    };
    const hash = (p) => T.fract(T.sin(T.dot(p, T.vec2(12.9898, 78.233))).mul(43758.5453));
    function graded(src) {
      const c = T.max(src.rgb, T.vec3(0)).mul(U.exposure);
      const one = T.float(1);
      const t0 = T.select(U.tone.equal(1), T.agxToneMapping(c, one), T.select(U.tone.equal(2), T.neutralToneMapping(c, one), T.acesFilmicToneMapping(c, one)));
      const l = T.dot(t0, T.vec3(0.2126, 0.7152, 0.0722));
      const t1 = T.max(T.mix(T.vec3(l), t0, U.saturation), T.vec3(0));
      const w = U.warmth;
      const cool = T.vec3(T.float(1).sub(w.mul(0.03)), 1, T.float(1).add(w.mul(0.04)));
      const warm = T.vec3(T.float(1).add(w.mul(0.035)), T.float(1).add(w.mul(0.008)), T.float(1).sub(w.mul(0.04)));
      const t = t1.mul(T.mix(cool, warm, T.smoothstep(0.04, 0.5, l)));
      const s = T.sRGBTransferOETF(T.clamp(t, T.vec3(0), T.vec3(1)));
      const k = s.sub(0.5).mul(U.contrast).add(0.5);
      const q = T.uv().sub(0.5);
      const v = k.mul(T.float(1).sub(U.vignette.mul(T.dot(q, q)).mul(1.6)));
      const p = T.screenCoordinate.xy;
      const n = hash(p).add(hash(p.yx.add(17))).sub(1);
      return T.vec4(v.add(n.div(255)), 1);
    }
    const historyTex = T.texture(history.texture);
    const Pipeline = WGPU.RenderPipeline || WGPU.PostProcessing;
    const still = new Pipeline(renderer);
    still.outputColorTransform = false;
    still.outputNode = graded(historyTex);
    const moving = new Pipeline(renderer);
    moving.outputColorTransform = false;
    moving.outputNode = fxaa(graded(historyTex));

    let n = 0;
    let count = 0;
    const current = new THREE.Vector2();
    const sunSave = new THREE.Vector3();
    const axis = new THREE.Vector3();

    function resize() {
      renderer.getDrawingBufferSize(current);
      if (current.x === size.x && current.y === size.y) return;
      size.copy(current);
      history.setSize(size.x, size.y);
      n = 0;
    }

    // the sun moved within its disc for the soft shadow of the accumulation
    function jitterSun(sun, dir, radius, k) {
      sunSave.copy(sun.position);
      if (!k || !radius) return;
      axis.set(halton(k, 5), 0, halton(k, 7)).cross(dir);
      if (axis.lengthSq() < 1e-12) return;
      axis.normalize();
      sun.position.copy(dir).applyAxisAngle(axis, radius * Math.sqrt(halton(k, 2) + 0.5));
    }

    function draw(f) {
      resize();
      const settling = n > 0;
      // the jitter sequence runs on while moving things keep the accumulation going
      count++;
      const k = n >= FRAMES ? 1 + (count % FRAMES) : n;
      if (settling) camera.setViewOffset(size.x, size.y, halton(k, 2), halton(k, 3), size.x, size.y);
      if (f.sun) jitterSun(f.sun, f.sunDir, f.sunRadius, k);
      camera.updateMatrixWorld();
      // passes of their own with the same jittered camera (the wet mirror)
      if (f.before) f.before();
      if (fog && f.look) fog.update(camera, f.look, f.groundY || 0, f.sunDir, f.lamps);
      weight.value = f.animated ? Math.max(ANIMATED_WEIGHT, 1 / (n + 1)) : 1 / (n + 1);
      gain.value = f.gain === undefined ? 1 : f.gain;
      U.exposure.value = f.look ? f.look.exposure : 1;
      const kept = renderer.getRenderTarget();
      const autoClear = renderer.autoClear;
      renderer.setRenderTarget(history);
      renderer.autoClear = false;
      blendQuad.render(renderer);
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(kept);
      (settling ? still : moving).render();
      if (settling) camera.clearViewOffset();
      if (f.sun) f.sun.position.copy(sunSave);
      n = Math.min(n + 1, FRAMES);
    }

    // grade: { tone: 'agx' | 'neutral' | 'aces', saturation, contrast, warmth, vignette }
    function setGrade(g) {
      if (!g) return;
      if (g.tone && TONES[g.tone] !== undefined) U.tone.value = TONES[g.tone];
      ['saturation', 'contrast', 'warmth', 'vignette'].forEach((key) => { if (typeof g[key] === 'number') U[key].value = g[key]; });
      n = 0;
    }

    function dispose() {
      history.dispose();
      blend.dispose();
      [still, moving].forEach((p) => p.dispose());
      [scenePass, gtao, smooth, glow].forEach((x) => { if (x && x.dispose) x.dispose(); });
    }

    return { draw, reset: () => { n = 0; }, done: () => n >= FRAMES, frames: () => n, setGrade, dispose };
  }

  return { create, FRAMES, GRADE };
})();
