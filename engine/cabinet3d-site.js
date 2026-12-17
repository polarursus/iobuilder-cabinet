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

  // A layer with `follows` has no button of its own: it shows while that layer's toggle is on.
  // A layer with `hiddenBy` (a key or a list of keys) hides while one of those toggles is on (an
  // alternative drawn in its place).
  function layerVisible(layers, key, state) {
    const spec = layers.find((l) => l.key === key);
    const on = !!state[`layer:${spec && spec.follows ? spec.follows : key}`];
    const by = spec && spec.hiddenBy ? [].concat(spec.hiddenBy) : [];
    return on && !by.some((k) => state[`layer:${k}`]);
  }

  function addLayerButtons(container, layers) {
    const host = container.querySelector('[data-site-layers]');
    if (!host) return;
    host.insertAdjacentHTML('beforeend', layers.filter((l) => !l.follows).map((l) => `<button type="button" class="c3d-switch" data-toggle="layer:${esc(l.key)}" data-on="${l.on ? 'true' : 'false'}"><i class="mdi ${esc(l.icon || 'mdi-layers-outline')}" aria-hidden="true"></i><span>${esc(l.title)}</span></button>`).join(''));
  }

  function fillNotes(container, site) {
    const box = container.querySelector('.c3d-notes');
    if (!box) return;
    const groups = site.notes.map((n) => `<h3>${esc(n.title)}</h3>${n.items.length > 1 || n.kind === 'question' ? `<${n.kind === 'question' ? 'ol' : 'ul'}>${n.items.map((t) => `<li>${esc(t)}</li>`).join('')}</${n.kind === 'question' ? 'ol' : 'ul'}>` : `<p>${esc(n.items[0] || '')}</p>`}`).join('');
    box.innerHTML = `<details open><summary class="c3d-parts-label">Notes: ${esc(site.title)}</summary>${groups}</details>`;
    box.hidden = !site.notes.length;
  }

  // The shape of a 'flexible' part at a turn of the head (its meta.morph: the primitives at the
  // listed turns): the points of its tubes and meshes interpolated between the two nearest turns
  // and the geometry replaced; its other primitives keep the home shape.
  function morphTo(obj, deg) {
    const M = obj.userData.meta.morph;
    const degs = M.degs;
    let i = 0;
    while (i < degs.length - 2 && degs[i + 1] < deg) i++;
    const f = Math.min(1, Math.max(0, (deg - degs[i]) / (degs[i + 1] - degs[i] || 1)));
    const key = `${i}:${f.toFixed(3)}`;
    if (obj.userData.morphKey === key) return;
    obj.userData.morphKey = key;
    const m = new THREE.Matrix4().fromArray(M.frame);
    const meshes = obj.children.filter((c) => c.isMesh);
    M.prims[i].forEach((spec, k) => {
      const kind = spec.tube ? 'tube' : spec.mesh ? 'mesh' : null;
      if (!kind || !meshes[k]) return;
      const b = M.prims[i + 1][k][kind].points;
      const points = spec[kind].points.map((p, j) => p.map((v, c) => v + f * (b[j][c] - v)));
      const g = Wiring.assemblyGeom.build({ [kind]: Object.assign({}, spec[kind], { points }) })[0];
      g.applyMatrix4(m);
      meshes[k].geometry.dispose();
      meshes[k].geometry = g;
      meshes[k].children.filter((c) => c.isLineSegments).forEach((c) => { c.geometry.dispose(); c.geometry = new THREE.EdgesGeometry(g, 28); });
    });
  }

  // Sweep of the 'rotating' parts while Motion is on (site.motion): a sine about the vertical axis
  // through the assembly point, from -sweep/2 to +sweep/2 and back, the 'flexible' parts with a
  // morph following it; with reduced motion they stay at home. Returns set(on), called on every
  // apply, so models that load later turn too.
  function sweeper(stage, site) {
    const m = site.motion;
    if (!m) return () => {};
    const c = new THREE.Vector3(m.axis[0], 0, m.axis[1]).applyMatrix4(new THREE.Matrix4().fromArray(site.frame));
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let list = [];
    let morphs = [];
    let raf = 0;
    let t0 = 0;
    function collect(o, out) {
      const meta = o.userData.meta;
      if (meta && meta.moves === 'rotating') out.push(o);
      else o.children.forEach((k) => collect(k, out));
      return out;
    }
    function collectMorphs(o, out) {
      const meta = o.userData.meta;
      if (meta && meta.morph && meta.morph.degs && meta.morph.degs.length > 1) out.push(o);
      else o.children.forEach((k) => collectMorphs(k, out));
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
      morphs.forEach((o) => morphTo(o, deg));
    }
    function tick(now) {
      if (!t0) t0 = now;
      if (!stage.paused) {
        // models that load while it sweeps join it
        list = collect(stage.sections.site, []);
        morphs = collectMorphs(stage.sections.site, []);
        turn((m.sweep / 2) * Math.sin((2 * Math.PI * (now - t0)) / ((m.period || 8) * 1000)));
        stage.requestRender();
      }
      raf = requestAnimationFrame(tick);
    }
    return (on) => {
      const run = on && !reduced;
      if (run) {
        list = collect(stage.sections.site, []);
        morphs = collectMorphs(stage.sections.site, []);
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
      Object.entries(stage.layerGroups || {}).forEach(([key, g]) => { g.visible = layerVisible(site.layers || [], key, state); });
    }

    return { apply };
  }

  return { attach };
})();
