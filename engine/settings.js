window.Wiring = window.Wiring || {};

// Project settings for the engine (Wiring.project, the project's project.js): a value by dotted
// path with the engine default when the project sets none, the role of a wall item (fan,
// outlet, cable hole) by its ref, whether the project has an enclosure layout and whether its
// conductors are routed.
Wiring.settings = (function () {
  'use strict';

  const project = () => Wiring.project || {};

  function get(path, fallback) {
    let v = project().settings;
    for (const key of path.split('.')) {
      if (v === undefined || v === null) break;
      v = v[key];
    }
    return v === undefined || v === null ? fallback : v;
  }

  // Engine defaults with the keys the project sets laid over them.
  const merged = (path, defaults) => Object.assign({}, defaults, get(path, {}));

  const wallRole = (ref) => (project().wallRoles || {})[ref] || null;

  // False for a project without an enclosure layout yet (project.js layout: false): no 3D view,
  // routes, lengths, cabinet sheets, dimensioning, thermal model or purchasing quantities.
  const hasLayout = () => project().layout !== false;

  // False while no conductor is routed: without a layout, or with a placement layout only
  // (project.js layout: 'placement': enclosure, plate and parts placed, no conductor routes),
  // so there are no lengths, thermal model or purchasing quantities either.
  const hasRoutes = () => hasLayout() && project().layout !== 'placement';

  // A bill of materials: with routes, or as a cost estimate of a placement layout whose project
  // gives BOM defaults (its wire and cable quantities are then estimates, not orders).
  const hasBom = () => hasRoutes() || (hasLayout() && !!Wiring.bomDefaults);

  return { get, merged, wallRole, hasLayout, hasRoutes, hasBom };
})();
