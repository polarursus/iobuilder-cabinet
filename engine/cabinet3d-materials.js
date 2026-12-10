window.Wiring = window.Wiring || {};

// Surface materials of the cabinet 3D view: named presets of physically based materials
// (MeshStandardMaterial: colour, roughness, metalness) with a small procedural detail texture
// (canvas, 256 px, one per pattern, shared, mipmapped), mapped from three sides in the object's
// own frame (triplanar), so converted models without texture coordinates take it too and the
// pattern moves with its part. Every material draws both sides: open CAD shells and inside-out
// bodies then still show their surface. Materials are shared by preset, colour and options.
//   key       a preset name, or { default, colours: { rrggbb: preset } } for a converted model
//             whose source colours stand for different materials
//   where     the library part (parts/devices.js material), a site part (material), a fan entry,
//             or the project (settings view3d.materials: { refs: { ref: key }, rules: [{ id,
//             prefix (one or a list), own (only where the part names one of these), prims:
//             [key per primitive, null keeps], preset }], kinds: { kind: key }, presets: { name:
//             { colour, roughness, metalness, env, texture, detail, scale, opacity } } }); refs
//             win over the rules, the rules over the part, the part over the kind default
// A preset without a colour keeps the part's own colour (the element-type colour of a box, the
// source colour of a model). Colours are sRGB hex; three converts them (colour management on).
Wiring.cabinet3dMaterials = (function () {
  'use strict';

  const SIZE = 256;
  // env: how strongly the studio room lights the surface (metals live on it, plastics less so);
  // set: the photographic texture set of the rendered view (cabinet3d-pbr.js).
  const PRESETS = {
    plastic: { roughness: 0.55, env: 0.7, texture: 'grain', detail: 0.05, scale: 30 },
    'plastic-light': { colour: '#d6d9dc', roughness: 0.6, env: 0.7, texture: 'grain', detail: 0.05, scale: 30 },
    'plastic-white': { colour: '#eceeea', roughness: 0.55, env: 0.7, texture: 'grain', detail: 0.04, scale: 30 },
    'plastic-dark': { colour: '#3a3d42', roughness: 0.5, env: 0.8, texture: 'grain', detail: 0.08, scale: 30 },
    'plastic-red': { colour: '#c8252c', roughness: 0.42, env: 0.8, texture: 'grain', detail: 0.05, scale: 30 },
    'plastic-yellow': { colour: '#f2c200', roughness: 0.5, env: 0.75, texture: 'grain', detail: 0.05, scale: 30 },
    'fan-black': { colour: '#2b2e33', roughness: 0.55, env: 0.8, texture: 'grain', detail: 0.08, scale: 20 },
    'powder-ral7035': { colour: '#cbd0cc', roughness: 0.6, env: 0.7, texture: 'powder', detail: 0.06, scale: 24, set: 'powder' },
    // Outer housing: white powder coat, fine orange peel, soft wear on the edges.
    'powder-white': { colour: '#efeee9', roughness: 0.42, env: 0.75, texture: 'powder', detail: 0.04, scale: 24, set: 'peel', wear: true },
    // Inner metal: grey powder coat.
    'powder-grey': { colour: '#8e9398', roughness: 0.5, env: 0.8, texture: 'powder', detail: 0.05, scale: 24, set: 'peel-soft', wear: true },
    // Closed-cell foam lining (K-Flex): skin, cut edges with their cells, adhesive back, joint tape.
    kflex: { colour: '#1f2022', roughness: 0.82, env: 0.5, texture: 'foam', detail: 0.1, scale: 10, set: 'skin', foam: true },
    // Printed parts: black PPS, matte with a carbon grain; the air paths tinted (supply blue,
    // return red) so they read in the section too.
    'pps-black': { colour: '#27282b', roughness: 0.74, env: 0.6, texture: 'grain', detail: 0.06, scale: 12, set: 'carbon' },
    'pps-supply': { colour: '#2f6db5', roughness: 0.68, env: 0.6, texture: 'grain', detail: 0.05, scale: 12, set: 'carbon' },
    'pps-return': { colour: '#b8463b', roughness: 0.68, env: 0.6, texture: 'grain', detail: 0.05, scale: 12, set: 'carbon' },
    'hose-supply': { colour: '#2d64a8', roughness: 0.82, env: 0.5, texture: 'grain', detail: 0.1, scale: 10, set: 'rubber' },
    'conduit-return': { colour: '#ad4036', roughness: 0.72, env: 0.55, texture: 'grain', detail: 0.08, scale: 10, set: 'rubber' },
    'metal-supply': { colour: '#4d7fbf', metalness: 0.35, roughness: 0.45, env: 1.2, texture: 'spangle', detail: 0.05, scale: 120 },
    'metal-return': { colour: '#bd5247', metalness: 0.35, roughness: 0.45, env: 1.2, texture: 'spangle', detail: 0.05, scale: 120 },
    powder: { roughness: 0.55, env: 0.7, texture: 'powder', detail: 0.05, scale: 24, set: 'powder' },
    'stainless-brushed': { colour: '#d3d7db', metalness: 0.7, roughness: 0.36, env: 1.6, texture: 'brushed', detail: 0.08, scale: 40, set: 'brushed' },
    aluminium: { colour: '#d6dadf', metalness: 0.55, roughness: 0.42, env: 1.5, texture: 'brushed', detail: 0.05, scale: 40, set: 'brushed' },
    galvanised: { colour: '#c4cbd2', metalness: 0.7, roughness: 0.45, env: 1.5, texture: 'spangle', detail: 0.06, scale: 120, set: 'brushed' },
    'steel-dark': { colour: '#6a7078', metalness: 0.75, roughness: 0.4, env: 1.4, set: 'brushed' },
    'foam-black': { colour: '#2c2e31', roughness: 0.95, env: 0.5, texture: 'foam', detail: 0.35, scale: 16 },
    epdm: { colour: '#2a2c2f', roughness: 0.85, env: 0.6, texture: 'grain', detail: 0.1, scale: 10, set: 'rubber' },
    glass: { colour: '#dcedf4', roughness: 0.04, env: 1.8, opacity: 0.22 },
    // The air inside a duct shown as a body (supply side).
    'air-supply': { colour: '#7fb8ec', roughness: 0.3, env: 0.8, opacity: 0.45 },
    mirror: { colour: '#e9eef2', metalness: 1, roughness: 0.04, env: 1.8 },
    'pcb-mask': { colour: '#1e5a3a', roughness: 0.38, env: 0.9, texture: 'weave', detail: 0.12, scale: 5 },
    enig: { colour: '#d9b56b', metalness: 1, roughness: 0.28, env: 1.6 },
    copper: { colour: '#c47a4b', metalness: 0.9, roughness: 0.34, env: 1.5, texture: 'brushed', detail: 0.06, scale: 20 },
    // Ground scenery (scenery-geom.js).
    concrete: { colour: '#ffffff', roughness: 0.85, env: 0.6, texture: 'slab', detail: 0.25, scale: 5000, set: 'concrete' },
    asphalt: { colour: '#ffffff', roughness: 0.8, env: 0.6, texture: 'grain', detail: 0.1, scale: 400, set: 'asphalt' },
    grass: { colour: '#ffffff', roughness: 0.95, env: 0.5, texture: 'turf', detail: 0.3, scale: 900, set: 'grass' },
    paving: { colour: '#ffffff', roughness: 0.85, env: 0.6, texture: 'grain', detail: 0.15, scale: 600, set: 'paving' },
    field: { colour: '#ffffff', roughness: 0.95, env: 0.5, texture: 'turf', detail: 0.3, scale: 900, set: 'field' },
    'forest-floor': { colour: '#ffffff', roughness: 0.95, env: 0.4, texture: 'turf', detail: 0.3, scale: 900, set: 'forest-floor' },
    water: { colour: '#25343b', roughness: 0.06, env: 1.2 },
    'paint-yellow': { colour: '#e2b324', roughness: 0.55, env: 0.6, texture: 'grain', detail: 0.35, scale: 400 },
    'paint-white': { colour: '#e9e9e4', roughness: 0.55, env: 0.6, texture: 'grain', detail: 0.35, scale: 400 },
    'tyre-marks': { colour: '#1b1b1b', roughness: 0.75, env: 0.4, opacity: 0.16 },
    // Buildings and barriers of the surroundings (osm-build.js).
    roof: { colour: '#5a5e63', roughness: 0.8, env: 0.6, texture: 'grain', detail: 0.12, scale: 800 },
    'tank-white': { colour: '#eceeed', metalness: 0.1, roughness: 0.4, env: 0.9, texture: 'grain', detail: 0.06, scale: 900 },
    'roof-sawtooth': { colour: '#a3a9ae', metalness: 0.25, roughness: 0.55, env: 0.8, texture: 'sawtooth', detail: 0.7, scale: 7000 },
    'roof-light': { colour: '#aeb2b5', metalness: 0.2, roughness: 0.6, env: 0.8, texture: 'grain', detail: 0.08, scale: 800 },
    'concrete-wall': { colour: '#b9b6ae', roughness: 0.85, env: 0.6, texture: 'grain', detail: 0.2, scale: 600 },
    hedge: { colour: '#3e5a2b', roughness: 0.95, env: 0.4, texture: 'turf', detail: 0.45, scale: 500 },
    cladding: { colour: '#959ca3', metalness: 0.35, roughness: 0.6, env: 0.8 }
  };
  // Defaults by the kind of item (meta.kind of cabinet3d.js, 'site', 'model', 'enclosure').
  const KINDS = { plate: 'galvanised', rail: 'galvanised', duct: 'plastic-light', enclosure: 'powder-ral7035' };
  const FALLBACK = 'plastic';

  const settings = () => (Wiring.settings ? Wiring.settings.get('view3d.materials', {}) : {}) || {};
  const presetOf = (name) => Object.assign({}, PRESETS[name] || PRESETS[FALLBACK], (settings().presets || {})[name] || {});

  // The project rule that names a preset for an item (ref, the part's own key, the primitive's
  // index among the part's), or null.
  const list = (v) => (v === undefined ? [] : [].concat(v));
  function ruled(s, ref, own, prim) {
    for (const r of s.rules || []) {
      const ids = list(r.id);
      const prefixes = list(r.prefix);
      if (!ref || !(ids.includes(ref) || prefixes.some((p) => ref.startsWith(p)))) continue;
      if (r.own && !list(r.own).includes(typeof own === 'string' ? own : '')) continue;
      if (r.prims) {
        const k = prim === undefined ? null : r.prims[prim];
        if (k) return k;
        continue;
      }
      if (r.preset) return r.preset;
    }
    return null;
  }

  // Preset name of an item: the project's ref override, its rules, the part's own key, the kind
  // default. prim: the primitive's index within a site part (rules by primitive).
  function keyFor(ref, kind, own, prim) {
    const s = settings();
    if (ref && s.refs && s.refs[ref]) return s.refs[ref];
    const r = ruled(s, ref, own, prim);
    if (r) return r;
    if (own) return own;
    return (s.kinds && s.kinds[kind]) || KINDS[kind] || FALLBACK;
  }

  // The colour of a see-through item (air ducts, lining) when the project's materials name a
  // preset with a colour for it, or null.
  function ghostColour(ref) {
    const s = settings();
    const key = (ref && s.refs && s.refs[ref]) || ruled(s, ref, null);
    return key && presetOf(key).colour && PRESETS[key] ? presetOf(key).colour : null;
  }

  // Preset name of one source colour of a model ('rrggbb').
  function forColour(key, hex) {
    if (!key || typeof key === 'string') return key || FALLBACK;
    return (key.colours && key.colours[hex]) || key.default || FALLBACK;
  }

  /* Procedural detail textures: grey values about mid-grey, tiling seamlessly. */

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Box blur with wrap-around, radius r, on a SIZE x SIZE float field.
  function blur(f, r) {
    const out = new Float32Array(f.length);
    const tmp = new Float32Array(f.length);
    const n = 2 * r + 1;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += f[y * SIZE + ((x + k + SIZE) % SIZE)];
        tmp[y * SIZE + x] = s / n;
      }
    }
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += tmp[((y + k + SIZE) % SIZE) * SIZE + x];
        out[y * SIZE + x] = s / n;
      }
    }
    return out;
  }

  function noise(rand, r) {
    const f = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < f.length; i++) f[i] = rand();
    return r ? blur(f, r) : f;
  }

  // Distances to the nearest and second nearest of n seeds, wrapped.
  function cells(rand, n) {
    const seeds = Array.from({ length: n }, () => [rand() * SIZE, rand() * SIZE, rand()]);
    const d1 = new Float32Array(SIZE * SIZE);
    const d2 = new Float32Array(SIZE * SIZE);
    const id = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let a = Infinity;
        let b = Infinity;
        let v = 0;
        for (const [sx, sy, sv] of seeds) {
          const dx = Math.min(Math.abs(x - sx), SIZE - Math.abs(x - sx));
          const dy = Math.min(Math.abs(y - sy), SIZE - Math.abs(y - sy));
          const d = Math.hypot(dx, dy);
          if (d < a) {
            b = a;
            a = d;
            v = sv;
          } else if (d < b) b = d;
        }
        const i = y * SIZE + x;
        d1[i] = a;
        d2[i] = b;
        id[i] = v;
      }
    }
    return { d1, d2, id };
  }

  const PATTERNS = {
    grain: (rand) => noise(rand, 1),
    powder: (rand) => {
      const a = noise(rand, 3);
      const b = noise(rand, 1);
      return a.map((v, i) => 0.5 + (v - 0.5) * 2.2 + (b[i] - 0.5) * 0.35);
    },
    brushed: (rand) => {
      const f = new Float32Array(SIZE * SIZE);
      for (let y = 0; y < SIZE; y++) {
        const row = 0.5 + (rand() - 0.5) * 0.7;
        for (let x = 0; x < SIZE; x++) f[y * SIZE + x] = row;
      }
      const fine = noise(rand, 0);
      const out = blur(f, 0);
      for (let i = 0; i < out.length; i++) out[i] = out[i] * 0.85 + fine[i] * 0.15;
      return out;
    },
    spangle: (rand) => {
      const c = cells(rand, 46);
      const fine = noise(rand, 1);
      return c.id.map((v, i) => 0.5 + (v - 0.5) * 0.6 + (fine[i] - 0.5) * 0.25 - (c.d2[i] - c.d1[i] < 1.2 ? 0.08 : 0));
    },
    foam: (rand) => {
      const c = cells(rand, 140);
      return c.d1.map((v, i) => {
        const edge = Math.min(1, (c.d2[i] - v) / 3);
        return 0.25 + 0.55 * edge + (c.id[i] - 0.5) * 0.1;
      });
    },
    // north-light roof rows: a dark glazed strip and a lit slope, repeated across the tile
    sawtooth: (rand) => {
      const f = noise(rand, 1).map((v) => 0.55 + (v - 0.5) * 0.1);
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const u = (x % (SIZE / 2)) / (SIZE / 2);
          f[y * SIZE + x] *= u < 0.22 ? 0.35 : 0.75 + 0.4 * u;
        }
      }
      return f;
    },
    slab: (rand) => {
      const f = noise(rand, 2).map((v) => 0.5 + (v - 0.5) * 1.2);
      for (let k = 0; k < SIZE; k++) {
        [0, 1].forEach((d) => {
          f[d * SIZE + k] = 0.08;
          f[k * SIZE + d] = 0.08;
        });
      }
      return f;
    },
    turf: (rand) => {
      const a = noise(rand, 4);
      const b = noise(rand, 0);
      return a.map((v, i) => 0.5 + (v - 0.5) * 2.5 + (b[i] - 0.5) * 0.5);
    },
    weave: () => {
      const f = new Float32Array(SIZE * SIZE);
      const p = SIZE / 8;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const over = (Math.floor(x / p) + Math.floor(y / p)) % 2 === 0;
          const s = over ? Math.sin((Math.PI * (y % p)) / p) : Math.sin((Math.PI * (x % p)) / p);
          f[y * SIZE + x] = 0.35 + 0.3 * s;
        }
      }
      return f;
    }
  };

  const textures = new Map();
  function texture(name) {
    if (!textures.has(name)) {
      const f = PATTERNS[name](rng(name.length * 7919 + 17));
      const canvas = document.createElement('canvas');
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(SIZE, SIZE);
      for (let i = 0; i < f.length; i++) {
        const v = Math.max(0, Math.min(255, Math.round(f[i] * 255)));
        img.data[4 * i] = v;
        img.data[4 * i + 1] = v;
        img.data[4 * i + 2] = v;
        img.data[4 * i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      textures.set(name, tex);
    }
    return textures.get(name);
  }

  // Wet (darker and glossy, mostly upward faces), snow on upward faces, frost as a pale rough film.
  const WEATHER = [
    '\tfloat wxUp = clamp( ( normalize( vWxNormal ).y - 0.3 ) / 0.55, 0.0, 1.0 );',
    '\tfloat wxS = wxSnow * wxUp;',
    '\tfloat wxW = wxWet * ( 0.45 + 0.55 * wxUp ) * ( 1.0 - wxS );',
    '\tfloat wxF = wxFrost * ( 0.35 + 0.65 * wxUp ) * ( 1.0 - wxS );',
    '\tdiffuseColor.rgb *= 1.0 - 0.5 * wxW;',
    '\troughnessFactor = mix( roughnessFactor, 0.15, wxW );',
    '\tdiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.82, 0.87, 0.92 ), 0.55 * wxF );',
    '\troughnessFactor = mix( roughnessFactor, 0.92, wxF );',
    '\tdiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.78, 0.8, 0.84 ), wxS );',
    '\troughnessFactor = mix( roughnessFactor, 0.85, wxS );'
  ].join('\n');

  // Weather of the rendered view, the same uniforms in every material: wet (darker and glossier,
  // most on upward faces), snow (settles on upward faces), frost (a pale rough film). All zero in
  // the working view.
  const weather = { wxWet: { value: 0 }, wxSnow: { value: 0 }, wxFrost: { value: 0 } };

  // Shader additions of every material: the weather, and when tex is given the detail texture,
  // sampled on the three planes of the object frame and blended by the normal, shading the colour
  // and the roughness a little.
  // While Render is on (setRendered) a preset with a texture set takes the set in place of its
  // procedural detail; the programs differ by that state, so the switch recompiles them.
  let rendered = false;
  const P = () => Wiring.cabinet3dPbr;
  // generated sets (always) draw in the working view as well
  const usePbr = (set) => !!set && !!P() && (rendered || P().always(set)) && P().ready(set);
  const D = () => Wiring.materialDetails;
  // ground pieces of the surroundings take the site's orthophoto as their colour when one is loaded
  const useOrtho = (ground) => !!ground && !!Wiring.siteOrtho && !!Wiring.siteOrtho.active();

  function decorate(mat, tex, scale, detail, set, ground, flags) {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, weather);
      if (usePbr(set)) {
        decoratePbr(shader, set, useOrtho(ground));
        details(shader, flags);
        return;
      }
      if (tex) {
        shader.uniforms.triMap = { value: tex };
        shader.uniforms.triScale = { value: 1 / scale };
        shader.uniforms.triDetail = { value: detail };
      }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nvarying vec3 vWxNormal;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n\tvTriPos = transformed;\n\tvTriNormal = objectNormal;\n\tvWxNormal = normalize( mat3( modelMatrix ) * objectNormal );');
      const tri = tex ? [
        '\tvec3 triW = pow( abs( normalize( vTriNormal ) ), vec3( 4.0 ) );',
        '\ttriW /= triW.x + triW.y + triW.z + 1e-5;',
        '\tfloat triT = texture2D( triMap, vTriPos.zy * triScale ).r * triW.x + texture2D( triMap, vTriPos.xz * triScale ).r * triW.y + texture2D( triMap, vTriPos.xy * triScale ).r * triW.z;',
        '\tdiffuseColor.rgb *= 1.0 + ( triT - 0.5 ) * 2.0 * triDetail;'
      ].join('\n') : '';
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float wxWet, wxSnow, wxFrost;\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nvarying vec3 vWxNormal;${tex ? '\nuniform sampler2D triMap;\nuniform float triScale;\nuniform float triDetail;' : ''}`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n${tri}`)
        .replace('#include <roughnessmap_fragment>', [
          '#include <roughnessmap_fragment>',
          tex ? '\troughnessFactor = clamp( roughnessFactor + ( triT - 0.5 ) * triDetail, 0.03, 1.0 );' : '',
          WEATHER
        ].join('\n'))
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor *= 1.0 - max( wxS, 0.6 * wxF );');
      details(shader, flags);
    };
    const extra = flags ? `${flags.wear ? '-wear' : ''}${flags.foam ? '-foam' : ''}` : '';
    mat.customProgramCacheKey = () => `${usePbr(set) ? `pbr-${set}${useOrtho(ground) ? '-ortho' : ''}` : tex ? 'triplanar-wx' : 'wx'}${extra}`;
  }

  // Edge wear and foam details (material-details.js): after the colour and the roughness.
  function details(shader, flags) {
    const c = D() ? D().CHUNKS(flags) : null;
    if (!c) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${c.vertexPars}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${c.vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${c.fragmentPars}`)
      .replace('#include <roughnessmap_fragment>', `${c.colour}\n#include <roughnessmap_fragment>\n${c.roughness}`);
  }

  function decoratePbr(shader, set, ortho) {
    const c = P().chunks(set, ortho);
    Object.assign(shader.uniforms, P().uniforms(set), c.reflect ? Wiring.cabinet3dReflect.uniforms() : {}, ortho ? Wiring.siteOrtho.uniforms : {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nvarying vec3 vWxNormal;\n${c.vertexPars}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n\tvTriPos = transformed;\n\tvTriNormal = objectNormal;\n\tvWxNormal = normalize( mat3( modelMatrix ) * objectNormal );\n${c.vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float wxWet, wxSnow, wxFrost;\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nvarying vec3 vWxNormal;\n${c.fragmentPars}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${c.colour}`)
      .replace('#include <roughnessmap_fragment>', ['#include <roughnessmap_fragment>', c.roughness, WEATHER].join('\n'))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor *= 1.0 - max( wxS, 0.6 * wxF );')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${c.normal}`)
      .replace('#include <opaque_fragment>', `${c.output}\n#include <opaque_fragment>`);
  }

  function setWeather(w) {
    weather.wxWet.value = (w && w.wet) || 0;
    weather.wxSnow.value = (w && w.snow) || 0;
    weather.wxFrost.value = (w && w.frost) || 0;
  }

  const cache = new Map();

  // Shared material of a preset in a colour (sRGB hex or a THREE.Color; used when the preset has
  // none). opts: { opacity, shade (factor on the colour), roughness, scale (mm per pattern tile),
  // context (an instance of its own for the surroundings), ground (a ground piece of the
  // surroundings: coloured by the site's orthophoto where there is one), vertexColors (the
  // geometry's colours multiply the preset's) }.
  function material(name, colour, opts) {
    const o = opts || {};
    const p = presetOf(name);
    const c = new THREE.Color(p.colour || colour || '#b8bdc4');
    if (o.shade) c.multiplyScalar(o.shade);
    const opacity = o.opacity !== undefined && o.opacity < 1 ? o.opacity : p.opacity;
    const roughness = o.roughness !== undefined ? o.roughness : p.roughness;
    const scale = o.scale || p.scale || 30;
    // Context (the surroundings) has its own instances: the section plane clips the unit's.
    const key = `${name}|${c.getHexString()}|${opacity || 1}|${roughness}|${scale}${o.context ? '|ctx' : ''}${o.ground ? '|ground' : ''}${o.vertexColors ? '|vc' : ''}`;
    if (!cache.has(key)) {
      const see = opacity !== undefined && opacity < 1;
      const m = new THREE.MeshStandardMaterial({
        color: c, roughness: roughness === undefined ? 0.55 : roughness, metalness: p.metalness || 0,
        envMapIntensity: p.env === undefined ? 1 : p.env, side: THREE.DoubleSide, dithering: true,
        transparent: see, opacity: see ? opacity : 1, depthWrite: !see, vertexColors: !!o.vertexColors
      });
      m.userData.preset = name;
      const flags = p.wear || p.foam ? { wear: !!p.wear, foam: !!p.foam } : null;
      const tex = p.texture && PATTERNS[p.texture] ? texture(p.texture) : null;
      if (tex) decorate(m, tex, scale, p.detail || 0.05, p.set, o.ground, flags);
      else decorate(m, null, 0, 0, p.set, o.ground, flags);
      // the same decoration for another renderer's materials (cabinet3d-webgpu-materials.js)
      m.userData.surface = { pattern: tex, scale, detail: tex ? p.detail || 0.05 : 0, set: p.set || null, ground: !!o.ground, flags };
      cache.set(key, m);
    }
    return cache.get(key);
  }

  // Material of a cabinet item: ref and kind from its meta, the part's own key, its colour.
  function forItem(item, opts) {
    const meta = item.meta || {};
    return material(keyFor(item.ref || meta.ref, meta.kind || item.kind, item.material), item.fill, opts);
  }

  // Material of a converted model's mesh: the manifest entry's key, the box it replaces (ref,
  // kind) and the mesh's source colour ('rrggbb', as written by the converter).
  function forModel(entry, meta, hex) {
    const own = entry.material;
    const key = keyFor(entry.ref || (meta && meta.ref), entry.part ? 'part' : meta && meta.kind === 'rail' ? 'rail' : 'model', typeof own === 'string' ? own : null);
    const name = typeof own === 'object' && own ? forColour(own, hex) : forColour(key, hex);
    return material(name, `#${hex}`);
  }

  // Source colour of a loaded glTF mesh as the converter wrote it (the factor read as sRGB).
  function sourceHex(mat) {
    const c = mat && mat.color;
    if (!c) return 'b8bdc4';
    return [c.r, c.g, c.b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
  }

  const has = (name) => !!PRESETS[name] || !!(settings().presets || {})[name];
  // a preset's settings (copy), for another renderer's materials (cabinet3d-webgpu-materials.js)
  const presetInfo = (name) => Object.assign({}, presetOf(name));

  // Render on or off: the texture sets in or out (the caller recompiles the materials).
  function setRendered(on) {
    rendered = !!on;
  }

  const loadTextures = () => (P() ? P().load(Wiring.section3d && Wiring.section3d.stage() ? Wiring.section3d.stage().renderer : null) : Promise.resolve());

  const setDryness = (d) => { if (P() && P().setDryness) P().setDryness(d); };

  return { material, forItem, forModel, keyFor, ghostColour, presetInfo, sourceHex, has, setWeather, setRendered, setDryness, loadTextures, weather: () => weather, presets: () => Object.keys(PRESETS) };
})();
