// Box-only flow and heat model of a layout variant of the lh-mvp electrical box for the native
// solver (tools/sim/): the box, its lining and its parts from the variant's layout items, the
// cold supply path and the tower return as lumped ducts, and the camera tower as one lumped
// link calibrated on the coupled study (projects/lh-mvp/sim, a291a12):
//   flow   the booster's straight curve (one ebm-papst 3214 J/2H4P at 50 % PWM: 266 Pa shut-off,
//          165 m3/h free; the Delta pair it replaced: 262 Pa, 174 m3/h) against the whole loop
//          (filter, hose, tower, conduit) as dp = R1 Q + R2 Q^2: about 34 m3/h as coupled
//   heat   T_return = T_amb + (T_intake - T_amb) exp(-UA / rho cp Q) + H / (rho cp Q):
//          UA 6.5 W/K and H 30.5 W from the two winter runs (booster heat included), H 43.9 W
//          at the summer peak and 48.8 W in humid summer (sun on the tower). All four coupled
//          runs are met within 0.05 K.
// The variant (tools/boxgen/layout.js) gives boxes in the enclosure frame [x0, x1, y0, y1, z0, z1]
// (x from the left wall, y up from the box bottom, z from the back wall).
//   config(W, v)  -> sim config for tools/lib/sim-grid.js build()
//   runs(W, v)    -> the solver runs of the study cases
'use strict';

const TOWER = {
  p0: 266, qFreeM3h: 165, ua: 6.51,
  R2: 2.174e6,
  heatW: { 'summer-peak': 43.9, 'summer-humid': 48.8, 'winter-fog': 30.5, 'winter-night': 30.5 }
};
// Linked parts (their blocks are ports of links), and the parts of the lumped cold path.
const FANS = ['GQ2', 'GQ3'];
const COLD_PATH = ['GQ1', 'GQ4', 'GQ1-seat', 'hose-nut', 'GQ1-gasket', 'GQ1-adapter', 'GQ1-flange', 'GQ1-cap', 'GQ1-cassette', 'GQ1-filter', 'duct-standoff'];
const LINKED = FANS.concat(['EB3', 'EC1'], COLD_PATH);
const MATERIAL_OF = { plate: 'plate', duct: 'wireDuct', rail: 'steel', part: 'plastic', device: 'device' };
const PART_OF = { plate: 'box-plate', duct: 'box-wire-ducts', rail: 'box-rails', part: 'box-terminals' };
const BREATHERS = ['vent', 'vent-2'];
const EB3_GAP = 60;
const SLAB = 12;
// Site face code (2 * axis + (positive ? 1 : 0)) of the direction from the air on a side of an
// enclosure box into the box: enclosure +x is site -z, +y is +y, +z is +x.
const SITE_DIR = { '-x': 4, '+x': 5, '-y': 3, '+y': 2, '-z': 1, '+z': 0 };

function frame(W) {
  const B = W.site.box;
  // Enclosure (x, y, z) -> site (z - d/2, y + base, z1 - x).
  const site = (b) => [b[4] - B.d / 2, b[5] - B.d / 2, b[2] + B.base, b[3] + B.base, B.z1 - b[1], B.z1 - b[0]];
  return { B, site, boxIn: [-B.d / 2, B.d / 2, B.base, B.y1, B.z0, B.z1] };
}

// Air slab in front of a face of an enclosure box (side '-x' .. '+z') and the site direction
// from that air into the box.
function faceSpec(F, b, side, title) {
  const a = 'xyz'.indexOf(side[1]);
  const o = b.slice();
  if (side[0] === '+') { o[2 * a] = b[2 * a + 1]; o[2 * a + 1] = b[2 * a + 1] + SLAB; }
  else { o[2 * a + 1] = b[2 * a]; o[2 * a] = b[2 * a] - SLAB; }
  return { air: { box: F.site(o) }, dir: SITE_DIR[side], title, group: 'box' };
}

const itemsOf = (v, ref) => v.items.filter((it) => it.ref === ref);
const encBox = (it) => [it.box.min[0], it.box.max[0], it.box.min[1], it.box.max[1], it.box.min[2], it.box.max[2]];
function boxOf(v, ref) {
  const l = itemsOf(v, ref);
  if (!l.length) return null;
  const b = l.map(encBox);
  return [0, 1, 2].flatMap((k) => [Math.min(...b.map((x) => x[2 * k])), Math.max(...b.map((x) => x[2 * k + 1]))]);
}

