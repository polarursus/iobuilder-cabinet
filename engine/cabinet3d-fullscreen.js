window.Wiring = window.Wiring || {};

// Fullscreen of the 3D view: only the scene and its toolbar stay (css/c3d-panel.css, the root's
// class c3d-fullscreen); the component list comes back only for a multimeter check, whose steps
// it holds. The browser's own fullscreen is asked for as well; where it is refused (a frame
// without the fullscreen permission, a phone browser without it) the view fills the window or
// the frame instead. Escape or the same button leaves it: the browser handles the key in its own
// fullscreen, this module in the filled window, where an open dropdown closes first.
Wiring.cabinet3dFullscreen = (function () {
  'use strict';

  const CLASS = 'c3d-fullscreen';
  const TEXT = {
    off: { label: 'Fullscreen', title: 'Fullscreen: only the scene and its toolbar', icon: 'mdi-fullscreen' },
    on: { label: 'Leave fullscreen', title: 'Leave fullscreen (Esc)', icon: 'mdi-fullscreen-exit' }
  };

  // panel: the controls' shell (cabinet3d-panel.js); its open dropdown closes on a change.
  function attach(container, panel) {
    const root = document.documentElement;
    const buttons = [...container.querySelectorAll('[data-fullscreen]')];
    if (!buttons.length) return null;
    let on = false;
    const native = () => document.fullscreenElement === root;

    function apply(next) {
      if (next === on) return;
      on = next;
      if (panel) panel.close();
      root.classList.toggle(CLASS, on);
      const t = on ? TEXT.on : TEXT.off;
      buttons.forEach((b) => {
        b.title = t.title;
        b.setAttribute('aria-label', t.label);
        const icon = b.querySelector('.mdi');
        if (!icon) return;
        icon.classList.remove(TEXT.on.icon, TEXT.off.icon);
        icon.classList.add(t.icon);
      });
    }

    function leaveNative() {
      if (native()) document.exitFullscreen().catch(() => {});
    }

    function enter() {
      apply(true);
      if (!document.fullscreenEnabled || !root.requestFullscreen) return;
      // refused: the view keeps filling the window
      root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }

    function exit() {
      apply(false);
      leaveNative();
    }

    buttons.forEach((b) => b.addEventListener('click', () => (on ? exit() : enter())));
    document.addEventListener('fullscreenchange', () => {
      if (!native()) apply(false);
      // left before the browser had finished entering
      else if (!on) leaveNative();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !on || native()) return;
      e.stopImmediatePropagation();
      if (panel && panel.close(true)) return;
      exit();
    }, true);

    return { enter, exit, active: () => on };
  }

  return { attach };
})();
