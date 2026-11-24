window.Wiring = window.Wiring || {};

// Result of the flow simulation in the cabinet 3D view: one slice plane through the air,
// coloured by temperature, with arrows for the air movement in that plane; the heat sources
// tinted by the air around them; a colour legend. The toolbar group [data-cfd3d] switches it
// on, picks the plane (Front: at a depth, Side: across the width, Plan: at a height) and moves
// it. bind(stage, container) runs when the 3D view is built; the result comes from
// Wiring.cfdRun and is drawn again whenever a new one arrives.
Wiring.cfdOverlay = (function () {
  'use strict';

  const STOPS = [[0, [43, 108, 176]], [0.25, [95, 184, 214]], [0.5, [242, 227, 160]], [0.75, [240, 138, 75]], [1, [194, 48, 42]]];
  const AXIS_TEXT = ['from the left wall', 'above the floor', 'from the back wall'];
  const ARROW_COLOUR = 0x1d2733;
  const SLICE_OPACITY = 0.82;
  const BOX_OPACITY = 0.5;
  // Camera preset that looks straight at a plane of each axis.
  const VIEW_OF = ['side', 'iso', 'front'];

  let stage = null;
  let root = null;
  let enabled = false;
  let axis = 2;
  let pos = 0.5;
  let group = null;
  let drawn = null;
  let pendingView = false;

  function colourAt(t) {
    const x = Math.max(0, Math.min(1, t));
    for (let i = 1; i < STOPS.length; i++) {
      if (x <= STOPS[i][0]) {
        const [x0, c0] = STOPS[i - 1];
        const [x1, c1] = STOPS[i];
        const f = (x - x0) / (x1 - x0);
        return c0.map((v, k) => Math.round(v + (c1[k] - v) * f));
      }
    }
    return STOPS[STOPS.length - 1][1];
  }

  const css = (c) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

  function range(f) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let c = 0; c < f.T.length; c++) {
      const t = f.T[c];
      if (Number.isNaN(t)) continue;
      if (t < lo) lo = t;
      if (t > hi) hi = t;
    }
    if (!(hi > lo)) hi = lo + 1;
    return { lo, hi };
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

  function clear() {
    if (!group) return;
    stage.scene.remove(group);
    dispose(group);
    group = null;
  }

  // Cell index of the slice along the axis.
  function sliceIndex(f) {
    const n = [f.nx, f.ny, f.nz][axis];
    return Math.max(0, Math.min(n - 1, Math.floor(pos * n)));
  }

  function slicePlane(f, scale, index) {
    const n = [f.nx, f.ny, f.nz];
    const h = f.cellMm;
    const plane = [0, 1, 2].filter((a) => a !== axis);
    const A = n[plane[0]];
    const B = n[plane[1]];
    const data = new Uint8Array(A * B * 4);
    const ijk = [0, 0, 0];
    ijk[axis] = index;
    for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) {
      ijk[plane[0]] = a;
      ijk[plane[1]] = b;
      const c = ijk[0] + f.nx * (ijk[1] + f.ny * ijk[2]);
      const t = f.T[c];
      const o = 4 * (a + A * b);
      if (Number.isNaN(t)) continue;
      const rgb = colourAt((t - scale.lo) / (scale.hi - scale.lo));
      data[o] = rgb[0];
      data[o + 1] = rgb[1];
      data[o + 2] = rgb[2];
      data[o + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, A, B, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    const at = (index + 0.5) * h[axis];
    const size = n.map((v, a) => v * h[a]);
    const corner = (ua, ub) => {
      const p = [0, 0, 0];
      p[axis] = at;
      p[plane[0]] = ua * size[plane[0]];
      p[plane[1]] = ub * size[plane[1]];
      return p;
    };
    const pts = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...pts[0], ...pts[1], ...pts[2], ...pts[0], ...pts[2], ...pts[3]], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: SLICE_OPACITY, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    mesh.raycast = () => {};
    return { mesh, at };
  }

  // Arrows for the in-plane air velocity, about one every 15 mm, length by speed.
  function arrows(f, index) {
    const n = [f.nx, f.ny, f.nz];
    const h = f.cellMm;
    const plane = [0, 1, 2].filter((a) => a !== axis);
    const step = Math.max(1, Math.round(15 / Math.min(h[plane[0]], h[plane[1]])));
    const spacing = step * Math.min(h[plane[0]], h[plane[1]]);
    const ijk = [0, 0, 0];
    ijk[axis] = index;
    const picks = [];
    let vMax = 0;
    for (let b = Math.floor(step / 2); b < n[plane[1]]; b += step) for (let a = Math.floor(step / 2); a < n[plane[0]]; a += step) {
      ijk[plane[0]] = a;
      ijk[plane[1]] = b;
      const c = ijk[0] + f.nx * (ijk[1] + f.ny * ijk[2]);
      if (Number.isNaN(f.T[c])) continue;
      const va = f.vel[3 * c + plane[0]];
      const vb = f.vel[3 * c + plane[1]];
      const s = Math.hypot(va, vb);
      if (s > vMax) vMax = s;
      picks.push({ a, b, va, vb, s });
    }
    const pos3 = [];
    const at = (index + 0.5) * h[axis];
    picks.forEach((p) => {
      if (p.s < 0.02 * vMax || p.s < 1e-4) return;
      const len = spacing * 0.9 * Math.sqrt(p.s / vMax);
      const da = p.va / p.s;
      const db = p.vb / p.s;
      const ca = (p.a + 0.5) * h[plane[0]];
      const cb = (p.b + 0.5) * h[plane[1]];
      const pt = (ua, ub) => {
        const q = [0, 0, 0];
        q[axis] = at;
        q[plane[0]] = ua;
        q[plane[1]] = ub;
        return q;
      };
      const tail = [ca - (da * len) / 2, cb - (db * len) / 2];
      const tip = [ca + (da * len) / 2, cb + (db * len) / 2];
      const head = len * 0.35;
      const left = [tip[0] - head * (da * 0.87 - db * 0.5), tip[1] - head * (db * 0.87 + da * 0.5)];
      const right = [tip[0] - head * (da * 0.87 + db * 0.5), tip[1] - head * (db * 0.87 - da * 0.5)];
      pos3.push(...pt(...tail), ...pt(...tip), ...pt(...tip), ...pt(...left), ...pt(...tip), ...pt(...right));
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos3, 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: ARROW_COLOUR, transparent: true, opacity: 0.85 }));
    lines.raycast = () => {};
    return { lines, vMax };
  }

  // Heat sources as translucent boxes over their drawn boxes, coloured by the air around them.
  function sourceBoxes(res, scale) {
    const out = new THREE.Group();
    const wanted = new Map((res.summary.devices || []).map((d) => [d.id, d]));
    const boxes = new Map();
    Object.values(stage.sections).forEach((section) => section.traverse((o) => {
      const m = o.userData && o.userData.meta;
      if (!m || m.ghost || m.kind === 'clearance' || o.userData.isModel) return;
      const ref = m.kind === 'reserve' ? 'reserve' : m.ref;
      if (!wanted.has(ref) || !(o.isMesh || m.kind === 'reserve')) return;
      const b = new THREE.Box3().setFromObject(o);
      if (boxes.has(ref)) boxes.get(ref).union(b);
      else boxes.set(ref, b);
    }));
    boxes.forEach((b, ref) => {
      const d = wanted.get(ref);
      const size = b.getSize(new THREE.Vector3()).addScalar(1);
      const c = colourAt((d.air - scale.lo) / (scale.hi - scale.lo));
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255), transparent: true, opacity: BOX_OPACITY, depthWrite: false }));
      mesh.position.copy(b.getCenter(new THREE.Vector3()));
      mesh.raycast = () => {};
      out.add(mesh);
    });
    return out;
  }

  function legend(scale, info) {
    const box = root.querySelector('.c3d-cfd-legend');
    if (!box) return;
    if (!info) {
      box.hidden = true;
      return;
    }
    const stops = STOPS.map(([x, c]) => `${css(c)} ${Math.round(x * 100)}%`).join(', ');
    box.hidden = false;
    box.innerHTML = `<span class="c3d-cfd-scale" style="background: linear-gradient(to right, ${stops})"></span>
      <span class="c3d-cfd-ticks"><span>${scale.lo.toFixed(1)} °C</span><span>${((scale.lo + scale.hi) / 2).toFixed(1)}</span><span>${scale.hi.toFixed(1)} °C</span></span>
      <span class="c3d-cfd-info">${Wiring.ui.esc(info)}</span>`;
  }

  function controlsState() {
    const res = Wiring.cfdRun.state().result;
    const toggle = root.querySelector('[data-cfd3d="toggle"]');
    if (!toggle) return;
    toggle.disabled = !res;
    toggle.title = res ? 'Show the result of the flow simulation' : 'Run the flow simulation on the Thermal simulation page first';
    toggle.setAttribute('aria-pressed', String(enabled && !!res));
    root.querySelectorAll('[data-cfd3d-axis]').forEach((b) => {
      b.disabled = !res || !enabled;
      b.setAttribute('aria-pressed', String(Number(b.dataset.cfd3dAxis) === axis));
    });
    const range = root.querySelector('[data-cfd3d="pos"]');
    if (range) range.disabled = !res || !enabled;
  }

  function draw() {
    if (!stage || !root) return;
    controlsState();
    const res = Wiring.cfdRun.state().result;
    if (!enabled || !res || !res.fields) {
      clear();
      legend(null, null);
      drawn = null;
      stage.requestRender();
      return;
    }
    const f = res.fields;
    const index = sliceIndex(f);
    const key = `${res.id}:${axis}:${index}`;
    if (drawn === key && group) return;
    clear();
    const scale = range(f);
    group = new THREE.Group();
    group.name = 'cfd-overlay';
    group.renderOrder = 2;
    const sl = slicePlane(f, scale, index);
    const ar = arrows(f, index);
    group.add(sl.mesh, ar.lines, sourceBoxes(res, scale));
    stage.scene.add(group);
    drawn = key;
    legend(scale, `Plane ${Math.round(sl.at)} mm ${AXIS_TEXT[axis]}; arrows: air in the plane, up to ${ar.vMax.toFixed(2)} m/s; boxes: heat sources by the air around them`);
    stage.requestRender();
  }

  function onInput(e) {
    const el = e.target;
    if (el.dataset.cfd3d === 'pos') {
      pos = Number(el.value) / 1000;
      draw();
    }
  }

  function onClick(e) {
    const b = e.target.closest('[data-cfd3d], [data-cfd3d-axis]');
    if (!b || b.disabled) return;
    if (b.dataset.cfd3d === 'toggle') {
      enabled = !enabled;
      draw();
    } else if (b.dataset.cfd3dAxis !== undefined) {
      axis = Number(b.dataset.cfd3dAxis);
      Wiring.cabinet3dStage.setView(stage, VIEW_OF[axis]);
      draw();
    }
  }

  function bind(s, container) {
    stage = s;
    root = container;
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    Wiring.cfdRun.on((event) => {
      if (event === 'done' || event === 'cancelled' || event === 'error' || event === 'queued') draw();
    });
    if (pendingView) {
      pendingView = false;
      stage.initialView = VIEW_OF[axis];
    }
    draw();
  }

  // Turns the overlay on, for the button on the thermal page.
  function enable() {
    enabled = true;
    if (!stage) {
      pendingView = true;
      return;
    }
    stage.initialView = VIEW_OF[axis];
    Wiring.cabinet3dStage.setView(stage, VIEW_OF[axis]);
    draw();
  }

  return { bind, enable, colourAt };
})();
