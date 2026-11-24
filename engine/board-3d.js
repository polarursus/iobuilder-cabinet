window.Wiring = window.Wiring || {};

// Rotatable 3D board (section-board.js): the board.glb that kicad-cli exports, in its own small
// three.js scene with orbit controls, fitted to the model; drawn on demand. Attachments (registry
// board "attachments") are further models mounted on the board, such as a computer stacked on
// standoffs: { id, title, model (GLB url), frame (column-major 4 x 4: model mm to the board frame
// in mm, x right, y up along the board, z up from its underside), cylinders: [{ a, b, r, colour }]
// in the board frame }; each shows or hides as one group (setVisible). outline is the manifest's
// page outline: the board frame maps to the kicad-cli GLB frame (metres, y up) by
// X = (x0 + x) / 1000, Y = z / 1000, Z = (y1 - y) / 1000.
Wiring.board3d = (function () {
  'use strict';

  function boardToGlb(outline) {
    const m = new THREE.Matrix4();
    m.set(1, 0, 0, outline.x0, 0, 0, 1, 0, 0, -1, 0, outline.y1, 0, 0, 0, 1);
    return new THREE.Matrix4().makeScale(0.001, 0.001, 0.001).multiply(m);
  }

  function create(host, url, onStatus, opts) {
    const options = opts || {};
    host.innerHTML = '';
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    // The exporter's copper and pads are fully metallic, which reflects only its surroundings:
    // without an environment they render near black and the mask over them muddy. A small room
    // of bright panels, prefiltered once, gives them something to reflect.
    scene.environment = Wiring.studioRoom.environment(renderer, 'board');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6f767e, 0.35));
    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(1, 2, 1.5);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.0001, 1000);
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    let queued = false;
    const render = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        renderer.render(scene, camera);
      });
    };
    controls.addEventListener('change', render);
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--scene-bg').trim();
    Wiring.studioRoom.clearColour(renderer, bg || '#f4f6f8');

    function resize() {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    }

    let box = null;
    function fit() {
      if (!box) return;
      const c = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3()).length();
      camera.near = size / 1000;
      camera.far = size * 20;
      camera.position.copy(c).add(new THREE.Vector3(0.45, 0.8, 0.9).normalize().multiplyScalar(size * 1.6));
      camera.updateProjectionMatrix();
      controls.target.copy(c);
      controls.update();
      render();
    }

    onStatus('Loading the 3D board');
    const loader = new THREE.GLTFLoader();
    loader.load(url, (gltf) => {
      scene.add(gltf.scene);
      box = new THREE.Box3().setFromObject(gltf.scene);
      resize();
      fit();
      onStatus('');
    }, undefined, (err) => onStatus(`The 3D board did not load: ${err && err.message ? err.message : err}`));

    // Attachments: one group each in the board frame, placed into the GLB frame.
    const groups = new Map();
    const toGlb = options.outline ? boardToGlb(options.outline) : new THREE.Matrix4();
    (options.attachments || []).forEach((a) => {
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.matrix.copy(toGlb);
      group.visible = a.on !== false;
      scene.add(group);
      groups.set(a.id, group);
      (a.cylinders || []).forEach((c) => {
        const pa = new THREE.Vector3().fromArray(c.a);
        const pb = new THREE.Vector3().fromArray(c.b);
        const g = new THREE.CylinderGeometry(c.r, c.r, pa.distanceTo(pb), 6);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pb.clone().sub(pa).normalize()));
        g.translate((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, (pa.z + pb.z) / 2);
        group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c.colour || '#c0c4c8', metalness: 0.6, roughness: 0.4 })));
      });
      if (a.model) {
        loader.load(a.model, (gltf) => {
          const holder = new THREE.Group();
          holder.matrixAutoUpdate = false;
          holder.matrix.fromArray(a.frame || new THREE.Matrix4().toArray());
          holder.add(gltf.scene);
          group.add(holder);
          render();
        }, undefined, (err) => onStatus(`${a.title || a.id} did not load: ${err && err.message ? err.message : err}`));
      }
    });
    function setVisible(id, on) {
      const g = groups.get(id);
      if (!g) return;
      g.visible = on;
      render();
    }
    if (typeof window.ResizeObserver === 'function') new ResizeObserver(resize).observe(host);
    resize();
    return { fit, resize, render, setVisible };
  }

  return { create };
})();
