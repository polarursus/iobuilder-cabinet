// The air's way through the upper bearing platform of the lh-mvp tower, as printable parts
// (tools/fitgen features and ducts joined on one grid per part). Chain frame, mm.
//   manifold (stationary, blue ASA): an arc channel under the bearing housing, its top a flange
//     with the two housing kidneys' windows, pressed on a 2 mm EPDM gasket, three M4 screws into
//     the housing's bottom face; the riser's top enters its floor;
//   gallery (rotating, blue ASA): an arc channel on the head floor over its six kidneys, its
//     bottom a flange with their windows on a 2 mm EPDM gasket, four M4 screws into the head
//     floor; the pane nozzle rises from its roof at the window, the camera branch leaves its
//     inner wall and is cut 2.3 mm over the head floor, where the camera tube piece plugs in;
//   the air path through both (display only).
// Measured from the MI model's sections (mi-housing at Y 841..870, mi-head-floor at 877.7):
// the kidneys are annular slots r 139.47..162 (centre r 150.74, width 22.53), the housing's at
// phi 129.7..178 and 182..230.3, the head floor's six at 29.7..78, 79.7..128, 129.7..178,
// 182..230.3, 232..280.3 (mirror of the first), 282..330.3; housing bottom face Y 838.7, head
// floor top face Y 881.7.
//   node projects/lh-mvp/fittings/transfer.js [h mm, default 0.6]  -> fittings/out/transfer/
'use strict';

const path = require('path');
const F = require('../../../tools/fitgen/features.js');
const { branch, field } = require('../../../tools/fitgen/duct.js');
const { surfaceNets, writeGlb, writeStl } = require('../../../tools/fitgen/mesh.js');

const D2R = Math.PI / 180;
const cyl = (r, phi, y) => [r * Math.sin(phi * D2R), y, r * Math.cos(phi * D2R)];
const K = { rc: 150.74, w: 22.53 };
const endOff = (K.w / 2 / K.rc) / D2R;
const HOUSING_KID = [[129.7, 178], [182, 230.3]];
const FLOOR_KID = [[29.7, 78], [79.7, 128], [129.7, 178], [182, 230.3], [232, 280.3], [282, 330.3]];
const HOUSING_Y = 838.7;
const FLOOR_Y = 881.7;
const GASKET = 2;
// The window block's inlet port (Calc/window-2026-12-14/window_block.py: PORT, the block's
// bottom face at YC - 110): u +-75, w 175..187 (widened for the 45 m3/h curtain, user
// 2026-12-14); the nozzle's flange (4 mm, two M4 at u +-88) on a 1 mm gasket under it.
const WINDOW = { port: { u: 75, w0: 175, w1: 187, y: 946.7 }, gasket: 1, flange: { u: 96, w0: 168, w1: 194, r: 200, t: 4, screws: [-88, 88] } };
const FLANGE = 3;
const WALL = 2;
const R = { in: 133, out: 170 };
const SCREW = 2.25;
const kidneyWin = (span, grow, y0, y1) => F.kidney(K.rc, K.w + 2 * grow, span[0] + endOff, span[1] - endOff, y0, y1);

// Manifold: channel air r 135..168, Y 802..833.7, phi 123..237 (its floor as low as the lining's
// top at 798.7 lets it, for the 45 m3/h curtain); flange 833.7..836.7 with the windows, 2 mm
// gasket up to the housing; tabs at both ends and a boss at the bridge.
const MAN = { phi: [121, 239], yBot: 800, airBot: 802, flangeBot: HOUSING_Y - GASKET - FLANGE, flangeTop: HOUSING_Y - GASKET };
const MAN_SCREWS = [[152, 116], [152, 244], [166, 180]];
function manifold() {
  const { phi, yBot, flangeBot, flangeTop } = MAN;
  const body = F.union(
    F.arcSlab(R.in, R.out, flangeBot, flangeTop, phi[0], phi[1]),
    F.arcSlab(R.in, R.in + WALL, yBot, flangeBot, phi[0], phi[1]),
    F.arcSlab(R.out - WALL, R.out, yBot, flangeBot, phi[0], phi[1]),
    F.arcSlab(R.in, R.out, yBot, yBot + WALL, phi[0], phi[1]),
    F.arcSlab(R.in, R.out, yBot, flangeTop, phi[0], phi[0] + 1),
    F.arcSlab(R.in, R.out, yBot, flangeTop, phi[1] - 1, phi[1]),
    F.arcSlab(138, 166, flangeBot, flangeTop, phi[0] - 10, phi[0]),
    F.arcSlab(138, 166, flangeBot, flangeTop, phi[1], phi[1] + 10),
    F.upright(...F.polar(166, 180), 5, yBot, flangeTop)
  );
  const cuts = F.union(
    ...HOUSING_KID.map((s) => kidneyWin(s, 1, flangeBot - 1, flangeTop + 1)),
    ...MAN_SCREWS.map(([r, p]) => F.upright(...F.polar(r, p), SCREW, yBot - 1, flangeTop + 1))
  );
  return F.subtract(body, cuts);
}
function manifoldGasket() {
  return F.subtract(F.arcSlab(R.in, R.out, HOUSING_Y - GASKET, HOUSING_Y, MAN.phi[0], MAN.phi[1]),
    ...HOUSING_KID.map((s) => kidneyWin(s, 1, HOUSING_Y - GASKET - 1, HOUSING_Y + 1)),
    ...MAN_SCREWS.map(([r, p]) => F.upright(...F.polar(r, p), SCREW, HOUSING_Y - 3, HOUSING_Y + 1)));
}

