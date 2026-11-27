window.Wiring = window.Wiring || {};

// Orthophoto of a project's rendered surroundings: square texture levels in the site's east-north
// plane centred on the site point (tools/ortho-build.py; scenery.js ortho), the finest level near
// the site, coarser ones farther out, each fading out over the last few per cent of its reach.
// The ground materials take their colour from it (cabinet3d-pbr.js, keeping their own fine detail,
// roughness and normals); the builders read it on the CPU (sample) to check the mapped paint and
// to colour the roofs.
//   load(url, opts) -> promise of the ortho { header, levels, sample(E, N), release() }; E, N in
//                   metres east and north of the site point; sample gives [r, g, b] (sRGB 0..255)
//                   of the finest level that covers the point, or null, and its pixel size m;
//                   opts.gain scales the photo's colour as an albedo (aerial photos are
//                   stretched bright; the gain brings paving to its measured lightness);
//                   opts.location: the site's current location, when it differs from the
//                   point the levels were built around (a saved placement), the photo is read
//                   shifted by the difference (tools/ortho-build.py centres it again)
//   sampler(levels) the same read over pixel arrays (the Node tools)
//   active()       the loaded ortho or null
//   uniforms       shared by every ground material; setFrame(matrix) maps world to east-north
//                   metres (x = east, z = north); setOn(bool) shows or hides it
//   CHUNKS         GLSL: vertexPars, vertex, fragmentPars and orthoColour(en) -> vec4 (colour,
//                   coverage)
Wiring.siteOrtho = (function () {
  'use strict';

  const LEVELS = 3;
  // a level hands over to the next coarser one between these fractions of its half size
  const FADE = [0.94, 0.99];

  // made on first use (three loads after the page scripts)
  let U = null;
  const uni = () => U || (U = {
    orthoMap0: { value: null },
    orthoMap1: { value: null },
    orthoMap2: { value: null },
    orthoHalf: { value: new THREE.Vector3(1, 1, 1) },
    orthoFrame: { value: new THREE.Matrix4() },
    orthoOn: { value: 0 },
    orthoGain: { value: 1 },
    orthoShift: { value: new THREE.Vector2(0, 0) }
  });
  let current = null;
  let shown = true;

  // Bilinear read of the finest level that covers (E, N): [r, g, b] (0..255) with .pixel (m), or
  // null. levels: [{ data (row 0 north), size, half m, channels }], finest first.
  function sampler(levels, shift) {
    const sh = shift || [0, 0];
    return (e, n) => {
      const E = e - sh[0];
      const N = n - sh[1];
      for (const p of levels) {
        if (!p) continue;
        const reach = p.half * FADE[0];
        if (Math.abs(E) > reach || Math.abs(N) > reach) continue;
        const s = p.size / (2 * p.half);
        const x = (E + p.half) * s - 0.5;
        const y = (p.half - N) * s - 0.5;
        const x0 = Math.max(0, Math.min(p.size - 2, Math.floor(x)));
        const y0 = Math.max(0, Math.min(p.size - 2, Math.floor(y)));
        const fx = Math.max(0, Math.min(1, x - x0));
        const fy = Math.max(0, Math.min(1, y - y0));
        const ch = p.channels || 4;
        const at = (i, j, c) => p.data[ch * (j * p.size + i) + c];
        const out = [0, 1, 2].map((c) => at(x0, y0, c) * (1 - fx) * (1 - fy) + at(x0 + 1, y0, c) * fx * (1 - fy)
          + at(x0, y0 + 1, c) * (1 - fx) * fy + at(x0 + 1, y0 + 1, c) * fx * fy);
        out.pixel = 1 / s;
        return out;
      }
      return null;
    };
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(url, resolve, undefined, () => reject(new Error(`${url} did not load`)));
    });
  }

  function load(url, opts) {
    const base = url.replace(/[^/]*$/, '');
    return fetch(url, { cache: 'no-store' }).then((r) => {
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r.json();
    }).then((header) => {
      const levels = header.levels.slice(0, LEVELS);
      return Promise.all(levels.map((lv) => loadImage(base + lv.file))).then((textures) => {
        const pixels = [];
        textures.forEach((tex, k) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.anisotropy = 8;
          const img = tex.image;
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext('2d', { willReadFrequently: true });
          g.drawImage(img, 0, 0);
          pixels[k] = { data: g.getImageData(0, 0, c.width, c.height).data, size: c.width, half: levels[k].half, channels: 4 };
        });
        // the coarsest level stands in for missing finer ones
        const u = uni();
        for (let k = 0; k < LEVELS; k++) u[`orthoMap${k}`].value = textures[Math.min(k, textures.length - 1)];
        const halves = [0, 1, 2].map((k) => levels[Math.min(k, levels.length - 1)].half);
        u.orthoHalf.value.set(halves[0], halves[1], halves[2]);
        u.orthoOn.value = shown ? 1 : 0;
        u.orthoGain.value = opts && opts.gain ? opts.gain : 1;

        // east-north metres of the point the levels were built around, seen from the location
        const loc = opts && opts.location;
        const k = (Math.PI / 180) * 6378137;
        const shift = loc && header.site ? [(header.site.lon - loc.lon) * k * Math.cos((loc.lat * Math.PI) / 180), (header.site.lat - loc.lat) * k] : [0, 0];
        u.orthoShift.value.set(shift[0], shift[1]);
        const sample = sampler(pixels, shift);
        current = {
          header, levels, textures, sample,
          // the pixel copies are only needed while the site is built
          release: () => { pixels.length = 0; }
        };
        return current;
      });
    });
  }

  function setFrame(m) {
    uni().orthoFrame.value.copy(m);
  }

  function setOn(on) {
    shown = !!on;
    uni().orthoOn.value = shown && current ? 1 : 0;
  }

  const CHUNKS = {
    vertexPars: 'uniform mat4 orthoFrame;\nvarying vec2 vOrthoEN;',
    vertex: '\tvOrthoEN = ( orthoFrame * modelMatrix * vec4( transformed, 1.0 ) ).xz;',
    fragmentPars: [
      'uniform sampler2D orthoMap0, orthoMap1, orthoMap2;',
      'uniform vec3 orthoHalf;',
      'uniform float orthoOn, orthoGain;',
      'uniform vec2 orthoShift;',
      'varying vec2 vOrthoEN;',
      'vec4 orthoLevel( sampler2D t, float h, vec2 en ) {',
      '\tvec2 uv = en / ( 2.0 * h ) + 0.5;',
      `\tfloat w = 1.0 - smoothstep( ${FADE[0].toFixed(2)}, ${FADE[1].toFixed(2)}, max( abs( en.x ), abs( en.y ) ) / h );`,
      '\treturn vec4( texture2D( t, uv ).rgb, w );',
      '}',
      'vec4 orthoColour( vec2 at ) {',
      '\tvec2 en = at - orthoShift;',
      '\tvec4 c2 = orthoLevel( orthoMap2, orthoHalf.z, en );',
      '\tvec4 c1 = orthoLevel( orthoMap1, orthoHalf.y, en );',
      '\tvec4 c0 = orthoLevel( orthoMap0, orthoHalf.x, en );',
      '\tvec3 c = mix( mix( c2.rgb, c1.rgb, c1.a ), c0.rgb, c0.a );',
      '\treturn vec4( c * orthoGain, c2.a * orthoOn );',
      '}'
    ].join('\n')
  };

  return { load, sampler, active: () => current, get uniforms() { return uni(); }, setFrame, setOn, isOn: () => shown, CHUNKS, FADE };
})();
