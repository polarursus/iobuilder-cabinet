window.Wiring = window.Wiring || {};

// Lookups into the parts library (parts/) for the devices of the loaded project: the library
// parts a device ref maps to (Wiring.projectParts, the project's parts.js), their size,
// conductor entries and models, and the catalogue entries of the terminal types a project uses.
Wiring.parts = (function () {
  'use strict';

  const CATALOGUE = ['name', 'example', 'w', 'h', 'd', 'railAt'];

  const lib = () => Wiring.partsLibrary || {};
  const project = () => Wiring.projectParts || {};

  // Library ids of a device or rail ref, in project order ([] when it maps to none).
  function idsOf(ref) {
    const map = Object.assign({}, project().devices, project().rails);
    const v = map[ref];
    return v ? [].concat(v) : [];
  }

  const device = (id) => (lib().devices || {})[id] || null;
  const devicesOf = (ref) => idsOf(ref).map(device).filter(Boolean);
  const terminal = (type) => (lib().terminals || {})[type] || null;

  // Size of a device on a rail ({ w, h, d, railAt }) from its first library part with one.
  function sizeOf(ref) {
    const part = devicesOf(ref).find((p) => p.size);
    if (!part) throw new Error(`no size for -${ref} in the parts library`);
    return Object.assign({}, part.size);
  }

  // Measured conductor entries of a device ref (pin -> { dir, at }), or null.
  function entriesOf(ref) {
    const part = devicesOf(ref).find((p) => p.entries);
    return part ? part.entries : null;
  }

  // Catalogue entries (name, example, size) of the terminal types a project uses, by type.
  function catalogue(types) {
    const out = {};
    types.forEach((type) => {
      const p = terminal(type);
      if (!p) throw new Error(`terminal type ${type} is not in the parts library`);
      const e = {};
      CATALOGUE.forEach((k) => { if (p[k] !== undefined) e[k] = p[k]; });
      out[type] = e;
    });
    return out;
  }

  return { idsOf, device, devicesOf, terminal, sizeOf, entriesOf, catalogue };
})();
