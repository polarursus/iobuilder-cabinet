window.Wiring = window.Wiring || {};

// Page definitions of the MVP draft schematic set: no circuit page is drawn yet, so the set holds
// the generated pages (cover, contents, cable and device lists); the self-check lists every
// conductor end that no circuit page places. Terminal diagrams and the bill of materials need the
// enclosure layout.
Wiring.schematicPages = (function () {
  'use strict';

  const C = (n) => Math.round(n * 25.7 * 10) / 10;

  const pages = [
    { kind: 'cover', title: 'Cover sheet' },
    { kind: 'toc', title: 'Table of contents' },
    { kind: 'cables', title: 'Cable list' },
    { kind: 'devices', title: 'Device list' }
  ];

  return { pages, C };
})();
