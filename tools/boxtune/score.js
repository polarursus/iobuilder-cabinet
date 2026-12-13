// Score of a box tuning design (lower is better) from its checks (design.js) and its two runs
// (tools/boxgen/eval.js digests: the summer peak, the winter night, and the winter night with the
// heater held on).
// The thermal terms are tools/boxgen/score.js's:
//   hot      2 per K the warmest air next to a device passes its rating less 10 K (summer)
//   plume    1.5 per K it passes its rating less 5 K with the heater held on (winter; when that
//            case was solved)
//   warm     0.5 per K of the devices' mean air temperature over 25 C (summer)
//   even     the device layer's air: its deviation plus a quarter of its 5-95 % range (summer),
//            plus a third of the winter night's deviation
//   tower    1 per K of the air the booster takes over 20 C in summer, 1.5 per K under 18 C on
//            the winter night
//   unit     1 per 100 W the climate unit cools in summer
// and the parts: 0.3 per plate and 1 per 200 cm2 of plate, 0.5 per metre of hose over the drawn
// 0.38 m. An infeasible design (overlaps) is not solved: 100 plus its overlap in tens of cm3.
'use strict';
const BM = require('../boxgen/model.js');

const DRAWN_HOSE_M = 0.375;

function score(checks, res) {
  if (checks.overlaps.length) return { total: 100 + checks.overlapCm3 / 10, feasible: false, terms: { overlap: checks.overlapCm3 } };
  const s = res.runs['summer-peak'];
  const w = res.runs['winter-night'];
  const h = res.runs['winter-plume'];
  const keys = Object.keys(BM.DEVICES).filter((k) => s.airMax[k] !== undefined);
  const rated = (k) => BM.DEVICES[k][1];
  const hot = keys.reduce((a, k) => a + Math.max(0, s.airMax[k] - (rated(k) - 10)), 0);
  const plume = keys.reduce((a, k) => a + Math.max(0, ((h ? h.airMax[k] : 0) || 0) - (rated(k) - 5)), 0);
  const warm = Math.max(0, keys.reduce((a, k) => a + s.air[k], 0) / keys.length - 25);
  const even = s.spread.sd + 0.25 * (s.spread.p95 - s.spread.p05) + w.spread.sd / 3;
  const tower = (s.tower.tIntake - 20) + 1.5 * Math.max(0, 18 - w.tower.tIntake);
  const unit = s.unit.coolW / 100;
  const parts = 0.3 * checks.vanes + checks.vaneCm2 / 200 + 0.5 * Math.max(0, checks.hoseM - DRAWN_HOSE_M);
  const terms = { hot: 2 * hot, plume: 1.5 * plume, warm: 0.5 * warm, even, tower, unit, parts };
  return { total: Object.values(terms).reduce((a, b) => a + b, 0), feasible: true, terms };
}

module.exports = { score };
