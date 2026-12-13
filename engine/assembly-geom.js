window.Wiring = window.Wiring || {};

// three.js geometry of the parts of a site assembly (cabinet3d-assembly.js), from plain specs in
// the assembly frame (mm, Y up). Angles in degrees; phi = 0 is +z, phi = 90 is +x (x = r sin phi,
// z = r cos phi, as THREE.LatheGeometry). Every spec may carry rotY (degrees, about the Y axis
// through the origin, after it is built) and move [dx, dy, dz] (after rotY).
//   box   [x0, x1, y0, y1, z0, z1]
//   cyl   { r, a: [x, y, z], b: [x, y, z] }              solid cylinder from a to b
//   pipe  { rIn, rOut, a, b }                            hollow cylinder from a to b
//   ring  { rIn, rOut, y0, y1, phi: [start, length], cuts: [{ y0, y1, gap: [from, to] }],
//           slope: { deg, phi, at, whole }, step }
//         annulus about the Y axis (rIn 0 = disc), an arc when phi is given, with openings (a
//         cut { y0, y1, half, phi } instead of gap is straight-sided: it takes out what lies
//         within half of the plane through the axis towards phi, on that side); with
//         a slope the top is the plane through y1 at distance at (default rOut) from the axis
//         towards slope.phi, falling at deg away from it: the ring stretches from y0, or moves
//         down as a whole (whole: true, a sloped slab of the same thickness); step splits the
//         walls into bands of that height (for a clip)
//   plate { outline: [[u, v], ...], holes: [[[u, v], ...]], axis: 'x' | 'y' | 'z', at, t }
//         flat outline with holes, t thick from at along the axis; (u, v) = (x, z) for 'y',
//         (x, y) for 'z', (z, y) for 'x'
//   tube  { points: [[x, y, z], ...], r, curve }          round section along the points, through
//         them as a centripetal Catmull-Rom curve when curve is true (open ends)
//   (a site item's face: the printed face of a marking, laid on its ring patches)
//   mesh  { points: [[x, y, z], ...], faces: [[i, j, k(, l)], ...] }  triangles or quads by point
//         index, for shapes the others cannot make (a view frustum); taken as open
//   loft  { sections, span, holes, step }  a wall about an axis along z whose section changes
//         with z, with openings (engine/loft-shape.js)
// Any spec may carry clip: [{ plane } | { cylY } | { cylZ }] (engine/loft-shape.js), applied after
// rotY and move: what lies beyond is cut away and the solid left open at the cut.
// Every geometry but tube, mesh and a clipped one is a closed solid; those carry userData.open.
Wiring.assemblyGeom = (function () {
  'use strict';

  const D2R = Math.PI / 180;
  const V = (p) => new THREE.Vector3(p[0], p[1], p[2]);

  function lathe(rIn, rOut, y0, y1, start, length, step) {
    // A step splits the walls into bands of that height (a clipped ring is cut on fine faces).
    const n = step ? Math.max(1, Math.ceil((y1 - y0) / step)) : 1;
    const up = [];
    for (let k = 1; k < n; k++) up.push(y0 + ((y1 - y0) * k) / n);
    const prof = [[rIn, y0], [rOut, y0], ...up.map((y) => [rOut, y]), [rOut, y1], [rIn, y1], ...up.slice().reverse().map((y) => [rIn, y]), [rIn, y0]];
    const pts = prof.map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, Math.max(6, Math.ceil(length / 4)), start * D2R, length * D2R);
    return length < 360 - 1e-6 ? closeEnds(g, rIn, rOut, y0, y1, start * D2R, (start + length) * D2R) : g;
  }

  // An arc of a lathe is open at its two end angles; the end faces are added so every ring
  // piece is a closed solid (the section caps of the 3D view count faces to tell inside from
  // outside). The end faces are wound like the lathe's own faces: the winding of a triangle on
  // the outer wall, against the radial direction, tells which way that is.
  function closeEnds(g, rIn, rOut, y0, y1, a0, a1) {
    const pos = g.attributes.position;
    const idx = g.index;
    const at = (i) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i);
    const count = idx ? idx.count : pos.count;
    let outward = 1;
    for (let i = 0; i + 2 < count; i += 3) {
      const v = [at(i), at(i + 1), at(i + 2)];
      if (!v.every((p) => Math.abs(Math.hypot(p.x, p.z) - rOut) < 1e-3)) continue;
      const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
      if (n.lengthSq() < 1e-12) continue;
      const c = v[0].clone().add(v[1]).add(v[2]);
      outward = Math.sign(n.x * c.x + n.z * c.z) || 1;
      break;
    }
    const positions = Array.from(pos.array);
    const normals = Array.from(g.attributes.normal.array);
    const uvs = Array.from(g.attributes.uv.array);
    const index = idx ? Array.from(idx.array) : Array.from({ length: pos.count }, (_, i) => i);
    [[a0, -1], [a1, 1]].forEach(([phi, dir]) => {
      const sn = Math.sin(phi);
      const cs = Math.cos(phi);
      const t = new THREE.Vector3(cs * dir, 0, -sn * dir);
      const q = [[rIn, y0], [rOut, y0], [rOut, y1], [rIn, y1]].map(([r, y]) => new THREE.Vector3(r * sn, y, r * cs));
      const n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0]));
      const order = n.dot(t) * outward >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      const base = positions.length / 3;
      q.forEach((p) => {
        positions.push(p.x, p.y, p.z);
        normals.push(t.x, t.y, t.z);
        uvs.push(0, 0);
      });
      order.forEach((k) => index.push(base + k));
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    out.setIndex(index);
    g.dispose();
    return out;
  }

  // Free angular ranges of [start, start + length] once the gaps are taken out (degrees).
  function freeRanges(start, length, gaps) {
    let ranges = [[start, start + length]];
    gaps.forEach(([a0, b0]) => {
      [-360, 0, 360].forEach((shift) => {
        const a = a0 + shift;
        const b = b0 + shift;
        ranges = ranges.flatMap(([s, e]) => {
          if (b <= s || a >= e) return [[s, e]];
          return [[s, a], [b, e]].filter(([u, v]) => v - u > 0.01);
        });
      });
    });
    return ranges;
  }

  // Moves the vertices of a ring piece under the sloped top plane (ring slope).
  function slopeTop(g, s) {
    const sl = s.slope;
    const t = Math.tan(sl.deg * D2R);
    const ux = Math.sin(sl.phi * D2R);
    const uz = Math.cos(sl.phi * D2R);
    const at = sl.at === undefined ? s.rOut : sl.at;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const drop = (at - (pos.getX(i) * ux + pos.getZ(i) * uz)) * t;
      const f = sl.whole ? 1 : Math.min(1, Math.max(0, (y - s.y0) / (s.y1 - s.y0)));
      pos.setY(i, y - drop * f);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }

  // Angular range of a straight-sided cut at radius r (degrees).
  function straightGap(c, r) {
    const a = Math.asin(Math.min(1, c.half / r)) / D2R;
    return [c.phi - a, c.phi + a];
  }

  // Moves the vertices of a lathe piece [a, b] whose end lies on a straight-sided cut so that
  // the end follows the cut's plane: per radius, the angles of the piece are stretched from
  // the cut's angle at that radius to the other end (no vertex crosses its neighbour).
  function straighten(g, a, b, ends) {
    if (!ends.a && !ends.b) return g;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 1e-6) continue;
      let ang = Math.atan2(x, z) / D2R;
      while (ang < a - 1e-3) ang += 360;
      while (ang > b + 1e-3) ang -= 360;
      const t = (ang - a) / (b - a);
      const na = ends.a ? ends.a(r) : a;
      const nb = ends.b ? ends.b(r) : b;
      const nang = (na + t * (nb - na)) * D2R;
      pos.setX(i, r * Math.sin(nang));
      pos.setZ(i, r * Math.cos(nang));
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }

  function ring(s) {
    const [start, length] = s.phi || [0, 360];
    const cuts = s.cuts || [];
    const ys = [...new Set([s.y0, s.y1, ...cuts.flatMap((c) => [c.y0, c.y1])])]
      .filter((y) => y >= s.y0 && y <= s.y1).sort((a, b) => a - b);
    const parts = [];
    for (let i = 0; i + 1 < ys.length; i++) {
      const ya = ys[i];
      const yb = ys[i + 1];
      if (yb - ya < 0.01) continue;
      const mid = (ya + yb) / 2;
      const here = cuts.filter((c) => c.y0 <= mid && c.y1 >= mid);
      // A straight-sided cut is narrowest in angle at rOut: the pieces are built to that and
      // their ends moved onto the cut's plane.
      const gaps = here.map((c) => (c.half !== undefined ? straightGap(c, s.rOut) : c.gap));
      const edgeAt = (ang, side) => {
        const c = here.find((k) => k.half !== undefined && [-360, 0, 360].some((d) => Math.abs(straightGap(k, s.rOut)[side] + d - ang) < 1e-6));
        if (!c) return null;
        const shift = [-360, 0, 360].find((d) => Math.abs(straightGap(c, s.rOut)[side] + d - ang) < 1e-6);
        return (r) => straightGap(c, Math.max(r, c.half))[side] + shift;
      };
      freeRanges(start, length, gaps).forEach(([a, b]) => {
        parts.push(straighten(lathe(s.rIn, s.rOut, ya, yb, a, b - a, s.step), a, b, { a: edgeAt(a, 1), b: edgeAt(b, 0) }));
      });
    }
    return s.slope ? parts.map((g) => slopeTop(g, s)) : parts;
  }

  // Cylinder of radius r (hollow from rIn) from a to b.
  function between(a, b, rOut, rIn) {
    const pa = V(a);
    const pb = V(b);
    const len = pa.distanceTo(pb);
    const g = rIn ? lathe(rIn, rOut, -len / 2, len / 2, 0, 360) : new THREE.CylinderGeometry(rOut, rOut, len, 32);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pb.clone().sub(pa).normalize());
    g.applyQuaternion(q);
    const c = pa.add(pb).multiplyScalar(0.5);
    g.translate(c.x, c.y, c.z);
    return g;
  }

  function plate(s) {
    const map = {
      y: (u, v) => new THREE.Vector2(u, -v),
      z: (u, v) => new THREE.Vector2(u, v),
      x: (u, v) => new THREE.Vector2(-u, v)
    }[s.axis || 'y'];
    const shape = new THREE.Shape(s.outline.map(([u, v]) => map(u, v)));
    (s.holes || []).forEach((h) => shape.holes.push(new THREE.Path(h.map(([u, v]) => map(u, v)))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: s.t, bevelEnabled: false, curveSegments: 24 });
    if (s.axis === 'x') {
      g.rotateY(Math.PI / 2);
      g.translate(s.at, 0, 0);
    } else if (s.axis === 'z') {
      g.translate(0, 0, s.at);
    } else {
      g.rotateX(-Math.PI / 2);
      g.translate(0, s.at, 0);
    }
    return g;
  }

  function tube(s) {
    const pts = s.points.map(V);
    let path;
    if (s.curve) {
      path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    } else {
      path = new THREE.CurvePath();
      for (let i = 0; i + 1 < pts.length; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    }
    const g = new THREE.TubeGeometry(path, Math.max(24, pts.length * 12), s.r, 16, false);
    g.userData.open = true;
    return g;
  }

  function mesh(s) {
    const pos = [];
    s.faces.forEach((f) => {
      const tris = f.length === 4 ? [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] : [f];
      tris.forEach((t) => t.forEach((i) => pos.push(...s.points[i])));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    g.userData.open = true;
    return g;
  }

  function loftGeom(s) {
    const LS = Wiring.loftShape;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(LS.triangles(LS.prepare(s)), 3));
    g.computeVertexNormals();
    return g;
  }

  function clipped(g, clips) {
    const src = g.index ? g.toNonIndexed() : g;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(Wiring.loftShape.clipTriangles(src.attributes.position.array, clips), 3));
    out.computeVertexNormals();
    out.userData.open = true;
    return out;
  }

  function build(spec) {
    let list;
    if (spec.box) {
      const [x0, x1, y0, y1, z0, z1] = spec.box;
      const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      list = [g];
    } else if (spec.cyl) list = [between(spec.cyl.a, spec.cyl.b, spec.cyl.r)];
    else if (spec.pipe) list = [between(spec.pipe.a, spec.pipe.b, spec.pipe.rOut, spec.pipe.rIn)];
    else if (spec.ring) list = ring(spec.ring);
    else if (spec.plate) list = [plate(spec.plate)];
    else if (spec.tube) list = [tube(spec.tube)];
    else if (spec.mesh) list = [mesh(spec.mesh)];
    else if (spec.loft && Wiring.loftShape) list = [loftGeom(spec.loft)];
    else list = [];
    list.forEach((g) => {
      if (spec.rotY) g.rotateY(spec.rotY * D2R);
      if (spec.move) g.translate(spec.move[0], spec.move[1], spec.move[2]);
    });
    return spec.clip && spec.clip.length && Wiring.loftShape ? list.map((g) => clipped(g, spec.clip)) : list;
  }

  const materials = new Map();

  // A named surface (cabinet3d-materials.js) when the part or the primitive gives one, or the
  // project or engine default for site parts; plain Lambert without the materials module.
  function material(colour, alpha, key) {
    const M = Wiring.cabinet3dMaterials;
    if (M) return M.material(key || M.keyFor(null, 'site'), colour, { opacity: alpha });
    const cacheKey = `${colour}|${alpha === undefined ? 1 : alpha}`;
    if (!materials.has(cacheKey)) {
      const see = alpha !== undefined && alpha < 1;
      materials.set(cacheKey, new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide, transparent: see, opacity: see ? alpha : 1, depthWrite: !see }));
    }
    return materials.get(cacheKey);
  }

  function edgeMaterial() {
    if (!materials.has('edges')) materials.set('edges', new THREE.LineBasicMaterial({ color: 0x59616a, transparent: true, opacity: 0.5 }));
    return materials.get('edges');
  }

  // Group of the part's meshes, in world coordinates (item.frame: column-major 4 x 4 matrix of
  // the assembly frame); edges unless item.edges is false.
  // The primitive's own frame on its geometry (material-details.js: edge wear, foam), for the
  // shapes that have one: boxes and plates by their bounds, rings by their radii and heights.
  function tagPrim(spec, g) {
    const T = Wiring.materialDetails;
    if (!T) return;
    if (spec.ring) {
      const r = spec.ring;
      T.tag(g, 'ring', { rIn: r.rIn || 0, rOut: r.rOut, y0: r.y0, y1: r.y1, offset: spec.move || [0, 0, 0] });
    } else if (spec.box || spec.plate) T.tag(g, 'box', {});
  }

  let hidden = null;
  const hiddenMaterial = () => hidden || (hidden = new THREE.MeshBasicMaterial({ visible: false }));

  function object(item) {
    const group = new THREE.Group();
    const m = new THREE.Matrix4().fromArray(item.frame);
    // A marking whose face is a sign cut to its shape shows only the face on its ring patches.
    const cut = !!(item.face && item.face.kind === 'sign');
    item.prims.forEach((spec, index) => build(spec).forEach((g) => {
      tagPrim(spec, g);
      g.applyMatrix4(m);
      const own = spec.material || item.material;
      const key = Wiring.cabinet3dMaterials ? Wiring.cabinet3dMaterials.keyFor(item.ref, 'site', own, index) : own;
      const hide = cut && spec.ring;
      const mesh = new THREE.Mesh(g, hide ? hiddenMaterial() : material(spec.colour || item.fill, spec.alpha !== undefined ? spec.alpha : item.alpha, key));
      if (item.edges !== false && !hide) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edgeMaterial()));
      group.add(mesh);
    }));
    // A marking's printed face (sticker-faces.js) on the outer face of each of its ring patches.
    if (item.face && Wiring.stickerFaces) {
      item.prims.filter((spec) => spec.ring && spec.ring.phi).forEach((spec) => {
        const face = Wiring.stickerFaces.ringFace(item.face, spec.ring);
        if (spec.rotY) face.geometry.rotateY(spec.rotY * D2R);
        if (spec.move) face.geometry.translate(spec.move[0], spec.move[1], spec.move[2]);
        face.geometry.applyMatrix4(m);
        group.add(face);
      });
    }
    if (item.meta) group.userData.meta = Object.assign({ fill: item.fill }, item.meta);
    return group;
  }

  return { build, object, material };
})();
