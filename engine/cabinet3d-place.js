window.Wiring = window.Wiring || {};

// Placement of the unit on its rendered site (the Place section, with Render on): with Move the
// unit on, a ring around the unit and an arrow along its home direction appear on the ground.
// Dragging the ring carries the unit over the map; dragging the arrow turns the home bearing; the
// nudge buttons step 1 m or 1 deg. The unit stays at the origin of the site frame: the
// surroundings move and turn the other way (the scenery group's transform), and the camera moves
// with them, so on screen the map stays still and the unit moves. The readout gives the latitude,
// longitude and home bearing live.
// Save writes the placement into the project's scenery.js through the local server (POST
// /api/site/place, serve.py with tools/site_place.py: the location and HOME lines only, a backup
// of the previous file outside the repository), then reloads the page, so everything is built
// for the saved placement; air runs then go stale by the existing rule. Copy gives the same lines
// to paste by hand (a server without the route says so). Until saved, the place and bearing in memory
// (Wiring.scenery location, home, north) follow the placement, so the sun follows it and the air
// runs computed for the saved placement show as stale (site-climate siteChanged); the arrival
// readout stays the one of the saved placement, which the note says. Reset returns to the saved
// placement (the project's scenery.js as loaded).
//   attach(stage, container, o) -> { setActive(bool), placement(), reset(), dispose() } or null
//   o: { scenery (scenery-geom.js build, with site), frame (site frame -> world, Matrix4), env
//   (Wiring.siteEnv) }
Wiring.cabinet3dPlace = (function () {
  'use strict';

  const EARTH = 6378137;
  const R = Math.PI / 180;
  const RING = 6000;
  const ARROW = [2500, 15000];
  const GRAB = 3000;

  const f6 = (v) => v.toFixed(6);
  const bearing = (v) => ((v % 360) + 360) % 360;

  function attach(stage, container, o) {
    const box = container.querySelector('[data-sec="place"]');
    const S = Wiring.scenery;
    const site = o.scenery && o.scenery.site;
    if (!box || !S || !site) return null;
    box.hidden = false;
    const el = (k) => box.querySelector(`[data-place="${k}"]`);
    const editBtn = el('edit');
    const readout = el('readout');
    const snippet = el('snippet');
    const note = el('note');
    const group = o.scenery.group;
    const frame = o.frame.clone();
    const frameInv = frame.clone().invert();
    // the saved placement: the one the surroundings were built for
    const saved = { lat: site.location.lat, lon: site.location.lon, home: site.home };
    const n0 = site.north;
    const e0 = [-n0[1], n0[0]];
    const kN = R * EARTH;
    const kE = kN * Math.cos(saved.lat * R);
    // u: the unit's place in the plan the surroundings were built in (mm); d: the turn (deg)
    let u = [0, 0];
    let d = 0;
    let active = false;
    let drag = null;

    const latLon = () => {
      const E = (u[0] * e0[0] + u[1] * e0[1]) / 1000;
      const N = (u[0] * n0[0] + u[1] * n0[1]) / 1000;
      return { lat: saved.lat + N / kN, lon: saved.lon + E / kE };
    };
    const home = () => bearing(saved.home + d);

    // the surroundings' transform in the site frame: turned by d about the unit, the unit's new
    // place at the origin and its ground at height 0
    function mapMatrix(uu, dd) {
      const h = site.height(uu[0], uu[1]) - site.height(0, 0);
      return new THREE.Matrix4().makeRotationY(dd * R).multiply(new THREE.Matrix4().makeTranslation(-uu[0], -h, -uu[1]));
    }

    // handles: a ring around the unit and the home arrow, in the site frame, over the ground
    const handles = new THREE.Group();
    handles.name = 'place-handles';
    handles.matrixAutoUpdate = false;
    handles.matrix.copy(frame);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.85, depthTest: false, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(RING - 250, RING + 250, 64), mat);
    ring.rotation.x = -Math.PI / 2;
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(500, ARROW[1] - ARROW[0] - 2500), mat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.position.z = -(ARROW[0] + (ARROW[1] - ARROW[0] - 2500) / 2);
    const tip = new THREE.Shape();
    tip.moveTo(-1600, 0);
    tip.lineTo(1600, 0);
    tip.lineTo(0, 2500);
    tip.lineTo(-1600, 0);
    const head = new THREE.Mesh(new THREE.ShapeGeometry(tip), mat);
    head.rotation.x = -Math.PI / 2;
    head.position.z = -(ARROW[1] - 2500);
    [ring, shaft, head].forEach((m) => {
      m.renderOrder = 10;
      m.raycast = () => {};
      handles.add(m);
    });
    handles.position.y = 0;
    handles.children.forEach((m) => { m.position.y = 150; });
    handles.visible = false;
    stage.scene.add(handles);

    function apply(prevU, prevD) {
      const before = mapMatrix(prevU, prevD);
      const after = mapMatrix(u, d);
      const m = frame.clone().multiply(after);
      m.decompose(group.position, group.quaternion, group.scale);
      group.updateMatrixWorld(true);
      // the camera moves with the surroundings, so the map stays still on screen
      const q = frame.clone().multiply(after).multiply(before.invert()).multiply(frameInv);
      stage.camera.position.applyMatrix4(q);
      stage.controls.target.applyMatrix4(q);
      stage.controls.update();
      show();
      stage.requestRender();
    }

    function moved() {
      return Math.hypot(u[0], u[1]) > 1 || Math.abs(d) > 1e-6;
    }

    function show() {
      const p = latLon();
      const dist = Math.hypot(u[0], u[1]) / 1000;
      const E = (u[0] * e0[0] + u[1] * e0[1]) / 1000;
      const N = (u[0] * n0[0] + u[1] * n0[1]) / 1000;
      const towards = dist > 0.05 ? ` towards ${Math.round(bearing(Math.atan2(E, N) / R))} deg` : '';
      const rows = [
        ['Latitude', `${f6(p.lat)} N`],
        ['Longitude', `${f6(p.lon)} E`],
        ['Home bearing', `${home().toFixed(1)} deg`],
        ['From saved', moved() ? `${dist.toFixed(1)} m${towards}, turned ${d >= 0 ? '+' : ''}${d.toFixed(1)} deg` : 'none']
      ];
      readout.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
      const saveBtn = el('save');
      if (saveBtn) saveBtn.disabled = !moved();
      snippet.value = `    location: { lat: ${f6(p.lat)}, lon: ${f6(p.lon)} },\n  const HOME = ${Number(home().toFixed(1))};`;
      note.textContent = moved()
        ? 'Not saved yet: Save writes it into the project\'s scenery.js and reloads (or copy the two lines: location, and HOME at its top). Until then the sun follows this placement, the air runs computed for the saved one are marked stale, and the arrival readout is still the saved placement\'s.'
        : 'The saved placement (the project\'s scenery.js).';
    }

    // the place in memory follows the placement: the sun, and the air runs' stale marks
    function commit() {
      const p = latLon();
      const hb = home();
      S.location = { lat: Number(f6(p.lat)), lon: Number(f6(p.lon)) };
      S.home = Number(hb.toFixed(1));
      S.north = [-Math.sin(S.home * R), -Math.cos(S.home * R)];
      if (Wiring.simEstimate && Wiring.simEstimate.load) Wiring.simEstimate.load(true);
      else if (Wiring.simResults && Wiring.simResults.reload) Wiring.simResults.reload();
      window.dispatchEvent(new CustomEvent('sim-runs-changed', { detail: {} }));
      if (o.env) o.env.set({}, 'placement');
    }

    function setPlacement(nu, nd) {
      const pu = u;
      const pd = d;
      u = nu;
      d = nd;
      apply(pu, pd);
    }

    // pointer on the ground of the site frame (y 0), in the site frame
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    function siteHit(e) {
      const c = stage.renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - c.left) / c.width) * 2 - 1, -((e.clientY - c.top) / c.height) * 2 + 1);
      ray.setFromCamera(ndc, stage.camera);
      ray.ray.applyMatrix4(frameInv);
      const hit = new THREE.Vector3();
      return ray.ray.intersectPlane(plane, hit) ? hit : null;
    }
    // a site-frame point as a point of the built plan (where it lies on the map)
    const onMap = (s) => s.clone().applyMatrix4(mapMatrix(u, d).invert());
    function grabOf(s) {
      const r = Math.hypot(s.x, s.z);
      if (s.z < 0 && Math.abs(s.x) < GRAB && -s.z > RING + 1000 && -s.z < ARROW[1] + GRAB) return 'turn';
      if (Math.abs(r - RING) < GRAB || r < RING) return 'move';
      return null;
    }

    const host = stage.host;
    const canvas = stage.renderer.domElement;
    function down(e) {
      if (!active || e.button !== 0) return;
      const s = siteHit(e);
      const kind = s && grabOf(s);
      if (!kind) return;
      e.stopPropagation();
      e.preventDefault();
      const m = onMap(s);
      drag = { kind, grab: [u[0] - m.x, u[1] - m.z] };
      stage.controls.enabled = false;
      canvas.style.cursor = 'grabbing';
    }
    function move(e) {
      if (!drag) {
        if (active && e.target === canvas) {
          const s = siteHit(e);
          canvas.style.cursor = s && grabOf(s) ? 'grab' : '';
        }
        return;
      }
      const s = siteHit(e);
      if (!s) return;
      const m = onMap(s);
      if (drag.kind === 'move') setPlacement([m.x + drag.grab[0], m.z + drag.grab[1]], d);
      else {
        // the arrow points at the pointer: the home direction in the built plan is (sin d, -cos d)
        const v = [m.x - u[0], m.z - u[1]];
        if (Math.hypot(v[0], v[1]) < RING) return;
        setPlacement(u, Math.atan2(v[0], -v[1]) / R);
      }
    }
    function up() {
      if (!drag) return;
      drag = null;
      stage.controls.enabled = true;
      canvas.style.cursor = '';
      commit();
    }
    host.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);

    // nudges: 1 m north, south, east or west, 1 deg either way
    box.querySelectorAll('[data-place-nudge]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.placeNudge;
        const step = { n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0] }[k];
        if (step) setPlacement([u[0] + (step[0] * e0[0] + step[1] * n0[0]) * 1000, u[1] + (step[0] * e0[1] + step[1] * n0[1]) * 1000], d);
        else setPlacement(u, d + (k === 'cw' ? 1 : -1));
        commit();
      });
    });
    const project = () => (Wiring.projectLoader && Wiring.projectLoader.entry ? Wiring.projectLoader.entry.id : null);
    const saveBtn = el('save');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const id = project();
        if (!id || !moved()) return;
        const p = latLon();
        saveBtn.disabled = true;
        note.textContent = 'Saving the placement into the project\'s scenery.js...';
        fetch(`/api/site/place?project=${encodeURIComponent(id)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: Number(f6(p.lat)), lon: Number(f6(p.lon)), home: Number(home().toFixed(1)) })
        }).then((r) => r.json().catch(() => ({})).then((body) => ({ r, body }))).then(({ r, body }) => {
          if (r.ok && body.saved) {
            note.textContent = `Saved (${body.moved} m from the previous place). Reloading for the saved placement.`;
            setTimeout(() => window.location.reload(), 600);
            return;
          }
          saveBtn.disabled = false;
          if (r.status === 404 || r.status === 501) note.textContent = 'This server does not take saves yet (it needs a restart): copy the lines into scenery.js instead.';
          else note.textContent = `Not saved: ${body.error || `HTTP ${r.status}`}`;
        }, () => {
          saveBtn.disabled = false;
          note.textContent = 'Not saved: the server did not answer. Copy the lines into scenery.js instead.';
        });
      });
    }
    el('reset').addEventListener('click', () => {
      setPlacement([0, 0], 0);
      commit();
    });
    el('copy').addEventListener('click', () => {
      snippet.focus();
      snippet.select();
      const done = () => { el('copy').title = 'Copied'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(snippet.value).then(done, () => document.execCommand('copy'));
      else document.execCommand('copy');
    });

    function setActive(on) {
      active = !!on;
      editBtn.setAttribute('aria-pressed', String(active));
      handles.visible = active;
      stage.requestRender();
    }
    editBtn.addEventListener('click', () => setActive(!active));
    show();

    return {
      setActive,
      enable: (on) => {
        editBtn.disabled = !on;
        if (!on) setActive(false);
      },
      placement: () => Object.assign(latLon(), { home: home(), moved: moved(), u: u.slice(), turn: d }),
      reset: () => {
        setPlacement([0, 0], 0);
        commit();
      },
      dispose: () => {
        host.removeEventListener('pointerdown', down, true);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        stage.scene.remove(handles);
      }
    };
  }

  return { attach };
})();
