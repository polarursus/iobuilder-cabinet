window.Wiring = window.Wiring || {};

// Searchable component list beside the 3D view. Every box of the scene that carries a
// description is collected into one entry per device (all its boxes together) or per rail,
// duct, opening, accessory type and reserve. Pointing at an entry highlights its boxes,
// a click keeps the highlight; pointing at the scene marks the matching entry.
Wiring.cabinet3dList = (function () {
  'use strict';

  const EXTRA_GROUPS = [
    { key: 'rails', title: 'Rails and ducts' },
    { key: 'openings', title: 'Openings' },
    { key: 'air', title: 'Air ducts' },
    { key: 'outside', title: 'Outside the enclosure' },
    { key: 'site', title: 'Site and tower' },
    { key: 'accessories', title: 'Rail accessories' },
    { key: 'reserve', title: 'Reserved space' },
    { key: 'enclosure', title: 'Enclosure' }
  ];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const fmt = (v) => String(Math.round(Number(v) * 10) / 10);

  function deviceOf(ref) {
    return ((Wiring.data && Wiring.data.devices) || []).find((d) => d.id === ref) || null;
  }

  function cableOf(ref) {
    return ((Wiring.data && Wiring.data.cables) || []).find((c) => c.id === ref) || null;
  }

  // Key, list group and wording of the entry a box belongs to; null for boxes not listed.
  function classify(meta) {
    const dev = meta.ref ? deviceOf(meta.ref) : null;
    if (dev) {
      return { key: `dev:${dev.id}`, group: dev.group, title: `-${dev.id} ${dev.name}`, sub: dev.part || dev.type || '', device: dev };
    }
    switch (meta.kind) {
      case 'rail':
        return { key: `rail:${meta.ref}`, group: 'rails', title: `Rail ${meta.ref}`, sub: meta.title || '' };
      case 'duct':
        return { key: `duct:${meta.ref}`, group: 'rails', title: `Wire duct ${meta.ref}`, sub: `${meta.spec} mm` };
      case 'entry': {
        const cable = cableOf(meta.ref);
        return { key: `entry:${meta.ref}`, group: meta.listGroup || 'openings', title: cable ? `Entry for -${cable.id}` : meta.label || meta.ref, sub: meta.note || '' };
      }
      case 'part': {
        const part = (Wiring.cabinet.parts || {})[meta.part] || {};
        return { key: `part:${meta.part}`, group: 'accessories', title: part.name || meta.part, sub: part.example || '' };
      }
      case 'reserve':
        return { key: `reserve:${meta.label}:${meta.where}`, group: 'reserve', title: meta.label || 'Reserved space', sub: meta.size ? `${meta.size.map(fmt).join(' × ')} mm` : '' };
      case 'plate':
        return { key: 'plate', group: 'enclosure', title: 'Mounting plate', sub: `${fmt(meta.size[0])} × ${fmt(meta.size[1])} mm` };
      case 'device':
        return { key: `dev:${meta.ref}`, group: 'terminal', title: meta.label ? `-${meta.label}` : `-${meta.ref}`, sub: meta.note || '' };
      default:
        return null;
    }
  }

  // Meta for the detail card of a whole entry: devices are described from data.js with the
  // size of all their boxes together, other entries by their first box.
  function entryMeta(entry, box) {
    const first = entry.objects[0].userData.meta;
    if (!entry.device) return first;
    const size = box.getSize(new THREE.Vector3());
    return { kind: 'device', ref: entry.device.id, where: entry.where.join(', '), size: [size.x, size.y, size.z], fill: first.fill };
  }

  function collect(stage) {
    const byKey = new Map();
    Object.values(stage.sections).forEach((section) => section.traverse((obj) => {
      const meta = obj.userData.meta;
      if (!meta || meta.ghost) return;
      const c = classify(meta);
      if (!c) return;
      if (!byKey.has(c.key)) byKey.set(c.key, Object.assign(c, { objects: [], where: [], fill: meta.fill }));
      const entry = byKey.get(c.key);
      entry.objects.push(obj);
      // The standoff columns under a raised device add no place of their own to its entry.
      const column = c.device && meta.part === 'STANDOFF';
      if (meta.where && !column && !entry.where.includes(meta.where)) entry.where.push(meta.where);
    }));
    const entries = [...byKey.values()];
    entries.forEach((e) => {
      const box = new THREE.Box3();
      e.objects.forEach((o) => box.union(new THREE.Box3().setFromObject(o)));
      e.target = { objects: e.objects, meta: entryMeta(e, box) };
      if (e.group === 'accessories' && e.objects.length > 1) e.title = `${e.title} × ${e.objects.length}`;
      e.hay = fold([e.title, e.sub, e.where.join(' '), e.device && e.device.type, e.device && e.device.part].join(' '));
    });
    return entries;
  }

  function groupsOf(entries) {
    const deviceGroups = ((Wiring.model && Wiring.model.DEVICE_GROUPS) || []).map((g) => ({ key: g.key, title: g.title }));
    return deviceGroups.concat(EXTRA_GROUPS)
      .map((g) => Object.assign({}, g, {
        entries: entries.filter((e) => e.group === g.key).sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }))
      }))
      .filter((g) => g.entries.length);
  }

  function entryHtml(e, i) {
    const chip = e.fill ? `<span class="pl-chip" style="background:${esc(e.fill)}"></span>` : '<span class="pl-chip"></span>';
    const where = e.where.length ? `<span class="pl-where">${esc(e.where.join(', '))}</span>` : '';
    return `<li class="pl-row"><button type="button" class="pl-item" id="pl-${i}" data-entry="${i}" aria-pressed="false">
        ${chip}<span class="pl-text"><span class="pl-title">${esc(e.title)}</span>${e.sub ? `<span class="pl-sub">${esc(e.sub)}</span>` : ''}${where}</span>
      </button><button type="button" class="pl-hide" data-hide-entry="${esc(e.key)}" aria-pressed="false" title="Hide ${esc(e.title)} in the view" aria-label="Hide ${esc(e.title)} in the view"><i class="mdi mdi-eye-off-outline" aria-hidden="true"></i></button></li>`;
  }

  function attach(stage, api, els) {
    const entries = collect(stage);
    const index = new Map(entries.map((e, i) => [e, i]));
    const ofObject = new Map();
    entries.forEach((e) => e.objects.forEach((o) => ofObject.set(o, e)));

    els.list.innerHTML = groupsOf(entries).map((g) => `<section class="pl-group" data-group="${esc(g.key)}">
        <h2 class="pl-head">${esc(g.title)} <span class="pl-count">${g.entries.length}</span></h2>
        <ul>${g.entries.map((e) => entryHtml(e, index.get(e))).join('')}</ul>
      </section>`).join('');
    const buttons = new Map([...els.list.querySelectorAll('[data-entry]')].map((b) => [entries[Number(b.dataset.entry)], b]));

    let hot = null;
    let pinned = null;

    function markHot(entry) {
      if (hot === entry) return;
      if (hot && buttons.get(hot)) buttons.get(hot).classList.remove('is-hot');
      hot = entry;
      if (hot && buttons.get(hot)) buttons.get(hot).classList.add('is-hot');
    }

    function setPinned(entry) {
      if (pinned && buttons.get(pinned)) buttons.get(pinned).setAttribute('aria-pressed', 'false');
      pinned = entry;
      if (pinned) buttons.get(pinned).setAttribute('aria-pressed', 'true');
      api.pin(pinned ? pinned.target : null);
    }

    function filter(text) {
      const terms = fold(text).split(/\s+/).filter(Boolean);
      let shown = 0;
      entries.forEach((e) => {
        const ok = terms.every((t) => e.hay.includes(t));
        const b = buttons.get(e);
        if (b) b.parentElement.hidden = !ok;
        if (ok) shown++;
      });
      els.list.querySelectorAll('.pl-group').forEach((sec) => {
        const visibleItems = sec.querySelectorAll('li:not([hidden])').length;
        sec.hidden = !visibleItems;
        sec.querySelector('.pl-count').textContent = String(visibleItems);
      });
      els.count.textContent = terms.length ? `${shown} of ${entries.length} components` : `${entries.length} components`;
      els.empty.hidden = shown > 0;
    }

    const entryAt = (target) => {
      const b = target.closest && target.closest('[data-entry]');
      return b ? entries[Number(b.dataset.entry)] : null;
    };

    els.list.addEventListener('pointerover', (e) => {
      const entry = entryAt(e.target);
      if (entry) api.preview(entry.target);
    });
    els.list.addEventListener('pointerleave', () => api.clear());
    els.list.addEventListener('focusin', (e) => {
      const entry = entryAt(e.target);
      if (entry) api.preview(entry.target);
    });
    els.list.addEventListener('focusout', (e) => {
      if (!els.list.contains(e.relatedTarget)) api.clear();
    });
    els.list.addEventListener('click', (e) => {
      const entry = entryAt(e.target);
      if (entry) setPinned(entry === pinned ? null : entry);
    });

    els.search.addEventListener('input', () => filter(els.search.value));
    els.search.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.search.value) {
        els.search.value = '';
        filter('');
      }
    });
    // Esc releases the kept highlight only while the list is on screen.
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && pinned && e.target !== els.search && !els.list.closest('[hidden]')) setPinned(null);
    });

    filter(els.search.value);
    return {
      // the entries (key, title, objects) and the entry of a box, for hiding parts (cabinet3d-hide.js)
      entries: () => entries,
      entryOf: (obj) => ofObject.get(obj) || null,
      onHighlight: (target) => markHot(target ? ofObject.get(target.objects[0]) || null : null),
      // A component kept from the scene marks its entry; a wire or a release clears the mark.
      onPinned: (target) => {
        const entry = target && target.meta && target.meta.kind !== 'wire' ? ofObject.get(target.objects[0]) || null : null;
        if (pinned && buttons.get(pinned)) buttons.get(pinned).setAttribute('aria-pressed', 'false');
        pinned = entry;
        if (pinned && buttons.get(pinned)) buttons.get(pinned).setAttribute('aria-pressed', 'true');
      }
    };
  }

  return { attach, classify };
})();
