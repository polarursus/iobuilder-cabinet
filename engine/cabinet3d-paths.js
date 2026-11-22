window.Wiring = window.Wiring || {};

// Connections in space for the 3D view: while a wire stub is pointed at, tapped or kept, its
// conductor is drawn from this end through the wire ducts to its other end, as one tube bent at
// its corners (cabinet3d-route.js conductor), in the wire colour, and the other end gets a
// sleeve; the drawings show over everything
// (cabinet3d-view.js). A device or terminal block shows the routes of all conductors that
// start in it, with a label at each far end. A far end outside the enclosure is reached through
// the cable slot in the back wall. Clicked conductors stay drawn (toggle) until clicked again
// or cleared, beside the pointed one; they carry no labels in the view but are listed through
// stage.onKeptChange(list) with their ends and length.
Wiring.cabinet3dPaths = (function () {
  'use strict';

  const SLEEVE = 0xc95817;
  const PE_COLOUR = '#7fae2a';
  // A stub belongs to a device or block when it starts inside its box grown by this margin.
  const MARGIN = 1;

  const devOf = (ref) => String(ref || '').split('.')[0];

  function terminalName(ref) {
    if (!ref) return '';
    const dev = ((Wiring.data && Wiring.data.devices) || []).find((d) => d.id === devOf(ref));
    const pinId = String(ref).slice(String(ref).indexOf('.') + 1);
    const pin = dev && dev.pins.find((p) => p.id === pinId);
    return `-${devOf(ref)}:${pin ? pin.term || pin.label || pin.id : pinId}`;
  }

  function attach(stage, model) {
    const net = Wiring.cabinet3dRoute.network(model);
    const group = new THREE.Group();
    group.userData.section = 'wires';
    group.userData.selection = true;
    stage.sections.wires.add(group);
    const stubs = stage.wireStubs || [];
    const byId = new Map();
    stubs.forEach((m) => {
      const id = m.userData.meta.id;
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push(m);
    });
    const placed = new Set(model.items.filter((it) => it.meta && it.meta.kind !== 'clearance').map((it) => it.ref).filter(Boolean));
    const materials = new Map();
    // Drawing targets: the pointed one, and one per kept conductor id.
    const hover = { group, labels: [] };
    const kept = new Map();

    function material(colour) {
      if (!materials.has(colour)) {
        const c = new THREE.Color(colour);
        materials.set(colour, new THREE.MeshLambertMaterial({ color: c, emissive: c.clone().multiplyScalar(0.35) }));
      }
      return materials.get(colour);
    }
    const sleeveMaterial = new THREE.MeshBasicMaterial({ color: SLEEVE, transparent: true, opacity: 0.45, depthWrite: false });

    // The stub at the other end of a conductor: the same conductor id, or for a core of a
    // factory cable the end of the cable at the far device.
    function partner(mesh) {
      const meta = mesh.userData.meta;
      const own = (byId.get(meta.id) || []).find((m) => m !== mesh && m.userData.meta.end !== meta.end);
      if (own) return own;
      if (meta.type === 'bundle core' && meta.cableId) {
        return (byId.get(meta.cableId) || []).find((m) => devOf(m.userData.meta.end) === devOf(meta.other)) || null;
      }
      return null;
    }

    function noRaycast(obj) {
      obj.raycast = () => {};
      return obj;
    }

    function segment(a, b, radius, mat) {
      const va = new THREE.Vector3().fromArray(a);
      const vb = new THREE.Vector3().fromArray(b);
      const len = va.distanceTo(vb);
      if (len < 0.01) return null;
      const mesh = noRaycast(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
      mesh.position.copy(va).add(vb).multiplyScalar(0.5);
      return mesh;
    }

    // One tube along the pieces of a conductor, sampled about every 2 mm.
    function tube(pieces, radius, mat) {
      const path = new THREE.CurvePath();
      const v = (p) => new THREE.Vector3().fromArray(p);
      pieces.forEach((p) => path.add(p.curve
        ? new THREE.QuadraticBezierCurve3(v(p.curve[0]), v(p.curve[1]), v(p.curve[2]))
        : new THREE.LineCurve3(v(p.line[0]), v(p.line[1]))));
      const length = Wiring.cabinet3dRoute.piecesLength(pieces);
      if (length < 0.01) return null;
      const steps = Math.min(800, Math.max(4, Math.ceil(length / 2)));
      return noRaycast(new THREE.Mesh(new THREE.TubeGeometry(path, steps, radius, 8, false), mat));
    }

    function sleeve(mesh, into) {
      const meta = mesh.userData.meta;
      const r = Wiring.cabinet3dWires.stubRadius(meta) * 2.2;
      const s = segment(meta.at, meta.tip, r, sleeveMaterial);
      if (s) into.group.add(s);
    }

    function label(text, at, cls, into) {
      const el = document.createElement('div');
      el.className = `lbl lbl-path${cls ? ` ${cls}` : ''}`;
      const span = document.createElement('span');
      span.textContent = text;
      el.appendChild(span);
      const obj = new THREE.CSS2DObject(el);
      obj.position.fromArray(at);
      into.group.add(obj);
      into.labels.push(obj);
    }

    // The route of a conductor from the stub mesh: its partner stub, the pieces through the
    // ducts, and farAt, the point where it ends: the partner's tip, else the end of the route
    // (the cable slot for a far end outside the enclosure), else this stub's tip.
    function route(mesh) {
      const meta = mesh.userData.meta;
      const other = partner(mesh);
      const outside = !other && !placed.has(devOf(meta.other));
      const leavesWall = outside && meta.dir && meta.at && isOutward(meta);
      const endOf = (m) => ({ at: m.at, tip: m.tip, ref: devOf(m.end), dir: m.dir, exit: m.exit, freeAir: m.freeAir, type: m.type, mm2: m.mm2 });
      const pieces = leavesWall ? [] : Wiring.cabinet3dRoute.conductor(net, Wiring.cabinet, endOf(meta), other ? endOf(other.userData.meta) : null, true).pieces;
      const last = pieces.length ? pieces[pieces.length - 1] : null;
      const farAt = other ? other.userData.meta.tip : last ? (last.line || last.curve)[last.line ? 1 : 2] : meta.tip;
      return { meta, other, outside, leavesWall, pieces, farAt };
    }

    // One conductor from the stub mesh into a drawing target. A single wire (full) keeps its
    // ends and length in into.info; a device showing its connections labels each far end.
    function draw(mesh, full, into) {
      const { meta, other, outside, leavesWall, pieces, farAt } = route(mesh);
      const radius = Math.max(1.2, Wiring.cabinet3dWires.stubRadius(meta) * 1.3);
      const colour = meta.color === 'GNYE' ? PE_COLOUR : meta.fill;
      const t = pieces.length ? tube(pieces, radius, material(colour)) : null;
      if (t) into.group.add(t);
      if (other) sleeve(other, into);
      const farName = terminalName(meta.other) + (outside ? ' (outside)' : '');
      if (full) {
        into.info = {
          id: meta.id, tag: meta.tag, from: terminalName(meta.end), to: farName,
          colour: `#${new THREE.Color(colour).getHexString()}`
        };
        into.meta = meta;
      } else if (!leavesWall) {
        label(`${meta.tag} -> ${farName}`, farAt, 'lbl-path-end', into);
      }
      return other;
    }

    // A stub that points out of the enclosure (the outer end of a wall item).
    function isOutward(meta) {
      const F = model.frame;
      const tip = meta.tip;
      return tip[0] < 0 || tip[0] > F.W || tip[1] > F.H || tip[2] < 0;
    }

    function empty(target) {
      target.labels = [];
      target.info = null;
      while (target.group.children.length) {
        const c = target.group.children[target.group.children.length - 1];
        target.group.remove(c);
        if (c.geometry) c.geometry.dispose();
      }
    }

    const clear = () => empty(hover);
    const layered = () => { if (stage.applyWireLayer) stage.applyWireLayer(); };

    // Stubs that start in the boxes of a target (its box objects, also when a STEP model is
    // shown in their place).
    function stubsIn(objects) {
      const boxes = objects.map((o) => new THREE.Box3().setFromObject(o).expandByScalar(MARGIN));
      return shownStubs().filter((m) => {
        const at = new THREE.Vector3().fromArray(m.userData.meta.at);
        return boxes.some((b) => b.containsPoint(at));
      });
    }

    const wiresOf = (target) => target.objects.filter((o) => o.userData.meta && o.userData.meta.kind === 'wire');
    const shownStubs = () => stubs.filter((m) => m.visible);

    function show(target) {
      clear();
      if (target && stage.sections.wires.visible) {
        const meta = target.meta || {};
        if (meta.kind === 'wire') {
          wiresOf(target).filter((m) => !kept.has(m.userData.meta.id)).forEach((m) => draw(m, true, hover));
        } else if (meta.ref && (meta.kind === 'device' || meta.kind === 'part') && !meta.jumper) {
          stubsIn(target.objects).forEach((m) => draw(m, false, hover));
        }
      }
      layered();
      stage.requestRender();
    }

    // The length is read at listing time: the lists may change it (cabinet3d-view.js setLengths).
    const listed = () => [...kept.values()].filter((into) => into.info).map((into) => Object.assign({}, into.info, {
      length: Number(into.meta.length) > 0 ? Math.round(into.meta.length * 100) / 100 : null
    }));
    const changed = () => { if (stage.onKeptChange) stage.onKeptChange(listed()); };

    function drop(id) {
      const had = kept.get(id);
      if (!had) return;
      empty(had);
      stage.sections.wires.remove(had.group);
      kept.delete(id);
    }

    function add(mesh) {
      const into = { group: new THREE.Group(), labels: [], info: null };
      into.group.userData.selection = true;
      stage.sections.wires.add(into.group);
      draw(mesh, true, into);
      kept.set(mesh.userData.meta.id, into);
    }

    function settle() {
      clear();
      layered();
      stage.requestRender();
      changed();
    }

    // Keeps the conductor of a clicked wire drawn, or drops it when it was kept; either end
    // stands for the whole conductor. Returns whether it is kept now.
    function toggle(target) {
      const mesh = target && wiresOf(target)[0];
      if (!mesh) return false;
      const id = mesh.userData.meta.id;
      const had = kept.has(id);
      if (had) drop(id);
      else add(mesh);
      settle();
      return !had;
    }

    // Keeps the conductors of the given stubs drawn, one per conductor id; returns the ids that
    // were not kept before (the wire finder releases those again).
    function keep(meshes) {
      const added = [];
      meshes.forEach((m) => {
        const id = m.userData.meta.id;
        if (kept.has(id)) return;
        add(m);
        added.push(id);
      });
      settle();
      return added;
    }

    // Drops kept conductors by id (the list of kept wires, the wire finder).
    function release(ids) {
      [].concat(ids).forEach(drop);
      stage.requestRender();
      changed();
    }

    function clearKept() {
      kept.forEach((into) => {
        empty(into);
        stage.sections.wires.remove(into.group);
      });
      kept.clear();
      stage.requestRender();
      changed();
    }

    // The cabling filter (cabinet3d-view.js) hides stubs: a kept conductor hides with them and
    // stays listed; the pointed drawing goes.
    stage.onScopeChange = () => {
      clear();
      kept.forEach((into, id) => {
        into.group.visible = (byId.get(id) || []).some((m) => m.visible);
      });
      stage.requestRender();
    };

    // CSS2DRenderer looks only at the label itself, so the labels follow the wire section here.
    stage.beforeRender.push(() => {
      const on = stage.sections.wires.visible;
      hover.labels.forEach((l) => { l.visible = on; });
      kept.forEach((into) => into.labels.forEach((l) => { l.visible = on; }));
    });

    return { show, clear, partner, toggle, keep, release, clearKept, relist: changed, keptCount: () => kept.size, farAt: (mesh) => route(mesh).farAt };
  }

  return { attach, terminalName };
})();
