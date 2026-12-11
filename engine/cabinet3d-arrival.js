window.Wiring = window.Wiring || {};

// Arrival of the rendered view (View > Render with a project arrival, scenery.js; computation in
// arrival-sim.js): the aircraft model taxis along the path on a timeline (play, pause, loop,
// scrub, speed), the camera head turns after the tracked tyre at no more than the planning rate,
// and the panel's Arrival section shows the tyre, the head angle against the travel and the limit
// switches, the needed rate and acceleration, the distance, the share of the frame the tyre
// fills, and the run's peaks. A ring marks the tracked tyre, a line the sight from the lens, and an
// inset in the corner of the view shows what the camera sees (its field, no post-processing);
// its close button and the Arrival section's Camera view switch hide or show it, kept across
// reloads (?inset=0, Wiring.cabinet3dChoice).
// The Motion switch plays it (stage.motionDriver, taken by cabinet3d-site.js instead of the sweep;
// the Arrival section can hand Motion back to the sweep); under reduced motion Motion shows the
// still frame at the scrubbed time.
//   attach(stage, container, o) -> { active(), dispose() } or null; o: { spec (scenery), site
//     (scenery-geom site), group (the scenery group, site plan), frame (site frame Matrix4),
//     model (aircraft model or null), say(text) }
Wiring.cabinet3dArrival = (function () {
  'use strict';

  const SPEEDS = [1, 4, 10];

  function attach(stage, container, o) {
    const box = container.querySelector('[data-sec="arrival"]');
    const A = o.spec.arrival;
    if (!box || !A || !o.site || !Wiring.arrivalSim) return null;
    const P = Wiring.towerParams || { travel: 90, limits: { over: 5 } };
    const sight = Wiring.towerSight || { halfV: 0.81, halfH: 1.21, blocked: [] };
    const lens = (Wiring.site && Wiring.site.lensHeight) || 1095;
    const camera = { lens, travel: P.travel, over: P.limits.over, rate: (A.camera && A.camera.rate) || 100, halfV: sight.halfV, halfH: sight.halfH, blocked: sight.blocked };
    let result;
    try {
      const occluded = Wiring.arrivalOcclusion ? Wiring.arrivalOcclusion.create({
        buildings: Wiring.osmBuild.solids(o.site.features, o.spec.osm, o.site.height, o.site.measured),
        stands: o.site.traffic.stands || [], height: o.site.height,
        aircraft: { wheelbase: A.aircraft.wheelbase, track: A.aircraft.track || 7.59 }
      }) : null;
      result = Wiring.arrivalSim.run(Wiring.arrivalSim.configure({ spec: A, features: o.site.features, plan: o.site.plan, height: o.site.height, camera, occluded, location: o.site.location || o.spec.location }));
    } catch (err) {
      if (o.say) o.say(`Arrival: ${err.message}`);
      return null;
    }
    const S = result.samples;
    const notes = A.notes || {};
    const sm = result.summary;
    const T = sm.duration;
    box.hidden = false;
    const q = (sel) => box.querySelector(sel);
    const playBtn = q('[data-arrival="play"]');
    const loopBtn = q('[data-arrival="loop"]');
    const slider = q('[data-arrival="time"]');
    const readout = q('[data-arrival="readout"]');
    const summary = q('[data-arrival="summary"]');
    const chart = q('[data-arrival="chart"]');
    const speedBtns = [...box.querySelectorAll('[data-arrival-speed]')];
    const insetBtn = q('[data-arrival="inset"]');
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 3D: aircraft, tyre ring, sight line, the path on the ground
    const g = new THREE.Group();
    g.name = 'arrival';
    o.group.add(g);
    const plane = o.model ? Wiring.sceneryAircraftModel.single(o.model) : new THREE.Mesh(new THREE.BoxGeometry(37.6, 4, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    plane.scale.setScalar(1000);
    g.add(plane);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd400, toneMapped: false }));
    ring.raycast = () => {};
    g.add(ring);
    const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.8, toneMapped: false }));
    ray.frustumCulled = false;
    g.add(ray);
    const pathPts = S.filter((_, i) => i % 10 === 0).map((x) => new THREE.Vector3(x.nose[0], o.site.height(x.nose[0], x.nose[1]) + 150, x.nose[1]));
    const pathLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pathPts), new THREE.LineDashedMaterial({ color: 0xff3b30, dashSize: 4000, gapSize: 3000, toneMapped: false }));
    pathLine.computeLineDistances();
    pathLine.frustumCulled = false;
    g.add(pathLine);

    // the head: the site's rotating parts turn about the tower axis (as the Motion sweep). The
    // STEP models of the parts load after the rendered view may have been built: the list is
    // taken again before every frame, and parts that joined it take the head's angle.
    const axis = new THREE.Vector3(0, 0, 0).applyMatrix4(o.frame);
    let rotating = [];
    let headDeg = 0;
    const collect = (obj, out) => {
      const meta = obj.userData.meta;
      if (meta && meta.moves === 'rotating') out.push(obj);
      else obj.children.forEach((k) => collect(k, out));
      return out;
    };
    function turnParts(list, deg) {
      const a = (deg * Math.PI) / 180;
      const c = Math.cos(a);
      const s = Math.sin(a);
      list.forEach((obj) => {
        obj.rotation.y = a;
        obj.position.set(axis.x - (c * axis.x + s * axis.z), 0, axis.z - (-s * axis.x + c * axis.z));
      });
    }
    function refresh() {
      const now = stage.sections.site ? collect(stage.sections.site, []) : [];
      if (now.length === rotating.length && now.every((x, i) => x === rotating[i])) return;
      const known = new Set(rotating);
      turnParts(now.filter((x) => !known.has(x)), headDeg);
      rotating = now;
    }
    function turnHead(deg) {
      refresh();
      headDeg = deg;
      turnParts(rotating, deg);
    }
    refresh();
    stage.beforeRender.push(refresh);

    // inset: the camera's own view
    const headCam = new THREE.PerspectiveCamera(2 * sight.halfV, sight.halfH / sight.halfV, 1000, 4e6);
    const choice = Wiring.cabinet3dChoice;
    const INSET = { param: 'inset', key: 'iobuilder-c3d-inset' };
    let inset = !(choice && choice.get(INSET.param, INSET.key, ['0', '1']) === '0');
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'c3d-inset-close';
    closeBtn.title = 'Hide the camera view (Arrival > Camera view shows it again)';
    closeBtn.setAttribute('aria-label', 'Hide the camera view');
    closeBtn.innerHTML = '<i class="mdi mdi-close" aria-hidden="true"></i>';
    closeBtn.hidden = true;
    const viewBox = stage.renderer.domElement.parentElement;
    if (viewBox) viewBox.appendChild(closeBtn);
    function drawInset() {
      if (!inset || !active) {
        closeBtn.hidden = true;
        return;
      }
      const r = stage.renderer;
      const size = r.getSize(new THREE.Vector2());
      const w = Math.round(Math.min(size.x * 0.34, 420));
      const h = Math.round(w / headCam.aspect);
      const x = size.x - w - 12;
      const y = 12;
      // the close button in the inset's top right corner (CSS pixels from the view's bottom right)
      closeBtn.style.right = `${size.x - x - w + 4}px`;
      closeBtn.style.bottom = `${y + h - 26}px`;
      closeBtn.hidden = false;
      ring.visible = true;
      // the camera looks out through its own window: only the surroundings, the sky and the lights
      let top = o.group;
      while (top.parent && top.parent !== stage.scene) top = top.parent;
      const hidden = stage.scene.children.filter((c) => c !== top && !c.isLight && !c.userData.sky).concat(ray).map((x0) => [x0, x0.visible]);
      // another renderer draws the inset its own way (o.drawInset: the WebGPU rendered view)
      if (o.drawInset) {
        hidden.forEach(([x0]) => { x0.visible = false; });
        o.drawInset(headCam, { x, y, w, h });
        hidden.forEach(([x0, v]) => { x0.visible = v; });
        return;
      }
      r.setRenderTarget(null);
      r.setScissorTest(true);
      r.setScissor(x, y, w, h);
      r.setViewport(x, y, w, h);
      r.clear(true, true, true);
      const autoShadow = r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate = false;
      hidden.forEach(([x0]) => { x0.visible = false; });
      r.render(stage.scene, headCam);
      hidden.forEach(([x0, v]) => { x0.visible = v; });
      r.shadowMap.autoUpdate = autoShadow;
      r.setScissorTest(false);
      r.setViewport(0, 0, size.x, size.y);
    }

    let t = 0;
    let playing = false;
    let loop = true;
    let speed = 1;
    let raf = 0;
    let last = 0;
    let active = true;
    const sampleAt = (time) => S[Math.max(0, Math.min(S.length - 1, Math.round(time / result.dt)))];
    const fmt = (v, d) => (v === null || v === undefined ? '-' : v.toFixed(d));

    function place(x) {
      const yaw = Math.atan2(-x.heading[1], x.heading[0]);
      plane.position.set(x.nose[0], o.site.height(x.nose[0], x.nose[1]), x.nose[1]);
      plane.rotation.set(0, yaw, 0);
      ring.position.set(x.tyre[0], x.tyre[1], x.tyre[2]);
      ring.scale.setScalar((x.d * 1000) / 2 + 120);
      ring.rotation.set(0, yaw, 0);
      ring.visible = true;
      // sight line from the lens (site origin at lens height) to the tyre, in the site plan
      const p = rayGeo.attributes.position;
      p.setXYZ(0, 0, lens, 0);
      p.setXYZ(1, x.tyre[0], x.tyre[1], x.tyre[2]);
      p.needsUpdate = true;
      rayGeo.computeBoundingSphere();
      turnHead(x.cmd);
      // inset camera: at the lens, along the commanded head angle, level
      const phi = ((x.cmd + 180) * Math.PI) / 180;
      const eye = new THREE.Vector3(0, lens, 0).applyMatrix4(o.group.matrixWorld);
      const dir = new THREE.Vector3(Math.sin(phi), 0, Math.cos(phi)).transformDirection(o.group.matrixWorld);
      headCam.position.copy(eye);
      headCam.lookAt(eye.clone().add(dir));
      headCam.updateMatrixWorld();
    }

    function show(x) {
      const rows = [
        ['Time', `${fmt(x.t, 1)} of ${fmt(T, 1)} s, ${fmt(x.v / Wiring.arrivalSim.KT, 1)} kt`],
        ['Tracked', `${x.target} tyre (${fmt(x.d, 2)} m)`],
        ['Head', `${fmt(x.cmd, 1)} deg (needed ${fmt(x.head, 1)}), travel +-${P.travel}, switches +-${P.travel + P.limits.over}${Math.abs(x.head) > P.travel ? ' OUT OF TRAVEL' : ''}`],
        ['Rate', `${fmt(x.rate, 2)} deg/s needed (planning ${camera.rate})`],
        ['Accel', `${fmt(x.accel, 2)} deg/s2 needed`],
        ['Distance', `${fmt(x.dist, 1)} m, centre ${fmt(x.elev, 2)} deg to the axis (field +-${sight.halfV.toFixed(2)})`],
        ['Lower edge', `${fmt(x.edgeLow, 2)} deg${x.edgeLow < -sight.halfV ? `: outside the field${notes.lowerEdge ? `; ${notes.lowerEdge}` : ''}` : ', in the field'}`],
        ['Sight', x.occl ? `hidden by ${x.occl.kind === 'building' ? `building ${x.occl.name || x.occl.id} (${fmt(x.occl.height, 1)} m)` : x.occl.kind === 'aircraft' ? (x.occl.id === 'arriving' ? 'the aircraft itself' : 'a parked aircraft') : 'the terrain'}` : 'clear'],
        ['Frame', `tyre ${fmt(x.fill * 100, 0)} % of the frame height${x.fill >= 1 ? ', fills it' : ''}; ${x.inSector && x.inField && !x.blocked && !x.occl ? (x.onTarget ? 'in view' : 'head catching up') : 'not in view'}`]
      ];
      readout.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
      slider.value = String(Math.round((x.t / T) * 1000));
      drawChart(x.t);
    }

    function drawChart(now) {
      const c = chart.getContext('2d');
      const W = chart.width;
      const Hh = chart.height;
      const css = getComputedStyle(box);
      const fg = css.getPropertyValue('--ide-fg-faint') || '#9ca3af';
      c.clearRect(0, 0, W, Hh);
      const lim = P.travel + P.limits.over + 5;
      const yOf = (deg) => Hh / 2 - (deg / lim) * (Hh / 2 - 4);
      const xOf = (time) => (time / T) * (W - 2) + 1;
      c.lineWidth = 1;
      [[P.travel, '#d97706'], [-P.travel, '#d97706'], [P.travel + P.limits.over, '#dc2626'], [-P.travel - P.limits.over, '#dc2626'], [0, fg.trim() || '#9ca3af']].forEach(([deg, col]) => {
        c.strokeStyle = col;
        c.setLineDash(deg === 0 ? [2, 3] : [4, 3]);
        c.beginPath();
        c.moveTo(0, yOf(deg));
        c.lineTo(W, yOf(deg));
        c.stroke();
      });
      c.setLineDash([]);
      const line = (key, col) => {
        c.strokeStyle = col;
        c.lineWidth = 1.6;
        c.beginPath();
        S.forEach((x, i) => {
          if (i % 4) return;
          const X = xOf(x.t);
          const Y = yOf(x[key]);
          if (i) c.lineTo(X, Y);
          else c.moveTo(X, Y);
        });
        c.stroke();
      };
      line('head', '#93c5fd');
      line('cmd', '#2563eb');
      c.strokeStyle = '#ef4444';
      c.beginPath();
      c.moveTo(xOf(now), 0);
      c.lineTo(xOf(now), Hh);
      c.stroke();
    }

    function setTime(time) {
      t = Math.max(0, Math.min(T, time));
      const x = sampleAt(t);
      place(x);
      show(x);
      stage.requestRender();
    }

    function tick(now) {
      raf = 0;
      if (!playing) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (!stage.paused) {
        let next = t + dt * speed;
        if (next > T) {
          if (loop) next = 0;
          else {
            next = T;
            // the run is over: Motion goes off with it
            if (motionOn() && motionBtn) motionBtn.click();
            else setPlaying(false);
          }
        }
        setTime(next);
      }
      if (playing) raf = requestAnimationFrame(tick);
    }
    function setPlaying(v) {
      playing = v && !reduced;
      playBtn.setAttribute('aria-pressed', String(playing));
      playBtn.querySelector('span').textContent = playing ? 'Pause' : 'Play';
      playBtn.querySelector('i').className = `mdi ${playing ? 'mdi-pause' : 'mdi-play'}`;
      if (playing && !raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    }

    // Motion is the one switch: Play presses it, and Motion (cabinet3d-site.js) drives the timeline
    let mode = 'arrival';
    const modeBtns = [...box.querySelectorAll('[data-arrival-mode]')];
    const motionBtn = container.querySelector('[data-toggle="motion"]');
    const motionOn = () => !!(stage.viewState && stage.viewState.motion);
    const driver = {
      active: () => active && mode === 'arrival',
      set: (on) => {
        if (reduced) {
          setTime(t);
          return;
        }
        setPlaying(on);
      }
    };
    stage.motionDriver = driver;
    playBtn.onclick = () => {
      if (mode !== 'arrival') {
        // back from the sweep: the arrival plays, Motion on
        setMode('arrival');
        if (!motionOn() && motionBtn) motionBtn.click();
        return;
      }
      if (motionBtn) motionBtn.click();
      else setPlaying(!playing);
    };
    function setMode(m) {
      mode = m;
      modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.arrivalMode === m)));
      if (m !== 'arrival') {
        setPlaying(false);
        turnHead(0);
      }
      if (stage.reapply) stage.reapply();
    }
    modeBtns.forEach((b) => { b.onclick = () => setMode(b.dataset.arrivalMode); });
    loopBtn.onclick = () => {
      loop = !loop;
      loopBtn.setAttribute('aria-pressed', String(loop));
    };
    loopBtn.setAttribute('aria-pressed', 'true');
    slider.oninput = () => setTime((Number(slider.value) / 1000) * T);
    speedBtns.forEach((b) => {
      b.onclick = () => {
        speed = Number(b.dataset.arrivalSpeed);
        speedBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      };
      b.setAttribute('aria-pressed', String(Number(b.dataset.arrivalSpeed) === speed));
    });
    function setInset(value) {
      inset = value;
      if (insetBtn) insetBtn.setAttribute('aria-pressed', String(inset));
      if (!inset) closeBtn.hidden = true;
      if (choice) choice.keep(INSET.param, INSET.key, inset ? null : '0');
      stage.requestRender();
    }
    if (insetBtn) {
      insetBtn.setAttribute('aria-pressed', String(inset));
      insetBtn.onclick = () => setInset(!inset);
    }
    closeBtn.addEventListener('click', () => setInset(false));
    playBtn.disabled = reduced;

    const tyreLines = Object.entries(sm.perTyre).map(([k, v]) => `${k}: in view ${fmt(v.inView, 1)} s (${fmt(v.inViewNoBuildings, 1)} s without buildings), closest ${fmt(v.closest, 0)} m, up to ${fmt(v.fillAtClosest * 100, 0)} % of the frame height`);
    const hidden = (sm.occluded || []).map((x) => `${x.target} ${fmt(x.from, 1)}-${fmt(x.to, 1)} s by ${x.kind === 'building' ? (x.name || `building ${x.id}`) : x.kind === 'aircraft' ? 'an aircraft' : 'the terrain'}`);
    const edges = sm.edges.length ? sm.edges.map((x) => `the path ${x.leaves ? 'leaves' : 'enters'} the sector at ${fmt(x.s, 0)} m (t ${fmt(x.t, 1)} s)`).join('; ') : `the whole path stays inside the +-${P.travel} deg sector`;
    summary.innerHTML = [
      `${A.aircraft.type || 'Aircraft'}: ${fmt(sm.length, 0)} m in ${fmt(T, 0)} s at ${fmt(sm.speedRange[0] / Wiring.arrivalSim.KT, 1)} to ${fmt(sm.speedRange[1] / Wiring.arrivalSim.KT, 1)} kt (tightest radius ${fmt(sm.minRadius, 0)} m).`,
      `Head ${fmt(sm.headRange[0], 1)} to ${fmt(sm.headRange[1], 1)} deg; peak rate ${fmt(Math.abs(sm.peakRate), 1)} deg/s (planning ${camera.rate}), peak acceleration ${fmt(Math.abs(sm.peakAccel), 1)} deg/s2.`,
      `${tyreLines.join('; ')}.`,
      `Sight: in view ${fmt(sm.inView, 1)} of ${fmt(T, 1)} s (${fmt(sm.inViewNoBuildings, 1)} s without buildings, ${fmt(sm.inViewGeometric, 1)} s with nothing in the way)${hidden.length ? `; hidden: ${hidden.join(', ')}` : ''}.`,
      `Switches: ${sm.slews.map((x) => `${x.from} to ${x.to} ${fmt(Math.abs(x.jump), 1)} deg`).join(', ') || 'none'}; ${edges}.`
    ].map((p) => `<p>${p}</p>`).join('');

    setTime(0);
    if (stage.reapply) stage.reapply();
    return {
      active: () => active,
      playing: () => playing,
      afterRender: drawInset,
      summary: sm,
      setTime,
      play: setPlaying,
      dispose: () => {
        active = false;
        setPlaying(false);
        turnHead(0);
        const k = stage.beforeRender.indexOf(refresh);
        if (k >= 0) stage.beforeRender.splice(k, 1);
        o.group.remove(g);
        closeBtn.remove();
        box.hidden = true;
        if (stage.motionDriver === driver) stage.motionDriver = null;
        if (stage.reapply) stage.reapply();
      }
    };
  }

  return { attach, SPEEDS };
})();
