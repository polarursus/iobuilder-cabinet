globalThis.Wiring = globalThis.Wiring || {};

// Air properties and the heat transfer correlations the CFD solver shares with the lumped
// model. SI units: m, s, W, K (temperatures in degC unless a name ends in K).
Wiring.cfdProps = (function () {
  'use strict';

  const SIGMA = 5.670e-8;
  const K0 = 273.15;
  const GRAVITY = 9.81;

  // Dry air at 1 atm, linear fits valid from 0 to 80 degC.
  function air(tC) {
    const t = typeof tC === 'number' ? tC : 30;
    const rho = 353 / (t + K0);
    const mu = 1.72e-5 + 4.8e-8 * t;
    const k = 0.0241 + 7.6e-5 * t;
    const cp = 1006;
    return { rho, mu, k, cp, nu: mu / rho, alpha: k / (rho * cp), beta: 1 / (t + K0), rhoCp: rho * cp, pr: (mu * cp) / k };
  }

  const cube = (a, b) => Math.cbrt(a * a * a + b * b * b);

  // Natural convection on a surface, laminar correlations for air. orient: 'side' (vertical),
  // 'up' (horizontal, facing up) or 'down' (facing down). dT = surface minus air.
  function hNatural(orient, dT, L) {
    const x = Math.max(Math.abs(dT), 0.5) / Math.max(L, 0.01);
    if (orient === 'side') return 1.42 * Math.pow(x, 0.25);
    const warmUp = orient === 'up' ? dT > 0 : dT < 0;
    return (warmUp ? 1.32 : 0.59) * Math.pow(x, 0.25);
  }

  // Forced convection of a laminar flat plate, h = 3.9 sqrt(v / L).
  const hForced = (v, L) => (v > 0 ? 3.9 * Math.sqrt(v / Math.max(L, 0.01)) : 0);

  // Mixed convection: natural and forced parts combined in cube root sum.
  const hMixed = (orient, dT, v, L) => cube(hNatural(orient, dT, L), hForced(v, L));

  // Linearised radiation coefficient between two surfaces at tA and tB (degC).
  function hRadiation(eps, tA, tB) {
    const a = tA + K0;
    const b = tB + K0;
    return eps * SIGMA * (a * a + b * b) * (a + b);
  }

  // Effective emissivity of two parallel grey plates.
  const epsParallel = (e1, e2) => 1 / (1 / e1 + 1 / e2 - 1);

  return { SIGMA, K0, GRAVITY, air, cube, hNatural, hForced, hMixed, hRadiation, epsParallel };
})();
