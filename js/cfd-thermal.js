globalThis.Wiring = globalThis.Wiring || {};

// Heat exchange between the resolved air and everything the grid does not resolve: the
// enclosure walls, the mounting plate and the devices. Each is a node with its own
// temperature; the air cells next to it receive the convective part.
//   walls: one node per wall element (inner surface); outward through the wall resistance and
//     the outer film (convection plus long-wave radiation, sol-air temperature for the sun).
//   plate: a conducting sheet, one node per cell column, coupled to the air in front, to the
//     back wall behind it (gap conduction plus radiation) and laterally to its neighbours.
//   devices: one node each; heat leaves by convection to the air cells around it (fins as an
//     area factor), by radiation and by conduction into the plate under it.
// Interior radiation is not resolved surface to surface: device radiation is spread over the
// radiating surfaces (walls and the plate front) by area times emissivity, and each of them
// exchanges radiation with their common mean radiant temperature. The inner film comes from
// the same natural/forced convection correlations as the lumped model, with the local air
// speed of the grid; the grid itself does not resolve wall boundary layers.
Wiring.cfdThermal = (function () {
  'use strict';

  const P = () => Wiring.cfdProps;
  const ORIENT_IN = ['side', 'side', 'up', 'down', 'side', 'side'];
  const ORIENT_OUT = ['side', 'side', 'down', 'up', 'side', 'side'];
  const PLATE_SWEEPS = 8;
  const SOR = 1.6;

  function faceDefaults(spec, f, size) {
    const s = spec || {};
    const axis = f >> 1;
    const plane = [0, 1, 2].filter((a) => a !== axis);
    const L = axis === 1 ? (size[plane[0]] * size[plane[1]]) / (2 * (size[plane[0]] + size[plane[1]])) : size[1];
    const outer = Object.assign({ orient: ORIENT_OUT[f], L, eps: 0.9, wind: 0, absorbed: 0, scale: 1 }, s.outer || {});
    return {
      type: s.type || 'wall',
      T: s.T,
      slip: !!s.slip,
      inner: Object.assign({ orient: ORIENT_IN[f], L, eps: 0.9 }, s.inner || {}),
      wall: Object.assign({ R: 0.02, C: 0 }, s.wall || {}),
      outer
    };
  }

  function create(g, vox, scene, fluidProps, opts) {
    const props = P();
    const o = opts || {};
    const amb = scene.ambient || { T: 25 };
    const faces = Wiring.cfdGrid.FACES.map((name, f) => faceDefaults(scene.faces && scene.faces[name], f, g.size));
    const W = vox.walls;
    const PL = vox.plate;
    const srcs = (scene.sources || []).map((s, n) => Object.assign({
      watts: 0, areaFactor: 1, eps: 0.85, view: 0.7, plateG: 0, capacity: 0, L: 0.1
    }, s, { contact: vox.sources[n] }));
    const plate = scene.plate ? Object.assign({ k: 50, t: 0.002, rhoC: 7850 * 460, eps: 0.3, gBack: null }, scene.plate) : null;
    const rhoCp = fluidProps.rhoCp;
    const V = g.cellVolume;
    const tInit = typeof o.tInit === 'number' ? o.tInit : amb.T;

    const tWall = new Float64Array(W.count).fill(tInit);
    const hIn = new Float64Array(W.count).fill(3);
    const uOut = new Float64Array(W.count);
    const tOut = new Float64Array(W.count).fill(amb.T);
    const qWallOut = new Float64Array(W.count);
    const tPlate = new Float64Array(PL.count || 0).fill(tInit);
    const hPlate = new Float64Array(PL.count || 0).fill(3);
    const qPlateDev = new Float64Array(PL.count || 0);
    const tDev = new Float64Array(srcs.length).fill(tInit);
    const devOut = srcs.map(() => ({ conv: 0, rad: 0, plate: 0, tAdj: tInit, tAdjMax: tInit, vAdj: 0, h: 0 }));
    let tMrt = tInit;
    let capScale = o.mode === 'transient' ? 1 : 0;

    // Sunlight through the door: each device takes the share of its front-view footprint on the
    // plate, the plate the rest, spread evenly.
    const contents = scene.contentsHeat || 0;
    const extraDev = new Float64Array(srcs.length);
    let plateExtra = 0;
    if (contents > 0) {
      const pa = plate ? (plate.max[0] - plate.min[0]) * (plate.max[1] - plate.min[1]) : 0;
      let shared = 0;
      srcs.forEach((s, n) => {
        const fp = s.footprint;
        const a = fp && pa > 0 ? Math.min(pa, (fp.max[0] - fp.min[0]) * (fp.max[1] - fp.min[1])) / pa : 0;
        extraDev[n] = contents * a;
        shared += extraDev[n];
      });
      if (shared > contents) extraDev.forEach((x, n) => { extraDev[n] = (x * contents) / shared; });
      const rest = Math.max(0, contents - Math.min(shared, contents));
      if (PL.count) plateExtra = rest / PL.count;
      else if (srcs.length) srcs.forEach((s, n) => { extraDev[n] += rest / srcs.length; });
    }
    const pIn = srcs.reduce((a, s) => a + s.watts, 0) + contents + (scene.poolHeat || 0);
    const plateArea = g.hx * g.hy;
    const gLatX = plate ? (plate.k * plate.t * g.hy) / g.hx : 0;
    const gLatY = plate ? (plate.k * plate.t * g.hx) / g.hy : 0;

    // Outer film of a wall element: convection and long-wave radiation to the surroundings,
    // combined into one coefficient and an equivalent outside temperature (sol-air).
    function outerFilm(e, ts) {
      const f = W.face[e];
      const sp = faces[f];
      const ou = sp.outer;
      if (typeof ou.U === 'number') {
        uOut[e] = ou.U * ou.scale;
        tOut[e] = typeof ou.tEq === 'number' ? ou.tEq : amb.T;
        return;
      }
      const tAir = typeof ou.tAir === 'number' ? ou.tAir : amb.T;
      const tRad = typeof ou.tRad === 'number' ? ou.tRad : tAir;
      // The outer surface sits between the inner node and the outside; its temperature is
      // estimated from the last inner temperature for the film coefficients.
      const hc = props.hMixed(ou.orient, ts - tAir, ou.wind, ou.L);
      const hr = props.hRadiation(ou.eps, ts, tRad);
      const hOut = (hc + hr) * ou.scale;
      uOut[e] = 1 / (sp.wall.R + 1 / hOut);
      tOut[e] = (hc * tAir + hr * tRad + ou.absorbed) / (hc + hr);
    }

    function gBack(p) {
      if (plate.gBack !== null && plate.gBack !== undefined) return plate.gBack;
      const e = PL.back[p];
      const tb = e >= 0 ? tWall[e] : tPlate[p];
      const gap = Math.max(plate.z / 1000, 0.003);
      const epsB = e >= 0 ? faces[4].inner.eps : 0.9;
      return fluidProps.k / gap + props.hRadiation(props.epsParallel(plate.eps, epsB), tPlate[p], tb);
    }

    // Fills q (W per cell) with the heat into the air and updates every node. speed: air speed
    // per cell; dt only matters in transient mode.
    function sources(T, speed, q, dt) {
      q.fill(0);
      const cap = capScale > 0 && dt > 0 ? 1 / dt : 0;
      // Radiant pool: weights area * emissivity * h_r over walls facing air and the plate front.
      let poolW = 0;
      let poolWT = 0;
      for (let e = 0; e < W.count; e++) {
        if (W.plate[e] >= 0 || faces[W.face[e]].type === 'fixed') continue;
        const wgt = W.area[e] * props.hRadiation(faces[W.face[e]].inner.eps, tWall[e], tMrt);
        poolW += wgt;
        poolWT += wgt * tWall[e];
      }
      for (let p = 0; p < PL.count; p++) {
        if (PL.front[p] < 0 || !vox.fluid[PL.front[p]]) continue;
        const wgt = plateArea * props.hRadiation(plate.eps, tPlate[p], tMrt);
        poolW += wgt;
        poolWT += wgt * tPlate[p];
      }
      if (poolW > 0) tMrt = poolWT / poolW;
      for (let e = 0; e < W.count; e++) {
        const sp = faces[W.face[e]];
        if (sp.type === 'adiabatic') {
          uOut[e] = 0;
          tOut[e] = amb.T;
        } else if (sp.type !== 'fixed') {
          outerFilm(e, tWall[e]);
        }
      }

      // Devices.
      let radTotal = qExtraPool();
      qPlateDev.fill(plateExtra);
      srcs.forEach((s, n) => {
        const c = s.contact;
        const out = devOut[n];
        const watts = s.watts + extraDev[n];
        if (!c.cells.length) {
          for (const [cell, wgt] of c.volume) q[cell] += watts * wgt;
          let ta = 0;
          for (const [cell, wgt] of c.volume) ta += T[cell] * wgt;
          out.tAdj = ta;
          out.tAdjMax = ta;
          out.conv = watts;
          out.rad = 0;
          out.plate = 0;
          tDev[n] = ta;
          return;
        }
        let aSum = 0;
        let taSum = 0;
        let vSum = 0;
        let tMax = -Infinity;
        for (let x = 0; x < c.cells.length; x++) {
          const a = c.areas[x];
          const t = T[c.cells[x]];
          aSum += a;
          taSum += a * t;
          vSum += a * speed[c.cells[x]];
          if (t > tMax) tMax = t;
        }
        const tAdj = taSum / aSum;
        const vAdj = vSum / aSum;
        const hc = props.hMixed('side', tDev[n] - tAdj, vAdj, s.L);
        const hr = props.hRadiation(s.eps * s.view, tDev[n], tMrt);
        const gc = hc * s.areaFactor * aSum;
        const gr = hr * aSum;
        let tp = tDev[n];
        let gp = 0;
        if (s.plateG > 0 && c.plate.length) {
          tp = 0;
          for (let x = 0; x < c.plate.length; x++) tp += tPlate[c.plate[x]];
          tp /= c.plate.length;
          gp = s.plateG;
        }
        const cd = s.capacity * cap;
        const td = (watts + gc * tAdj + gr * tMrt + gp * tp + cd * tDev[n]) / (gc + gr + gp + cd);
        tDev[n] = td;
        const ghc = hc * s.areaFactor;
        let conv = 0;
        for (let x = 0; x < c.cells.length; x++) {
          const qq = ghc * c.areas[x] * (td - T[c.cells[x]]);
          q[c.cells[x]] += qq;
          conv += qq;
        }
        out.conv = conv;
        out.rad = gr * (td - tMrt);
        out.plate = gp * (td - tp);
        out.tAdj = tAdj;
        out.tAdjMax = tMax;
        out.vAdj = vAdj;
        out.h = hc;
        radTotal += out.rad;
        if (gp > 0) for (let x = 0; x < c.plate.length; x++) qPlateDev[c.plate[x]] += out.plate / c.plate.length;
      });
      // Radiation deposited per unit of (area * h_r * eps-weight).
      const depPer = poolW > 0 ? radTotal / poolW : 0;

      // Walls facing air.
      for (let e = 0; e < W.count; e++) {
        if (W.plate[e] >= 0) continue;
        const f = W.face[e];
        const sp = faces[f];
        const c = W.cell[e];
        if (sp.type === 'fixed') continue;
        const ta = T[c];
        const h = props.hMixed(sp.inner.orient, tWall[e] - ta, speed[c], sp.inner.L);
        hIn[e] = h;
        const hrw = props.hRadiation(sp.inner.eps, tWall[e], tMrt);
        const dep = depPer * hrw;
        const cw = sp.wall.C * cap;
        const ts = (h * ta + dep + hrw * tMrt + uOut[e] * tOut[e] + cw * tWall[e]) / (h + hrw + uOut[e] + cw);
        tWall[e] = ts;
        q[c] += h * W.area[e] * (ts - ta);
        qWallOut[e] = uOut[e] * W.area[e] * (ts - tOut[e]);
      }

      // Plate and the back wall behind it.
      if (plate && PL.count) {
        for (let p = 0; p < PL.count; p++) {
          const fc = PL.front[p];
          hPlate[p] = fc >= 0 && vox.fluid[fc] ? props.hMixed('side', tPlate[p] - T[fc], speed[fc], (plate.max[1] - plate.min[1]) / 1000) : 0;
        }
        const cp = plate.rhoC * plate.t * plateArea * cap;
        const told = cap > 0 ? Float64Array.from(tPlate) : null;
        const toldBack = cap > 0 ? Float64Array.from(PL.back, (e) => (e >= 0 ? tWall[e] : 0)) : null;
        for (let sweep = 0; sweep < PLATE_SWEEPS; sweep++) {
          for (let p = 0; p < PL.count; p++) {
            const fc = PL.front[p];
            const air = fc >= 0 && vox.fluid[fc];
            let num = qPlateDev[p];
            let den = 0;
            if (air) {
              const hp = hPlate[p] * plateArea;
              const hrw = props.hRadiation(plate.eps, tPlate[p], tMrt) * plateArea;
              num += hp * T[fc] + hrw * tMrt + depPer * hrw;
              den += hp + hrw;
            }
            const e = PL.back[p];
            const gb = gBack(p) * plateArea;
            if (e >= 0) {
              num += gb * tWall[e];
              den += gb;
            }
            for (let m = 0; m < 4; m++) {
              const nb = PL.nbr[4 * p + m];
              if (nb < 0) continue;
              const gl = m < 2 ? gLatX : gLatY;
              num += gl * tPlate[nb];
              den += gl;
            }
            if (cp > 0) {
              num += cp * told[p];
              den += cp;
            }
            const tNew = den > 0 ? num / den : tPlate[p];
            tPlate[p] += SOR * (tNew - tPlate[p]);
            if (e >= 0) {
              const cw = faces[4].wall.C * cap * W.area[e];
              const ua = uOut[e] * W.area[e];
              tWall[e] = (gb * tPlate[p] + ua * tOut[e] + (cw > 0 ? cw * toldBack[p] : 0)) / (gb + ua + cw);
              qWallOut[e] = ua * (tWall[e] - tOut[e]);
            }
          }
        }
        for (let p = 0; p < PL.count; p++) {
          const fc = PL.front[p];
          if (fc >= 0 && vox.fluid[fc]) q[fc] += hPlate[p] * plateArea * (tPlate[p] - T[fc]);
        }
      }
      return tMrt;
    }

    // Heat the caller adds straight into the radiant pool (sun through a window), W.
    function qExtraPool() {
      return scene.poolHeat || 0;
    }

    // Net heat leaving through the walls (W) and through every opening (enthalpy relative to
    // the outside air, W), plus the fan heat carried in.
    function balance(T, vel, patches, fanHeat) {
      let walls = 0;
      const perFace = new Float64Array(6);
      for (let e = 0; e < W.count; e++) {
        walls += qWallOut[e];
        perFace[W.face[e]] += qWallOut[e];
      }
      let vents = 0;
      let outFlow = 0;
      const perPatch = patches.map((p) => {
        const arr = vel[p.axis];
        let flow = 0;
        let enth = 0;
        for (let x = 0; x < p.face.length; x++) {
          const out = -p.inward * arr[p.face[x]] * p.faceArea;
          const tf = out > 0 ? T[p.cell[x]] : p.tIn;
          flow += out;
          enth += rhoCp * out * (tf - amb.T);
          if (out > 0) outFlow += out;
        }
        vents += enth;
        return { id: p.id, kind: p.kind, flow, enthalpy: enth };
      });
      const total = pIn + fanHeat;
      return { pIn: total, walls, vents: vents + fanHeat, perFace, perPatch, outFlow, imbalance: total - walls - (vents + fanHeat) };
    }

    // Uniform shift of every temperature that removes the global imbalance, for the steady
    // mode: the wall loss and the vent enthalpy both change by their conductance times the shift.
    function correct(T, fluid, imbalance, outFlow, relax) {
      let gTot = rhoCp * outFlow;
      for (let e = 0; e < W.count; e++) gTot += uOut[e] * W.area[e];
      if (!(gTot > 0)) return 0;
      const d = (relax * imbalance) / gTot;
      for (let c = 0; c < T.length; c++) if (fluid[c]) T[c] += d;
      for (let e = 0; e < W.count; e++) tWall[e] += d;
      for (let p = 0; p < tPlate.length; p++) tPlate[p] += d;
      for (let n = 0; n < tDev.length; n++) tDev[n] += d;
      tMrt += d;
      return d;
    }

    // Largest exchange rate of an air cell (1/s), a stability bound for the time step.
    function maxRate() {
      let m = 0;
      srcs.forEach((s, n) => {
        const c = s.contact;
        for (let x = 0; x < c.cells.length; x++) {
          const r = (Math.max(devOut[n].h, 3) * s.areaFactor * c.areas[x]) / (rhoCp * V);
          if (r > m) m = r;
        }
      });
      return m;
    }

    function setMode(mode) {
      capScale = mode === 'transient' ? 1 : 0;
    }

    return {
      sources,
      balance,
      correct,
      maxRate,
      setMode,
      faces,
      srcs,
      nodes: { tWall, tPlate, tDev, hIn, uOut, tOut, qWallOut, hPlate },
      devices: devOut,
      get tMrt() { return tMrt; },
      pIn
    };
  }

  return { create };
})();
