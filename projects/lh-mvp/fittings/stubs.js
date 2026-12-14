// The tower stubs the evolved ducts connect to, in the chain frame (site Y = chain +
// Wiring.towerParams.dz; site.js ports hold the same stubs in the site frame). Both radial at
// phi 0 (the box side): y = the stub axis height, rIn / rOut its radii, end = the stub end's
// distance from the tower axis outside the main tube, hole = the main tube opening's radius
// (Calc/tower-2026-12-12/main_tube.py).
'use strict';

module.exports = {
  // DN 125 supply (its hose over a D127 x 2.5 stub) as high as the head skirt (chain 824 at r 184)
  // lets it, 15 mm under it; DN 100 return (a D102 x 2.5 stub) straight out of the motor space
  // (chain 245.7..354, under the motor deck), its opening clear of the main tube's bottom.
  supply: { y: 735, rIn: 61, rOut: 63.5, end: 210, hole: 73.5 },
  ret: { y: 309, rIn: 48.5, rOut: 51, end: 210, hole: 61 }
};
