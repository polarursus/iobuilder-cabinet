window.Wiring = window.Wiring || {};

// Skies of the rendered 3D view (cabinet3d-render.js): a background and an image-based light
// (PMREM environment) per weather.
//   load(url)                    an equirectangular HDR sky (THREE.RGBELoader, float data); finds
//                                the sun as its brightest pixel
//   day(renderer, hdr, sunDir, haze)  the sky turned about the vertical so its sun stands where
//                                the computed sun is (sunDir, world, towards the sun); haze 0..1
//                                mixes it towards a pale horizon colour. The light map takes the
//                                sky with its sun clipped, as the sun is a separate shadowing light.
//   gradient(renderer, spec)     a drawn sky for night and fog: zenith, horizon and ground colours
//                                (linear rgb), stars 0..1
// Textures are half float, so they filter on every WebGL 2 device. Built skies are cached by key.
Wiring.cabinet3dSky = (function () {
  'use strict';

  const SUN_CLIP = 12;
  const ENV_SCALE = 0.5;
  // Largest half float is 65504; the sun disc of an HDR sky goes beyond.
  const HALF_MAX = 60000;

  function load(url) {
    return new Promise((resolve, reject) => {
      const loader = new THREE.RGBELoader();
      loader.setDataType(THREE.FloatType);
      loader.load(url, (texture) => {
        const { width, height, data } = texture.image;
        let best = 0;
        let at = 0;
        for (let i = 0; i < width * height; i++) {
          const v = data[4 * i] + data[4 * i + 1] + data[4 * i + 2];
          if (v > best) {
            best = v;
            at = i;
          }
        }
        texture.dispose();
        resolve({ width, height, data, sun: { col: at % width, row: Math.floor(at / width) } });
      }, undefined, reject);
    });
  }

  function halfTexture(data, width, height) {
    const half = new Uint16Array(data.length);
    for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(data[i], HALF_MAX));
    const tex = new THREE.DataTexture(half, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.flipY = true;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  const cache = new Map();

  function environment(renderer, tex) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(tex).texture;
    pmrem.dispose();
    return env;
  }

  // Column u of an equirect map looks along (cos t, *, sin t) with t = (u - 0.5) 2 pi.
  function day(renderer, hdr, sunDir, haze) {
    const want = Math.atan2(sunDir[2], sunDir[0]) / (2 * Math.PI) + 0.5;
    const shift = Math.round((want - (hdr.sun.col + 0.5) / hdr.width) * hdr.width);
    const h = Math.max(0, Math.min(1, haze || 0));
    const key = `day|${shift}|${h.toFixed(2)}`;
    if (cache.has(key)) return cache.get(key);
    const { width, height, data } = hdr;
    const sky = new Float32Array(data.length);
    const pale = [0.75, 0.78, 0.8];
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const s = 4 * (row * width + col);
        const d = 4 * (row * width + (((col + shift) % width) + width) % width);
        for (let k = 0; k < 3; k++) sky[d + k] = data[s + k] * (1 - h) + pale[k] * h * 1.4;
        sky[d + 3] = 1;
      }
    }
    // The light map at a quarter of the size, each texel the mean of its block with the sun clipped.
    const ew = width >> 2;
    const eh = height >> 2;
    const env = new Float32Array(ew * eh * 4);
    for (let row = 0; row < eh; row++) {
      for (let col = 0; col < ew; col++) {
        const d = 4 * (row * ew + col);
        for (let dy = 0; dy < 4; dy++) {
          for (let dx = 0; dx < 4; dx++) {
            const s = 4 * ((4 * row + dy) * width + 4 * col + dx);
            for (let k = 0; k < 3; k++) env[d + k] += Math.min(sky[s + k], SUN_CLIP) * ENV_SCALE / 16;
          }
        }
        env[d + 3] = 1;
      }
    }
    const background = halfTexture(sky, width, height);
    const envTex = halfTexture(env, ew, eh);
    const out = { background, environment: environment(renderer, envTex) };
    envTex.dispose();
    cache.set(key, out);
    return out;
  }

  function gradient(renderer, spec) {
    const key = `grad|${JSON.stringify(spec)}`;
    if (cache.has(key)) return cache.get(key);
    const W = 512;
    const H = 256;
    const data = new Float32Array(W * H * 4);
    let seed = 7;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let row = 0; row < H; row++) {
      const el = 90 - ((row + 0.5) / H) * 180;
      const up = Math.max(0, el) / 90;
      for (let col = 0; col < W; col++) {
        const i = 4 * (row * W + col);
        for (let k = 0; k < 3; k++) {
          data[i + k] = el >= 0 ? spec.horizon[k] + (spec.zenith[k] - spec.horizon[k]) * Math.sqrt(up) : spec.ground[k];
        }
        if (spec.stars && el > 8 && rand() < 0.0025 * spec.stars) {
          const b = 0.3 + rand() * 0.9;
          data[i] = data[i + 1] = data[i + 2] = b;
        }
        data[i + 3] = 1;
      }
    }
    const background = halfTexture(data, W, H);
    const out = { background, environment: environment(renderer, background) };
    cache.set(key, out);
    return out;
  }

  return { load, day, gradient };
})();
