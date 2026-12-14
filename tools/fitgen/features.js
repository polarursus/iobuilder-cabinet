// Signed distance functions (mm, negative inside) of the features a duct part carries round
// the Y axis: arc slabs (flanges, channels), annular slots with round ends (kidney windows),
// upright cylinders (bosses, screw holes), boxes; and the field of any such function on a grid
// (the same grid layout as tools/fitgen/duct.js field, values at origin + (i, j, k) * h).
// phi is in degrees, 0 = +z, 90 = +x (x = r sin phi, z = r cos phi).
// Every function carries its construction as .csg (primitive parameters, union and subtract
// trees), read by tools/fitgen-brep.js to rebuild the part as exact solids for STEP.
'use strict';

// Attach a construction record to an SDF.
const tag = (fn, csg) => Object.defineProperty(fn, 'csg', { value: csg, enumerable: false });
const csgOf = (fn) => fn.csg || { op: 'opaque' };

const D2R = Math.PI / 180;

// Angle (deg) from phi to the arc [a, b] measured the short way round; 0 inside it.
function arcOut(phi, a, b) {
  const span = ((b - a) % 360 + 360) % 360;
  const d = ((phi - a) % 360 + 360) % 360;
  if (d <= span) return 0;
  return Math.min(d - span, 360 - d);
}

// Signed distance (mm, at radius r) of the angle phi to the arc [a, b]: negative inside, the
// distance to its nearer end.
function arcSigned(phi, a, b, r) {
  const out = arcOut(phi, a, b);
  return (out > 0 ? out : -arcIn(phi, a, b)) * D2R * r;
}

// Arc slab: rIn..rOut, y0..y1, over phi [a, b] (ends cut radially; a full ring when the
// span is 360).
function arcSlab(rIn, rOut, y0, y1, a, b) {
  const full = b - a >= 360;
  return tag((x, y, z) => {
    const r = Math.hypot(x, z);
    const phi = Math.atan2(x, z) / D2R;
    let dAng = -1e9;
    if (!full) {
      const out = arcOut(phi, a, b);
      dAng = out > 0 ? out * D2R * r : -arcIn(phi, a, b) * D2R * r;
    }
    return Math.max(rIn - r, r - rOut, y0 - y, y - y1, dAng);
  }, { op: 'arcSlab', rIn, rOut, y0, y1, a, b });
}

// Angle (deg) from phi to the nearer end of [a, b] when inside it.
function arcIn(phi, a, b) {
  const span = ((b - a) % 360 + 360) % 360;
  const d = ((phi - a) % 360 + 360) % 360;
  return d <= span ? Math.min(d, span - d) : 0;
}

// Annular slot with round ends: centre radius rc, width w, from phi a to b (the end centres),
// y0..y1. Distance in the plane from the arc of centres, minus w / 2.
function kidney(rc, w, a, b, y0, y1) {
  const pa = [rc * Math.sin(a * D2R), rc * Math.cos(a * D2R)];
  const pb = [rc * Math.sin(b * D2R), rc * Math.cos(b * D2R)];
  return tag((x, y, z) => {
    const r = Math.hypot(x, z);
    const phi = Math.atan2(x, z) / D2R;
    let d;
    if (arcOut(phi, a, b) === 0) d = Math.abs(r - rc);
    else d = Math.min(Math.hypot(x - pa[0], z - pa[1]), Math.hypot(x - pb[0], z - pb[1]));
    return Math.max(d - w / 2, y0 - y, y - y1);
  }, { op: 'kidney', rc, w, a, b, y0, y1 });
}

// Upright cylinder at (cx, cz), radius r, y0..y1.
function upright(cx, cz, r, y0, y1) {
  return tag((x, y, z) => Math.max(Math.hypot(x - cx, z - cz) - r, y0 - y, y - y1), { op: 'upright', cx, cz, r, y0, y1 });
}

function box(x0, x1, y0, y1, z0, z1) {
  return tag((x, y, z) => Math.max(x0 - x, x - x1, y0 - y, y - y1, z0 - z, z - z1), { op: 'box', x0, x1, y0, y1, z0, z1 });
}

const polar = (r, phi) => [r * Math.sin(phi * D2R), r * Math.cos(phi * D2R)];
const union = (...f) => tag((x, y, z) => Math.min(...f.map((g) => g(x, y, z))), { op: 'union', of: f.map(csgOf) });
const subtract = (a, ...b) => tag((x, y, z) => Math.max(a(x, y, z), ...b.map((g) => -g(x, y, z))), { op: 'subtract', from: csgOf(a), of: b.map(csgOf) });
const intersect = (...f) => tag((x, y, z) => Math.max(...f.map((g) => g(x, y, z))), { op: 'intersect', of: f.map(csgOf) });

// Values of fn on a grid (layout of duct.field); only the cells inside the bounds test are
// evaluated, the rest are BIG.
function sample(fn, grid, inBounds) {
  const { nx, ny, nz, h, origin } = grid;
  const out = new Float32Array(nx * ny * nz).fill(1e6);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + k * h;
    for (let i = 0; i < nx; i++) {
      const x = origin[0] + i * h;
      if (inBounds && !inBounds(x, z)) continue;
      for (let j = 0; j < ny; j++) out[i + nx * (j + ny * k)] = fn(x, origin[1] + j * h, z);
    }
  }
  return out;
}

module.exports = { arcSlab, kidney, upright, box, polar, union, subtract, intersect, sample, arcOut, arcSigned, tag, csgOf };
