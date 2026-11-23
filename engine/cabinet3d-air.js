window.Wiring = window.Wiring || {};

// Air paths of a site assembly (cabinet3d-assembly.js) in the 3D view: each path is a thin tube
// with cone heads along its legs, drawn over everything so the loop reads through walls. Legs
// are straight point lists ({ pts }) or curves through control points ({ curve, samples }),
// all in the assembly frame; frame is its column-major matrix to the world.
Wiring.cabinet3dAir = (function () {
  'use strict';

  const COLOURS = { supply: 0x1766d6, return: 0xe2601a };
  const OTHER = 0x7d848c;

  function points(path, m) {
    const out = [];
    (path.legs || []).forEach((leg) => {
      let pts;
      if (leg.curve) {
        const c = new THREE.CatmullRomCurve3(leg.curve.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
        pts = c.getSpacedPoints(leg.samples || 12);
        if (leg.reverse) pts.reverse();
      } else {
        pts = leg.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      }
      if (leg.dy) pts.forEach((p) => { p.y += leg.dy; });
      pts.forEach((p) => out.push(p.applyMatrix4(m)));
    });
    return out.filter((p, i) => i === 0 || p.distanceTo(out[i - 1]) > 0.01);
  }

  function pointAt(pts, t) {
    const lens = [];
    for (let i = 0; i + 1 < pts.length; i++) lens.push(pts[i].distanceTo(pts[i + 1]));
    let d = t * lens.reduce((s, v) => s + v, 0);
    for (let i = 0; i < lens.length; i++) {
      if (d <= lens[i] || i === lens.length - 1) {
        const u = lens[i] ? Math.min(1, d / lens[i]) : 0;
        return { p: pts[i].clone().lerp(pts[i + 1], u), dir: pts[i + 1].clone().sub(pts[i]).normalize() };
      }
      d -= lens[i];
    }
    return null;
  }

  function material(colour) {
    return new THREE.MeshBasicMaterial({ color: colour, depthTest: false, transparent: true, opacity: 0.9 });
  }

  // Adds every path to group (hidden until the Air toggle shows it).
  function build(group, paths, frame) {
    const m = new THREE.Matrix4().fromArray(frame);
    paths.forEach((path) => {
      const pts = points(path, m);
      if (pts.length < 2) return;
      const mat = material(COLOURS[path.kind] || OTHER);
      const curve = new THREE.CurvePath();
      for (let i = 0; i + 1 < pts.length; i++) curve.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
      const r = path.thin ? 2.2 : 3.6;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(64, pts.length * 24), r, 8, false), mat);
      tube.renderOrder = 20;
      group.add(tube);
      (path.heads || [1]).forEach((t) => {
        const at = pointAt(pts, t);
        if (!at) return;
        const h = path.thin ? 16 : 24;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(path.thin ? 6 : 9, h, 16), mat);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), at.dir);
        cone.position.copy(at.p).addScaledVector(at.dir, t >= 1 ? -h / 2 : 0);
        cone.renderOrder = 20;
        group.add(cone);
      });
    });
  }

  return { build, COLOURS };
})();
