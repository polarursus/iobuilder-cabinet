window.Wiring = window.Wiring || {};

// Node materials of the experimental WebGPU renderer (cabinet3d-webgpu.js): the surface presets of
// cabinet3d-materials.js rebuilt in TSL, since WebGPU takes no GLSL. Ported: colour, roughness,
// metalness, image light, opacity and clipping; the generated texture sets (orange peel, carbon
// grain, foam skin: roughness from the set's map, read from three sides in the object's frame,
// and a bump from it); the powder coats' soft edge wear; the foam's cut faces (a cell-like
// speckle, simpler than the WebGL Voronoi cells), its self-adhesive back and the joint tape.
// Not ported: the photographic sets (concrete, asphalt, grass, brushed, rubber), the weather (wet,
// snow, frost), the orthophoto drape and the wet mirror image.
//   convert(source material, mesh) -> a node material (cached per source and shape) or null to
//   keep the source (three converts plain materials itself)
Wiring.cabinet3dWebgpuMaterials = (function () {
  'use strict';

  const cache = new Map();
  const G = () => window.THREE_GPU;

  // Second smallest distance of the point to its primitive's bounds (near an edge), mm.
  function edgeDistance(T, local, lo, hi, kind) {
    const ring = kind.x.greaterThan(1.5);
    const q = T.select(ring, T.vec3(T.length(local.xz), local.y, 0), local);
    const d0 = T.min(q.sub(lo), hi.sub(q)).max(0);
    const d = T.vec3(d0.x, d0.y, T.select(ring, T.float(1e6), d0.z));
    const a = T.min(d.x, T.min(d.y, d.z));
    const c = T.max(d.x, T.max(d.y, d.z));
    return { e: d.x.add(d.y).add(d.z).sub(a).sub(c), q, d, ring };
  }

  function hash3(T, p) {
    return T.fract(T.sin(T.dot(p, T.vec3(17.1, 113.7, 41.3))).mul(43758.5453));
  }

  function build(src, info, shaped) {
    const { WGPU, TSL: T } = G();
    const m = new WGPU.MeshStandardNodeMaterial();
    ['color', 'roughness', 'metalness', 'envMapIntensity', 'side', 'transparent', 'opacity', 'depthWrite', 'depthTest', 'vertexColors', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'dithering']
      .forEach((k) => { if (src[k] !== undefined) m[k] = src[k] && src[k].clone ? src[k].clone() : src[k]; });
    m.name = `webgpu:${info.name}`;
    let colour = T.materialColor;
    let rough = T.materialRoughness;
    let normal = null;
    // the generated set: roughness and a bump from its map, read from three sides
    const P = Wiring.cabinet3dPbr;
    const set = info.set && P && P.SETS[info.set] && P.SETS[info.set].gen && P.ready(info.set) ? P.SETS[info.set] : null;
    if (set) {
      const map = P.uniforms(info.set).pbrRough.value;
      const tri = T.triplanarTexture(T.texture(map), null, null, T.float(1 / set.tile), T.positionLocal, T.normalLocal);
      rough = T.mix(rough, tri.g, set.roughMix || 0);
      normal = T.bumpMap(tri.g, T.float((set.normal || 0) * 2.2));
      if (info.set === 'carbon' || info.set === 'skin') colour = colour.mul(tri.g.sub(0.5).mul(0.35).add(1));
    }
    if (shaped && (info.wear || info.foam)) {
      const local = T.attribute('aPrimLocal', 'vec3');
      const lo = T.attribute('aPrimLo', 'vec3');
      const hi = T.attribute('aPrimHi', 'vec3');
      const kind = T.attribute('aPrimKind', 'vec2');
      const on = kind.x.greaterThan(0.5);
      const g = edgeDistance(T, local, lo, hi, kind);
      if (info.wear) {
        const patchy = T.smoothstep(0.35, 0.75, T.mx_noise_float ? T.mx_noise_float(local.mul(0.06)).mul(0.5).add(0.5) : hash3(T, T.floor(local.mul(0.06)))).mul(0.7).add(0.3);
        const wear = T.select(on, T.float(1).sub(T.smoothstep(0.4, 4.5, g.e)).mul(patchy), T.float(0));
        colour = T.mix(colour, colour.mul(T.vec3(0.78, 0.77, 0.74)), wear);
        rough = rough.add(wear.mul(0.18));
      }
      if (info.foam) {
        const ext = hi.sub(lo);
        const wallHi = T.select(kind.y.lessThan(0), T.float(0), T.float(1));
        // the thin direction and the place across the thickness (0 at the back)
        const radial = T.normalize(T.vec3(local.x, 0, local.z).add(1e-6));
        const tubeLike = g.ring.and(ext.x.lessThan(ext.y));
        const thinBox = T.select(ext.x.lessThanEqual(T.min(ext.y, ext.z)), T.vec3(1, 0, 0), T.select(ext.y.lessThanEqual(ext.z), T.vec3(0, 1, 0), T.vec3(0, 0, 1)));
        const thin = T.select(tubeLike, radial, T.select(g.ring, T.vec3(0, 1, 0), thinBox));
        const qT = T.dot(g.q, T.select(g.ring, T.select(tubeLike, T.vec3(1, 0, 0), T.vec3(0, 1, 0)), thinBox));
        const loT = T.dot(lo, T.select(g.ring, T.select(tubeLike, T.vec3(1, 0, 0), T.vec3(0, 1, 0)), thinBox));
        const hiT = T.dot(hi, T.select(g.ring, T.select(tubeLike, T.vec3(1, 0, 0), T.vec3(0, 1, 0)), thinBox));
        const extT = hiT.sub(loT).max(1e-3);
        const across = T.select(tubeLike, hiT.sub(qT), T.mix(qT.sub(loT), hiT.sub(qT), wallHi)).div(extT);
        const nL = T.normalize(T.cross(T.dFdx(local), T.dFdy(local)));
        const cut = T.select(on, T.float(1).sub(T.smoothstep(0.3, 0.6, T.abs(T.dot(nL, thin)))), T.float(0));
        // the cut face: a speckle of cells about 0.7 mm across
        const cell = hash3(T, T.floor(local.div(0.7)));
        const cutColour = T.mix(T.vec3(0.035, 0.036, 0.04), T.vec3(0.12, 0.122, 0.13), cell.mul(cell));
        colour = T.mix(colour, cutColour, cut);
        const glue = cut.mul(T.float(1).sub(T.smoothstep(0.02, 0.045, across)));
        colour = T.mix(colour, T.vec3(0.34, 0.35, 0.36), glue);
        // joint tape on the inner skin: a tube lining's seam at the back, a sheet's edges
        const seamRing = T.abs(T.atan(local.x, local.z)).mul(g.q.x);
        // on a sheet's skin the distance to its edges is the second smallest bound distance
        const seam = T.select(tubeLike, seamRing, T.select(g.ring, T.float(1e6), g.e));
        const tape = T.float(1).sub(cut).mul(T.step(0.5, across)).mul(T.float(1).sub(T.smoothstep(24, 25.5, seam)));
        colour = T.mix(colour, T.vec3(0.075, 0.076, 0.082), tape);
        rough = T.mix(T.mix(T.mix(rough, T.float(0.95), cut), T.float(0.38), glue), T.float(0.5), tape);
      }
    }
    m.colorNode = colour;
    m.roughnessNode = rough.clamp(0.03, 1);
    if (normal) m.normalNode = normal;
    return m;
  }

  function convert(src, mesh) {
    if (!src || !src.isMeshStandardMaterial || !src.userData || !src.userData.preset || !G()) return null;
    const M = Wiring.cabinet3dMaterials;
    const info = Object.assign({ name: src.userData.preset }, M && M.presetInfo ? M.presetInfo(src.userData.preset) : {});
    const shaped = !!(mesh && mesh.geometry && mesh.geometry.getAttribute && mesh.geometry.getAttribute('aPrimKind'));
    if (!cache.has(src)) cache.set(src, {});
    const slot = cache.get(src);
    const key = shaped ? 'shaped' : 'plain';
    if (!slot[key]) slot[key] = build(src, info, shaped);
    return slot[key];
  }

  return { convert };
})();
