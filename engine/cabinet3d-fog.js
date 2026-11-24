window.Wiring = window.Wiring || {};

// Fog of the rendered 3D view (cabinet3d-render.js), a pass after the ambient occlusion: the depth
// of each pixel (the occlusion pass's depth texture; the sky has none) gives the ray from the
// camera, along which an exponential height fog (density at the ground, falloff with height) is
// integrated in closed form; the light it scatters is the fog colour plus the sun, stronger
// looking towards it. Lamps (up to MAX) glow through the fog: a halo round the point of the ray
// closest to each lamp, in front of the surface, growing with the fog.
//   create(depthTexture) -> { pass (THREE.ShaderPass), update(stage, look, groundY, sunDir, lamps) }
//   lamps: [{ position: THREE.Vector3 (world), colour: THREE.Color, radius (mm), power }]
Wiring.cabinet3dFog = (function () {
  'use strict';

  const MAX = 16;

  // Made on first use: three.js loads after this module.
  const shader = () => ({
    uniforms: {
      tDiffuse: { value: null }, tDepth: { value: null },
      invProj: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
      density: { value: 0 }, falloff: { value: 1e-6 }, groundY: { value: 0 }, sunAmt: { value: 0 }, glow: { value: 0 },
      fogColour: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColour: { value: new THREE.Color() },
      lamps: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
      lampColours: { value: Array.from({ length: MAX }, () => new THREE.Color()) },
      lampCount: { value: 0 }
    },
    vertexShader: 'varying vec2 vUv;\nvoid main() {\n\tvUv = uv;\n\tgl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );\n}',
    fragmentShader: [
      `#define MAX ${MAX}`,
      'uniform sampler2D tDiffuse;',
      'uniform sampler2D tDepth;',
      'uniform mat4 invProj;',
      'uniform mat4 camWorld;',
      'uniform vec3 camPos;',
      'uniform float density, falloff, groundY, sunAmt, glow;',
      'uniform vec3 fogColour, sunDir, sunColour;',
      'uniform vec4 lamps[ MAX ];',
      'uniform vec3 lampColours[ MAX ];',
      'uniform int lampCount;',
      'varying vec2 vUv;',
      'void main() {',
      '\tvec4 col = texture2D( tDiffuse, vUv );',
      '\tfloat z = texture2D( tDepth, vUv ).x;',
      // With the reversed depth buffer (clip control 0..1) far is 0 and the depth is the NDC z.
      '#ifdef USE_REVERSED_DEPTH_BUFFER',
      '\tbool sky = z <= 1e-7;',
      '\tvec4 v = invProj * vec4( vUv * 2.0 - 1.0, max( z, 1e-7 ), 1.0 );',
      '#else',
      '\tbool sky = z >= 0.9999999;',
      '\tvec4 v = invProj * vec4( vUv * 2.0 - 1.0, min( z, 0.9999999 ) * 2.0 - 1.0, 1.0 );',
      '#endif',
      '\tv /= v.w;',
      '\tvec3 wp = ( camWorld * vec4( v.xyz, 1.0 ) ).xyz;',
      '\tvec3 rd = wp - camPos;',
      '\tfloat dist = length( rd );',
      '\tvec3 dir = rd / max( dist, 1e-3 );',
      // The sky already holds its own haze: it takes only the fog of a short path, which is
      // nothing in clear air and all of it in a real fog.
      '\tif ( sky ) dist = 2.0e5;',
      '\tfloat base = density * exp( -falloff * max( camPos.y - groundY, 0.0 ) );',
      '\tfloat k = falloff * dir.y;',
      '\tfloat tau = abs( k ) > 1e-12 ? base * ( 1.0 - exp( -k * dist ) ) / k : base * dist;',
      '\tfloat T = exp( -max( tau, 0.0 ) );',
      '\tfloat mu = max( dot( dir, sunDir ), 0.0 );',
      '\tvec3 inscatter = fogColour + sunColour * sunAmt * ( 0.15 + 0.85 * pow( mu, 10.0 ) );',
      '\tvec3 c = col.rgb * T + inscatter * ( 1.0 - T );',
      '\tfor ( int i = 0; i < MAX; i ++ ) {',
      '\t\tif ( i >= lampCount ) break;',
      '\t\tvec3 lp = lamps[ i ].xyz - camPos;',
      '\t\tfloat t = dot( lp, dir );',
      '\t\tif ( t <= 0.0 || t > dist + lamps[ i ].w ) continue;',
      '\t\tfloat d2 = max( dot( lp, lp ) - t * t, 0.0 );',
      '\t\tfloat r = lamps[ i ].w;',
      '\t\tfloat thick = 1.0 - exp( -density * t * 4.0 );',
      '\t\tc += lampColours[ i ] * ( exp( -d2 / ( r * r ) ) * ( glow + thick ) + exp( -d2 / ( 0.04 * r * r ) ) * glow );',
      '\t}',
      '\tgl_FragColor = vec4( c, col.a );',
      '}'
    ].join('\n')
  });

  function create(depthTexture) {
    const pass = new THREE.ShaderPass(shader());
    const u = pass.uniforms;
    u.tDepth.value = depthTexture;
    const order = [];

    function update(stage, look, groundY, sunDir, lamps) {
      const cam = stage.camera;
      u.invProj.value.copy(cam.projectionMatrixInverse);
      u.camWorld.value.copy(cam.matrixWorld);
      u.camPos.value.setFromMatrixPosition(cam.matrixWorld);
      u.density.value = look.fog.density;
      u.falloff.value = look.fog.falloff;
      u.groundY.value = groundY;
      u.fogColour.value.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]);
      u.sunDir.value.copy(sunDir);
      u.sunColour.value.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]).multiplyScalar(look.sun.intensity);
      u.sunAmt.value = 1;
      u.glow.value = 0.12 * look.lights;
      // The nearest lamps to the camera, when they are lit.
      order.length = 0;
      if (look.lights > 0.01) {
        for (let i = 0; i < lamps.length; i++) order.push(i);
        const p = u.camPos.value;
        order.sort((a, b) => lamps[a].position.distanceToSquared(p) - lamps[b].position.distanceToSquared(p));
      }
      const n = Math.min(MAX, order.length);
      for (let k = 0; k < n; k++) {
        const L = lamps[order[k]];
        u.lamps.value[k].set(L.position.x, L.position.y, L.position.z, L.radius);
        u.lampColours.value[k].copy(L.colour).multiplyScalar(L.power * look.lights);
      }
      u.lampCount.value = n;
    }

    return { pass, update };
  }

  return { create };
})();
