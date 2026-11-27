window.Wiring = window.Wiring || {};

// Node materials of the WebGPU renderer (cabinet3d-webgpu.js): the surface presets of
// cabinet3d-materials.js rebuilt in TSL, since WebGPU takes no GLSL. A preset's material keeps
// its decoration in userData.surface (pattern, scale, detail, set, flags); from it:
//   - in the working view the procedural detail pattern, or a generated texture set (orange peel,
//     carbon grain, foam skin) where the preset names one (cabinet3d-webgpu-surface.js);
//   - with Render on a preset that names a photographic set (concrete, asphalt, grass, brushed
//     metal, powder coat, rubber) takes it in place of the pattern, as in WebGL;
//   - the shape details on geometry that carries its primitive (cabinet3d-webgpu-details.js).
// Colour, roughness, metalness, image light, opacity, sides and clipping are the source's.
// A ground piece of the surroundings takes the site's orthophoto as its colour where one is loaded.
// The weather of the rendered view (cabinet3d-materials.js weather uniforms, zero in the working
// view) as in WebGL: wet (darker and glossy, most on upward faces, the normal map flattened by the
// water), snow settling on upward faces, frost as a pale rough film; on the paved sets
// (reflect: true) the wet mirror image (cabinet3d-webgpu-reflect.js), sharp in the puddles.
//   convert(source material, mesh, rendered) -> a node material (cached per source, shape and
//   look) or null to keep the source (three converts plain materials itself)
Wiring.cabinet3dWebgpuMaterials = (function () {
  'use strict';

  const cache = new Map();
  const G = () => window.THREE_GPU;
  const COPY = ['color', 'roughness', 'metalness', 'envMapIntensity', 'side', 'transparent', 'opacity', 'depthWrite', 'depthTest',
    'vertexColors', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'dithering', 'colorWrite', 'alphaTest', 'flatShading'];

  // the weather's shares at a point, from the shared uniforms (made once)
  let wxNodes = null;
  function weatherNodes(T) {
    const M = Wiring.cabinet3dMaterials;
    const w = M && M.weather ? M.weather() : null;
    if (!w) return null;
    if (!wxNodes) {
      wxNodes = {
        wet: T.uniform(0).onRenderUpdate(() => w.wxWet.value),
        snow: T.uniform(0).onRenderUpdate(() => w.wxSnow.value),
        frost: T.uniform(0).onRenderUpdate(() => w.wxFrost.value)
      };
    }
    const up = T.clamp(T.normalize(T.normalWorldGeometry).y.sub(0.3).div(0.55), 0, 1);
    const S = wxNodes.snow.mul(up);
    const W = wxNodes.wet.mul(up.mul(0.55).add(0.45)).mul(T.float(1).sub(S));
    const F = wxNodes.frost.mul(up.mul(0.65).add(0.35)).mul(T.float(1).sub(S));
    return { S, W, F };
  }

  // the wet mirror image on a paved set, mixed into the lit colour (CHUNKS.output of WebGL)
  function mirrored(T, W) {
    const R = Wiring.cabinet3dWebgpuReflect.nodes();
    const noise = Wiring.cabinet3dWebgpuSurface.noise2;
    const pw = T.positionWorld;
    const rc = R.matrix.mul(T.vec4(pw, 1));
    const ndc = rc.xy.div(rc.w);
    const puddle = T.smoothstep(0.45, 0.75, noise(T, pw.xz.mul(0.00035)).mul(0.7).add(noise(T, pw.xz.mul(0.0013)).mul(0.3))).mul(W);
    const uv = T.vec2(ndc.x.mul(0.5).add(0.5), ndc.y.mul(-0.5).add(0.5)).add(T.normalView.xz.mul(0.015).mul(T.float(1).sub(puddle)));
    const lod = T.clamp(T.roughness.mul(7).add(T.float(1).sub(puddle).mul(2.5)), 0, 6.5);
    const col = R.map.sample(uv).level(lod).rgb;
    const rf = T.pow(T.float(1).sub(T.clamp(T.dot(T.normalView, T.positionViewDirection), 0, 1)), 5).mul(0.98).add(0.02);
    const k = T.select(R.on.greaterThan(0).and(W.greaterThan(0.01)), T.clamp(rf.mul(W).mul(puddle.mul(0.6).add(0.3)), 0, 1), T.float(0));
    return T.vec4(T.mix(T.output.rgb, col, k), T.output.a);
  }

  // a texture set drawn: generated sets always, photographic ones with Render on, once loaded
  function useSet(set, rendered) {
    const P = Wiring.cabinet3dPbr;
    return !!set && !!P && !!P.SETS[set] && (rendered || P.always(set)) && P.ready(set);
  }

  function build(src, surface, opts) {
    const { WGPU, TSL: T } = G();
    const m = new WGPU.MeshStandardNodeMaterial();
    COPY.forEach((k) => { if (src[k] !== undefined) m[k] = src[k] && src[k].clone ? src[k].clone() : src[k]; });
    m.name = `webgpu:${typeof src.userData.preset === 'string' ? src.userData.preset : 'preset'}`;
    // the preset's name stays readable (the section caps pick the foam cells by it)
    m.userData.preset = src.userData.preset;
    const S = Wiring.cabinet3dWebgpuSurface;
    const D = Wiring.cabinet3dWebgpuDetails;
    const wx = weatherNodes(T);
    let look = null;
    if (opts.set) look = S.set(surface.set, opts.hasNormal, opts.ortho, wx);
    else if (surface.pattern) look = S.pattern(surface.pattern, surface.scale, surface.detail, opts.hasNormal);
    const shape = opts.shaped && D ? D.create(surface.flags) : null;
    let colour = T.materialColor;
    if (look) colour = look.colour(colour);
    if (shape) colour = shape.colour(colour);
    let rough = T.materialRoughness;
    if (shape) rough = shape.rough(rough);
    if (look) rough = look.rough(rough);
    if (wx) {
      colour = colour.mul(T.float(1).sub(wx.W.mul(0.5)));
      rough = T.mix(rough, T.float(0.15), wx.W);
      colour = T.mix(colour, T.vec3(0.82, 0.87, 0.92), wx.F.mul(0.55));
      rough = T.mix(rough, T.float(0.92), wx.F);
      colour = T.mix(colour, T.vec3(0.78, 0.8, 0.84), wx.S);
      rough = T.mix(rough, T.float(0.85), wx.S);
      m.metalnessNode = T.materialMetalness.mul(T.float(1).sub(T.max(wx.S, wx.F.mul(0.6))));
    }
    m.colorNode = colour;
    m.roughnessNode = rough;
    if (look && look.normal) m.normalNode = look.normal;
    const P = Wiring.cabinet3dPbr;
    if (wx && opts.set && P.SETS[surface.set].reflect && Wiring.cabinet3dWebgpuReflect) m.outputNode = mirrored(T, wx.W);
    return m;
  }

  function convert(src, mesh, rendered) {
    if (!src || !src.isMeshStandardMaterial || !src.userData || !src.userData.preset || !G()) return null;
    const surface = src.userData.surface || {};
    const geo = mesh && mesh.geometry && mesh.geometry.getAttribute ? mesh.geometry : null;
    const opts = {
      shaped: !!(geo && geo.getAttribute('aPrimKind')),
      hasNormal: !!(geo && geo.getAttribute('normal')),
      set: useSet(surface.set, rendered)
    };
    // a ground piece of the surroundings takes the orthophoto's colour where it is loaded
    opts.ortho = opts.set && !!surface.ground && !!Wiring.siteOrtho && !!Wiring.siteOrtho.active();
    if (!cache.has(src)) cache.set(src, {});
    const slot = cache.get(src);
    const key = `${opts.shaped ? 's' : 'p'}${opts.hasNormal ? 'n' : ''}${opts.set ? 'x' : ''}${opts.ortho ? 'o' : ''}`;
    if (!slot[key]) slot[key] = build(src, surface, opts);
    return slot[key];
  }

  return { convert };
})();
