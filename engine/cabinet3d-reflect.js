window.Wiring = window.Wiring || {};

// Planar reflection of the rendered view's paved ground while it is wet (cabinet3d-render.js):
// the scene seen from the camera mirrored in the ground plane, without the ground itself and the
// falling rain, at half resolution with mipmaps, everything below the ground clipped away. The
// paved presets (texture sets with reflect: true, cabinet3d-pbr.js) read it by projecting their
// world position with the mirror camera, blurred by their roughness (mip level), bent a little
// by their normal and weighted by Fresnel and the wetness. Shared uniforms: reflectMap,
// reflectMatrix, reflectOn.
//   create(stage) -> { render(groundY, wet, hide: [Object3D]), dispose() }
Wiring.cabinet3dReflect = (function () {
  'use strict';

  let uniforms = null;
  const shared = () => uniforms || (uniforms = {
    reflectMap: { value: null },
    reflectMatrix: { value: new THREE.Matrix4() },
    reflectOn: { value: 0 }
  });

  // GLSL of a paved preset (with the world position from the vertex shader).
  const CHUNKS = {
    vertexPars: 'varying vec3 vReflectWorld;',
    vertex: '\tvReflectWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
    fragmentPars: 'uniform sampler2D reflectMap;\nuniform mat4 reflectMatrix;\nuniform float reflectOn;\nvarying vec3 vReflectWorld;',
    // Before the light leaves the fragment: Schlick Fresnel of water on the surface.
    // Water stands in the low spots (a slow noise): there the mirror is sharp and strong, between
    // them the film is thin and the image blurred and weak.
    output: [
      '\tif ( reflectOn > 0.0 && wxW > 0.01 ) {',
      '\t\tvec4 rc = reflectMatrix * vec4( vReflectWorld, 1.0 );',
      '\t\tfloat puddle = smoothstep( 0.45, 0.75, pbrNoise( vReflectWorld.xz * 0.00035 ) * 0.7 + pbrNoise( vReflectWorld.xz * 0.0013 ) * 0.3 ) * wxW;',
      '\t\tvec2 ruv = rc.xy / rc.w + normal.xz * 0.015 * ( 1.0 - puddle );',
      '\t\tfloat rlod = clamp( roughnessFactor * 7.0 + 2.5 * ( 1.0 - puddle ), 0.0, 6.5 );',
      '\t\tvec3 rcol = textureLod( reflectMap, ruv, rlod ).rgb;',
      '\t\tfloat rf = 0.02 + 0.98 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 5.0 );',
      '\t\toutgoingLight = mix( outgoingLight, rcol, saturate( rf * wxW * ( 0.3 + 0.6 * puddle ) ) );',
      '\t}'
    ].join('\n')
  };

  function create(stage) {
    const { renderer, scene, camera } = stage;
    const u = shared();
    const size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    const target = new THREE.WebGLRenderTarget(Math.max(1, size.x >> 1), Math.max(1, size.y >> 1), {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter
    });
    const mirror = new THREE.PerspectiveCamera();
    const below = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    const target3 = new THREE.Vector3();
    const look = new THREE.Vector3();
    const now = new THREE.Vector2();

    function render(groundY, wet, hide) {
      u.reflectOn.value = wet > 0.01 ? 1 : 0;
      u.reflectMap.value = target.texture;
      if (!u.reflectOn.value) return;
      renderer.getDrawingBufferSize(now);
      const w = Math.max(1, now.x >> 1);
      const h = Math.max(1, now.y >> 1);
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      camera.updateMatrixWorld();
      mirror.copy(camera);
      mirror.position.y = 2 * groundY - camera.position.y;
      camera.getWorldDirection(look);
      look.y = -look.y;
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.y = -mirror.up.y;
      mirror.lookAt(target3.copy(mirror.position).add(look));
      mirror.updateMatrixWorld();
      // The depth convention of the view (three keeps it in a private field, as its own sun
      // shadow cameras set it), then the view's projection with its jitter.
      mirror._reversedDepth = camera.reversedDepth;
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      u.reflectMatrix.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      // Only what stands above the ground is mirrored.
      below.constant = -groundY;
      const kept = renderer.clippingPlanes;
      renderer.clippingPlanes = [below];
      const shown = hide.map((o) => o.visible);
      hide.forEach((o) => { o.visible = false; });
      // The sun's shadow maps of the view are reused: drawing them again for the mirror camera
      // would cost a second shadow pass and fit the cascades to the wrong view.
      const autoShadow = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear(true, true, true);
      renderer.render(scene, mirror);
      renderer.shadowMap.autoUpdate = autoShadow;
      hide.forEach((o, i) => { o.visible = shown[i]; });
      renderer.clippingPlanes = kept;
    }

    return { render, dispose: () => target.dispose() };
  }

  return { create, uniforms: shared, CHUNKS };
})();
