window.Wiring = window.Wiring || {};

// Narrow screens (the list breakpoint of css/cabinet3d.css): the 3D view takes the height of the
// screen under what stands above it in the page, so the whole view shows without scrolling. This
// sets --c3d-above on the section: the view's distance from the top of the page and a gap; the
// stylesheet takes it from the small viewport height. It follows the window, the turn of the
// screen and what stands above the view (the masthead, the save status, the section's head and
// the air status) changing height; wider screens keep the stylesheet's own height.
Wiring.cabinet3dFill = (function () {
  'use strict';

  const NARROW = '(max-width: 900px)';
  const GAP = 8;

  function attach(container) {
    const view = container.querySelector('.c3d-view');
    const media = typeof window.matchMedia === 'function' ? window.matchMedia(NARROW) : null;
    if (!view || !media) return { refresh: () => {} };
    let raf = 0;

    function refresh() {
      cancelAnimationFrame(raf);
      raf = 0;
      // hidden: the view has no place in the page to measure
      if (!media.matches || container.closest('[hidden]')) {
        container.style.removeProperty('--c3d-above');
        return;
      }
      const top = view.getBoundingClientRect().top + window.scrollY;
      container.style.setProperty('--c3d-above', `${Math.max(0, Math.round(top + GAP))}px`);
    }
    const later = () => {
      if (!raf) raf = requestAnimationFrame(refresh);
    };

    window.addEventListener('resize', later);
    if (media.addEventListener) media.addEventListener('change', later);
    else if (media.addListener) media.addListener(later);
    if (typeof window.ResizeObserver === 'function') {
      const ro = new ResizeObserver(later);
      [document.querySelector('.masthead'), document.querySelector('.summary-bar'), container.querySelector('.block-head'), container.querySelector('.c3d-status')]
        .filter(Boolean).forEach((el) => ro.observe(el));
    }
    refresh();
    return { refresh };
  }

  return { attach };
})();
