// The tower stubs the evolved ducts connect to, in the chain frame (site Y = chain +
// Wiring.towerParams.dz; site.js ports hold the same stubs in the site frame). Both radial at
// phi 0 (the box side): y = the stub axis height, rIn / rOut its radii, end = the stub end's
// distance from the tower axis outside the main tube, hole = the main tube opening's radius
// (Calc/tower-2026-12-12/main_tube.py).
'use strict';

module.exports = {
  supply: { y: 758.7, rIn: 37.5, rOut: 40, end: 210, hole: 50 },
  ret: { y: 648.7, rIn: 28, rOut: 31, end: 210, hole: 41 }
};
