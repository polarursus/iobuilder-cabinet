#!/usr/bin/env node
'use strict';

// Parametric models of parts that have no manufacturer CAD (or none to download freely), built
// from their datasheet dimensions as GLB files under cad/PARAM_<id>/ (then listed in
// cad/models.json by tools/model-index.js):
//   node tools/param-models.js [id ...]        (all models without ids)
// Each model is built in the frame of the box it replaces in the 3D view, in mm: x across (along
// the rail or the wall), y up (on a bottom wall: through it, + into the box), z out of the
// mounting face (towards the door on the plate; on a side wall: x through it). Its extent equals
// the box, so the view centres it there (cabinet3d-models.js); features stay inside the box.
// Triangles are flat shaded and grouped by colour (one primitive per colour).

const fs = require('fs');
const path = require('path');

const CAD = path.resolve(__dirname, '..', 'cad');

// ---- mesh builder -------------------------------------------------------------------------
function Mesh() {
  const groups = new Map();
  const group = (colour) => {
    if (!groups.has(colour)) groups.set(colour, { pos: [], nor: [] });
    return groups.get(colour);
  };
  const tri = (c, a, b, d) => {
    const g = group(c);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    [a, b, d].forEach((p) => { g.pos.push(...p); g.nor.push(n[0] / l, n[1] / l, n[2] / l); });
  };
  const quad = (c, a, b, d, e) => { tri(c, a, b, d); tri(c, a, d, e); };
  // Axis-aligned box.
  function box(c, x0, x1, y0, y1, z0, z1) {
    const p = (i, j, k) => [[x0, x1][i], [y0, y1][j], [z0, z1][k]];
    quad(c, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1));
    quad(c, p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0));
    quad(c, p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1));
    quad(c, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0));
    quad(c, p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0));
    quad(c, p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1));
  }
  // Prism: a closed polygon (u, v) in the plane across axis, from a0 to a1 along it.
  function prism(c, axis, poly, a0, a1) {
    const at = (u, v, a) => (axis === 'x' ? [a, u, v] : axis === 'y' ? [v, a, u] : [u, v, a]);
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const [u0, v0] = poly[i];
      const [u1, v1] = poly[(i + 1) % n];
      quad(c, at(u0, v0, a0), at(u1, v1, a0), at(u1, v1, a1), at(u0, v0, a1));
    }
    const cu = poly.reduce((s, p) => s + p[0], 0) / n;
    const cv = poly.reduce((s, p) => s + p[1], 0) / n;
    for (let i = 0; i < n; i++) {
      const [u0, v0] = poly[i];
      const [u1, v1] = poly[(i + 1) % n];
      tri(c, at(cu, cv, a1), at(u0, v0, a1), at(u1, v1, a1));
      tri(c, at(cu, cv, a0), at(u1, v1, a0), at(u0, v0, a0));
    }
  }
  const circle = (cu, cv, r, n) => Array.from({ length: n || 32 }, (_, i) => {
    const t = (2 * Math.PI * i) / (n || 32);
    return [cu + r * Math.cos(t), cv + r * Math.sin(t)];
  });
  // Cylinder along axis, centre (u, v) in the cross plane (y, z for x; z, x for y; x, y for z).
  const cyl = (c, axis, cu, cv, r, a0, a1, n) => prism(c, axis, circle(cu, cv, r, n), a0, a1);
  const hex = (c, axis, cu, cv, af, a0, a1) => prism(c, axis, circle(cu, cv, af / Math.sqrt(3), 6), a0, a1);
  // Tube (ring) along axis.
  function tube(c, axis, cu, cv, rIn, rOut, a0, a1, n) {
    const o = circle(cu, cv, rOut, n || 32);
    const i = circle(cu, cv, rIn, n || 32);
    const at = (u, v, a) => (axis === 'x' ? [a, u, v] : axis === 'y' ? [v, a, u] : [u, v, a]);
    for (let k = 0; k < o.length; k++) {
      const k1 = (k + 1) % o.length;
      quad(c, at(...o[k], a0), at(...o[k1], a0), at(...o[k1], a1), at(...o[k], a1));
      quad(c, at(...i[k1], a0), at(...i[k], a0), at(...i[k], a1), at(...i[k1], a1));
      quad(c, at(...o[k], a1), at(...o[k1], a1), at(...i[k1], a1), at(...i[k], a1));
      quad(c, at(...o[k1], a0), at(...o[k], a0), at(...i[k], a0), at(...i[k1], a0));
    }
  }
  return { box, prism, cyl, hex, tube, tri, quad, groups };
}

