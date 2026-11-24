window.Wiring = window.Wiring || {};

// Look of the rendered view for a site environment (Wiring.siteEnv state), as plain numbers the
// render applies: look(env, place) with place = { location: { lat, lon }, timezone, north,
// windFrom } (the project's Wiring.scenery). Returns
//   sun      { elevation, azimuth, dir (site frame, towards the sun), intensity, colour [r, g, b] }
//   day      0..1, 0 below -6 deg sun (night) to 1 above 8 deg; twilight 0..1 around the horizon
//   cloud    0..1 (precipitation needs at least a heavy cover)
//   fog      { density (1/mm at the ground), falloff (1/mm with height), colour }
//   surface  { wet, snow, frost } 0..1
//   lights   0..1, the apron lights
//   precip   { kind, rate (mm/h), wind (m/s), windTo (site frame [x, z], where it blows) }
//   exposure and ambient (hemisphere) intensity; grassDry 0..1 (season, humidity, heat, rain)
// The visibility gives the extinction near the ground by Koschmieder (3.912 / V); a thin layer
// for fog and mist (under 2 km), a deep one for haze.
Wiring.renderWeather = (function () {
  'use strict';

  const SUN = 1.0;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  function look(env, place) {
    const P = Wiring.sunPosition;
    const loc = place.location;
    const date = P.dateOf(env.dayOfYear, env.hour, place.timezone);
    const sp = P.position(loc.lat, loc.lon, date);
    const north = place.north || [0, 1];
    const dir = P.direction(sp.azimuth, sp.elevation, north);
    const precip = env.precip || { kind: 'none', rate: 0 };
    const wetSky = precip.kind === 'none' ? 0 : Math.min(1, 0.75 + precip.rate / 20);
    const cloud = Math.max(env.cloud, wetSky);
    const day = smooth(-6, 8, sp.elevation);
    const twilight = Math.max(0, 1 - Math.abs(sp.elevation - 1) / 9) * (1 - 0.8 * cloud);
    // Direct sun: thinner through more air at a low sun, warmer, and gone under heavy cloud.
    const up = Math.max(0.02, Math.sin((sp.elevation * Math.PI) / 180));
    const clearness = Math.exp(-0.12 / up);
    const sunUp = smooth(-1, 3, sp.elevation);
    const intensity = SUN * sunUp * clearness * Math.pow(1 - cloud, 1.6);
    const warm = 1 - smooth(2, 30, sp.elevation);
    const colour = mix([1.0, 0.96, 0.9], [1.0, 0.62, 0.32], warm);
    // Fog and haze from the visibility and the humidity.
    const vis = Math.max(0.03, env.visibility) * 1e6;
    const rhHaze = smooth(60, 100, env.rh) * 0.6;
    const density = 3.912 / vis * (1 + rhHaze);
    const thin = env.visibility < 2;
    const falloff = thin ? 1 / 80000 : 1 / 1500000;
    const fogDay = mix([0.08, 0.09, 0.12], [0.72, 0.76, 0.8], day);
    // Overcast pales the day fog; at night the fog stays dark, lit only by the lamps.
    const fogColour = mix(fogDay, mix(fogDay, [0.62, 0.63, 0.64], 0.6), cloud * day);
    // Surfaces: rain and drizzle wet everything, snow settles below +1 C, frost on a dry cold night.
    const raining = precip.kind === 'rain' || precip.kind === 'drizzle' || (precip.kind === 'snow' && env.tOut > 1);
    const wet = Math.max(raining ? Math.min(1, 0.35 + precip.rate / 3) : 0, env.visibility < 1 && env.tOut > 0 ? 0.35 : 0);
    const snow = precip.kind === 'snow' && env.tOut <= 1 ? Math.min(1, 0.35 + precip.rate / 4) : 0;
    const frost = precip.kind === 'none' && env.tOut < 0 ? smooth(55, 90, env.rh) * smooth(0, -6, env.tOut) : 0;
    const windRad = (((place.windFrom === undefined ? 240 : place.windFrom) + 180) * Math.PI) / 180;
    const nl = Math.hypot(north[0], north[1]) || 1;
    const n = [north[0] / nl, north[1] / nl];
    const e = [-n[1], n[0]];
    return {
      date,
      sun: { elevation: sp.elevation, azimuth: sp.azimuth, dir, intensity, colour },
      day,
      twilight,
      cloud,
      fog: { density, falloff, colour: fogColour },
      surface: { wet, snow, frost },
      lights: Math.max(1 - smooth(-2, 4, sp.elevation), env.visibility < 0.6 ? 1 : 0, cloud > 0.85 && sp.elevation < 12 ? 0.7 : 0),
      precip: {
        kind: precip.kind, rate: precip.rate, wind: env.wind,
        windTo: [Math.cos(windRad) * n[0] + Math.sin(windRad) * e[0], Math.cos(windRad) * n[1] + Math.sin(windRad) * e[1]]
      },
      ambient: 0.05 + 0.1 * day * (1 - 0.3 * cloud) + 0.08 * cloud * day,
      // by day a third more than at night: the sky light and the probe carry the daylight now
      exposure: (0.95 + 0.45 * (1 - day) + 0.1 * cloud * day) * (1 + 0.35 * day),
      // grass dryness 0..1: green in spring, straw in late summer (central Europe), drier in dry
      // and warm air, greener in rain
      grassDry: Math.max(0, Math.min(1, 0.45 - 0.35 * Math.cos(((env.dayOfYear - 30) * 2 * Math.PI) / 365) + 0.3 * Math.sin(((env.dayOfYear - 120) * 2 * Math.PI) / 365)
        + (50 - env.rh) * 0.006 + (env.tOut - 15) * 0.008 - (precip.kind === 'rain' ? 0.15 : 0)))
    };
  }

  return { look };
})();
