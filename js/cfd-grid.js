globalThis.Wiring = globalThis.Wiring || {};

// Staggered (MAC) grid over a box domain. Cells: c = i + nx * (j + ny * k). Normal velocities
// live on the cell faces: u on x faces (i = 0..nx, face i between cells i-1 and i), v on y
// faces, w on z faces, each with the same lexicographic order over its own dimensions.
Wiring.cfdGrid = (function () {
  'use strict';

  const FACES = ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax'];

  // size in mm, cell = target cell edge in mm; the cell edge per axis divides the size evenly.
  function create(size, cell) {
    const n = size.map((s) => Math.max(1, Math.round(s / cell)));
    const h = size.map((s, a) => s / n[a] / 1000);
    const [nx, ny, nz] = n;
    return {
      size: size.map((s) => s / 1000),
      nx,
      ny,
      nz,
      hx: h[0],
      hy: h[1],
      hz: h[2],
      h,
      n: nx * ny * nz,
      nu: (nx + 1) * ny * nz,
      nv: nx * (ny + 1) * nz,
      nw: nx * ny * (nz + 1),
      cellVolume: h[0] * h[1] * h[2]
    };
  }

  // Node dimensions of a field: 'c' cell centred, 'u', 'v', 'w' face centred.
  function dims(g, field) {
    const d = [g.nx, g.ny, g.nz];
    const axis = { u: 0, v: 1, w: 2 }[field];
    if (axis !== undefined) d[axis] += 1;
    return d;
  }

  // Face of the domain boundary by name: axis, side (0 min, 1 max) and the two in-face axes.
  function faceInfo(name) {
    const f = FACES.indexOf(name);
    if (f < 0) throw new Error(`unknown domain face ${name}`);
    const axis = f >> 1;
    const plane = [0, 1, 2].filter((a) => a !== axis);
    return { index: f, axis, side: f & 1, plane };
  }

  // Index of the boundary velocity face of cell (i, j, k) on domain face f, in the velocity
  // array of that face's axis.
  function boundaryFaceIndex(g, f, i, j, k) {
    const axis = f >> 1;
    const side = f & 1;
    if (axis === 0) return (side ? g.nx : 0) + (g.nx + 1) * (j + g.ny * k);
    if (axis === 1) return i + g.nx * ((side ? g.ny : 0) + (g.ny + 1) * k);
    return i + g.nx * (j + g.ny * (side ? g.nz : 0));
  }

  // Cell centre in mm.
  function centreMm(g, i, j, k) {
    return [(i + 0.5) * g.hx * 1000, (j + 0.5) * g.hy * 1000, (k + 0.5) * g.hz * 1000];
  }

  return { FACES, create, dims, faceInfo, boundaryFaceIndex, centreMm };
})();
