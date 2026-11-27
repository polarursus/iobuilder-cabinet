window.Wiring = window.Wiring || {};

// Mirror image of the wet paved ground of the rendered view on WebGPU, as cabinet3d-reflect.js:
// the scene seen from the camera mirrored in the ground plane, without the ground itself and the
// falling rain, at half resolution with mipmaps, everything below the ground clipped away (an
// oblique near plane in the mirror camera's projection, since WebGPU has no global clipping
// planes; the sky dome is drawn far out for it, as it would sit below the plane). The paved
// presets (texture sets with reflect: true) read it in cabinet3d-webgpu-materials.js by
// projecting their world position with the mirror camera, blurred by their roughness, bent a
// little by their normal and weighted by Fresnel, the wetness and the puddles.
//   nodes() -> { map (texture node), matrix (uniform), on (uniform) } shared by the materials
//   create(stage) -> { render(groundY, wet, hide: [Object3D], sun, dome), dispose() }
Wiring.cabinet3dWebgpuReflect = (function () {
  'use strict';

  // share of the plane's distance in the mirror's depth (keeps its far side open, fov < 120 deg)
  const OBLIQUE = 0.5;
  let target = null;
  let shared = null;

  function targetOf() {
    if (!target) {
      const { WGPU } = window.THREE_GPU;
      target = new WGPU.RenderTarget(1, 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    }
    return target;
  }

  function nodes() {
    if (!shared) {
      const T = window.THREE_GPU.TSL;
      shared = { map: T.texture(targetOf().texture), matrix: T.uniform(new THREE.Matrix4()), on: T.uniform(0) };
    }
    return shared;
  }

  function create(stage) {
    const { renderer, scene, camera } = stage;
    const N = nodes();
    const rt = targetOf();
    const mirror = new THREE.PerspectiveCamera();
    const plane = new THREE.Plane();
    const look = new THREE.Vector3();
    const aim = new THREE.Vector3();
    const now = new THREE.Vector2();

    function render(groundY, wet, hide, sun, dome) {
      N.on.value = wet > 0.01 ? 1 : 0;
      if (!N.on.value) return;
      renderer.getDrawingBufferSize(now);
      const w = Math.max(1, now.x >> 1);
      const h = Math.max(1, now.y >> 1);
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      camera.updateMatrixWorld();
      mirror.copy(camera);
      mirror.position.y = 2 * groundY - camera.position.y;
      camera.getWorldDirection(look);
      look.y = -look.y;
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.y = -mirror.up.y;
      mirror.lookAt(aim.copy(mirror.position).add(look));
      mirror.updateMatrixWorld();
      // the view's projection with its jitter and depth convention, the near plane then laid in
      // the ground plane: depth row = w row - k * plane (reversed), k * plane (0..1), k * plane - w row (-1..1)
      mirror._reversedDepth = camera.reversedDepth;
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      plane.set(new THREE.Vector3(0, 1, 0), -groundY).applyMatrix4(mirror.matrixWorldInverse);
      const e = mirror.projectionMatrix.elements;
      const c = [plane.normal.x, plane.normal.y, plane.normal.z, plane.constant];
      const wRow = [e[3], e[7], e[11], e[15]];
      const reversed = !!camera.reversedDepth;
      const zeroToOne = reversed || renderer.coordinateSystem === THREE.WebGPUCoordinateSystem;
      [2, 6, 10, 14].forEach((idx, k) => {
        e[idx] = reversed ? wRow[k] - OBLIQUE * c[k] : zeroToOne ? OBLIQUE * c[k] : OBLIQUE * c[k] - wRow[k];
      });
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      N.matrix.value.copy(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      const shown = hide.map((o) => o.visible);
      hide.forEach((o) => { o.visible = false; });
      // the view's sun shadow maps are reused: a second shadow pass would fit the cascades to
      // the mirror camera
      const auto = sun ? sun.shadow.autoUpdate : true;
      if (sun) sun.shadow.autoUpdate = false;
      const domeScale = dome ? dome.scale.x : 1;
      if (dome) dome.scale.setScalar(1e6);
      const kept = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(kept);
      if (dome) dome.scale.setScalar(domeScale);
      if (sun) sun.shadow.autoUpdate = auto;
      hide.forEach((o, i) => { o.visible = shown[i]; });
    }

    return { render, dispose: () => {} };
  }

  return { nodes, create };
})();