// Gallery: flange 883.7..886.7 with the six windows on the gasket; channel air r 135..168 from
// the flange up H(phi) (22 at the ends, 32 at the window, for the 45 m3/h curtain), phi 24..336;
// tabs at both ends, bosses at two bridges near the outer wall.
const GAL = { phi: [24, 336], flangeBot: FLOOR_Y + GASKET, flangeTop: FLOOR_Y + GASKET + FLANGE };
const RAMP = { base: 22, rise: 10, centre: 180, half: 156 };
const H = (phi) => RAMP.base + RAMP.rise * Math.max(0, 1 - Math.abs(phi - RAMP.centre) / RAMP.half);
// Construction record of an arc slab whose top rises with H(phi) (yTop + H), for the B-rep export.
const rampSlab = (rIn, rOut, y0, yTop, a, b) => ({ op: 'rampSlab', rIn, rOut, y0, yTop, a, b, ramp: RAMP });
// End tabs, then bosses at the head floor's kidney bridges (79, 281; 129 and 231 also clamp the
// gallery's joints, so the window piece is held at both ends; the bridge at 180 lies under the
// pane nozzle).
const GAL_SCREWS = [[152, 19], [152, 341], [166, 79], [166, 281], [166, 129], [166, 231]];
function galleryBody() {
  const { phi, flangeBot, flangeTop } = GAL;
  const channel = (x, y, z) => {
    const r = Math.hypot(x, z);
    const p = (Math.atan2(x, z) / D2R + 360) % 360;
    const airTop = flangeTop + H(p);
    const walls = Math.min(
      Math.max(R.in - r, r - (R.in + WALL), flangeBot - y, y - (airTop + WALL)),
      Math.max((R.out - WALL) - r, r - R.out, flangeBot - y, y - (airTop + WALL)),
      Math.max(R.in - r, r - R.out, airTop - y, y - (airTop + WALL)),
      Math.max(R.in - r, r - R.out, flangeBot - y, y - flangeTop)
    );
    const ang = F.arcSigned(p, phi[0], phi[1], r);
    return Math.max(walls, ang);
  };
  F.tag(channel, { op: 'subtract', from: rampSlab(R.in, R.out, flangeBot, flangeTop + WALL, phi[0], phi[1]), of: [rampSlab(R.in + WALL, R.out - WALL, flangeTop, flangeTop, phi[0] - 1, phi[1] + 1)] });
  const ends = (p0, p1) => F.tag((x, y, z) => {
    const p = (Math.atan2(x, z) / D2R + 360) % 360;
    return F.arcSlab(R.in, R.out, flangeBot, flangeTop + H(p) + WALL, p0, p1)(x, y, z);
  }, rampSlab(R.in, R.out, flangeBot, flangeTop + WALL, p0, p1));
  return F.union(channel, ends(phi[0], phi[0] + 1), ends(phi[1] - 1, phi[1]),
    F.arcSlab(138, 166, flangeBot, flangeTop, phi[0] - 10, phi[0]),
    F.arcSlab(138, 166, flangeBot, flangeTop, phi[1], phi[1] + 10),
    ...GAL_SCREWS.slice(2).map(([r, p]) => F.upright(...F.polar(r, p), 5, flangeBot, flangeTop + H(p) + WALL)));
}
function galleryCuts() {
  return F.union(
    ...FLOOR_KID.map((s) => kidneyWin(s, 1, GAL.flangeBot - 1, GAL.flangeTop + 0.5)),
    ...GAL_SCREWS.map(([r, p]) => F.upright(...F.polar(r, p), SCREW, GAL.flangeBot - 1, GAL.flangeTop + H(p) + WALL + 1)));
}
function galleryGasket() {
  return F.subtract(F.arcSlab(R.in, R.out, FLOOR_Y, FLOOR_Y + GASKET, GAL.phi[0], GAL.phi[1]),
    ...FLOOR_KID.map((s) => kidneyWin(s, 1, FLOOR_Y - 1, FLOOR_Y + GASKET + 1)),
    ...GAL_SCREWS.map(([r, p]) => F.upright(...F.polar(r, p), SCREW, FLOOR_Y - 1, FLOOR_Y + GASKET + 1)));
}
// The channel's air (for the cuts where the branches join, and the air path).
function galleryAir() {
  return F.tag((x, y, z) => {
    const r = Math.hypot(x, z);
    const p = (Math.atan2(x, z) / D2R + 360) % 360;
    const airTop = GAL.flangeTop + H(p);
    return Math.max(R.in + WALL - r, r - (R.out - WALL), GAL.flangeTop - y, y - airTop, F.arcSigned(p, GAL.phi[0] + 1, GAL.phi[1] - 1, r));
  }, rampSlab(R.in + WALL, R.out - WALL, GAL.flangeTop, GAL.flangeTop, GAL.phi[0] + 1, GAL.phi[1] - 1));
}

