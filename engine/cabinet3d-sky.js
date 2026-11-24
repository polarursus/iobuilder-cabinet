window.Wiring = window.Wiring || {};

// Sky of the rendered 3D view (cabinet3d-render.js), from the look of the weather
// (cabinet3d-weather.js). A physical sky (Preetham's daylight model, as three's Sky.js: Rayleigh
// and Mie scattering of the computed sun through the air, turbidity from the haze and humidity)
// with a raymarched cloud layer (a shell 1.5 to 2.9 km above a round earth, filled by 3D noise to
// the cloud cover, lit by the sun through the cloud above each point with a forward-scattering
// phase and by the sky from above, fading into the haze with distance), blended into a night sky
// below the horizon sun. It is computed into an equirectangular image of BAKE_W x BAKE_H (the
// alpha keeps how much of the sun and the stars shows through the clouds) in bands of BAND rows:
// all at once when the weather changes, a band per frame while the clouds drift with the wind
// (one full refresh every DRIFT_MS). The dome draws that image behind everything with the sun
// disc, the stars and the haze at the horizon; the image-based light is the same image
// prefiltered (PMREM) after each full refresh, at most every ENV_MS.
//   create(renderer) -> { dome, update(look, sunDirWorld), tick(seconds, animate) -> changed,
//     bakeStep(), environment(), onEnvironment(fn), pending(), snapshot() -> DataTexture }
Wiring.cabinet3dSky = (function () {
  'use strict';

  const BAKE_W = 1024;
  const BAKE_H = 512;
  const BAND = 64;
  const DRIFT_MS = 1000;
  const ENV_MS = 1500;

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

  const EQUIRECT = 'vec2 equirect( vec3 d ) { return vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830989 + 0.5 ); }';

  const DOME = [
    'uniform sampler2D baked;',
    'uniform float stars, sunVis, haze;',
    'uniform vec3 sunDir, sunColour, hazeColour;',
    'varying vec3 vDir;',
    EQUIRECT,
    'float hash3( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }',
    'void main() {',
    '\tvec3 d = normalize( vDir );',
    '\tvec4 s = texture2D( baked, equirect( d ) );',
    '\tvec3 col = s.rgb;',
    '\tfloat h = clamp( d.y, 0.0, 1.0 );',
    '\tfloat st = step( 0.9988, hash3( floor( d * 640.0 ) ) ) * smoothstep( 0.04, 0.3, d.y ) * stars * s.a;',
    '\tcol += vec3( st ) * ( 0.4 + 0.6 * hash3( floor( d * 640.0 ) + 7.0 ) ) * 0.6;',
    '\tfloat c = dot( d, sunDir );',
    '\tfloat disc = smoothstep( 0.99995, 0.999985, c );',
    '\tcol += sunColour * disc * 80.0 * sunVis * s.a * s.a;',
    '\tcol = mix( col, hazeColour, haze * exp( -h * 9.0 ) );',
    '\tcol = mix( col, hazeColour * 0.3, smoothstep( 0.0, -0.1, d.y ) );',
    '\tgl_FragColor = vec4( col, 1.0 );',
    '}'
  ].join('\n');

  const BAKE = [
    'uniform vec3 sunDir, sunLight, nightZenith, nightHorizon, glowColour;',
    'const vec3 LUMA = vec3( 0.2126, 0.7152, 0.0722 );',
    'uniform float turbidity, mieCoefficient, skyScale, day, coverage, cloudDensity, time;',
    'uniform vec2 wind;',
    'varying vec2 vUv;',
    'const float PI = 3.14159265359;',
    // Preetham daylight (three's Sky.js), the sun as a unit direction
    'const vec3 totalRayleigh = vec3( 5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5 );',
    'const vec3 MieConst = vec3( 1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14 );',
    'float sunE( float c ) { return 1000.0 * max( 0.0, 1.0 - exp( -( ( 1.6110731556870734 - acos( clamp( c, -1.0, 1.0 ) ) ) / 1.5 ) ) ); }',
    'float hg( float c, float g ) { float g2 = g * g; return 0.07957747 * ( 1.0 - g2 ) / pow( 1.0 - 2.0 * g * c + g2, 1.5 ); }',
    'vec3 atmosphere( vec3 dir ) {',
    '\tvec3 betaR = totalRayleigh;',
    '\tvec3 betaM = 0.434 * ( 0.2 * turbidity * 10E-18 ) * MieConst * mieCoefficient;',
    '\tfloat zen = acos( max( 0.0, dir.y ) );',
    '\tfloat inv = 1.0 / ( cos( zen ) + 0.15 * pow( 93.885 - zen * 180.0 / PI, -1.253 ) );',
    '\tvec3 Fex = exp( -( betaR * 8.4E3 * inv + betaM * 1.25E3 * inv ) );',
    '\tfloat c = dot( dir, sunDir );',
    '\tvec3 bT = betaR * 0.0596831 * ( 1.0 + pow( c * 0.5 + 0.5, 2.0 ) ) + betaM * hg( c, 0.8 );',
    '\tfloat E = sunE( sunDir.y );',
    '\tvec3 Lin = pow( E * ( bT / ( betaR + betaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );',
    '\tLin *= mix( vec3( 1.0 ), pow( E * ( bT / ( betaR + betaM ) ) * Fex, vec3( 0.5 ) ), clamp( pow( 1.0 - sunDir.y, 5.0 ), 0.0, 1.0 ) );',
    '\tvec3 dayCol = ( ( Lin + vec3( 0.1 ) * Fex ) * 0.04 + vec3( 0.0, 0.0003, 0.00075 ) ) * skyScale;',
    '\tfloat h = clamp( dir.y, 0.0, 1.0 );',
    '\tvec3 nightCol = mix( nightHorizon, nightZenith, sqrt( h ) ) + glowColour * exp( -h * 14.0 );',
    '\treturn mix( nightCol, dayCol, day );',
    '}',
    // clouds
    'float hash13( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }',
    'float vnoise( vec3 p ) {',
    '\tvec3 i = floor( p ); vec3 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );',
    '\treturn mix( mix( mix( hash13( i ), hash13( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash13( i + vec3( 0, 1, 0 ) ), hash13( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),',
    '\t\tmix( mix( hash13( i + vec3( 0, 0, 1 ) ), hash13( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash13( i + vec3( 0, 1, 1 ) ), hash13( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );',
    '}',
    'float fbm( vec3 p, int n ) {',
    '\tfloat s = 0.0; float a = 0.5;',
    '\tfor ( int k = 0; k < 5; k++ ) { if ( k >= n ) break; s += a * vnoise( p ); p = p * 2.03 + vec3( 1.7, 9.2, 3.1 ); a *= 0.5; }',
    '\treturn s;',
    '}',
    'const float R0 = 6371000.0;',
    'const float LOW = 1500.0;',
    'const float HIGH = 2900.0;',
    'float density( vec3 p, int oct ) {',
    '\tfloat h01 = clamp( ( length( p ) - R0 - LOW ) / ( HIGH - LOW ), 0.0, 1.0 );',
    '\tvec3 q = vec3( p.x + wind.x * time, p.y * 1.6, p.z + wind.y * time ) * 0.00042;',
    '\tfloat shape = smoothstep( 0.0, 0.18, h01 ) * smoothstep( 1.0, 0.45 + 0.4 * coverage, h01 );',
    '\tfloat n = fbm( q, oct ) + 0.25 * fbm( q * 0.23 + 4.1, 2 );',
    '\treturn clamp( ( n * shape - ( 1.0 - coverage ) * 0.72 - 0.08 ) * 4.0, 0.0, 1.0 );',
    '}',
    'vec2 shell( vec3 o, vec3 d, float r ) {',
    '\tfloat b = dot( o, d ); float c = dot( o, o ) - r * r; float k = b * b - c;',
    '\tif ( k < 0.0 ) return vec2( -1.0 );',
    '\treturn vec2( -b - sqrt( k ), -b + sqrt( k ) );',
    '}',
    'void main() {',
    '\tfloat phi = ( vUv.x - 0.5 ) * 2.0 * PI;',
    '\tfloat el = ( vUv.y - 0.5 ) * PI;',
    '\tvec3 dir = vec3( cos( phi ) * cos( el ), sin( el ), sin( phi ) * cos( el ) );',
    '\tvec3 sky = atmosphere( dir );',
    '\tif ( dir.y < 0.0 ) sky = mix( sky, atmosphere( normalize( vec3( dir.x, 0.0, dir.z ) ) ) * 0.35, smoothstep( 0.0, -0.08, dir.y ) );',
    '\tfloat T = 1.0;',
    '\tvec3 acc = vec3( 0.0 );',
    '\tif ( coverage > 0.01 && dir.y > -0.03 ) {',
    '\t\tvec3 o = vec3( 0.0, R0 + 2.0, 0.0 );',
    '\t\tfloat t0 = shell( o, dir, R0 + LOW ).y;',
    '\t\tfloat t1 = min( shell( o, dir, R0 + HIGH ).y, t0 + 40000.0 );',
    '\t\tconst int STEPS = 28;',
    '\t\tfloat dt = ( t1 - t0 ) / float( STEPS );',
    // light from above the clouds: the sky's, greyed by the light the cloud scatters many times
    '\t\tvec3 zenith = atmosphere( vec3( 0.0, 1.0, 0.0 ) );',
    '\t\tvec3 above = mix( vec3( dot( zenith, LUMA ) ), zenith, 0.35 ) * 1.4 + sunLight * max( sunDir.y, 0.0 ) * 0.35 * coverage;',
    '\t\tfloat cphase = dot( dir, sunDir );',
    '\t\tfloat phase = mix( hg( cphase, 0.65 ), hg( cphase, -0.15 ), 0.35 ) * 12.566;',
    '\t\tfloat sigma = 0.0055 * cloudDensity;',
    '\t\tfloat jitter = hash13( vec3( gl_FragCoord.xy, 3.0 ) );',
    '\t\tfloat dist = 0.0;',
    '\t\tfloat wsum = 0.0;',
    '\t\tfor ( int i = 0; i < STEPS; i++ ) {',
    '\t\t\tfloat t = t0 + ( float( i ) + jitter ) * dt;',
    '\t\t\tvec3 p = o + dir * t;',
    '\t\t\tfloat d = density( p, 4 );',
    '\t\t\tif ( d <= 0.0 ) continue;',
    '\t\t\tfloat od = 0.0;',
    '\t\t\tfor ( int j = 1; j <= 4; j++ ) od += density( p + sunDir * ( 110.0 * float( j * j ) ), 3 ) * 110.0 * float( 2 * j - 1 );',
    '\t\t\tfloat Tl = exp( -sigma * od ) ;',
    '\t\t\tTl = max( Tl, 0.25 * exp( -sigma * od * 0.25 ) );',
    '\t\t\tfloat h01 = clamp( ( length( p ) - R0 - LOW ) / ( HIGH - LOW ), 0.0, 1.0 );',
    '\t\t\tvec3 S = sunLight * Tl * phase * 0.9 + above * ( 0.45 + 0.75 * h01 ) + glowColour * ( 1.0 - day ) * ( 1.0 - h01 ) * 4.0;',
    '\t\t\tfloat a = 1.0 - exp( -sigma * d * dt );',
    '\t\t\tacc += T * a * S;',
    '\t\t\tdist += T * a * t;',
    '\t\t\twsum += T * a;',
    '\t\t\tT *= 1.0 - a;',
    '\t\t\tif ( T < 0.02 ) break;',
    '\t\t}',
    '\t\tfloat fade = exp( -( wsum > 0.0 ? dist / wsum : 0.0 ) / 26000.0 );',
    '\t\tacc = mix( sky * ( 1.0 - T ), acc, fade );',
    '\t\tfloat horizon = smoothstep( -0.03, 0.0, dir.y );',
    '\t\tacc *= horizon;',
    '\t\tT = mix( 1.0, T, horizon );',
    '\t}',
    '\tgl_FragColor = vec4( sky * T + acc, T );',
    '}'
  ].join('\n');

  function create(renderer) {
    const target = new THREE.WebGLRenderTarget(BAKE_W, BAKE_H, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
    target.texture.mapping = THREE.EquirectangularReflectionMapping;
    target.texture.wrapS = THREE.RepeatWrapping;
    target.texture.magFilter = THREE.LinearFilter;
    target.texture.minFilter = THREE.LinearFilter;
    const bakeUniforms = {
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunLight: { value: new THREE.Color(1, 1, 1) },
      nightZenith: { value: new THREE.Color(0.0025, 0.004, 0.012) }, nightHorizon: { value: new THREE.Color(0.018, 0.022, 0.034) },
      glowColour: { value: new THREE.Color(0.035, 0.022, 0.01) },
      turbidity: { value: 2.5 }, mieCoefficient: { value: 0.005 }, skyScale: { value: 0.16 }, day: { value: 1 },
      coverage: { value: 0 }, cloudDensity: { value: 1 }, time: { value: 0 }, wind: { value: new THREE.Vector2(0, 0) }
    };
    const bake = new THREE.FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: bakeUniforms,
      vertexShader: 'varying vec2 vUv;\nvoid main() {\n\tvUv = uv;\n\tgl_Position = vec4( position.xy, 0.0, 1.0 );\n}',
      fragmentShader: BAKE,
      depthTest: false,
      depthWrite: false
    }));
    const uniforms = {
      baked: { value: target.texture }, stars: { value: 1 }, sunVis: { value: 1 }, haze: { value: 0 },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColour: { value: new THREE.Color(1, 1, 1) },
      hazeColour: { value: new THREE.Color(0.7, 0.74, 0.78) }
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: DOME, side: THREE.BackSide, depthWrite: false, fog: false });
    const geometry = new THREE.SphereGeometry(1, 64, 32);
    const dome = new THREE.Mesh(geometry, material);
    dome.userData.sky = true;
    dome.frustumCulled = false;
    dome.renderOrder = -1000;
    dome.raycast = () => {};
    dome.scale.setScalar(1000);
    // centred on the camera in world space (the reflection probe's cameras are children)
    dome.onBeforeRender = (r, s, camera) => {
      dome.position.setFromMatrixPosition(camera.matrixWorld);
      dome.updateMatrixWorld();
    };
    const pmrem = new THREE.PMREMGenerator(renderer);
    let env = null;
    let onEnv = null;
    let next = BAKE_H;
    let lastEnv = 0;
    let envDue = false;
    let lastDrift = 0;
    let timer = 0;

    function bakeRows(from, to) {
      const kept = renderer.getRenderTarget();
      target.scissorTest = true;
      target.scissor.set(0, from, BAKE_W, to - from);
      target.viewport.set(0, 0, BAKE_W, BAKE_H);
      renderer.setRenderTarget(target);
      bake.render(renderer);
      target.scissorTest = false;
      renderer.setRenderTarget(kept);
    }

    function rebuildEnv() {
      timer = 0;
      envDue = false;
      lastEnv = performance.now();
      const nextEnv = pmrem.fromEquirectangular(target.texture);
      if (env) env.dispose();
      env = nextEnv;
      if (onEnv) onEnv(env.texture);
    }
    function scheduleEnv() {
      const wait = ENV_MS - (performance.now() - lastEnv);
      if (wait <= 0) rebuildEnv();
      else if (!timer) timer = setTimeout(rebuildEnv, wait);
    }

    // One band; true while more are due.
    function bakeStep() {
      if (next >= BAKE_H) return false;
      const from = next;
      next = Math.min(BAKE_H, next + BAND);
      bakeRows(from, next);
      if (next >= BAKE_H && envDue) scheduleEnv();
      return next < BAKE_H;
    }

    // look: cabinet3d-weather.js; sunDir: world, towards the sun.
    function update(look, sunDir) {
      const b = bakeUniforms;
      b.sunDir.value.copy(sunDir);
      // the sun above the clouds: the clear-sky sun of the weather model (no cloud loss)
      const el = look.sun.elevation;
      const up = Math.max(0.02, Math.sin((el * Math.PI) / 180));
      const rise = Math.min(1, Math.max(0, (el + 1) / 4));
      const sunI = rise * rise * (3 - 2 * rise) * Math.exp(-0.12 / up);
      b.sunLight.value.setRGB(look.sun.colour[0] * sunI, look.sun.colour[1] * sunI, look.sun.colour[2] * sunI);
      b.day.value = look.day;
      b.coverage.value = look.cloud;
      b.cloudDensity.value = 0.6 + 1.4 * look.cloud;
      // turbidity and Mie from the haze: clear air 2, a hazy day towards 10
      const hazeK = Math.min(1, look.fog.density * 4e5);
      b.turbidity.value = 2 + 8 * hazeK;
      b.mieCoefficient.value = 0.004 + 0.012 * hazeK;
      const u = uniforms;
      u.sunDir.value.copy(sunDir);
      u.sunColour.value.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]);
      u.sunVis.value = look.sun.elevation > -1 ? 1 : 0;
      u.stars.value = 1 - look.day;
      u.haze.value = Math.min(1, 0.03 + Math.min(1, look.fog.density * 2e5));
      u.hazeColour.value.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]);
      next = 0;
      envDue = true;
      while (bakeStep());
    }

    // Cloud drift: a new refresh every DRIFT_MS, baked band by band (bakeStep) as frames come.
    function tick(seconds, wind) {
      const now = performance.now();
      if (bakeUniforms.coverage.value < 0.01 || !wind || now - lastDrift < DRIFT_MS || next < BAKE_H) return false;
      lastDrift = now;
      bakeUniforms.time.value = seconds;
      bakeUniforms.wind.value.set(wind[0], wind[1]);
      next = 0;
      envDue = performance.now() - lastEnv > ENV_MS * 4;
      return true;
    }

    // The baked sky read back for the path tracer (half float equirectangular), or null.
    function snapshot() {
      try {
        const data = new Uint16Array(BAKE_W * BAKE_H * 4);
        renderer.readRenderTargetPixels(target, 0, 0, BAKE_W, BAKE_H, data);
        if (!data.some((v, i) => i % 4 !== 3 && v !== 0)) return null;
        for (let i = 3; i < data.length; i += 4) data[i] = THREE.DataUtils.toHalfFloat(1);
        const tex = new THREE.DataTexture(data, BAKE_W, BAKE_H, THREE.RGBAFormat, THREE.HalfFloatType);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        return tex;
      } catch (e) {
        return null;
      }
    }

    return {
      dome,
      update,
      tick,
      bakeStep,
      snapshot,
      environment: () => (env ? env.texture : null),
      onEnvironment: (fn) => { onEnv = fn; },
      pending: () => next < BAKE_H
    };
  }

  return { create };
})();
