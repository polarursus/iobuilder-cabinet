window.Wiring = window.Wiring || {};

// Section plane of the 3D view, the toolbar group [data-cut-group]: Section cuts the scene with a
// plane across one axis of the view (Front: parallel to the front, moved along the depth; Side:
// across the width; Plan: horizontal, moved up and down, seen from above). The slider or the
// round grip drawn on the plane moves it; Flip keeps the other side; an axis button turns the
// view to face the cut. A site assembly may give the first plane (model.site.section, normal
// towards the kept side); the readout then gives the plane in the assembly frame. While the cut
// is on, every surface draws both sides, so the inside shows where the plane opens a part, and
// pointing ignores what was cut away (stage.cutPlane).
Wiring.cabinet3dCut = (function () {
  'use strict';

  const KEYS = ['x', 'y', 'z'];
  const LETTERS = ['X', 'Y', 'Z'];

  function unit(axis, sign) {
    const v = new THREE.Vector3();
    v.setComponent(axis, sign);
    return v;
  }

  function attach(stage, root, model) {
    const box = root.querySelector('[data-cut-group]');
    if (!box) return null;
    const toggle = box.querySelector('[data-cut="toggle"]');
    const range = box.querySelector('[data-cut="pos"]');
    const readout = box.querySelector('.c3d-cut-at');
    const canvas = stage.renderer.domElement;
    const bounds = stage.bounds;
    const site = model.site;
    const section = site && site.section;
    const toLocal = site && site.frame ? new THREE.Matrix4().fromArray(site.frame).invert() : null;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2f78b7';

    // The site's plane gives the first axis, side and position; Plan keeps the part below.
    const firstAxis = section ? [0, 1, 2].reduce((a, k) => (Math.abs(section.normal[k]) > Math.abs(section.normal[a]) ? k : a), 0) : 2;
    const startOf = (axis) => (section && axis !== 1 ? section.point[axis] : bounds.getCenter(new THREE.Vector3()).getComponent(axis));
    const signOf = (axis) => (axis === 1 ? -1 : (section && axis === firstAxis && section.normal[axis] < 0 ? -1 : 1));
    let axis = firstAxis;
    let sign = signOf(axis);
    let pos = startOf(axis);
    let on = false;
    const plane = new THREE.Plane();

    // Plane outline, a faint fill and the grip, drawn just on the kept side so the cut leaves
    // them; the grip draws over everything.
    const helper = new THREE.Group();
    helper.visible = false;
    helper.renderOrder = 20;
    const fillMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false });
    const lineMat = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.7 });
    const gripMat = new THREE.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true, opacity: 0.9 });
    const size = bounds.getSize(new THREE.Vector3());
    const gripR = Math.max(12, size.length() * 0.012);
    const fill = new THREE.Mesh(new THREE.BufferGeometry(), fillMat);
    const line = new THREE.LineLoop(new THREE.BufferGeometry(), lineMat);
    const grip = new THREE.Mesh(new THREE.SphereGeometry(gripR, 20, 14), gripMat);
    grip.renderOrder = 21;
    helper.add(fill, line, grip);
    stage.scene.add(helper);

    function setSides(both) {
      stage.scene.traverse((o) => {
        if (!o.isMesh || o.parent === helper) return;
        [].concat(o.material).forEach((m) => {
          if (!m) return;
          if (m.userData.baseSide === undefined) m.userData.baseSide = m.side;
          m.side = both ? THREE.DoubleSide : m.userData.baseSide;
        });
      });
    }

    function corners() {
      const [u, v] = [0, 1, 2].filter((k) => k !== axis);
      const at = pos + sign * 0.5;
      const p = (a, b) => {
        const c = new THREE.Vector3();
        c.setComponent(axis, at);
        c.setComponent(u, a);
        c.setComponent(v, b);
        return c;
      };
      const [u0, u1] = [bounds.min.getComponent(u), bounds.max.getComponent(u)];
      const [v0, v1] = [bounds.min.getComponent(v), bounds.max.getComponent(v)];
      return { list: [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)], u, v, u0, u1, v0, v1 };
    }

    function readoutText() {
      if (!toLocal) return `${KEYS[axis]} ${Math.round(pos)} mm`;
      const p = bounds.getCenter(new THREE.Vector3());
      p.setComponent(axis, pos);
      p.applyMatrix4(toLocal);
      const n = unit(axis, 1).transformDirection(toLocal);
      const k = [0, 1, 2].reduce((a, i) => (Math.abs(n.getComponent(i)) > Math.abs(n.getComponent(a)) ? i : a), 0);
      return `${LETTERS[k]} ${Math.round(p.getComponent(k))} mm`;
    }

    // Listeners of the plane (the result slice follows it): fn({ on, axis, sign, pos }).
    const listeners = [];
    const notify = () => listeners.forEach((fn) => fn({ on, axis, sign, pos }));

    function draw() {
      plane.set(unit(axis, sign), -sign * pos);
      const c = corners();
      fill.geometry.dispose();
      fill.geometry = new THREE.BufferGeometry().setFromPoints([c.list[0], c.list[1], c.list[2], c.list[0], c.list[2], c.list[3]]);
      line.geometry.dispose();
      line.geometry = new THREE.BufferGeometry().setFromPoints(c.list);
      // Grip in the middle of the top edge; on a horizontal plane in the middle of the far edge.
      const g = new THREE.Vector3();
      const top = axis === 1 ? c.u : 1;
      const other = c.u === top ? c.v : c.u;
      g.setComponent(axis, pos + sign * gripR * 1.2);
      g.setComponent(top, bounds.max.getComponent(top));
      g.setComponent(other, (bounds.min.getComponent(other) + bounds.max.getComponent(other)) / 2);
      grip.position.copy(g);
      helper.visible = on;
      stage.renderer.clippingPlanes = on ? [plane] : [];
      stage.cutPlane = on ? plane : null;
      const lo = bounds.min.getComponent(axis);
      const hi = bounds.max.getComponent(axis);
      if (range) range.value = String(Math.round(((pos - lo) / Math.max(1, hi - lo)) * 1000));
      if (readout) readout.textContent = on ? readoutText() : '';
      if (toggle) toggle.setAttribute('aria-pressed', String(on));
      box.querySelectorAll('[data-cut-axis]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.cutAxis) === axis)));
      notify();
      stage.requestRender();
    }

    function setOn(value) {
      if (value === on) return;
      on = value;
      setSides(on);
      draw();
    }

    function setPos(v) {
      pos = Math.min(bounds.max.getComponent(axis), Math.max(bounds.min.getComponent(axis), v));
      draw();
    }

    // The view looks into the cut: from the side that was cut away, along the plane's normal.
    function face() {
      const dir = [0, 0, 0];
      dir[axis] = -sign;
      if (axis === 1) dir[2] = 0.001;
      Wiring.cabinet3dStage.setView(stage, dir);
    }

    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cut], [data-cut-axis]');
      if (!b || b.disabled || b === range) return;
      if (b.dataset.cut === 'toggle') {
        setOn(!on);
      } else if (b.dataset.cut === 'flip') {
        sign = -sign;
        if (!on) setOn(true);
        else draw();
      } else if (b.dataset.cutAxis !== undefined) {
        const next = Number(b.dataset.cutAxis);
        if (next !== axis) {
          axis = next;
          sign = signOf(axis);
          pos = startOf(axis);
        }
        if (!on) setOn(true);
        else draw();
        face();
      }
    });
    if (range) {
      range.addEventListener('input', () => {
        const lo = bounds.min.getComponent(axis);
        const hi = bounds.max.getComponent(axis);
        if (!on) setOn(true);
        setPos(lo + (hi - lo) * Number(range.value) / 1000);
      });
    }

    // Dragging the grip moves the plane along its normal: the pointer is followed on a plane
    // through the grip that holds the normal and faces the camera. The press is kept from the
    // orbit controls and the picking.
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let drag = null;
    function cast(e) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, stage.camera);
      return ray;
    }
    const onGrip = (e) => on && cast(e).intersectObject(grip, false).length > 0;
    stage.host.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !onGrip(e)) return;
      const n = unit(axis, 1);
      const look = stage.camera.getWorldDirection(new THREE.Vector3());
      const across = look.clone().addScaledVector(n, -look.dot(n));
      if (across.lengthSq() < 1e-6) return;
      const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(across.normalize(), grip.position);
      const hit = new THREE.Vector3();
      if (!ray.ray.intersectPlane(dragPlane, hit)) return;
      e.stopPropagation();
      e.preventDefault();
      drag = { plane: dragPlane, start: hit.getComponent(axis), from: pos };
      stage.controls.enabled = false;
      canvas.style.cursor = 'grabbing';
    }, true);
    window.addEventListener('pointermove', (e) => {
      if (!drag) {
        if (on && e.target === canvas) canvas.style.cursor = onGrip(e) ? 'grab' : '';
        return;
      }
      const hit = new THREE.Vector3();
      if (cast(e).ray.intersectPlane(drag.plane, hit)) setPos(drag.from + hit.getComponent(axis) - drag.start);
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      stage.controls.enabled = true;
      canvas.style.cursor = '';
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);

    draw();
    // Models that load later take both sides too.
    return {
      refresh: () => { if (on) setSides(true); },
      isOn: () => on,
      state: () => ({ on, axis, sign, pos }),
      onChange: (fn) => { listeners.push(fn); }
    };
  }

  return { attach };
})();
