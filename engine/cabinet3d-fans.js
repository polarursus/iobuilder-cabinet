window.Wiring = window.Wiring || {};

// Fans of the 3D view: the devices the project names in settings view3d.fans are drawn as axial
// fans (engine/fan-geom.js) in place of their boxes, and their blades turn while the air result
// shows Flow or Motion is on (still with prefers-reduced-motion). An entry:
//   { ref, blow: '+x' | '-x' | '+y' | '-y' | '+z' | '-z' (where the air goes, in the cabinet's 3D
//     frame: x across the width, y up, z towards the door), size, depth, blades (default: from the
//     box), at: 'outlet' | 'inlet' | 'centre' (where the fan sits along the box, default centre),
//     sleeve: true (the rest of the box along the axis drawn see-through), material (surface
//     preset of the frame and rotor, cabinet3d-materials.js; default plastic), link (the name of the
//     run's link that carries the fan's air in a flow result), m3h (the flow at the nominal speed,
//     default 40) }
// The box stays the picking proxy (hidden, userData.model points to the fan, as for a STEP
// model), so hover, the component list and the section caps keep working. Blade speed: nominal at
// m3h, else proportional to the link's flow in the run the result shows (reversed when it runs
// backwards). Nothing is allocated per frame.
Wiring.cabinet3dFans = (function () {
  'use strict';

  const AXES = { x: 0, y: 1, z: 2 };
  const NOMINAL_TURNS = 0.7;
  const MAX_TURNS = 2;
  const DEFAULT_M3H = 40;
  const ROTOR_SHADE = 0.45;
  // Rotor of a fan in a named surface: a little darker and glossier than the frame.
  const ROTOR_SHADE_PBR = 0.8;

  const materials = new Map();
  function lambert(colour, alpha) {
    const key = `${colour.getHexString()}|${alpha || 1}`;
    if (!materials.has(key)) {
      const see = alpha !== undefined && alpha < 1;
      materials.set(key, new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide, transparent: see, opacity: see ? alpha : 1, depthWrite: !see }));
    }
    return materials.get(key);
  }
  let edgeMat = null;
  const edges = () => edgeMat || (edgeMat = new THREE.LineBasicMaterial({ color: 0x374250, transparent: true, opacity: 0.55 }));

  function parseBlow(text) {
    const m = /^([+-]?)([xyz])$/.exec(String(text || '+y').trim());
    const v = new THREE.Vector3();
    if (!m) return v.set(0, 1, 0);
    v.setComponent(AXES[m[2]], m[1] === '-' ? -1 : 1);
    return v;
  }

  // The visible device boxes of a ref (not its standoffs, clearances or STEP containers).
  function boxesOf(stage, ref) {
    const list = [];
    Object.values(stage.sections).forEach((section) => section.traverse((o) => {
      const m = o.userData.meta;
      if (!m || m.ref !== ref || m.ghost || o.userData.isModel || !o.isMesh) return;
      if (m.kind === 'device' || m.kind === 'entry') list.push(o);
    }));
    return list;
  }

  // The fan of one entry, fitted into the world box of its device; returns { group, rotor }.
  function makeFan(entry, box, fill, round) {
    const blow = parseBlow(entry.blow);
    const axis = [0, 1, 2].find((k) => blow.getComponent(k) !== 0);
    const size = box.getSize(new THREE.Vector3());
    const across = [0, 1, 2].filter((k) => k !== axis).map((k) => size.getComponent(k));
    const fanSize = entry.size || Math.min(...across);
    const depth = Math.min(entry.depth || size.getComponent(axis), size.getComponent(axis));
    const geo = Wiring.fanGeom.build({ size: fanSize, depth, blades: entry.blades, holes: entry.holes });
    const base = new THREE.Color(entry.colour || fill || '#c6e3ee');
    const M = Wiring.cabinet3dMaterials;
    const key = M ? M.keyFor(entry.ref, 'fan', entry.material) : null;
    const frameMat = M ? M.material(key, base) : lambert(base);
    const rotorMat = M ? M.material(key, base, { shade: ROTOR_SHADE_PBR, roughness: 0.35 }) : lambert(base.clone().multiplyScalar(ROTOR_SHADE));
    const group = new THREE.Group();
    const add = (parent, g, mat, withEdges) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.raycast = () => {};
      if (withEdges) {
        const lines = new THREE.LineSegments(new THREE.EdgesGeometry(g, 35), edges());
        lines.raycast = () => {};
        mesh.add(lines);
      }
      parent.add(mesh);
      return mesh;
    };
    geo.frame.forEach((g, i) => add(group, g, frameMat, i < 2));
    geo.stator.forEach((g) => add(group, g, frameMat, false));
    const rotor = new THREE.Group();
    geo.rotor.forEach((g) => add(rotor, g, rotorMat, false));
    for (let i = 0; i < geo.blades; i++) add(rotor, geo.blade, rotorMat, false).rotation.y = (i * 2 * Math.PI) / geo.blades;
    group.add(rotor);
    // Along the axis: the outlet face on the box face the air leaves by, the inlet face on the
    // other one, or the middle.
    const sign = blow.getComponent(axis);
    const lo = box.min.getComponent(axis);
    const hi = box.max.getComponent(axis);
    const exitFace = sign > 0 ? hi : lo;
    const entryFace = sign > 0 ? lo : hi;
    let at = (lo + hi) / 2;
    if (entry.at === 'outlet') at = exitFace - (sign * depth) / 2;
    else if (entry.at === 'inlet') at = entryFace + (sign * depth) / 2;
    const centre = box.getCenter(new THREE.Vector3());
    centre.setComponent(axis, at);
    // The rest of the box along the axis: a see-through sleeve of the box section.
    if (entry.sleeve) {
      const fanLo = at - depth / 2;
      const fanHi = at + depth / 2;
      const rest = fanLo - lo > hi - fanHi ? [lo, fanLo] : [fanHi, hi];
      const len = rest[1] - rest[0];
      if (len > 1) {
        const half = Math.min(...across) / 2;
        const r = round ? half : half * Math.SQRT2;
        const g = new THREE.CylinderGeometry(r, r, len, round ? 40 : 4, 1, true);
        if (!round) g.rotateY(Math.PI / 4);
        g.userData.open = true;
        const sleeve = new THREE.Mesh(g, M ? M.material('plastic', base, { opacity: 0.28 }) : lambert(base, 0.28));
        sleeve.raycast = () => {};
        sleeve.position.y = sign * ((rest[0] + rest[1]) / 2 - at);
        group.add(sleeve);
      }
    }
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), blow);
    group.position.copy(centre);
    return { group, rotor };
  }

  function attach(stage, container) {
    const list = Wiring.settings ? Wiring.settings.get('view3d.fans', []) : [];
    if (!Array.isArray(list) || !list.length || !Wiring.fanGeom) return null;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fans = [];
    list.forEach((entry) => {
      const boxes = boxesOf(stage, entry.ref);
      if (!boxes.length) return;
      const src = boxes[0];
      src.updateWorldMatrix(true, false);
      const world = new THREE.Box3().setFromObject(src);
      // The fan stands in the box's parent, whose frame is the world frame of the layout.
      const parentInv = src.parent.matrixWorld.clone().invert();
      const local = world.clone().applyMatrix4(parentInv);
      const meta = src.userData.meta;
      const round = src.geometry && src.geometry.type === 'CylinderGeometry';
      const fan = makeFan(entry, local, meta && meta.fill, round);
      fan.group.userData.fanOf = entry.ref;
      src.parent.add(fan.group);
      boxes.forEach((b) => {
        b.visible = false;
        b.userData.model = fan.group;
      });
      fans.push({ ref: entry.ref, link: entry.link || null, m3h: entry.m3h || DEFAULT_M3H, rotor: fan.rotor, omega: 0 });
    });
    if (!fans.length) return null;

    let motion = false;
    let flowOn = false;
    let flows = null;
    let raf = 0;
    let last = 0;
    const TWO_PI = 2 * Math.PI;

    // Turns per second of each fan: nominal, or by the link flow of the run the result shows.
    function setSpeeds() {
      for (let i = 0; i < fans.length; i++) {
        const f = fans[i];
        const q = flows && f.link && typeof flows[f.link] === 'number' ? flows[f.link] : f.m3h;
        const turns = Math.max(-MAX_TURNS, Math.min(MAX_TURNS, (NOMINAL_TURNS * q) / f.m3h));
        f.omega = turns * TWO_PI;
      }
    }

    function tick(now) {
      raf = requestAnimationFrame(tick);
      if (stage.paused) {
        last = 0;
        return;
      }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      for (let i = 0; i < fans.length; i++) {
        const r = fans[i].rotor;
        r.rotation.y = (r.rotation.y + fans[i].omega * dt) % TWO_PI;
      }
      stage.requestRender();
    }

    function update() {
      const run = (motion || flowOn) && !reduced;
      if (run && !raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      } else if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }

    // Flow of the result: the toolbar's Air result and Flow buttons and its run picker
    // (cabinet3d-sim.js); the link flows come from the run's summary, already loaded by the result.
    const simBox = container && container.querySelector('[data-sim-group]');
    const pressed = (sel) => {
      const b = simBox && simBox.querySelector(sel);
      return !!b && b.getAttribute('aria-pressed') === 'true';
    };
    let token = 0;
    function readSim() {
      const shown = pressed('[data-sim="toggle"]');
      flowOn = shown && pressed('[data-sim="flow"]');
      const R = Wiring.simResults;
      const select = simBox && simBox.querySelector('[data-sim="run"]');
      const mine = ++token;
      if (!shown || !R || !select || !select.value) {
        flows = null;
        setSpeeds();
        update();
        return;
      }
      R.loadIndex().then((index) => {
        const run = index && (index.runs || []).find((r) => r.id === select.value);
        return run ? R.loadRun(run) : null;
      }).then((res) => {
        if (mine !== token) return;
        const links = res && res.summary && res.summary.links;
        flows = links ? Object.fromEntries(links.filter((l) => typeof l.m3h === 'number').map((l) => [l.name, l.m3h])) : null;
        setSpeeds();
      }, () => {
        if (mine === token) flows = null;
      });
      setSpeeds();
      update();
    }
    if (simBox) {
      simBox.addEventListener('click', readSim);
      simBox.addEventListener('change', readSim);
    }
    setSpeeds();

    return {
      apply: (state) => {
        motion = !!state.motion;
        update();
      },
      running: () => !!raf,
      fans: () => fans.map((f) => ({ ref: f.ref, turnsPerSecond: f.omega / TWO_PI }))
    };
  }

  return { attach, parseBlow };
})();