// The pane nozzle and the camera branch of the head design (fittings/out/head/<best>).
function headBranches(genes) {
  const g = genes;
  const top = GAL.flangeTop + H(180);
  // The pane nozzle: from the gallery's roof at the window up to the window block's inlet port
  // (u +-75, w 175..187 in its bottom face at Y 946.7, Calc/window-2026-12-14), where
  // its flange seals on a 1 mm gasket.
  const nozzle = branch({
    points: [cyl(151.5, 180, top - 6), cyl(151.5, 180, top + 6), [0, WINDOW.port.y - 18, -(WINDOW.port.w0 + WINDOW.port.w1) / 2], [0, WINDOW.port.y - 1 - WINDOW.gasket, -(WINDOW.port.w0 + WINDOW.port.w1) / 2]],
    wall: WALL, across: [1, 0, 0], ends: ['open', 'open'], samples: 16,
    sections: [{ at: 0, a: 48, b: 15, n: 3 }, { at: 0.3, a: 48, b: 15, n: 3 }, { at: 0.85, a: WINDOW.port.u - 2, b: (WINDOW.port.w1 - WINDOW.port.w0) / 2 - 1, n: 6 }, { at: 1, a: WINDOW.port.u - 2, b: (WINDOW.port.w1 - WINDOW.port.w0) / 2 - 1, n: 6 }]
  });
  const pc = g.phc;
  const cameraSpec = ({
    points: [cyl(141, pc, GAL.flangeTop + H(pc) / 2), cyl(118, pc + g.d1, GAL.flangeTop + 8), cyl(86, pc + g.d2, GAL.flangeTop + 8), cyl(84, pc + g.d2, FLOOR_Y - 12), cyl(83, pc + g.d4, g.yo)],
    wall: WALL, normal: 'radial', ends: ['open', 'open'], samples: 10,
    sections: [{ at: 0, a: g.ac, b: g.bc, n: g.nc }]
  });
  const camera = branch(cameraSpec);
  return { nozzle, camera, cameraSpec };
}

function gridFor(box, h) {
  const origin = [box[0], box[2], box[4]].map((v) => Math.floor(v / h) * h);
  return { h, origin, nx: Math.ceil((box[1] - origin[0]) / h) + 1, ny: Math.ceil((box[3] - origin[1]) / h) + 1, nz: Math.ceil((box[5] - origin[2]) / h) + 1 };
}
const ring = (rMin, rMax) => (x, z) => { const r = Math.hypot(x, z); return r >= rMin && r <= rMax; };

