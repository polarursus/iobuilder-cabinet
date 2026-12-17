window.Wiring = window.Wiring || {};

// Hidden parts of the 3D view. A part is an entry of the component list (cabinet3d-list.js: a
// device with all its boxes and its model, a site part, a duct, a rail): it is hidden by the Hide
// button at the foot of the view while it is selected (a click, a tap or the list), by a click on
// it while Hide on click is on, or by the hide button of its list entry; Isolate on
// click (or an entry's isolate button in the hidden list) shows only that part, without the
// sections it is not in (enclosure, door, wires, linings). Hidden parts are listed beside the view; each comes back
// with one click, Show all (also at the foot of the view while anything is hidden) ends hiding and
// isolating. Kept per project in this browser only
// (localStorage), never in the saved state. Visibility is enforced before every frame, after
// the layers, the display mode and the exploded view have set theirs, so the section caps and
// the labels of the exploded view follow it; Render on or off leaves it alone.
//   attach(stage, container, { list, project, release }) -> { click(target) -> true when it took
//     the click, select(target or null), hide(key), show(key), isolate(key), showAll(), refresh() }
//     or null; release() ends the selection in the view and the list
Wiring.cabinet3dHide = (function () {
  'use strict';

  const KEY = 'iobuilder-c3d-hidden:';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function read(project) {
    try {
      const v = JSON.parse(localStorage.getItem(KEY + project) || '{}') || {};
      return { hidden: Array.isArray(v.hidden) ? v.hidden : [], isolate: typeof v.isolate === 'string' ? v.isolate : null };
    } catch (err) {
      return { hidden: [], isolate: null };
    }
  }

  function write(project, state) {
    try {
      localStorage.setItem(KEY + project, JSON.stringify(state));
    } catch (err) {
      // Storage refused (a private window): the hidden parts last for this page only.
    }
  }

  function attach(stage, container, opts) {
    const o = opts || {};
    const list = o.list;
    if (!list || !list.entries) return null;
    const project = o.project || 'default';
    const box = container.querySelector('[data-hidden-list]');
    const items = box ? box.querySelector('ul') : null;
    const count = box ? box.querySelector('[data-hidden-count]') : null;
    const pickBtn = container.querySelector('[data-hide="pick"]');
    const isolatePickBtn = container.querySelector('[data-hide="isolate-pick"]');
    const bar = container.querySelector('[data-hide-bar]');
    const barTitle = bar ? bar.querySelector('[data-hide-title]') : null;
    const barHide = bar ? bar.querySelector('[data-hide="selected"]') : null;
    const barAll = bar ? bar.querySelector('[data-hide="show-all"]') : null;
    const barCount = bar ? bar.querySelector('[data-hide-total]') : null;
    let entries = list.entries();
    let byKey = new Map(entries.map((e) => [e.key, e]));
    const saved = read(project);
    const hidden = new Set(saved.hidden.filter((k) => byKey.has(k)));
    let isolate = saved.isolate && byKey.has(saved.isolate) ? saved.isolate : null;
    let mode = null;
    let selected = null;
    // objects this module turned off, with what they were before
    const was = new Map();

    const objectsOf = (e) => e.objects.concat(e.objects.map((x) => x.userData.model).filter(Boolean));
    // the section an object belongs to (a child of stage.sections)
    const sectionOf = (x) => {
      const roots = new Set(Object.values(stage.sections));
      for (let p = x; p; p = p.parent) if (roots.has(p)) return p;
      return null;
    };
    function wanted() {
      const off = new Set();
      if (isolate) {
        entries.forEach((e) => { if (e.key !== isolate) objectsOf(e).forEach((x) => off.add(x)); });
        // the sections without the isolated part go whole (enclosure, door, wires, linings)
        const e = byKey.get(isolate);
        const keep = new Set(e ? objectsOf(e).map(sectionOf).filter(Boolean) : []);
        Object.values(stage.sections).forEach((sec) => { if (!keep.has(sec)) off.add(sec); });
        if (stage.wireMarks) off.add(stage.wireMarks);
      }
      hidden.forEach((k) => { const e = byKey.get(k); if (e) objectsOf(e).forEach((x) => off.add(x)); });
      return off;
    }
    // Before every frame: what is hidden stays hidden whatever set it visible since (models
    // that loaded later included).
    function enforce() {
      const off = wanted();
      off.forEach((x) => {
        if (!was.has(x)) was.set(x, x.visible);
        x.visible = false;
      });
    }
    const before = stage.scene.onBeforeRender;
    stage.scene.onBeforeRender = function (...args) {
      enforce();
      if (typeof before === 'function') before.apply(this, args);
    };

    function changed() {
      const next = wanted();
      // what comes back gets what it had before, then the layers and the display mode decide
      was.forEach((v, x) => {
        if (next.has(x)) return;
        x.visible = v;
        was.delete(x);
      });
      write(project, { hidden: [...hidden], isolate });
      if (stage.reapply) stage.reapply();
      if (stage.displayApply) stage.displayApply();
      // a part that went out of sight is no longer selected
      if (selected && (hidden.has(selected) || (isolate && isolate !== selected))) {
        selected = null;
        if (o.release) o.release();
      }
      render();
      stage.requestRender();
    }

    function hide(key) {
      if (!byKey.has(key)) return;
      hidden.add(key);
      changed();
    }
    function show(key) {
      hidden.delete(key);
      if (isolate === key) isolate = null;
      changed();
    }
    function setIsolate(key) {
      isolate = key && byKey.has(key) ? key : null;
      if (isolate) hidden.delete(isolate);
      changed();
    }
    function showAll() {
      hidden.clear();
      isolate = null;
      changed();
    }

    function setMode(m) {
      mode = mode === m ? null : m;
      if (pickBtn) pickBtn.setAttribute('aria-pressed', String(mode === 'hide'));
      if (isolatePickBtn) isolatePickBtn.setAttribute('aria-pressed', String(mode === 'isolate'));
    }

    // the part the view keeps highlighted, offered for hiding; anything without a list entry is not
    function select(target) {
      const e = target && target.objects && target.objects.length && list.entryOf ? list.entryOf(target.objects[0]) : null;
      selected = e ? e.key : null;
      renderBar();
    }

    // a click on a part in the view while a mode is on
    function click(target) {
      if (!mode || !target || !target.objects || !target.objects.length) return false;
      const e = list.entryOf ? list.entryOf(target.objects[0]) : null;
      if (!e) return false;
      if (mode === 'hide') hide(e.key);
      else setIsolate(e.key);
      return true;
    }

    // The bar at the foot of the view: the selected part with Hide, and Show all.
    function renderBar() {
      if (!bar) return;
      const e = selected ? byKey.get(selected) : null;
      const n = [...hidden].filter((k) => byKey.has(k)).length;
      const any = n > 0 || !!isolate;
      bar.hidden = !e && !any;
      barTitle.hidden = !e;
      barTitle.textContent = e ? e.title : '';
      barTitle.title = e ? e.title : '';
      barHide.hidden = !e;
      barAll.hidden = !any;
      barCount.textContent = n ? ` (${n})` : '';
    }

    function render() {
      renderBar();
      if (!box) return;
      const keys = [...hidden].filter((k) => byKey.has(k));
      box.hidden = !keys.length && !isolate;
      if (count) count.textContent = isolate ? 'isolated' : String(keys.length);
      const rows = [];
      if (isolate) {
        const e = byKey.get(isolate);
        rows.push(`<li class="is-isolated"><span class="hp-title">Only ${esc(e.title)}</span>
          <button type="button" class="iconbtn" data-hp-end title="Show the other parts again" aria-label="Show the other parts again"><i class="mdi mdi-eye-outline" aria-hidden="true"></i></button></li>`);
      }
      keys.forEach((k) => {
        const e = byKey.get(k);
        rows.push(`<li><span class="hp-title">${esc(e.title)}</span>
          <button type="button" class="iconbtn" data-hp-show="${esc(k)}" title="Show ${esc(e.title)} again" aria-label="Show ${esc(e.title)} again"><i class="mdi mdi-eye-outline" aria-hidden="true"></i></button>
          <button type="button" class="iconbtn" data-hp-isolate="${esc(k)}" title="Show only ${esc(e.title)}" aria-label="Show only ${esc(e.title)}"><i class="mdi mdi-target" aria-hidden="true"></i></button></li>`);
      });
      if (items) items.innerHTML = rows.join('');
      // the list's hide buttons show which entries are hidden
      container.querySelectorAll('[data-hide-entry]').forEach((b) => {
        const k = b.dataset.hideEntry;
        b.setAttribute('aria-pressed', String(hidden.has(k)));
      });
    }

    if (items) {
      items.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.hpShow) show(b.dataset.hpShow);
        else if (b.dataset.hpIsolate) setIsolate(b.dataset.hpIsolate);
        else if (b.hasAttribute('data-hp-end')) setIsolate(null);
      });
    }
    const fold = box ? box.querySelector('[data-hidden-fold]') : null;
    if (fold) {
      fold.addEventListener('click', () => {
        const open = fold.getAttribute('aria-expanded') !== 'false';
        fold.setAttribute('aria-expanded', String(!open));
        if (items) items.hidden = open;
      });
    }
    container.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-hide-entry], [data-hide="selected"], [data-hide="show-all"], [data-hide="pick"], [data-hide="isolate-pick"]');
      if (!b) return;
      if (b.dataset.hideEntry) {
        ev.stopPropagation();
        if (hidden.has(b.dataset.hideEntry)) show(b.dataset.hideEntry);
        else hide(b.dataset.hideEntry);
      } else if (b.dataset.hide === 'selected') {
        if (selected) hide(selected);
      } else if (b.dataset.hide === 'show-all') showAll();
      else if (b.dataset.hide === 'pick') setMode('hide');
      else if (b.dataset.hide === 'isolate-pick') setMode('isolate');
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && mode && !(stage.root && stage.root.closest('[hidden]'))) setMode(mode);
    });

    render();
    if (hidden.size || isolate) stage.requestRender();

    return {
      click, select, hide, show, isolate: setIsolate, showAll,
      // the component list was built again (models loaded): the entries are taken anew
      refresh: () => {
        entries = list.entries();
        byKey = new Map(entries.map((e) => [e.key, e]));
        changed();
      }
    };
  }

  return { attach };
})();
