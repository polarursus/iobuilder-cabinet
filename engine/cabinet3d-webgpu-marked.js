window.Wiring = window.Wiring || {};

// Objects of the unit's view that WebGL draws with GLSL or sized points, rebuilt for the WebGPU
// renderer from what their modules leave in material.userData.gpu:
//   cap-foam   cabinet3d-cut.js: the section cap of a closed-cell foam shows its cells (2D
//              Voronoi about 0.7 mm across from the world position, on the cap's own plane); the
//              stencil settings of the cap stay as they are
//   px-points  cabinet3d-sim-flow.js: points a few pixels wide (the flow particles' heads), as
//              instanced sprites reading the same arrays, which follow their updates
//   material(source) -> a node material for a marked material, else null
//   points(object) -> the sprite drawn in place of marked points (made once); sync() each frame
Wiring.cabinet3dWebgpuMarked = (function () {
  'use strict';

  const G = () => window.THREE_GPU;
  const made = new Map();
  const live = new Set();
  const STENCIL = ['stencilWrite', 'stencilRef', 'stencilFunc', 'stencilFail', 'stencilZFail', 'stencilZPass', 'stencilWriteMask', 'stencilFuncMask'];

  function capFoam(src) {
    const { WGPU, TSL: T } = G();
    const m = new WGPU.MeshBasicNodeMaterial();
    ['color', 'side', 'transparent', 'opacity', 'depthWrite', 'depthTest', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits'].concat(STENCIL)
      .forEach((k) => { if (src[k] !== undefined) m[k] = src[k] && src[k].clone ? src[k].clone() : src[k]; });
    m.name = 'webgpu:cap-foam';
    const hash = (p) => T.fract(T.sin(T.dot(p, T.vec2(127.1, 311.7))).mul(43758.5453));
    const pw = T.positionWorld;
    const an = T.abs(T.normalize(T.cross(T.dFdx(pw), T.dFdy(pw))));
    const p = T.select(an.x.greaterThan(0.5), pw.yz, T.select(an.y.greaterThan(0.5), pw.xz, pw.xy)).div(0.7);
    const i = T.floor(p);
    const f = T.fract(p);
    let d1 = T.float(8);
    let d2 = T.float(8);
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        const g = T.vec2(x, y);
        const ig = i.add(g);
        const d = T.length(g.add(T.vec2(hash(ig), hash(ig.add(17)))).sub(f));
        d2 = T.min(d2, T.max(d1, d));
        d1 = T.min(d1, d);
      }
    }
    m.colorNode = T.mix(T.vec3(0.04), T.vec3(0.16), T.float(1).sub(T.smoothstep(0, 0.18, d2.sub(d1))));
    return m;
  }

  function material(src) {
    const g = src && src.userData && src.userData.gpu;
    if (!g || g.kind !== 'cap-foam') return null;
    if (!made.has(src)) made.set(src, capFoam(src));
    return made.get(src);
  }

  // sprites sized in pixels like WebGL points, from the points' own arrays
  function points(o) {
    if (o.userData.gpuSprite) return o.userData.gpuSprite;
    const { WGPU, TSL: T } = G();
    const geo = o.geometry;
    const src = o.material;
    const attrs = ['position', 'color'].filter((k) => geo.attributes[k]).map((k) => {
      const a = geo.attributes[k];
      return { name: k, from: a, to: new THREE.InstancedBufferAttribute(a.array, a.itemSize), version: -1 };
    });
    const node = (k) => T.instancedBufferAttribute(attrs.find((a) => a.name === k).to);
    const m = new WGPU.PointsNodeMaterial({ size: src.size, sizeAttenuation: !!src.sizeAttenuation, transparent: src.transparent, opacity: src.opacity, depthWrite: src.depthWrite, toneMapped: src.toneMapped });
    m.positionNode = node('position');
    if (src.vertexColors && geo.attributes.color) m.colorNode = node('color');
    else m.color.copy(src.color);
    const sprite = new THREE.Sprite(m);
    sprite.count = geo.attributes.position.count;
    sprite.frustumCulled = false;
    sprite.raycast = () => {};
    sprite.renderOrder = o.renderOrder;
    sprite.position.copy(o.position);
    sprite.quaternion.copy(o.quaternion);
    sprite.scale.copy(o.scale);
    sprite.name = `${o.name || 'points'}-sprites`;
    sprite.userData.gpuPoints = { points: o, attrs };
    o.userData.gpuSprite = sprite;
    live.add(sprite);
    return sprite;
  }

  // the sprites follow their points: visibility and the arrays' updates
  function sync() {
    live.forEach((s) => {
      const { points: o, attrs } = s.userData.gpuPoints;
      if (!s.parent) {
        live.delete(s);
        return;
      }
      s.visible = o.visible;
      attrs.forEach((a) => {
        if (a.from.version !== a.version) {
          a.version = a.from.version;
          a.to.needsUpdate = true;
        }
      });
    });
  }

  return { material, points, sync };
})();
