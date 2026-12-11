// Score of a layout variant (lower is better) from its checks (layout.js) and its two runs
// (eval.js: the summer peak and the winter night with the heater held on). Terms, in points:
//   hot      2 per K the warmest air next to a device passes its rating less 10 K (summer)
//   plume    1.5 per K it passes its rating less 5 K with the heater on (winter)
//   warm     0.5 per K of the devices' mean air temperature over 25 C (summer)
//   even     the standard deviation of the air in the device layer, plus a quarter of its
//            5 to 95 % range (summer), plus a third of the winter one's deviation
//   tower    1 per K of the air the booster takes over 20 C in summer, 1.5 per K under 18 C in
//            winter (cold to the tower in summer, warm in winter)
//   unit     1 per 100 W the climate unit cools in summer
//   parts    0.8 per box fan, 0.3 for the baffle, 2 per kg of printed ducts, 0.3 per weighted
//            metre of cable between the blocks, 1 per 25 mm the board's I/O edge stands off its
//            duct past 50 mm, 2 per sensitive device near the heater
// An infeasible layout (overlaps) is not solved: 100 plus its overlap in tens of cm3.
'use strict';
const M = require('./model.js');

function score(checks, res) {
  if (checks.overlaps.length) return { total: 100 + checks.overlapCm3 / 10, feasible: false, terms: { overlap: checks.overlapCm3 } };
  const s = res.runs['summer-peak'];
  const w = res.runs['winter-night'];
  const keys = Object.keys(M.DEVICES).filter((k) => s.airMax[k] !== undefined);
  const rated = (k) => M.DEVICES[k][1];
  const hot = keys.reduce((a, k) => a + Math.max(0, s.airMax[k] - (rated(k) - 10)), 0);
  const plume = keys.reduce((a, k) => a + Math.max(0, (w.airMax[k] || 0) - (rated(k) - 5)), 0);
  const warm = Math.max(0, keys.reduce((a, k) => a + s.air[k], 0) / keys.length - 25);
  const even = s.spread.sd + 0.25 * (s.spread.p95 - s.spread.p05) + w.spread.sd / 3;
  const tower = (s.tower.tIntake - 20) + 1.5 * Math.max(0, 18 - w.tower.tIntake);
  const unit = s.unit.coolW / 100;
  const parts = 0.8 * checks.fans + (checks.baffle ? 0.3 : 0) + 2 * checks.printedKg + 0.3 * checks.cableM + checks.ioDuct / 25 + 2 * checks.heaterNear.length;
  const terms = { hot: 2 * hot, plume: 1.5 * plume, warm: 0.5 * warm, even, tower, unit, parts };
  return { total: Object.values(terms).reduce((a, b) => a + b, 0), feasible: true, terms };
}

module.exports = { score };