// ---- GLB writer -----------------------------------------------------------------------------
const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const rgb = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
function writeGlb(mesh, name, file) {
  const chunks = [];
  let offset = 0;
  const views = [];
  const accessors = [];
  const addView = (typed, target) => {
    const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (b.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target });
    chunks.push(b, Buffer.alloc(pad));
    offset += b.length + pad;
    return views.length - 1;
  };
  const materials = [];
  const primitives = [];
  mesh.groups.forEach((g, colour) => {
    const P = new Float32Array(g.pos);
    const N = new Float32Array(g.nor);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i++) { min[i % 3] = Math.min(min[i % 3], P[i]); max[i % 3] = Math.max(max[i % 3], P[i]); }
    accessors.push({ bufferView: addView(P, 34962), componentType: 5126, count: P.length / 3, type: 'VEC3', min, max });
    accessors.push({ bufferView: addView(N, 34962), componentType: 5126, count: N.length / 3, type: 'VEC3' });
    materials.push({ name: colour, pbrMetallicRoughness: { baseColorFactor: [...rgb(colour), 1], metallicFactor: 0, roughnessFactor: 0.6 }, doubleSided: true });
    primitives.push({ attributes: { POSITION: accessors.length - 2, NORMAL: accessors.length - 1 }, material: materials.length - 1 });
  });
  const gltf = { asset: { version: '2.0', generator: 'iobuilder-cabinet param-models' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }], meshes: [{ name, primitives }], materials, accessors, bufferViews: views, buffers: [{ byteLength: offset }] };
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonChunk = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + bin.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([head, ch(jsonChunk.length, 0x4e4f534a), jsonChunk, ch(bin.length, 0x004e4942), bin]));
}

// ---- colours --------------------------------------------------------------------------------
const C = {
  black: '#1e2124', dark: '#33373c', grey: '#8a9097', light: '#c9cdd2', white: '#eceeea', alu: '#b9bec4',
  steel: '#9aa1a8', ral7035: '#cbd0cc', duct: '#9ea3a8', brass: '#c8a24a', lcd: '#2f4a3a', green: '#3aa655',
  blue: '#2f6db5', red: '#c0392b', yellow: '#f2c200', orange: '#e08a2c', filter: '#e9e4d4', copper: '#b87333'
};

// ---- models ---------------------------------------------------------------------------------
const MODELS = {};

// ASRock Industrial iEP-6020E (NVIDIA Jetson Orin, 5G SKU): 72 x 170 x 134 mm on its DIN bracket,
// narrow side along the rail (cabinet.js R1). Fanless: finned heatsink on the right side, I/O
// on the front, antenna sockets on the top, DIN bracket on the back.
MODELS['iep-6020e'] = (m) => {
  const W = 72, H = 170, D = 134;
  m.box(C.alu, 0, 8, 0, H, 0, 6);
  m.box(C.alu, 0, W - 16, 30, 140, 0, 6);
  m.box(C.black, 0, W - 16, 0, H, 6, D);
  const finX0 = W - 16;
  for (let y = 4; y < H - 4; y += 6) m.box(C.dark, finX0, W, y, y + 3, 10, D - 4);
  m.box(C.dark, finX0, finX0 + 4, 0, H, 6, D);
  const f = D;
  m.box(C.dark, 4, W - 20, 6, H - 6, f - 1, f);
  [[10, 30], [10, 48]].forEach(([x, y]) => { m.box(C.grey, x, x + 16, y, y + 13, f - 6, f + 0.0); m.box(C.black, x + 3, x + 13, y + 3, y + 10, f - 5, f + 0.1); });
  [70, 82, 94, 106].forEach((y) => m.box(C.blue, 10, 24, y, y + 6, f - 5, f + 0.1));
  m.box(C.grey, 30, 46, 70, 76, f - 5, f + 0.1);
  m.box(C.black, 30, 48, 84, 94, f - 5, f + 0.1);
  m.cyl(C.grey, 'z', 38, 120, 4, f - 6, f + 0.2, 16);
  m.box(C.green, 10, 14, 150, 153, f - 1, f + 0.3);
  m.box(C.orange, 18, 22, 150, 153, f - 1, f + 0.3);
  m.cyl(C.steel, 'z', 40, 150, 3.5, f - 1, f + 0.3, 16);
  [[14, 30], [14, 104], [34, 30], [34, 104]].forEach(([x, z]) => {
    m.hex(C.brass, 'y', z, x, 8, H - 6, H - 2);
    m.cyl(C.brass, 'y', z, x, 3.2, H - 2, H, 12);
  });
};

