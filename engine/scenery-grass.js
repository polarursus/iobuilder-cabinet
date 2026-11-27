window.Wiring = window.Wiring || {};

// Grass blades of the rendered view on the grass areas within a radius of the site: clumps of
// blades instanced in square tiles of TILE mm, built when the camera first comes near a tile.
// Full density within FULL of the camera, thinning out to nothing at FADE (the textured grass
// ground carries on beyond). The blades lean and sway with the wind (vertex shader: lean grows
// with the square of the height, gusts travel across the field); still under reduced motion.
//   build(areas, rules, height(x, z) mm, photo) -> { group, update(camera), setWind(dirPlan [x, z],
//     speed m/s), tick(t), animated() }
// With the site's orthophoto (photo: (x, z) plan mm -> [r, g, b] sRGB 0..255, or null) the blades
// take the colour the photo shows where they stand (read on a PHOTO_GRID of each tile while the
// site is built), so they match the ground and the season of the photo, and grow only where the
// photo looks like vegetation, green or dry ((r + g) / 2 - b at least PLANT): a grey or bare patch
// the map calls grass stays bare. The dryness then leaves them alone.
Wiring.sceneryGrass = (function () {
  'use strict';

  const MM = 1000;
  const TILE = 12 * MM;
  const FULL = 22 * MM;
  const FADE = 55 * MM;
  const PHOTO_GRID = 4;
  const PLANT = 12;
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

  // One clump: blades of three segments and a tip, metres scaled to mm by the instance matrix.
  function clump() {
    const pos = [];
    const nrm = [];
    const col = [];
    const idx = [];
    const base = new THREE.Color('#3f5a22');
    const tip = new THREE.Color('#9aa75a');
    const c = new THREE.Color();
    const BLADES = 6;
    for (let b = 0; b < BLADES; b++) {
      const a = (b / BLADES) * Math.PI * 2 + b * 0.7;
      const r = 0.03 + 0.07 * ((b * 0.618) % 1);
      const ox = Math.cos(a) * r;
      const oz = Math.sin(a) * r;
      const h = 0.16 + 0.16 * ((b * 0.37) % 1);
      const w = 0.006;
      const yaw = a + 1.3;
      const tx = Math.cos(yaw) * w;
      const tz = Math.sin(yaw) * w;
      const lean = 0.25 * h;
      const first = pos.length / 3;
      [0, 0.4, 0.75].forEach((f) => {
        const k = 1 - f * 0.6;
        const lx = ox + Math.cos(a) * lean * f * f;
        const lz = oz + Math.sin(a) * lean * f * f;
        pos.push(lx - tx * k, h * f, lz - tz * k, lx + tx * k, h * f, lz + tz * k);
        c.copy(base).lerp(tip, f);
        col.push(c.r, c.g, c.b, c.r, c.g, c.b);
        nrm.push(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4, Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4);
      });
      pos.push(ox + Math.cos(a) * lean, h, oz + Math.sin(a) * lean);
      col.push(tip.r, tip.g, tip.b);
      nrm.push(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4);
      for (let s = 0; s < 2; s++) {
        const i = first + s * 2;
        idx.push(i, i + 1, i + 3, i, i + 3, i + 2);
      }
      idx.push(first + 4, first + 5, first + 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm.map((v, i, a) => {
      const k = i - (i % 3);
      return v / Math.hypot(a[k], a[k + 1], a[k + 2]);
    }), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  }

  function build(areas, rules, height, photo) {
    const H = height || (() => 0);
    const r = Object.assign({ radius: 400, density: 9 }, rules || {});
    const S = Wiring.osmSite;
    const group = new THREE.Group();
    group.name = 'grass';
    const wind = { dir: { value: new THREE.Vector2(1, 0) }, strength: { value: 0.2 }, time: { value: 0 } };
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { windDir: wind.dir, windStrength: wind.strength, windTime: wind.time });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec2 windDir;\nuniform float windStrength, windTime;')
        .replace('#include <begin_vertex>', [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          '\tvec2 wp = instanceMatrix[ 3 ].xz * 0.001;',
          '\tvec2 lx = normalize( instanceMatrix[ 0 ].xz );',
          '\tvec2 lz = normalize( instanceMatrix[ 2 ].xz );',
          '\tfloat gust = 0.55 + 0.45 * sin( dot( wp, windDir ) * 0.35 - windTime * 1.9 ) * sin( dot( wp, vec2( -windDir.y, windDir.x ) ) * 0.21 + windTime * 0.7 );',
          '\tfloat bend = windStrength * gust * position.y * position.y / 0.09;',
          '\tbend += 0.03 * sin( windTime * 3.1 + wp.x * 1.7 + wp.y * 2.3 ) * position.y / 0.3;',
          '\ttransformed.x += dot( windDir, lx ) * bend;',
          '\ttransformed.z += dot( windDir, lz ) * bend;',
          '\ttransformed.y -= 0.3 * bend * bend / max( position.y, 0.01 ) * position.y;',
          '#endif'
        ].join('\n'));
    };
    // the same sway for the WebGPU renderer (cabinet3d-webgpu-site.js)
    material.userData.gpu = { kind: 'grass-wind', wind };
    const geo = clump();
    // tiles over the grass areas near the site
    const R = r.radius * MM;
    const tiles = new Map();
    areas.forEach((a) => {
      const b = S.bounds(a.rings[0]);
      for (let x = Math.floor(Math.max(b[0], -R) / TILE) * TILE; x < Math.min(b[2], R); x += TILE) {
        for (let z = Math.floor(Math.max(b[1], -R) / TILE) * TILE; z < Math.min(b[3], R); z += TILE) {
          const key = `${x},${z}`;
          if (tiles.has(key) || Math.hypot(x + TILE / 2, z + TILE / 2) > R) continue;
          const corners = [[x, z], [x + TILE, z], [x, z + TILE], [x + TILE, z + TILE], [x + TILE / 2, z + TILE / 2]];
          if (corners.some((p) => S.inArea(p, a))) tiles.set(key, { x, z, areas: [a], mesh: null, world: new THREE.Vector3() });
          else continue;
        }
      }
    });
    // the other grass areas a tile touches, so blades fill across shared edges
    tiles.forEach((t) => {
      areas.forEach((a) => {
        if (t.areas.includes(a)) return;
        const b = S.bounds(a.rings[0]);
        if (b[0] < t.x + TILE && b[2] > t.x && b[1] < t.z + TILE && b[3] > t.z) t.areas.push(a);
      });
    });
    const list = [...tiles.values()];
    // the photo's colour over each tile, as a factor on the blades' own average colour
    const own = new THREE.Color('#3f5a22').lerp(new THREE.Color('#9aa75a'), 0.4);
    if (photo) {
      list.forEach((t) => {
        const g = new Float32Array(PHOTO_GRID * PHOTO_GRID * 3).fill(-1);
        for (let j = 0; j < PHOTO_GRID; j++) {
          for (let i = 0; i < PHOTO_GRID; i++) {
            const c = photo(t.x + ((i + 0.5) * TILE) / PHOTO_GRID, t.z + ((j + 0.5) * TILE) / PHOTO_GRID);
            if (!c) continue;
            if ((c[0] + c[1]) / 2 - c[2] < PLANT) {
              g.fill(-2, 3 * (j * PHOTO_GRID + i), 3 * (j * PHOTO_GRID + i) + 3);
              continue;
            }
            [own.r, own.g, own.b].forEach((o, k) => { g[3 * (j * PHOTO_GRID + i) + k] = Math.max(0.2, Math.min(4, lin(c[k] / 255) / o)); });
          }
        }
        t.photo = g;
      });
    }
    let seed = 7;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    function fill(t) {
      const n = Math.round((TILE / MM) * (TILE / MM) * r.density);
      const mats = [];
      const mx = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < n; i++) {
        const p = [t.x + rnd() * TILE, t.z + rnd() * TILE];
        if (!t.areas.some((a) => S.inArea(p, a))) continue;
        if (t.photo) {
          const cell = 3 * (Math.min(PHOTO_GRID - 1, Math.floor(((p[1] - t.z) / TILE) * PHOTO_GRID)) * PHOTO_GRID + Math.min(PHOTO_GRID - 1, Math.floor(((p[0] - t.x) / TILE) * PHOTO_GRID)));
          if (t.photo[cell] === -2) continue;
        }
        const s = (0.7 + 0.6 * rnd()) * MM;
        q.setFromAxisAngle(up, rnd() * Math.PI * 2);
        mats.push(mx.compose(new THREE.Vector3(p[0], H(p[0], p[1]) - 60, p[1]), q, new THREE.Vector3(s, s * (0.8 + 0.5 * rnd()), s)).clone());
      }
      const m = new THREE.InstancedMesh(geo, material, Math.max(1, mats.length));
      const c = new THREE.Color();
      mats.forEach((x, i) => {
        m.setMatrixAt(i, x);
        const gi = t.photo ? Math.min(PHOTO_GRID - 1, Math.floor(((x.elements[12] - t.x) / TILE) * PHOTO_GRID)) : 0;
        const gj = t.photo ? Math.min(PHOTO_GRID - 1, Math.floor(((x.elements[14] - t.z) / TILE) * PHOTO_GRID)) : 0;
        const k = 3 * (gj * PHOTO_GRID + gi);
        if (t.photo && t.photo[k] >= 0) {
          const v = 0.85 + 0.3 * rnd();
          c.setRGB(t.photo[k] * v, t.photo[k + 1] * v, t.photo[k + 2] * v);
        } else c.setHSL(0.2 + 0.06 * rnd(), 0.3, 0.8 + 0.35 * rnd());
        m.setColorAt(i, c);
      });
      m.count = mats.length;
      m.userData.full = mats.length;
      m.computeBoundingSphere();
      m.receiveShadow = true;
      m.raycast = () => {};
      group.add(m);
      t.mesh = m;
    }
    function update(camera) {
      group.updateMatrixWorld();
      list.forEach((t) => {
        t.world.set(t.x + TILE / 2, H(t.x + TILE / 2, t.z + TILE / 2), t.z + TILE / 2).applyMatrix4(group.matrixWorld);
        const d = Math.max(0, t.world.distanceTo(camera.position) - TILE * 0.7);
        if (d > FADE) {
          if (t.mesh) t.mesh.visible = false;
          return;
        }
        if (!t.mesh) fill(t);
        const k = d < FULL ? 1 : Math.pow(1 - (d - FULL) / (FADE - FULL), 2);
        t.mesh.visible = k > 0.01;
        t.mesh.count = Math.max(1, Math.floor(t.mesh.userData.full * k));
      });
    }
    return {
      group,
      update,
      tiles: () => list.length,
      animated: () => wind.strength.value > 0.001 && list.some((t) => t.mesh && t.mesh.visible),
      setWind: (dir, speed) => {
        const l = Math.hypot(dir[0], dir[1]) || 1;
        wind.dir.value.set(dir[0] / l, dir[1] / l);
        wind.strength.value = Math.min(0.12, 0.012 * speed);
      },
      tick: (t) => { wind.time.value = t; },
      // dryness 0..1: the blades' green turns to straw
      setDryness: (d) => {
        const k = photo ? 0 : Math.max(0, Math.min(1, d));
        material.color.setRGB(1 + 0.45 * k, 1 + 0.12 * k, 1 - 0.2 * k);
      }
    };
  }

  return { build };
})();
