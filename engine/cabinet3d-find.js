window.Wiring = window.Wiring || {};

// Wire finder of the 3D view: a wire number (84), a cable core (WG2/3) or a cable (WG2, with
// all its cores), several separated by spaces or commas, leaves only the stubs of those
// conductors in the view and keeps their runs drawn and listed (cabinet3d-paths.js), as if
// they were clicked. A term that names no conductor exactly finds the ones whose number starts
// with it. Each search replaces the runs the previous one kept; runs clicked by hand stay. An
// empty search gives the stubs back to the cabling filter (cabinet3d-view.js), which reads
// stage.wireFind (the set of found stubs, or null).
Wiring.cabinet3dFind = (function () {
  'use strict';

  const DELAY = 200;

  const norm = (s) => String(s || '').trim().replace(/^-+/, '').toLowerCase();

  function terms(text) {
    return String(text || '').split(/[\s,;]+/).map(norm).filter(Boolean);
  }

  function find(stubs, list) {
    const found = new Set();
    list.forEach((t) => {
      const exact = stubs.filter((m) => {
        const meta = m.userData.meta;
        return norm(meta.tag) === t || (meta.cableId && norm(meta.cableId) === t);
      });
      const hits = exact.length ? exact : stubs.filter((m) => norm(m.userData.meta.tag).startsWith(t));
      hits.forEach((m) => found.add(m));
    });
    return found;
  }

  // els: { input, status }; view: { state, set(key, value), refresh() } of the toolbar.
  // Returns { clear, set(text) }.
  function attach(stage, paths, els, view) {
    let owned = [];
    let timer = 0;
    let last = '';

    function apply(text) {
      clearTimeout(timer);
      const list = terms(text);
      const key = list.join(' ');
      if (key === last) return;
      last = key;
      if (owned.length) paths.release(owned);
      owned = [];
      const found = list.length ? find(stage.wireStubs || [], list) : null;
      stage.wireFind = found;
      if (found && found.size && !view.state.wires) view.set('wires', true);
      view.refresh();
      if (found && found.size) owned = paths.keep([...found]);
      const ids = found ? new Set([...found].map((m) => m.userData.meta.id)) : null;
      if (!found) els.status.textContent = '';
      else if (!found.size) els.status.textContent = `No wire or cable ${list.join(', ')}.`;
      else els.status.textContent = ids.size === 1 ? '1 conductor' : `${ids.size} conductors`;
      els.status.hidden = !found;
    }

    function clear() {
      els.input.value = '';
      apply('');
    }

    // A search from outside (a 3D link in the wire and cable lists); runs again also when it
    // equals the last one, as its runs may have been dropped since.
    function set(text) {
      els.input.value = text;
      last = null;
      apply(text);
    }

    els.input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => apply(els.input.value), DELAY);
    });
    els.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        apply(els.input.value);
      } else if (e.key === 'Escape' && els.input.value) {
        e.preventDefault();
        e.stopPropagation();
        clear();
      }
    });
    if (els.input.value) apply(els.input.value);
    return { clear, set };
  }

  return { attach, terms, find };
})();