function steps(W, v) {
  const F = frame(W);
  const [x0, x1, y0, y1, z0, z1] = F.boxIn;
  const clip = (b) => {
    const c = b.map((x, k) => (k % 2 ? Math.min(x, F.boxIn[k]) : Math.max(x, F.boxIn[k])));
    return c[1] > c[0] && c[3] > c[2] && c[5] > c[4] ? c : null;
  };
  const t = 1.5;
  const e = 10;
  const out = [{ paint: [
    { box: [x0 - t, x0, y0 - e, y1 + e, z0 - e, z1 + e], grow: 'lo' },
    { box: [x1, x1 + t, y0 - e, y1 + e, z0 - e, z1 + e], grow: 'hi' },
    { box: [x0 - e, x1 + e, y0 - t, y0, z0 - e, z1 + e], grow: 'lo' },
    { box: [x0 - e, x1 + e, y1, y1 + t, z0 - e, z1 + e], grow: 'hi' },
    { box: [x0 - e, x1 + e, y0 - e, y1 + e, z0 - t, z0], grow: 'lo' },
    { box: [x0 - e, x1 + e, y0 - e, y1 + e, z1, z1 + t], grow: 'hi' }
  ], material: 'boxSteel', label: 'Box body and door', part: 'box-body' }];
  const lining = itemsOf(v, 'lining').map((it) => clip(F.site(encBox(it)))).filter(Boolean);
  out.push({ paint: lining.map((b) => ({ box: b })), material: 'foam', label: 'Box lining', part: 'box-lining' });
  const deep = 30;
  const wallHole = (ref) => {
    const o = boxOf(v, ref);
    return { box: F.site([0, deep, o[2], o[3], o[4], o[5]]) };
  };
  const vents = BREATHERS.map((ref) => {
    const o = boxOf(v, ref);
    return { box: F.site([o[0], o[1], 0, deep, o[4], o[5]]) };
  });
  out.push({ carve: [wallHole('EC1-ret'), wallHole('EC1-cold')].concat(vents), label: 'Lining cut-outs (unit, breathers)' });
  const groups = new Map();
  v.items.forEach((it) => {
    if (!MATERIAL_OF[it.kind] || (it.ref && LINKED.includes(it.ref))) return;
    const b = clip(F.site(encBox(it)));
    if (!b) return;
    const id = it.kind === 'device' ? `box-${it.ref}` : PART_OF[it.kind];
    if (!groups.has(id)) groups.set(id, { material: MATERIAL_OF[it.kind], prims: [] });
    groups.get(id).prims.push(it.kind === 'plate' ? { box: b, grow: 'lo' } : { box: b });
  });
  groups.forEach((g, id) => out.push({ paint: g.prims, material: g.material, label: id, part: id }));
  // Lumped ducts and the linked parts: adiabatic blocks whose faces are the ends of the links.
  const ports = v.cold.body.concat(v.ret ? v.ret.body : []).map((b) => ({ box: F.site(b) }));
  FANS.forEach((ref) => { if (v.fans[ref]) ports.push({ box: F.site(boxOf(v, ref)) }); });
  if (v.heater) ports.push({ box: F.site(heaterBody(v)) });
  const cf = boxOf(v, 'conduit-flange');
  ports.push({ box: F.site([Math.max(0, cf[0]), 600, cf[2], cf[3], cf[4], cf[5]]) });
  out.push({ force: ports, material: 'port', label: 'Lumped ducts, fans, heater, conduit stub' });
  if (v.baffle) out.push({ paint: [{ box: F.site(boxOf(v, 'cold-baffle')) }], material: 'plastic', label: 'Cold air baffle', part: 'box-cold-baffle' });
  const open = (ref) => {
    const o = boxOf(v, ref);
    return { box: F.site([-12, 0.5, o[2], o[3], o[4], o[5]]) };
  };
  out.push({ force: [open('EC1-ret'), open('EC1-cold')], material: 'port', only: ['boxSteel', 'outside'], label: 'Climate unit openings' });
  const ec = boxOf(v, 'EC1');
  const sy0 = F.B.base + 50;
  out.push({ force: [
    { box: [x0 - 20, x1 + 20, y1, y1 + 20, z0 - 20, z1 + 20] },
    { box: [x0 - 20, x0, sy0, y1 + 20, z0 - 20, z1 + 20] },
    { box: [x0 - 20, x1, sy0, y1 + 20, z0 - 20, z0] },
    { box: F.site([-20, 0, ec[2], ec[3], ec[4], ec[5]]) }
  ], material: 'shaded', only: ['outside'], label: 'Shaded outside the box walls' });
  return out;
}

// -EB3 stands EB3_GAP over the bare floor on its rail: air in under its body.
function heaterBody(v) {
  const b = boxOf(v, 'EB3');
  return [b[0], b[1], b[2] + EB3_GAP, b[3], b[4], b[5]];
}

