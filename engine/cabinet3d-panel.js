window.Wiring = window.Wiring || {};

// Shell of the 3D view's controls (wiring.html .c3d-panel). On wide screens they are a toolbar
// over the view: each section's head is a button that opens its controls as a dropdown, one at
// a time; Esc, the same button or another one closes it (a click in the view does not, so a tool
// can stay open while it is used); a dropdown that would run past the right edge opens leftwards.
// Below the drawer breakpoint the panel is an overlay opened by the tune button over the view and
// closed by its close button, Escape or a click on the view; it starts closed there whatever was
// open before, and each section remembers whether it is folded, per browser (storage may be
// refused: then for this page only). Below the drawer breakpoint the component list beside the
// view is a drawer from the right as well, opened by its button over the view and closed like
// the controls, and when a component is chosen in it; one drawer is open at a time, and the list
// opens by itself when a multimeter check starts in it.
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
    const media = typeof window.matchMedia === 'function' ? window.matchMedia(DRAWER) : null;
    const isDrawer = () => !!media && media.matches;
    const parts = container.querySelector('.c3d-parts');
    const setList = (on) => {
      container.classList.toggle('c3d-parts-shown', on);
      container.querySelectorAll('[data-parts="open"]').forEach((b) => b.setAttribute('aria-expanded', String(on)));
    };
    const setShown = (on) => {
      container.classList.toggle('c3d-panel-shown', on);
      const open = container.querySelector('[data-panel="open"]');
      if (open) open.setAttribute('aria-expanded', String(on));
      if (on) setList(false);
    };
    container.querySelectorAll('[data-panel="open"]').forEach((b) => b.addEventListener('click', () => setShown(true)));
    container.querySelectorAll('[data-panel="close"]').forEach((b) => b.addEventListener('click', () => setShown(false)));
    container.querySelectorAll('[data-parts="open"]').forEach((b) => b.addEventListener('click', () => {
      setShown(false);
      setList(true);
    }));
    container.querySelectorAll('[data-parts="close"]').forEach((b) => b.addEventListener('click', () => setList(false)));
    const view = container.querySelector('.c3d-view');
    if (view) {
      view.addEventListener('pointerdown', () => {
        if (!isDrawer()) return;
        setShown(false);
        setList(false);
      });
    }
    if (parts) {
      // a component chosen in the list is shown in the view: the drawer steps aside
      parts.addEventListener('click', (e) => {
        if (isDrawer() && e.target.closest('.pl-item')) setList(false);
      });
      if (typeof window.MutationObserver === 'function') {
        let measuring = parts.classList.contains('is-measuring');
        new MutationObserver(() => {
          const on = parts.classList.contains('is-measuring');
          if (on && !measuring && isDrawer()) {
            setShown(false);
            setList(true);
          }
          measuring = on;
        }).observe(parts, { attributes: true, attributeFilter: ['class'] });
      }
    }
    setShown(false);
    setList(false);

    const sections = [...panel.querySelectorAll('details[data-sec]')];
    const folded = readFolded();
    let toolbar = false;

    // the dropdown opens leftwards when it would run past the workspace's right edge
    function place(d) {
      d.classList.remove('is-right');
      const body = d.querySelector('.sec-body');
      if (!body) return;
      const edge = (container.querySelector('.c3d-workspace') || container).getBoundingClientRect().right;
      if (body.getBoundingClientRect().right > edge - 4) d.classList.add('is-right');
    }

    function setMode(bar) {
      toolbar = bar;
      sections.forEach((d) => {
        // a toolbar starts with every dropdown closed; the drawer with the folding remembered
        d.open = bar ? false : !folded[d.dataset.sec];
        d.querySelector('summary').setAttribute('aria-haspopup', bar ? 'true' : 'false');
      });
    }

    sections.forEach((d) => {
      d.addEventListener('toggle', () => {
        if (!toolbar) {
          folded[d.dataset.sec] = !d.open;
          writeFolded(folded);
          return;
        }
        if (!d.open) return;
        sections.forEach((o) => { if (o !== d && o.open) o.open = false; });
        place(d);
      });
    });
    // Closes the open drawer or dropdown; true when there was one. refocus: a dropdown's button
    // takes the focus back.
    function close(refocus) {
      if (isDrawer() && container.classList.contains('c3d-parts-shown')) {
        setList(false);
        return true;
      }
      if (isDrawer() && container.classList.contains('c3d-panel-shown')) {
        setShown(false);
        return true;
      }
      const d = toolbar ? sections.find((o) => o.open) : null;
      if (!d) return false;
      d.open = false;
      if (refocus) d.querySelector('summary').focus();
      return true;
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !panel.closest('[hidden]')) close(true);
    });
    setMode(!isDrawer());
    if (media) {
      const onChange = () => {
        setShown(false);
        setList(false);
        setMode(!isDrawer());
      };
      if (media.addEventListener) media.addEventListener('change', onChange);
      else if (media.addListener) media.addListener(onChange);
    }
    return { show: () => setShown(true), hide: () => setShown(false), showList: () => setList(true), close, toolbar: () => toolbar };
  }

  return { attach };
})();
