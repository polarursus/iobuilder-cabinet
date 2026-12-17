window.Wiring = window.Wiring || {};

// Detail card for the 3D cabinet view: the component under the pointer (or a tap) is
// outlined and described from the drawing data (data.js, cabinet.js).
Wiring.cabinet3dHover = (function () {
  'use strict';

  const OUTLINE = 0xc95817;
  // Finger movement in CSS pixels that turns a touch into an orbit instead of a tap.
  const TAP_SLOP = 10;
  // Distance of the card from the view edges, and the margin around it that the pointed point
  // must keep for the card to stay in a corner.
  const CARD_INSET = 8;
  const POINTER_GAP = 12;
  const TINT = 0xf2a46c;
  const TINT_GLOW = 0x4a1c06;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v) => String(Math.round(Number(v) * 10) / 10);
  // Conductor lengths in metres as the lists show them.
  const fmtM = (v) => (Wiring.model ? Wiring.model.fmtNum(v) : String(v));

  // Length of a conductor with its source (cabinet3d-view.js setLengths, from model.js).
  function lengthText(meta) {
    if (!(Number(meta.length) > 0)) return '';
    const len = `${fmtM(meta.length)} m`;
    if (meta.lengthSource === 'routed' && Number(meta.routeLength) > 0) {
      return `${len}: 3D route ${fmtM(meta.routeLength)} m${meta.bridge ? ', bridge' : ' + reserve'}`;
    }
    return meta.lengthSource ? `${len} (${meta.lengthSource})` : len;
  }
  const size = (s) => s.map(fmt).join(' × ') + ' mm';

  function deviceOf(ref) {
    return ((Wiring.data && Wiring.data.devices) || []).find((d) => d.id === ref) || null;
  }

  function groupTitle(key) {
    const groups = (Wiring.model && Wiring.model.DEVICE_GROUPS) || [];
    const g = groups.find((x) => x.key === key);
    return g ? g.title : '';
  }

  function describeJumper(meta, dev, add, rows) {
    const j = meta.jumper;
    add('Bridges', j.bridges);
    add('Type', j.name);
    add('Part', j.example);
    add('Jumper slot', j.slot);
    if (dev) add('Belongs to', `-${dev.id} ${dev.name}`);
    add('Note', j.note);
    add('Where', meta.where);
    add('Size W × H × D', size(meta.size));
    return { title: `-${meta.ref} jumper ${meta.term || ''}`.trim(), kicker: 'Push-in jumper', rows };
  }

  const WIRE_TITLES = {
    wire: ['Wire', 'Wire'],
    core: ['Core', 'Cable core'],
    'bundle core': ['Core', 'Core of a factory cable'],
    cable: ['Cable', 'Factory cable'],
    extra: ['Bridge wire', 'Bridge wire (purchasing list extra)']
  };

  function describeWire(meta, add, rows) {
    const names = (Wiring.model && Wiring.model.COLOR_NAMES) || {};
    const [noun, kicker] = WIRE_TITLES[meta.type] || ['Wire', 'Wire'];
    const sheath = meta.type === 'cable';
    const P = Wiring.cabinet3dPaths;
    const end = (ref) => (ref && P ? P.terminalName(ref) : ref);
    add(sheath ? 'Name' : 'Function', meta.fn);
    add('Type', meta.spec);
    add('From', end(meta.from));
    add('To', end(meta.to));
    if (!meta.to) add('Other end', end(meta.other));
    add('This end', meta.where);
    add('Size', Number(meta.mm2) > 0 ? `${Number(meta.mm2)} mm²` : '');
    if (!sheath) add('Colour', meta.color ? names[meta.color] || meta.color : '');
    add('Length', lengthText(meta));
    add('Cable', meta.cable);
    add('Note', meta.note);
    return { title: `${noun} ${meta.tag}`, kicker, rows };
  }

  // Returns { title, kicker, rows: [[label, value]] } for one picked object.
  function describe(meta) {
    const cab = Wiring.cabinet;
    const dev = meta.ref ? deviceOf(meta.ref) : null;
    const rows = [];
    const add = (label, value) => { if (value !== undefined && value !== null && value !== '') rows.push([label, value]); };
    // The marking to look for on the real part comes first.
    if (Wiring.cabinet3dMarks) add('Label', Wiring.cabinet3dMarks.labelOf(meta));

    switch (meta.kind) {
      case 'device':
        add('Type', dev && dev.type);
        add('Part', dev && dev.part);
        add('Note', [dev && dev.source, meta.note].filter(Boolean).join('; '));
        add('Status', dev && dev.state);
        if (Wiring.sectionBoard && Wiring.sectionBoard.boardOf(meta.ref)) add('Board', 'double click: open its board view (Boards)');
        add('Where', meta.where);
        add('Size W × H × D', size(meta.size));
        return { title: `-${meta.ref} ${dev ? dev.name : meta.label || ''}`, kicker: groupTitle(dev && dev.group), rows };
      case 'part': {
        if (meta.jumper) return describeJumper(meta, dev, add, rows);
        const part = cab.parts[meta.part] || {};
        add('Terminal', meta.term);
        add('Block', part.name);
        add('Part', part.example);
        if (dev) add('Belongs to', `-${dev.id} ${dev.name}`);
        add('Where', meta.where);
        add('Size W × H × D', size(meta.size));
        return { title: meta.ref ? `-${meta.ref} ${meta.term || part.name || ''}` : part.name || meta.part, kicker: dev ? groupTitle(dev.group) : 'Rail accessory', rows };
      }
      case 'wire':
        return describeWire(meta, add, rows);
      case 'entry': {
        const cable = ((Wiring.data && Wiring.data.cables) || []).find((c) => c.id === meta.ref);
        add('Cable', cable ? `-${cable.id} ${cable.name}` : '');
        add('Type', cable && cable.spec);
        add('Opening', meta.note);
        add('Where', meta.where);
        add('Size W × H × D', size(meta.size));
        return { title: cable ? `Entry for -${cable.id}` : meta.label, kicker: cable ? 'Cable entry' : meta.kicker || 'Wall cut-out', rows };
      }
      case 'reserve':
        add('Reserved for', meta.label);
        add('Where', meta.where);
        add('Size W × H × D', size(meta.size));
        return { title: 'Reserved space', kicker: 'Not drawn yet', rows };
      case 'rail':
        add('Carries', meta.title);
        add('Length', `${fmt(meta.length)} mm (TS 35 × 7.5)`);
        add('Used', `${fmt(meta.used)} mm, ${Math.round(meta.reserve * 100)} % free`);
        return { title: `Rail ${meta.ref}`, kicker: 'DIN rail', rows };
      case 'duct':
        add('Size W × D', `${meta.spec} mm`);
        add('Length', `${fmt(meta.length)} mm`);
        return { title: `Wire duct ${meta.ref}`, kicker: 'Slotted duct with cover', rows };
      case 'plate':
        add('Size', `${fmt(meta.size[0])} × ${fmt(meta.size[1])} mm (assumed)`);
        add('Offset from back wall', `${fmt(meta.standoff)} mm`);
        add('Enclosure', cab.enclosure.part);
        return { title: 'Mounting plate', kicker: 'Enclosure', rows };
      case 'clearance': {
        const c = meta.clearance || {};
        add('Above / below', `${fmt(c.t)} / ${fmt(c.b)} mm`);
        add('Left / right', `${fmt(c.l)} / ${fmt(c.r)} mm`);
        add('Cable bend in front', `${fmt(meta.cableBend)} mm`);
        return { title: `Free space around -${meta.ref}`, kicker: 'Keep clear (drive manual 2.2)', rows };
      }
      default:
        return { title: meta.ref || meta.kind, kicker: '', rows };
    }
  }

  function cardHtml(meta) {
    const d = describe(meta);
    const chip = meta.fill ? `<span class="hc-chip" style="background:${esc(meta.fill)}"></span>` : '';
    return `<p class="hc-kicker">${chip}${esc(d.kicker)}</p>
      <h2 class="hc-title">${esc(d.title)}</h2>
      <dl class="hc-rows">${d.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
  }

  function visible(obj) {
    for (let o = obj; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  // A box replaced by its STEP model (userData.model) is still picked through the box; the
  // outline and the tint go to whichever of the two is shown.
  function shown(obj) {
    const model = obj.userData.model;
    return model && !visible(obj) && visible(model) ? model : obj;
  }

  function meshesOf(obj) {
    if (obj.isMesh) return [obj];
    const list = [];
    obj.traverse((o) => { if (o.isMesh) list.push(o); });
    return list;
  }

  // A highlight target is { objects: [Object3D], meta }: one picked box, or every box of a
  // device chosen in the component list. attach() returns the API the list uses:
  // preview(target) while pointing at a list entry, pin(target) to keep it, clear() to end
  // the preview. Pointing at the scene always wins; leaving it falls back to the pinned target.
  function attach(stage, opts) {
    const options = opts || {};
    const canvas = stage.renderer.domElement;
    const raycaster = new THREE.Raycaster();
    raycaster.params.Line.threshold = 1.5;
    const pointer = new THREE.Vector2();
    const outline = new THREE.Box3Helper(new THREE.Box3(), OUTLINE);
    outline.visible = false;
    stage.scene.add(outline);
    const tint = new THREE.MeshLambertMaterial({ color: TINT, emissive: TINT_GLOW });
    tint.userData.hoverTint = true;
    const card = document.createElement('div');
    card.className = 'hover-card';
    card.hidden = true;
    card.setAttribute('role', 'status');
    stage.host.appendChild(card);

    let current = null;
    let anchored = false;
    let pinned = null;
    let frame = 0;
    let tinted = [];

    // Solid parts win over the faint clearance volumes that surround the drive.
    function pick(x, y) {
      const r = canvas.getBoundingClientRect();
      pointer.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(pointer, stage.camera);
      let ghost = null;
      for (const hit of raycaster.intersectObjects(Object.values(stage.sections), true)) {
        let o = hit.object;
        while (o && !o.userData.meta) o = o.parent;
        if (!o || !visible(shown(o))) continue;
        if (stage.cutPlane && stage.cutPlane.distanceToPoint(hit.point) < 0) continue;
        if (!o.userData.meta.ghost) return o;
        if (!ghost) ghost = o;
      }
      return ghost;
    }

    // In a corner of the view, so the card does not cover the model: top right, top left,
    // bottom right, bottom left, the first whose card leaves the point (x, y) uncovered; the top
    // right one when every corner covers it. It keeps below the buttons over the view (narrow
    // screens) and above what shows at the view's foot (the selected part's bar).
    function place(x, y) {
      const host = stage.host.getBoundingClientRect();
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const px = x - host.left;
      const py = y - host.top;
      const shown = (el) => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
      const below = [...stage.host.querySelectorAll('.c3d-panel-open')].filter(shown)
        .reduce((m, b) => Math.max(m, b.getBoundingClientRect().bottom - host.top + CARD_INSET), CARD_INSET);
      const foot = stage.host.querySelector('.c3d-view-foot');
      const bottom = foot && foot.offsetHeight ? foot.getBoundingClientRect().top - host.top - CARD_INSET : host.height - CARD_INSET;
      const lefts = [Math.max(CARD_INSET, host.width - CARD_INSET - w), CARD_INSET];
      const tops = [below, Math.max(below, bottom - h)];
      const corners = [[lefts[0], tops[0]], [lefts[1], tops[0]], [lefts[0], tops[1]], [lefts[1], tops[1]]];
      const clear = ([cx, cy]) => px < cx - POINTER_GAP || px > cx + w + POINTER_GAP || py < cy - POINTER_GAP || py > cy + h + POINTER_GAP;
      const [left, top] = corners.find(clear) || corners[0];
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
    }

    // For targets not under the pointer: the corner that leaves the projected centre of the
    // outlined boxes uncovered.
    function placeAtTarget() {
      const r = canvas.getBoundingClientRect();
      const p = outline.box.getCenter(new THREE.Vector3()).project(stage.camera);
      const x = r.left + ((Math.max(-1, Math.min(1, p.x)) + 1) / 2) * r.width;
      const y = r.top + ((1 - Math.max(-1, Math.min(1, p.y))) / 2) * r.height;
      place(x, y);
    }

    function setTint(objects) {
      tinted.forEach((o) => { o.material = o.userData.baseMaterial; });
      tinted = objects.flatMap(meshesOf);
      // The tint clips with the section plane like the parts it stands in for.
      tint.clippingPlanes = stage.clipPlanes || null;
      tinted.forEach((o) => {
        if (!o.userData.baseMaterial) o.userData.baseMaterial = o.material;
        o.material = tint;
      });
    }

    function show(target, x, y) {
      if (!target || target !== current) {
        current = target;
        const objects = target ? target.objects.map(shown) : [];
        if (target) {
          card.innerHTML = cardHtml(target.meta);
          outline.box.makeEmpty();
          objects.forEach((o) => outline.box.union(new THREE.Box3().setFromObject(o)));
        }
        outline.visible = !!target;
        setTint(objects);
        stage.requestRender();
        if (options.onHighlight) options.onHighlight(target);
      }
      card.hidden = !target;
      anchored = !!target && x === undefined;
      if (!target) return;
      if (anchored) placeAtTarget();
      else place(x, y);
    }

    const targets = new WeakMap();
    function targetOf(obj) {
      if (!obj) return null;
      if (!targets.has(obj)) targets.set(obj, { objects: [obj], meta: obj.userData.meta });
      return targets.get(obj);
    }

    function hide() {
      cancelAnimationFrame(frame);
      show(pinned);
    }

    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (e.buttons || stage.flying) { hide(); return; }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const obj = pick(e.clientX, e.clientY);
        if (obj) show(targetOf(obj), e.clientX, e.clientY);
        else show(pinned);
      });
    });
    function setPinned(target) {
      pinned = target || null;
      if (options.onPin) options.onPin(pinned);
      if (options.onSelect) options.onSelect(pinned);
    }

    // A click on a wire keeps its whole conductor drawn beside the others kept (onWireClick), a
    // second click on it drops it. Kept wires are listed beside the view, so the card is not
    // pinned for them and leaves the view clear. Returns false for anything that is not a wire.
    function keepWire(target) {
      if (!target || !target.meta || target.meta.kind !== 'wire' || !options.onWireClick) return false;
      options.onWireClick(target);
      return true;
    }

    // A mouse click that did not orbit keeps the component or wire under the pointer
    // highlighted (with its connections), a second click or a click on empty space releases it.
    let press = null;
    // A finger that went down and up without moving more than TAP_SLOP and without a second
    // finger is a tap: it shows the card of what was under it when it went down, or closes the
    // card shown for that target. A one-finger orbit or a pinch leaves the card as it is.
    let touchPress = null;
    function onTouchUp(e) {
      const p = touchPress;
      if (!p || e.pointerId !== p.id) return;
      touchPress = null;
      if (p.multi || e.type === 'pointercancel' || Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP) return;
      if (!p.target) show(pinned);
      else if (keepWire(p.target)) show(p.target, p.x, p.y);
      else show(p.target === current ? pinned : p.target, p.x, p.y);
      if (options.onSelect) options.onSelect(current);
    }
    // A lifted finger also leaves the canvas; a tapped card stays until the next tap.
    canvas.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hide(); });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') {
        press = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
        hide();
        return;
      }
      // The first finger of a touch is the primary pointer; any other one makes it a pinch.
      if (touchPress && !e.isPrimary) touchPress.multi = true;
      else touchPress = { id: e.pointerId, x: e.clientX, y: e.clientY, multi: false, target: targetOf(pick(e.clientX, e.clientY)) };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' && touchPress && e.pointerId === touchPress.id
        && Math.hypot(e.clientX - touchPress.x, e.clientY - touchPress.y) > TAP_SLOP) touchPress.multi = true;
    });
    canvas.addEventListener('pointercancel', onTouchUp);
    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') {
        onTouchUp(e);
        return;
      }
      if (!press) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4;
      press = null;
      if (moved) return;
      const t = targetOf(pick(e.clientX, e.clientY));
      // a click taken by another tool (hiding parts) keeps nothing
      if (t && options.onPartClick && options.onPartClick(t)) {
        show(pinned);
        return;
      }
      if (keepWire(t)) {
        show(t, e.clientX, e.clientY);
        return;
      }
      setPinned(t && t !== pinned ? t : null);
      if (t) show(t, e.clientX, e.clientY);
      else show(pinned);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || (stage.root && stage.root.closest('[hidden]'))) return;
      if (options.onClearAll) options.onClearAll();
      if (!pinned) return;
      setPinned(null);
      show(null);
    });
    stage.controls.addEventListener('change', () => {
      if (current && anchored) placeAtTarget();
    });
    stage.root.querySelectorAll('[data-toggle], [data-view], [data-scope]').forEach((btn) => btn.addEventListener('click', hide));

    return {
      preview: (target) => show(target || pinned),
      pin: (target) => {
        pinned = target || null;
        show(pinned);
        if (options.onSelect) options.onSelect(pinned);
      },
      clear: () => show(pinned),
      // Redraws the current highlight after boxes and models were swapped.
      refresh: () => {
        const target = current;
        current = null;
        show(target);
      },
      pinned: () => pinned
    };
  }

  return { attach };
})();
