// Box-only flow and heat model of a box tuning design (tools/boxtune/design.js) for the native
// solver: the box with its lining and every part as the coupled study draws it (lh-mvp
// tower-sim.js boxOnly: the booster's funnel and cylindrical filter, the return foot, hose and
// head carved, the deflector plates), the camera tower one lumped link as in tools/boxgen/
// model.js (the booster's curve against the loop, the tower's heat and losses calibrated on the
// coupled study), the filter's drop as tower-sim.js takes it.
//   config(W, design)  -> sim config for tools/lib/sim-grid.js build() (design.items)
//   runs(W, design)    -> the summer peak, the winter night (-EB3 on its thermostat) and, with
//                         design.plume, the winter night with -EB3 held on (its plume against
//                         the devices)
'use strict';

const BM = require('../boxgen/model.js');

const FILTER = { dpPa: 30, atM3h: 34 };

function config(W, design) {
  const B = W.site.box;
  const part = W.siteSim.boxOnly(design.items);
  const present = new Set(design.items.map((it) => it.ref));
  const ids = Object.fromEntries(Object.entries(BM.DEVICES).filter(([, [ref]]) => present.has(ref)).map(([k, [ref]]) => [k, `box-${ref}`]));
  return {
    materials: W.siteSim.materials,
    envelope: [{ box: part.boxIn }],
    steps: part.steps,
    zones: [{ id: 'box', title: 'Electrical box', test: () => true }],
    patches: { ports: {}, faces: part.faces, cells: part.cells },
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

const CASES = [['summer-peak.coupled', 'summer-peak', 'summer-peak'], ['winter-night.coupled', 'winter-night', 'winter-night'], ['winter-night.coupled.eb3-on', 'winter-plume', 'winter-night']];

function runs(W, design) {
  const all = W.siteSim.runs();
  const T = BM.TOWER;
  return CASES.filter(([, kind]) => kind !== 'winter-plume' || (design && design.plume)).map(([id, kind, heat]) => {
    const r = all.find((x) => x.id === id);
    if (!r) throw new Error(`boxtune: no run ${id} in the coupled study`);
    const keep = (name) => r.links.find((l) => l.name === name);
    const links = [
      { name: 'tower', a: 'boxHose', b: 'boxConduit', mode: 'law', R2: T.R2, R1: FILTER.dpPa / (FILTER.atM3h / 3600), fan: { p0: T.p0, qFreeM3h: T.qFreeM3h }, ua: T.ua, heatW: T.heatW[heat] },
      keep('climate unit'),
      keep('-EB3')
    ].filter(Boolean);
    const loads = Object.fromEntries(Object.entries(r.loads).filter(([k]) => k.startsWith('box-')));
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

module.exports = { config, runs, FILTER };
