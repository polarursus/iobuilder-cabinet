window.Wiring = window.Wiring || {};

// Generic trees of the rendered view from OpenStreetMap features (osm-site.js, plan mm): single
// trees, tree rows (one every rowSpacing m) and woods, forests and scrub (scattered at one tree
// per woodArea m2 on a jittered grid, up to max trees). Two levels of detail split at NEAR from
// the camera, tree by tree: near, a trunk and three lumpy crowns (or stacked cones for needle
// trees), instanced in square tiles of TILE mm that show only within reach and cast shadows;
// far, one low crown, all trees in one instanced mesh per kind.
//   build(features, rules, height(x, z) mm) -> { group, update(camera) }
Wiring.sceneryTrees = (function () {
  'use strict';

  const MM = 1000;
  const TILE = 200 * MM;
  const NEAR = 260 * MM;

  let seed = 1;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Unit-high tree geometries with vertex colours (trunk brown, crown greens darker below). A
  // crown is a sphere pushed in and out by a smooth pattern, with radial (soft) normals.
  function lumpy(geo, amount) {
    const p = geo.attributes.position;
    const nrm = new Float32Array(p.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const u = v.clone().normalize();
      nrm.set([u.x, u.y, u.z], i * 3);
      const k = 1 + amount * (Math.sin(u.x * 7.1 + u.y * 3.3) * Math.cos(u.z * 6.7 - u.y * 2.9));
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    return geo;
  }
  function paint(geo, a, b) {
    const p = geo.attributes.position;
    const c = new Float32Array(p.count * 3);
    const ca = new THREE.Color(a);
    const cb = new THREE.Color(b);
    const t = new THREE.Color();
    geo.computeBoundingBox();
    const y0 = geo.boundingBox.min.y;
    const y1 = geo.boundingBox.max.y;
    for (let i = 0; i < p.count; i++) {
      t.copy(ca).lerp(cb, (p.getY(i) - y0) / ((y1 - y0) || 1));
      c.set([t.r, t.g, t.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return geo;
  }
  function merged(parts) {
    const list = parts.map((g) => (g.index ? g.toNonIndexed() : g));
    list.forEach((g) => g.deleteAttribute('uv'));
    const out = THREE.BufferGeometryUtils ? THREE.BufferGeometryUtils.mergeGeometries(list) : null;
    if (out) return out;
    const g = new THREE.BufferGeometry();
    ['position', 'normal', 'color'].forEach((k) => {
      const arr = [];
      list.forEach((x) => arr.push(...x.attributes[k].array));
      g.setAttribute(k, new THREE.Float32BufferAttribute(arr, 3));
    });
    return g;
  }
  const at = (g, x, y, z) => {
    g.translate(x, y, z);
    return g;
  };
  function geometries() {
    const trunk = () => paint(at(new THREE.CylinderGeometry(0.025, 0.04, 0.5, 6), 0, 0.25, 0), '#4a3a2a', '#5b4734');
    const crown = (r, x, y, z, detail) => paint(at(lumpy(new THREE.IcosahedronGeometry(r, detail), 0.14), x, y, z), '#2c4a1c', '#5f8a37');
    const broadNear = merged([trunk(), crown(0.3, 0, 0.64, 0, 1), crown(0.22, 0.13, 0.76, 0.05, 1), crown(0.2, -0.11, 0.72, -0.09, 1)]);
    const broadFar = merged([crown(0.34, 0, 0.66, 0, 0)]);
    const cone = (r, h, y) => paint(at(new THREE.ConeGeometry(r, h, 8), 0, y, 0), '#1f3a1e', '#3d6a33');
    const needleNear = merged([trunk(), cone(0.26, 0.45, 0.42), cone(0.21, 0.4, 0.62), cone(0.14, 0.32, 0.84)]);
    const needleFar = merged([paint(at(new THREE.ConeGeometry(0.26, 0.85, 5), 0, 0.55, 0), '#1f3a1e', '#3d6a33')]);
    return { broad: [broadNear, broadFar], needle: [needleNear, needleFar] };
  }

  function collect(features, rules) {
    const r = Object.assign({ rowSpacing: 8, woodArea: 45, scrubArea: 12, max: 30000, height: [9, 19] }, rules || {});
    const S = Wiring.osmSite;
    const trees = [];
    const height = (tags) => (parseFloat(tags.height) || r.height[0] + rnd() * (r.height[1] - r.height[0])) * MM;
    const needle = (tags) => tags.leaf_type === 'needleleaved';
    features.nodes.forEach((n) => {
      if (n.tags.natural === 'tree') trees.push({ at: n.at, h: height(n.tags), needle: needle(n.tags) });
    });
    features.lines.forEach((l) => {
      if (l.tags.natural !== 'tree_row') return;
      for (let i = 1; i < l.points.length; i++) {
        const [ax, az] = l.points[i - 1];
        const dx = l.points[i][0] - ax;
        const dz = l.points[i][1] - az;
        const len = Math.hypot(dx, dz);
        for (let s = 0; s < len; s += r.rowSpacing * MM) trees.push({ at: [ax + (dx * s) / len, az + (dz * s) / len], h: height(l.tags), needle: needle(l.tags) });
      }
    });
    features.areas.forEach((a) => {
      const t = a.tags;
      const scrub = t.natural === 'scrub';
      if (!(t.landuse === 'forest' || t.natural === 'wood' || scrub)) return;
      const step = Math.sqrt((scrub ? r.scrubArea : r.woodArea) * 1e6);
      const b = S.bounds(a.rings[0]);
      for (let x = b[0]; x < b[2]; x += step) {
        for (let z = b[1]; z < b[3]; z += step) {
          if (trees.length >= r.max) return;
          const p = [x + rnd() * step, z + rnd() * step];
          if (!S.inArea(p, a)) continue;
          trees.push({ at: p, h: scrub ? (2 + rnd() * 3) * MM : height(t), needle: t.leaf_type === 'needleleaved' || (t.leaf_type === 'mixed' && rnd() < 0.4) });
        }
      }
    });
    return trees;
  }

  // Instances nearer than split to the camera (or farther, for the far level) are folded to a
  // point in the vertex shader, so the two levels meet tree by tree, not tile by tile.
  function lodMaterial(near, lod) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.lodCam = lod.cam;
      shader.uniforms.lodSplit = lod.split;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec3 lodCam;\nuniform float lodSplit;')
        .replace('#include <begin_vertex>', [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          '\tfloat lodD = distance( instanceMatrix[ 3 ].xz, lodCam.xz );',
          near ? '\tif ( lodD > lodSplit ) transformed = vec3( 0.0 );' : '\tif ( lodD <= lodSplit ) transformed = vec3( 0.0 );',
          '#endif'
        ].join('\n'));
    };
    m.customProgramCacheKey = () => (near ? 'tree-near' : 'tree-far');
    // the same switch for the WebGPU renderer (cabinet3d-webgpu-site.js)
    m.userData.gpu = { kind: 'tree-lod', near, lod };
    return m;
  }

  function build(features, rules, height) {
    const H = height || (() => 0);
    seed = 1;
    const group = new THREE.Group();
    group.name = 'trees';
    const geo = geometries();
    const lod = { cam: { value: new THREE.Vector3() }, split: { value: NEAR } };
    const nearMat = lodMaterial(true, lod);
    const farMat = lodMaterial(false, lod);
    const trees = collect(features, rules);
    const mx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    const instanced = (list, g, mat) => {
      const m = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach((t, k) => {
        const w = t.h * (0.85 + 0.3 * ((t.k * 0.618) % 1));
        q.setFromAxisAngle(up, (t.k * 2.39996) % (2 * Math.PI));
        mx.compose(new THREE.Vector3(t.at[0], H(t.at[0], t.at[1]) - 100, t.at[1]), q, new THREE.Vector3(w, t.h, w));
        m.setMatrixAt(k, mx);
        m.setColorAt(k, c.setHSL(0.27 + 0.05 * ((t.k * 0.37) % 1), 0.35, 0.85 + 0.25 * ((t.k * 0.71) % 1)));
      });
      m.computeBoundingSphere();
      m.receiveShadow = true;
      m.raycast = () => {};
      group.add(m);
      return m;
    };
    trees.forEach((t, k) => { t.k = k; });
    // far level: one mesh per kind for every tree
    const far = ['broad', 'needle'].map((kind) => trees.filter((t) => (kind === 'needle') === !!t.needle))
      .map((list, i) => (list.length ? instanced(list, geo[i ? 'needle' : 'broad'][1], farMat) : null)).filter(Boolean);
    // near level: tiles, shown while the camera is within reach of them; they cast shadows
    const tiles = new Map();
    trees.forEach((t) => {
      const key = `${Math.floor(t.at[0] / TILE)},${Math.floor(t.at[1] / TILE)}`;
      if (!tiles.has(key)) tiles.set(key, []);
      tiles.get(key).push(t);
    });
    const list = [];
    tiles.forEach((mine, key) => {
      const [i, j] = key.split(',').map(Number);
      const tile = { centre: new THREE.Vector3((i + 0.5) * TILE, 0, (j + 0.5) * TILE), meshes: [] };
      ['broad', 'needle'].forEach((kind) => {
        const part = mine.filter((t) => (kind === 'needle') === !!t.needle);
        if (!part.length) return;
        const m = instanced(part, geo[kind][0], nearMat);
        m.castShadow = true;
        m.visible = false;
        tile.meshes.push(m);
      });
      list.push(tile);
    });
    const local = new THREE.Vector3();
    const inv = new THREE.Matrix4();
    function update(camera) {
      group.updateMatrixWorld();
      inv.copy(group.matrixWorld).invert();
      local.copy(camera.position).applyMatrix4(inv);
      lod.cam.value.copy(local);
      far.forEach((m) => { m.visible = true; });
      list.forEach((t) => {
        const d = Math.hypot(t.centre.x - local.x, t.centre.z - local.z) - TILE * 0.71;
        t.meshes.forEach((m) => { m.visible = d < NEAR; });
      });
    }
    return { group, update, count: () => trees.length };
  }

  return { build };
})();
