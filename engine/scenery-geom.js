window.Wiring = window.Wiring || {};

// Generic ground scenery around a site assembly for the rendered 3D view (cabinet3d-render.js),
// display only: it is no input of any simulation and gives no lengths. The project gives it in
// its own frame (the site frame: mm, Y up, ground at Y 0), as plain data:
//   ground   { radius, material }                      a disc to the horizon
//   areas    [{ outline: [[x, z], ...], material, y, scale }]   paved or grass areas (scale: the
//            size of one tile of the preset's pattern, for example the slab joints)
//   lines    [{ points: [[x, z], ...], width, material, y }]  painted markings
//   lights   [{ from: [x, z], to: [x, z], spacing, colour, height }]  edge lights in a row
//   masts    [{ at: [x, z], height, aim: [x, z], colour }]   light masts, lit by night
//   hangars  [{ azimuth, distance, width, depth, height }]   distant building silhouettes
//            (azimuth in degrees from north towards east; north from the render settings)
//   osm      { file, radius (m), ground, surfaces, roads, taxiway, runway, buildings, trees,
//            traffic, grass }  the site from an OpenStreetMap extract (osm-site.js, osm-ground.js,
//            osm-build.js, scenery-trees.js, scenery-traffic.js, scenery-grass.js); while it is
//            drawn, osm.ground replaces ground and entries marked generic: true are left out
// build(spec, north, osmRaw) returns { group, masts: [THREE.SpotLight], lamps(), ground: [the flat
// pieces], setWeather({ lights }), setWind(dirPlan, speed), update(camera), tick(seconds),
// animated(), site (null without the extract): { trees, grass, traffic, glow } }:
// lights 0..1 the glow of the edge lights and the mast lamps; lamps() lists them in world
// coordinates for the fog halos ({ position, colour, radius, power }). Wet, snowy and frosted
// surfaces come from the materials' weather (cabinet3d-materials.js), not from here.
Wiring.sceneryGeom = (function () {
  'use strict';

  const R = Math.PI / 180;
  const M = () => Wiring.cabinet3dMaterials;
  const noRaycast = () => {};

  // A flat polygon at height y, facing up.
  function flat(outline, y) {
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  }

  // A painted band along points, width wide, at height y.
  function band(points, width, y) {
    const pos = [];
    const idx = [];
    points.forEach(([x, z], i) => {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(points.length - 1, i + 1)];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * (width / 2);
      const nz = (dx / l) * (width / 2);
      pos.push(x + nx, y, z + nz, x - nx, y, z - nz);
      // wound so that the faces look up
      if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, k) => (k % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    return g;
  }

  // Hangar silhouette: walls and a curved roof, extruded along its depth.
  function hangar(h) {
    const w = h.width / 2;
    const wall = h.height * 0.72;
    const s = new THREE.Shape();
    s.moveTo(-w, 0);
    s.lineTo(w, 0);
    s.lineTo(w, wall);
    s.quadraticCurveTo(0, h.height + (h.height - wall), -w, wall);
    s.lineTo(-w, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: h.depth, bevelEnabled: false, curveSegments: 16 });
    g.translate(0, 0, -h.depth / 2);
    return g;
  }

  // extras: { terrain (site-terrain.js), aircraft (the loaded aircraft model), ortho (the site's
  // orthophoto, site-ortho.js: the ground's colour, the paint check and the roof colours),
  // buildings (the measured buildings file, tools/building-heights.js) }
  function build(spec, northVec, osmRaw, extras) {
    const X = extras || {};
    const north = northVec || [0, 1];
    const nl = Math.hypot(north[0], north[1]) || 1;
    const n = [north[0] / nl, north[1] / nl];
    const east = [-n[1], n[0]];
    const group = new THREE.Group();
    group.name = 'scenery';
    // Materials of their own (context): the section plane clips only the unit's.
    const groundOpts = { context: true, ground: true };
    const add = (g, preset, colour, opts) => {
      const mesh = new THREE.Mesh(g, M().material(preset, colour, Object.assign({ context: true }, opts || {})));
      mesh.raycast = noRaycast;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    // The flat ground pieces, which the wet-ground reflection leaves out of its mirror image.
    const ground = [];
    // the ground height under the site plan (mm), 0 without terrain
    const H = X.terrain ? X.terrain.plan(n) : () => 0;
    // one triangulation of the ground for every flat piece (osm-ground.js tin)
    const T = X.terrain && Wiring.osmGround ? Wiring.osmGround.tin(H) : null;
    const lift = (geometry) => {
      if (!T) return geometry;
      const src = geometry.index ? geometry.toNonIndexed() : geometry;
      const g = new THREE.BufferGeometry();
      const pos = T.drape(Array.from(src.attributes.position.array));
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const nrm = new Float32Array(pos.length);
      for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.computeBoundingSphere();
      return g;
    };
    const site = spec.osm && osmRaw && Wiring.osmSite ? buildSite(spec, osmRaw, n, east, group, ground, H, X, T) : null;
    const keep = (item) => !(site && item.generic);
    const base = site && spec.osm.ground ? spec.osm.ground : spec.ground;
    if (X.terrain && site) {
      // the mapped area's unmapped ground on the same triangulation as the layers, the horizon beyond
      const L = 2432000;
      const sq = new THREE.PlaneGeometry(2 * L, 2 * L, 1, 1);
      sq.rotateX(-Math.PI / 2);
      sq.translate(0, -60, 0);
      ground.push(add(lift(sq), (spec.terrain && spec.terrain.surfaces && spec.terrain.surfaces.near) || 'paving', null, groundOpts));
      const t = X.terrain.mesh(n, (preset) => M().material(preset, null, groundOpts), Object.assign({ farOnly: true, hole: L / 1000 }, spec.terrain && spec.terrain.surfaces));
      t.children.forEach((m) => ground.push(m));
      group.add(t);
      // the ground the unit stands on, at the site height, over the deeper terrain grid
      const pad = spec.osm.pad;
      if (pad) {
        const w = pad.half * 2000;
        const cells = Math.round(pad.half * 2);
        const g = new THREE.PlaneGeometry(w, w, cells, cells);
        g.rotateX(-Math.PI / 2);
        g.translate(0, pad.y === undefined ? -5 : pad.y, 0);
        ground.push(add(lift(g), pad.material || 'concrete', null, Object.assign({ scale: pad.scale }, groundOpts)));
      }
    } else if (base) {
      const g = new THREE.CircleGeometry(base.radius, 128);
      g.rotateX(-Math.PI / 2);
      g.translate(0, base.y === undefined ? -20 : base.y, 0);
      ground.push(add(g, base.material || 'grass'));
    }
    (spec.areas || []).filter(keep).forEach((a) => ground.push(add(lift(flat(a.outline, a.y === undefined ? -4 : a.y)), a.material || 'concrete', a.colour, a.scale ? { scale: a.scale } : undefined)));
    (spec.lines || []).filter(keep).forEach((l) => ground.push(add(lift(band(l.points, l.width || 150, l.y === undefined ? -1 : l.y)), l.material || 'paint-yellow', l.colour)));

    // Edge lights: a short post with a lamp head that glows by night.
    const lamps = [];
    const halos = [];
    const lampMaterial = (colour) => {
      const m = new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.15, roughness: 0.3 });
      lamps.push(m);
      return m;
    };
    const halo = (x, y, z, colour, radius, power) => halos.push({ local: new THREE.Vector3(x, y, z), position: new THREE.Vector3(), colour: new THREE.Color(colour), radius, power });
    const post = new THREE.CylinderGeometry(25, 30, 1, 10);
    (spec.lights || []).filter(keep).forEach((row) => {
      const mat = lampMaterial(row.colour || '#2f6bff');
      const h = row.height || 350;
      const dx = row.to[0] - row.from[0];
      const dz = row.to[1] - row.from[1];
      const len = Math.hypot(dx, dz);
      const count = Math.max(1, Math.floor(len / (row.spacing || 30000)) + 1);
      for (let i = 0; i < count; i++) {
        const f = count > 1 ? i / (count - 1) : 0;
        const lamp = new THREE.Mesh(post, mat);
        lamp.scale.set(1, h, 1);
        lamp.position.set(row.from[0] + dx * f, h / 2, row.from[1] + dz * f);
        lamp.raycast = noRaycast;
        lamp.castShadow = true;
        group.add(lamp);
        halo(lamp.position.x, h, lamp.position.z, row.colour || '#2f6bff', 700, 0.6);
      }
    });

    // Light masts: pole, a lamp head and a spot light aimed at the apron (on by night).
    const masts = [];
    (spec.masts || []).filter(keep).forEach((m) => {
      const h = m.height || 20000;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(120, 220, h, 12), M().material('galvanised', null, { context: true }));
      pole.position.set(m.at[0], h / 2, m.at[1]);
      pole.raycast = noRaycast;
      pole.castShadow = true;
      group.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1600, 500, 700), lampMaterial(m.colour || '#fff1d6'));
      head.position.set(m.at[0], h, m.at[1]);
      head.raycast = noRaycast;
      group.add(head);
      halo(m.at[0], h - 300, m.at[1], m.colour || '#fff1d6', 5000, 1.4);
      // Inverse-square fall-off in scene units (mm): the intensity is set from the mast height,
      // so the apron under the mast is lit about like the unit and the light thins out with
      // distance instead of flooding the whole range evenly.
      const spot = new THREE.SpotLight(m.colour || '#fff1d6', 0, h * 6, 0.75, 0.6, 2);
      spot.userData.height = h;
      spot.position.set(m.at[0], h - 400, m.at[1]);
      spot.target.position.set(m.aim[0], 0, m.aim[1]);
      group.add(spot, spot.target);
      masts.push(spot);
    });

    // Distant hangars, their long side facing the site.
    (spec.hangars || []).filter(keep).forEach((h) => {
      const a = h.azimuth * R;
      const dir = [Math.cos(a) * n[0] + Math.sin(a) * east[0], Math.cos(a) * n[1] + Math.sin(a) * east[1]];
      const mesh = add(hangar(h), h.material || 'cladding', h.colour);
      mesh.receiveShadow = false;
      mesh.position.set(dir[0] * h.distance, 0, dir[1] * h.distance);
      mesh.rotation.y = Math.atan2(dir[0], dir[1]);
    });

    // Context only: the section caps leave every scenery piece alone (the flat areas are open
    // surfaces, which the stencil parity would take for solids).
    group.traverse((o) => { if (o.geometry) o.geometry.userData.open = true; });

    function lampsWorld() {
      group.updateMatrixWorld(true);
      halos.forEach((h) => h.position.copy(h.local).applyMatrix4(group.matrixWorld));
      return halos;
    }

    function setWeather(w) {
      const glow = w && typeof w.lights === 'number' ? w.lights : 0;
      lamps.forEach((m) => { m.emissiveIntensity = 0.15 + 2.5 * glow; });
      masts.forEach((s) => { s.intensity = 1.1 * s.userData.height * s.userData.height * glow; });
      if (site) site.built.setWeather(w);
    }

    // world to east-north metres for the orthophoto on the ground (follows the group)
    const toEN = new THREE.Matrix4().set(east[0] / 1000, 0, east[1] / 1000, 0, 0, 1, 0, 0, n[0] / 1000, 0, n[1] / 1000, 0, 0, 0, 0, 1);
    const inv = new THREE.Matrix4();
    const syncOrtho = () => {
      if (!X.ortho || !Wiring.siteOrtho) return;
      group.updateMatrixWorld();
      Wiring.siteOrtho.setFrame(inv.copy(group.matrixWorld).invert().premultiply(toEN));
    };

    return {
      group, masts, setWeather, lamps: lampsWorld, ground, site, syncOrtho,
      setWind: (dir, speed) => {
        if (!site) return;
        site.built.setWind(dir, speed);
        site.grass.setWind(dir, speed);
      },
      update: (camera) => {
        if (!site) return;
        site.trees.update(camera);
        site.traffic.update(camera);
        site.grass.update(camera);
      },
      tick: (t) => { if (site) site.grass.tick(t); },
      setDryness: (d) => {
        if (M() && M().setDryness) M().setDryness(d);
        if (site) site.grass.setDryness(d);
      },
      animated: () => !!site && site.grass.animated()
    };
  }

  // The site from the OpenStreetMap extract: ground, buildings, lights, trees, aircraft, grass.
  function buildSite(spec, raw, n, east, group, ground, H, X, T) {
    const o = spec.osm;
    // raw: the extract, or { main, detail } with the near-field detail (drawn within detail.radius)
    let features = Wiring.osmSite.parse(raw.main || raw, spec.location, n, o.radius || 2000);
    if (raw.detail && o.detail) features = Wiring.osmSite.merge(features, Wiring.osmSite.parse(raw.detail, spec.location, n, o.detail.radius || 300));
    const material = (preset, opts) => M().material(preset, null, Object.assign({ context: true }, opts || {}));
    const groundMaterial = (preset) => M().material(preset, null, { context: true, ground: true });
    // the orthophoto at a point of the plan (mm), or null
    const photo = X.ortho ? (x, z) => X.ortho.sample((x * east[0] + z * east[1]) / 1000, (x * n[0] + z * n[1]) / 1000) : null;
    const flatGround = Wiring.osmGround.build(features, o, groundMaterial, { north: n, east, height: X.terrain ? H : null, tin: T, photo });
    flatGround.meshes.forEach((m) => {
      group.add(m);
      ground.push(m);
    });
    // the buildings measured from the surface model (tools/building-heights.js), by way id
    const measured = X.buildings && X.buildings.buildings ? X.buildings.buildings : null;
    const built = Wiring.osmBuild.build(features, o, material, H, { photo, measured });
    const trees = Wiring.sceneryTrees.build(features, o.trees, H);
    // east-north metres and bearings in the site plan
    const plan = (E, N) => [(E * east[0] + N * n[0]) * 1000, (E * east[1] + N * n[1]) * 1000];
    const dir = (bearing) => {
      const b = (bearing * Math.PI) / 180;
      return [Math.sin(b) * east[0] + Math.cos(b) * n[0], Math.sin(b) * east[1] + Math.cos(b) * n[1]];
    };
    const traffic = Wiring.sceneryTraffic.build(features, o.traffic, { height: H, plan, dir, model: X.aircraft || null, photo });
    const surfaces = o.surfaces || {};
    const grassAreas = features.areas.filter((a) => ['landuse', 'natural', 'leisure', 'landcover'].some((k) => k in a.tags && surfaces[`${k}=${a.tags[k]}`] === 'grass'));
    const grass = Wiring.sceneryGrass.build(grassAreas, o.grass, H, photo);
    group.add(built.group, trees.group, traffic.group, grass.group);
    // the placement it was built for (the place tool moves the group from it)
    const location = { lat: spec.location.lat, lon: spec.location.lon };
    return { features, built, trees, traffic, grass, glow: built.glow, plan, dir, height: H, paintCheck: flatGround.paintCheck, photo, measured, location, home: spec.home, north: n };
  }

  return { build };
})();
