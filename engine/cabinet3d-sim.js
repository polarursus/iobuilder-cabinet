window.Wiring = window.Wiring || {};

// Flow and heat result of a site assembly in the 3D view (results from Wiring.simResults): the
// toolbar group [data-sim-group] picks a run (case and arrangement) and switches the result on;
// the stored 3D field is cut at the section plane (cabinet3d-cut.js): the layer of cells the
// plane passes through is drawn on the plane, its air cells coloured by temperature, with arrows
// for the air movement in the plane, and a colour legend. Flow shows the air moving through the
// kept side instead (cabinet3d-sim-flow.js). Switching the result on opens the section; with the
// section off, the index's default plane is drawn. The index's notes and one line per run go
// into the notes panel.
Wiring.cabinet3dSim = (function () {
  'use strict';

  const AXES = ['x', 'y', 'z'];
  const ARROW_COLOUR = 0x1d2733;
  const OPACITY = 0.88;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // A run's name in the legend; a stale run says why.
  const runName = (run) => (run.stale ? `${run.title} (stale: ${run.stale})` : run.title);

  function colourAt(t) {
    if (Wiring.cfdOverlay && Wiring.cfdOverlay.colourAt) return Wiring.cfdOverlay.colourAt(t);
    const x = Math.max(0, Math.min(1, t));
    return [Math.round(43 + 151 * x), Math.round(108 - 60 * x), Math.round(176 - 134 * x)];
  }

  function dispose(obj) {
    obj.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }

  // Point of the plane in the site frame: plane axis value at, in-plane (a, b) mm.
  function point(slice, at, a, b) {
    const p = [0, 0, 0];
    p[slice.axis] = at;
    p[slice.u] = a;
    p[slice.v] = b;
    return p;
  }

  function texture(slice, range) {
    const data = new Uint8Array(slice.nu * slice.nv * 4);
    for (let i = 0; i < slice.T.length; i++) {
      const t = slice.T[i];
      if (Number.isNaN(t)) continue;
      const c = colourAt((t - range.lo) / (range.hi - range.lo));
      data[4 * i] = c[0];
      data[4 * i + 1] = c[1];
      data[4 * i + 2] = c[2];
      data[4 * i + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, slice.nu, slice.nv, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }

  // Plane mesh and arrows in the site frame at the plane value at; arrows only in air cells.
  function sliceObjects(field, slice, at, range) {
    const h = field.cellMm;
    const u0 = field.origin[slice.u];
    const v0 = field.origin[slice.v];
    const u1 = u0 + slice.nu * h;
    const v1 = v0 + slice.nv * h;
    const pts = [point(slice, at, u0, v0), point(slice, at, u1, v0), point(slice, at, u1, v1), point(slice, at, u0, v1)];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...pts[0], ...pts[1], ...pts[2], ...pts[0], ...pts[2], ...pts[3]], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture(slice, range), transparent: true, opacity: OPACITY, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    mesh.raycast = () => {};
    // Arrows about every 12 mm; full length at the reference speed (the 95th percentile of the
    // speeds in the plane, at least 0.3 m/s), shorter by the square root below it.
    const step = Math.max(1, Math.round(12 / h));
    const speeds = [];
    for (let i = 0; i < slice.U.length; i++) {
      const s = Math.hypot(slice.U[i], slice.V[i]);
      if (s > 0) speeds.push(s);
    }
    speeds.sort((a, b) => a - b);
    const vRef = Math.max(0.3, speeds.length ? speeds[Math.floor(0.95 * (speeds.length - 1))] : 0.3);
    const vMax = speeds.length ? speeds[speeds.length - 1] : 0;
    const spacing = step * h;
    const pos = [];
    for (let b = Math.floor(step / 2); b < slice.nv; b += step) {
      for (let a = Math.floor(step / 2); a < slice.nu; a += step) {
        const i = a + slice.nu * b;
        const su = slice.U[i];
        const sv = slice.V[i];
        const s = Math.hypot(su, sv);
        if (s < 0.01 * vRef || Number.isNaN(slice.T[i])) continue;
        const len = spacing * 0.9 * Math.min(1, Math.sqrt(s / vRef));
        const du = su / s;
        const dv = sv / s;
        const cu = u0 + (a + 0.5) * h;
        const cv = v0 + (b + 0.5) * h;
        const tail = [cu - (du * len) / 2, cv - (dv * len) / 2];
        const tip = [cu + (du * len) / 2, cv + (dv * len) / 2];
        const hd = len * 0.35;
        const left = [tip[0] - hd * (du * 0.87 - dv * 0.5), tip[1] - hd * (dv * 0.87 + du * 0.5)];
        const right = [tip[0] - hd * (du * 0.87 + dv * 0.5), tip[1] - hd * (dv * 0.87 - du * 0.5)];
        [[tail, tip], [tip, left], [tip, right]].forEach(([p, q]) => pos.push(...point(slice, at, p[0], p[1]), ...point(slice, at, q[0], q[1])));
      }
    }
    const ag = new THREE.BufferGeometry();
    ag.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: ARROW_COLOUR, transparent: true, opacity: 0.85 }));
    lines.raycast = () => {};
    return { mesh, lines, vRef, vMax };
  }

  function attach(stage, container, model) {
    const box = container.querySelector('[data-sim-group]');
    const legendBox = container.querySelector('.c3d-sim-legend');
    const R = Wiring.simResults;
    const site = model.site;
    if (!box) return null;
    box.hidden = true;
    if (!site || !R || !R.dir()) return null;
    const toggle = box.querySelector('[data-sim="toggle"]');
    const flowButton = box.querySelector('[data-sim="flow"]');
    const select = box.querySelector('[data-sim="run"]');
    const frame = new THREE.Matrix4().fromArray(site.frame);
    const toLocal = frame.clone().invert();
    let index = null;
    let enabled = false;
    let flowOn = false;
    let current = null;
    const flow = Wiring.cabinet3dSimFlow ? Wiring.cabinet3dSimFlow.create(stage, { colourAt }) : null;
    let group = null;
    let token = 0;

    function clear() {
      if (flow) flow.hide();
      if (!group) return;
      stage.scene.remove(group);
      dispose(group);
      group = null;
    }

    function legend(text, range) {
      if (!legendBox) return;
      if (!text) {
        legendBox.hidden = true;
        return;
      }
      const stops = [0, 0.25, 0.5, 0.75, 1].map((x) => `rgb(${colourAt(x).join(', ')}) ${x * 100}%`).join(', ');
      legendBox.hidden = false;
      legendBox.innerHTML = `<span class="c3d-cfd-scale" style="background: linear-gradient(to right, ${stops})"></span>
        <span class="c3d-cfd-ticks"><span>${range.lo.toFixed(1)} \u00b0C</span><span>${((range.lo + range.hi) / 2).toFixed(1)}</span><span>${range.hi.toFixed(1)} \u00b0C</span></span>
        <span class="c3d-cfd-info">${esc(text)}</span>`;
    }

    // Plane of the section in the site frame: { axis: 0 | 1 | 2, at, keep (the kept side, +1 or
    // -1 along the axis), cut, offset (assembly frame) }, or the index default when the section
    // is off.
    function planeOf() {
      const cut = stage.cut && stage.cut.state ? stage.cut.state() : null;
      if (!cut || !cut.on) {
        const def = index.section || {};
        return { axis: Math.max(0, AXES.indexOf(def.axis || 'x')), at: def.at || 0, keep: 1, cut: false };
      }
      const n = new THREE.Vector3();
      n.setComponent(cut.axis, cut.sign);
      n.transformDirection(toLocal);
      const k = [0, 1, 2].reduce((a, i) => (Math.abs(n.getComponent(i)) > Math.abs(n.getComponent(a)) ? i : a), 0);
      const p = stage.bounds.getCenter(new THREE.Vector3());
      p.setComponent(cut.axis, cut.pos);
      p.applyMatrix4(toLocal);
      // Drawn half a millimetre on the kept side, so the clipping keeps it.
      const off = new THREE.Vector3();
      off.setComponent(cut.axis, cut.sign * 0.5);
      return { axis: k, at: p.getComponent(k), keep: Math.sign(n.getComponent(k)) || 1, cut: true, offset: off };
    }

    function draw() {
      clear();
      if (!enabled || !current || !current.field) {
        legend(null);
        stage.requestRender();
        return;
      }
      const f = current.field;
      const pl = planeOf();
      const name = `${AXES[pl.axis].toUpperCase()} ${Math.round(pl.at)} mm`;
      const cells = `${runName(current.run)} (${f.cellMm} mm cells)`;
      if (flowOn && flow) {
        flow.show(f, f.range, pl, frame);
        flowLegend();
        return;
      }
      const slice = R.plane(f, pl.axis, pl.at);
      if (!slice) {
        legend(`${cells}: the plane ${name} is outside the solved volume.`, f.range);
        stage.requestRender();
        return;
      }
      const o = sliceObjects(f, slice, pl.at, f.range);
      group = new THREE.Group();
      group.name = 'sim-result';
      group.renderOrder = 3;
      group.add(o.mesh, o.lines);
      group.applyMatrix4(frame);
      if (pl.offset) group.position.add(pl.offset);
      stage.scene.add(group);
      legend(`${cells}; plane ${name}, the air cells it cuts; arrows: air in the plane, full length from ${o.vRef.toFixed(2)} m/s, up to ${o.vMax.toFixed(1)} m/s`, f.range);
      stage.requestRender();
    }

    function flowLegend() {
      const f = current.field;
      const pl = planeOf();
      const side = pl.cut ? ` on the kept side of the plane ${AXES[pl.axis].toUpperCase()} ${Math.round(pl.at)} mm` : '';
      legend(`${runName(current.run)} (${f.cellMm} mm cells); ${flow.reduced ? 'streamlines of the air' : 'the air moving at half speed'}${side}, coloured by its temperature`, f.range);
    }

    function load() {
      const run = index.runs.find((r) => r.id === select.value) || index.runs[0];
      const mine = ++token;
      legend(`Loading ${run.title}`, { lo: 0, hi: 1 });
      R.loadRun(run).then((res) => {
        if (mine !== token) return;
        current = res;
        if (!res.field) legend(`${run.title}: the 3D field is missing; run tools/sim-run.js again.`, { lo: 0, hi: 1 });
        else draw();
        markNotes();
      }, (err) => {
        if (mine === token) legend(`${run.title} did not load: ${err.message}`, { lo: 0, hi: 1 });
      });
    }

    // Switching the result on also opens the section (the site's first plane), since the slice
    // lies inside the tower.
    function setEnabled(on) {
      enabled = on;
      toggle.setAttribute('aria-pressed', String(on));
      if (flowButton) flowButton.disabled = !on;
      if (on && stage.cut && stage.cut.isOn && !stage.cut.isOn()) {
        const cutToggle = container.querySelector('[data-cut="toggle"]');
        if (cutToggle) cutToggle.click();
      }
      if (on) load();
      else draw();
    }

    // Notes panel: the index notes and a line per run; the shown run is marked.
    function addNotes() {
      const host = container.querySelector('.c3d-notes details') || container.querySelector('.c3d-notes');
      if (!host || !index.title) return;
      const sec = document.createElement('div');
      sec.className = 'c3d-sim-notes';
      const groups = [];
      index.runs.forEach((r) => {
        let g = groups.find((x) => x.title === r.group);
        if (!g) groups.push(g = { title: r.group, runs: [] });
        g.runs.push(r);
      });
      sec.innerHTML = `<h3>${esc(index.title)}</h3>${(index.notes || []).length ? `<ul>${index.notes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`
        + groups.map((g) => `<p class="c3d-sim-case">${esc(g.title)}</p><ul>${g.runs.map((r) => `<li data-sim-run="${esc(r.id)}"><b>${esc(r.label)}</b>: ${esc(r.line)}</li>`).join('')}</ul>`).join('');
      host.appendChild(sec);
      const panel = container.querySelector('.c3d-notes');
      if (panel) panel.hidden = false;
    }

    function markNotes() {
      container.querySelectorAll('[data-sim-run]').forEach((li) => li.classList.toggle('is-shown', enabled && current && li.dataset.simRun === current.run.id));
    }

    // The runs by group; runs whose site changed since they were computed (stale) come last in
    // their own group, marked, with the reason as the option's title.
    function fillPicker(idx, pick) {
      const groups = [];
      const staleGroup = { title: 'Stale: the site changed since', runs: [] };
      idx.runs.forEach((r) => {
        if (r.stale) return staleGroup.runs.push(r);
        let g = groups.find((x) => x.title === r.group);
        if (!g) groups.push(g = { title: r.group, runs: [] });
        g.runs.push(r);
      });
      if (staleGroup.runs.length) groups.push(staleGroup);
      const option = (r) => (r.stale
        ? `<option value="${esc(r.id)}" title="${esc(r.stale)}">${esc(`${r.label} (stale)`)}</option>`
        : `<option value="${esc(r.id)}">${esc(r.label)}</option>`);
      select.innerHTML = groups.map((g) => `<optgroup label="${esc(g.title)}">${g.runs.map(option).join('')}</optgroup>`).join('');
      const fresh = idx.runs.filter((r) => !r.stale);
      const has = (id) => id && idx.runs.some((r) => r.id === id);
      const hasFresh = (id) => id && fresh.some((r) => r.id === id);
      select.value = has(pick) ? pick : hasFresh(idx.default) ? idx.default : (fresh[0] || idx.runs[0]).id;
    }

    // A run computed on demand (Wiring.simRuns): the picker lists it and shows it.
    window.addEventListener('sim-runs-changed', (e) => {
      R.loadIndex().then((idx) => {
        if (!index || !idx || !idx.runs || !idx.runs.length) return;
        index = idx;
        fillPicker(idx, e.detail && e.detail.run);
        if (enabled) load();
      });
    });

    R.loadIndex().then((idx) => {
      if (!idx || !idx.runs || !idx.runs.length) return;
      index = idx;
      fillPicker(idx);
      box.hidden = false;
      addNotes();
      toggle.addEventListener('click', () => setEnabled(!enabled));
      if (flowButton) {
        flowButton.hidden = !flow;
        flowButton.disabled = true;
        if (flow && flow.reduced) flowButton.title = 'Streamlines of the air on the kept side of the section plane, coloured by temperature (still: reduced motion is set)';
        flowButton.addEventListener('click', () => {
          flowOn = !flowOn;
          flowButton.setAttribute('aria-pressed', String(flowOn));
          draw();
        });
      }
      select.addEventListener('change', () => {
        if (enabled) load();
      });
      // A moved plane: the particles keep running on the new kept side.
      if (stage.cut && stage.cut.onChange) {
        stage.cut.onChange(() => {
          if (!enabled) return;
          if (flowOn && flow && current && current.field) {
            flow.setPlane(planeOf(), frame);
            flowLegend();
          } else draw();
        });
      }
    });

    return { redraw: draw };
  }

  return { attach };
})();
