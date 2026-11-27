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
// Not yet ported: the weather (wet, snow, frost), the orthophoto drape and the wet mirror image.
//   convert(source material, mesh, rendered) -> a node material (cached per source, shape and
//   look) or null to keep the source (three converts plain materials itself)
Wiring.cabinet3dWebgpuMaterials = (function () {
  'use strict';

  const cache = new Map();
  const G = () => window.THREE_GPU;
  const COPY = ['color', 'roughness', 'metalness', 'envMapIntensity', 'side', 'transparent', 'opacity', 'depthWrite', 'depthTest',
    'vertexColors', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'dithering', 'colorWrite', 'alphaTest', 'flatShading'];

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
    const S = Wiring.cabinet3dWebgpuSurface;
    const D = Wiring.cabinet3dWebgpuDetails;
    let look = null;
    if (opts.set) look = S.set(surface.set, opts.hasNormal);
    else if (surface.pattern) look = S.pattern(surface.pattern, surface.scale, surface.detail, opts.hasNormal);
    const shape = opts.shaped && D ? D.create(surface.flags) : null;
    let colour = T.materialColor;
    if (look) colour = look.colour(colour);
    if (shape) colour = shape.colour(colour);
    let rough = T.materialRoughness;
    if (shape) rough = shape.rough(rough);
    if (look) rough = look.rough(rough);
    m.colorNode = colour;
    m.roughnessNode = rough;
    if (look && look.normal) m.normalNode = look.normal;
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
    if (!cache.has(src)) cache.set(src, {});
    const slot = cache.get(src);
    const key = `${opts.shaped ? 's' : 'p'}${opts.hasNormal ? 'n' : ''}${opts.set ? 'x' : ''}`;
    if (!slot[key]) slot[key] = build(src, surface, opts);
    return slot[key];
  }

  return { convert };
})();
