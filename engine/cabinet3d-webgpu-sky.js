window.Wiring = window.Wiring || {};

// Sky of the rendered view on WebGPU: cabinet3d-sky.js in TSL with its constants. A physical sky
// (Preetham's daylight, three's Sky.js, linear, scaled by skyScale; turbidity and Mie from the
// haze) with a raymarched cloud layer (a shell 1.5 to 2.9 km above a round earth, filled by 3D
// noise to the cloud cover, lit by the sun through the cloud above each point with a
// forward-scattering phase and by the sky from above, fading into the haze with distance),
// blended into the night sky below a set sun. It is computed into an equirectangular image of
// BAKE_W x BAKE_H (alpha: how much of the sun and the stars shows through the clouds) in bands
// of BAND rows: all at once when the weather changes, a band per frame while the clouds drift
// with the wind (a full refresh every DRIFT_MS). The dome draws that image behind everything,
// centred on the camera, with the sun disc, the stars and the haze at the horizon; the
// image-based light is the same image (night sky and clouds included) captured and prefiltered
// (PMREM) after each full refresh, at most every ENV_MS. Image and dome read it through the same
// direction mapping, so the texture's row order does not matter.
//   create(renderer) -> { dome, update(look, sunDirWorld), tick(seconds, wind) -> changed,
//     bakeStep() -> more due, environment(), onEnvironment(fn), pending(), dispose() }
Wiring.cabinet3dWebgpuSky = (function () {
  'use strict';

  const BAKE_W = 1024;
  const BAKE_H = 512;
  const BAND = 64;
  const DRIFT_MS = 1000;
  const ENV_MS = 1500;
  const PI = Math.PI;
  const R0 = 6371000;
  const LOW = 1500;
  const HIGH = 2900;
  const STEPS = 28;

  function create(renderer) {
    const { WGPU, TSL: T } = window.THREE_GPU;
    const U = {
      sunDir: T.uniform(new THREE.Vector3(0, 1, 0)), sunLight: T.uniform(new THREE.Color(1, 1, 1)),
      nightZenith: T.uniform(new THREE.Color(0.0025, 0.004, 0.012)),
      nightHorizon: T.uniform(new THREE.Color(0.018, 0.022, 0.034)),
      glow: T.uniform(new THREE.Color(0.035, 0.022, 0.01)),
      turbidity: T.uniform(2.5), mie: T.uniform(0.005), skyScale: T.uniform(0.16), day: T.uniform(1),
      coverage: T.uniform(0), cloudDensity: T.uniform(1), time: T.uniform(0), wind: T.uniform(new THREE.Vector2(0, 0)),
      stars: T.uniform(1), sunVis: T.uniform(1), haze: T.uniform(0),
      sunColour: T.uniform(new THREE.Color(1, 1, 1)), hazeColour: T.uniform(new THREE.Color(0.7, 0.74, 0.78))
    };
    const LUMA = T.vec3(0.2126, 0.7152, 0.0722);
    const totalRayleigh = T.vec3(5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5);
    const mieConst = T.vec3(1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14);
    const sunE = (c) => T.max(0, T.float(1).sub(T.exp(T.float(1.6110731556870734).sub(T.acos(T.clamp(c, -1, 1))).div(1.5).negate()))).mul(1000);
    const hg = (c, g) => T.float(0.07957747 * (1 - g * g)).div(T.pow(T.float(1 + g * g).sub(c.mul(2 * g)), 1.5));

    function atmosphere(dir) {
      const s = U.sunDir;
      const betaR = totalRayleigh;
      const betaM = mieConst.mul(U.turbidity.mul(0.434 * 0.2 * 1e-17)).mul(U.mie);
      const zen = T.acos(T.max(0, dir.y));
      const inv = T.float(1).div(T.cos(zen).add(T.pow(T.float(93.885).sub(zen.mul(180 / PI)), -1.253).mul(0.15)));
      const fex = T.exp(betaR.mul(8.4e3).mul(inv).add(betaM.mul(1.25e3).mul(inv)).negate());
      const c = T.dot(dir, s);
      const bT = betaR.mul(0.0596831).mul(T.pow(c.mul(0.5).add(0.5), 2).add(1)).add(betaM.mul(hg(c, 0.8)));
      const ratio = bT.div(betaR.add(betaM)).mul(sunE(s.y));
      const lin0 = T.pow(ratio.mul(T.vec3(1).sub(fex)), T.vec3(1.5));
      const lin = lin0.mul(T.mix(T.vec3(1), T.pow(ratio.mul(fex), T.vec3(0.5)), T.clamp(T.pow(T.float(1).sub(s.y), 5), 0, 1)));
      const dayCol = lin.add(fex.mul(0.1)).mul(0.04).add(T.vec3(0, 0.0003, 0.00075)).mul(U.skyScale);
      const h = T.clamp(dir.y, 0, 1);
      const nightCol = T.mix(U.nightHorizon, U.nightZenith, T.sqrt(h)).add(U.glow.mul(T.exp(h.mul(-14))));
      return T.mix(nightCol, dayCol, U.day);
    }

    // clouds: hash, value noise and fbm as separate shader functions (the march calls them often)
    const hash13 = T.Fn(([p0]) => {
      const p = T.fract(p0.mul(0.1031)).toVar();
      p.addAssign(T.dot(p, p.zyx.add(31.32)));
      return T.fract(p.x.add(p.y).mul(p.z));
    }).setLayout({ name: 'cloudHash', type: 'float', inputs: [{ name: 'p0', type: 'vec3' }] });
    const vnoise = T.Fn(([p]) => {
      const i = T.floor(p);
      const f0 = T.fract(p);
      const f = f0.mul(f0).mul(T.float(3).sub(f0.mul(2)));
      const h = (x, y, z) => hash13(i.add(T.vec3(x, y, z)));
      const lo = T.mix(T.mix(h(0, 0, 0), h(1, 0, 0), f.x), T.mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y);
      const hi = T.mix(T.mix(h(0, 0, 1), h(1, 0, 1), f.x), T.mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y);
      return T.mix(lo, hi, f.z);
    }).setLayout({ name: 'cloudNoise', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
    function fbm(p0, n) {
      let s = T.float(0);
      let p = p0;
      let a = 0.5;
      for (let k = 0; k < n; k++) {
        s = s.add(vnoise(p).mul(a));
        p = p.mul(2.03).add(T.vec3(1.7, 9.2, 3.1));
        a *= 0.5;
      }
      return s;
    }
    const height01 = (p) => T.clamp(T.length(p).sub(R0 + LOW).div(HIGH - LOW), 0, 1);
    const densityOf = (oct, name) => T.Fn(([p]) => {
      const h01 = height01(p);
      const q = T.vec3(p.x.add(U.wind.x.mul(U.time)), p.y.mul(1.6), p.z.add(U.wind.y.mul(U.time))).mul(0.00042);
      const shape = T.smoothstep(0, 0.18, h01).mul(T.smoothstep(1, U.coverage.mul(0.4).add(0.45), h01));
      const n = fbm(q, oct).add(fbm(q.mul(0.23).add(4.1), 2).mul(0.25));
      return T.clamp(n.mul(shape).sub(T.float(1).sub(U.coverage).mul(0.72)).sub(0.08).mul(4), 0, 1);
    }).setLayout({ name, type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
    const density4 = densityOf(4, 'cloudDensity4');
    const density3 = densityOf(3, 'cloudDensity3');
    // far intersection of a ray from inside a sphere of radius r about the earth's centre
    const shellFar = (o, d, r) => {
      const b = T.dot(o, d);
      const c = T.dot(o, o).sub(r * r);
      return b.negate().add(T.sqrt(T.max(b.mul(b).sub(c), 0)));
    };

    const bakeNode = T.Fn(() => {
      const st = T.uv();
      const phi = st.x.sub(0.5).mul(2 * PI);
      const el = st.y.sub(0.5).mul(PI);
      const dir = T.vec3(T.cos(phi).mul(T.cos(el)), T.sin(el), T.sin(phi).mul(T.cos(el))).toVar();
      const sky = atmosphere(dir).toVar();
      T.If(dir.y.lessThan(0), () => {
        sky.assign(T.mix(sky, atmosphere(T.normalize(T.vec3(dir.x, 0, dir.z))).mul(0.35), T.smoothstep(0, -0.08, dir.y)));
      });
      const tr = T.float(1).toVar();
      const acc = T.vec3(0).toVar();
      T.If(U.coverage.greaterThan(0.01).and(dir.y.greaterThan(-0.03)), () => {
        const o = T.vec3(0, R0 + 2, 0);
        const t0 = shellFar(o, dir, R0 + LOW).toVar();
        const t1 = T.min(shellFar(o, dir, R0 + HIGH), t0.add(40000)).toVar();
        const dt = t1.sub(t0).div(STEPS).toVar();
        // light from above the clouds: the sky's, greyed by the light the cloud scatters many times
        const zenith = atmosphere(T.vec3(0, 1, 0));
        const above = T.mix(T.vec3(T.dot(zenith, LUMA)), zenith, 0.35).mul(1.4).add(U.sunLight.mul(T.max(U.sunDir.y, 0).mul(0.35).mul(U.coverage))).toVar();
        const cphase = T.dot(dir, U.sunDir);
        const phase = T.mix(hg(cphase, 0.65), hg(cphase, -0.15), 0.35).mul(12.566).toVar();
        const sigma = U.cloudDensity.mul(0.0055).toVar();
        const jitter = hash13(T.vec3(T.screenCoordinate.xy, 3)).toVar();
        const dist = T.float(0).toVar();
        const wsum = T.float(0).toVar();
        T.Loop(STEPS, ({ i }) => {
          const t = t0.add(T.float(i).add(jitter).mul(dt));
          const p = o.add(dir.mul(t)).toVar();
          const d = density4(p).toVar();
          T.If(d.greaterThan(0), () => {
            let od = T.float(0);
            for (let j = 1; j <= 4; j++) od = od.add(density3(p.add(U.sunDir.mul(110 * j * j))).mul(110 * (2 * j - 1)));
            const odv = od.toVar();
            const tl = T.max(T.exp(sigma.mul(odv).negate()), T.exp(sigma.mul(odv).mul(0.25).negate()).mul(0.25));
            const h01 = height01(p);
            const S = U.sunLight.mul(tl).mul(phase).mul(0.9).add(above.mul(h01.mul(0.75).add(0.45)))
              .add(U.glow.mul(T.float(1).sub(U.day)).mul(T.float(1).sub(h01)).mul(4));
            const a = T.float(1).sub(T.exp(sigma.mul(d).mul(dt).negate())).toVar();
            acc.addAssign(S.mul(tr.mul(a)));
            dist.addAssign(tr.mul(a).mul(t));
            wsum.addAssign(tr.mul(a));
            tr.mulAssign(T.float(1).sub(a));
            T.If(tr.lessThan(0.02), () => { T.Break(); });
          });
        });
        const fade = T.exp(T.select(wsum.greaterThan(0), dist.div(T.max(wsum, 1e-6)), T.float(0)).div(26000).negate());
        acc.assign(T.mix(sky.mul(T.float(1).sub(tr)), acc, fade));
        const horizon = T.smoothstep(-0.03, 0, dir.y);
        acc.mulAssign(horizon);
        tr.assign(T.mix(T.float(1), tr, horizon));
      });
      return T.vec4(sky.mul(tr).add(acc), tr);
    });

    const target = new WGPU.RenderTarget(BAKE_W, BAKE_H, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
    target.texture.wrapS = THREE.RepeatWrapping;
    target.texture.magFilter = THREE.LinearFilter;
    target.texture.minFilter = THREE.LinearFilter;
    const bakeMaterial = new WGPU.NodeMaterial();
    bakeMaterial.fragmentNode = bakeNode();
    bakeMaterial.depthTest = false;
    bakeMaterial.depthWrite = false;
    const bake = new WGPU.QuadMesh(bakeMaterial);
    bake.name = 'sky-bake';

    const baked = T.texture(target.texture);
    const equirect = (d) => T.vec2(T.atan(d.z, d.x).mul(0.15915494).add(0.5), T.asin(T.clamp(d.y, -1, 1)).mul(0.31830989).add(0.5));
    const hash3 = (p) => T.fract(T.sin(T.dot(p, T.vec3(127.1, 311.7, 74.7))).mul(43758.5453));
    function domeColour() {
      const d = T.normalize(T.positionLocal);
      const s = baked.sample(equirect(d));
      const h = T.clamp(d.y, 0, 1);
      const cell = T.floor(d.mul(640));
      const star = T.step(0.9988, hash3(cell)).mul(T.smoothstep(0.04, 0.3, d.y)).mul(U.stars).mul(s.a);
      let col = s.rgb.add(T.vec3(star).mul(hash3(cell.add(7)).mul(0.6).add(0.4)).mul(0.6));
      const disc = T.smoothstep(0.99995, 0.999985, T.dot(d, U.sunDir));
      col = col.add(U.sunColour.mul(disc.mul(80).mul(U.sunVis).mul(s.a).mul(s.a)));
      col = T.mix(col, U.hazeColour, U.haze.mul(T.exp(h.mul(-9))));
      return T.mix(col, U.hazeColour.mul(0.3), T.smoothstep(0, -0.1, d.y));
    }

    function skyMaterial(node) {
      const m = new WGPU.MeshBasicNodeMaterial();
      m.colorNode = node;
      m.side = THREE.BackSide;
      m.depthWrite = false;
      m.depthTest = false;
      m.fog = false;
      return m;
    }

    const geometry = new THREE.SphereGeometry(1, 64, 32);
    const dome = new THREE.Mesh(geometry, skyMaterial(domeColour()));
    dome.name = 'webgpu-sky';
    dome.userData.sky = true;
    dome.frustumCulled = false;
    dome.renderOrder = -1e6;
    dome.raycast = () => {};
    dome.scale.setScalar(1000);
    dome.onBeforeRender = (r, s, camera) => {
      dome.position.setFromMatrixPosition(camera.matrixWorld);
      dome.updateMatrixWorld();
    };

    // the light: the baked image alone, inside the prefilter's cube camera (near 0.1, far 100)
    const envScene = new THREE.Scene();
    const envDome = new THREE.Mesh(geometry, skyMaterial(baked.sample(equirect(T.normalize(T.positionLocal))).rgb));
    envDome.scale.setScalar(50);
    envScene.add(envDome);
    const pmrem = new WGPU.PMREMGenerator(renderer);
    let env = null;
    let onEnv = null;
    let next = BAKE_H;
    let lastEnv = 0;
    let envDue = false;
    let lastDrift = 0;
    let timer = 0;

    // rows from..to; the band's pixels are all written, so the rest of the image is kept
    function bakeRows(from, to) {
      const kept = renderer.getRenderTarget();
      const autoClear = renderer.autoClear;
      target.scissorTest = true;
      target.scissor.set(0, from, BAKE_W, to - from);
      target.viewport.set(0, 0, BAKE_W, BAKE_H);
      renderer.autoClear = false;
      renderer.setRenderTarget(target);
      bake.render(renderer);
      renderer.autoClear = autoClear;
      target.scissorTest = false;
      renderer.setRenderTarget(kept);
    }

    function rebuildEnv() {
      timer = 0;
      envDue = false;
      lastEnv = performance.now();
      const nextEnv = pmrem.fromScene(envScene, 0, 0.1, 100);
      if (env) env.dispose();
      env = nextEnv;
      if (onEnv) onEnv(env.texture);
    }
    function scheduleEnv() {
      const wait = ENV_MS - (performance.now() - lastEnv);
      if (wait <= 0) rebuildEnv();
      else if (!timer) timer = setTimeout(rebuildEnv, wait);
    }

    // one band; true while more are due
    function bakeStep() {
      if (next >= BAKE_H) return false;
      const from = next;
      next = Math.min(BAKE_H, next + BAND);
      bakeRows(from, next);
      if (next >= BAKE_H && envDue) scheduleEnv();
      return next < BAKE_H;
    }

    // look: cabinet3d-weather.js; sunDir: world, towards the sun
    function update(look, sunDir) {
      U.sunDir.value.copy(sunDir);
      // the sun above the clouds: the clear-sky sun of the weather model (no cloud loss)
      const el = look.sun.elevation;
      const up = Math.max(0.02, Math.sin((el * PI) / 180));
      const rise = Math.min(1, Math.max(0, (el + 1) / 4));
      const sunI = rise * rise * (3 - 2 * rise) * Math.exp(-0.12 / up);
      U.sunLight.value.setRGB(look.sun.colour[0] * sunI, look.sun.colour[1] * sunI, look.sun.colour[2] * sunI);
      U.day.value = look.day;
      U.coverage.value = look.cloud;
      U.cloudDensity.value = 0.6 + 1.4 * look.cloud;
      // turbidity and Mie from the haze: clear air 2, a hazy day towards 10
      const hazeK = Math.min(1, look.fog.density * 4e5);
      U.turbidity.value = 2 + 8 * hazeK;
      U.mie.value = 0.004 + 0.012 * hazeK;
      U.sunColour.value.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]);
      U.sunVis.value = look.sun.elevation > -1 ? 1 : 0;
      U.stars.value = 1 - look.day;
      U.haze.value = Math.min(1, 0.03 + Math.min(1, look.fog.density * 2e5));
      U.hazeColour.value.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]);
      next = 0;
      envDue = true;
      while (bakeStep());
    }

    // cloud drift: a new refresh every DRIFT_MS, baked band by band (bakeStep) as frames come
    function tick(seconds, wind) {
      const now = performance.now();
      if (U.coverage.value < 0.01 || !wind || now - lastDrift < DRIFT_MS || next < BAKE_H) return false;
      lastDrift = now;
      U.time.value = seconds;
      U.wind.value.set(wind[0], wind[1]);
      next = 0;
      envDue = performance.now() - lastEnv > ENV_MS * 4;
      return true;
    }

    function dispose() {
      if (timer) clearTimeout(timer);
      if (env) env.dispose();
      pmrem.dispose();
      target.dispose();
      geometry.dispose();
      [dome.material, envDome.material, bakeMaterial].forEach((m) => m.dispose());
    }

    return {
      dome,
      update,
      tick,
      bakeStep,
      environment: () => (env ? env.texture : null),
      onEnvironment: (fn) => { onEnv = fn; },
      pending: () => next < BAKE_H,
      dispose
    };
  }

  return { create };
})();
