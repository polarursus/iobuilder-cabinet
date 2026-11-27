window.Wiring = window.Wiring || {};

// Built things of an OpenStreetMap site (features from osm-site.js, plan mm): buildings extruded
// to their height (height, else levels x levelHeight, else a default by building type or a rule
// of the project), with walls textured by look (office, residential, industrial, hangar, tank;
// canvas textures with window bays and storeys, in the mapped building:colour or a tint of the
// look) and flat roofs (large halls: north-light rows and rooftop units; tanks: shallow domes); fences,
// walls, hedges, kerbs, guard rails and barriers along their lines; street furniture (signs,
// traffic signals, lift gates, gates, bollards, street cabinets); aviation ground lights, street
// lamps, masts and windsocks, whose lamps glow by night as soft points (they feed the bloom).
//   build(features, rules, material(preset, opts), height(x, z) mm, opts) -> { group, glow: Points,
//     setWeather({ lights }), setWind(dirPlan [x, z], speed m/s), roofs: { photo, total }, measured }
//   opts: { photo, measured }: measured = the buildings measured from a surface model by way id
//   (tools/building-heights.js, shapes as engine/building-roof.js): a measured building stands at
//   its measured height with its roof form (gable, dome, parts of a complex at their levels) in
//   place of the rule height; measured roofs get no invented rooftop units; an outline the
//   surface model shows empty keeps the rule.
//   solids(features, rules, height, measured) -> [{ id, name, ring, b, bottom, top, height,
//     roofAt(x, z) mm or null for a flat top }]
// With the site's orthophoto (photo: (x, z) plan mm -> [r, g, b] sRGB 0..255, or null) each roof
// takes the median colour the photo shows inside its outline, away from the edges (the photo is
// not a true orthophoto: tall roofs lean outwards by a metre or two).
Wiring.osmBuild = (function () {
  'use strict';

  const MM = 1000;
  const TYPES = {
    hangar: { height: 24, look: 'hangar' }, warehouse: { height: 11, look: 'industrial' },
    industrial: { height: 10, look: 'industrial' }, storage_tank: { height: 14, look: 'tank' },
    silo: { height: 18, look: 'tank' }, transportation: { height: 14, look: 'office' },
    office: { height: 16, look: 'office' }, commercial: { height: 12, look: 'office' },
    retail: { height: 8, look: 'office' }, hotel: { height: 24, look: 'office' },
    terminal: { height: 22, look: 'office' }, apartments: { height: 15, look: 'residential' },
    residential: { height: 9, look: 'residential' }, house: { height: 7, look: 'residential' },
    detached: { height: 7, look: 'residential' }, semidetached_house: { height: 7, look: 'residential' },
    garage: { height: 3, look: 'industrial' }, garages: { height: 3, look: 'industrial' },
    shed: { height: 3, look: 'industrial' }, service: { height: 4, look: 'industrial' },
    container: { height: 2.6, look: 'industrial' }, fire_station: { height: 9, look: 'industrial' },
    roof: { height: 5, look: 'roof' }, parking: { height: 9, look: 'industrial' },
    yes: { height: 8, look: 'industrial' }
  };
  // Wall bay (u, mm) and storey (v, mm) of each look, its tints (sRGB) and its roofs.
  const LOOKS = {
    office: { bay: 3000, storey: 3600, tints: ['#d9d6cf', '#c9cdd2', '#e4e1da', '#b9bfc6'], roof: 'roof' },
    residential: { bay: 3600, storey: 2900, tints: ['#efe8dc', '#e8dcc6', '#f3efe8', '#dcc9ad', '#e7e2d8'], roof: 'roof' },
    industrial: { bay: 4000, storey: 4000, tints: ['#cfd3d6', '#bcc4cb', '#d9dcdc', '#aab4bd', '#e9ecee', '#93a6ba', '#7f93a8', '#c7cfc9'], roof: 'roof-light' },
    hangar: { bay: 4000, storey: 4000, tints: ['#d3d7da', '#c3cbd2', '#dde0e1', '#eef0f1', '#b9c8d6', '#9fb2c4'], roof: 'roof-light' },
    tank: { bay: 5000, storey: 2500, tints: ['#eeeeea', '#e2e4e2'], roof: 'roof-light' }
  };
  const LIGHT_COLOURS = { blue: '#3f7bff', green: '#3fe27a', white: '#fff1d2', red: '#ff3a26', yellow: '#ffc24a', amber: '#ffb040' };

  const hash = (v) => {
    let h = 2166136261;
    const s = String(v);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return ((h >>> 0) % 100000) / 100000;
  };

  // Wall textures: colour (greyscale, tinted per building by vertex colour) and roughness.
  function wallTextures(look) {
    const N = 256;
    const make = () => {
      const c = document.createElement('canvas');
      c.width = N;
      c.height = N;
      return [c, c.getContext('2d')];
    };
    const [cc, g] = make();
    const [rc, r] = make();
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, N, N);
    r.fillStyle = '#c8c8c8';
    r.fillRect(0, 0, N, N);
    const win = (x, y, w, h, frame) => {
      g.fillStyle = '#3b4652';
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(160, 185, 205, 0.35)';
      g.fillRect(x, y, w, h * 0.45);
      r.fillStyle = '#181818';
      r.fillRect(x, y, w, h);
      if (frame) {
        g.fillStyle = '#9aa0a6';
        g.fillRect(x + w / 2 - 2, y, 4, h);
      }
    };
    if (look === 'office') {
      g.fillStyle = '#e9e9e9';
      g.fillRect(0, 0, N, N);
      win(14, 40, 228, 150, true);
      g.fillStyle = '#c8c8c8';
      g.fillRect(0, 236, N, 20);
    } else if (look === 'residential') {
      win(80, 70, 96, 120, true);
      g.fillStyle = '#d7d7d7';
      g.fillRect(74, 190, 108, 10);
    } else if (look === 'industrial' || look === 'hangar') {
      for (let x = 0; x < N; x += 16) {
        g.fillStyle = 'rgba(0, 0, 0, 0.09)';
        g.fillRect(x, 0, 3, N);
        g.fillStyle = 'rgba(255, 255, 255, 0.25)';
        g.fillRect(x + 3, 0, 2, N);
      }
      r.fillStyle = '#9a9a9a';
      r.fillRect(0, 0, N, N);
      if (look === 'industrial') win(60, 40, 136, 50, false);
    } else if (look === 'tank') {
      g.fillStyle = 'rgba(0, 0, 0, 0.12)';
      g.fillRect(0, 0, N, 3);
      g.fillRect(0, 0, 3, N);
      r.fillStyle = '#8c8c8c';
      r.fillRect(0, 0, N, N);
    }
    const tex = (c, srgb) => {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      return t;
    };
    return { map: tex(cc, true), rough: tex(rc, false) };
  }

  function heightOf(a, rules, area, measured) {
    const t = a.tags;
    const b = rules.buildings || {};
    const ids = b.ids || {};
    if (ids[a.id]) return ids[a.id];
    const m = measured && measured[a.id];
    const shape = m && m.kind !== 'absent' ? m : null;
    const type = t.building && t.building !== 'yes' ? t.building : t.aeroway === 'hangar' ? 'hangar' : t.aeroway === 'terminal' ? 'terminal' : t.building || 'yes';
    const base = Object.assign({}, TYPES[type] || TYPES.yes, (b.types || {})[type] || {});
    // a rule may also stand in for a level count it names (maxLevels: single-storey halls are tall)
    let ruled = false;
    (b.rules || []).forEach((r) => {
      const levels = parseFloat(t['building:levels']);
      const ok = Object.keys(r.match || {}).every((k) => t[k] === r.match[k]) && area >= (r.minArea || 0) * 1e6
        && (r.maxLevels === undefined || (levels && levels <= r.maxLevels));
      if (!ok) return;
      Object.assign(base, r.height ? { height: r.height } : {}, r.look ? { look: r.look } : {});
      if (r.maxLevels !== undefined) ruled = true;
    });
    const level = b.levelHeight || 3.5;
    let h = parseFloat(t.height);
    if (!h && t['building:levels'] && !ruled) h = parseFloat(t['building:levels']) * level + 1;
    if (!h) h = base.height;
    const min = parseFloat(t.min_height) || (t['building:min_level'] ? parseFloat(t['building:min_level']) * level : 0);
    if (shape) {
      const wall = Wiring.buildingRoof.wall(shape);
      return { height: wall * MM, min: 0, look: base.look, shape, top: Wiring.buildingRoof.top(shape) * MM };
    }
    return { height: h * MM, min: min * MM, look: base.look };
  }

  // Terrain under the site plan (mm), set by build().
  let H = () => 0;

  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  // Roof colour from the photo: the median of a grid of samples (at most about 400) inside the
  // outline and ROOF_EDGE mm in from it, as a linear factor on the preset's colour; null where
  // the photo shows too little of the roof.
  const ROOF_EDGE = 2500;
  function roofColour(a, photo, base) {
    if (!photo) return null;
    const S = Wiring.osmSite;
    const b = S.bounds(a.rings[0]);
    const step = Math.max(1000, Math.sqrt(((b[2] - b[0]) * (b[3] - b[1])) / 400));
    const ch = [[], [], []];
    for (let x = b[0] + step / 2; x < b[2]; x += step) {
      for (let z = b[1] + step / 2; z < b[3]; z += step) {
        if (!S.inArea([x, z], a)) continue;
        if (a.rings.some((ring) => S.distToLine([x, z], ring.concat([ring[0]])).d < ROOF_EDGE)) continue;
        const c = photo(x, z);
        if (!c) continue;
        c.forEach((v, k) => ch[k].push(v));
      }
    }
    if (ch[0].length < 4) return null;
    const med = ch.map((v) => v.sort((p, q) => p - q)[Math.floor(v.length / 2)] / 255);
    const own = base.clone();
    return med.map((v, k) => Math.max(0.15, Math.min(4, lin(v) / Math.max(0.02, [own.r, own.g, own.b][k]))));
  }

  function buildings(features, rules, material, group, photo, measured) {
    const S = Wiring.osmSite;
    const stats = { photo: 0, total: 0 };
    const walls = {};
    const roofs = {};
    const add = (store, key) => store[key] || (store[key] = { pos: [], nrm: [], uv: [], col: [] });
    const tmp = new THREE.Color();
    const domes = [];
    const units = [];
    const R = Wiring.buildingRoof;
    // triangles of a roof form (y in m above the base) into a store: flat normals, the roof colour
    const pushTris = (store, tris, base, rc) => {
      for (let i = 0; i < tris.length; i += 9) {
        const v = [0, 3, 6].map((o) => [tris[i + o], base + tris[i + o + 1] * MM, tris[i + o + 2]]);
        const n = new THREE.Vector3(v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2])
          .cross(new THREE.Vector3(v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2])).normalize();
        v.forEach((p) => {
          store.pos.push(p[0], p[1], p[2]);
          store.nrm.push(n.x, n.y, n.z);
          if (rc) store.col.push(rc[0], rc[1], rc[2]);
        });
      }
    };
    // vertical faces (gable and row ends, the sides of a complex's parts) into a wall store: the
    // facade texture by bay along the face and storey up it, the building's tint
    const pushWall = (store, tris, base, look, tint) => {
      const at = store.pos.length;
      pushTris(store, tris, base, [tint.r, tint.g, tint.b]);
      for (let i = at; i < store.pos.length; i += 3) {
        const nx = store.nrm[i];
        const nz = store.nrm[i + 2];
        store.uv.push((store.pos[i] * -nz + store.pos[i + 2] * nx) / look.bay, (store.pos[i + 1] - base) / look.storey);
      }
    };
    // a box of a complex's part: rectangle a0..a1 x b0..b1 of the building frame (m), y0..y1 m
    const boxFaces = (ob, blk) => {
      const P = (a, b, y) => [ob.c[0] + (ob.u[0] * a + ob.v[0] * b) * MM, y, ob.c[1] + (ob.u[1] * a + ob.v[1] * b) * MM];
      const [a0, a1] = blk.a;
      const [b0, b1] = blk.b;
      const q = (p1, p2, p3, p4) => p1.concat(p2, p3, p1, p3, p4);
      const top = q(P(a0, b0, blk.y1), P(a0, b1, blk.y1), P(a1, b1, blk.y1), P(a1, b0, blk.y1));
      const sides = [].concat(
        q(P(a0, b0, blk.y0), P(a1, b0, blk.y0), P(a1, b0, blk.y1), P(a0, b0, blk.y1)),
        q(P(a1, b0, blk.y0), P(a1, b1, blk.y0), P(a1, b1, blk.y1), P(a1, b0, blk.y1)),
        q(P(a1, b1, blk.y0), P(a0, b1, blk.y0), P(a0, b1, blk.y1), P(a1, b1, blk.y1)),
        q(P(a0, b1, blk.y0), P(a0, b0, blk.y0), P(a0, b0, blk.y1), P(a0, b1, blk.y1)));
      return { top, sides };
    };
    features.areas.forEach((a) => {
      const t = a.tags;
      if (!t.building && t.aeroway !== 'hangar' && t.aeroway !== 'terminal') return;
      if (t['building:part'] || t.location === 'underground') return;
      const area = Math.abs(S.ringArea(a.rings[0]));
      if (area < 4e6) return;
      const h = heightOf(a, rules, area, measured);
      const shape = h.shape || null;
      // an open complex: only its parts stand, the outline is ground
      const outline = !(shape && shape.kind === 'levels' && shape.open);
      if (h.height <= h.min && outline) return;
      const ob = shape ? R.frameOf(a.rings[0], shape) : null;
      const shaped = shape ? R.faces(shape, ob, MM) : null;
      // a gable or sawtooth too far from its rectangle stands flat at its mean height
      if (shape && !shaped && (shape.kind === 'gable' || shape.kind === 'sawtooth')) {
        h.height = (shape.kind === 'gable' ? (shape.h + shape.ridge) / 2 : (shape.low + shape.high) / 2) * MM;
      }
      const look = LOOKS[h.look] || LOOKS.industrial;
      // on the terrain: the lowest ground under its outline
      const base = Math.min(...a.rings[0].map(([x, z]) => H(x, z)));
      // the mapped colour where there is one, else a tint of the look
      let mapped = null;
      try {
        if (t['building:colour']) mapped = new THREE.Color(t['building:colour']);
      } catch (e) {
        mapped = null;
      }
      if (mapped) tmp.copy(mapped);
      else tmp.set(look.tints[Math.floor(hash(a.id) * look.tints.length)]);
      if (h.look !== 'roof' && outline) {
        const w = add(walls, h.look);
        a.rings.forEach((ring) => {
          const n = ring.length;
          let s = 0;
          for (let i = 0; i < n; i++) {
            const p = ring[i];
            const q = ring[(i + 1) % n];
            const dx = q[0] - p[0];
            const dz = q[1] - p[1];
            const l = Math.hypot(dx, dz);
            if (l < 1) continue;
            let nx = dz / l;
            let nz = -dx / l;
            const mid = [(p[0] + q[0]) / 2 + nx * 50, (p[1] + q[1]) / 2 + nz * 50];
            if (S.inRing(mid, a.rings[0]) && !a.rings.slice(1).some((r) => S.inRing(mid, r))) {
              nx = -nx;
              nz = -nz;
            }
            const u0 = s / look.bay;
            const u1 = (s + l) / look.bay;
            s += l;
            const v0 = h.min / look.storey;
            const v1 = h.height / look.storey;
            const P = [[p[0], base + h.min, p[1], u0, v0], [q[0], base + h.min, q[1], u1, v0], [q[0], base + h.height, q[1], u1, v1], [p[0], base + h.height, p[1], u0, v1]];
            // P0 P1 P2 faces the left side of p -> q; turned when outside is on the right
            const order = -dz * nx + dx * nz > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
            order.forEach((k) => {
              w.pos.push(P[k][0], P[k][1], P[k][2]);
              w.nrm.push(nx, 0, nz);
              w.uv.push(P[k][3], P[k][4]);
              w.col.push(tmp.r, tmp.g, tmp.b);
            });
          }
        });
      }
      // tanks: a shallow dome (measured, or a quarter of the radius); large halls: north-light
      // rows and, unmeasured, rooftop units
      if (h.look === 'tank') {
        domes.push({ ring: a.rings[0], top: base + h.height, rise: shape && shape.kind === 'dome' ? shape.rise * MM : null, flat: !!shape && shape.kind !== 'dome' });
        return;
      }
      const big = (h.look === 'hangar' || h.look === 'industrial') && area > 4e9 && t['roof:shape'] !== 'gabled' && (!shape || shape.kind === 'flat' || shape.kind === 'levels');
      if (big && !shape) units.push({ a, top: base + h.height, area });
      const preset = big ? 'roof-sawtooth' : look.roof;
      const r = add(roofs, preset);
      const rc = roofColour(a, photo, material(preset).color) || [1, 1, 1];
      stats.total++;
      if (rc[0] !== 1 || rc[1] !== 1 || rc[2] !== 1) stats.photo++;
      if (shape) stats.measured = (stats.measured || 0) + 1;
      // the parts of a complex above its lowest level
      if (shape && shape.kind === 'levels') {
        R.blocks(shape, ob, MM).forEach((blk) => {
          const f = boxFaces(ob, blk);
          pushTris(r, f.top, base, rc);
          pushWall(add(walls, h.look), f.sides, base, look, tmp);
        });
      }
      // a gable or north-light rows over the building's rectangle
      if (shaped) {
        pushTris(r, shaped.roof, base, rc);
        pushWall(add(walls, h.look), shaped.ends, base, look, tmp);
        if (shaped.glass.length) pushTris(add(roofs, 'plastic-dark'), shaped.glass, base, [1, 1, 1]);
        return;
      }
      if (!outline) return;
      const contour = a.rings[0].map(([x, z]) => new THREE.Vector2(x, z));
      const holes = a.rings.slice(1).map((ring) => ring.map(([x, z]) => new THREE.Vector2(x, z)));
      let faces = [];
      try {
        faces = THREE.ShapeUtils.triangulateShape(contour, holes);
      } catch (e) {
        faces = [];
      }
      const all = a.rings.flat();
      faces.forEach(([i, j, k]) => {
        const A = all[i];
        const B = all[j];
        const C = all[k];
        const up = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) >= 0;
        [A, up ? B : C, up ? C : B].forEach((v) => {
          r.pos.push(v[0], base + h.height, v[1]);
          r.nrm.push(0, 1, 0);
          r.col.push(rc[0], rc[1], rc[2]);
        });
        if (h.look === 'roof') {
          [A, up ? C : B, up ? B : C].forEach((v) => {
            r.pos.push(v[0], base + h.height - 300, v[1]);
            r.nrm.push(0, -1, 0);
            r.col.push(rc[0], rc[1], rc[2]);
          });
        }
      });
    });
    const geometry = (b, uv) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      if (b.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.computeBoundingSphere();
      g.userData.open = true;
      return g;
    };
    const meshes = [];
    Object.keys(walls).forEach((look) => {
      if (!walls[look].pos.length) return;
      const tx = wallTextures(look);
      const mat = new THREE.MeshStandardMaterial({
        map: tx.map, roughnessMap: tx.rough, roughness: 1, metalness: look === 'hangar' || look === 'industrial' ? 0.25 : 0,
        vertexColors: true, side: THREE.DoubleSide
      });
      meshes.push(new THREE.Mesh(geometry(walls[look], true), mat));
    });
    Object.keys(roofs).forEach((preset) => {
      if (roofs[preset].pos.length) meshes.push(new THREE.Mesh(geometry(roofs[preset], false), material(preset, { vertexColors: true })));
    });
    // dome roofs: a spherical cap over each tank, rising as measured (else an eighth of its
    // diameter); a tank measured flat gets a cap of 50 mm
    if (domes.length) {
      const parts = domes.map((d) => {
        const c = d.ring.reduce((m, [x, z]) => [m[0] + x / d.ring.length, m[1] + z / d.ring.length], [0, 0]);
        const r = d.ring.reduce((m, [x, z]) => m + Math.hypot(x - c[0], z - c[1]), 0) / d.ring.length;
        const rise = d.flat ? 50 : d.rise || r / 4;
        const R = (r * r + rise * rise) / (2 * rise);
        const g = new THREE.SphereGeometry(R, 40, 6, 0, Math.PI * 2, 0, Math.asin(r / R));
        g.translate(c[0], d.top - (R - rise), c[1]);
        return g.toNonIndexed();
      });
      meshes.push(new THREE.Mesh(merge(parts), material('tank-white')));
    }
    // rooftop units: boxes on the large roofs, placed by the building's id
    const boxes = [];
    units.forEach((u) => {
      const b = S.bounds(u.a.rings[0]);
      const n = Math.min(24, Math.round(u.area / 1.5e9));
      let seed = Number(String(u.a.id).slice(-7)) || 1;
      const rnd = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
        const p = [b[0] + rnd() * (b[2] - b[0]), b[1] + rnd() * (b[3] - b[1])];
        if (!S.inArea(p, u.a)) continue;
        boxes.push(new THREE.Matrix4().compose(new THREE.Vector3(p[0], u.top, p[1]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI), new THREE.Vector3(2000 + rnd() * 2500, 1000 + rnd() * 900, 1200 + rnd() * 1200)));
        k++;
      }
    });
    if (boxes.length) {
      const g = new THREE.BoxGeometry(1, 1, 1);
      g.translate(0, 0.5, 0);
      const m = new THREE.InstancedMesh(g, material('galvanised'), boxes.length);
      boxes.forEach((x, i) => m.setMatrixAt(i, x));
      m.computeBoundingSphere();
      meshes.push(m);
    }
    meshes.forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
      m.raycast = () => {};
      group.add(m);
    });
    return stats;
  }

  function merge(list) {
    const g = new THREE.BufferGeometry();
    ['position', 'normal'].forEach((k) => {
      const n = list.reduce((s, x) => s + x.attributes[k].array.length, 0);
      const arr = new Float32Array(n);
      let o = 0;
      list.forEach((x) => {
        arr.set(x.attributes[k].array, o);
        o += x.attributes[k].array.length;
      });
      g.setAttribute(k, new THREE.BufferAttribute(arr, 3));
    });
    g.computeBoundingSphere();
    g.userData.open = true;
    return g;
  }

  // A vertical band along a line (fence fabric, wall, hedge), optionally a box with a top.
  function barriers(features, material, group) {
    const kinds = {
      fence: { h: 2400, w: 0, preset: null },
      wall: { h: 2200, w: 250, preset: 'concrete-wall' },
      hedge: { h: 1600, w: 1000, preset: 'hedge' },
      jersey_barrier: { h: 800, w: 600, preset: 'concrete-wall' },
      retaining_wall: { h: 900, w: 300, preset: 'concrete-wall' },
      kerb: { h: 120, w: 150, preset: 'concrete-wall' },
      guard_rail: { h: 750, w: 80, preset: 'galvanised' }
    };
    const buf = {};
    const posts = [];
    features.lines.forEach((l) => {
      const k = kinds[l.tags.barrier];
      if (!k) return;
      const b = buf[l.tags.barrier] || (buf[l.tags.barrier] = { pos: [], nrm: [] });
      const quad = (a, c, y0, y1, n) => {
        const ha = H(a[0], a[1]);
        const hc = H(c[0], c[1]);
        const P = [[a[0], ha + y0, a[1]], [c[0], hc + y0, c[1]], [c[0], hc + y1, c[1]], [a[0], ha + y1, a[1]]];
        [0, 1, 2, 0, 2, 3].forEach((i) => {
          b.pos.push(...P[i]);
          b.nrm.push(n[0], n[1], n[2]);
        });
      };
      let since = 0;
      for (let i = 1; i < l.points.length; i++) {
        const p = l.points[i - 1];
        const q = l.points[i];
        const dx = q[0] - p[0];
        const dz = q[1] - p[1];
        const len = Math.hypot(dx, dz);
        if (len < 1) continue;
        const n = [dz / len, 0, -dx / len];
        if (!k.w) {
          quad(p, q, 0, k.h, n);
          for (let s = (3000 - since) % 3000; s < len; s += 3000) posts.push([p[0] + (dx * s) / len, p[1] + (dz * s) / len, k.h]);
          since = (since + len) % 3000;
        } else {
          const o = [n[0] * k.w / 2, n[2] * k.w / 2];
          const pa = [p[0] + o[0], p[1] + o[1]];
          const qa = [q[0] + o[0], q[1] + o[1]];
          const pb = [p[0] - o[0], p[1] - o[1]];
          const qb = [q[0] - o[0], q[1] - o[1]];
          quad(pa, qa, 0, k.h, n);
          quad(qb, pb, 0, k.h, [-n[0], 0, -n[2]]);
          const top = [pa, qa, qb, pb].map((q) => [q[0], H(q[0], q[1]) + k.h, q[1]]);
          [0, 2, 1, 0, 3, 2].forEach((j) => {
            b.pos.push(...top[j]);
            b.nrm.push(0, 1, 0);
          });
        }
      }
    });
    Object.keys(buf).forEach((kind) => {
      const b = buf[kind];
      if (!b.pos.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
      g.computeBoundingSphere();
      g.userData.open = true;
      const mat = kind === 'fence'
        ? new THREE.MeshStandardMaterial({ color: 0x8d949a, metalness: 0.5, roughness: 0.5, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })
        : material(kinds[kind].preset);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = kind !== 'fence';
      m.receiveShadow = true;
      m.raycast = () => {};
      group.add(m);
    });
    if (posts.length) {
      const g = new THREE.CylinderGeometry(30, 30, 1, 6);
      g.translate(0, 0.5, 0);
      const m = new THREE.InstancedMesh(g, material('galvanised'), posts.length);
      const mx = new THREE.Matrix4();
      posts.forEach(([x, z, h], i) => m.setMatrixAt(i, mx.makeScale(1, h, 1).setPosition(x, H(x, z), z)));
      m.castShadow = true;
      m.raycast = () => {};
      group.add(m);
    }
  }

  // Lamps: fixtures (instanced) and their glow points.
  function lamps(features, material, group) {
    const fixtures = [];
    const poles = [];
    const socks = [];
    features.nodes.forEach((n) => {
      const t = n.tags;
      if (t.aeroway === 'navigationaid' && t.light_source === 'aviation') {
        const colour = LIGHT_COLOURS[String(t['light:colour'] || 'white').split(';')[0]] || LIGHT_COLOURS.white;
        const inset = /^(txc|rwc|tdz)$/.test(t.navigationaid || '');
        const approach = t.navigationaid === 'als';
        fixtures.push({ at: n.at, h: inset ? 20 : approach ? 700 : 380, colour, size: inset ? 900 : 1400 });
      } else if (t.highway === 'street_lamp') {
        const h = (parseFloat(t.height) || 8) * MM;
        poles.push({ at: n.at, h, r: 70 });
        fixtures.push({ at: n.at, h, colour: '#ffd9a0', size: 4000, head: true });
      } else if (t.man_made === 'mast' || t.man_made === 'tower' || t.man_made === 'lighting') {
        const h = (parseFloat(t.height) || (t.man_made === 'tower' ? 30 : 25)) * MM;
        poles.push({ at: n.at, h, r: t.man_made === 'tower' ? 1500 : 250 });
        fixtures.push({ at: n.at, h: h + 300, colour: '#ff3a26', size: 1600, head: true });
      } else if (t.aeroway === 'windsock') {
        poles.push({ at: n.at, h: 6000, r: 60 });
        socks.push(n.at);
      }
    });
    if (poles.length) {
      const g = new THREE.CylinderGeometry(0.6, 1, 1, 8);
      g.translate(0, 0.5, 0);
      const m = new THREE.InstancedMesh(g, material('galvanised'), poles.length);
      const mx = new THREE.Matrix4();
      poles.forEach((p, i) => m.setMatrixAt(i, mx.makeScale(p.r, p.h, p.r).setPosition(p.at[0], H(p.at[0], p.at[1]), p.at[1])));
      m.castShadow = true;
      m.raycast = () => {};
      group.add(m);
    }
    // fixtures: a small housing whose lens glows in its colour by night
    let glowLevel = { value: 0 };
    if (fixtures.length) {
      const g = new THREE.CylinderGeometry(150, 170, 1, 6, 1, true);
      g.translate(0, -0.5, 0);
      const mat = new THREE.MeshStandardMaterial({ color: 0x5d6166, roughness: 0.5, metalness: 0.3 });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.lampGlow = glowLevel;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float lampGlow;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\n\ttotalEmissiveRadiance = vColor * ( 0.15 + 6.0 * lampGlow );\n#endif');
      };
      // the same glow for the WebGPU renderer (cabinet3d-webgpu-site.js)
      mat.userData.gpu = { kind: 'lamp-head', glow: glowLevel };
      const m = new THREE.InstancedMesh(g, mat, fixtures.length);
      const mx = new THREE.Matrix4();
      const c = new THREE.Color();
      fixtures.forEach((f, i) => {
        m.setMatrixAt(i, mx.makeScale(f.head ? 3 : 1, Math.max(80, f.head ? 300 : f.h), f.head ? 3 : 1).setPosition(f.at[0], f.h + H(f.at[0], f.at[1]), f.at[1]));
        m.setColorAt(i, c.set(f.colour));
      });
      m.raycast = () => {};
      group.add(m);
    }
    // glow points (additive, sized in world units)
    const pos = new Float32Array(fixtures.length * 3);
    const col = new Float32Array(fixtures.length * 3);
    const size = new Float32Array(fixtures.length);
    const c = new THREE.Color();
    fixtures.forEach((f, i) => {
      pos.set([f.at[0], f.h + 60 + H(f.at[0], f.at[1]), f.at[1]], i * 3);
      c.set(f.colour);
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = f.size;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const uniforms = { glow: { value: 0 }, scale: { value: 500 } };
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms,
      vertexShader: [
        'attribute float size;',
        'attribute vec3 color;',
        'uniform float scale;',
        'varying vec3 vCol;',
        'void main() {',
        '\tvCol = color;',
        '\tvec4 mv = modelViewMatrix * vec4( position, 1.0 );',
        '\tgl_PointSize = clamp( size * scale / -mv.z, 2.0, 96.0 );',
        '\tgl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float glow;',
        'varying vec3 vCol;',
        'void main() {',
        '\tvec2 d = gl_PointCoord * 2.0 - 1.0;',
        '\tfloat r = dot( d, d );',
        '\tif ( r > 1.0 ) discard;',
        '\tfloat a = exp( -r * 5.0 ) * 1.4 + exp( -r * 40.0 ) * 6.0;',
        '\tgl_FragColor = vec4( vCol * a * glow, 1.0 );',
        '}'
      ].join('\n'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
    }));
    points.frustumCulled = false;
    // drawn as camera-facing sprites on the WebGPU renderer, whose points are one pixel (cabinet3d-webgpu-site.js)
    points.material.userData.gpu = { kind: 'glow-points', uniforms };
    points.visible = false;
    points.raycast = () => {};
    points.onBeforeRender = (renderer, scene, camera) => {
      const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
      uniforms.scale.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
    };
    group.add(points);
    // windsocks: an orange cone pointing downwind
    const sockGroup = new THREE.Group();
    if (socks.length) {
      const g2 = new THREE.CylinderGeometry(150, 450, 3600, 14, 1, true);
      g2.rotateZ(-Math.PI / 2);
      g2.translate(1800, 0, 0);
      const mat = new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.8, side: THREE.DoubleSide });
      socks.forEach((at) => {
        const s = new THREE.Mesh(g2, mat);
        s.position.set(at[0], 5600 + H(at[0], at[1]), at[1]);
        s.castShadow = true;
        s.raycast = () => {};
        sockGroup.add(s);
      });
      group.add(sockGroup);
    }
    return {
      points,
      setGlow: (v) => {
        uniforms.glow.value = v;
        glowLevel.value = v;
        points.visible = v > 0.01;
      },
      setWind: (dir, speed) => {
        const yaw = Math.atan2(-dir[1], dir[0]);
        const droop = Math.max(0, 1 - speed / 8) * 0.9;
        sockGroup.children.forEach((s) => s.rotation.set(0, yaw, -droop));
      }
    };
  }

  // Street furniture from nodes: stop, give-way and traffic signs, traffic signals, lift gates,
  // gates, bollards and street cabinets. A sign faces along the nearest road; a lift gate's boom
  // lies across it.
  function furniture(features, material, group) {
    const S = Wiring.osmSite;
    const roads = features.lines.filter((l) => l.tags.highway);
    const along = (at) => {
      let best = null;
      roads.forEach((l) => {
        const r = S.distToLine(at, l.points);
        if (r.d < 25 * MM && (!best || r.d < best.d)) best = r;
      });
      return best ? best.dir : [1, 0];
    };
    const parts = { pole: [], plateRed: [], plateWhite: [], plateBlue: [], signal: [], boom: [], post: [], cabinet: [], bollard: [] };
    const mx = (x, y, z, sx, sy, sz, yaw) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw || 0), new THREE.Vector3(sx, sy, sz));
    features.nodes.forEach((n) => {
      const t = n.tags;
      const [x, z] = n.at;
      const g = H(x, z);
      const d = along(n.at);
      const yaw = Math.atan2(-d[1], d[0]);
      const sign = (plate, size, top) => {
        parts.pole.push(mx(x, g, z, 30, top, 30));
        parts[plate].push(mx(x, g + top - size / 2, z, size, size, 30, yaw + Math.PI / 2));
      };
      if (t.highway === 'stop') sign('plateRed', 750, 2300);
      else if (t.highway === 'give_way') sign('plateWhite', 800, 2300);
      else if (t.traffic_sign) sign(/^DE:2[0-9]{2}/.test(t.traffic_sign) || t.traffic_sign === 'maxspeed' ? 'plateWhite' : 'plateBlue', 600, 2300);
      else if (t.highway === 'traffic_signals') {
        parts.pole.push(mx(x, g, z, 45, 3200, 45));
        parts.signal.push(mx(x, g + 2500, z, 300, 900, 250, yaw + Math.PI / 2));
      } else if (t.barrier === 'lift_gate') {
        parts.post.push(mx(x, g, z, 250, 1000, 250));
        parts.boom.push(mx(x + (-d[1]) * 2000, g + 950, z + d[0] * 2000, 4000, 80, 80, yaw + Math.PI / 2));
      } else if (t.barrier === 'gate' || t.barrier === 'border_control') {
        parts.post.push(mx(x, g, z, 150, 2400, 150));
      } else if (t.barrier === 'bollard') {
        parts.bollard.push(mx(x, g, z, 120, 1000, 120));
      } else if (t.man_made === 'street_cabinet') {
        parts.cabinet.push(mx(x, g, z, 1000, 1300, 450, yaw));
      }
    });
    const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    cyl.translate(0, 0.5, 0);
    const box = new THREE.BoxGeometry(1, 1, 1);
    const boxUp = box.clone().translate(0, 0.5, 0);
    const disc = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    disc.rotateX(Math.PI / 2);
    const mats = {
      pole: material('galvanised'), post: material('galvanised'),
      plateRed: new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }),
      plateWhite: new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 }),
      plateBlue: new THREE.MeshStandardMaterial({ color: 0x1f4e9c, roughness: 0.5 }),
      signal: new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.6 }),
      boom: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 }),
      cabinet: new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.6, metalness: 0.2 }),
      bollard: new THREE.MeshStandardMaterial({ color: 0xe8b923, roughness: 0.6 })
    };
    const geo = { pole: cyl, post: cyl, bollard: cyl, plateRed: disc, plateWhite: disc, plateBlue: disc, signal: box, boom: box, cabinet: boxUp };
    Object.entries(parts).forEach(([k, list]) => {
      if (!list.length) return;
      const m = new THREE.InstancedMesh(geo[k], mats[k], list.length);
      list.forEach((x, i) => m.setMatrixAt(i, x));
      m.computeBoundingSphere();
      m.castShadow = true;
      m.receiveShadow = true;
      m.raycast = () => {};
      group.add(m);
    });
    return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.length]));
  }

  // Solids for sight tests (arrival-occlusion.js): each building's outline, its bottom and top
  // (mm, on the terrain height(x, z)), its height (m) and the plan bounds.
  function solids(features, rules, height, measured) {
    const S = Wiring.osmSite;
    const R = Wiring.buildingRoof;
    const Hh = height || (() => 0);
    const out = [];
    features.areas.forEach((a) => {
      const t = a.tags;
      if (!t.building && t.aeroway !== 'hangar' && t.aeroway !== 'terminal') return;
      if (t['building:part'] || t.location === 'underground') return;
      const area = Math.abs(S.ringArea(a.rings[0]));
      if (area < 4e6) return;
      const h = heightOf(a, rules, area, measured);
      if (h.look === 'roof') return;
      const base = Math.min(...a.rings[0].map(([x, z]) => Hh(x, z)));
      const shape = h.shape && h.shape.kind !== 'flat' ? h.shape : null;
      const ob = shape ? R.frameOf(a.rings[0], shape) : null;
      const top = shape ? h.top : h.height;
      out.push({
        id: a.id, name: t.name || t.ref || '', ring: a.rings[0], b: S.bounds(a.rings[0]), bottom: base + h.min, top: base + top, height: top / 1000,
        measured: !!h.shape, roofAt: shape ? (x, z) => base + R.heightAt(shape, ob, a.rings[0], x, z, MM) * MM : null
      });
    });
    return out;
  }

  function build(features, rules, material, height, opts) {
    H = height || (() => 0);
    const o = opts || {};
    const group = new THREE.Group();
    group.name = 'osm-built';
    const roofs = buildings(features, rules, material, group, o.photo || null, o.measured || null);
    barriers(features, material, group);
    const counts = furniture(features, material, group);
    const L = lamps(features, material, group);
    return { group, glow: L.points, furniture: counts, roofs, setWeather: (w) => L.setGlow(w && w.lights ? w.lights : 0), setWind: L.setWind };
  }

  return { build, solids, TYPES, LOOKS };
})();