// Seifert OC 8708 outdoor cooling unit (585 x 305 x 305 mm, H x W x D), outside on the box's
// left wall: the box is 307 across the wall (305 out, 2 in). x from the outer face (0) to the
// wall (305) and 2 mm into it; the sloped rain hood on top, louvred ambient intake low and
// outlet high on the outer face, the fan guard between, side handles, condensate drain.
MODELS['oc-8708'] = (m) => {
  const X = 305, H = 585, Z = 305;
  m.box(C.ral7035, 8, X, 0, H - 25, 0, Z);
  m.box(C.ral7035, X, X + 2, 20, H - 45, 20, Z - 20);
  m.prism(C.ral7035, 'z', [[0, H - 25], [X, H - 25], [X, H - 5], [8, H]], 0, Z);
  m.box(C.dark, 4, 8, 20, H - 45, 10, Z - 10);
  const louvres = (y0, y1) => { for (let y = y0; y < y1; y += 9) m.prism(C.grey, 'z', [[0, y], [4, y], [4, y + 6], [1, y + 7]], 18, Z - 18); };
  louvres(30, 190);
  louvres(H - 210, H - 50);
  m.tube(C.grey, 'x', 300, Z / 2, 70, 78, 1, 4, 40);
  for (let r = 20; r < 70; r += 12) m.tube(C.dark, 'x', 300, Z / 2, r, r + 2, 2, 4, 40);
  m.box(C.dark, 2, 4, 296, 304, 28, Z - 28);
  m.box(C.white, 1, 4, 220, 240, 30, 120);
  [[60, 1], [Z - 60, 1]].forEach(([z]) => m.box(C.dark, 150, 250, H - 120, H - 108, z - 4, z + 4));
  m.cyl(C.dark, 'y', Z / 2, 60, 7, 0, 12, 16);
};

// STEGO CR 027 fan heater (165 x 128 x 100 mm, H x W x D) on its DIN clip, 60 mm above the box
// floor: the cabinet box runs from the floor (y 0) to its top (225); the body from y 60, the
// clip and bracket behind it (z 0..10), the grille on top, the thermostat dial on the front.
MODELS['cr-027'] = (m) => {
  const W = 128, Y0 = 60, Y1 = 225, D = 110;
  m.box(C.steel, 20, W - 20, Y0 + 10, Y1 - 20, 0, 10);
  m.box(C.light, 0, W, Y0, Y1 - 6, 10, D);
  m.box(C.light, 4, W - 4, Y1 - 6, Y1, 14, D - 4);
  for (let x = 12; x < W - 12; x += 8) m.box(C.dark, x, x + 4, Y1 - 6, Y1 + 0.2, 22, D - 12);
  for (let x = 12; x < W - 12; x += 8) m.box(C.dark, x, x + 4, Y0 - 0.2, Y0 + 2, 22, D - 12);
  m.cyl(C.dark, 'z', W / 2, Y0 + 95, 14, D, D + 0.01, 32);
  m.cyl(C.blue, 'z', W / 2, Y0 + 95, 12, D - 0.1, D + 0.2, 32);
  m.box(C.white, W / 2 - 1, W / 2 + 1, Y0 + 98, Y0 + 106, D + 0.2, D + 0.4);
  m.cyl(C.red, 'z', W / 2, Y0 + 40, 3, D - 0.1, D + 0.4, 16);
  m.box(C.dark, 10, 40, Y0, Y0 + 2, 30, 60);
};

// STEGO DA 084 pressure compensation device: hood D65.5 below the box floor (15.5 out), M40 x
// 1.5 thread and nut inside (15 in); box y -15.5..15 around the wall face.
MODELS['da-084'] = (m) => {
  const r = 65.5 / 2;
  m.cyl(C.light, 'y', r, r, r, -15.5, -6, 40);
  m.cyl(C.light, 'y', r, r, r - 6, -6, -2, 40);
  m.cyl(C.dark, 'y', r, r, r - 2, -2, 0, 40);
  m.cyl(C.light, 'y', r, r, 20, 0, 9, 32);
  m.hex(C.light, 'y', r, r, 55, 2, 9);
  m.cyl(C.dark, 'y', r, r, 14, 9, 15, 32);
};

// Cable gland M20 (WD1): dome cap nut below the floor (25 out), lock nut and thread inside (15).
MODELS['gland-m20'] = (m) => {
  const c = 14;
  m.hex(C.dark, 'y', c, c, 24, -12, 0);
  m.cyl(C.dark, 'y', c, c, 12, -22, -12, 24);
  m.cyl(C.dark, 'y', c, c, 9, -25, -22, 24);
  m.cyl(C.black, 'y', c, c, 4.5, -25.1, -24, 16);
  m.cyl(C.dark, 'y', c, c, 10, 0, 15, 24);
  m.hex(C.dark, 'y', c, c, 24, 2, 7);
};

