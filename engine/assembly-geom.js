window.Wiring = window.Wiring || {};

// three.js geometry of the parts of a site assembly (cabinet3d-assembly.js), from plain specs in
// the assembly frame (mm, Y up). Angles in degrees; phi = 0 is +z, phi = 90 is +x (x = r sin phi,
// z = r cos phi, as THREE.LatheGeometry). Every spec may carry rotY (degrees, about the Y axis
// through the origin, after it is built) and move [dx, dy, dz] (after rotY).
//   box   [x0, x1, y0, y1, z0, z1]
//   cyl   { r, a: [x, y, z], b: [x, y, z] }              solid cylinder from a to b
//   pipe  { rIn, rOut, a, b }                            hollow cylinder from a to b
//   ring  { rIn, rOut, y0, y1, phi: [start, length], cuts: [{ y0, y1, gap: [from, to] }],
//           slope: { deg, phi, at, whole } }
//         annulus about the Y axis (rIn 0 = disc), an arc when phi is given, with openings; with
//         a slope the top is the plane through y1 at distance at (default rOut) from the axis
//         towards slope.phi, falling at deg away from it: the ring stretches from y0, or moves
//         down as a whole (whole: true, a sloped slab of the same thickness)
//   plate { outline: [[u, v], ...], holes: [[[u, v], ...]], axis: 'x' | 'y' | 'z', at, t }
//         flat outline with holes, t thick from at along the axis; (u, v) = (x, z) for 'y',
//         (x, y) for 'z', (z, y) for 'x'
//   tube  { points: [[x, y, z], ...], r, curve }          round section along the points, through
//         them as a centripetal Catmull-Rom curve when curve is true
//   mesh  { points: [[x, y, z], ...], faces: [[i, j, k(, l)], ...] }  triangles or quads by point
//         index, for shapes the others cannot make (a view frustum)
Wiring.assemblyGeom = (function () {
  'use strict';

  const D2R = Math.PI / 180;
  const V = (p) => new THREE.Vector3(p[0], p[1], p[2]);

  function lathe(rIn, rOut, y0, y1, start, length) {
    const pts = [[rIn, y0], [rOut, y0], [rOut, y1], [rIn, y1], [rIn, y0]].map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(pts, Math.max(6, Math.ceil(length / 4)), start * D2R, length * D2R);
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
      const gaps = cuts.filter((c) => c.y0 <= mid && c.y1 >= mid).map((c) => c.gap);
      freeRanges(start, length, gaps).forEach(([a, b]) => parts.push(lathe(s.rIn, s.rOut, ya, yb, a, b - a)));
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
    return new THREE.TubeGeometry(path, Math.max(24, pts.length * 12), s.r, 16, false);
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
    return g;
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
    else list = [];
    list.forEach((g) => {
      if (spec.rotY) g.rotateY(spec.rotY * D2R);
      if (spec.move) g.translate(spec.move[0], spec.move[1], spec.move[2]);
    });
    return list;
  }

  const materials = new Map();

  function material(colour, alpha) {
    const key = `${colour}|${alpha === undefined ? 1 : alpha}`;
    if (!materials.has(key)) {
      const see = alpha !== undefined && alpha < 1;
      materials.set(key, new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide, transparent: see, opacity: see ? alpha : 1, depthWrite: !see }));
    }
    return materials.get(key);
  }

  function edgeMaterial() {
    if (!materials.has('edges')) materials.set('edges', new THREE.LineBasicMaterial({ color: 0x59616a, transparent: true, opacity: 0.5 }));
    return materials.get('edges');
  }

  // Group of the part's meshes, in world coordinates (item.frame: column-major 4 x 4 matrix of
  // the assembly frame); edges unless item.edges is false.
  function object(item) {
    const group = new THREE.Group();
    const m = new THREE.Matrix4().fromArray(item.frame);
    item.prims.forEach((spec) => build(spec).forEach((g) => {
      g.applyMatrix4(m);
      const mesh = new THREE.Mesh(g, material(spec.colour || item.fill, spec.alpha !== undefined ? spec.alpha : item.alpha));
      if (item.edges !== false) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edgeMaterial()));
      group.add(mesh);
    }));
    if (item.meta) group.userData.meta = Object.assign({ fill: item.fill }, item.meta);
    return group;
  }

  return { build, object, material };
})();
