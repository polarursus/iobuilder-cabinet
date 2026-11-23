window.Wiring = window.Wiring || {};

// Wire stubs for the 3D cabinet view: every wire and cable-core end is a short tube in the wire
// colour, and a ready-made cable without single cores is one thicker grey tube at each end.
// Ends on terminal blocks leave their clamp (cabinet.js clamps, entry geometry in
// cabinet3d-terminals.js); ends on devices with measured terminal openings leave those
// (cabinet3d-entries.js); other ends leave the top or bottom face of their device box, or the
// outer end of a wall item when they come from outside. Each stub carries a label with the
// wire and its far end, and its meta the conductor id and the stub start, tip and direction
// (cabinet3d-paths.js draws the conductor from there).
Wiring.cabinet3dWires = (function () {
  'use strict';

  const COLOURS = {
    BK: '#2a2d31', BN: '#7b4b22', BU: '#5aa9e6', RD: '#d1392d', GNYE: '#b5c934',
    GY: '#8a939c', WH: '#f2f2f2', VT: '#8a5bc7', OG: '#ef8a2c', YE: '#efc81a', GN: '#2f9a4a', OGBK: '#ef8a2c',
    CORE: '#9aa3ad'
  };
  // Bands along the stub of a two-colour conductor, repeating every BAND millimetres: the green
  // and yellow of protective earth, as on the 2D sheets, and a striped core as its base colour
  // with a band of its stripe colour.
  const BANDS = { GNYE: ['#1f8f39', '#e0bd12'], OGBK: ['#ef8a2c', '#ef8a2c', '#2a2d31'] };
  // Sheath of a ready-made cable, thin enough for stubs about 3 mm apart on a crowded face.
  const CABLE = { colour: '#5b6571', radius: 1.4 };
  const BAND = 4;
  // Straight end of a conductor out of its device (ferrule and marker sleeve) before it bends.
  const STUB = Wiring.settings.get('route.stub', 20);
  const MIN_STUB = 8;
  // A stub reaches at least this far out of the front of its box, also where the clamp sits
  // deep inside the box (fuse blocks).
  const MIN_OUT = 20;
  const LABEL_GAP = 1.5;
  // Labels show only from this screen scale (pixels per millimetre) up, where neighbouring
  // terminals 5.2 mm apart no longer stack their labels on top of each other.
  const LABEL_MIN_SCALE = 3.5;
  const FAR_LAYER = 31;
  const POSITIONS = { 2: ['top', 'bottom'], 4: ['top outer', 'top inner', 'bottom inner', 'bottom outer'] };

  const E = Wiring.cabinetEnds;
  const devOf = E.devOf;
  const pinOf = E.pinOf;
  const radiusOf = (mm2) => 0.6 + 0.25 * (Number(mm2) > 0 ? Number(mm2) : 0.5);
  const colourOf = (code) => COLOURS[code] || COLOURS.CORE;
  const lerp = (a, b, t) => a + (b - a) * t;
  const add = (p, d, s) => p.map((v, i) => v + d[i] * s);

  /* Layout: plain stub specs, independent of three.js */

  const stubRadius = (end) => (end.type === 'cable' ? CABLE.radius : radiusOf(end.mm2));

  function stubSpec(end, at, dir, length, where, label) {
    const fill = end.type === 'cable' ? CABLE.colour : colourOf(end.color);
    const tip = add(at, dir, length);
    return {
      at,
      dir,
      length,
      radius: stubRadius(end),
      colour: fill,
      banded: BANDS[end.color] ? end.color : '',
      label: Object.assign({ text: `${end.tag} -> ${end.other || '?'}`, at: add(tip, dir, LABEL_GAP) }, label),
      meta: {
        kind: 'wire', id: end.id, cableId: end.cableId, tag: end.tag, type: end.type, fn: end.fn, from: end.from, to: end.to, other: end.other, end: end.at, where,
        mm2: end.mm2, color: end.color, length: end.length, cable: end.cable, spec: end.spec, note: end.note, freeAir: !!end.freeAir, fill, at, tip, dir,
        exit: 0
      }
    };
  }

  function fallbackEntry(box, k, n) {
    const top = k < n / 2;
    const at = [(box.min[0] + box.max[0]) / 2, box.max[1] - ((k + 0.5) * (box.max[1] - box.min[1])) / n, box.max[2]];
    return { at, dir: [0, top ? 0.259 : -0.259, 0.966], top };
  }

  // A pin listed on several clamps takes one conductor per clamp; conductors beyond that share
  // the last clamp (twin ferrule).
  function terminalStubs(model, byPin, extras, stubs) {
    const T = Wiring.cabinet3dTerminals;
    const items = model.items.filter((item) => item.meta && item.meta.kind === 'part' && (item.clamps || []).length);
    const slots = E.assignClamps(items, byPin, extras, (it) => `${it.ref} ${it.meta.term || it.meta.part}`);
    slots.forEach(({ item, k, n, ends }) => {
      if (!ends.length) return;
      const entry = (T && T.clampEntry(item.meta.part, item.box, k)) || fallbackEntry(item.box, k, n);
      const position = (POSITIONS[n] || [])[k] || `clamp ${k + 1}`;
      const where = `-${item.ref} ${item.meta.term || item.meta.part}, ${position} clamp`;
      const exit = Math.max(0, (item.box.max[2] - entry.at[2]) / entry.dir[2]);
      const length = Math.max(STUB, exit + MIN_OUT);
      const side = n === 4 ? (k === 0 || k === 3 ? 'right' : 'left') : '';
      ends.forEach((end, i) => {
        const at = entry.at.slice();
        at[0] += (i - (ends.length - 1) / 2) * 2 * radiusOf(end.mm2);
        const s = stubSpec(end, at, entry.dir, length, where, { dir: entry.top ? 'up' : 'down', side });
        s.meta.exit = exit;
        stubs.push(s);
      });
    });
  }

  function union(boxes) {
    return {
      min: [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i]))),
      max: [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i])))
    };
  }

  // Distance along dir at which a ray from at enters box grown by r; Infinity if it misses.
  function entryDistance(at, dir, box, r) {
    let near = 0;
    let far = Infinity;
    for (let i = 0; i < 3; i++) {
      const lo = box.min[i] - r;
      const hi = box.max[i] + r;
      if (Math.abs(dir[i]) < 1e-9) {
        if (at[i] <= lo || at[i] >= hi) return Infinity;
      } else {
        const a = (lo - at[i]) / dir[i];
        const b = (hi - at[i]) / dir[i];
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
      }
    }
    return near < far ? near : Infinity;
  }

  // A device stub ends short of the next component in its way (ducts excepted), but keeps
  // MIN_STUB to stay visible.
  function clearLength(at, dir, r, solids) {
    const ahead = solids.map((box) => entryDistance(at, dir, box, r)).filter((t) => t > 0.5);
    return Math.max(MIN_STUB, Math.min(STUB, ...ahead.map((t) => t - 1)));
  }

  function clip(box, F) {
    const limit = [F.W, F.H, F.D];
    const min = box.min.map((v) => Math.max(v, 0));
    const max = box.max.map((v, i) => Math.min(v, limit[i]));
    return min.every((v, i) => max[i] - v > 0.5) ? { min, max } : null;
  }

  // Where the conductors of a device leave its box: 'up' takes the pins that leave the top face
  // (cabinetEnds.leavesTop), 'down' the others. line(t) runs across the face for t in 0..1. Only the part of the box
  // inside the enclosure counts, except for 'outer': the outer end of an item that reaches
  // through a wall, where conductors coming from outside the enclosure plug in.
  function deviceFaces(box, mount, F) {
    const inner = clip(box, F);
    const b = inner || box;
    const inset = (a) => Math.min(4, (b.max[a] - b.min[a]) / 4);
    const across = (a, t) => lerp(b.min[a], b.max[a], t);
    if (mount && mount.axis === 'y') {
      // Roof and top-wall items: all conductors leave the inner end, down into the enclosure,
      // in a front row (up) and a back row (down).
      const y = inner ? b.min[1] : mount.at;
      const zc = (b.min[2] + b.max[2]) / 2;
      const dz = (b.max[2] - b.min[2]) / 4;
      const faces = {
        up: { dir: [0, -1, 0], label: 'down', line: (t) => [across(0, t), y, zc + dz], face: 'inner end' },
        down: { dir: [0, -1, 0], label: 'down', line: (t) => [across(0, t), y, zc - dz], face: 'inner end' }
      };
      if (box.max[1] > F.H) faces.outer = { dir: [0, 1, 0], label: 'up', line: (t) => [across(0, t), box.max[1], zc], face: 'outer end' };
      return faces;
    }
    if (mount && mount.axis === 'x') {
      // Side-wall items: top and bottom faces next to the inner end, spread along the depth.
      const x = mount.dir > 0 ? b.min[0] + inset(0) : b.max[0] - inset(0);
      const faces = {
        up: { dir: [0, 1, 0], label: 'up', line: (t) => [x, b.max[1], across(2, t)], face: 'top' },
        down: { dir: [0, -1, 0], label: 'down', line: (t) => [x, b.min[1], across(2, t)], face: 'bottom' }
      };
      const outerX = mount.dir > 0 ? box.max[0] : box.min[0];
      if (mount.dir > 0 ? outerX > F.W : outerX < 0) {
        const yc = (b.min[1] + b.max[1]) / 2;
        faces.outer = { dir: [mount.dir, 0, 0], label: 'up', line: (t) => [outerX, yc, across(2, t)], face: 'outer end' };
      }
      return faces;
    }
    const z = b.max[2] - inset(2);
    return {
      up: { dir: [0, 1, 0], label: 'up', line: (t) => [across(0, t), b.max[1], z], face: 'top' },
      down: { dir: [0, -1, 0], label: 'down', line: (t) => [across(0, t), b.min[1], z], face: 'bottom' }
    };
  }

  // Ends on pins with a measured entry (cabinet3d-entries.js) start in the terminal opening of
  // the device and run out of its box, then on until the next component. Returns the ends
  // left for the box faces.
  function entryStubs(ref, ends, box, mount, others, pinName, stubs) {
    const Entries = Wiring.cabinet3dEntries;
    if (!Entries || !Entries.has(ref)) return ends;
    const count = new Map();
    return ends.filter((end) => {
      const pin = pinOf(end.at);
      const k = count.get(pin) || 0;
      count.set(pin, k + 1);
      const e = Entries.entry(ref, pin, k, box, mount);
      if (!e) return true;
      const r = stubRadius(end);
      const at = e.at.slice();
      // Conductors sharing an entry lie side by side across the stub.
      if (e.shared) at[e.dir[0] ? 2 : 0] += 2 * r * (k % 2 ? 1 : -1) * Math.ceil(k / 2);
      const length = e.exit + clearLength(add(at, e.dir, e.exit), e.dir, r, others);
      const s = stubSpec(end, at, e.dir, length, `-${ref} ${pinName(end)}, ${e.face}`, { dir: e.dir[1] < 0 ? 'down' : 'up', side: '' });
      s.meta.exit = e.exit;
      stubs.push(s);
      return false;
    });
  }

  function deviceStubs(model, data, byPin, stubs, missing) {
    const byDevice = new Map();
    byPin.forEach((ends, key) => {
      const ref = devOf(key);
      if (!byDevice.has(ref)) byDevice.set(ref, []);
      byDevice.get(ref).push(...ends);
    });
    const boxesOf = (ref) => model.items.filter((it) => it.ref === ref && it.meta && it.meta.kind !== 'clearance' && !it.meta.jumper);
    // A far end without a box lies outside the enclosure (motor, sensors, mains plug).
    const fromOutside = (end) => !boxesOf(devOf(end.other)).length;
    const solids = model.items.filter((it) => it.meta && (it.meta.kind === 'device' || it.meta.kind === 'part') && it.style !== 'ghost');
    byDevice.forEach((ends, ref) => {
      const items = boxesOf(ref);
      const dev = (data.devices || []).find((d) => d.id === ref);
      if (!items.length || !dev) {
        ends.forEach((end) => missing.push(Object.assign({ reason: dev ? 'device not in the 3D view' : 'unknown device' }, end)));
        return;
      }
      const pins = dev.pins.map((p) => p.id);
      const pinData = new Map(dev.pins.map((p) => [p.id, p]));
      const box = union(items.map((it) => it.box));
      const mount = items[0].meta.mount;
      const others = solids.filter((it) => it.ref !== ref).map((it) => it.box);
      const pinName = (end) => {
        const pin = pinData.get(pinOf(end.at));
        return pin ? pin.term || pin.label || pin.id : pinOf(end.at);
      };
      const sorted = entryStubs(ref, ends.slice().sort((a, b) => pins.indexOf(pinOf(a.at)) - pins.indexOf(pinOf(b.at))), box, mount, others, pinName, stubs);
      const faces = deviceFaces(box, mount, model.frame);
      // A pin that names its face keeps it also for a conductor from outside: that conductor
      // enters the enclosure elsewhere (the cable slot) and plugs in on the inner side.
      const sideOf = (end) => {
        const pin = pinData.get(pinOf(end.at));
        if (faces.outer && fromOutside(end) && !(pin && pin.face)) return 'outer';
        return E.leavesTop(pin) ? 'up' : 'down';
      };
      ['up', 'down', 'outer'].forEach((side) => {
        const list = sorted.filter((end) => sideOf(end) === side);
        const face = faces[side];
        list.forEach((end, i) => {
          const where = `-${ref} ${pinName(end)}, ${face.face}`;
          const at = face.line((i + 0.5) / list.length);
          const length = clearLength(at, face.dir, stubRadius(end), others);
          stubs.push(stubSpec(end, at, face.dir, length, where, { dir: face.label, side: '' }));
        });
      });
    });
  }

  function setLength(s, length) {
    s.length = length;
    s.meta.tip = add(s.at, s.dir, length);
    s.label.at = add(s.meta.tip, s.dir, LABEL_GAP);
  }

  // A stub that heads across a wire duct ends on its centre line, where the conductor turns
  // along or into the duct, but keeps MIN_STUB.
  function trimAtDucts(model, stubs) {
    const ducts = model.items.filter((it) => it.kind === 'duct').map((it) => {
      const b = it.box;
      const along = b.max[0] - b.min[0] >= b.max[1] - b.min[1] ? 0 : 1;
      const across = 1 - along;
      return { b, along, across, centre: (b.min[across] + b.max[across]) / 2 };
    });
    stubs.forEach((s) => ducts.forEach((d) => {
      const dir = s.dir[d.across] / Math.hypot(...s.dir);
      if (Math.abs(dir) < 0.5 || s.at[d.along] < d.b.min[d.along] || s.at[d.along] > d.b.max[d.along]) return;
      const t = (d.centre - s.at[d.across]) / (s.dir[d.across]);
      if (t > 0 && t < s.length) setLength(s, Math.max(MIN_STUB, t));
    }));
  }

  // Both stubs of a bridge between neighbouring terminals (cabinet3d-route.js isBridge), a single
  // wire or a short cable core chained from one terminal to the next, end BRIDGE_OUT after they
  // leave their device, where the bridge loops over.
  function shortenBridges(stubs) {
    const R = Wiring.cabinet3dRoute;
    if (!R || !R.isBridge) return;
    const byId = new Map();
    stubs.forEach((s) => {
      if (s.meta.type !== 'wire' && s.meta.type !== 'core') return;
      if (!byId.has(s.meta.id)) byId.set(s.meta.id, []);
      byId.get(s.meta.id).push(s);
    });
    byId.forEach((list) => {
      if (list.length !== 2 || !R.isBridge(list[0], list[1])) return;
      list.forEach((s) => setLength(s, Math.min(s.length, s.meta.exit + R.BRIDGE_OUT)));
    });
  }

  // Returns { stubs, missing, ends }: missing lists the ends that got no stub, with a reason. A
  // project without conductor routes (placement layout) gets no stubs, so no tool derives a route
  // or a length from it.
  function layout(model, data, extras) {
    const ends = E.collectEnds(data);
    const byPin = E.byPin(ends);
    const stubs = [];
    const missing = [];
    if (!Wiring.settings.hasRoutes()) return { stubs, missing, ends };
    terminalStubs(model, byPin, extras, stubs);
    deviceStubs(model, data, byPin, stubs, missing);
    trimAtDucts(model, stubs);
    shortenBridges(stubs);
    return { stubs, missing, ends };
  }

  /* three.js objects */

  const geometries = new Map();
  const materials = new Map();

  function bandedGeometry(radius, length, code) {
    const segments = Math.max(1, Math.round(length / BAND));
    const step = length / segments;
    const geo = new THREE.CylinderGeometry(radius, radius, length, 10, segments).toNonIndexed();
    const pos = geo.attributes.position;
    const bands = BANDS[code].map((hex) => new THREE.Color(hex));
    const colours = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 3) {
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const c = bands[Math.max(0, Math.min(segments - 1, Math.floor((y + length / 2) / step))) % bands.length];
      for (let j = 0; j < 3; j++) colours.set([c.r, c.g, c.b], (i + j) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    return geo;
  }

  function geometryFor(s) {
    const key = `${s.radius.toFixed(3)}|${s.length.toFixed(2)}|${s.banded}`;
    if (!geometries.has(key)) {
      geometries.set(key, s.banded ? bandedGeometry(s.radius, s.length, s.banded) : new THREE.CylinderGeometry(s.radius, s.radius, s.length, 10));
    }
    return geometries.get(key);
  }

  function materialFor(s) {
    const key = s.banded ? 'bands' : s.colour;
    if (!materials.has(key)) {
      materials.set(key, s.banded ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ color: s.colour }));
    }
    return materials.get(key);
  }

  function makeStub(s) {
    const mesh = new THREE.Mesh(geometryFor(s), materialFor(s));
    const dir = new THREE.Vector3().fromArray(s.dir).normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    mesh.position.fromArray(s.at).addScaledVector(dir, s.length / 2);
    mesh.userData.meta = s.meta;
    return mesh;
  }

  function makeLabel(s) {
    const el = document.createElement('div');
    el.className = `lbl lbl-wire lbl-wire-${s.label.dir}${s.label.side ? ` lbl-wire-${s.label.side}` : ''}`;
    const span = document.createElement('span');
    span.textContent = s.label.text;
    el.appendChild(span);
    const obj = new THREE.CSS2DObject(el);
    obj.position.fromArray(s.label.at);
    obj.userData.section = 'wires';
    return obj;
  }

  // visible belongs to the section and label toggles, so a far label leaves the camera's
  // layer instead: CSS2DRenderer then sets display: none and skips its transform.
  function hideFarLabels(stage, labels) {
    const height = stage.renderer.getSize(new THREE.Vector2()).y;
    const k = height / 2 / Math.tan(THREE.MathUtils.degToRad(stage.camera.fov / 2));
    const eye = stage.camera.position;
    labels.forEach((label) => {
      label.layers.set(k / Math.max(1, eye.distanceTo(label.position)) < LABEL_MIN_SCALE ? FAR_LAYER : 0);
    });
  }

  // meta.internal: both ends of the conductor are on the mounting plate (cabinet-scope.js).
  function markInternal(model, meshes) {
    const scope = Wiring.cabinetScope;
    const onPlate = scope.plateRefs(model);
    meshes.forEach((m) => {
      const meta = m.userData.meta;
      meta.internal = scope.isInternal(onPlate, meta.end, meta.other);
    });
  }

  // Adds the stubs and their labels to stage.sections.wires; labels join stage.labels so they
  // follow the section and the label toggle, and name their stub (userData.stub) so they hide
  // with it. stage.wireStubs lists the stub meshes.
  function populate(stage, model) {
    const result = layout(model, Wiring.data, (Wiring.bomDefaults || {}).extras || []);
    const group = stage.sections.wires;
    const labels = [];
    stage.wireStubs = [];
    result.stubs.forEach((s) => {
      const mesh = makeStub(s);
      group.add(mesh);
      stage.wireStubs.push(mesh);
      const label = makeLabel(s);
      label.userData.stub = mesh;
      group.add(label);
      stage.labels.push(label);
      labels.push(label);
    });
    markInternal(model, stage.wireStubs);
    if (stage.beforeRender) stage.beforeRender.push(() => hideFarLabels(stage, labels));
    return result;
  }

  return { layout, populate, collectEnds: E.collectEnds, stubRadius };
})();
