window.Wiring = window.Wiring || {};

// Project dropdown of the masthead: lists the projects of the registry, shows the one loaded,
// and opens the page for another one, remembered as the viewer's last choice.
Wiring.projectSelect = (function () {
  'use strict';

  function attach(select) {
    const L = Wiring.projectLoader;
    if (!select || !L) return;
    select.textContent = '';
    L.projects.forEach((p) => {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.title;
      o.selected = p.id === L.id;
      select.appendChild(o);
    });
    select.addEventListener('change', () => {
      const id = select.value;
      if (id === L.id) return;
      L.remember(id);
      location.assign(L.urlFor(id));
    });
  }

  attach(document.getElementById('project-select'));
  return { attach };
})();
