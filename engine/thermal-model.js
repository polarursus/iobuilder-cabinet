window.Wiring = window.Wiring || {};

// Lumped thermal model of the enclosure (no CFD). Nodes: the inside air, the plate with the
// devices (heat capacity, absorbs the sunlight through the door) and the outer surface of every
// exposed face. Each face carries the IEC/TR 60890 coefficient k * b (b by installation type);
// OUTER_SHARE of its resistance sits outside the wall and scales with the actual convection
// (natural, wind) and the long-wave exchange with the sky and the ground, so still air at room
// temperature without sun gives the IEC result. Covered faces exchange with the wall or the
// neighbour behind them, the floor not at all (IEC). Ventilation carries rho * cp * Q from the
// outside air. Temperatures in degC, lengths in m, flows in m3/s, heat in W.
Wiring.thermalModel = (function () {
  'use strict';

  const Sun = () => Wiring.thermalSun;
  const SIGMA = 5.670e-8;
  const GRAVITY = 9.81;
  const CP_AIR = 1006;
  const K0 = 273.15;
  const OUTER_SHARE = 0.4;
  const EPS_REF = 0.9;
  const H_CONTENTS = 4;
  const H_INSIDE_REF = 3;
  const B_FACTOR = { side: { exposed: 0.9, covered: 0.5, adjacent: 0.5 }, top: { exposed: 1.4, covered: 0.7 } };
  const C_FANS = 1.15;
  const STEP_S = 120;

  const rhoAir = (t) => 353 / (t + K0);
  const cube = (a, b) => Math.cbrt(a * a * a + b * b * b);

  // Natural convection on a face, laminar correlations for air: vertical 1.42 (dT/L)^0.25;
  // horizontal 1.32 where the warm side faces up, 0.59 where it faces down.
  function hNatural(face, dT, L) {
    const x = Math.max(Math.abs(dT), 0.5) / L;
    if (face.kind === 'side') return 1.42 * Math.pow(x, 0.25);
    const warmUp = face.tilt < 90 ? dT > 0 : dT < 0;
    return (warmUp ? 1.32 : 0.59) * Math.pow(x, 0.25);
  }

  // Forced convection of a laminar flat plate, h = 3.9 sqrt(v / L).
  const hForced = (v, L) => (v > 0 ? 3.9 * Math.sqrt(v / L) : 0);

  function faces(cfg) {
    const e = cfg.enc;
    const inst = Wiring.thermalParams.INSTALLS[e.install];
    const side = (s) => (inst.sides === 'one' ? (s === e.adjacentSide ? 'adjacent' : 'exposed') : inst.sides);
    const { w, h, d } = e;
    const list = [
      { id: 'door', label: 'Door', kind: 'side', exposure: 'exposed', area: w * h, tilt: 90, az: e.azimuth, L: h },
      { id: 'back', label: 'Back', kind: 'side', exposure: inst.back, area: w * h, tilt: 90, az: e.azimuth + 180, L: h },
      { id: 'left', label: 'Left side', kind: 'side', exposure: side('left'), area: d * h, tilt: 90, az: e.azimuth + 90, L: h },
      { id: 'right', label: 'Right side', kind: 'side', exposure: side('right'), area: d * h, tilt: 90, az: e.azimuth - 90, L: h },
      { id: 'top', label: 'Top', kind: 'top', exposure: inst.top, area: w * d, tilt: 0, az: 0, L: (w * d) / (2 * (w + d)) },
      { id: 'bottom', label: 'Bottom', kind: 'floor', exposure: 'floor', area: w * d, tilt: 180, az: 0, L: (w * d) / (2 * (w + d)) }
    ];
    return list.map((f) => {
      const b = f.kind === 'floor' ? 0 : B_FACTOR[f.kind][f.exposure];
      const isDoor = f.id === 'door';
      const out = Object.assign(f, {
        b,
        K: e.k * b,
        alpha: isDoor ? e.door.alpha : e.alpha,
        eps: isDoor ? e.door.eps : e.eps,
        tau: isDoor ? e.door.tau : 0,
        shaded: !!e.shaded[f.id],
        C: e.wallJ * f.area
      });
      out.hRef = hNatural(out, 10, out.L) + 4 * EPS_REF * SIGMA * Math.pow(298.15, 3);
      out.skyView = (1 + Math.cos(out.tilt * Math.PI / 180)) / 2;
      return out;
    });
  }

  function ambientAt(cfg, hour) {
    const a = cfg.ambient;
    if (a.mode !== 'daily') return a.steady;
    const mean = (a.max + a.min) / 2;
    return mean + ((a.max - a.min) / 2) * Math.cos((2 * Math.PI * (hour - a.peakHour)) / 24);
  }

  // Outside conditions at a clock hour: air, sky and ground temperatures, wind and the
  // irradiance on every face.
  function environment(cfg, F, hour) {
    const tAmb = ambientAt(cfg, hour);
    const env = { hour, tAmb, tSky: tAmb, tGnd: tAmb, tAdj: tAmb + cfg.enc.adjacentRise, wind: cfg.wind, irr: {}, sun: null, ghi: 0 };
    F.forEach((f) => { env.irr[f.id] = 0; });
    if (!cfg.outdoor) return env;
    const S = Sun();
    const sun = S.position(cfg.site.lat, cfg.site.lon, cfg.site.utcOffset, cfg.site.doy, hour);
    let dni = 0;
    let dhi = 0;
    if (cfg.sun.mode === 'clear') {
      const cs = S.clearSky(cfg.site.month, sun.alt);
      dni = cs.dni * cfg.sun.strength;
      dhi = cs.dhi * cfg.sun.strength;
    } else if (cfg.sun.mode === 'fixed' && sun.alt > 0) {
      dni = cfg.sun.dni;
      dhi = cfg.sun.dhi;
    }
    env.sun = sun;
    env.ghi = sun.alt > 0 ? dni * Math.sin(sun.alt * Math.PI / 180) + dhi : 0;
    F.forEach((f) => {
      env.irr[f.id] = f.exposure === 'exposed' ? S.onFace(sun, dni, dhi, cfg.sun.albedo, f.tilt, f.az, f.shaded).total : 0;
    });
    const clearness = cfg.sun.mode === 'off' ? 0.15 : cfg.sun.mode === 'clear' ? Math.min(1, cfg.sun.strength) : 1;
    const airK = tAmb + K0;
    env.tSky = airK - (airK - S.skyTemperature(airK)) * clearness - K0;
    env.tGnd = tAmb + cfg.sun.groundRise * Math.min(1, env.ghi / 800);
    return env;
  }

  // Operating point of the fans against the outlet opening: linear fan curve
  // p = pmax (1 - Q / Qmax) against p = rho / 2 (Q / (cd A))^2, then the filter share.
  function fanFlow(a, rho) {
    const qMax = a.fanCount * a.fanFlow;
    if (qMax <= 0 || a.outlet <= 0) return 0;
    if (!(a.fanPmax > 0)) return qMax * a.filter;
    const cdA = a.cd * a.outlet;
    const k2 = (0.5 * rho) / (cdA * cdA);
    const k1 = a.fanPmax / qMax;
    return ((-k1 + Math.sqrt(k1 * k1 + 4 * k2 * a.fanPmax)) / (2 * k2)) * a.filter;
  }

  // Airflow through the enclosure: fans (fanShare = share of the time they run, or a forced
  // value), stack effect through the inlet and the outlet in series, and wind; combined in
  // quadrature.
  function flows(cfg, tAir, env, fanShare, forced) {
    const a = cfg.air;
    const rho = rhoAir(tAir);
    let qForced = 0;
    if (typeof forced === 'number') qForced = forced;
    else if (a.mode === 'fans' && fanShare > 0) qForced = fanShare * fanFlow(a, rho);
    let qNatural = 0;
    if (a.mode !== 'sealed' && a.inlet > 0 && a.outlet > 0) {
      const aEff = 1 / Math.sqrt(1 / (a.inlet * a.inlet) + 1 / (a.outlet * a.outlet));
      const stack = a.cd * aEff * Math.sqrt((2 * GRAVITY * a.ventHeight * Math.max(0, tAir - env.tAmb)) / (tAir + K0));
      const wind = a.cd * aEff * env.wind * Math.sqrt(a.windCp);
      qNatural = Math.hypot(stack, wind);
    }
    return { forced: qForced, natural: qNatural, total: Math.hypot(qForced, qNatural), rho };
  }

  function solveLinear(M, r) {
    const n = r.length;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      [M[c], M[p]] = [M[p], M[c]];
      [r[c], r[p]] = [r[p], r[c]];
      for (let i = c + 1; i < n; i++) {
        const f = M[i][c] / M[c][c];
        if (!f) continue;
        for (let j = c; j < n; j++) M[i][j] -= f * M[c][j];
        r[i] -= f * r[c];
      }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let s = r[i];
      for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
      x[i] = s / M[i][i];
    }
    return x;
  }

  // Conductances and heat inputs at temperatures T (node 0 air, 1 contents, 2.. exposed faces).
  function assemble(cfg, F, env, T, flow, fanShare) {
    const ex = F.filter((f) => f.exposure === 'exposed');
    const n = 2 + ex.length;
    const links = [];
    const bounds = [];
    const Q = new Array(n).fill(0);
    const e = cfg.enc;
    const vInside = (flow.total + cfg.air.circulation) / (e.h * e.d);
    const fIn = cube(H_INSIDE_REF, hForced(vInside, e.w)) / H_INSIDE_REF;
    links.push([0, 1, H_CONTENTS * cfg.model.contentsArea * fIn]);
    const skyK = env.tSky + K0;
    const gndK = env.tGnd + K0;
    const parts = { solarAbs: 0, solarIn: 0 };
    ex.forEach((f, i) => {
      const node = 2 + i;
      links.push([0, node, ((f.area * f.K) / (1 - OUTER_SHARE)) * fIn]);
      const gScale = (f.area * f.K) / OUTER_SHARE / f.hRef;
      const sK = T[node] + K0;
      const hc = cube(hNatural(f, T[node] - env.tAmb, f.L), hForced(env.wind, e.w));
      const hSky = f.eps * SIGMA * f.skyView * (sK * sK + skyK * skyK) * (sK + skyK);
      const hGnd = f.eps * SIGMA * (1 - f.skyView) * (sK * sK + gndK * gndK) * (sK + gndK);
      bounds.push([node, gScale * hc, env.tAmb], [node, gScale * hSky, env.tSky], [node, gScale * hGnd, env.tGnd]);
      const irr = env.irr[f.id] || 0;
      Q[node] += f.alpha * irr * f.area;
      Q[1] += f.tau * irr * f.area;
      parts.solarAbs += f.alpha * irr * f.area;
      parts.solarIn += f.tau * irr * f.area;
    });
    F.filter((f) => f.exposure === 'covered' || f.exposure === 'adjacent').forEach((f) => bounds.push([0, f.area * f.K, env.tAdj]));
    bounds.push([0, flow.rho * CP_AIR * flow.total, env.tAmb]);
    const fanHeat = fanShare * cfg.fanHeat;
    Q[0] += cfg.heat.inside + fanHeat - cfg.air.coolingW;
    return { n, links, bounds, Q, parts: Object.assign(parts, { fanHeat }) };
  }

  function solveStep(sys, C, dt, Told) {
    const n = sys.n;
    const M = Array.from({ length: n }, () => new Array(n).fill(0));
    const r = sys.Q.slice();
    sys.links.forEach(([i, j, g]) => {
      M[i][i] += g;
      M[j][j] += g;
      M[i][j] -= g;
      M[j][i] -= g;
    });
    sys.bounds.forEach(([i, g, t]) => {
      M[i][i] += g;
      r[i] += g * t;
    });
    if (dt) {
      for (let i = 0; i < n; i++) {
        M[i][i] += C[i] / dt;
        r[i] += (C[i] / dt) * Told[i];
      }
    }
    return solveLinear(M, r);
  }

  function capacities(cfg, F) {
    const e = cfg.enc;
    const airC = rhoAir(25) * CP_AIR * e.w * e.h * e.d * 0.8;
    return [airC, cfg.model.contentsJ].concat(F.filter((f) => f.exposure === 'exposed').map((f) => f.C));
  }

  // Air temperature at a relative height z (0 floor, 1 roof): IEC/TR 60890 straight line through
  // the mean rise at mid-height and c times it at the top.
  function airAt(tAir, tAmb, c, z) {
    return tAir + Math.max(0, tAir - tAmb) * (c - 1) * ((z - 0.5) / 0.5);
  }

  function steadyAt(cfg, F, env, opts) {
    const o = opts || {};
    const fanShare = typeof o.fanShare === 'number' ? o.fanShare : 1;
    const n = 2 + F.filter((f) => f.exposure === 'exposed').length;
    let T = new Array(n).fill(env.tAmb + 5);
    let sys = null;
    let flow = null;
    for (let it = 0; it < 500; it++) {
      flow = flows(cfg, T[0], env, fanShare, o.forced);
      sys = assemble(cfg, F, env, T, flow, fanShare);
      const next = solveStep(sys, null, 0, null);
      let delta = 0;
      T = T.map((t, i) => {
        delta = Math.max(delta, Math.abs(next[i] - t));
        return t + 0.6 * (next[i] - t);
      });
      if (delta < 1e-5) break;
    }
    const c = o.c || cfg.model.c;
    const ex = F.filter((f) => f.exposure === 'exposed');
    const tAir = T[0];
    const vent = flow.rho * CP_AIR * flow.total * (tAir - env.tAmb);
    const walls = sys.links.filter(([i, j]) => i === 0 && j > 1).reduce((a, [, j, g]) => a + g * (tAir - T[j]), 0)
      + sys.bounds.filter(([i], k) => i === 0 && k < sys.bounds.length - 1).reduce((a, [, g, t]) => a + g * (tAir - t), 0);
    return {
      hour: env.hour,
      tAmb: env.tAmb,
      tSky: env.tSky,
      tAir,
      tTop: airAt(tAir, env.tAmb, c, 1),
      tBottom: airAt(tAir, env.tAmb, c, 0),
      tContents: T[1],
      c,
      fanShare,
      flow,
      sun: env.sun,
      ghi: env.ghi,
      faces: F.map((f) => {
        const i = ex.indexOf(f);
        return { id: f.id, label: f.label, exposure: f.exposure, b: f.b, area: f.area, irr: env.irr[f.id] || 0, tSurf: i >= 0 ? T[2 + i] : null };
      }),
      heat: { devices: cfg.heat.inside, fan: sys.parts.fanHeat, solarAbs: sys.parts.solarAbs, solarIn: sys.parts.solarIn, cooling: cfg.air.coolingW, vent, walls },
      T
    };
  }

  // Steady state with the fan thermostat: the fans run the share of the time that holds the air
  // at the set point (none if the air stays below it without them, all if it passes it with
  // them), as the average of the on and off cycles.
  function steady(cfg, F, env, opts) {
    const o = opts || {};
    const th = cfg.air.thermostat;
    if (cfg.air.mode !== 'fans' || typeof o.forced === 'number' || th === null || th === undefined) return steadyAt(cfg, F, env, o);
    const at = (share) => steadyAt(cfg, F, env, Object.assign({}, o, { fanShare: share }));
    const off = at(0);
    if (off.tAir <= th) return off;
    const on = at(1);
    if (on.tAir >= th) return on;
    let lo = 0;
    let hi = 1;
    let best = on;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      const s = at(mid);
      if (s.tAir > th) lo = mid;
      else {
        hi = mid;
        best = s;
      }
    }
    return best;
  }

  function hottestHour(cfg, F) {
    if (cfg.values.evalHour !== null && cfg.values.evalHour !== undefined) return cfg.values.evalHour;
    if (!cfg.outdoor && cfg.ambient.mode !== 'daily') return 12;
    let best = 0;
    let bestT = -Infinity;
    for (let h = 0; h < 24; h++) {
      const s = steady(cfg, F, environment(cfg, F, h));
      if (s.tTop > bestT) {
        bestT = s.tTop;
        best = h;
      }
    }
    return best;
  }

  // 24 h with the daily air and sun cycle, implicit Euler; the first day settles the heat
  // capacities and the second is recorded every 10 minutes.
  function transient(cfg, F, ratings) {
    const C = capacities(cfg, F);
    const perDay = Math.round(86400 / STEP_S);
    const every = Math.round(600 / STEP_S);
    let T = steady(cfg, F, environment(cfg, F, 0)).T;
    const fans = cfg.air.mode === 'fans';
    const th = fans ? cfg.air.thermostat : null;
    const rec = { hour: [], tAmb: [], tAir: [], tTop: [], tBottom: [], tContents: [], tSurfMax: [], solar: [], flow: [], fanShare: [], devices: {} };
    ratings.forEach((r) => { rec.devices[r.ref] = []; });
    const stepWith = (env, Tnow, share) => {
      const flow = flows(cfg, Tnow[0], env, share);
      const sys = assemble(cfg, F, env, Tnow, flow, share);
      return { T: solveStep(sys, C, STEP_S, Tnow), flow, sys, share };
    };
    for (let step = 1; step <= 2 * perDay; step++) {
      const hour = ((step * STEP_S) / 3600) % 24;
      const env = environment(cfg, F, hour);
      let next;
      if (th === null || th === undefined) {
        next = stepWith(env, T, fans ? 1 : 0);
      } else {
        // The share of the step the fans run to end it at the set point (on/off averaged).
        const off = stepWith(env, T, 0);
        if (off.T[0] <= th) next = off;
        else {
          const on = stepWith(env, T, 1);
          next = on.T[0] >= th ? on : stepWith(env, T, (off.T[0] - th) / (off.T[0] - on.T[0]));
        }
      }
      const { flow, sys } = next;
      T = next.T;
      if (step > perDay && (step - perDay) % every === 0) {
        rec.hour.push(((step - perDay) * STEP_S) / 3600);
        rec.tAmb.push(env.tAmb);
        rec.tAir.push(T[0]);
        rec.tTop.push(airAt(T[0], env.tAmb, cfg.model.c, 1));
        rec.tBottom.push(airAt(T[0], env.tAmb, cfg.model.c, 0));
        rec.tContents.push(T[1]);
        rec.tSurfMax.push(T.length > 2 ? Math.max(...T.slice(2)) : null);
        rec.solar.push(sys.parts.solarAbs + sys.parts.solarIn);
        rec.flow.push(flow.total * 3600);
        rec.fanShare.push(next.share);
        ratings.forEach((r) => rec.devices[r.ref].push(airAt(T[0], env.tAmb, cfg.model.c, r.z)));
      }
    }
    return rec;
  }

  function interpolate(points, t) {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      if (t <= points[i][0]) {
        const [t0, v0] = points[i - 1];
        const [t1, v1] = points[i];
        return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
      }
    }
    return points[points.length - 1][1];
  }

  // Each device against its rating: the peak and the lowest local air of the 24 h run.
  function checkDevices(cfg, st, tr) {
    const vMean = st.flow.total / (cfg.enc.h * cfg.enc.d);
    return cfg.ratings.map((r) => {
      const series = tr.devices[r.ref];
      const peak = Math.max(...series);
      const low = Math.min(...series);
      const steadyT = airAt(st.tAir, st.tAmb, st.c, r.z);
      const cap = r.derate ? interpolate(r.derate, peak) : 1;
      const reasons = [];
      let level = 0;
      const flag = (lv, text) => {
        level = Math.max(level, lv);
        reasons.push(text);
      };
      if (peak > r.max) flag(2, `above its ${r.max} °C maximum`);
      else if (peak > r.max - 5) flag(1, `less than 5 K below its ${r.max} °C maximum`);
      if (low < r.min) flag(2, `below its ${r.min} °C minimum`);
      else if (low < r.min + 5) flag(1, `less than 5 K above its ${r.min} °C minimum`);
      if (r.derate && cap < 1 - 1e-9) {
        if (r.load !== null && r.load > cap + 1e-9) flag(2, `load ${Math.round(r.load * 100)} % above the derated ${Math.round(cap * 100)} %`);
        else flag(1, `derated to ${Math.round(cap * 100)} %${r.load !== null ? `, load ${Math.round(r.load * 100)} %` : ''}`);
      }
      if (r.airflow && vMean < r.airflow) flag(1, `mean airflow ${vMean.toFixed(2)} m/s, needs ${r.airflow} m/s at the device (not modelled locally)`);
      if (r.maxRate) {
        let rate = 0;
        for (let i = 1; i < series.length; i++) rate = Math.max(rate, Math.abs(series[i] - series[i - 1]) / 10);
        if (rate > r.maxRate) flag(1, `air changes up to ${rate.toFixed(2)} K/min (limit ${r.maxRate})`);
      }
      return Object.assign({}, r, { peak, low, steady: steadyT, cap, margin: r.max - peak, level, status: ['ok', 'warn', 'fail'][level], reasons });
    });
  }

  // Airflow that holds the air at the top at the limit at the steady-state hour (bisection).
  function requiredFlow(cfg, F, env) {
    const limit = cfg.air.limit;
    const c = cfg.model.cAuto ? C_FANS : cfg.model.c;
    const top = (q) => steady(cfg, F, env, { forced: q, c }).tTop;
    if (top(0) <= limit) return { q: 0, limit, tAmb: env.tAmb };
    if (limit <= env.tAmb + 0.05 || top(1) > limit) return { q: Infinity, limit, tAmb: env.tAmb };
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (top(mid) > limit) lo = mid;
      else hi = mid;
    }
    return { q: hi, limit, tAmb: env.tAmb };
  }

  // IEC/TR 60890 hand calculation for still air without sun: dT = P / (k Ae) and the fan
  // airflow V = 3.1 (P - k Ae dT) / dT for the limit at the warmest air, with the model's
  // result for the same case beside it.
  function iec(cfg, F) {
    const Ae = F.reduce((a, f) => a + f.b * f.area, 0);
    const P = cfg.heat.inside + cfg.fanHeat;
    const k = cfg.enc.k;
    const delta = P / (k * Ae);
    const tAmb = cfg.ambient.mode === 'daily' ? cfg.ambient.max : cfg.ambient.steady;
    const dLimit = cfg.air.limit - tAmb;
    const fan = dLimit > 0 ? Math.max(0, (3.1 * (P - k * Ae * dLimit)) / dLimit) : Infinity;
    const ref = Object.assign({}, cfg, {
      outdoor: false,
      wind: 0,
      ambient: { mode: 'steady', steady: tAmb },
      air: Object.assign({}, cfg.air, { mode: 'sealed', coolingW: 0, circulation: 0 }),
      heat: Object.assign({}, cfg.heat, { inside: P }),
      fanHeat: 0
    });
    const refFaces = faces(ref);
    const st = steadyAt(ref, refFaces, environment(ref, refFaces, 12), { fanShare: 0 });
    return {
      Ae,
      P,
      k,
      delta,
      tAmb,
      dLimit,
      fan,
      modelDelta: st.tAir - st.tAmb,
      terms: F.filter((f) => f.b > 0).map((f) => ({ id: f.id, label: f.label, exposure: f.exposure, b: f.b, area: f.area }))
    };
  }

  function run(cfg) {
    const F = faces(cfg);
    const hour = hottestHour(cfg, F);
    const env = environment(cfg, F, hour);
    const st = steady(cfg, F, env);
    const tr = transient(cfg, F, cfg.ratings);
    const devices = checkDevices(cfg, st, tr);
    return {
      hour,
      faces: F,
      steady: st,
      transient: tr,
      devices,
      required: requiredFlow(cfg, F, env),
      iec: iec(cfg, F)
    };
  }

  return { run, faces, environment, steady, flows, fanFlow, ambientAt, airAt, iec, requiredFlow };
})();