// SMA bulkhead jack, IP68 (ant-1..4), through the floor: connector below (out), nut inside.
MODELS['sma-bulkhead'] = (m) => {
  const c = 5;
  m.cyl(C.brass, 'y', c, c, 3.2, -12, 0, 16);
  m.hex(C.brass, 'y', c, c, 8, -5, -2);
  m.hex(C.brass, 'y', c, c, 10, 0.5, 3);
  m.cyl(C.brass, 'y', c, c, 3.4, 3, 12, 16);
  m.cyl(C.white, 'y', c, c, 1.6, 11.9, 12.1, 12);
};

// Schaffner FN2090-16-06 EMC filter on the gland plate: can 86 long on a 113.5 mm flange with
// slotted ears, 6.3 mm fast-on tabs at both ends; box 113.5 x 45.4 x 57.5.
MODELS['fn2090'] = (m) => {
  const L = 113.5, H = 45.4, Z = 57.5;
  m.box(C.steel, 0, L, 0, 1, 0, Z);
  m.box(C.alu, 14, L - 14, 1, H - 6, 2, Z - 2);
  m.box(C.alu, 16, L - 16, H - 6, H - 3, 4, Z - 4);
  [[5, 0], [L - 5, 0]].forEach(([x]) => m.box(C.dark, x - 2.2, x + 2.2, 1, 1.2, Z / 2 - 6, Z / 2 + 6));
  [[16, 14], [16, 28.75], [16, 43.5], [L - 22, 14], [L - 22, 28.75], [L - 22, 43.5]].forEach(([x, z]) => m.box(C.brass, x, x + 6, H - 3, H, z - 3.2, z + 3.2));
  m.box(C.white, 30, L - 30, H - 3.2, H - 3, 15, Z - 15);
};

// Eastron SDM120 Modbus, 1 module DIN 43880 (17.5 x 119 x 62 mm): base, 45 mm front band with
// the LCD and the button, terminal screws top (load) and bottom (supply), RS-485 terminals.
MODELS['sdm120'] = (m) => {
  const W = 17.5, H = 119, D = 62, mid = H / 2;
  m.box(C.white, 0, W, 8, H - 8, 0, 44);
  m.box(C.white, 0, W, mid - 22.5, mid + 22.5, 44, D);
  m.box(C.light, 0, W, 0, 8, 6, 30);
  m.box(C.light, 0, W, H - 8, H, 6, 30);
  m.box(C.lcd, 2.5, W - 2.5, mid - 4, mid + 18, D - 0.2, D + 0.05);
  m.box(C.blue, 5, W - 5, mid - 14, mid - 8, D - 0.2, D + 0.4);
  [[mid - 50, 1], [H - 12, 1]].forEach(([y]) => m.cyl(C.steel, 'y', 20, W / 2, 3, y - 1, y + 0.2, 16));
  m.cyl(C.steel, 'y', 20, W / 2, 3, 7.8, 8.2, 16);
  m.cyl(C.steel, 'y', 20, W / 2, 3, H - 8.2, H - 7.8, 16);
  m.box(C.green, 2, W - 2, H - 22, H - 8, 30, 40);
};

// Tracon class grey slotted wire duct 40 x 60 mm with cover: base on the plate, slotted walls
// (6 mm fingers, 6 mm slots, 8 mm solid foot), cover with lips; along x or y.
function duct(m, along, L) {
  const W = 40, D = 60, t = 1.6, pitch = 12, foot = 8;
  const B = (x0, x1, y0, y1, z0, z1, c) => (along === 'x' ? m.box(c, x0, x1, y0, y1, z0, z1) : m.box(c, y0, y1, x0, x1, z0, z1));
  B(0, L, 0, W, 0, t, C.duct);
  [[0, t], [W - t, W]].forEach(([y0, y1]) => {
    B(0, L, y0, y1, t, foot, C.duct);
    for (let s = 0; s + 6 <= L; s += pitch) B(s, Math.min(L, s + 6), y0, y1, foot, D - 2, C.duct);
  });
  B(0, L, -0.6, W + 0.6, D - 2, D, C.light);
  B(0, L, -0.6, 0.6, D - 7, D - 2, C.light);
  B(0, L, W - 0.6, W + 0.6, D - 7, D - 2, C.light);
}
const DUCTS = { 'duct-40x60-x550': ['x', 550], 'duct-40x60-x510': ['x', 510], 'duct-40x60-x430': ['x', 430], 'duct-40x60-x350': ['x', 350], 'duct-40x60-y710': ['y', 710], 'duct-40x60-y510': ['y', 510], 'duct-40x60-y160': ['y', 160] };
Object.entries(DUCTS).forEach(([id, [along, L]]) => { MODELS[id] = (m) => duct(m, along, L); });

