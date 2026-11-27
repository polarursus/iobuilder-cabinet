window.Wiring = window.Wiring || {};

// Sky of the rendered view on WebGPU, the clear-sky part of cabinet3d-sky.js in TSL with its
// constants: Preetham's daylight (three's Sky.js, linear, scaled by skyScale) blended into the
// night sky below a set sun, turbidity and Mie from the haze. The dome draws it behind
// everything, centred on the camera, with the sun disc, the stars at night and the haze at the
// horizon; the image-based light is the same sky without them, captured and prefiltered (PMREM).
//   create(renderer) -> { dome, update(look, sunDirWorld), environment() (texture), dispose() }
Wiring.cabinet3dWebgpuSky = (function () {
  'use strict';

  const PI = Math.PI;

  function create(renderer) {
    const { WGPU, TSL: T } = window.THREE_GPU;
    const U = {
      sunDir: T.uniform(new THREE.Vector3(0, 1, 0)),
      nightZenith: T.uniform(new THREE.Color(0.0025, 0.004, 0.012)),
      nightHorizon: T.uniform(new THREE.Color(0.018, 0.022, 0.034)),
      glow: T.uniform(new THREE.Color(0.035, 0.022, 0.01)),
      turbidity: T.uniform(2.5), mie: T.uniform(0.005), skyScale: T.uniform(0.16), day: T.uniform(1),
      stars: T.uniform(1), sunVis: T.uniform(1), haze: T.uniform(0),
      sunColour: T.uniform(new THREE.Color(1, 1, 1)), hazeColour: T.uniform(new THREE.Color(0.7, 0.74, 0.78))
    };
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
      const E = sunE(s.y);
      const ratio = bT.div(betaR.add(betaM)).mul(E);
      const lin0 = T.pow(ratio.mul(T.vec3(1).sub(fex)), T.vec3(1.5));
      const lin = lin0.mul(T.mix(T.vec3(1), T.pow(ratio.mul(fex), T.vec3(0.5)), T.clamp(T.pow(T.float(1).sub(s.y), 5), 0, 1)));
      const dayCol = lin.add(fex.mul(0.1)).mul(0.04).add(T.vec3(0, 0.0003, 0.00075)).mul(U.skyScale);
      const h = T.clamp(dir.y, 0, 1);
      const nightCol = T.mix(U.nightHorizon, U.nightZenith, T.sqrt(h)).add(U.glow.mul(T.exp(h.mul(-14))));
      return T.mix(nightCol, dayCol, U.day);
    }

    const hash3 = (p) => T.fract(T.sin(T.dot(p, T.vec3(127.1, 311.7, 74.7))).mul(43758.5453));
    function domeColour() {
      const d = T.normalize(T.positionLocal);
      const h = T.clamp(d.y, 0, 1);
      const cell = T.floor(d.mul(640));
      const star = T.step(0.9988, hash3(cell)).mul(T.smoothstep(0.04, 0.3, d.y)).mul(U.stars);
      let col = atmosphere(d).add(T.vec3(star).mul(hash3(cell.add(7)).mul(0.6).add(0.4)).mul(0.6));
      const disc = T.smoothstep(0.99995, 0.999985, T.dot(d, U.sunDir));
      col = col.add(U.sunColour.mul(disc.mul(80).mul(U.sunVis)));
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
      m.toneMapped = true;
      return m;
    }

    const geometry = new THREE.SphereGeometry(1, 64, 32);
    const dome = new THREE.Mesh(geometry, skyMaterial(domeColour()));
    dome.name = 'webgpu-sky';
    dome.userData.sky = true;
    dome.frustumCulled = false;
    dome.renderOrder = -1e6;
    dome.raycast = () => {};
    dome.castShadow = false;
    dome.receiveShadow = false;
    dome.scale.setScalar(1000);
    dome.onBeforeRender = (r, s, camera) => {
      dome.position.setFromMatrixPosition(camera.matrixWorld);
      dome.updateMatrixWorld();
    };

    // the light: the sky alone, inside the prefilter's cube camera (near 0.1, far 100)
    const envScene = new THREE.Scene();
    const envDome = new THREE.Mesh(geometry, skyMaterial(atmosphere(T.normalize(T.positionLocal))));
    envDome.scale.setScalar(50);
    envScene.add(envDome);
    const pmrem = new WGPU.PMREMGenerator(renderer);
    let env = null;

    // look: cabinet3d-weather.js; sunDir: world, towards the sun
    function update(look, sunDir) {
      U.sunDir.value.copy(sunDir);
      U.day.value = look.day;
      const hazeK = Math.min(1, look.fog.density * 4e5);
      U.turbidity.value = 2 + 8 * hazeK;
      U.mie.value = 0.004 + 0.012 * hazeK;
      U.sunColour.value.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]);
      U.sunVis.value = look.sun.elevation > -1 ? 1 : 0;
      U.stars.value = 1 - look.day;
      U.haze.value = Math.min(1, 0.03 + Math.min(1, look.fog.density * 2e5));
      U.hazeColour.value.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]);
      const next = pmrem.fromScene(envScene, 0.02, 0.1, 100);
      if (env) env.dispose();
      env = next;
      return env.texture;
    }

    function dispose() {
      if (env) env.dispose();
      pmrem.dispose();
      geometry.dispose();
      dome.material.dispose();
      envDome.material.dispose();
    }

    return { dome, update, environment: () => (env ? env.texture : null), dispose };
  }

  return { create };
})();
