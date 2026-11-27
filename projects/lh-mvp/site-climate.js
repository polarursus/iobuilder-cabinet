window.Wiring = window.Wiring || {};

// The outside environment of the site (the fields of Wiring.siteEnv) as inputs of the air
// study, in the page and in Node:
//   caseOf(env)       a case in the form of tower-network.js CASES (tAmb, rh, wind, sky, ground,
//                     plinth, sun, tSupply, dpIn) with the sun's direction in the site frame, the
//                     regime of the climate unit and its power from a box balance
//   network(env)      the stage 1 network at env, as the values the estimator calibrates
//   valuesOf(summary) the same values from a solver run summary (tools/sim/)
//   envOfCase(id)     the environment of a study case; params(env) the vector the estimator
//                     measures distances in
// The sun from the day, the hour and the place (scenery.js), dimmed by haze, fog and clouds; the
// sky temperature from the dew point and the cloud cover; rain and snow only as a stronger outside
// film. Not modelled: evaporation and snow on the walls, fog droplets on the pane, the sun on the
// box through its shield, wind direction.
Wiring.siteClimate = (function () {
  'use strict';

  const R = Math.PI / 180;
  // Box balance of the climate unit, from the 5 mm study (DECISIONS site-sim-final-*): the box
  // and the tower lose G W/K, the loads and fans give Q W, the sun on the shielded box S W per
  // W/m2 on the ground; the unit cools above 25.6 C and heats below 19.5 C at its intake (400 W),
  // -EB3 holds about 12 C at its intake when that is not enough.
  const BOX = { G: 9.7, Q: 121, S: 0.038, cool: 25.6, heat: 19.5, heatW: 400, eb3: 12, eb3Band: 7, eb3W: 475 };
  const LOOP = 40;
  // Air into the tower against the unit's intake (box) temperature: the unit's outlet and the
  // booster's heat.
  const SUPPLY_RISE = { cooling: -1.6, heating: 2.5, idle: 0.5, eb3: 0.5 };
  const KEYS = [
    { key: 'paneIn', label: 'Pane inside over the loop dew point', unit: 'K' },
    { key: 'paneOut', label: 'Pane outside over the outside dew point', unit: 'K' },
    { key: 'mirror', label: 'Mirror', unit: 'C' },
    { key: 'lens', label: 'Lens', unit: 'C' },
    { key: 'camera', label: 'Camera', unit: 'C' },
    { key: 'motor', label: 'Motor', unit: 'C' },
    { key: 'unitW', label: 'Climate unit (heat + / cool -)', unit: 'W' },
    { key: 'loop', label: 'Air loop', unit: 'm3/h' }
  ];
  const NOT_MODELLED = 'Rain and snow enter only as a stronger outside film (no evaporation, no snow on the walls); fog only through the sky and the sun; the sun on the box under its shield and the wind direction are left out.';

  const dewPoint = (t, rh) => {
    const g = Math.log(Math.max(rh, 1) / 100) + 17.62 * t / (243.12 + t);
    return 243.12 * g / (17.62 - g);
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const scenery = () => Wiring.scenery || {};
  // Environment of each study case (tower-network.js CASES) when scenery.js does not give one.
  const CASE_ENV = {
    'summer-peak': { dayOfYear: 222, hour: 17, tOut: 45, rh: 20, cloud: 0, precip: { kind: 'none', rate: 0 }, wind: 1, visibility: 30 },
    'summer-humid': { dayOfYear: 222, hour: 17, tOut: 32, rh: 70, cloud: 0.35, precip: { kind: 'none', rate: 0 }, wind: 1, visibility: 8 },
    'winter-night': { dayOfYear: 14, hour: 22, tOut: -20, rh: 80, cloud: 0, precip: { kind: 'none', rate: 0 }, wind: 5, visibility: 30 },
    'winter-fog': { dayOfYear: 344, hour: 20, tOut: 0, rh: 95, cloud: 1, precip: { kind: 'none', rate: 0 }, wind: 2, visibility: 0.12 }
  };
  // The moment of a local clock time (zone { utc, dst: 'eu' }) in 2026.
  function dateOf(dayOfYear, hour, zone) {
    if (Wiring.sunPosition.dateOf) return Wiring.sunPosition.dateOf(dayOfYear, hour, zone);
    const local = Date.UTC(2026, 0, 1) + (dayOfYear - 1) * 86400000 + hour * 3600000;
    let utc = local - (zone.utc || 0) * 3600000;
    const lastSunday = (m) => { const d = new Date(Date.UTC(2026, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
    if (zone.dst === 'eu' && utc >= lastSunday(2) && utc < lastSunday(9)) utc -= 3600000;
    return new Date(utc);
  }

  // Sun on the site: elevation, direction (site frame), direct normal, diffuse, on the ground and
  // on the window (towards -Z at home); null at night.
  function sunOf(env) {
    const S = Wiring.sunPosition;
    const sc = scenery();
    if (!S || !sc.location) return null;
    const date = dateOf(env.dayOfYear, env.hour, sc.timezone || { utc: 1, dst: 'eu' });
    const pos = S.position(sc.location.lat, sc.location.lon, date);
    const el = pos.elevation;
    if (el <= 0.5) return null;
    const s = Math.sin(el * R);
    const air = 1 / (s + 0.50572 * Math.pow(el + 6.07995, -1.6364));
    const vis = Math.max(env.visibility, 0.03);
    const haze = (0.6 + 0.4 * (1 - Math.exp(-vis / 15))) * Math.exp(-0.5 / vis);
    const wet = env.precip && env.precip.kind !== 'none' ? 0.9 : 0;
    const cloud = Math.max(env.cloud, wet);
    const dni = 1353 * Math.pow(0.7, Math.pow(air, 0.678)) * haze * Math.pow(1 - cloud, 1.5);
    const horiz = Math.max(1100 * Math.pow(s, 1.15) * haze * (1 - 0.75 * Math.pow(cloud, 3.4)), dni * s);
    const diffuse = horiz - dni * s;
    const dir = S.direction(pos.azimuth, el, sc.north || [0, 1]);
    const window = dni * Math.max(0, -dir[2]) + 0.5 * diffuse + 0.5 * 0.2 * horiz;
    return { elev: el, azimuth: pos.azimuth, dir, dni, diffuse, horiz, window };
  }

  // Climate unit and -EB3 from the box balance: the box temperature without them, then the
  // regime and the power (heat positive, cool negative).
  function unitOf(tOut, horiz) {
    const free = tOut + (BOX.Q + BOX.S * horiz) / BOX.G;
    if (free > BOX.cool) return { regime: 'cooling', W: -BOX.G * (free - BOX.cool), box: BOX.cool, eb3: 0 };
    if (free >= BOX.heat) return { regime: 'idle', W: 0, box: free, eb3: 0 };
    const need = BOX.G * (BOX.heat - free);
    if (need <= BOX.heatW) return { regime: 'heating', W: need, box: BOX.heat, eb3: 0 };
    // Unit at its 400 W: the box sinks; below -EB3's dial its band gives the rest.
    const atMax = free + BOX.heatW / BOX.G;
    if (atMax >= BOX.eb3) return { regime: 'heating', W: BOX.heatW, box: atMax, eb3: 0 };
    const gEb3 = BOX.eb3W / BOX.eb3Band;
    let box = (BOX.G * free + BOX.heatW + gEb3 * BOX.eb3) / (BOX.G + gEb3);
    let eb3 = gEb3 * (BOX.eb3 - box);
    if (eb3 > BOX.eb3W) {
      eb3 = BOX.eb3W;
      box = free + (BOX.heatW + BOX.eb3W) / BOX.G;
    }
    return { regime: 'eb3', W: BOX.heatW, box, eb3 };
  }

  function caseOf(env) {
    const sun = sunOf(env);
    const dpOut = dewPoint(env.tOut, env.rh);
    const fog = env.visibility < 1 ? 1 : 0;
    const wet = env.precip && env.precip.kind !== 'none' ? 0.9 : 0;
    const cloud = Math.max(env.cloud, fog, wet);
    const eps0 = 0.711 + 0.56 * dpOut / 100 + 0.73 * (dpOut / 100) ** 2;
    const eps = Math.min(1, eps0 + (1 - eps0) * (fog ? 1 : 0.8 * cloud));
    const tK = env.tOut + 273.15;
    const sky = tK * Math.pow(eps, 0.25) - tK;
    const horiz = sun ? sun.horiz : 0;
    const ground = env.tOut + 0.017 * horiz + (sun ? 0 : 2 * (1 - cloud));
    const plinth = 0.6 * env.tOut + 0.4 * ground + clamp(5 - 0.1 * env.tOut, 0, 5);
    const rate = env.precip ? env.precip.rate : 0;
    const film = !env.precip || env.precip.kind === 'none' ? 0 : env.precip.kind === 'snow' ? Math.min(rate, 10) : Math.min(2 * rate, 20);
    const unit = unitOf(env.tOut, horiz);
    const dpIn = unit.regime === 'cooling' ? Math.min(dpOut + 3, 12) : dpOut + 3;
    const tSupply = unit.box + SUPPLY_RISE[unit.regime];
    return {
      id: 'env', tAmb: env.tOut, rh: env.rh, wind: env.wind + film / 3.8, sky, ground, plinth,
      sun: sun ? { dni: sun.dni, elev: sun.elev, diffuse: sun.diffuse, window: sun.window, dir: sun.dir } : null,
      tSupply, dpIn, dpOut, regime: unit.regime, unit, horiz, note: NOT_MODELLED
    };
  }

  function network(env) {
    const N = Wiring.towerNetwork;
    const c = caseOf(env);
    const r = N.run(c, N.ARRANGEMENTS[0], { seal: true, m3h: LOOP });
    return {
      regime: c.regime,
      values: { paneIn: r.paneInMargin, paneOut: r.paneOutMargin, mirror: r.T.head, lens: r.T.tube, camera: r.T.camera, motor: r.T.motorBody, unitW: c.unit.W, loop: LOOP }
    };
  }

  // Values and regime of a solver run summary (tools/sim/ report).
  function valuesOf(s) {
    const link = (name) => (s.links || []).find((l) => l.name === name) || {};
    const u = link('climate unit');
    const e = link('-EB3');
    const part = (k) => (s.parts && s.parts[k] ? s.parts[k].mean : NaN);
    const regime = e.heatW > 1 ? 'eb3' : u.coolW > 1 ? 'cooling' : u.heatW > 1 ? 'heating' : 'idle';
    return {
      regime,
      values: { paneIn: s.pane.innerMargin, paneOut: s.pane.outerMargin, mirror: part('mirror'), lens: part('lens'), camera: part('camera'), motor: part('motor'), unitW: (u.heatW || 0) - (u.coolW || 0), loop: link('hose').m3h }
    };
  }

  // The weather of a case from scenery.js (else CASE_ENV); the case's own moment (`at` in
  // tower-network.js CASES) wins, since the solver's sun is computed for that moment.
  function envOfCase(id) {
    const env = (scenery().caseEnv && scenery().caseEnv[id]) || CASE_ENV[id];
    if (!env) return null;
    const c = ((Wiring.towerNetwork && Wiring.towerNetwork.CASES) || []).find((x) => x.id === id);
    return Object.assign(JSON.parse(JSON.stringify(env)), c && c.at ? c.at : {});
  }

  // Distance space: the outside temperature, the sun on the ground and the window, the wind
  // with the rain film, the humidity, the sky; each scaled to a typical step between runs.
  function params(env) {
    const c = caseOf(env);
    return [c.tAmb / 12, c.horiz / 300, (c.sun ? c.sun.window : 0) / 300, c.wind / 3, env.rh / 40, c.sky / 10];
  }

  // Mode of the climate unit as the estimate names it.
  function regimeLabel(regime, w) {
    if (regime === 'eb3') return 'heating, -EB3 on';
    return w > 1 ? 'heating' : w < -1 ? 'cooling' : 'idle';
  }

  // The site inputs a run at env depends on (scenery.js): with the sun up, the place, the time
  // zone, the home bearing and the north it gives; with the sun down, none of them.
  function siteKey(env) {
    if (!env || !sunOf(env)) return { sun: false };
    const sc = scenery();
    const tz = sc.timezone || { utc: 1, dst: 'eu' };
    return {
      sun: true, home: typeof sc.home === 'number' ? sc.home : null, north: (sc.north || [0, 1]).map((v) => Math.round(v * 1e5) / 1e5),
      lat: sc.location.lat, lon: sc.location.lon, timezone: { utc: tz.utc, dst: tz.dst || null }
    };
  }

  // Why a run recorded with rec (siteKey when it was computed) no longer fits the site, or null.
  // A move of the place within PLACE_TOL deg (about 1 km) does not change the sun the study
  // needs, so it keeps the run; the bearing, north and time zone must match.
  const PLACE_TOL = 0.01;
  function siteChanged(rec, env) {
    if (!env) return null;
    const now = siteKey(env);
    if (!rec) return now.sun ? 'computed before its site inputs were recorded' : null;
    if (!rec.sun && !now.sun) return null;
    if (!rec.sun || !now.sun) return 'the sun at its moment differs at the current place';
    const near = (a, b, tol) => (a === null || b === null ? a === b : Math.abs(a - b) <= tol);
    const why = [];
    if (!near(rec.home, now.home, 0.01)) why.push(`home bearing ${rec.home} deg then, ${now.home} deg now`);
    else if (!(rec.north || []).every((v, i) => near(v, now.north[i], 1e-4))) why.push('north of the site frame');
    if (!near(rec.lat, now.lat, PLACE_TOL) || !near(rec.lon, now.lon, PLACE_TOL)) why.push(`place moved more than ${PLACE_TOL} deg`);
    if (!rec.timezone || rec.timezone.utc !== now.timezone.utc || rec.timezone.dst !== now.timezone.dst) why.push('time zone');
    return why.length ? `site changed since it was computed: ${why.join(', ')}` : null;
  }

  return { caseOf, network, valuesOf, envOfCase, params, regimeLabel, siteKey, siteChanged, keys: KEYS, dewPoint, notModelled: NOT_MODELLED };
})();
