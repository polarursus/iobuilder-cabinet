window.Wiring = window.Wiring || {};

// Aircraft model of the rendered view (tools/aircraft-to-glb.py output: metres, nose towards +X,
// Y up, origin on the ground under the nose gear): a near and a far GLB and their info JSON.
//   load({ near, far, info }) -> promise of { near: [part], far: [part], info } or null; a part is
//                     { geometry, material } with the node transforms baked into the geometry
//   instanced(model, matrices, nearRange mm) -> { group, update(camera) }: one aircraft per
//                     matrix (scene units), each drawn from the near parts within nearRange of the
//                     camera and from the far parts beyond
//   single(model)  -> Group of the near parts (the arriving aircraft)
Wiring.sceneryAircraftModel = (function () {
  'use strict';

  function parts(gltf) {
    const out = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      g.computeBoundingSphere();
      const m = o.material;
      // opaque and both sides drawn: a blended material writes no depth and shows through
      [].concat(m).forEach((x) => {
        x.side = THREE.DoubleSide;
        x.transparent = false;
        x.depthWrite = true;
        x.alphaTest = 0;
        x.opacity = 1;
        if (x.map) x.map.anisotropy = 8;
      });
      out.push({ geometry: g, material: m });
    });
    return out;
  }

  function load(spec) {
    if (!spec || !spec.near || !THREE.GLTFLoader) return Promise.resolve(null);
    const loader = new THREE.GLTFLoader();
    const glb = (url) => new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
    const json = spec.info ? fetch(spec.info, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null), () => null) : Promise.resolve(null);
    return Promise.all([glb(spec.near), spec.far ? glb(spec.far) : null, json]).then(([n, f, info]) => {
      const near = parts(n);
      return { near, far: f ? parts(f) : near, info };
    }, () => null);
  }

  function instanced(model, matrices, nearRange) {
    const group = new THREE.Group();
    group.name = 'aircraft';
    const make = (list) => list.map((p) => {
      const m = new THREE.InstancedMesh(p.geometry, p.material, Math.max(1, matrices.length));
      m.count = 0;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.raycast = () => {};
      group.add(m);
      return m;
    });
    const near = make(model.near);
    const far = make(model.far);
    const centres = matrices.map((mx) => new THREE.Vector3().setFromMatrixPosition(mx));
    const world = new THREE.Vector3();
    let last = '';
    function update(camera) {
      group.updateMatrixWorld();
      const isNear = centres.map((c) => world.copy(c).applyMatrix4(group.matrixWorld).distanceTo(camera.position) < nearRange);
      const key = isNear.map((b) => (b ? 1 : 0)).join('');
      if (key === last) return;
      last = key;
      let kn = 0;
      let kf = 0;
      matrices.forEach((mx, i) => {
        if (isNear[i]) {
          near.forEach((m) => m.setMatrixAt(kn, mx));
          kn++;
        } else {
          far.forEach((m) => m.setMatrixAt(kf, mx));
          kf++;
        }
      });
      near.forEach((m) => {
        m.count = kn;
        m.instanceMatrix.needsUpdate = true;
      });
      far.forEach((m) => {
        m.count = kf;
        m.instanceMatrix.needsUpdate = true;
      });
    }
    return { group, update };
  }

  function single(model) {
    const group = new THREE.Group();
    model.near.forEach((p) => {
      const m = new THREE.Mesh(p.geometry, p.material);
      m.castShadow = true;
      m.receiveShadow = true;
      m.raycast = () => {};
      group.add(m);
    });
    return group;
  }

  return { load, instanced, single };
})();