// Schneider TeSys Vario VCF0 main switch through a door: 60 x 60 yellow front plate with the red
// rotary handle (drawn at OFF, with its padlock slot) in front of the door plane z 60, the 60 x 74 mm
// body behind it. Plate and body outline from distributor data; the handle's 35 mm reach assumed.
MODELS['vcf0'] = (m) => {
  const c = 30, v = 37, D = 60;
  m.box(C.black, 4, 56, 0, 74, 0, D - 12);
  m.box(C.dark, 0, 60, 7, 67, D - 12, D);
  m.box(C.yellow, 0, 60, 7, 67, D, D + 4);
  m.cyl(C.red, 'z', c, v, 22, D + 4, D + 14, 32);
  m.box(C.red, c - 22, c + 22, v - 6, v + 6, D + 14, D + 35);
  m.box(C.black, c + 8, c + 16, v - 6.2, v + 6.2, D + 18, D + 28);
};

// ELMEKO MSE 20 dehumidifier (64 x 124 x 67 mm, W x H x D) standing on a side wall: x out of the
// mounting face (outlet grille in front, x 67), y up (air intake on top, hose nipple below), z its
// width. Grilles, terminal and LED places assumed.
MODELS['mse-20'] = (m) => {
  const D = 67, H = 124, W = 64;
  m.box(C.light, 0, D, 8, H - 2, 0, W);
  m.box(C.dark, 4, D - 4, H - 2, H, 4, W - 4);
  for (let x = 8; x < D - 8; x += 8) m.box(C.light, x, x + 3, H - 1.8, H - 0.01, 5, W - 5);
  m.box(C.dark, D - 0.6, D - 0.02, 22, 88, 8, W - 8);
  for (let y = 26; y < 86; y += 8) m.box(C.light, D - 0.5, D, y, y + 3, 9, W - 9);
  m.cyl(C.green, 'x', 104, W / 2, 2, D - 0.5, D, 16);
  m.cyl(C.black, 'y', W / 2, D / 2, 5, 0, 9, 24);
};

// STEGO KTO 111 thermostat (60 x 33 x 41 mm, H x W x D): light housing, red setting dial in front.
MODELS['kto-111'] = (m) => {
  const W = 33, H = 60, D = 41;
  m.box(C.light, 0, W, 0, H, 0, D - 3);
  m.cyl(C.red, 'z', W / 2, 34, 12, D - 3.1, D - 0.4, 32);
  m.box(C.white, W / 2 - 1, W / 2 + 1, 36, 45, D - 0.5, D);
  m.box(C.dark, 5, 13, 4, 12, D - 3.1, D - 2.6);
  m.box(C.dark, W - 13, W - 5, 4, 12, D - 3.1, D - 2.6);
};

// MANN-FILTER CU 1919 cabin filter, 194 x 215 x 30 mm: pleated media (pleats across y, 4.6 mm
// pitch) between two side strips; x through the filter, y 194, z 215.
MODELS['cu-1919'] = (m) => {
  const X = 30, Y = 194, Z = 215, p = 4.6;
  m.box(C.white, 0, X, 0, 2, 0, Z);
  m.box(C.white, 0, X, Y - 2, Y, 0, Z);
  m.box(C.white, 0, X, 0, Y, 0, 3);
  m.box(C.white, 0, X, 0, Y, Z - 3, Z);
  const poly = [];
  for (let y = 2, k = 0; y <= Y - 2 + 1e-6; y += p / 2, k++) poly.push([Math.min(y, Y - 2), k % 2 ? X - 0.5 : 0.5]);
  for (let i = 0; i + 1 < poly.length; i++) {
    const [y0, x0] = poly[i];
    const [y1, x1] = poly[i + 1];
    m.quad(C.filter, [x0, y0, 3], [x1, y1, 3], [x1, y1, Z - 3], [x0, y0, Z - 3]);
  }
};

// ---- run ------------------------------------------------------------------------------------
const want = process.argv.slice(2);
Object.entries(MODELS).filter(([id]) => !want.length || want.includes(id)).forEach(([id, build]) => {
  const m = Mesh();
  build(m);
  const file = path.join(CAD, `PARAM_${id}`, `${id}.glb`);
  writeGlb(m, id, file);
  let n = 0;
  m.groups.forEach((g) => { n += g.pos.length / 9; });
  console.log(`${path.relative(CAD, file)}: ${n} triangles`);
});
