window.Wiring = window.Wiring || {};

// Terrain of a project's rendered surroundings (tools/terrain-build.js output): three square grids
// of heights relative to the site point, in local east-north metres around it (the local tangent
// plane of osm-site.js), near (fine) to far (coarse). Display only.
//   load(url)          -> promise of the terrain, or null when the files are missing
//   terrain.height(E, N)        metres above the site point (the finest grid that covers it, 0
//                               beyond the far grid or where no source covers)
//   terrain.plan(north)         (x, z) mm in the site plan -> mm above the site ground
//   terrain.mesh(north, material(preset), rules) -> Group of the ground grids (paving near, the
//                               far preset beyond), each coarser grid a little lower under the finer
Wiring.siteTerrain = (function () {
  'use strict';

  function load(url) {
    const bin = url.replace(/\.json$/, '.bin');
    return Promise.all([fetch(url, { cache: 'no-cache' }), fetch(bin, { cache: 'no-cache' })])
      .then(([a, b]) => (a.ok && b.ok ? Promise.all([a.json(), b.arrayBuffer()]) : null))
      .then((r) => (r ? make(r[0], r[1]) : null), () => null);
  }

  function make(header, buffer) {
    const grids = ['near', 'mid', 'far'].filter((k) => header.grids[k]).map((k) => {
      const g = header.grids[k];
      return Object.assign({ name: k, v: new Int16Array(buffer, g.offset, g.n * g.n) }, g);
    });
    function sample(g, E, N) {
      const x = (E + g.half) / g.step;
      const y = (N + g.half) / g.step;
      const i = Math.floor(x);
      const j = Math.floor(y);
      if (i < 0 || j < 0 || i >= g.n - 1 || j >= g.n - 1) return null;
      const fx = x - i;
      const fy = y - j;
      const at = (a, b) => g.v[b * g.n + a];
      const q = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
      if (q.some((v) => v === g.nodata)) return null;
      return ((q[0] * (1 - fx) + q[1] * fx) * (1 - fy) + (q[2] * (1 - fx) + q[3] * fx) * fy) * g.scale;
    }
    function height(E, N) {
      for (const g of grids) {
        const v = sample(g, E, N);
        if (v !== null) return v;
      }
      return 0;
    }
    const axes = (north) => {
      const l = Math.hypot(north[0], north[1]) || 1;
      const n = [north[0] / l, north[1] / l];
      return { n, e: [-n[1], n[0]] };
    };
    function plan(north) {
      const { n, e } = axes(north);
      return (x, z) => 1000 * height((x * e[0] + z * e[1]) / 1000, (x * n[0] + z * n[1]) / 1000);
    }
    // Ground grids: step (m), half size (m), the finer grid it leaves out, depth under it (mm).
    function mesh(north, material, rules) {
      const r = Object.assign({ near: 'paving', mid: 'paving', far: 'field' }, rules || {});
      const { n, e } = axes(north);
      const group = new THREE.Group();
      group.name = 'terrain';
      // Each grid sits well under the mapped ground layers draped over it (their finer splitting
      // follows the heights more closely than the grid does), the coarser ones deeper.
      const all = [
        { step: 4, half: 320, hole: 0, drop: -200, preset: r.near },
        { step: 20, half: 2200, hole: 300, drop: -350, preset: r.mid },
        { step: 400, half: 30000, hole: 2000, drop: -800, preset: r.far }
      ];
      // only the horizon, around a ground drawn otherwise (rules.farOnly, rules.hole m)
      const patches = r.farOnly ? [Object.assign({}, all[2], { hole: r.hole || all[2].hole, drop: -300 })] : all;
      patches.forEach((p) => {
        const cells = Math.round((2 * p.half) / p.step);
        const pos = [];
        const idx = [];
        const id = (i, j) => j * (cells + 1) + i;
        for (let j = 0; j <= cells; j++) {
          for (let i = 0; i <= cells; i++) {
            const E = -p.half + i * p.step;
            const N = -p.half + j * p.step;
            const h = height(E, N) * 1000 + p.drop;
            pos.push((E * e[0] + N * n[0]) * 1000, h, (E * e[1] + N * n[1]) * 1000);
          }
        }
        for (let j = 0; j < cells; j++) {
          for (let i = 0; i < cells; i++) {
            const E0 = -p.half + i * p.step;
            const N0 = -p.half + j * p.step;
            if (p.hole && E0 >= -p.hole && E0 + p.step <= p.hole && N0 >= -p.hole && N0 + p.step <= p.hole) continue;
            idx.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1));
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        // (i, j + 1) runs north and (i + 1, j) east: turned so that the faces look up (+Y)
        if (n[1] * e[0] - n[0] * e[1] < 0) {
          const a = g.index.array;
          for (let k = 0; k < a.length; k += 3) [a[k + 1], a[k + 2]] = [a[k + 2], a[k + 1]];
        }
        g.computeVertexNormals();
        g.computeBoundingSphere();
        g.userData.open = true;
        const m = new THREE.Mesh(g, material(p.preset));
        m.receiveShadow = true;
        m.raycast = () => {};
        group.add(m);
      });
      return group;
    }
    return { header, height, plan, mesh };
  }

  return { load, fromBuffers: make };
})();
