window.Wiring = window.Wiring || {};

// One section of the drawing set is visible at a time. The URL hash names it (#map, #sheet-3,
// #bom ...), so links, back and forward work; without a hash the section last shown in this
// browser opens. Section adapters (register) are told when their section is shown or hidden,
// before and after printing, and when the drawing data changed.
Wiring.shell = (function () {
  'use strict';

  const S = Wiring.shellSections;
  const D = Wiring.shellDrawer;
  const PREF_SECTION = 'section';

  const adapters = {};
  const printHooks = [];
  const scrollOf = new Map();
  let current = null;
  let baseTitle = '';
  let started = false;
  let dataTimer = null;
  let lastData = null;
  // Route whose section takes the focus when it is shown (a choice in the off-canvas drawer).
  let focusNext = null;

  const root = document.documentElement;
  const elOf = (sec) => document.getElementById(sec.el);
  const adapterOf = (sec) => (sec ? adapters[sec.kind] : null);
  const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function register(kind, adapter) {
    adapters[kind] = adapter;
  }

  function scrollTop() {
    return window.pageYOffset || document.documentElement.scrollTop || 0;
  }

  // Shows sec and hides every other section element. Switching between sections that share an
  // element (the drawing sheets) keeps the scroll position; otherwise the position the
  // section had when it was left comes back, or the top for a first visit.
  function show(sec, o) {
    const opts = o || {};
    const prev = current;
    const sameEl = !!prev && prev.el === sec.el;
    if (prev && !sameEl) {
      scrollOf.set(prev.el, scrollTop());
      const a = adapterOf(prev);
      if (a && a.hide) a.hide();
    }
    const target = elOf(sec);
    new Set(S.list().map((s) => s.el)).forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.hidden = el !== target;
    });
    current = sec;
    root.dataset.shown = sec.route;
    root.dataset.shownKind = sec.kind;
    document.title = `${sec.kind === 'drawing' ? `Sheet ${sec.sheet}: ` : ''}${sec.title} - ${baseTitle}`;
    D.setCurrent(sec.route);
    Wiring.storage.setPref(PREF_SECTION, sec.route);
    const a = adapterOf(sec);
    if (a && a.show) a.show(sec);
    if (!sameEl && !opts.keepScroll) window.scrollTo(0, scrollOf.get(sec.el) || 0);
    if (opts.focus || focusNext === sec.route) target.focus({ preventScroll: true });
    focusNext = null;
  }

  function setHash(route, replace) {
    const url = `#${route}`;
    if (location.hash === url) return;
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
  }

  // Shows a section by route; pushes a history entry unless replace is set.
  function go(route, o) {
    const opts = o || {};
    const sec = S.byRoute(route) || S.find(route);
    if (!sec) return false;
    setHash(sec.route, opts.replace);
    if (!current || current.route !== sec.route) show(sec, opts);
    return true;
  }

  function sectionOfElement(host) {
    if (current && elOf(current) === host) return current;
    const a = adapters[host.dataset.section];
    const route = a && a.route ? a.route() : null;
    return (route && S.byRoute(route)) || S.list().find((s) => s.el === host.id) || null;
  }

  function flash(el) {
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  // Switches to the section holding el (if it is in one), then scrolls el into view and
  // flashes it.
  function reveal(el, o) {
    if (!el) return;
    const opts = o || {};
    const host = el.closest('[data-section]');
    const sec = host ? sectionOfElement(host) : null;
    if (sec && (!current || current.route !== sec.route)) go(sec.route, { replace: opts.replace, keepScroll: true });
    el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
    if (opts.flash !== false) flash(el);
  }

  function hashId(hash) {
    const id = String(hash || '').replace(/^#/, '');
    try {
      return decodeURIComponent(id);
    } catch (err) {
      return '';
    }
  }

  function elementForHash(hash) {
    const id = hashId(hash);
    return id ? document.getElementById(id) : null;
  }

  // An element a section builds only when it is first shown (a schematic page, a table row):
  // the adapter's elementId(id, sec) names the id it will have. Returns { sec, id } or null.
  function lazyTarget(hash) {
    const key = hashId(hash);
    if (!key) return null;
    for (const sec of S.list()) {
      const a = adapterOf(sec);
      const id = a && a.elementId ? a.elementId(key, sec) : null;
      if (id) return { sec, id };
    }
    return null;
  }

  // Reveals the element of a lazy target once its section has drawn it (adapter.ready).
  function revealLazy(lazy) {
    const a = adapterOf(lazy.sec);
    const run = () => {
      const el = document.getElementById(lazy.id);
      if (el) reveal(el, { replace: true });
    };
    if (a && a.ready) a.ready(lazy.sec).then(run);
    else run();
  }

  // Back, forward and edited URLs. A hash that names an element instead of a section (a table
  // row, say) reveals that element; anything else falls back to the current section.
  function onLocation() {
    const sec = S.find(location.hash);
    if (sec) {
      if (!current || current.route !== sec.route) show(sec);
      return;
    }
    const el = elementForHash(location.hash);
    const lazy = el ? null : lazyTarget(location.hash);
    if (lazy) {
      setHash(lazy.sec.route, true);
      if (!current || current.route !== lazy.sec.route) show(lazy.sec);
      revealLazy(lazy);
      return;
    }
    if (current) setHash(current.route, true);
    if (el) reveal(el, { replace: true });
  }

  // Links to '#route' navigate natively (hashchange); links to an element that is not a
  // section reveal it without touching the history.
  function onLinkClick(e) {
    if (e.defaultPrevented || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    if (a.hasAttribute('data-skip')) {
      e.preventDefault();
      if (current) elOf(current).focus();
      return;
    }
    const hash = a.getAttribute('href');
    if (S.find(hash)) return;
    const el = elementForHash(hash);
    if (!el) return;
    e.preventDefault();
    reveal(el);
  }

  function onPick(route, fromOffCanvas) {
    if (!fromOffCanvas) return;
    if (current && current.route === route) elOf(current).focus({ preventScroll: true });
    else focusNext = route;
  }

  function initialSection() {
    const fromHash = S.find(location.hash);
    if (fromHash) return fromHash;
    const saved = S.byRoute(Wiring.storage.getPref(PREF_SECTION, ''));
    if (saved) return saved;
    const sheet = Wiring.storage.getPref('activeSheet', null);
    return (sheet && S.find(S.routeOfSheet(sheet))) || S.byRoute(S.DEFAULT_ROUTE) || S.list()[0];
  }

  function onBeforePrint() {
    printHooks.forEach((fn) => fn());
    const a = adapterOf(current);
    if (a && a.beforePrint) a.beforePrint(current);
  }

  function onAfterPrint() {
    const a = adapterOf(current);
    if (a && a.afterPrint) a.afterPrint(current);
  }

  function deliver(info) {
    const b = S.badges(info.model, info.bom);
    Object.keys(b).forEach((route) => D.setBadge(route, b[route][0], b[route][1], b[route][2]));
    D.setWarnings(info.model ? info.model.warnings.length : 0);
    Object.values(adapters).forEach((a) => { if (a.onData) a.onData(info); });
  }

  // Names the page after the project (project.js title, pageTitle and eyebrow).
  function nameThePage() {
    const P = Wiring.project || {};
    if (P.pageTitle || P.title) document.title = P.pageTitle || P.title;
    const h1 = document.querySelector('.masthead h1');
    if (h1 && P.title) h1.textContent = P.title;
    const eyebrow = document.querySelector('.masthead .eyebrow');
    if (eyebrow && P.eyebrow) eyebrow.textContent = P.eyebrow;
  }

  // Called once the drawing data is ready: draws the drawer and shows the first section. The
  // sections get the data before the first one is shown; a hash naming an element opens the
  // section that holds it.
  function start() {
    if (started) return;
    started = true;
    nameThePage();
    baseTitle = document.title;
    // Each section keeps its own scroll position (show); the browser must not restore the
    // position of the history entry on top of it.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    D.mount(S.GROUPS, S.list(), { onPick });
    if (lastData) deliver(lastData);
    const isRoute = !!S.find(location.hash);
    const target = isRoute ? null : elementForHash(location.hash);
    const lazy = isRoute || target ? null : lazyTarget(location.hash);
    const host = target ? target.closest('[data-section]') : null;
    const first = (host && sectionOfElement(host)) || (lazy && lazy.sec) || initialSection();
    setHash(first.route, true);
    show(first);
    if (lazy) revealLazy(lazy);
    else if (target) reveal(target, { replace: true });
    window.addEventListener('hashchange', onLocation);
    window.addEventListener('popstate', onLocation);
    document.addEventListener('click', onLinkClick);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
  }

  // info: { model, state, bom }. Calls of one task are folded into one update.
  function dataChanged(info) {
    lastData = info;
    if (!started) return;
    clearTimeout(dataTimer);
    dataTimer = setTimeout(() => deliver(lastData), 0);
  }

  return {
    register,
    start,
    go,
    reveal,
    dataChanged,
    onBeforePrint: (fn) => printHooks.push(fn),
    setBadge: (route, text, tone, label) => D.setBadge(route, text, tone, label),
    current: () => current,
    isVisible: (kind) => !!current && current.kind === kind
  };
})();
