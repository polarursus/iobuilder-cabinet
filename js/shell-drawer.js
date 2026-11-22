window.Wiring = window.Wiring || {};

// Section drawer of the drawing-set page. On wide screens it is a persistent register beside
// the content that collapses to its code column; on narrow screens it slides in over the page
// from the menu button and closes with Esc, the backdrop, its close button or a choice.
Wiring.shellDrawer = (function () {
  'use strict';

  const NARROW_QUERY = '(max-width: 959px)';
  const PREF_COLLAPSED = 'drawerCollapsed';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);

  let els = null;
  let opts = {};
  let mq = null;
  let collapsed = false;
  let open = false;

  const isNarrow = () => !!(mq && mq.matches);
  const items = () => [...els.body.querySelectorAll('.drawer-item')];

  function itemHtml(s) {
    const sheetNo = s.kind === 'drawing' ? `<span class="sr">Sheet ${esc(s.sheet)}: </span>` : '';
    return `<li><a class="drawer-item" href="#${esc(s.route)}" data-route="${esc(s.route)}" title="${esc(s.long || s.title)}">
      <span class="di-code" aria-hidden="true">${esc(s.code)}</span>
      <span class="di-title">${sheetNo}${esc(s.title)}</span>
      <span class="di-badge" data-badge="${esc(s.route)}" hidden></span>
    </a></li>`;
  }

  function render(groups, sections) {
    els.body.innerHTML = groups.map((g) => {
      const list = sections.filter((s) => s.group === g.key);
      if (!list.length) return '';
      return `<div class="drawer-group">
        <h2 class="drawer-group-title" id="dg-${esc(g.key)}">${esc(g.title)}</h2>
        <ul class="drawer-list" aria-labelledby="dg-${esc(g.key)}">${list.map(itemHtml).join('')}</ul>
      </div>`;
    }).join('');
  }

  function toggleLabel() {
    if (isNarrow()) return open ? 'Close the section list' : 'Open the section list';
    return collapsed ? 'Expand the section list' : 'Collapse the section list';
  }

  // The page behind an open off-canvas drawer is inert, so Tab stays in the drawer.
  function applyState() {
    const narrow = isNarrow();
    const body = document.body.classList;
    body.toggle('drawer-collapsed', !narrow && collapsed);
    body.toggle('drawer-open', narrow && open);
    els.toggle.setAttribute('aria-expanded', String(narrow ? open : !collapsed));
    els.toggle.setAttribute('aria-label', toggleLabel());
    els.toggle.title = toggleLabel();
    els.backdrop.hidden = !(narrow && open);
    els.inert.forEach((el) => {
      if (narrow && open) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    });
  }

  function focusCurrent() {
    const target = els.body.querySelector('[aria-current="page"]') || items()[0];
    if (target) target.focus();
  }

  function setOpen(next, restoreFocus) {
    if (open === next) return;
    open = next;
    applyState();
    if (open) focusCurrent();
    else if (restoreFocus) els.toggle.focus();
  }

  function setCollapsed(next) {
    collapsed = next;
    Wiring.storage.setPref(PREF_COLLAPSED, collapsed);
    applyState();
  }

  function onToggle() {
    if (isNarrow()) setOpen(!open, true);
    else setCollapsed(!collapsed);
  }

  // Up, Down, Home and End move between the entries.
  function onKeyDown(e) {
    const list = items();
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    let next = null;
    if (e.key === 'ArrowDown') next = list[Math.min(list.length - 1, i + 1)];
    else if (e.key === 'ArrowUp') next = list[Math.max(0, i - 1)];
    else if (e.key === 'Home') next = list[0];
    else if (e.key === 'End') next = list[list.length - 1];
    if (!next) return;
    e.preventDefault();
    next.focus();
  }

  // A choice closes the off-canvas drawer; the warnings link only closes it.
  function onPick(e) {
    const item = e.target.closest('.drawer-item, .drawer-warn');
    if (!item || e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
    const wasOpen = isNarrow() && open;
    if (wasOpen) setOpen(false, false);
    if (item.dataset.route && opts.onPick) opts.onPick(item.dataset.route, wasOpen);
  }

  // Esc closes the off-canvas drawer before any other Esc handler of the page sees it.
  function onEscape(e) {
    if (e.key !== 'Escape' || !isNarrow() || !open) return;
    e.preventDefault();
    e.stopPropagation();
    setOpen(false, true);
  }

  function mount(groups, sections, options) {
    opts = options || {};
    els = {
      drawer: $('drawer'),
      body: $('drawer-body'),
      foot: $('drawer-foot'),
      toggle: $('drawer-toggle'),
      close: $('drawer-close'),
      backdrop: $('drawer-backdrop'),
      inert: [document.querySelector('.skip-link'), document.querySelector('.masthead'), $('main')].filter(Boolean)
    };
    render(groups, sections);
    mq = typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_QUERY) : null;
    collapsed = Wiring.storage.getPref(PREF_COLLAPSED, false) === true;
    els.toggle.addEventListener('click', onToggle);
    els.close.addEventListener('click', () => setOpen(false, true));
    els.backdrop.addEventListener('click', () => setOpen(false, true));
    els.body.addEventListener('keydown', onKeyDown);
    els.drawer.addEventListener('click', onPick);
    window.addEventListener('keydown', onEscape, true);
    if (mq) {
      const onChange = () => {
        if (!isNarrow()) open = false;
        applyState();
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
    applyState();
  }

  function setCurrent(route) {
    items().forEach((a) => {
      if (a.dataset.route === route) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  // tone: '', 'warn', 'ok' or 'error'; label is the hover text of the badge. Routes are plain
  // [a-z0-9-] words, so they go into the selector as they are.
  function setBadge(route, text, tone, label) {
    const el = els && els.body.querySelector(`[data-badge="${route}"]`);
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.className = `di-badge${tone ? ` is-${tone}` : ''}`;
    el.title = label || '';
  }

  function setWarnings(count) {
    if (!els) return;
    els.foot.hidden = !count;
    els.foot.innerHTML = count
      ? `<a class="drawer-warn" href="#warnings"><span class="di-code" aria-hidden="true">!</span><span class="di-title">${count} warning${count > 1 ? 's' : ''}</span></a>`
      : '';
  }

  return { mount, setCurrent, setBadge, setWarnings, isOpen: () => open, isNarrow, close: () => setOpen(false, false) };
})();
