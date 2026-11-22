window.Wiring = window.Wiring || {};

// Project settings for the engine (Wiring.project, the project's project.js): a value by dotted
// path with the engine default when the project sets none, and the role of a wall item (fan,
// outlet, cable hole) by its ref.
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

  return { get, merged, wallRole };
})();
