window.Wiring = window.Wiring || {};

// Shell of the 3D view's side panel (wiring.html .c3d-panel): below the drawer breakpoint the
// panel is an overlay opened by the tune button over the view and closed by its close button,
// Escape or a click on the view; it starts closed there whatever was open before. Each section
// remembers whether it is folded, per browser (storage may be refused: then for this page only).
Wiring.cabinet3dPanel = (function () {
  'use strict';

  const KEY = 'iobuilder-c3d-panel-folded';
  const DRAWER = '(max-width: 1200px)';

  function readFolded() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch (err) {
      return {};
    }
  }

  function writeFolded(map) {
    try {
      localStorage.setItem(KEY, JSON.stringify(map));
    } catch (err) {
      // Private windows may refuse storage; the folding then lasts for this page only.
    }
  }

  function attach(container) {
    const panel = container.querySelector('.c3d-panel');
    if (!panel) return null;
    const isDrawer = () => typeof window.matchMedia === 'function' && window.matchMedia(DRAWER).matches;
    const setShown = (on) => {
      container.classList.toggle('c3d-panel-shown', on);
      const open = container.querySelector('[data-panel="open"]');
      if (open) open.setAttribute('aria-expanded', String(on));
    };
    container.querySelectorAll('[data-panel="open"]').forEach((b) => b.addEventListener('click', () => setShown(true)));
    container.querySelectorAll('[data-panel="close"]').forEach((b) => b.addEventListener('click', () => setShown(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isDrawer() && container.classList.contains('c3d-panel-shown')) setShown(false);
    });
    const view = container.querySelector('.c3d-view');
    if (view) view.addEventListener('pointerdown', () => { if (isDrawer()) setShown(false); });
    setShown(false);

    const folded = readFolded();
    panel.querySelectorAll('details[data-sec]').forEach((d) => {
      if (folded[d.dataset.sec]) d.open = false;
      d.addEventListener('toggle', () => {
        folded[d.dataset.sec] = !d.open;
        writeFolded(folded);
      });
    });
    return { show: () => setShown(true), hide: () => setShown(false) };
  }

  return { attach };
})();
