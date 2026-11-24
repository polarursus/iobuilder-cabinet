window.Wiring = window.Wiring || {};

// Falling rain and snow of the rendered 3D view (cabinet3d-render.js): drops as short streaks
// along their velocity, flakes as soft points that sway; both carried by the wind, in a box
// around the orbit target whose size follows the viewing distance. A particle that reaches the
// ground or leaves the box starts again at the top. The count follows the rate. Buffers are made
// once and nothing is allocated per frame; with prefers-reduced-motion they stand still.
//   create(stage, groundY) -> { group, set(precip, wind (m/s), windTo [x, z] world), tick(dt) }
Wiring.cabinet3dPrecip = (function () {
  'use strict';

  const RAIN = 6000;
  const SNOW = 7000;
  // No particle is drawn this close to the camera (mm): a flake or a streak right in front of
  // the lens would cover the frame and cost a whole screen of blending.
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
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const group = new THREE.Group();
    group.name = 'precipitation';
    const noRaycast = () => {};

    const rainPos = new Float32Array(RAIN * 6);
    const rainSeed = new Float32Array(RAIN * 3);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xb8c4d0, transparent: true, opacity: 0.32, depthWrite: false }));
    const snowPos = new Float32Array(SNOW * 3);
    const snowSeed = new Float32Array(SNOW * 4);
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 18, sizeAttenuation: true, map: flakeTexture(), transparent: true, opacity: 0.95, depthWrite: false, color: 0xf4f7ff }));
    [rain, snow].forEach((o) => {
      o.frustumCulled = false;
      o.raycast = noRaycast;
      o.visible = false;
      group.add(o);
    });

    let kind = 'none';
    let rate = 0;
    let wind = 0;
    const windTo = [1, 0];
    let half = 15000;
    let top = 12000;
    let time = 0;
    const centre = new THREE.Vector3();
    const eye = new THREE.Vector3();
    const near = (x, y, z) => {
      const dx = x - eye.x;
      const dy = y - eye.y;
      const dz = z - eye.z;
      return dx * dx + dy * dy + dz * dz < CLEAR * CLEAR;
    };

    const rnd = Math.random;
    function placeRain(i, anywhere) {
      rainSeed[3 * i] = centre.x + (rnd() * 2 - 1) * half;
      rainSeed[3 * i + 1] = anywhere ? groundY + rnd() * top : groundY + top * (0.85 + rnd() * 0.15);
      rainSeed[3 * i + 2] = centre.z + (rnd() * 2 - 1) * half;
    }
    function placeSnow(i, anywhere) {
      snowSeed[4 * i] = centre.x + (rnd() * 2 - 1) * half;
      snowSeed[4 * i + 1] = anywhere ? groundY + rnd() * top : groundY + top * (0.85 + rnd() * 0.15);
      snowSeed[4 * i + 2] = centre.z + (rnd() * 2 - 1) * half;
      snowSeed[4 * i + 3] = rnd() * 6.283;
    }

    function fill() {
      for (let i = 0; i < RAIN; i++) placeRain(i, true);
      for (let i = 0; i < SNOW; i++) placeSnow(i, true);
      write(0);
    }

    // Wrap a coordinate back into the box around the centre.
    const wrap = (v, c) => (v - c > half ? v - 2 * half : v - c < -half ? v + 2 * half : v);

    function write(dt) {
      eye.setFromMatrixPosition(stage.camera.matrixWorld);
      const fall = kind === 'drizzle' ? 4500 : 8000;
      const wx = windTo[0] * wind * 1000;
      const wz = windTo[1] * wind * 1000;
      if (rain.visible) {
        const n = rainGeo.drawRange.count / 2;
        const streak = kind === 'drizzle' ? 0.018 : 0.03;
        for (let i = 0; i < n; i++) {
          let x = rainSeed[3 * i] + wx * dt;
          let y = rainSeed[3 * i + 1] - fall * dt;
          let z = rainSeed[3 * i + 2] + wz * dt;
          if (y < groundY) {
            placeRain(i, false);
            x = rainSeed[3 * i];
            y = rainSeed[3 * i + 1];
            z = rainSeed[3 * i + 2];
          } else {
            x = wrap(x, centre.x);
            z = wrap(z, centre.z);
          }
          rainSeed[3 * i] = x;
          rainSeed[3 * i + 1] = y;
          rainSeed[3 * i + 2] = z;
          if (near(x, y, z)) y = groundY - 1e5;
          const o = 6 * i;
          rainPos[o] = x;
          rainPos[o + 1] = y;
          rainPos[o + 2] = z;
          rainPos[o + 3] = x - wx * streak;
          rainPos[o + 4] = y + fall * streak;
          rainPos[o + 5] = z - wz * streak;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
      if (snow.visible) {
        const n = snowGeo.drawRange.count;
        for (let i = 0; i < n; i++) {
          const ph = snowSeed[4 * i + 3];
          let x = snowSeed[4 * i] + (wx * 0.9 + Math.sin(time * 1.3 + ph) * 250) * dt;
          let y = snowSeed[4 * i + 1] - (900 + 300 * Math.sin(ph * 3.1)) * dt;
          let z = snowSeed[4 * i + 2] + (wz * 0.9 + Math.cos(time * 1.1 + ph) * 250) * dt;
          if (y < groundY) {
            placeSnow(i, false);
            x = snowSeed[4 * i];
            y = snowSeed[4 * i + 1];
            z = snowSeed[4 * i + 2];
          } else {
            x = wrap(x, centre.x);
            z = wrap(z, centre.z);
          }
          snowSeed[4 * i] = x;
          snowSeed[4 * i + 1] = y;
          snowSeed[4 * i + 2] = z;
          if (near(x, y, z)) y = groundY - 1e5;
          snowPos[3 * i] = x;
          snowPos[3 * i + 1] = y;
          snowPos[3 * i + 2] = z;
        }
        snowGeo.attributes.position.needsUpdate = true;
      }
    }

    // The box follows the orbit target and grows with the distance; a jump refills it.
    function follow() {
      const t = stage.controls.target;
      const d = stage.camera.position.distanceTo(t);
      const h = Math.min(40000, Math.max(4000, d * 1.4));
      const moved = t.distanceTo(centre) > h * 0.5;
      if (Math.abs(h - half) / half > 0.35 || moved) {
        half = h;
        top = Math.min(25000, Math.max(5000, h * 0.9));
        centre.copy(t);
        fill();
      }
    }

    function set(precip, windSpeed, to) {
      kind = precip.kind;
      rate = precip.rate;
      wind = windSpeed;
      windTo[0] = to[0];
      windTo[1] = to[1];
      const rainy = kind === 'rain' || kind === 'drizzle';
      rain.visible = rainy && rate > 0;
      snow.visible = kind === 'snow' && rate > 0;
      const share = Math.min(1, Math.sqrt(rate / 10));
      rainGeo.setDrawRange(0, Math.round(RAIN * share) * 2);
      snowGeo.setDrawRange(0, Math.round(SNOW * Math.min(1, Math.sqrt(rate / 4))));
      rain.material.opacity = kind === 'drizzle' ? 0.22 : 0.32;
      follow();
      write(0);
    }

    function tick(dt) {
      if (!rain.visible && !snow.visible) return false;
      follow();
      if (reduced) {
        write(0);
        return false;
      }
      time += dt;
      write(dt);
      return true;
    }

    centre.copy(stage.controls.target);
    fill();
    return { group, set, tick, active: () => rain.visible || snow.visible };
  }

  return { create };
})();