function build(h, genes) {
  const parts = [];
  const mesh = (id, values, grid, colour, frame, material, note) => {
    const m = surfaceNets(values, grid);
    parts.push({ id, mesh: m, colour, frame, material, note });
  };
  // Manifold and its gasket (stationary).
  const gm = gridFor([-176, 176, MAN.yBot - 6, HOUSING_Y + 3, -176, 176], h);
  mesh('xfer-manifold', F.sample(manifold(), gm, ring(118, 176)), gm, '#2f6db5', 'stationary', 'pps-supply', 'manifold under the bearing housing');
  mesh('xfer-manifold-gasket', F.sample(manifoldGasket(), gm, ring(118, 176)), gm, '#2c2e31', 'stationary', 'foam-black', 'EPDM gasket 2 mm');
  // Gallery with the nozzle and the top of the camera branch (rotating), cut 2.3 mm over the
  // head floor; the camera branch below that is its own piece.
  const { nozzle, camera } = headBranches(genes);
  const gg = gridFor([-176, 176, FLOOR_Y + GASKET - 1, 975, -216, 176], h);
  const fBr = field([nozzle, camera], { h, grid: gg, blend: 3 });
  const body = F.sample(galleryBody(), gg, ring(70, 220));
  const cuts = F.sample(galleryCuts(), gg, ring(70, 220));
  const air = F.sample(galleryAir(), gg, ring(70, 220));
  const vals = new Float32Array(body.length);
  for (let c = 0; c < vals.length; c++) {
    const solid = Math.min(body[c], fBr.outer[c]);
    vals[c] = Math.max(solid, -fBr.air[c], -air[c], -cuts[c]);
  }
  // Nothing under the cut plane (the camera tube piece starts there).
  const j0 = Math.ceil((FLOOR_Y + GASKET + 0.3 - gg.origin[1]) / h);
  for (let k = 0; k < gg.nz; k++) for (let j = 0; j < Math.min(j0, gg.ny); j++) for (let i = 0; i < gg.nx; i++) vals[i + gg.nx * (j + gg.ny * k)] = Math.max(vals[i + gg.nx * (j + gg.ny * k)], 0.01);
  mesh('xfer-gallery', vals, gg, '#2f6db5', 'rotating', 'pps-supply', 'gallery with the pane nozzle and the top of the camera branch');
  const gk = gridFor([-176, 176, FLOOR_Y - 1, FLOOR_Y + GASKET + 1, -176, 176], h);
  mesh('xfer-gallery-gasket', F.sample(galleryGasket(), gk, ring(118, 176)), gk, '#2c2e31', 'rotating', 'foam-black', 'EPDM gasket 2 mm');
  // Air path at home: manifold air, the windows, the housing kidneys, the gap, the head floor
  // kidneys (stationary up to the gap), and the gallery's air with its branches (rotating).
  const manAir = (x, y, z) => {
    const r = Math.hypot(x, z);
    const p = Math.atan2(x, z) / D2R;
    return Math.max(R.in + WALL - r, r - (R.out - WALL), MAN.airBot - y, y - MAN.flangeBot, F.arcSigned(p, MAN.phi[0] + 1, MAN.phi[1] - 1, r));
  };
  const airS = F.union(manAir, ...HOUSING_KID.map((s) => kidneyWin(s, 0, MAN.flangeBot - 0.1, FLOOR_Y - 8)));
  const ga = gridFor([-176, 176, MAN.airBot - 2, FLOOR_Y - 8, -176, 176], h);
  mesh('xfer-air-stationary', F.sample(airS, ga, ring(118, 176)), ga, '#7fb8ec', 'stationary', 'air-supply', 'the supply air through the manifold and the housing kidneys');
  const airR = F.union(galleryAir(), ...FLOOR_KID.map((s) => kidneyWin(s, 0, FLOOR_Y - 8, GAL.flangeTop + 0.1)));
  const gr = gridFor([-176, 176, FLOOR_Y - 8, 975, -216, 176], h);
  const fa = field([nozzle], { h, grid: gr, blend: 3 });
  const airRv = F.sample(airR, gr, ring(70, 220));
  for (let c = 0; c < airRv.length; c++) airRv[c] = Math.min(airRv[c], fa.air[c]);
  mesh('xfer-air-head', airRv, gr, '#7fb8ec', 'rotating', 'air-supply', 'the supply air through the head floor kidneys, the gallery and the nozzle');
  return parts;
}

module.exports = { WINDOW, RAMP, rampSlab, build, manifold, manifoldGasket, galleryBody, galleryCuts, galleryAir, galleryGasket, headBranches, gridFor, ring, MAN, GAL, H, MAN_SCREWS, GAL_SCREWS, HOUSING_KID, FLOOR_KID, K, R, WALL };

if (require.main === module) {
  const fs = require('fs');
  const h = Number(process.argv[2] || 0.6);
  const out = path.join(__dirname, 'out', 'transfer');
  const tag = fs.readFileSync(path.join(__dirname, 'out', 'head', 'best.txt'), 'utf8').trim();
  const genes = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'head', tag, 'best.json'), 'utf8')).genes;
  const t0 = Date.now();
  const parts = build(h, genes);
  parts.forEach((p) => {
    writeGlb(p.mesh, path.join(out, `${p.id}.glb`), p.colour, p.id);
    if (!p.id.includes('air')) writeStl(p.mesh, path.join(out, `${p.id}.stl`));
    console.log(`${p.id}: ${p.mesh.indices.length / 3} triangles (${p.frame}, ${p.note})`);
  });
  fs.writeFileSync(path.join(out, 'parts.json'), JSON.stringify(parts.map(({ mesh, ...p }) => p), null, 1));
  console.log(`built in ${((Date.now() - t0) / 1000).toFixed(0)} s; MI holes: housing bottom M4 x 8 at ${MAN_SCREWS.map(([r, p]) => `r ${r} phi ${p}`).join(', ')}; head floor M4 at ${GAL_SCREWS.map(([r, p]) => `r ${r} phi ${p}`).join(', ')}`);
}
