window.Wiring = window.Wiring || {};

// Sky of the rendered 3D view (cabinet3d-render.js): a dome drawn behind everything by a shader,
// from the look of the weather (cabinet3d-weather.js). The clear day is the HDR sky (its own sun
// clipped; turned so its brightest part stands at the computed sun), the night a dark gradient
// with stars and a faint glow of the airport lights at the horizon; dawn and dusk warm the
// horizon towards the sun, cloud cover blends towards an overcast grey, haze pales the horizon;
// the sun is drawn as a disc with its glow. The image-based light is the same sky prefiltered
// (PMREM), built again at most every REBUILD_MS while the look changes.
//   load(url)            the HDR sky (THREE.HDRLoader), as a half float texture and the column
//                        of its sun (u, 0..1)
//   create(renderer)     { dome, update(look, sunDirWorld), environment() }
Wiring.cabinet3dSky = (function () {
  'use strict';

  const HALF_MAX = 60000;
  const REBUILD_MS = 250;

  function load(url) {
    return new Promise((resolve, reject) => {
      const loader = new THREE.HDRLoader();
      loader.setDataType(THREE.FloatType);
      loader.load(url, (texture) => {
        const { width, height, data } = texture.image;
        let best = 0;
        let at = 0;
        const half = new Uint16Array(data.length);
        for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(data[i], HALF_MAX));
        for (let i = 0; i < width * height; i++) {
          const v = data[4 * i] + data[4 * i + 1] + data[4 * i + 2];
          if (v > best) {
            best = v;
            at = i;
          }
        }
        texture.dispose();
        const tex = new THREE.DataTexture(half, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
        tex.flipY = true;
        tex.wrapS = THREE.RepeatWrapping;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
        resolve({ texture: tex, sunU: ((at % width) + 0.5) / width });
      }, undefined, reject);
    });
  }

  const VERTEX = [
    'varying vec3 vDir;',
    'void main() {',
    '\tvDir = position;',
    '\tgl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );',
    '#ifdef USE_REVERSED_DEPTH_BUFFER',
    '\tgl_Position.z = gl_Position.w * 0.00001;',
    '#else',
    '\tgl_Position.z = gl_Position.w * 0.99999;',
    '#endif',
    '}'
  ].join('\n');

  const FRAGMENT = [
    'uniform sampler2D hdr;',
    'uniform float hasHdr, hdrRot, hdrClip, hdrScale, day, twilight, cloud, sunVis, haze, stars;',
    'uniform vec3 sunDir, sunColour, overcast, hazeColour;',
    'varying vec3 vDir;',
    'float hash3( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }',
    'void main() {',
    '\tvec3 d = normalize( vDir );',
    '\tfloat el = d.y;',
    '\tfloat h = clamp( el, 0.0, 1.0 );',
    '\tvec2 uv = vec2( atan( d.z, d.x ) * 0.15915494 + 0.5 + hdrRot, asin( clamp( max( el, 0.01 ), -1.0, 1.0 ) ) * 0.31830989 + 0.5 );',
    '\tvec3 clear = mix( vec3( 0.25, 0.38, 0.62 ) * ( 1.0 - 0.6 * sqrt( h ) ) + vec3( 0.35, 0.4, 0.45 ) * exp( -h * 8.0 ), min( texture2D( hdr, uv ).rgb, vec3( hdrClip ) ) * hdrScale, hasHdr );',
    '\tvec3 night = mix( vec3( 0.018, 0.022, 0.034 ), vec3( 0.0025, 0.004, 0.012 ), sqrt( h ) ) + vec3( 0.035, 0.022, 0.01 ) * exp( -h * 16.0 );',
    '\tfloat st = step( 0.9988, hash3( floor( d * 640.0 ) ) ) * smoothstep( 0.04, 0.3, el ) * stars;',
    '\tnight += vec3( st ) * ( 0.4 + 0.6 * hash3( floor( d * 640.0 ) + 7.0 ) );',
    '\tvec3 col = mix( night, clear, day );',
    '\tvec2 hd = normalize( d.xz + vec2( 1e-5 ) );',
    '\tvec2 hs = normalize( sunDir.xz + vec2( 1e-5 ) );',
    '\tfloat toward = max( dot( hd, hs ), 0.0 );',
    '\tvec3 dusk = mix( vec3( 0.10, 0.12, 0.24 ) * ( 0.4 + 0.6 * day ), vec3( 1.0, 0.45, 0.18 ), pow( toward, 3.0 ) * exp( -h * 6.0 ) );',
    '\tcol = mix( col, dusk, twilight * ( 0.35 + 0.5 * exp( -h * 4.0 ) ) );',
    '\tvec3 over = overcast * ( 0.05 + 0.95 * day ) * ( 0.55 + 0.45 * smoothstep( -0.1, 0.6, el ) );',
    '\tcol = mix( col, over, cloud );',
    '\tcol = mix( col, hazeColour, haze * exp( -h * 9.0 ) );',
    '\tfloat c = dot( d, sunDir );',
    '\tfloat disc = smoothstep( 0.99995, 0.999985, c );',
    '\tfloat glow = pow( max( c, 0.0 ), 400.0 ) * 3.0 + pow( max( c, 0.0 ), 12.0 ) * 0.22;',
    '\tcol += sunColour * ( disc * 80.0 + glow ) * sunVis;',
    '\tcol = mix( col, hazeColour * 0.3, smoothstep( 0.0, -0.1, el ) );',
    '\tgl_FragColor = vec4( col, 1.0 );',
    '}'
  ].join('\n');

  function create(renderer) {
    const uniforms = {
      hdr: { value: null }, hasHdr: { value: 0 }, hdrRot: { value: 0 }, hdrClip: { value: 6 }, hdrScale: { value: 0.5 },
      day: { value: 1 }, twilight: { value: 0 }, cloud: { value: 0 }, sunVis: { value: 1 }, haze: { value: 0 }, stars: { value: 1 },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColour: { value: new THREE.Color(1, 1, 1) },
      overcast: { value: new THREE.Color(0.55, 0.57, 0.6) }, hazeColour: { value: new THREE.Color(0.7, 0.74, 0.78) }
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.BackSide, depthWrite: false, fog: false });
    const geometry = new THREE.SphereGeometry(1, 48, 24);
    const dome = new THREE.Mesh(geometry, material);
    dome.userData.sky = true;
    dome.frustumCulled = false;
    dome.renderOrder = -1000;
    dome.raycast = () => {};
    dome.scale.setScalar(1000);
    dome.onBeforeRender = (r, s, camera) => {
      dome.position.copy(camera.position);
      dome.updateMatrixWorld();
    };
    // The light map: the same sky alone, prefiltered.
    const envScene = new THREE.Scene();
    const envDome = new THREE.Mesh(geometry, material);
    envDome.scale.setScalar(100);
    envScene.add(envDome);
    const pmrem = new THREE.PMREMGenerator(renderer);
    let target = null;
    let dirty = true;
    let last = 0;
    let timer = 0;
    let onEnv = null;

    function rebuild() {
      timer = 0;
      last = performance.now();
      dirty = false;
      const next = pmrem.fromScene(envScene, 0, 0.1, 1000);
      if (target) target.dispose();
      target = next;
      if (onEnv) onEnv(target.texture);
    }

    // look: cabinet3d-weather.js; sunDir: world, towards the sun; hdr: from load().
    function update(look, sunDir, hdr) {
      const u = uniforms;
      if (hdr) {
        u.hdr.value = hdr.texture;
        u.hasHdr.value = 1;
        u.hdrRot.value = hdr.sunU - (Math.atan2(sunDir.z, sunDir.x) / (2 * Math.PI) + 0.5);
      }
      u.sunDir.value.copy(sunDir);
      u.sunColour.value.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]);
      u.day.value = look.day;
      u.twilight.value = look.twilight;
      u.cloud.value = look.cloud;
      u.sunVis.value = Math.max(0, 1 - look.cloud * 1.1) * (look.sun.elevation > -1 ? 1 : 0);
      u.stars.value = Math.max(0, 1 - look.cloud * 1.4);
      const fogNear = Math.min(1, look.fog.density * 2e5);
      u.haze.value = Math.min(1, 0.05 + fogNear);
      u.hazeColour.value.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]);
      u.overcast.value.setRGB(0.5, 0.52, 0.55).lerp(u.hazeColour.value, 0.3);
      dirty = true;
      const wait = REBUILD_MS - (performance.now() - last);
      if (wait <= 0) rebuild();
      else if (!timer) timer = setTimeout(rebuild, wait);
    }

    return {
      dome,
      update,
      environment: () => (target ? target.texture : null),
      onEnvironment: (fn) => { onEnv = fn; },
      pending: () => dirty
    };
  }

  return { load, create };
})();
