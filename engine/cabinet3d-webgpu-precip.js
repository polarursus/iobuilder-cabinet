window.Wiring = window.Wiring || {};

// Falling rain and snow of the rendered view on WebGPU, as cabinet3d-precip.js (same counts,
// speeds, box and colours) but moved on the GPU: the particles live in storage buffers that a
// compute pass steps every frame (fall, wind, the sway of the flakes, wrap round the box, a new
// start at the top for a particle that reaches the ground, from a hash of its index and the
// time). Drops are short streaks along their velocity (line segments whose ends are read from
// the buffer), flakes soft camera-facing sprites sized in world units. The box follows the
// orbit target and grows with the viewing distance; a jump fills it again. Nothing is drawn
// within CLEAR of the camera; with prefers-reduced-motion the particles stand still.
//   create(stage, groundY) -> { group, set(precip, wind (m/s), windTo [x, z] world), tick(dt),
//     active() }
Wiring.cabinet3dWebgpuPrecip = (function () {
  'use strict';

  const RAIN = 6000;
  const SNOW = 7000;
  const CLEAR = 1500;

  function flakeTexture() {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 32, 32);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function create(stage, groundY) {
    const { WGPU, TSL: T } = window.THREE_GPU;
    const renderer = stage.renderer;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const group = new THREE.Group();
    group.name = 'precipitation';
    const U = {
      dt: T.uniform(0), time: T.uniform(0), seed: T.uniform(0), fall: T.uniform(8000),
      wind: T.uniform(new THREE.Vector2(0, 0)), centre: T.uniform(new THREE.Vector3()), half: T.uniform(15000),
      top: T.uniform(12000), ground: T.uniform(groundY), anywhere: T.uniform(0), eye: T.uniform(new THREE.Vector3()),
      streak: T.uniform(0.03)
    };
    const rainBuf = T.instancedArray(RAIN, 'vec4');
    const snowBuf = T.instancedArray(SNOW, 'vec4');

    // a fresh start in the box: anywhere in its height (a fill) or near its top
    const rand = (k) => T.hash(T.float(T.instanceIndex).mul(3.17).add(U.seed.mul(1013.0)).add(k));
    const start = () => T.vec3(
      U.centre.x.add(rand(1).mul(2).sub(1).mul(U.half)),
      U.ground.add(U.top.mul(T.select(U.anywhere.greaterThan(0.5), rand(2), rand(2).mul(0.15).add(0.85)))),
      U.centre.z.add(rand(3).mul(2).sub(1).mul(U.half))
    );
    const wrap = (v, c) => T.select(v.sub(c).greaterThan(U.half), v.sub(U.half.mul(2)), T.select(v.sub(c).lessThan(U.half.negate()), v.add(U.half.mul(2)), v));

    const stepRain = T.Fn(() => {
      const p = rainBuf.element(T.instanceIndex);
      const q = p.xyz.add(T.vec3(U.wind.x.mul(U.dt), U.fall.negate().mul(U.dt), U.wind.y.mul(U.dt))).toVar();
      T.If(q.y.lessThan(U.ground).or(U.anywhere.greaterThan(0.5)), () => {
        q.assign(start());
      }).Else(() => {
        q.x.assign(wrap(q.x, U.centre.x));
        q.z.assign(wrap(q.z, U.centre.z));
      });
      p.assign(T.vec4(q, 0));
    })().compute(RAIN);
    const stepSnow = T.Fn(() => {
      const p = snowBuf.element(T.instanceIndex);
      const ph = T.select(U.anywhere.greaterThan(0.5), rand(4).mul(6.283), p.w).toVar();
      const v = T.vec3(
        U.wind.x.mul(0.9).add(T.sin(U.time.mul(1.3).add(ph)).mul(250)),
        T.sin(ph.mul(3.1)).mul(300).add(900).negate(),
        U.wind.y.mul(0.9).add(T.cos(U.time.mul(1.1).add(ph)).mul(250))
      );
      const q = p.xyz.add(v.mul(U.dt)).toVar();
      T.If(q.y.lessThan(U.ground).or(U.anywhere.greaterThan(0.5)), () => {
        q.assign(start());
      }).Else(() => {
        q.x.assign(wrap(q.x, U.centre.x));
        q.z.assign(wrap(q.z, U.centre.z));
      });
      p.assign(T.vec4(q, ph));
    })().compute(SNOW);

    // nothing within CLEAR of the camera: such a particle goes far below the ground
    const hide = (p) => T.select(T.distance(p, U.eye).lessThan(CLEAR), T.vec3(p.x, U.ground.sub(1e5), p.z), p);

    // drops: a quad per drop from its head up the streak, one drawing-buffer pixel wide like a
    // WebGL line (only instance indices reach the buffer, so the WebGL 2 backend can draw it too)
    const rainGeo = new THREE.InstancedBufferGeometry();
    rainGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    rainGeo.setIndex([0, 1, 2, 0, 2, 3]);
    rainGeo.instanceCount = RAIN;
    const rainMat = new WGPU.MeshBasicNodeMaterial({ color: 0xb8c4d0, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    const head = hide(rainBuf.element(T.instanceIndex).xyz);
    const tail = head.sub(T.vec3(U.wind.x, U.fall.negate(), U.wind.y).mul(U.streak));
    const viewProj = T.cameraProjectionMatrix.mul(T.cameraViewMatrix);
    const ca = viewProj.mul(T.vec4(head, 1));
    const cb = viewProj.mul(T.vec4(tail, 1));
    const px = T.screenSize;
    const along = cb.xy.div(cb.w).sub(ca.xy.div(ca.w)).mul(px);
    const dir = T.normalize(along.add(T.vec2(1e-6, 0)));
    const across = T.vec2(dir.y.negate(), dir.x).div(px).mul(T.positionGeometry.y);
    const c = T.mix(ca, cb, T.positionGeometry.x);
    rainMat.vertexNode = T.vec4(c.xy.add(across.mul(c.w)), c.z, c.w);
    const rain = new THREE.Mesh(rainGeo, rainMat);

    // flakes: sprites with the soft flake image, 18 mm across at their distance
    const snowMat = new WGPU.PointsNodeMaterial({ size: 18, sizeAttenuation: true, map: flakeTexture(), transparent: true, opacity: 0.95, depthWrite: false, color: 0xf4f7ff });
    snowMat.positionNode = hide(snowBuf.element(T.instanceIndex).xyz);
    const snow = new THREE.Sprite(snowMat);
    snow.count = SNOW;
    [rain, snow].forEach((o) => {
      o.frustumCulled = false;
      o.raycast = () => {};
      o.visible = false;
      group.add(o);
    });

    let kind = 'none';
    let rate = 0;
    let time = 0;
    let seed = 0;
    let half = 15000;
    const centre = new THREE.Vector3();

    function run(dt, fill) {
      U.dt.value = dt;
      U.time.value = time;
      U.seed.value = (seed = (seed + 1) % 4096);
      U.anywhere.value = fill ? 1 : 0;
      U.eye.value.setFromMatrixPosition(stage.camera.matrixWorld);
      if (rain.visible || fill) renderer.compute(stepRain);
      if (snow.visible || fill) renderer.compute(stepSnow);
    }

    // the box follows the orbit target and grows with the distance; a jump fills it again
    function follow() {
      const t = stage.controls.target;
      const d = stage.camera.position.distanceTo(t);
      const h = Math.min(40000, Math.max(4000, d * 1.4));
      const moved = t.distanceTo(centre) > h * 0.5;
      if (Math.abs(h - half) / half > 0.35 || moved) {
        half = h;
        centre.copy(t);
        U.half.value = h;
        U.top.value = Math.min(25000, Math.max(5000, h * 0.9));
        U.centre.value.copy(t);
        run(0, true);
      }
    }

    function set(precip, windSpeed, to) {
      kind = precip.kind;
      rate = precip.rate;
      U.wind.value.set(to[0] * windSpeed * 1000, to[1] * windSpeed * 1000);
      const rainy = kind === 'rain' || kind === 'drizzle';
      rain.visible = rainy && rate > 0;
      snow.visible = kind === 'snow' && rate > 0;
      rainGeo.instanceCount = Math.max(1, Math.round(RAIN * Math.min(1, Math.sqrt(rate / 10))));
      snow.count = Math.max(1, Math.round(SNOW * Math.min(1, Math.sqrt(rate / 4))));
      U.fall.value = kind === 'drizzle' ? 4500 : 8000;
      U.streak.value = kind === 'drizzle' ? 0.018 : 0.03;
      rainMat.opacity = kind === 'drizzle' ? 0.22 : 0.32;
      follow();
      run(0, false);
    }

    function tick(dt) {
      if (!rain.visible && !snow.visible) return false;
      follow();
      if (reduced) {
        run(0, false);
        return false;
      }
      time += dt;
      run(dt, false);
      return true;
    }

    centre.copy(stage.controls.target);
    U.centre.value.copy(centre);
    run(0, true);
    return { group, set, tick, active: () => rain.visible || snow.visible };
  }

  return { create };
})();