function faces(W, v) {
  const F = frame(W);
  const f = {
    boxHose: faceSpec(F, v.cold.mouth.box, v.cold.mouth.side, 'cold supply path intake'),
    boxConduit: v.ret ? faceSpec(F, v.ret.outlet.box, v.ret.outlet.side, 'tower return outlet') : faceSpec(F, (() => {
      const c = boxOf(v, 'conduit-flange');
      return [Math.max(0, c[0]), 600, c[2], c[3], c[4], c[5]];
    })(), '-x', 'conduit stub in the box'),
    unitIn: faceSpec(F, (() => { const o = boxOf(v, 'EC1-ret'); return [-12, 0, o[2], o[3], o[4], o[5]]; })(), '+x', 'climate unit intake'),
    unitOut: faceSpec(F, (() => { const o = boxOf(v, 'EC1-cold'); return [-12, 0, o[2], o[3], o[4], o[5]]; })(), '+x', 'climate unit cold outlet')
  };
  FANS.forEach((ref) => {
    if (!v.fans[ref]) return;
    const b = boxOf(v, ref);
    const fl = v.fans[ref];
    f[`${ref}In`] = faceSpec(F, b, fl.from, `-${ref} intake`);
    f[`${ref}Out`] = faceSpec(F, b, fl.to, `-${ref} outlet`);
  });
  if (v.heater) {
    const h = heaterBody(v);
    f.eb3In = faceSpec(F, h, '-y', '-EB3 intake');
    f.eb3Out = faceSpec(F, h, '+y', '-EB3 outlet');
  }
  return f;
}

function vents(W, v) {
  const F = frame(W);
  return Object.fromEntries(BREATHERS.map((ref, i) => {
    const o = boxOf(v, ref);
    return [`vent${i ? i + 1 : ''}`, { air: { box: F.site([o[0], o[1], 0, 32, o[4], o[5]]) }, title: `breather ${i + 1}` }];
  }));
}

// Box devices with their rated air temperature (C), the same as the coupled study's.
const DEVICES = { iep: ['KF5', 50], up: ['KF1', 70], kf2: ['KF2', 85], router: ['TF1', 75], drive: ['TA1', 55], psu24: ['TB1', 85], psu12: ['TB2', 85], contactor: ['QA1', 70] };

function config(W, v) {
  const F = frame(W);
  const present = new Set(v.items.map((it) => it.ref));
  const ids = Object.fromEntries(Object.entries(DEVICES).filter(([, [ref]]) => present.has(ref)).map(([k, [ref]]) => [k, `box-${ref}`]));
  const B = F.B;
  return {
    materials: W.siteSim.materials,
    envelope: [{ box: F.boxIn }],
    steps: steps(W, v),
    zones: [{ id: 'box', title: 'Electrical box', test: () => true }],
    patches: { ports: {}, faces: faces(W, v), cells: vents(W, v) },
    contacts: [],
    grid: { min: [-B.d / 2 - 24, B.base - 24, B.z0 - 24], max: [B.d / 2 + 24, B.y1 + 24, B.z1 + 24], align: [-B.d / 2, B.base, B.z0] },
    // The solver's monitored temperatures (pane, camera, motor) watch three box devices here.
    report: {
      parts: Object.assign({ pane: ids.kf2, camera: ids.iep, motor: ids.drive }, ids),
      airAround: ids,
      pane: { part: ids.kf2, inner: 0, outer: 0, clear: [1, 0] }
    }
  };
}

// The study cases of a variant: the summer peak, and the winter night with -EB3 held on (its
// plume against the devices round it).
const CASES = [['summer-peak.coupled', 'summer-peak'], ['winter-night.coupled.eb3-on', 'winter-night']];

function runs(W, v) {
  const all = W.siteSim.runs();
  return CASES.map(([id, kind]) => {
    const r = all.find((x) => x.id === id);
    if (!r) throw new Error(`boxgen: no run ${id} in the coupled study`);
    // Boosters in series: their pressures add, the free flow stays.
    const qFree = TOWER.qFreeM3h;
    const p0 = TOWER.p0 * (v.boosters || 1);
    const R1 = v.filter.dpPa / (v.filter.atM3h / 3600);
    const keep = (name) => r.links.find((l) => l.name === name);
    const links = [{ name: 'tower', a: 'boxHose', b: 'boxConduit', mode: 'law', R2: TOWER.R2, R1, fan: { p0, qFreeM3h: qFree }, ua: TOWER.ua, heatW: TOWER.heatW[kind] }, keep('climate unit')];
    FANS.forEach((ref) => { if (v.fans[ref]) links.push(Object.assign({}, keep(`-${ref}`), { a: `${ref}In`, b: `${ref}Out` })); });
    if (v.heater) links.push(keep('-EB3'));
    const loads = Object.fromEntries(Object.entries(r.loads).filter(([k]) => k.startsWith('box-') && v.items.some((it) => `box-${it.ref}` === k)));
    return {
      id: `${kind}.box`, title: `${r.title}; box alone, tower lumped`, case: r.case, arrangement: 'box', joint: 'none', coupled: true,
      ambient: r.ambient, sun: r.sun, pocket: r.pocket,
      supply: { T: 22, m3h: 34 },
      leak: { curve: [[0.01, 0], [3000, 0]], gapH: 0 },
      transfer: { dir: 0, R2: 0, Rch: 0, slotArea: 1, slotShare: 1 },
      links, vents: r.vents, loads, dew: r.dew
    };
  });
}

module.exports = { config, runs, boxOf, encBox, DEVICES, TOWER, LINKED, COLD_PATH };
