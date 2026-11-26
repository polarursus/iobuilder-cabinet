window.Wiring = window.Wiring || {};

// Tileable procedural surface maps of the 3D view (cabinet3d-pbr.js generated sets): a height
// field per kind, made from wrapped value noise, turned into a normal map (central differences)
// and a roughness map (green channel), SIZE px square, generated once on first use.
//   peel    powder coat orange peel: soft round bumps a few millimetres across
//   carbon  printed carbon-filled plastic: fine fibre streaks along one direction and speckle
//   skin    closed-cell foam skin: small shallow dimples of the cells under a smooth skin
//   maps(kind) -> { nor: canvas, rough: canvas }
Wiring.surfaceTextures = (function () {
  'use strict';

  const SIZE = 256;

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // box blur with wrap-around, separable, radius r (rx, ry may differ)
  function blur(f, rx, ry) {
    const tmp = new Float32Array(f.length);
    const out = new Float32Array(f.length);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let s = 0;
        for (let k = -rx; k <= rx; k++) s += f[y * SIZE + ((x + k + SIZE) % SIZE)];
        tmp[y * SIZE + x] = s / (2 * rx + 1);
      }
    }
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let s = 0;
        for (let k = -ry; k <= ry; k++) s += tmp[((y + k + SIZE) % SIZE) * SIZE + x];
        out[y * SIZE + x] = s / (2 * ry + 1);
      }
    }
    return out;
  }

  function noise(rand) {
    const f = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < f.length; i++) f[i] = rand();
    return f;
  }

  const normalise = (f) => {
    let lo = Infinity;
    let hi = -Infinity;
    f.forEach((v) => {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    });
    return f.map((v) => (v - lo) / Math.max(1e-6, hi - lo));
  };

  // distance to the nearest of n wrapped seeds, normalised
  function cells(rand, n) {
    const seeds = Array.from({ length: n }, () => [rand() * SIZE, rand() * SIZE]);
    const f = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let d = Infinity;
        for (const [sx, sy] of seeds) {
          const dx = Math.min(Math.abs(x - sx), SIZE - Math.abs(x - sx));
          const dy = Math.min(Math.abs(y - sy), SIZE - Math.abs(y - sy));
          d = Math.min(d, dx * dx + dy * dy);
        }
        f[y * SIZE + x] = Math.sqrt(d);
      }
    }
    return normalise(f);
  }

  const HEIGHT = {
    peel: (rand) => {
      const a = blur(noise(rand), 6, 6);
      const b = blur(noise(rand), 3, 3);
      return normalise(a.map((v, i) => v + 0.35 * b[i]));
    },
    carbon: (rand) => {
      const fibres = blur(noise(rand), 9, 0);
      const speck = blur(noise(rand), 1, 1);
      return normalise(fibres.map((v, i) => v + 0.5 * speck[i]));
    },
    skin: (rand) => {
      const c = cells(rand, 420);
      const fine = blur(noise(rand), 1, 1);
      // a dimple at each cell centre, softened by the skin
      return normalise(blur(c.map((v, i) => Math.sqrt(v) + 0.15 * fine[i]), 1, 1));
    }
  };
  // roughness about these values, varying with the height a little
  const ROUGH = { peel: [0.42, 0.08], carbon: [0.72, 0.16], skin: [0.8, 0.1] };

  const cache = new Map();
  function maps(kind) {
    if (cache.has(kind)) return cache.get(kind);
    const h = HEIGHT[kind](rng(kind.length * 977 + 31));
    const nor = document.createElement('canvas');
    const rough = document.createElement('canvas');
    nor.width = rough.width = SIZE;
    nor.height = rough.height = SIZE;
    const ni = nor.getContext('2d').createImageData(SIZE, SIZE);
    const ri = rough.getContext('2d').createImageData(SIZE, SIZE);
    const at = (x, y) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
    const [r0, rv] = ROUGH[kind];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * 4;
        const dy = (at(x, y + 1) - at(x, y - 1)) * 4;
        const l = Math.hypot(dx, dy, 1);
        const i = 4 * (y * SIZE + x);
        ni.data[i] = Math.round((-dx / l * 0.5 + 0.5) * 255);
        ni.data[i + 1] = Math.round((dy / l * 0.5 + 0.5) * 255);
        ni.data[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
        ni.data[i + 3] = 255;
        const g = Math.round(Math.max(0, Math.min(1, r0 + (h[y * SIZE + x] - 0.5) * rv)) * 255);
        ri.data[i] = g;
        ri.data[i + 1] = g;
        ri.data[i + 2] = g;
        ri.data[i + 3] = 255;
      }
    }
    nor.getContext('2d').putImageData(ni, 0, 0);
    rough.getContext('2d').putImageData(ri, 0, 0);
    const out = { nor, rough };
    cache.set(kind, out);
    return out;
  }

  return { maps, kinds: Object.keys(HEIGHT) };
})();
