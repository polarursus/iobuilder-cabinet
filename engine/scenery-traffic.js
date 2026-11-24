window.Wiring = window.Wiring || {};

// Aircraft and ground vehicles of the rendered view: the project's aircraft model when it gives
// one (scenery-aircraft-model.js), else generic airliners built from primitives (two sizes,
// plain white with a grey belly: a lathed fuselage with an upswept tail, swept wings with two
// under-wing engines, tailplane, fin and gear; window rows and doors painted on a canvas); a
// pushback tug, a train of baggage carts and a service van. Aircraft stand on OpenStreetMap stand
// lines (aeroway=parking_position, osm-site.js) within
// the radius around the site: the nose wheel on the end of the line away from the taxiway, the
// nose along its last part; a stand is taken by a fixed share (occupancy, decided by its id), the
// size from the room to the next stand, none where it would reach the site or another aircraft.
//   build(features, rules, env) -> { group, stands: [{ at, dir, size }], update(camera) }
//   rules: { radius m, occupancy 0..1, keepClear m, model: { nearRange m }, vehicles: [{ kind: tug |
//   cart | van, en: [E, N] m or at: [x, z] mm, heading deg or dir: [x, z] (where its front points) }] }
//   With env.model (the user's aircraft model) every placed aircraft is that model instead of the
//   generic airliner. With env.photo (the site's orthophoto, (x, z) plan mm -> [r, g, b] or null)
//   a stand the photo covers is taken where the photo shows an aircraft on it (a white fuselage
//   along the stand line, its length giving the size), and the generic vehicles (the tug and
//   carts at the stands, the parked cars and equipment, the project's vehicles) are left out: the
//   photo shows the real ones (rules.photo: { vehicles: true } keeps them).
Wiring.sceneryTraffic = (function () {
  'use strict';

  const MM = 1000;
  const SIZES = {
    narrow: { L: 37.6, S: 35.8, D: 3.95, fin: 6.2, belly: 1.3, gearTrack: 7.6, wheels: 2, engineD: 2.1 },
    wide: { L: 63.7, S: 60.3, D: 5.96, fin: 9.5, belly: 2.2, gearTrack: 10.9, wheels: 4, engineD: 3.3 }
  };

  const hash = (v) => {
    let h = 2166136261;
    const s = String(v);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return ((h >>> 0) % 100000) / 100000;
  };

  // Fuselage paint: u around (0 at the side, see below), v from tail to nose.
  function fuselageTexture() {
    const W = 512;
    const H = 1024;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#f4f5f5';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#c9ccd0';
    g.fillRect(W * 0.14, 0, W * 0.22, H);
    // window rows on both sides (u 0.524 and 0.976), cockpit (u 0.62 to 0.88 near the nose)
    g.fillStyle = '#2b3138';
    [0.524, 0.976].forEach((u) => {
      for (let v = 0.16; v < 0.86; v += 0.0105) g.fillRect(W * u - 3, H * (1 - v) - 4, 6, 7);
    });
    g.fillRect(W * 0.62, H * (1 - 0.968), W * 0.26, H * 0.012);
    g.strokeStyle = '#9da3a9';
    g.lineWidth = 2;
    [0.524, 0.976].forEach((u) => [0.87, 0.22].forEach((v) => g.strokeRect(W * u - 10, H * (1 - v) - 20, 20, 34)));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  // A tapered slab from a root and a tip section: each [leading x, trailing x, y, z, thickness].
  function slab(root, tip, vertical) {
    const P = (s, top) => {
      const [le, te, y, z, th] = s;
      const o = (top ? 0.5 : -0.5) * th;
      return vertical ? [[le, y, z + o], [te, y, z + o]] : [[le, y + o, z], [te, y + o, z]];
    };
    const rt = P(root, true);
    const rb = P(root, false);
    const tt = P(tip, true);
    const tb = P(tip, false);
    const pos = [];
    const face = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    face(rt[0], tt[0], tt[1], rt[1]);
    face(rb[0], rb[1], tb[1], tb[0]);
    face(rt[0], rb[0], tb[0], tt[0]);
    face(rt[1], tt[1], tb[1], rb[1]);
    face(tt[0], tb[0], tb[1], tt[1]);
    face(rt[0], rt[1], rb[1], rb[0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }

  function mergeAll(list) {
    const parts = list.map((g) => {
      const x = g.index ? g.toNonIndexed() : g;
      if (!x.attributes.normal) x.computeVertexNormals();
      return x;
    });
    const g = new THREE.BufferGeometry();
    ['position', 'normal'].forEach((k) => {
      const n = parts.reduce((s, p) => s + p.attributes[k].array.length, 0);
      const arr = new Float32Array(n);
      let o = 0;
      parts.forEach((p) => {
        arr.set(p.attributes[k].array, o);
        o += p.attributes[k].array.length;
      });
      g.setAttribute(k, new THREE.BufferAttribute(arr, 3));
    });
    g.computeBoundingSphere();
    return g;
  }

  // An airliner in metres, nose towards +x, the origin under the nose wheel on the ground.
  function airliner(k) {
    const { L, S, D, fin, belly } = k;
    const R = D / 2;
    const cy = belly + R;
    const prof = [];
    for (let i = 0; i <= 48; i++) {
      const x = (i / 48) * L;
      let r;
      if (x < 0.3 * L) r = R * (0.12 + 0.88 * Math.sqrt(Math.sin(((x / (0.3 * L)) * Math.PI) / 2)));
      else if (x < 0.88 * L) r = R;
      else r = R * Math.sqrt(Math.max(0, 1 - Math.pow((x - 0.88 * L) / (0.12 * L), 2)));
      prof.push(new THREE.Vector2(Math.max(r, 0.001), x));
    }
    const body = new THREE.LatheGeometry(prof, 40);
    body.rotateZ(-Math.PI / 2);
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const t = Math.max(0, (0.32 * L - x) / (0.32 * L));
      p.setY(i, p.getY(i) * (1 - 0.25 * t) + cy + t * t * R * 0.55);
    }
    body.computeVertexNormals();
    const xr = 0.4 * L;
    const cr = 0.19 * L;
    const half = S / 2;
    const sweep = Math.tan((27 * Math.PI) / 180);
    const dih = Math.tan((5 * Math.PI) / 180);
    const wy = cy - 0.45 * R;
    const wing = (side) => slab([xr + cr, xr, wy, side * R * 0.8, 0.14 * cr], [xr + cr - half * sweep - 0.28 * cr * 0.2, xr + cr - half * sweep - 0.28 * cr, wy + half * dih, side * half, 0.04 * cr]);
    const ht = 0.17 * L;
    const tail = (side) => slab([0.13 * L, 0.04 * L, cy + 0.35 * R, side * R * 0.3, 0.04 * L], [0.13 * L - ht * 0.6, 0.13 * L - ht * 0.6 - 0.04 * L, cy + 0.45 * R + ht * 0.06, side * ht, 0.012 * L]);
    const finG = slab([0.17 * L, 0.03 * L, cy + 0.6 * R, 0, 0.022 * L], [0.03 * L, -0.03 * L, cy + 0.6 * R + fin, 0, 0.008 * L], true);
    // The fin's tip section lies at the root's y + fin: a vertical slab is made with y as the span.
    const engines = [];
    const dark = [];
    const gear = [];
    const eD = k.engineD;
    [1, -1].forEach((side) => {
      const ez = side * 0.34 * half;
      const ex = xr + cr - Math.abs(ez) * sweep + 0.25 * cr;
      const ey = wy + Math.abs(ez) * dih - 0.75 * eD;
      const n = new THREE.CylinderGeometry(eD / 2, eD * 0.42, 0.11 * L, 20, 1, true);
      n.rotateZ(-Math.PI / 2);
      n.translate(ex, ey, ez);
      engines.push(n);
      const inlet = new THREE.CircleGeometry(eD * 0.46, 20);
      inlet.rotateY(Math.PI / 2);
      inlet.translate(ex + 0.05 * L, ey, ez);
      dark.push(inlet);
      const pylon = slab([ex + 0.03 * L, ex - 0.06 * L, ey + eD * 0.4, ez, 0.25], [ex + 0.0 * L, ex - 0.07 * L, wy + Math.abs(ez) * dih, ez, 0.2], true);
      engines.push(pylon);
      // main gear: a leg and its wheels
      const gx = xr + 0.3 * cr;
      const gz = side * k.gearTrack / 2;
      const leg = new THREE.CylinderGeometry(0.18, 0.18, belly + 0.4, 8);
      leg.translate(gx, (belly + 0.4) / 2, gz);
      gear.push(leg);
      for (let w = 0; w < k.wheels; w++) {
        const wh = new THREE.CylinderGeometry(0.58, 0.58, 0.4, 16);
        wh.rotateX(Math.PI / 2);
        wh.translate(gx + (k.wheels > 2 ? (w < 2 ? -0.7 : 0.7) : 0), 0.58, gz + (w % 2 ? 0.45 : -0.45));
        dark.push(wh);
      }
    });
    const nx = 0.89 * L;
    const nLeg = new THREE.CylinderGeometry(0.12, 0.12, belly + 0.5, 8);
    nLeg.translate(nx, (belly + 0.5) / 2, 0);
    gear.push(nLeg);
    [-0.25, 0.25].forEach((z) => {
      const wh = new THREE.CylinderGeometry(0.38, 0.38, 0.25, 14);
      wh.rotateX(Math.PI / 2);
      wh.translate(nx, 0.38, z);
      dark.push(wh);
    });
    const shift = (g) => g.translate(-nx, 0, 0);
    [body].concat(engines, dark, gear).forEach(shift);
    const wings = mergeAll([wing(1), wing(-1), tail(1), tail(-1)].map(shift));
    shift(finG);
    return { body, fin: finG, wings, engines: mergeAll(engines), dark: mergeAll(dark), gear: mergeAll(gear), length: L, span: S };
  }

  // Ground vehicles in metres, front towards +x, on the ground.
  function boxes(list) {
    return mergeAll(list.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)));
  }
  const VEHICLES = {
    tug: () => ({ paint: boxes([[5.6, 1.1, 2.5, 0, 0.45, 0], [1.4, 0.9, 1.6, -1.8, 1.55, 0]]), glass: boxes([[1.3, 0.55, 1.62, -1.8, 1.75, 0]]), dark: wheels(4, 2.0, 2.4, 0.5) }),
    cart: () => ({ paint: boxes([[3.0, 0.15, 1.5, 0, 0.55, 0], [3.0, 1.2, 0.05, 0, 0.7, 0.72], [3.0, 1.2, 0.05, 0, 0.7, -0.72], [0.05, 1.2, 1.5, 1.48, 0.7, 0]]), glass: boxes([[3.0, 0.06, 1.55, 0, 1.92, 0]]), dark: wheels(4, 1.0, 1.3, 0.25) }),
    van: () => ({ paint: boxes([[5.4, 1.9, 2.0, 0, 0.45, 0]]), glass: boxes([[0.06, 0.7, 1.8, 2.71, 1.45, 0], [1.2, 0.55, 2.02, 1.9, 1.55, 0]]), dark: wheels(4, 1.8, 1.7, 0.35) }),
    car: () => ({ paint: boxes([[4.4, 0.75, 1.8, 0, 0.3, 0], [2.3, 0.55, 1.62, -0.25, 1.05, 0]]), glass: boxes([[2.1, 0.45, 1.66, -0.25, 1.08, 0]]), dark: wheels(4, 2.7, 1.55, 0.32) }),
    dolly: () => ({ paint: boxes([[3.4, 0.2, 2.4, 0, 0.42, 0], [0.4, 0.5, 0.4, 1.9, 0.2, 0]]), dark: wheels(4, 2.6, 2.0, 0.22) }),
    container: () => ({ paint: boxes([[1.53, 1.63, 2.0, 0, 0.62, 0]]) })
  };
  function wheels(n, base, track, r) {
    const list = [];
    for (let i = 0; i < n; i++) {
      const w = new THREE.CylinderGeometry(r, r, 0.3, 12);
      w.rotateX(Math.PI / 2);
      w.translate((i < 2 ? 1 : -1) * base / 2, r, (i % 2 ? 1 : -1) * track / 2);
      list.push(w);
    }
    return mergeAll(list);
  }

  // What the photo shows along a stand line, from the nose wheel back: null where it does not
  // cover the stand, else the longest run (m) of fuselage white (bright, unsaturated) on the axis.
  function photoFuselage(s, photo) {
    if (!photo) return null;
    let best = 0;
    let run = 0;
    for (let d = -2; d >= -70; d--) {
      const c = photo(s.at[0] + s.dir[0] * d * MM, s.at[1] + s.dir[1] * d * MM);
      if (!c) return d > -40 ? null : best;
      const white = Math.min(c[0], c[1], c[2]) >= 200 && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) <= 30;
      run = white ? run + 1 : 0;
      best = Math.max(best, run);
    }
    return best;
  }

  function stands(features, rules, photo) {
    const S = Wiring.osmSite;
    const r = Object.assign({ radius: 700, occupancy: 0.6, keepClear: 30 }, rules || {});
    const taxi = features.lines.filter((l) => l.tags.aeroway === 'taxiway' || l.tags.aeroway === 'taxilane');
    const far = (p) => taxi.reduce((m, l) => Math.min(m, S.distToLine(p, l.points).d), Infinity);
    const seen = new Set();
    const list = [];
    features.lines.forEach((l) => {
      if (l.tags.aeroway !== 'parking_position' || l.points.length < 2) return;
      const ref = l.tags.ref || l.tags.name;
      if (ref && seen.has(ref)) return;
      if (ref) seen.add(ref);
      let pts = l.points;
      if (far(pts[0]) > far(pts[pts.length - 1])) pts = pts.slice().reverse();
      const end = pts[pts.length - 1];
      if (Math.hypot(end[0], end[1]) > r.radius * MM) return;
      let k = pts.length - 2;
      while (k > 0 && Math.hypot(end[0] - pts[k][0], end[1] - pts[k][1]) < 20 * MM) k--;
      const dx = end[0] - pts[k][0];
      const dz = end[1] - pts[k][1];
      const l2 = Math.hypot(dx, dz) || 1;
      list.push({ id: l.id, at: end, dir: [dx / l2, dz / l2], named: !!ref });
    });
    // stand lines ending within 20 m of each other are variants of one stand (the named one kept)
    list.sort((a, b) => (b.named ? 1 : 0) - (a.named ? 1 : 0));
    for (let i = 0; i < list.length; i++) {
      for (let j = list.length - 1; j > i; j--) {
        if (Math.hypot(list[i].at[0] - list[j].at[0], list[i].at[1] - list[j].at[1]) < 20 * MM) list.splice(j, 1);
      }
    }
    // size from the room to the next stand, then greedy placement nearest the site first
    list.forEach((s) => {
      s.room = list.reduce((m, o) => (o === s ? m : Math.min(m, Math.hypot(o.at[0] - s.at[0], o.at[1] - s.at[1]))), Infinity) / MM;
    });
    list.sort((a, b) => Math.hypot(a.at[0], a.at[1]) - Math.hypot(b.at[0], b.at[1]));
    const placed = [];
    list.forEach((s) => {
      const seen = photoFuselage(s, photo);
      if (seen === null ? hash(s.id) > r.occupancy : seen < 12) return;
      if (s.room < 36) return;
      const size = s.room > 62 && (seen === null || seen > 45) ? 'wide' : 'narrow';
      s.photo = seen !== null;
      const k = SIZES[size];
      const c = [s.at[0] - s.dir[0] * k.L * 0.4 * MM, s.at[1] - s.dir[1] * k.L * 0.4 * MM];
      const rad = (k.S / 2) * MM;
      if (Math.hypot(c[0], c[1]) < rad + r.keepClear * MM) return;
      if (placed.some((p) => Math.hypot(p.c[0] - c[0], p.c[1] - c[1]) < (rad + p.rad) * 0.9)) return;
      placed.push(Object.assign(s, { size, c, rad }));
    });
    return placed;
  }

  // env: { height(x, z) mm (the ground), plan(E, N) -> [x, z] mm, dir(bearing deg) -> [x, z],
  // model: the loaded aircraft model (scenery-aircraft-model.js) or null }
  function build(features, rules, env) {
    const group = new THREE.Group();
    group.name = 'traffic';
    const r = rules || {};
    const E = env || {};
    const H = E.height || (() => 0);
    let lod = null;
    const photo = E.photo || null;
    const list = stands(features, r, photo);
    const vehicles = !photo || !!(r.photo && r.photo.vehicles);
    // Both sides drawn: the primitives are not all wound alike.
    const mats = {
      body: new THREE.MeshStandardMaterial({ map: fuselageTexture(), roughness: 0.32, metalness: 0.05 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf2f3f3, roughness: 0.32, metalness: 0.05 }),
      grey: new THREE.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.38, metalness: 0.35 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xa9aeb3, roughness: 0.3, metalness: 0.8 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.7 }),
      gse: new THREE.MeshStandardMaterial({ color: 0xd9b23a, roughness: 0.5 }),
      cart: new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.55, metalness: 0.3 }),
      van: new THREE.MeshStandardMaterial({ color: 0xf0f0ee, roughness: 0.35 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x1c2329, roughness: 0.08, metalness: 0.2 })
    };
    Object.values(mats).forEach((m) => { m.side = THREE.DoubleSide; });
    const instanced = (geo, mat, items) => {
      if (!items.length) return;
      const m = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach((mx, i) => m.setMatrixAt(i, mx));
      m.computeBoundingSphere();
      m.castShadow = true;
      m.receiveShadow = true;
      m.raycast = () => {};
      group.add(m);
    };
    const place = (x, z, dir, scale) => {
      const yaw = Math.atan2(-dir[1], dir[0]);
      return new THREE.Matrix4().compose(new THREE.Vector3(x, H(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(scale, scale, scale));
    };
    // with the model, every stand gets it (near and far level of detail)
    if (E.model) {
      lod = Wiring.sceneryAircraftModel.instanced(E.model, list.map((st) => place(st.at[0], st.at[1], st.dir, MM)), (r.model && r.model.nearRange ? r.model.nearRange : 250) * MM);
      group.add(lod.group);
    }
    const gse = { tug: [], cart: [], van: [] };
    ['narrow', 'wide'].forEach((size) => {
      const mine = list.filter((s) => s.size === size);
      if (!mine.length) return;
      if (!E.model) {
        const a = airliner(SIZES[size]);
        const mx = mine.map((st) => place(st.at[0], st.at[1], st.dir, MM));
        instanced(a.body, mats.body, mx);
        instanced(a.fin, mats.white, mx);
        instanced(a.wings, mats.grey, mx);
        instanced(a.engines, mats.white, mx);
        instanced(a.gear, mats.metal, mx);
        instanced(a.dark, mats.dark, mx);
      }
      // a tug ahead of the nose and carts beside the aft hold on some stands
      if (!vehicles) return;
      mine.forEach((s) => {
        const h = hash(`${s.id}gse`);
        const side = [-s.dir[1], s.dir[0]];
        const at = (along, across) => [s.at[0] + (s.dir[0] * along + side[0] * across) * MM, s.at[1] + (s.dir[1] * along + side[1] * across) * MM];
        if (h < 0.6) {
          const p = at(6, 0);
          gse.tug.push(place(p[0], p[1], [-s.dir[0], -s.dir[1]], MM));
        }
        if (h > 0.3) {
          for (let c = 0; c < 3; c++) {
            const p = at(-SIZES[size].L * 0.62 - c * 3.6, SIZES[size].D / 2 + 3.5);
            gse.cart.push(place(p[0], p[1], s.dir, MM));
          }
        }
      });
    });
    (vehicles ? r.vehicles || [] : []).forEach((v) => {
      const at = v.en && E.plan ? E.plan(v.en[0], v.en[1]) : v.at;
      const dir = v.heading !== undefined && E.dir ? E.dir(v.heading) : v.dir || [1, 0];
      if (gse[v.kind] && at) gse[v.kind].push(place(at[0], at[1], dir, MM));
    });
    // parked cars and ground equipment in the parking places near the site
    const filled = r.fill && vehicles ? fill(features, r.fill, place, H, gse) : { cars: [], dollies: [], containers: [] };
    Object.keys(gse).forEach((kind) => {
      if (!gse[kind].length) return;
      const v = VEHICLES[kind]();
      instanced(v.paint, kind === 'tug' ? mats.gse : kind === 'cart' ? mats.cart : mats.van, gse[kind]);
      instanced(v.glass, kind === 'cart' ? mats.dark : mats.glass, gse[kind]);
      instanced(v.dark, mats.dark, gse[kind]);
    });
    if (filled.cars.length) {
      const car = VEHICLES.car();
      const body = new THREE.InstancedMesh(car.paint, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.4, side: THREE.DoubleSide }), filled.cars.length);
      const palette = ['#f2f2f0', '#c9ccd0', '#8e9399', '#2b2e33', '#1a1c1f', '#2f4a73', '#7a1f22', '#4d5a46', '#d8d2c4'];
      const c = new THREE.Color();
      filled.cars.forEach((x, i) => {
        body.setMatrixAt(i, x.m);
        body.setColorAt(i, c.set(palette[Math.floor(x.k * palette.length) % palette.length]));
      });
      body.castShadow = true;
      body.receiveShadow = true;
      body.raycast = () => {};
      body.computeBoundingSphere();
      group.add(body);
      instanced(car.glass, mats.glass, filled.cars.map((x) => x.m));
      instanced(car.dark, mats.dark, filled.cars.map((x) => x.m));
    }
    if (filled.dollies.length) {
      const d = VEHICLES.dolly();
      instanced(d.paint, mats.cart, filled.dollies);
      instanced(d.dark, mats.dark, filled.dollies);
    }
    if (filled.containers.length) instanced(VEHICLES.container().paint, mats.metal, filled.containers);
    return { group, stands: list, filled: { cars: filled.cars.length, dollies: filled.dollies.length, containers: filled.containers.length, carts: gse.cart.length, fromPhoto: list.filter((x) => x.photo).length }, update: (camera) => { if (lod) lod.update(camera); } };
  }

  // Parking places near the site filled, by a fixed seed: cars in the mapped parking spaces and
  // along landside parking aisles, ground equipment (container dollies, some loaded, and baggage
  // carts) along airside aisles (an aisle on an apron or near a taxiway). Display only.
  function fill(features, f, place, H, gse) {
    const S = Wiring.osmSite;
    const R = (f.radius || 300) * MM;
    const near = (p) => Math.hypot(p[0], p[1]) < R;
    const aprons = features.areas.filter((a) => a.tags.aeroway === 'apron').map((a) => Object.assign({ b: S.bounds(a.rings[0]) }, a));
    const air = features.lines.filter((l) => /^(taxiway|taxilane)$/.test(l.tags.aeroway || ''));
    const airside = (p) => aprons.some((a) => p[0] >= a.b[0] && p[0] <= a.b[2] && p[1] >= a.b[1] && p[1] <= a.b[3] && S.inArea(p, a)) || air.some((l) => S.distToLine(p, l.points).d < 40 * MM);
    let seed = 12345;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const out = { cars: [], dollies: [], containers: [] };
    const taken = [];
    const free = (p, d) => !taken.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < d);
    // mapped spaces: a car across the space's long side
    features.areas.forEach((a) => {
      if (a.tags.amenity !== 'parking_space') return;
      const ring = a.rings[0];
      const c = ring.reduce((m, [x, z]) => [m[0] + x / ring.length, m[1] + z / ring.length], [0, 0]);
      if (!near(c) || rnd() > (f.cars || 0.85)) return;
      let best = [1, 0];
      let len = 0;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l > len) {
          len = l;
          best = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
        }
      });
      taken.push(c);
      out.cars.push({ m: place(c[0], c[1], rnd() < 0.5 ? best : [-best[0], -best[1]], MM), k: rnd() });
    });
    // aisles: bays on both sides, nose to the aisle
    features.lines.forEach((l) => {
      if (l.tags.service !== 'parking_aisle' || !l.points.some(near)) return;
      const side = airside(l.points[Math.floor(l.points.length / 2)]);
      const w = (parseFloat(l.tags.width) || 5) * MM;
      const pitch = (side ? 2.9 : 2.6) * MM;
      for (let i = 1; i < l.points.length; i++) {
        const a = l.points[i - 1];
        const b = l.points[i];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        const n = [-d[1], d[0]];
        for (let s = pitch / 2; s < len; s += pitch) {
          [1, -1].forEach((sg) => {
            const off = w / 2 + (side ? 3.0 : 2.6) * MM;
            const p = [a[0] + d[0] * s + n[0] * off * sg, a[1] + d[1] * s + n[1] * off * sg];
            if (!near(p) || !free(p, 2200)) return;
            taken.push(p);
            if (side) {
              const r = rnd();
              if (r > (f.gse || 0.7)) return;
              if (r < 0.45) {
                const m = place(p[0], p[1], [n[0] * sg, n[1] * sg], MM);
                out.dollies.push(m);
                if (rnd() < 0.55) out.containers.push(m);
              } else gse.cart.push(place(p[0], p[1], [n[0] * sg, n[1] * sg], MM));
            } else if (rnd() < (f.cars || 0.85)) {
              out.cars.push({ m: place(p[0], p[1], [-n[0] * sg, -n[1] * sg], MM), k: rnd() });
            }
          });
        }
      }
    });
    return out;
  }

  return { build, airliner, stands };
})();
