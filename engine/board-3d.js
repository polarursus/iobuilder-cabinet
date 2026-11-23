window.Wiring = window.Wiring || {};

// Rotatable 3D board (section-board.js): the board.glb that kicad-cli exports, in its own small
// three.js scene with orbit controls, fitted to the model; drawn on demand.
Wiring.board3d = (function () {
  'use strict';

  function create(host, url, onStatus) {
    host.innerHTML = '';
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    // glTF colours are sRGB; the exporter's PBR materials need light from every side.
    renderer.outputEncoding = THREE.sRGBEncoding;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8d949c, 1.4));
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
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
    renderer.setClearColor(bg || '#f4f6f8');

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
    new THREE.GLTFLoader().load(url, (gltf) => {
      scene.add(gltf.scene);
      box = new THREE.Box3().setFromObject(gltf.scene);
      resize();
      fit();
      onStatus('');
    }, undefined, (err) => onStatus(`The 3D board did not load: ${err && err.message ? err.message : err}`));
    if (typeof window.ResizeObserver === 'function') new ResizeObserver(resize).observe(host);
    resize();
    return { fit, resize, render };
  }

  return { create };
})();
