window.Wiring = window.Wiring || {};

// Air movement of a flow and heat result (Wiring.simResults field) in the 3D view: particles
// carried by the stored velocity field through the whole air volume, each a head and a short
// streak behind it, coloured by the air temperature. Only the kept side of the section plane is
// used. A particle starts again at an inlet of the run (the supply into the tower, the climate
// unit outlet, the box fans, the curtain slot) or at a random air cell when it stalls, leaves
// the air, crosses the plane or grows old. With prefers-reduced-motion a still view of
// streamlines from the same kind of start points is drawn instead. Buffers are made once per
// field; nothing is allocated per frame.
Wiring.cabinet3dSimFlow = (function () {
  'use strict';

  const COUNT = 3000;
  const LINES = 360;
  const TIME_SCALE = 0.5;
  const MAX_AGE = 8;
  const STALL_SPEED = 0.02;
  const STALL_TIME = 1.2;
  const INLET_SHARE = 0.5;
  // sRGB byte to linear, for the vertex colours (the view encodes its output to sRGB).
  const LINEAR = new Float32Array(256).map((_, i) => {
    const c = i / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });

  function create(stage, opts) {
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const colourAt = opts.colourAt;
    let field = null;
    let range = null;
    let plane = null;
    let group = null;
    let raf = 0;
    let last = 0;
    let inletCells = null;
    let inletWeights = null;
    // Per particle: position (mm, site frame), age and stalled time (s).
    const pos = new Float32Array(COUNT * 3);
    const age = new Float32Array(COUNT);
    const still = new Float32Array(COUNT);
    let heads = null;
    let streaks = null;
    const v = [0, 0, 0];
    const p = [0, 0, 0];

    const kept = (x, y, z) => {
      if (!plane || !plane.cut) return true;
      const q = plane.axis === 0 ? x : plane.axis === 1 ? y : z;
      return plane.keep * (q - plane.at) >= 0;
    };

    // Inlets by their flow, but every one with at least a tenth of the largest, so the tower
    // supply shows beside the climate unit.
    function prepareInlets() {
      const list = field.inlets.filter((i) => i.cells && i.cells.length);
      const top = Math.max(1, ...list.map((i) => i.m3h));
      inletCells = list.map((i) => i.cells);
      const w = list.map((i) => Math.max(i.m3h, 0.1 * top));
      const sum = w.reduce((a, b) => a + b, 0);
      let acc = 0;
      inletWeights = w.map((x) => (acc += x / sum));
    }

    function jitter(c, out) {
      field.centre(c, out);
      const h = field.cellMm;
      out[0] += (Math.random() - 0.5) * h;
      out[1] += (Math.random() - 0.5) * h;
      out[2] += (Math.random() - 0.5) * h;
      return out;
    }

    // A start point on the kept side: an inlet cell, else a random air cell.
    function start(out) {
      for (let tries = 0; tries < 40; tries++) {
        let c;
        if (inletCells.length && Math.random() < INLET_SHARE) {
          const r = Math.random();
          let k = 0;
          while (k < inletWeights.length - 1 && r > inletWeights[k]) k++;
          const cells = inletCells[k];
          c = cells[Math.floor(Math.random() * cells.length)];
        } else {
          c = field.air[Math.floor(Math.random() * field.air.length)];
        }
        jitter(c, out);
        if (kept(out[0], out[1], out[2])) return true;
      }
      return false;
    }

    function respawn(i) {
      if (!start(p)) {
        p[0] = p[1] = p[2] = NaN;
      }
      pos[3 * i] = p[0];
      pos[3 * i + 1] = p[1];
      pos[3 * i + 2] = p[2];
      age[i] = Math.random() * MAX_AGE * 0.5;
      still[i] = 0;
    }

    function clear() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (!group) return;
      stage.scene.remove(group);
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      group = null;
      heads = null;
      streaks = null;
    }

    function setColour(arr, at, t, f) {
      const c = colourAt((t - range.lo) / (range.hi - range.lo));
      arr[at] = LINEAR[c[0]] * f;
      arr[at + 1] = LINEAR[c[1]] * f;
      arr[at + 2] = LINEAR[c[2]] * f;
    }

    // One step of the particles: move by the field velocity in sub-steps of at most half a
    // cell, then write the head and its streak (back along the velocity, at most 4 cells).
    function step(dt) {
      const h = field.cellMm;
      const hp = heads.geometry.attributes.position.array;
      const hc = heads.geometry.attributes.color.array;
      const sp = streaks.geometry.attributes.position.array;
      const sc = streaks.geometry.attributes.color.array;
      for (let i = 0; i < COUNT; i++) {
        let x = pos[3 * i];
        let y = pos[3 * i + 1];
        let z = pos[3 * i + 2];
        let c = Number.isNaN(x) ? -1 : field.cellOf(x, y, z);
        if (c < 0 || !field.isAir(c) || age[i] > MAX_AGE || still[i] > STALL_TIME || !kept(x, y, z)) {
          respawn(i);
          x = pos[3 * i];
          y = pos[3 * i + 1];
          z = pos[3 * i + 2];
          c = Number.isNaN(x) ? -1 : field.cellOf(x, y, z);
        }
        if (c < 0 || !field.isAir(c)) {
          hp[3 * i] = hp[3 * i + 1] = hp[3 * i + 2] = 0;
          sp.fill(0, 6 * i, 6 * i + 6);
          continue;
        }
        field.vel(c, v);
        const speed = Math.hypot(v[0], v[1], v[2]);
        const travel = speed * 1000 * dt * TIME_SCALE;
        const n = Math.min(6, Math.max(1, Math.ceil(travel / (0.5 * h))));
        for (let s = 0; s < n; s++) {
          const f = (1000 * dt * TIME_SCALE) / n;
          x += v[0] * f;
          y += v[1] * f;
          z += v[2] * f;
          const cn = field.cellOf(x, y, z);
          if (cn < 0 || !field.isAir(cn)) break;
          c = cn;
          field.vel(c, v);
        }
        pos[3 * i] = x;
        pos[3 * i + 1] = y;
        pos[3 * i + 2] = z;
        age[i] += dt;
        still[i] = speed < STALL_SPEED ? still[i] + dt : 0;
        const t = field.T(c);
        hp[3 * i] = x;
        hp[3 * i + 1] = y;
        hp[3 * i + 2] = z;
        setColour(hc, 3 * i, t, 1);
        const len = Math.min(4 * h, 1.5 * h + speed * 1000 * 0.04 * TIME_SCALE);
        const k = speed > 1e-6 ? len / speed : 0;
        sp[6 * i] = x - v[0] * k;
        sp[6 * i + 1] = y - v[1] * k;
        sp[6 * i + 2] = z - v[2] * k;
        sp[6 * i + 3] = x;
        sp[6 * i + 4] = y;
        sp[6 * i + 5] = z;
        setColour(sc, 6 * i, t, 0.35);
        setColour(sc, 6 * i + 3, t, 1);
      }
      heads.geometry.attributes.position.needsUpdate = true;
      heads.geometry.attributes.color.needsUpdate = true;
      streaks.geometry.attributes.position.needsUpdate = true;
      streaks.geometry.attributes.color.needsUpdate = true;
    }

    function tick(now) {
      raf = requestAnimationFrame(tick);
      if (stage.paused || !group) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      step(dt);
      stage.requestRender();
    }

    // Still view: streamlines from start points, both ways along the velocity, up to 300
    // half-cell steps each way, coloured by the temperature along them.
    function streamlines() {
      const h = field.cellMm;
      const pts = [];
      const cols = [];
      const q = [0, 0, 0];
      const col = [0, 0, 0];
      for (let l = 0; l < LINES; l++) {
        if (!start(p)) continue;
        [1, -1].forEach((dirSign) => {
          q[0] = p[0];
          q[1] = p[1];
          q[2] = p[2];
          let c = field.cellOf(q[0], q[1], q[2]);
          for (let s = 0; s < 300 && c >= 0 && field.isAir(c) && kept(q[0], q[1], q[2]); s++) {
            field.vel(c, v);
            const speed = Math.hypot(v[0], v[1], v[2]);
            if (speed < STALL_SPEED) break;
            const f = (dirSign * 0.5 * h) / speed;
            const t = field.T(c);
            pts.push(q[0], q[1], q[2]);
            setColour(col, 0, t, 1);
            cols.push(col[0], col[1], col[2]);
            q[0] += v[0] * f;
            q[1] += v[1] * f;
            q[2] += v[2] * f;
            pts.push(q[0], q[1], q[2]);
            cols.push(col[0], col[1], col[2]);
            c = field.cellOf(q[0], q[1], q[2]);
          }
        });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, toneMapped: false }));
      lines.raycast = () => {};
      return lines;
    }

    // Shows the air movement of a field (null: off). frame: the site to assembly matrix;
    // pl: { axis, at, keep, cut } in the site frame.
    function show(f, r, pl, frame) {
      clear();
      field = f;
      range = r;
      plane = pl;
      if (!field) {
        stage.requestRender();
        return;
      }
      prepareInlets();
      group = new THREE.Group();
      group.name = 'sim-flow';
      group.renderOrder = 4;
      if (reduced) {
        group.add(streamlines());
      } else {
        const hg = new THREE.BufferGeometry();
        hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
        hg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
        heads = new THREE.Points(hg, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, toneMapped: false }));
        // drawn as sprites on the WebGPU renderer, whose points are one pixel (cabinet3d-webgpu-marked.js)
        heads.material.userData.gpu = { kind: 'px-points' };
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 6), 3));
        sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(COUNT * 6), 3));
        streaks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, toneMapped: false }));
        [heads, streaks].forEach((o) => { o.raycast = () => {}; o.frustumCulled = false; group.add(o); });
        for (let i = 0; i < COUNT; i++) respawn(i);
        last = 0;
        raf = requestAnimationFrame(tick);
      }
      group.applyMatrix4(frame);
      stage.scene.add(group);
      stage.requestRender();
    }

    // A new section plane: the particles on the cut side start again; the still view is redrawn.
    function setPlane(pl, frame) {
      if (!field) return;
      if (reduced) show(field, range, pl, frame);
      else plane = pl;
    }

    return { show, setPlane, hide: () => show(null), reduced };
  }

  return { create };
})();
