window.Wiring = window.Wiring || {};

// three.js geometry of an axial fan in a square frame (a PC fan), from plain numbers in mm. Local
// frame: the axis is Y and the air leaves towards +Y; the frame is centred on the origin, from
// -depth / 2 (inlet) to +depth / 2 (outlet). spec:
//   size    side of the square frame (92)
//   depth   frame depth along the axis (25)
//   blades  number of blades (7)
//   holes   true: a mounting hole in each corner (on the 82.5 / 92 pitch of PC fans)
// build(spec) returns { frame: [geometry], stator: [geometry], rotor: [geometry], blade: geometry,
// blades }: the frame (two flanges with the throat and the corner holes, the throat wall, the
// corner posts), the stator (motor hub and struts on the outlet face), the rotor hub and one blade
// in its home position; the rotor turns about +Y (rotation.y growing) to blow towards +Y, so the
// caller puts `blades` copies of the blade at 360 / blades degrees. Every geometry is a closed
// solid (the section caps of the 3D view count faces).
Wiring.fanGeom = (function () {
  'use strict';

  // Rounded square with the throat and the corner holes, extruded along Y from y0 to y1.
  function flange(s, y0, y1) {
    const h = s.size / 2;
    const rc = s.corner;
    const shape = new THREE.Shape();
    shape.moveTo(-h + rc, -h);
    shape.lineTo(h - rc, -h);
    shape.absarc(h - rc, -h + rc, rc, -Math.PI / 2, 0, false);
    shape.lineTo(h, h - rc);
    shape.absarc(h - rc, h - rc, rc, 0, Math.PI / 2, false);
    shape.lineTo(-h + rc, h);
    shape.absarc(-h + rc, h - rc, rc, Math.PI / 2, Math.PI, false);
    shape.lineTo(-h, -h + rc);
    shape.absarc(-h + rc, -h + rc, rc, Math.PI, 1.5 * Math.PI, false);
    const throat = new THREE.Path();
    throat.absarc(0, 0, s.throat, 0, 2 * Math.PI, true);
    shape.holes.push(throat);
    if (s.holes) {
      s.holeAt.forEach(([x, z]) => {
        const p = new THREE.Path();
        p.absarc(x, z, s.holeR, 0, 2 * Math.PI, true);
        shape.holes.push(p);
      });
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 20 });
    g.rotateX(Math.PI / 2);
    g.translate(0, y1, 0);
    return g;
  }

  // Closed ring about Y from rIn to rOut, y0 to y1; centred on (x, z).
  function ring(rIn, rOut, y0, y1, x, z, segments) {
    const pts = [[rIn, y0], [rOut, y0], [rOut, y1], [rIn, y1], [rIn, y0]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, segments || 48);
    if (x || z) g.translate(x || 0, 0, z || 0);
    return g;
  }

  function cylinder(r, y0, y1, segments) {
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, segments || 32);
    g.translate(0, (y0 + y1) / 2, 0);
    return g;
  }

  // One blade from the hub to the tip: a thin twisted sheet whose leading edge (ahead in the turn,
  // towards growing angle) lies on the inlet side, so turning about +Y pushes the air to +Y. It is a
  // subdivided box bent into place, which keeps it a closed solid with its faces wound one way.
  function blade(s) {
    const nr = 6;
    const nu = 10;
    const g = new THREE.BoxGeometry(1, 1, 1, nr, nu, 1);
    const pos = g.attributes.position;
    const pitch = (2 * Math.PI) / s.blades;
    const width = 0.78 * pitch;
    const rise = 0.86 * (s.rotorY1 - s.rotorY0);
    const yc = (s.rotorY0 + s.rotorY1) / 2;
    const place = (a, b, c, out) => {
      const f = a + 0.5;
      const r = s.hub + f * (s.tip - s.hub);
      const w = width * (0.82 + 0.18 * f);
      const theta = s.sweep * Math.pow(f, 1.4) + b * w;
      out[0] = r * Math.cos(theta);
      out[1] = yc - b * rise + c * s.bladeT;
      out[2] = -r * Math.sin(theta);
      return out;
    };
    const p = [0, 0, 0];
    for (let i = 0; i < pos.count; i++) {
      place(pos.getX(i), pos.getY(i), pos.getZ(i), p);
      pos.setXYZ(i, p[0], p[1], p[2]);
    }
    // The bend may mirror the box; its faces then turn to point inwards, so they are rewound.
    const e = 1e-3;
    const o = place(0, 0, 0, [0, 0, 0]);
    const d = [[e, 0, 0], [0, e, 0], [0, 0, e]].map(([a, b, c]) => place(a, b, c, [0, 0, 0]).map((v, k) => v - o[k]));
    const det = d[0][0] * (d[1][1] * d[2][2] - d[1][2] * d[2][1]) - d[0][1] * (d[1][0] * d[2][2] - d[1][2] * d[2][0]) + d[0][2] * (d[1][0] * d[2][1] - d[1][1] * d[2][0]);
    if (det < 0) {
      const idx = g.index;
      for (let i = 0; i < idx.count; i += 3) {
        const t = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, t);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }

  // Dimensions of a fan from its spec, scaled from a 92 x 92 x 25 PC fan.
  function dims(spec) {
    const size = spec.size || 92;
    const depth = spec.depth || 25;
    const k = size / 92;
    const flangeT = Math.min(depth / 4, Math.max(2, 3.2 * k));
    const throat = size / 2 - 1.8 * k;
    const pitch = size * 0.4484;
    return {
      size, depth, blades: Math.max(2, Math.round(spec.blades || 7)), holes: spec.holes !== false,
      corner: 0.075 * size, throat, flangeT,
      holeR: 2.15 * k, holeAt: [[pitch, pitch], [-pitch, pitch], [-pitch, -pitch], [pitch, -pitch]],
      hub: 0.21 * size, tip: throat - 1.2 * k, sweep: 0.45, bladeT: Math.max(0.8, 1.3 * k),
      rotorY0: -depth / 2 + 0.8 * k, rotorY1: depth / 2 - flangeT - 1.2 * k
    };
  }

  function build(spec) {
    const s = dims(spec || {});
    const y0 = -s.depth / 2;
    const y1 = s.depth / 2;
    const frame = [
      flange(s, y0, y0 + s.flangeT),
      flange(s, y1 - s.flangeT, y1),
      ring(s.throat, s.throat + 1.4 * (s.size / 92), y0 + s.flangeT, y1 - s.flangeT)
    ];
    if (s.holes) s.holeAt.forEach(([x, z]) => frame.push(ring(s.holeR, s.holeR + 2.2 * (s.size / 92), y0 + s.flangeT, y1 - s.flangeT, x, z, 16)));
    // Stator on the outlet face: the motor hub and three struts out to the throat wall.
    const stator = [cylinder(s.hub * 0.92, y1 - s.flangeT, y1)];
    const strutW = 0.035 * s.size;
    [0, 1, 2].forEach((i) => {
      const len = s.throat - s.hub * 0.6;
      const g = new THREE.BoxGeometry(len, s.flangeT, strutW);
      g.translate(s.hub * 0.6 + len / 2, y1 - s.flangeT / 2, 0);
      g.rotateY((i * 2 * Math.PI) / 3 + Math.PI / 6);
      stator.push(g);
    });
    const rotor = [cylinder(s.hub, s.rotorY0, s.rotorY1)];
    return { frame, stator, rotor, blade: blade(s), blades: s.blades, size: s.size, depth: s.depth };
  }

  return { build };
})();
