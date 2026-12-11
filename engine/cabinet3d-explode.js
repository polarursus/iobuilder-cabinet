window.Wiring = window.Wiring || {};

// Exploded view of a site assembly (cabinet3d-assembly.js): the toolbar slider [data-explode-group]
// lifts the parts the project names along the vertical axis, 0 = assembled, 1 = fully apart.
// The project gives the order in settings view3d.explode:
//   { title (slider label), spacing (mm per step at 1), note (shown while the air result or the
//     air paths are on: they belong to the assembled parts),
//     steps: [{ id | prefix | group: a value or a list, step, side: { phi, step }, hide, label }] }
// A part takes the first rule that names its id, starts with a prefix or is in the group; it rises
// step x spacing x slider, so the part taken off first (highest step) moves farthest, and with
// side it also moves side.step x spacing x slider level towards phi (degrees in the assembly
// frame, 0 = +z, 90 = +x), for layers that come apart sideways. A hide rule's parts (air volumes
// of the assembled parts) are hidden while apart. Parts without a rule stay. Each part moves in a holder group of its own, so the Motion sweep (which
// turns the part inside it), the STEP models (added beside the part) and the section caps
// (which follow world matrices) stay right. While apart: the bounds of the view grow to hold
// the lifted parts (section plane, view presets), the view is framed again on release when they
// leave it, every rule shows its name on a leader label (rule label or the first part's), the
// assembly's own labels, the air paths and the air result overlay are hidden.
Wiring.cabinet3dExplode = (function () {
  'use strict';

  const SCALE = 1000;
  const LEADER_PX = 34;
  const GAP_PX = 17;
  const list = (v) => (v === undefined || v === null ? [] : [].concat(v));

  function ruleOf(rules, id, group) {
    return rules.find((r) => list(r.id).includes(id)
      || list(r.prefix).some((p) => id.startsWith(p))
      || (group && list(r.group).includes(group))) || null;
  }

  function shown(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }

  // A part drawn by its STEP model hides its box and shows the model beside it.
  const partShown = (o) => shown(o) || (!!o.userData.model && shown(o.userData.model));

  function attach(stage, container, model) {
    const spec = Wiring.settings ? Wiring.settings.get('view3d.explode', null) : null;
    const box = container.querySelector('[data-explode-group]');
    if (!box) return null;
    box.hidden = true;
    const S = Wiring.surroundings;
    const rules = spec && Array.isArray(spec.steps) ? spec.steps : [];
    if (!model.site || !S || !rules.length) return null;
    const range = box.querySelector('[data-explode="t"]');
    const label = box.querySelector('.c3d-explode-label');
    const note = box.querySelector('.c3d-explode-note');
    const spacing = Number(spec.spacing) || 100;
    if (label && spec.title) label.textContent = spec.title;
    const groupOf = new Map((S.parts || []).map((p) => [p.id, p.group || '']));
    const frame = new THREE.Matrix4().fromArray(model.site.frame);
    // Level unit direction towards the rule's side.phi in the view, times its step.
    const sideOf = (rule) => {
      const sd = rule.side;
      if (!sd || !Number(sd.step)) return null;
      const a = Number(sd.phi || 0) * Math.PI / 180;
      return new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).transformDirection(frame).setY(0).normalize().multiplyScalar(Number(sd.step));
    };
    const boxOf = new Map(model.items.filter((i) => i.section === 'site' && i.ref).map((i) => [i.ref, i]));

    // The top-level object of every site part and its rule.
    const parts = [];
    const visit = (g) => g.children.slice().forEach((o) => {
      const meta = o.userData.meta;
      if (meta && meta.ref) parts.push(o);
      else if (!o.userData.meta && o.isGroup) visit(o);
    });
    visit(stage.sections.site);
    const groups = new Map();
    parts.forEach((o) => {
      const ref = o.userData.meta.ref;
      const rule = ruleOf(rules, ref, groupOf.get(ref));
      if (!rule) return;
      const holder = new THREE.Group();
      holder.userData.explodeHolder = true;
      o.parent.add(holder);
      holder.add(o);
      if (!groups.has(rule)) groups.set(rule, { rule, step: Number(rule.step) || 0, side: sideOf(rule), holders: [], objects: [], box: new THREE.Box3() });
      const g = groups.get(rule);
      g.holders.push(holder);
      g.objects.push(o);
      const item = boxOf.get(ref);
      if (item && !item.noBounds) {
        g.box.expandByPoint(new THREE.Vector3().fromArray(item.box.min));
        g.box.expandByPoint(new THREE.Vector3().fromArray(item.box.max));
      }
    });
    if (!groups.size) return null;
    box.hidden = false;
    const all = [...groups.values()];

    // Leader labels: a zero-size anchor on the side of the parts that faces right in the view, the
    // name to its right on a leader; anchors follow the camera, and the names keep GAP_PX apart
    // down the view (a leader bends to its name when it has to move).
    const labels = all.filter((g) => !g.box.isEmpty() && !g.rule.hide && (g.step || g.side || g.rule.label)).map((g) => {
      const el = document.createElement('div');
      el.className = 'lbl lbl-explode';
      const leader = document.createElement('i');
      const span = document.createElement('span');
      span.textContent = g.rule.label || g.objects[0].userData.meta.label || g.objects[0].userData.meta.ref;
      el.append(leader, span);
      const obj = new THREE.CSS2DObject(el);
      obj.visible = false;
      g.holders[0].add(obj);
      const c = g.box.getCenter(new THREE.Vector3());
      const size = g.box.getSize(new THREE.Vector3());
      return { obj, g, leader, span, cx: c.x, cz: c.z, y: c.y, r: Math.max(size.x, size.z) / 2, sy: 0, dy: NaN };
    });
    const order = labels.slice();
    const right = new THREE.Vector3();
    const ndc = new THREE.Vector3();

    // Where a group's parts are moved at slider value tt (written into out).
    function offset(g, tt, out) {
      out.set(0, g.step * spacing * tt, 0);
      if (g.side) out.addScaledVector(g.side, spacing * tt);
      return out;
    }

    function bend(l, dy) {
      if (Math.abs(dy - l.dy) < 0.5) return;
      l.dy = dy;
      l.span.style.transform = `translateY(calc(-50% + ${dy.toFixed(1)}px))`;
      l.leader.style.width = `${Math.hypot(LEADER_PX, dy).toFixed(1)}px`;
      l.leader.style.transform = `rotate(${Math.atan2(dy, LEADER_PX).toFixed(4)}rad)`;
    }

    function placeLabels() {
      stage.camera.updateMatrixWorld();
      const e = stage.camera.matrixWorld.elements;
      right.set(e[0], 0, e[2]);
      if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
      right.normalize();
      const hpx = stage.renderer.domElement.clientHeight || 1;
      labels.forEach((l) => {
        l.obj.position.set(l.cx + right.x * l.r, l.y, l.cz + right.z * l.r);
        ndc.copy(l.obj.position).setY(l.y).add(offset(l.g, t, move)).project(stage.camera);
        l.sy = ((1 - ndc.y) / 2) * hpx;
      });
      order.sort((a, b) => a.sy - b.sy);
      let prev = -Infinity;
      order.forEach((l) => {
        if (!l.obj.visible) return;
        const ty = Math.max(l.sy, prev + GAP_PX);
        prev = ty;
        bend(l, ty - l.sy);
      });
    }

    const base = stage.bounds.clone();
    const lifted = new THREE.Box3();
    const lift = new THREE.Vector3();
    const move = new THREE.Vector3();
    let t = 0;
    let state = null;
    const apart = () => t > 0.001;

    function bounds() {
      stage.bounds.copy(base);
      all.forEach((g) => {
        if (g.box.isEmpty() || (!g.step && !g.side) || g.rule.hide) return;
        lifted.copy(g.box).translate(offset(g, t, lift));
        stage.bounds.union(lifted);
      });
    }

    function simShown() {
      const b = container.querySelector('[data-sim="toggle"]');
      return !!b && b.getAttribute('aria-pressed') === 'true';
    }

    // What belongs to the assembled parts: the air paths, the site labels, the air result.
    function hideAssembled() {
      const on = apart();
      if (state) {
        stage.sections.air.visible = !!state.air && !on;
        stage.labels.forEach((lb) => {
          if (lb.userData.section === 'site') lb.visible = !on && !!state.labels && stage.sections.site.visible;
        });
      }
      // A label rides on the holder of its group's first shown part (a part of a hidden layer
      // would hide it with its holder).
      labels.forEach((l) => {
        const i = l.g.objects.findIndex(partShown);
        if (i >= 0 && l.obj.parent !== l.g.holders[i]) l.g.holders[i].add(l.obj);
        l.obj.visible = on && i >= 0;
      });
      all.forEach((g) => { if (g.rule.hide) g.holders.forEach((h) => { h.visible = !on; }); });
      if (note) {
        note.textContent = spec.note || 'air shown for the assembled parts';
        note.hidden = !(on && ((state && state.air) || simShown()));
      }
    }

    stage.beforeRender.push(() => {
      const on = apart();
      const kids = stage.scene.children;
      for (let i = 0; i < kids.length; i++) {
        const n = kids[i].name;
        if (n === 'sim-result' || n === 'sim-flow') kids[i].visible = !on;
      }
    });

    function set(value) {
      t = Math.max(0, Math.min(1, value));
      all.forEach((g) => {
        offset(g, t, move);
        g.holders.forEach((h) => { h.position.copy(move); });
      });
      bounds();
      if (stage.cut && stage.cut.redraw) stage.cut.redraw();
      hideAssembled();
      placeLabels();
      stage.requestRender();
    }

    // On release: if the lifted parts leave the view, the view eases out to the new bounds.
    const corner = new THREE.Vector3();
    function inView() {
      stage.camera.updateMatrixWorld();
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? stage.bounds.max.x : stage.bounds.min.x, i & 2 ? stage.bounds.max.y : stage.bounds.min.y, i & 4 ? stage.bounds.max.z : stage.bounds.min.z).project(stage.camera);
        if (Math.abs(corner.x) > 1 || Math.abs(corner.y) > 1) return false;
      }
      return true;
    }

    if (range) {
      range.addEventListener('input', () => set(Number(range.value) / SCALE));
      range.addEventListener('change', () => {
        if (apart() && !inView() && Wiring.cabinet3dStage.frameBox) Wiring.cabinet3dStage.frameBox(stage, stage.bounds);
      });
    }
    stage.controls.addEventListener('change', () => { if (apart()) placeLabels(); });
    const simBox = container.querySelector('[data-sim-group]');
    if (simBox) simBox.addEventListener('click', hideAssembled);
    placeLabels();

    return {
      apply: (s) => {
        state = s;
        hideAssembled();
        if (apart()) placeLabels();
      },
      set: (value) => {
        if (range) range.value = String(Math.round(value * SCALE));
        set(value);
      },
      value: () => t
    };
  }

  return { attach };
})();
