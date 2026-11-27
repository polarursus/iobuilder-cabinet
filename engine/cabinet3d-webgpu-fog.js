window.Wiring = window.Wiring || {};

// Height fog with lamp halos of the rendered view on WebGPU, cabinet3d-fog.js in TSL (same
// constants), applied in the frame pipeline after the occlusion: the depth of each pixel gives
// the ray from the camera, along which an exponential height fog (density at the ground, falloff
// with height) is integrated in closed form; the light it scatters is the fog colour plus the
// sun, stronger looking towards it. Lamps (the MAX nearest the camera) glow through the fog: a
// halo round the point of the ray closest to each lamp, in front of the surface, growing with
// the fog. The sky takes only the fog of a short path (it holds its own haze).
//   create() -> { apply(colour, depth, sky) -> node, update(camera, look, groundY, sunDir, lamps) }
//   lamps: [{ position: THREE.Vector3 (world), colour: THREE.Color, radius (mm), power }]
Wiring.cabinet3dWebgpuFog = (function () {
  'use strict';

  const MAX = 16;

  function create() {
    const T = window.THREE_GPU.TSL;
    const U = {
      invProj: T.uniform(new THREE.Matrix4()), camWorld: T.uniform(new THREE.Matrix4()), camPos: T.uniform(new THREE.Vector3()),
      density: T.uniform(0), falloff: T.uniform(1e-6), groundY: T.uniform(0), sunAmt: T.uniform(0), glow: T.uniform(0),
      fogColour: T.uniform(new THREE.Color()), sunDir: T.uniform(new THREE.Vector3(0, 1, 0)), sunColour: T.uniform(new THREE.Color()),
      lampCount: T.uniform(0, 'int')
    };
    const lampValues = Array.from({ length: MAX }, () => new THREE.Vector4());
    const colourValues = Array.from({ length: MAX }, () => new THREE.Vector3());
    const lamps = T.uniformArray(lampValues, 'vec4');
    const lampColours = T.uniformArray(colourValues, 'vec3');

    function apply(colour, depth, sky) {
      return T.Fn(() => {
        const view = T.getViewPosition(T.uv(), depth, U.invProj);
        const wp = U.camWorld.mul(T.vec4(view, 1)).xyz;
        const rd = wp.sub(U.camPos);
        const dist = T.select(sky, T.float(2e5), T.length(rd)).toVar();
        const dir = rd.div(T.max(T.length(rd), 1e-3)).toVar();
        const base = U.density.mul(T.exp(U.falloff.negate().mul(T.max(U.camPos.y.sub(U.groundY), 0))));
        const k = U.falloff.mul(dir.y);
        const tau = T.select(T.abs(k).greaterThan(1e-12), base.mul(T.float(1).sub(T.exp(k.negate().mul(dist)))).div(k), base.mul(dist));
        const tr = T.exp(T.max(tau, 0).negate());
        const mu = T.max(T.dot(dir, U.sunDir), 0);
        const inscatter = U.fogColour.add(U.sunColour.mul(U.sunAmt).mul(T.pow(mu, 10).mul(0.85).add(0.15)));
        const c = colour.mul(tr).add(inscatter.mul(T.float(1).sub(tr))).toVar();
        T.Loop(MAX, ({ i }) => {
          T.If(T.int(i).greaterThanEqual(U.lampCount), () => { T.Break(); });
          const L = lamps.element(i);
          const lp = L.xyz.sub(U.camPos);
          const t = T.dot(lp, dir);
          const r = L.w;
          T.If(t.greaterThan(0).and(t.lessThanEqual(dist.add(r))), () => {
            const d2 = T.max(T.dot(lp, lp).sub(t.mul(t)), 0);
            const thick = T.float(1).sub(T.exp(U.density.mul(t).mul(4).negate()));
            const halo = T.exp(d2.negate().div(r.mul(r))).mul(U.glow.add(thick)).add(T.exp(d2.negate().div(r.mul(r).mul(0.04))).mul(U.glow));
            c.addAssign(lampColours.element(i).mul(halo));
          });
        });
        return c;
      })();
    }

    const order = [];
    function update(camera, look, groundY, sunDir, list) {
      U.invProj.value.copy(camera.projectionMatrixInverse);
      U.camWorld.value.copy(camera.matrixWorld);
      U.camPos.value.setFromMatrixPosition(camera.matrixWorld);
      U.density.value = look.fog.density;
      U.falloff.value = look.fog.falloff;
      U.groundY.value = groundY;
      U.fogColour.value.setRGB(look.fog.colour[0], look.fog.colour[1], look.fog.colour[2]);
      U.sunDir.value.copy(sunDir);
      U.sunColour.value.setRGB(look.sun.colour[0], look.sun.colour[1], look.sun.colour[2]).multiplyScalar(look.sun.intensity);
      U.sunAmt.value = 1;
      U.glow.value = 0.12 * (look.lights || 0);
      // the nearest lamps to the camera, when they are lit
      order.length = 0;
      const lit = list && look.lights > 0.01 ? list : [];
      for (let i = 0; i < lit.length; i++) order.push(i);
      const p = U.camPos.value;
      order.sort((a, b) => lit[a].position.distanceToSquared(p) - lit[b].position.distanceToSquared(p));
      const n = Math.min(MAX, order.length);
      for (let k = 0; k < n; k++) {
        const L = lit[order[k]];
        lampValues[k].set(L.position.x, L.position.y, L.position.z, L.radius);
        colourValues[k].set(L.colour.r, L.colour.g, L.colour.b).multiplyScalar(L.power * look.lights);
      }
      U.lampCount.value = n;
    }

    return { apply, update, MAX };
  }

  return { create };
})();
