globalThis.Wiring = globalThis.Wiring || {};

// Turns a scene of boxes (mm, x right, y up, z from the back wall towards the door) into the
// cell and face flags of a cfdGrid: solid and heat-source cells, the mounting plate, the
// openings (fans and vents) on the domain faces, the wall elements that exchange heat through
// the enclosure, and the distance of every air cell from the nearest surface.
Wiring.cfdVoxel = (function () {
  'use strict';

  const G = () => Wiring.cfdGrid;
  const FLUID = -1;
  const PASSIVE = -2;
  const BEHIND = -3;
  const SUB = 3;
  const SAMPLES = SUB * SUB * SUB;
  const FACE = { CLOSED: 0, OPEN: 1, FAN: 2, VENT: 3 };

  const BITS = (() => {
    const t = new Uint32Array(512);
    for (let mx = 0; mx < 8; mx++) for (let my = 0; my < 8; my++) for (let mz = 0; mz < 8; mz++) {
      let b = 0;
      for (let sz = 0; sz < SUB; sz++) for (let sy = 0; sy < SUB; sy++) for (let sx = 0; sx < SUB; sx++) {
        if ((mx >> sx) & (my >> sy) & (mz >> sz) & 1) b |= 1 << (sx + SUB * sy + SUB * SUB * sz);
      }
      t[mx + 8 * my + 64 * mz] = b;
    }
    return t;
  })();

  function popcount(x) {
    let v = x - ((x >>> 1) & 0x55555555);
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  // Bit s set when sample s of cell i along one axis lies inside [lo, hi] (mm).
  function axisBits(i, hmm, lo, hi) {
    let m = 0;
    for (let s = 0; s < SUB; s++) {
      const x = (i + (s + 0.5) / SUB) * hmm;
      if (x >= lo && x <= hi) m |= 1 << s;
    }
    return m;
  }

  function cellRange(lo, hi, hmm, n) {
    return [Math.max(0, Math.floor(lo / hmm)), Math.min(n - 1, Math.ceil(hi / hmm) - 1)];
  }

  // A cell is solid when at least half of its 27 samples fall inside some box; it belongs to
  // the heat source with the most samples when that source holds a quarter of the solid ones.
  function rasterize(g, solids) {
    const hmm = g.h.map((v) => v * 1000);
    const owner = new Int16Array(g.n).fill(FLUID);
    const union = new Uint32Array(g.n);
    const best = new Int16Array(g.n).fill(-1);
    const bestCount = new Uint8Array(g.n);
    solids.forEach((b) => {
      const [i0, i1] = cellRange(b.min[0], b.max[0], hmm[0], g.nx);
      const [j0, j1] = cellRange(b.min[1], b.max[1], hmm[1], g.ny);
      const [k0, k1] = cellRange(b.min[2], b.max[2], hmm[2], g.nz);
      const src = typeof b.source === 'number' ? b.source : -1;
      for (let k = k0; k <= k1; k++) {
        const mz = axisBits(k, hmm[2], b.min[2], b.max[2]);
        if (!mz) continue;
        for (let j = j0; j <= j1; j++) {
          const my = axisBits(j, hmm[1], b.min[1], b.max[1]);
          if (!my) continue;
          for (let i = i0; i <= i1; i++) {
            const mx = axisBits(i, hmm[0], b.min[0], b.max[0]);
            if (!mx) continue;
            const c = i + g.nx * (j + g.ny * k);
            const bits = BITS[mx + 8 * my + 64 * mz];
            union[c] |= bits;
            if (src >= 0) {
              const cnt = popcount(bits);
              if (cnt > bestCount[c]) {
                bestCount[c] = cnt;
                best[c] = src;
              }
            }
          }
        }
      }
    });
    for (let c = 0; c < g.n; c++) {
      const total = popcount(union[c]);
      if (total * 2 < SAMPLES) continue;
      owner[c] = best[c] >= 0 && bestCount[c] * 4 >= total ? best[c] : PASSIVE;
    }
    return owner;
  }

  // The plate is a conducting sheet; the cells between it and the back wall are blocked and the
  // sheet lies on the face between the blocked layers and the first open layer.
  function plateNodes(g, owner, plate) {
    const hmm = g.h.map((v) => v * 1000);
    const index = new Int32Array(g.nx * g.ny).fill(-1);
    if (!plate) return { count: 0, index, layers: 0 };
    let layers = 0;
    while (layers < g.nz && (layers + 0.5) * hmm[2] < plate.z) layers++;
    const pi = [];
    const pj = [];
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const x = (i + 0.5) * hmm[0];
      const y = (j + 0.5) * hmm[1];
      if (x < plate.min[0] || x > plate.max[0] || y < plate.min[1] || y > plate.max[1]) continue;
      index[i + g.nx * j] = pi.length;
      pi.push(i);
      pj.push(j);
      for (let k = 0; k < layers; k++) owner[i + g.nx * (j + g.ny * k)] = BEHIND;
    }
    const count = pi.length;
    const front = new Int32Array(count).fill(-1);
    const nbr = new Int32Array(4 * count).fill(-1);
    for (let p = 0; p < count; p++) {
      const i = pi[p];
      const j = pj[p];
      if (layers < g.nz) front[p] = i + g.nx * (j + g.ny * layers);
      if (i > 0) nbr[4 * p] = index[i - 1 + g.nx * j];
      if (i < g.nx - 1) nbr[4 * p + 1] = index[i + 1 + g.nx * j];
      if (j > 0) nbr[4 * p + 2] = index[i + g.nx * (j - 1)];
      if (j < g.ny - 1) nbr[4 * p + 3] = index[i + g.nx * (j + 1)];
    }
    return { count, index, layers, i: Int32Array.from(pi), j: Int32Array.from(pj), front, nbr, back: new Int32Array(count).fill(-1) };
  }

  function faceFlags(g, fluid) {
    const { nx, ny, nz } = g;
    const fu = new Uint8Array(g.nu);
    const fv = new Uint8Array(g.nv);
    const fw = new Uint8Array(g.nw);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) {
      const c = i + nx * (j + ny * k);
      if (fluid[c] && fluid[c - 1]) fu[i + (nx + 1) * (j + ny * k)] = FACE.OPEN;
    }
    for (let k = 0; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = i + nx * (j + ny * k);
      if (fluid[c] && fluid[c - nx]) fv[i + nx * (j + (ny + 1) * k)] = FACE.OPEN;
    }
    for (let k = 1; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = i + nx * (j + ny * k);
      if (fluid[c] && fluid[c - nx * ny]) fw[i + nx * (j + ny * k)] = FACE.OPEN;
    }
    return [fu, fv, fw];
  }

  // Cells along a domain face: callback(cell index, face-plane coordinates in mm, i, j, k).
  function eachBoundaryCell(g, f, cb) {
    const axis = f >> 1;
    const side = f & 1;
    const hmm = g.h.map((v) => v * 1000);
    const n = [g.nx, g.ny, g.nz];
    const plane = [0, 1, 2].filter((a) => a !== axis);
    const ijk = [0, 0, 0];
    ijk[axis] = side ? n[axis] - 1 : 0;
    for (let b = 0; b < n[plane[1]]; b++) for (let a = 0; a < n[plane[0]]; a++) {
      ijk[plane[0]] = a;
      ijk[plane[1]] = b;
      const c = ijk[0] + g.nx * (ijk[1] + g.ny * ijk[2]);
      cb(c, [(a + 0.5) * hmm[plane[0]], (b + 0.5) * hmm[plane[1]]], ijk[0], ijk[1], ijk[2]);
    }
  }

  function faceArea(g, f) {
    const axis = f >> 1;
    return [0, 1, 2].filter((a) => a !== axis).reduce((m, a) => m * g.h[a], 1);
  }

  function insidePatch(p, at) {
    if (p.r) return Math.hypot(at[0] - p.centre[0], at[1] - p.centre[1]) <= p.r;
    return Math.abs(at[0] - p.centre[0]) <= p.size[0] / 2 && Math.abs(at[1] - p.centre[1]) <= p.size[1] / 2;
  }

  // Openings: faces whose centre lies in the patch, next to an air cell; a patch smaller than a
  // cell takes the nearest open face so that it never vanishes.
  function patchFaces(g, fluid, flags, patches) {
    const notes = [];
    const list = (patches || []).map((p, n) => {
      const f = G().faceInfo(p.face).index;
      const axis = f >> 1;
      const area = faceArea(g, f);
      const faces = [];
      let nearest = null;
      eachBoundaryCell(g, f, (c, at, i, j, k) => {
        if (!fluid[c]) return;
        const bf = G().boundaryFaceIndex(g, f, i, j, k);
        if (flags[axis][bf] !== FACE.CLOSED) return;
        const d = Math.hypot(at[0] - p.centre[0], at[1] - p.centre[1]);
        if (!nearest || d < nearest.d) nearest = { d, bf, c };
        if (insidePatch(p, at)) faces.push({ bf, c });
      });
      if (!faces.length && nearest) faces.push({ bf: nearest.bf, c: nearest.c });
      if (!faces.length) notes.push(`opening ${p.id || n} on ${p.face} has no air cell next to it`);
      const type = p.kind === 'fan' ? FACE.FAN : FACE.VENT;
      faces.forEach((x) => { flags[axis][x.bf] = type; });
      // inward: sign of the face velocity that points into the domain.
      return Object.assign({}, p, {
        f,
        axis,
        inward: f & 1 ? -1 : 1,
        type,
        face: Int32Array.from(faces.map((x) => x.bf)),
        cell: Int32Array.from(faces.map((x) => x.c)),
        faceArea: area,
        area: faces.length * area,
        nominalArea: p.r ? Math.PI * p.r * p.r * 1e-6 : p.size ? p.size[0] * p.size[1] * 1e-6 : faces.length * area
      });
    });
    return { list, notes };
  }

  // Wall elements: every domain-face cell face that is not an opening and has air (or, on the
  // back wall, the plate) behind it.
  function wallElements(g, owner, flags, plate) {
    const face = [];
    const cell = [];
    const area = [];
    const plateNode = [];
    const pa = [];
    const pb = [];
    for (let f = 0; f < 6; f++) {
      const axis = f >> 1;
      const A = faceArea(g, f);
      eachBoundaryCell(g, f, (c, at, i, j, k) => {
        if (flags[axis][G().boundaryFaceIndex(g, f, i, j, k)] !== FACE.CLOSED) return;
        const p = f === 4 ? plate.index[i + g.nx * j] : -1;
        if (p < 0 && owner[c] !== FLUID) return;
        if (p >= 0) plate.back[p] = face.length;
        face.push(f);
        cell.push(c);
        area.push(A);
        plateNode.push(p);
        pa.push(at[0]);
        pb.push(at[1]);
      });
    }
    return {
      count: face.length,
      face: Uint8Array.from(face),
      cell: Int32Array.from(cell),
      area: Float64Array.from(area),
      plate: Int32Array.from(plateNode),
      a: Float32Array.from(pa),
      b: Float32Array.from(pb)
    };
  }

  // Surface of every heat source towards the air: (air cell, face area) pairs; plate nodes
  // under its footprint; air cells for sources too small to keep any solid cell.
  function sourceContacts(g, owner, fluid, plate, sources, solids) {
    const { nx, ny, nz } = g;
    const out = sources.map(() => ({ cells: [], areas: [], plate: [], volume: [], solidCells: 0 }));
    const A = [g.hy * g.hz, g.hx * g.hz, g.hx * g.hy];
    const step = [1, nx, nx * ny];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = i + nx * (j + ny * k);
      const s = owner[c];
      if (s >= 0) {
        out[s].solidCells++;
        continue;
      }
      if (!fluid[c]) continue;
      const pos = [i, j, k];
      const lim = [nx, ny, nz];
      for (let a = 0; a < 3; a++) {
        for (let d = -1; d <= 1; d += 2) {
          const q = pos[a] + d;
          if (q < 0 || q >= lim[a]) continue;
          const o = owner[c + d * step[a]];
          if (o >= 0) {
            out[o].cells.push(c);
            out[o].areas.push(A[a]);
          }
        }
      }
    }
    const hmm = g.h.map((v) => v * 1000);
    sources.forEach((src, s) => {
      const fp = src.footprint;
      if (plate.count && fp) {
        for (let p = 0; p < plate.count; p++) {
          const x = (plate.i[p] + 0.5) * hmm[0];
          const y = (plate.j[p] + 0.5) * hmm[1];
          if (x >= fp.min[0] && x <= fp.max[0] && y >= fp.min[1] && y <= fp.max[1]) out[s].plate.push(p);
        }
        if (!out[s].plate.length) {
          const cx = (fp.min[0] + fp.max[0]) / 2;
          const cy = (fp.min[1] + fp.max[1]) / 2;
          let bestP = -1;
          let bestD = Infinity;
          for (let p = 0; p < plate.count; p++) {
            const d = Math.hypot((plate.i[p] + 0.5) * hmm[0] - cx, (plate.j[p] + 0.5) * hmm[1] - cy);
            if (d < bestD) {
              bestD = d;
              bestP = p;
            }
          }
          if (bestP >= 0) out[s].plate.push(bestP);
        }
      }
      if (out[s].cells.length) return;
      // No solid cell: the heat goes straight into the air the boxes overlap.
      const weights = new Map();
      solids.filter((b) => b.source === s).forEach((b) => {
        for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const ov = [i, j, k].map((v, a) => Math.max(0, Math.min((v + 1) * hmm[a], b.max[a]) - Math.max(v * hmm[a], b.min[a])));
          const vol = ov[0] * ov[1] * ov[2];
          const c = i + nx * (j + ny * k);
          if (vol > 0 && fluid[c]) weights.set(c, (weights.get(c) || 0) + vol);
        }
      });
      if (!weights.size) {
        const b = solids.find((x) => x.source === s);
        if (b) {
          const centre = b.min.map((v, a) => (v + b.max[a]) / 2);
          let best = -1;
          let bestD = Infinity;
          for (let c = 0; c < g.n; c++) {
            if (!fluid[c]) continue;
            const i = c % nx;
            const j = Math.floor(c / nx) % ny;
            const k = Math.floor(c / (nx * ny));
            const d = Math.hypot((i + 0.5) * hmm[0] - centre[0], (j + 0.5) * hmm[1] - centre[1], (k + 0.5) * hmm[2] - centre[2]);
            if (d < bestD) {
              bestD = d;
              best = c;
            }
          }
          if (best >= 0) weights.set(best, 1);
        }
      }
      const total = [...weights.values()].reduce((a, v) => a + v, 0) || 1;
      weights.forEach((v, c) => out[s].volume.push([c, v / total]));
    });
    return out.map((o) => ({
      cells: Int32Array.from(o.cells),
      areas: Float64Array.from(o.areas),
      area: o.areas.reduce((a, v) => a + v, 0),
      plate: Int32Array.from(o.plate),
      volume: o.volume,
      solidCells: o.solidCells
    }));
  }

  // Distance (m) from every air cell centre to the nearest solid face or wall: half a cell next
  // to a surface, then a two-pass chamfer transform over the 26 neighbours.
  function wallDistance(g, fluid) {
    const { nx, ny, nz, h } = g;
    const d = new Float64Array(g.n).fill(Infinity);
    const step = [1, nx, nx * ny];
    const lim = [nx, ny, nz];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = i + nx * (j + ny * k);
      if (!fluid[c]) {
        d[c] = 0;
        continue;
      }
      const pos = [i, j, k];
      for (let a = 0; a < 3; a++) {
        if (pos[a] === 0 || pos[a] === lim[a] - 1) d[c] = Math.min(d[c], h[a] / 2);
        if (pos[a] > 0 && !fluid[c - step[a]]) d[c] = Math.min(d[c], h[a] / 2);
        if (pos[a] < lim[a] - 1 && !fluid[c + step[a]]) d[c] = Math.min(d[c], h[a] / 2);
      }
    }
    const offs = [];
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dz < 0 || (dz === 0 && (dy < 0 || (dy === 0 && dx < 0)))) {
        offs.push([dx, dy, dz, Math.hypot(dx * h[0], dy * h[1], dz * h[2])]);
      }
    }
    const pass = (dir) => {
      const ks = dir > 0 ? [0, nz, 1] : [nz - 1, -1, -1];
      const js = dir > 0 ? [0, ny, 1] : [ny - 1, -1, -1];
      const is = dir > 0 ? [0, nx, 1] : [nx - 1, -1, -1];
      for (let k = ks[0]; k !== ks[1]; k += ks[2]) for (let j = js[0]; j !== js[1]; j += js[2]) for (let i = is[0]; i !== is[1]; i += is[2]) {
        const c = i + nx * (j + ny * k);
        if (!fluid[c]) continue;
        let best = d[c];
        for (let o = 0; o < offs.length; o++) {
          const ii = i + dir * offs[o][0];
          const jj = j + dir * offs[o][1];
          const kk = k + dir * offs[o][2];
          if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
          const q = ii + nx * (jj + ny * kk);
          if (!fluid[q]) continue;
          const v = d[q] + offs[o][3];
          if (v < best) best = v;
        }
        d[c] = best;
      }
    };
    pass(1);
    pass(-1);
    return d;
  }

  function voxelize(g, scene) {
    const owner = rasterize(g, scene.solids || []);
    const plate = plateNodes(g, owner, scene.plate || null);
    const fluid = new Uint8Array(g.n);
    for (let c = 0; c < g.n; c++) fluid[c] = owner[c] === FLUID ? 1 : 0;
    const flags = faceFlags(g, fluid);
    const patches = patchFaces(g, fluid, flags, scene.patches);
    const walls = wallElements(g, owner, flags, plate);
    const sources = sourceContacts(g, owner, fluid, plate, scene.sources || [], scene.solids || []);
    let fluidCells = 0;
    for (let c = 0; c < g.n; c++) fluidCells += fluid[c];
    return {
      owner,
      fluid,
      fluidCells,
      flags,
      patches: patches.list,
      notes: patches.notes,
      walls,
      plate,
      sources,
      wallDist: wallDistance(g, fluid)
    };
  }

  return { voxelize, FLUID, PASSIVE, BEHIND, FACE };
})();
