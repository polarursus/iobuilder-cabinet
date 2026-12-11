window.Wiring = window.Wiring || {};

// Switches the 3D view between bounding boxes and the manufacturers' STEP models (as .glb,
// see tools/step-to-glb.js and cabinet3d-models.js). Models load on the first switch to
// STEP; a box without a model stays visible in both modes. The view opens in the viewer's last
// choice for this project, else in the project's view3d.display setting (default boxes); only a
// click stores a choice.
Wiring.cabinet3dStep = (function () {
  'use strict';

  const INDEX = 'cad/models.json';
  const PREF_KEY = 'iobuilder-cabinet3d-display';
  const prefKey = () => `${PREF_KEY}:${(Wiring.project && Wiring.project.id) || 'default'}`;
  const projectDefault = () => (Wiring.settings && Wiring.settings.get('view3d.display', 'box') === 'step' ? 'step' : 'box');
  const PARALLEL = 4;
  const AXES = ['x', 'y', 'z'];

  function readPref() {
    try {
      const stored = localStorage.getItem(prefKey());
      return stored === 'step' || stored === 'box' ? stored : projectDefault();
    } catch (err) {
      return projectDefault();
    }
  }

  function writePref(mode) {
    try {
      localStorage.setItem(prefKey(), mode);
    } catch (err) {
      // Private windows may refuse storage; the choice then lasts for this page only.
    }
  }

  // axes[i] names the model axis that becomes world axis i. Returns { matrix, rows } or null
  // for a malformed or mirroring mapping.
  function rotation(axes) {
    const spec = axes || ['x', 'y', 'z'];
    const rows = spec.map((a) => {
      const m = /^(-?)([xyz])$/.exec(String(a));
      if (!m) return null;
      const r = [0, 0, 0];
      r[AXES.indexOf(m[2])] = m[1] ? -1 : 1;
      return r;
    });
    if (rows.some((r) => !r)) return null;
    const matrix = new THREE.Matrix4().set(
      rows[0][0], rows[0][1], rows[0][2], 0,
      rows[1][0], rows[1][1], rows[1][2], 0,
      rows[2][0], rows[2][1], rows[2][2], 0,
      0, 0, 0, 1
    );
    return matrix.determinant() > 0.5 ? { matrix, rows } : null;
  }

  // Models keep their source colour per mesh (userData.sourceHex); each placed instance takes the
  // surface of its part (cabinet3d-materials.js), drawn on both sides: converted STEP models hold
  // open shells and inside-out bodies whose far side would otherwise vanish.
  const materials = new Map();
  function fallback(hex) {
    if (!materials.has(hex)) materials.set(hex, new THREE.MeshLambertMaterial({ color: `#${hex}`, side: THREE.DoubleSide }));
    return materials.get(hex);
  }
  const M = () => Wiring.cabinet3dMaterials;
  const hexOf = (mat) => (M() ? M().sourceHex(mat) : (mat && mat.color ? mat.color.getHexString() : 'b8bcc4'));

  // A model that keeps its own materials (manifest own: a textured glTF such as an avatar)
  // keeps the loader's materials with their maps; the part's surface does not replace them.
  function prepare(scene, own) {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (own) {
        o.userData.ownMaterial = true;
        o.raycast = () => {};
        return;
      }
      o.userData.sourceHex = hexOf(o.material);
      o.material = fallback(o.userData.sourceHex);
      // Picking goes through the box the model replaces, which is far cheaper.
      o.raycast = () => {};
    });
    return scene;
  }

  function surface(holder, entry, meta) {
    if (!M()) return holder;
    holder.traverse((o) => {
      if (o.isMesh && o.userData.sourceHex) o.material = M().forModel(entry, meta, o.userData.sourceHex);
    });
    return holder;
  }

  // Boxes a manifest entry replaces, as groups that each get one model instance: all boxes
  // of a ref together, or every rail part of a type on its own.
  function targetsOf(stage, entry) {
    const list = [];
    Object.values(stage.sections).forEach((section) => section.traverse((o) => {
      const m = o.userData.meta;
      if (!m || m.ghost || m.kind === 'clearance' || o.userData.isModel) return;
      if (entry.part ? m.kind === 'part' && m.part === entry.part : m.ref === entry.ref) list.push(o);
    }));
    if (entry.part) return list.map((o) => [o]);
    return list.length ? [list] : [];
  }

  // A model converted in the frame of a site assembly stands where the assembly frame puts it
  // (entry.frame, column-major world matrix), whatever its box; opacity < 1 draws it see-through.
  function placeNative(entry, scene) {
    const holder = new THREE.Group();
    holder.add(scene.clone(true));
    holder.applyMatrix4(new THREE.Matrix4().fromArray(entry.frame));
    return holder;
  }

  function seeThrough(holder, opacity) {
    holder.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      Object.assign(o.material, { transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    });
    return holder;
  }

  // One model instance fitted to the union box of its targets; returned unattached.
  function place(entry, scene, targets) {
    if (entry.frame) {
      const holder = surface(placeNative(entry, scene), entry, null);
      return typeof entry.opacity === 'number' && entry.opacity < 1 ? seeThrough(holder, entry.opacity) : holder;
    }
    const rot = rotation(entry.axes);
    if (!rot) throw new Error(`${entry.ref ? `-${entry.ref}` : entry.part}: axes ${JSON.stringify(entry.axes)} are not a rotation`);
    const target = new THREE.Box3();
    targets.forEach((o) => target.union(new THREE.Box3().setFromObject(o)));
    const meta = targets[0].userData.meta;
    const mount = meta.mount;

    const inner = surface(scene.clone(true), entry, meta);
    inner.applyMatrix4(rot.matrix);
    const holder = new THREE.Group();
    holder.add(inner);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const size = box.getSize(new THREE.Vector3());
    const want = target.getSize(new THREE.Vector3());
    const centre = target.getCenter(new THREE.Vector3());
    const mid = box.getCenter(new THREE.Vector3());
    const scale = new THREE.Vector3(1, 1, 1);
    if (entry.fit === 'stretch') {
      AXES.forEach((a) => { if (size[a] > 1e-6) scale[a] = want[a] / size[a]; });
    }
    holder.scale.copy(scale);
    AXES.forEach((a) => {
      const row = rot.rows[AXES.indexOf(a)];
      const k = row.findIndex((v) => v !== 0);
      const anchor = entry.anchor && typeof entry.anchor[a] === 'number' ? entry.anchor[a] : null;
      // anchor: this model coordinate, not the middle of the model, lands on the box centre.
      holder.position[a] = centre[a] - (anchor === null ? mid[a] : row[k] * anchor) * scale[a];
    });
    if (mount && entry.fit !== 'stretch') {
      const a = mount.axis;
      const row = rot.rows[AXES.indexOf(a)];
      const k = row.findIndex((v) => v !== 0);
      if (typeof entry.plane === 'number') {
        // The rotation row maps the model axis onto the mounting normal, with its sign.
        holder.position[a] = mount.at - row[k] * entry.plane;
      } else if (a === 'z' && mount.dir > 0) {
        // Plate and rail parts stand on the plate or the rail top.
        holder.position[a] = mount.at - box.min[a];
      }
    }
    return holder;
  }

  // All models of one ref share a container next to its boxes; boxes point to it. place() works
  // in world coordinates, so the container undoes the world transform its parent has now (the
  // door group stands on its hinge line); it then follows the parent's later moves (the swing).
  // An explode holder (cabinet3d-explode.js) may be lifted while the models load: the container
  // undoes the frame under the holders, so it moves with the holder from its assembled place.
  function containerFor(targets) {
    const existing = targets[0].userData.model;
    if (existing) return existing;
    const group = new THREE.Group();
    group.userData.isModel = true;
    group.userData.meta = targets[0].userData.meta;
    group.userData.box = targets[0];
    group.visible = false;
    const parent = targets[0].parent;
    let base = parent;
    while (base.userData.explodeHolder && base.parent) base = base.parent;
    base.updateMatrixWorld(true);
    base.matrixWorld.clone().invert().decompose(group.position, group.quaternion, group.scale);
    parent.add(group);
    targets.forEach((o) => { o.userData.model = group; });
    return group;
  }

  function attach(stage, opts) {
    const options = opts || {};
    const manifest = Wiring.cabinetModels || [];
    const root = options.root;
    const buttons = [...root.querySelectorAll('[data-display]')];
    const status = root.querySelector('.c3d-display-status');
    let mode = 'box';
    let loading = null;
    const replaced = new Set();

    const say = (text) => { if (status) status.textContent = text; };

    function apply() {
      replaced.forEach((o) => {
        o.visible = mode === 'box';
        if (o.userData.model) o.userData.model.visible = mode === 'step';
      });
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.display === mode)));
      stage.requestRender();
      if (options.onChange) options.onChange(mode);
    }
    // the boxes and models shown again by this mode after other tools changed them (hidden parts)
    stage.displayApply = () => replaced.forEach((o) => {
      o.visible = mode === 'box';
      if (o.userData.model) o.userData.model.visible = mode === 'step';
    });

    async function load() {
      if (!window.THREE || !THREE.GLTFLoader) throw new Error('the glTF loader (vendor/three-0.187.0/examples/jsm/loaders/GLTFLoader.js) did not load');
      let index;
      try {
        const res = await fetch(INDEX, { cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        index = await res.json();
      } catch (err) {
        throw new Error(location.protocol === 'file:'
          ? 'STEP models need the local server: open the page through ./wiring.sh'
          : 'no converted models yet: run ./wiring.sh, it converts the STEP files in cad/');
      }
      const files = index.files || {};
      const loader = new THREE.GLTFLoader();
      const scenes = new Map();
      const wanted = [...new Set(manifest.map((e) => e.file))].filter((f) => files[f]);
      const missing = manifest.filter((e) => !files[e.file]).map((e) => (e.ref ? `-${e.ref}` : e.part));
      let done = 0;
      say(`Loading models 0 / ${wanted.length}`);
      const queue = wanted.slice();
      async function worker() {
        while (queue.length) {
          const file = queue.shift();
          const url = `cad/${file.split('/').map(encodeURIComponent).join('/')}?v=${encodeURIComponent(String(files[file].hash || '').slice(0, 12))}`;
          try {
            const gltf = await loader.loadAsync(url);
            scenes.set(file, prepare(gltf.scene, manifest.some((e) => e.file === file && e.own)));
          } catch (err) {
            missing.push(file);
          }
          done++;
          say(`Loading models ${done} / ${wanted.length}`);
        }
      }
      await Promise.all(Array.from({ length: Math.min(PARALLEL, wanted.length) }, worker));
      const failed = [];
      manifest.forEach((entry) => {
        const scene = scenes.get(entry.file);
        if (!scene) return;
        try {
          targetsOf(stage, entry).forEach((targets) => {
            containerFor(targets).add(place(entry, scene, targets));
            targets.forEach((o) => replaced.add(o));
          });
        } catch (err) {
          failed.push(err.message);
        }
      });
      const models = new Set([...replaced].map((o) => o.userData.model)).size;
      const kinds = new Set(manifest.filter((e) => scenes.has(e.file)).map((e) => e.file)).size;
      const notes = [];
      if (missing.length) notes.push(`missing: ${[...new Set(missing)].join(', ')}`);
      if (failed.length) notes.push(failed.join('; '));
      say(`${models} parts drawn from ${kinds} STEP models${notes.length ? ` · ${notes.join(' · ')}` : ''}; the rest stay boxes`);
    }

    function setMode(next) {
      mode = next === 'step' ? 'step' : 'box';
      if (mode === 'step' && !loading) {
        loading = load().catch((err) => {
          loading = null;
          say(`STEP models unavailable: ${err.message}`);
        }).then(apply);
      }
      apply();
    }

    buttons.forEach((b) => b.addEventListener('click', () => { setMode(b.dataset.display); writePref(mode); }));
    setMode(readPref());
    return { setMode };
  }

  return { attach, rotation };
})();
