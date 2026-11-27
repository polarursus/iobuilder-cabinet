window.Wiring = window.Wiring || {};

// The site of the rendered view on WebGPU: the same scenery code as WebGL (scenery-geom.js from
// the shared sources, cabinet3d-site-sources.js), with the four site materials that are GLSL in
// WebGL rebuilt in TSL from what their modules leave in material.userData.gpu (same constants):
//   tree-lod    scenery-trees.js: near and far meshes of a tree split by its distance from the
//               camera in the vertex stage, tree by tree (its place as a per-instance attribute)
//   grass-wind  scenery-grass.js: the blades bend with the wind, in gusts that travel over the
//               ground (the instance's axes and place as per-instance attributes)
//   lamp-head   osm-build.js: the lamp housings glow in their instance colour by night
//   glow-points osm-build.js: the soft glow of each lamp, sized in world units; WebGPU draws
//               points one pixel wide, so they become instanced camera-facing sprites
// Everything else of the site is preset or plain materials, converted as the unit's are.
//   build(S, frame) -> promise of the scenery (scenery-geom.js) with sprites in place of points
//   convert(mesh) -> a node material for a mesh whose material is marked, else null
//   frame(scenery) once per frame: the sprites follow their points' visibility
Wiring.cabinet3dWebgpuSite = (function () {
  'use strict';

  const G = () => window.THREE_GPU;
  const made = new Map();
  const sprites = new WeakMap();

  // a geometry sharing the source's attributes, with per-instance attributes of its own
  function withInstances(mesh, attrs) {
    const src = mesh.geometry;
    const g = new THREE.BufferGeometry();
    g.setIndex(src.index);
    Object.keys(src.attributes).forEach((k) => g.setAttribute(k, src.attributes[k]));
    g.groups = src.groups;
    g.boundingBox = src.boundingBox;
    g.boundingSphere = src.boundingSphere;
    Object.keys(attrs).forEach((k) => g.setAttribute(k, attrs[k]));
    mesh.geometry = g;
  }

  function instanceColumns(mesh) {
    const n = mesh.count;
    const m = mesh.instanceMatrix.array;
    return { n, at: (i, k) => m[16 * i + k] };
  }

  function copyBase(src, m) {
    ['color', 'roughness', 'metalness', 'side', 'vertexColors', 'transparent', 'opacity', 'depthWrite', 'envMapIntensity']
      .forEach((k) => { if (src[k] !== undefined) m[k] = src[k] && src[k].clone ? src[k].clone() : src[k]; });
    m.name = `webgpu:${src.userData.gpu.kind}`;
    return m;
  }

  function treeMaterial(src, g) {
    const { WGPU, TSL: T } = G();
    const m = copyBase(src, new WGPU.MeshStandardNodeMaterial());
    const cam = T.uniform(g.lod.cam.value);
    const split = T.uniform(g.lod.split.value).onRenderUpdate(() => g.lod.split.value);
    const d = T.distance(T.attribute('treeAt', 'vec2'), cam.xz);
    m.positionNode = T.select(g.near ? d.greaterThan(split) : d.lessThanEqual(split), T.vec3(0), T.positionLocal);
    return m;
  }

  function grassMaterial(src, g) {
    const { WGPU, TSL: T } = G();
    const m = copyBase(src, new WGPU.MeshStandardNodeMaterial());
    const dir = T.uniform(g.wind.dir.value);
    const strength = T.uniform(0).onRenderUpdate(() => g.wind.strength.value);
    const time = T.uniform(0).onRenderUpdate(() => g.wind.time.value);
    const gx = T.attribute('grassX', 'vec4');
    const gz = T.attribute('grassZ', 'vec3');
    const wp = T.attribute('grassAt', 'vec2').mul(0.001);
    const lx = T.normalize(gx.xz);
    const lz = T.normalize(gz.xz);
    const gust = T.sin(T.dot(wp, dir).mul(0.35).sub(time.mul(1.9))).mul(T.sin(T.dot(wp, T.vec2(dir.y.negate(), dir.x)).mul(0.21).add(time.mul(0.7)))).mul(0.45).add(0.55);
    const py = T.positionGeometry.y;
    const bend = strength.mul(gust).mul(py).mul(py).div(0.09)
      .add(T.sin(time.mul(3.1).add(wp.x.mul(1.7)).add(wp.y.mul(2.3))).mul(0.03).mul(py).div(0.3));
    // the bend in the blade's own frame, then through the instance's axes
    const dl = T.vec3(T.dot(dir, lx).mul(bend), bend.mul(bend).mul(-0.3).div(T.max(py, 0.01)).mul(py), T.dot(dir, lz).mul(bend));
    const disp = gx.xyz.mul(dl.x).add(T.vec3(0, gx.w, 0).mul(dl.y)).add(gz.mul(dl.z));
    m.positionNode = T.positionLocal.add(disp);
    return m;
  }

  function lampMaterial(src, g) {
    const { WGPU, TSL: T } = G();
    const m = copyBase(src, new WGPU.MeshStandardNodeMaterial());
    const level = T.uniform(0).onRenderUpdate(() => 0.15 + 6 * g.glow.value);
    m.emissiveNode = T.instanceColor.mul(level);
    return m;
  }

  function convert(mesh) {
    const src = mesh.material;
    const g = src && src.userData && src.userData.gpu;
    if (!g || !mesh.isInstancedMesh) return null;
    if (g.kind === 'tree-lod' && !mesh.userData.gpuInstances) {
      const c = instanceColumns(mesh);
      const at = new Float32Array(c.n * 2);
      for (let i = 0; i < c.n; i++) at.set([c.at(i, 12), c.at(i, 14)], 2 * i);
      withInstances(mesh, { treeAt: new THREE.InstancedBufferAttribute(at, 2) });
      mesh.userData.gpuInstances = true;
    }
    if (g.kind === 'grass-wind' && !mesh.userData.gpuInstances) {
      const c = instanceColumns(mesh);
      const x = new Float32Array(c.n * 4);
      const z = new Float32Array(c.n * 3);
      const at = new Float32Array(c.n * 2);
      for (let i = 0; i < c.n; i++) {
        x.set([c.at(i, 0), c.at(i, 1), c.at(i, 2), c.at(i, 5)], 4 * i);
        z.set([c.at(i, 8), c.at(i, 9), c.at(i, 10)], 3 * i);
        at.set([c.at(i, 12), c.at(i, 14)], 2 * i);
      }
      withInstances(mesh, {
        grassX: new THREE.InstancedBufferAttribute(x, 4),
        grassZ: new THREE.InstancedBufferAttribute(z, 3),
        grassAt: new THREE.InstancedBufferAttribute(at, 2)
      });
      mesh.userData.gpuInstances = true;
    }
    if (!made.has(src)) {
      const build = { 'tree-lod': treeMaterial, 'grass-wind': grassMaterial, 'lamp-head': lampMaterial }[g.kind];
      made.set(src, build ? build(src, g) : null);
    }
    return made.get(src);
  }

  // the lamps' glow points as instanced sprites, sized in drawing-buffer pixels as in WebGL
  function glowSprite(points) {
    const { WGPU, TSL: T } = G();
    const g = points.material.userData.gpu;
    const geo = points.geometry;
    const n = geo.attributes.position.count;
    const inst = (name, size) => T.instancedBufferAttribute(new THREE.InstancedBufferAttribute(geo.attributes[name].array, size));
    const m = new WGPU.PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false });
    m.positionNode = inst('position', 3);
    const scale = T.uniform(500).onRenderUpdate(({ renderer, camera }) => {
      const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
      return h / (2 * Math.tan(((camera.fov || 50) * Math.PI) / 360));
    });
    m.sizeNode = T.clamp(inst('size', 1).mul(scale).div(T.positionView.z.negate()), 2, 96).div(T.screenDPR);
    const glow = T.uniform(0).onRenderUpdate(() => g.uniforms.glow.value);
    const d = T.uv().mul(2).sub(1);
    const r = T.dot(d, d);
    const a = T.select(r.greaterThan(1), T.float(0), T.exp(r.mul(-5)).mul(1.4).add(T.exp(r.mul(-40)).mul(6)));
    m.colorNode = T.vec4(inst('color', 3).mul(a).mul(glow), 1);
    const sprite = new THREE.Sprite(m);
    sprite.count = n;
    sprite.frustumCulled = false;
    sprite.raycast = () => {};
    sprite.name = 'lamp-glow';
    return sprite;
  }

  function build(S, frame) {
    return Wiring.cabinet3dSiteSources.load(S).then((src) => {
      const scenery = Wiring.sceneryGeom.build(S, S.north, src.osmRaw, { terrain: src.terrain, aircraft: src.aircraft, ortho: src.ortho, buildings: src.buildings });
      // the photo's pixel copies served the build (paint check, roof colours)
      if (src.ortho) src.ortho.release();
      scenery.group.applyMatrix4(frame);
      const pairs = [];
      scenery.group.traverse((o) => {
        if (o.isPoints && o.material && o.material.userData.gpu && o.material.userData.gpu.kind === 'glow-points') pairs.push(o);
      });
      const list = pairs.map((p) => {
        const s = glowSprite(p);
        p.parent.add(s);
        p.parent.remove(p);
        return { points: p, sprite: s };
      });
      sprites.set(scenery, list);
      return { scenery, aircraft: src.aircraft };
    });
  }

  function frame(scenery) {
    (sprites.get(scenery) || []).forEach((x) => { x.sprite.visible = x.points.visible; });
  }

  return { build, convert, frame };
})();
