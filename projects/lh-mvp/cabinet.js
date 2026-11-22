window.Wiring = window.Wiring || {};

// No enclosure layout yet: the double-walled outdoor cabinet is to be sized from its content
// (projects/lh-mvp/DECISIONS.md). The object keeps the shape the engine reads, with nothing placed;
// project.js layout: false keeps the layout sections off.
Wiring.cabinet = {
  enclosure: null,
  plate: null,
  parts: Wiring.parts.catalogue([]),
  rails: [],
  ducts: [],
  free: [],
  fixings: [],
  walls: [],
  top: [],
  door: [],
  outside: [],
  panels: [],
  fuses: [],
  supplies: [],
  losses: [],
  thermal: null,
  stockLengths: {}
};
