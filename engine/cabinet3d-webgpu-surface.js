window.Wiring = window.Wiring || {};

// Surface detail of the WebGPU node materials in TSL, as cabinet3d-materials.js and
// cabinet3d-pbr.js draw it in GLSL (same constants, same order), in the object's own frame
// (the geometry's points and normals, before any instancing):
//   pattern(tex, scale, detail)  the working view's procedural detail: a grey texture read from
//                                three sides, shading the colour and the roughness a little
//   set(name, hasNormal, ortho, wx) a texture set (photographic or generated): the colour replaced
//                                or modulated (the set's gain, a slow brightness variation), the
//                                roughness from its map, its normal map blended per side
//                                (whiteout); every side read twice, the second read rotated by
//                                about 38 deg, scaled and shifted and mixed in by a slow value
//                                noise against visible tiling; the slab joints of a set with them;
//                                ortho: a ground piece takes its colour from the site's
//                                orthophoto (site-ortho.js) where it covers, the set's colour map
//                                adding only its fine light and dark detail, and the drawn joints
//                                give way to the photographed ones
//   Both return { colour(node) -> node, rough(node) -> node, normal: view-space node or null },
//   applied in the WebGL order (colour, the shape details, roughness).
Wiring.cabinet3dWebgpuSurface = (function () {
  'use strict';

  const G = () => window.THREE_GPU;

  // sin hash and 2D value noise as pbrHash and pbrNoise
  function hash2(T, p) {
    return T.fract(T.sin(T.dot(p, T.vec2(127.1, 311.7))).mul(43758.5453));
  }
  function noise2(T, p) {
    const i = T.floor(p);
    const f0 = T.fract(p);
    const f = f0.mul(f0).mul(T.float(3).sub(f0.mul(2)));
    const a = hash2(T, i);
    const b = hash2(T, i.add(T.vec2(1, 0)));
    const c = hash2(T, i.add(T.vec2(0, 1)));
    const d = hash2(T, i.add(T.vec2(1, 1)));
    return T.mix(T.mix(a, b, f.x), T.mix(c, d, f.x), f.y);
  }

  // the object frame: point, unit normal and the three sides' weights (pow 4, normalised)
  function frame(T, hasNormal) {
    const p = T.positionGeometry;
    const n = T.normalize(hasNormal ? T.normalGeometry : T.normalLocal);
    const w0 = T.pow(T.abs(n), T.vec3(4));
    return { p, n, w: w0.div(w0.x.add(w0.y).add(w0.z).add(1e-5)) };
  }

  function pattern(tex, scale, detail, hasNormal) {
    const T = G().TSL;
    const { p, w } = frame(T, hasNormal);
    const map = T.texture(tex);
    const s = T.float(1 / scale);
    const t = map.sample(p.zy.mul(s)).r.mul(w.x).add(map.sample(p.xz.mul(s)).r.mul(w.y)).add(map.sample(p.xy.mul(s)).r.mul(w.z));
    return {
      colour: (c) => c.mul(t.sub(0.5).mul(2 * detail).add(1)),
      rough: (r) => r.add(t.sub(0.5).mul(detail)).clamp(0.03, 1),
      normal: null
    };
  }

  // the second read of a side (PBR_ROT, pbrUv2) and its share (pbrMix)
  const uv2 = (T, uv) => T.vec2(uv.x.mul(0.788).sub(uv.y.mul(0.616)), uv.x.mul(0.616).add(uv.y.mul(0.788))).mul(0.71).add(T.vec2(0.37, 0.19));
  const share = (T, uv) => T.smoothstep(0.3, 0.7, noise2(T, uv.mul(0.27)));
  const tap = (T, map, uv) => T.mix(map.sample(uv), map.sample(uv2(T, uv)), share(T, uv));
  // a normal map read the same way; the rotated read turned back into the side's axes
  function tapN(T, map, uv, strength) {
    const a = map.sample(uv).xyz.mul(2).sub(1);
    const b0 = map.sample(uv2(T, uv)).xyz.mul(2).sub(1);
    const b = T.vec3(b0.x.mul(0.788).add(b0.y.mul(0.616)), b0.x.mul(-0.616).add(b0.y.mul(0.788)), b0.z);
    const n = T.mix(a, b, share(T, uv));
    return T.vec3(n.xy.mul(strength), n.z);
  }

  // one gain uniform per set, sharing the WebGL uniform's vector (the season moves it)
  const gains = {};
  function gainOf(T, name, U) {
    if (!gains[name]) gains[name] = T.uniform(U.pbrGain.value);
    return gains[name];
  }

  // the orthophoto levels as site-ortho.js reads them: colour and coverage at a world point
  let orthoNodes = null;
  function orthoColour(T) {
    const O = Wiring.siteOrtho;
    const u = O.uniforms;
    if (!orthoNodes) {
      orthoNodes = {
        maps: [0, 1, 2].map((k) => T.texture(u[`orthoMap${k}`].value)),
        half: T.uniform(u.orthoHalf.value),
        frame: T.uniform(u.orthoFrame.value),
        shift: T.uniform(u.orthoShift.value),
        on: T.uniform(0).onRenderUpdate(() => u.orthoOn.value),
        gain: T.uniform(1).onRenderUpdate(() => u.orthoGain.value)
      };
    }
    const N = orthoNodes;
    const en = N.frame.mul(T.vec4(T.positionWorld, 1)).xz.sub(N.shift);
    const level = (k, h) => {
      const w = T.float(1).sub(T.smoothstep(O.FADE[0], O.FADE[1], T.max(T.abs(en.x), T.abs(en.y)).div(h)));
      return { rgb: N.maps[k].sample(en.div(h.mul(2)).add(0.5)).rgb, w };
    };
    const c2 = level(2, N.half.z);
    const c1 = level(1, N.half.y);
    const c0 = level(0, N.half.x);
    const c = T.mix(T.mix(c2.rgb, c1.rgb, c1.w), c0.rgb, c0.w);
    return { rgb: c.mul(N.gain), a: c2.w.mul(N.on) };
  }

  function set(name, hasNormal, ortho, wx) {
    const T = G().TSL;
    const P = Wiring.cabinet3dPbr;
    const s = P.SETS[name];
    const U = P.uniforms(name);
    const { p, n: N, w } = frame(T, hasNormal);
    const tile = T.float(1 / s.tile);
    const uvX = p.zy.mul(tile);
    const uvY = p.xz.mul(tile);
    const uvZ = p.xy.mul(tile);
    const three = (map, pick) => pick(tap(T, map, uvX)).mul(w.x).add(pick(tap(T, map, uvY)).mul(w.y)).add(pick(tap(T, map, uvZ)).mul(w.z));
    const colMap = s.colour && U.pbrCol.value ? T.texture(U.pbrCol.value) : null;
    const roughMap = U.pbrRough.value ? T.texture(U.pbrRough.value) : null;
    const norMap = U.pbrNorm.value && s.normal ? T.texture(U.pbrNorm.value) : null;

    function colour(c0) {
      let c = c0;
      let orthoA = T.float(0);
      if (colMap) {
        const C = three(colMap, (v) => v.rgb);
        const macro = noise2(T, p.xz.mul(tile).mul(0.031).add(p.y.mul(0.0001))).mul(0.28).add(0.86);
        c = s.colour === 'replace'
          ? c.mul(C).mul(gainOf(T, name, U)).mul(macro)
          : c.mul(T.dot(C, T.vec3(0.299, 0.587, 0.114)).mul(0.6).add(0.7)).mul(T.mix(T.float(1), macro, 0.5));
        if (ortho) {
          const o = orthoColour(T);
          orthoA = o.a;
          const detail = T.mix(T.float(1), T.dot(C, T.vec3(0.2126, 0.7152, 0.0722)).mul(U.pbrMeanInv.value), 0.6);
          c = T.mix(c, o.rgb.mul(detail), orthoA);
        }
      }
      if (s.joints) {
        const J = s.joints;
        const g = T.abs(T.fract(p.xz.div(J).add(0.5)).sub(0.5)).mul(J);
        const d = T.min(g.x, g.y);
        const fw = T.max(T.fwidth(d), 0.5);
        // the joints fade out where a pixel covers more than a few percent of a slab (moire)
        const foot = T.length(T.fwidth(p.xz)).div(J);
        const j = T.float(1).sub(T.smoothstep(9, T.float(9).add(fw.mul(1.5)), d)).mul(T.float(1).sub(T.smoothstep(0.02, 0.07, foot)));
        c = c.mul(T.float(1).sub(j.mul(0.58).mul(T.float(1).sub(orthoA))));
      }
      return c;
    }

    function rough(r) {
      if (!roughMap) return r;
      return T.mix(r, three(roughMap, (v) => v.g), s.roughMix || 0).clamp(0.04, 1);
    }

    let normal = null;
    if (norMap) {
      const k = T.float(s.normal);
      const a = tapN(T, norMap, uvX, k);
      const b = tapN(T, norMap, uvY, k);
      const c = tapN(T, norMap, uvZ, k);
      // whiteout per side, back in the object's axes
      const nX = T.vec3(a.x.add(N.z), a.y.add(N.y), T.abs(a.z).mul(N.x));
      const nY = T.vec3(b.x.add(N.x), b.y.add(N.z), T.abs(b.z).mul(N.y));
      const nZ = T.vec3(c.x.add(N.x), c.y.add(N.y), T.abs(c.z).mul(N.z));
      const O0 = T.normalize(nX.zyx.mul(w.x).add(nY.xzy.mul(w.y)).add(nZ.xyz.mul(w.z)));
      // water fills the grooves: a wet surface is flatter
      const O = wx ? T.normalize(T.mix(O0, N, wx.W.mul(0.75))) : O0;
      normal = T.transformNormalToView(O).normalize().mul(T.faceDirection);
    }
    return { colour, rough, normal };
  }

  return { pattern, set, noise2, hash2 };
})();
