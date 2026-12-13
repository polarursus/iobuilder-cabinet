window.Wiring = window.Wiring || {};

// Sun rays into a camera window of the site assembly (the Sunlight section), drawn like the air
// flow's particles: for the sun of the current environment (Wiring.siteEnv: day and hour at the
// project's place) and the head's current turn, rays aimed at every part of the pane come in from
// the sun, pass the hood (or stop on it), go through the pane (a faint branch shows where the pane
// throws its reflection), meet the mirror and reach the lens front or stop on a part. Dots run
// along the rays; the incoming light is yellow, the light that reaches the lens front within the
// danger angle of its axis (focused into the camera) red, light that reaches it at a steeper
// angle (glare, not focused) or that the mirror sends elsewhere orange, the pane's reflection
// blue. The note gives the sun's angle off the camera axis, the danger cone, and the shares of
// the light on the pane that reach the lens front and that are focused. The project gives the window in its site assembly (Wiring.surroundings
// light, assembly frame at home):
//   pane      { centre: [x, y, z] (outer face), half: [hx, hy], axis: [x, y, z] (outwards) }
//   mirror    { y0, k, cx, cz, r }: the face plane y + k z = y0, its outline a circle of radius r
//             about (cx, cz) seen along the vertical lens axis
//   detector  { y, cx, cz, r }: the lens front, a disc facing up
//   glass     [part id]: the pane (light passes, a reflected branch is drawn)
//   parts     [part id]: what stops the light (the hood, the window block, the shroud, ...)
//   models    [part id]: those drawn by a converted model (traced once it has loaded)
//   danger    half angle (deg) round the axis where the sun is focused into the camera
//   start     how far in front of the pane the rays start (mm)
// The rays are traced in the head's own frame at home (a BVH over the parts' triangles,
// engine/ray-bvh.js, built once per switch-on) and drawn in a group that turns with the head.
Wiring.cabinet3dLight = (function () {
  'use strict';

  const N = 24;
  const SPEED = 700;
  const DOTS = 2;
  const REFLECT_LEN = 1500;
  const COL = { sun: [1, 0.83, 0.3], lens: [1, 0.25, 0.22], other: [1, 0.6, 0.2], pane: [0.5, 0.86, 1] };
  const D2R = Math.PI / 180;

  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // Nearest hit along o + t d of the mirror face, the lens front and the BVH.
  function hit(L, bvh, triKind, o, d) {
    let best = null;
    const mi = L.mirror;
    const nn = Math.hypot(1, mi.k);
    const den = (d[1] + mi.k * d[2]) / nn;
    if (Math.abs(den) > 1e-9) {
      const t = (mi.y0 - (o[1] + mi.k * o[2])) / nn / den;
      if (t > 1e-3) {
        const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
        if (Math.hypot(p[0] - mi.cx, p[2] - mi.cz) <= mi.r) best = { t, kind: 'mirror', n: [0, 1 / nn, mi.k / nn] };
      }
    }
    const de = L.detector;
    if (d[1] < -1e-9) {
      const t = (de.y - o[1]) / d[1];
      if (t > 1e-3 && (!best || t < best.t)) {
        const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
        if (Math.hypot(p[0] - de.cx, p[2] - de.cz) <= de.r) best = { t, kind: 'lens' };
      }
    }
    if (bvh) {
      const h = bvh.cast(o, d, best ? best.t : 1e5);
      if (h && (!best || h.t < best.t)) best = { t: h.t, kind: triKind[h.tri] ? 'glass' : 'stop', n: h.n };
    }
    return best;
  }

  // Rays for the sun direction s (towards the sun, the head's frame): paths of points with a
  // colour per leg; counts of the rays that reach the lens front. bvh and triKind (1 = glass)
  // over the parts' triangles in that frame.
  function traceRays(L, bvh, triKind, s) {
    const P = L.pane;
    const d0 = [-s[0], -s[1], -s[2]];
    const out = [];
    let reach = 0;
    let focus = 0;
    let total = 0;
    if (dot3(s, P.axis) <= 0) return { out, reach, focus, total, behind: true };
    // Along the pane's plane: x (its first half size) and y.
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const q = [P.centre[0] + ((i + 0.5) / N * 2 - 1) * P.half[0], P.centre[1] + ((j + 0.5) / N * 2 - 1) * P.half[1], P.centre[2]];
      const back = (L.start || 800) / Math.max(0.05, dot3(s, P.axis));
      let o = [q[0] + s[0] * back, q[1] + s[1] * back, q[2] + s[2] * back];
      let d = d0;
      const pts = [o];
      const legs = [];
      let colour = COL.sun;
      let mirrored = false;
      let end = 'away';
      total++;
      for (let b = 0; b < 8; b++) {
        const h = hit(L, bvh, triKind, o, d);
        if (!h) { pts.push([o[0] + d[0] * 600, o[1] + d[1] * 600, o[2] + d[2] * 600]); legs.push(colour); break; }
        const p = [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t];
        pts.push(p);
        legs.push(colour);
        if (h.kind === 'lens') { end = Math.acos(Math.min(1, -d[1])) / D2R <= (L.danger || 5) ? 'focus' : 'lens'; break; }
        if (h.kind === 'stop') { end = 'stop'; break; }
        if (h.kind === 'glass') {
          // The pane's reflection (drawn faintly, to the ground at most), then on through it.
          const n = dot3(h.n, d) > 0 ? h.n.map((v) => -v) : h.n;
          const c = -dot3(d, n);
          const r = [d[0] + 2 * c * n[0], d[1] + 2 * c * n[1], d[2] + 2 * c * n[2]];
          if (!mirrored && dot3(r, P.axis) > 0) {
            let len = REFLECT_LEN;
            if (r[1] < 0) len = Math.min(len, (p[1] - (L.ground || 0)) / -r[1]);
            out.push({ pts: [p, [p[0] + r[0] * len, p[1] + r[1] * len, p[2] + r[2] * len]], legs: [COL.pane], faint: true });
          }
          o = [p[0] + d[0] * 6, p[1] + d[1] * 6, p[2] + d[2] * 6];
          continue;
        }
        // The mirror's face.
        const c = -dot3(d, h.n);
        d = [d[0] + 2 * c * h.n[0], d[1] + 2 * c * h.n[1], d[2] + 2 * c * h.n[2]];
        o = p;
        mirrored = true;
        colour = COL.other;
      }
      if (end === 'lens' || end === 'focus') reach++;
      if (end === 'focus') {
        focus++;
        for (let k = 1; k < legs.length; k++) legs[k] = COL.lens;
      }
      out.push({ pts, legs });
    }
    return { out, reach, focus, total, behind: false };
  }

  function attach(stage, container, model) {
    const site = model.site;
    const L = site && site.light;
    const sec = container.querySelector('[data-light-section]');
    if (!L || !sec || !Wiring.rayBvh) return null;
    sec.hidden = false;
    const btn = sec.querySelector('[data-light="toggle"]');
    const panIn = sec.querySelector('[data-light="pan"]');
    const panOut = sec.querySelector('[data-light-pan-at]');
    const note = sec.querySelector('[data-light-note]');
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = new THREE.Matrix4().fromArray(site.frame);
    const frameInv = frame.clone().invert();
    const axis = site.motion ? site.motion.axis : [0, 0];
    const ids = new Set([].concat(L.parts || [], L.glass || []));
    const glassIds = new Set(L.glass || []);
    const modelIds = new Set(L.models || []);
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.visible = false;
    stage.scene.add(group);
    let on = false;
    let bvh = null;
    let triKind = null;
    let lastKey = '';
    let paths = [];
    let lines = null;
    let dots = null;
    let raf = 0;
    let t0 = 0;
    let lastTrace = 0;

    // Rotation about the vertical through the head's axis (assembly frame) by a radians.
    const turnAbout = (a) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      return new THREE.Matrix4().set(c, 0, s, axis[0] - (c * axis[0] + s * axis[1]), 0, 1, 0, 0, -s, 0, c, axis[1] - (-s * axis[0] + c * axis[1]), 0, 0, 0, 1);
    };
    function rotatingObjects() {
      const out = [];
      stage.sections.site.traverse((o) => { const m = o.userData.meta; if (m && m.moves === 'rotating' && !o.userData.isModel) out.push(o); });
      return out;
    }
    const headAngle = () => {
      const o = rotatingObjects()[0];
      return o ? o.rotation.y : 0;
    };
    // Turn the head (the site's rotating parts) to deg while Motion is off, as the sweep does.
    function turnHead(deg) {
      const a = deg * D2R;
      const c = new THREE.Vector3(axis[0], 0, axis[1]).applyMatrix4(frame);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      stage.sections.site.traverse((o) => {
        const m = o.userData.meta;
        if (!m || m.moves !== 'rotating' || o.parent.userData.meta === m) return;
        o.rotation.y = a;
        o.position.set(c.x - (cos * c.x + sin * c.z), 0, c.z - (-sin * c.x + cos * c.z));
      });
      stage.requestRender();
    }

    // Triangles of the listed parts in the head's frame at home (assembly frame).
    function build() {
      const a = headAngle();
      const toHome = turnAbout(-a).multiply(frameInv);
      const pos = [];
      const kind = [];
      let missing = 0;
      const seen = new Set();
      stage.sections.site.traverse((o) => {
        const m = o.userData.meta;
        if (!m || !ids.has(m.ref) || o.userData.isModel || seen.has(m.ref)) return;
        let src = o;
        if (modelIds.has(m.ref)) {
          const mod = o.userData.model;
          let meshes = 0;
          if (mod) mod.traverse((q) => { if (q.isMesh) meshes++; });
          if (!meshes) { missing++; return; }
          src = mod;
        }
        seen.add(m.ref);
        const k = glassIds.has(m.ref) ? 1 : 0;
        src.updateWorldMatrix(true, true);
        src.traverse((q) => {
          if (!q.isMesh || !q.geometry || !q.geometry.attributes.position) return;
          const M = toHome.clone().multiply(q.matrixWorld);
          const p = q.geometry.attributes.position;
          const idx = q.geometry.index;
          const n = idx ? idx.count : p.count;
          const v = new THREE.Vector3();
          for (let i = 0; i < n; i++) {
            v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(M);
            pos.push(v.x, v.y, v.z);
            if (i % 3 === 2) kind.push(k);
          }
        });
      });
      bvh = pos.length ? Wiring.rayBvh.build(pos) : null;
      triKind = Uint8Array.from(kind);
      return missing;
    }

    // The sun towards which the light comes (assembly frame), or null at night.
    function sunNow() {
      const env = Wiring.siteEnv;
      if (!env || !Wiring.renderWeather || !Wiring.scenery) return null;
      const look = Wiring.renderWeather.look(env.get ? env.get() : env, Wiring.scenery);
      return look && look.sun ? look.sun : null;
    }

    const trace = (sd) => traceRays(L, bvh, triKind, sd);

    function clearDraw() {
      [lines, dots].forEach((o) => { if (o) { group.remove(o); o.geometry.dispose(); o.material.dispose(); } });
      lines = null;
      dots = null;
    }
    function draw(res) {
      clearDraw();
      paths = res.out.map((p) => {
        const cum = [0];
        for (let k = 1; k < p.pts.length; k++) cum.push(cum[k - 1] + Math.hypot(...p.pts[k].map((v, i) => v - p.pts[k - 1][i])));
        return Object.assign(p, { cum, len: cum[cum.length - 1], phase: Math.random() });
      }).filter((p) => p.len > 1);
      const lp = [];
      const lc = [];
      paths.forEach((p) => {
        const f = p.faint ? 0.5 : 1;
        for (let k = 1; k < p.pts.length; k++) {
          lp.push(...p.pts[k - 1], ...p.pts[k]);
          const c = p.legs[k - 1].map((v) => v * f);
          lc.push(...c, ...c);
        }
      });
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
      lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }));
      lines.renderOrder = 5;
      group.add(lines);
      const n = paths.length * DOTS;
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      dg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      dots = new THREE.Points(dg, new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
      dots.renderOrder = 6;
      group.add(dots);
      moveDots(0);
    }
    function moveDots(time) {
      if (!dots) return;
      const pa = dots.geometry.attributes.position.array;
      const ca = dots.geometry.attributes.color.array;
      let w = 0;
      paths.forEach((p) => {
        for (let k = 0; k < DOTS; k++) {
          const u = ((time * SPEED) / p.len + p.phase + k / DOTS) % 1 * p.len;
          let s = 1;
          while (s < p.cum.length - 1 && p.cum[s] < u) s++;
          const a = p.pts[s - 1];
          const b = p.pts[s];
          const f = (u - p.cum[s - 1]) / Math.max(1e-6, p.cum[s] - p.cum[s - 1]);
          pa[3 * w] = a[0] + (b[0] - a[0]) * f;
          pa[3 * w + 1] = a[1] + (b[1] - a[1]) * f;
          pa[3 * w + 2] = a[2] + (b[2] - a[2]) * f;
          const c = p.legs[s - 1];
          ca[3 * w] = c[0];
          ca[3 * w + 1] = c[1];
          ca[3 * w + 2] = c[2];
          w++;
        }
      });
      dots.geometry.attributes.position.needsUpdate = true;
      dots.geometry.attributes.color.needsUpdate = true;
    }

    // The sun in the head's frame, the trace when it moved, the note.
    function update(force) {
      const a = headAngle();
      group.matrix.copy(frame).multiply(turnAbout(a));
      group.matrixWorldNeedsUpdate = true;
      const sun = sunNow();
      if (!sun || sun.elevation <= 0) {
        clearDraw();
        note.textContent = 'The sun is down at this hour: no rays.';
        lastKey = 'night';
        return;
      }
      const sv = new THREE.Vector3(sun.dir[0], sun.dir[1], sun.dir[2]).applyMatrix4(turnAbout(-a).setPosition(0, 0, 0));
      const s = [sv.x, sv.y, sv.z];
      const key = s.map((v) => v.toFixed(4)).join(',');
      if (!force && key === lastKey) return;
      lastKey = key;
      const res = trace(s);
      draw(res);
      const off = Math.acos(Math.max(-1, Math.min(1, dot3(s, L.pane.axis)))) / D2R;
      const lines2 = [`Sun ${sun.elevation.toFixed(1)} deg high at bearing ${sun.azimuth.toFixed(0)} deg, ${off.toFixed(1)} deg off the camera axis.`];
      if (res.behind) lines2.push('The sun is behind the window: no direct light reaches it.');
      else {
        const pc = (n) => Math.round((100 * n) / Math.max(1, res.total));
        lines2.push(`${pc(res.reach)} % of the direct light on the pane reaches the lens front, ${pc(res.focus)} % within ${L.danger || 5} deg of its axis (focused).`);
        lines2.push('The pane throws its reflection down onto the ground (blue), not up towards cockpits.');
      }
      if (off <= (L.danger || 5)) lines2.push(`DANGER: within ${L.danger || 5} deg of the axis the sun is focused into the lens and the camera.`);
      note.textContent = lines2.join(' ');
      sec.classList.toggle('c3d-light-danger', off <= (L.danger || 5));
    }

    function tick(now) {
      if (!t0) t0 = now;
      if (now - lastTrace > 250) {
        lastTrace = now;
        update(false);
      } else {
        group.matrix.copy(frame).multiply(turnAbout(headAngle()));
        group.matrixWorldNeedsUpdate = true;
      }
      moveDots((now - t0) / 1000);
      stage.requestRender();
      raf = requestAnimationFrame(tick);
    }

    function setOn(v) {
      on = v;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      group.visible = on;
      if (on) {
        const missing = build();
        update(true);
        if (missing) note.textContent += ` (${missing} part${missing > 1 ? 's' : ''} still loading: switch again once the models are in.)`;
        if (!reduced && !raf) { t0 = 0; raf = requestAnimationFrame(tick); }
      } else {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        clearDraw();
        bvh = null;
        note.textContent = '';
      }
      stage.requestRender();
    }

    btn.addEventListener('click', () => setOn(!on));
    if (panIn) {
      panIn.addEventListener('input', () => {
        const deg = Number(panIn.value);
        if (panOut) panOut.textContent = `${deg > 0 ? '+' : ''}${deg} deg`;
        turnHead(deg);
        if (on) update(true);
      });
    }
    if (Wiring.siteEnv && Wiring.siteEnv.onChange) Wiring.siteEnv.onChange(() => { if (on) update(true); });
    return { setOn, update };
  }

  return { attach, traceRays };
})();
