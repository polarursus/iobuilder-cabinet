window.Wiring = window.Wiring || {};

// List sections (checklist, wire, cable and device lists, material schedule, bill of
// materials, open items): their data tables are built when the section is first shown and
// print as plain HTML tables (Wiring.grid).
Wiring.sectionTables = (function () {
  'use strict';

  let current = null;

  function attach() {
    Wiring.shell.register('table', {
      show: (sec) => {
        current = sec;
        Wiring.grid.sectionShown(sec.el);
      },
      hide: () => { current = null; },
      beforePrint: (sec) => Wiring.grid.beforePrint(sec.el),
      afterPrint: (sec) => Wiring.grid.afterPrint(sec.el),
      elementId: (key, sec) => (sec ? Wiring.grid.elementId(key, sec.el) : null),
      ready: (sec) => Wiring.grid.sectionReady(sec.el)
    });
  }

  return { attach, current: () => current };
})();
