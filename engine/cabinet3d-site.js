window.Wiring = window.Wiring || {};

// Toggles of the 3D view for a project with a site assembly (cabinet3d-assembly.js) or a door
// swing (cabinet.js doorSwing { hinge: 'left' | 'right', angle }): Air (air paths), Motion
// (the sweep of the rotating parts; the parts keep their materials), one toggle per layer, Open
// door, and the notes panel; the section plane is cabinet3d-cut.js. attach() runs after populate and before the
// toolbar binds, so the layer buttons it adds are bound with the others; apply(state) follows
// the toolbar state.
Wiring.cabinet3dSite = (function () {
  'use strict';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function addLayerButtons(container, layers) {
    const host = container.querySelector('[data-site-layers]');
    if (!host) return;
    host.insertAdjacentHTML('beforeend', layers.map((l) => `<button type="button" class="c3d-switch" data-toggle="layer:${esc(l.key)}" data-on="${l.on ? 'true' : 'false'}"><i class="mdi ${esc(l.icon || 'mdi-layers-outline')}" aria-hidden="true"></i><span>${esc(l.title)}</span></button>`).join(''));
  }

  function fillNotes(container, site) {
    const box = container.querySelector('.c3d-notes');
    if (!box) return;
    const groups = site.notes.map((n) => `<h3>${esc(n.title)}</h3>${n.items.length > 1 || n.kind === 'question' ? `<${n.kind === 'question' ? 'ol' : 'ul'}>${n.items.map((t) => `<li>${esc(t)}</li>`).join('')}</${n.kind === 'question' ? 'ol' : 'ul'}>` : `<p>${esc(n.items[0] || '')}</p>`}`).join('');
    box.innerHTML = `<details open><summary class="c3d-parts-label">Notes: ${esc(site.title)}</summary>${groups}</details>`;
    box.hidden = !site.notes.length;
  }

  // Sweep of the 'rotating' parts while Motion is on (site.motion): a sine about the vertical axis
  // through the assembly point, from -sweep/2 to +sweep/2 and back; with reduced motion they stay
  // at home. Returns set(on), called on every apply, so models that load later turn too.
  function sweeper(stage, site) {
    const m = site.motion;
    if (!m) return () => {};
    const c = new THREE.Vector3(m.axis[0], 0, m.axis[1]).applyMatrix4(new THREE.Matrix4().fromArray(site.frame));
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let list = [];
    let raf = 0;
    let t0 = 0;
    function collect(o, out) {
      const meta = o.userData.meta;
      if (meta && meta.moves === 'rotating') out.push(o);
      else o.children.forEach((k) => collect(k, out));
      return out;
    }
    function turn(deg) {
      const a = deg * Math.PI / 180;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      list.forEach((o) => {
        o.rotation.y = a;
        o.position.set(c.x - (cos * c.x + sin * c.z), 0, c.z - (-sin * c.x + cos * c.z));
      });
    }
    function tick(now) {
      if (!t0) t0 = now;
      if (!stage.paused) {
        // models that load while it sweeps join it
        list = collect(stage.sections.site, []);
        turn((m.sweep / 2) * Math.sin((2 * Math.PI * (now - t0)) / ((m.period || 8) * 1000)));
        stage.requestRender();
      }
      raf = requestAnimationFrame(tick);
    }
    return (on) => {
      const run = on && !reduced;
      if (run) {
        list = collect(stage.sections.site, []);
        if (!raf) {
          t0 = 0;
          raf = requestAnimationFrame(tick);
        }
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        turn(0);
        stage.requestRender();
      }
    };
  }

  // The door group turns about its hinge line: its children move into the hinge's frame once.
  function pivotDoor(stage, frame, swing) {
    const g = stage.sections.door;
    const hx = swing.hinge === 'right' ? frame.W : 0;
    g.children.forEach((c) => {
      c.position.x -= hx;
      c.position.z -= frame.D;
    });
    g.position.set(hx, 0, frame.D);
    return (open) => {
      const a = open ? (swing.angle || 90) * Math.PI / 180 : 0;
      g.rotation.y = swing.hinge === 'right' ? a : -a;
    };
  }

  function attach(stage, container, model, cab) {
    const site = model.site;
    const swing = cab && cab.doorSwing;
    container.querySelectorAll('[data-needs="site"]').forEach((el) => { el.hidden = !site; });
    container.querySelectorAll('[data-needs="door-swing"]').forEach((el) => { el.hidden = !swing; });
    const turnDoor = swing ? pivotDoor(stage, model.frame, swing) : null;
    if (site) {
      addLayerButtons(container, site.layers);
      fillNotes(container, site);
      if (Wiring.cabinet3dAir) Wiring.cabinet3dAir.build(stage.sections.air, site.air, site.frame);
    }
    const sweep = site ? sweeper(stage, site) : () => {};

    function apply(state) {
      if (turnDoor) turnDoor(!!state.dooropen);
      if (!site) return;
      stage.sections.air.visible = !!state.air;
      // Motion: a driver that takes it over (the arrival of the rendered view, stage.motionDriver)
      // plays instead of the sweep. The sweep collects the rotating parts on every apply, so
      // models that load later turn too.
      const driver = stage.motionDriver && stage.motionDriver.active() ? stage.motionDriver : null;
      sweep(!!state.motion && !driver);
      if (driver) driver.set(!!state.motion);
      Object.entries(stage.layerGroups || {}).forEach(([key, g]) => { g.visible = !!state[`layer:${key}`]; });
    }

    return { apply };
  }

  return { attach };
})();
