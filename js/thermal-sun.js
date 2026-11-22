window.Wiring = window.Wiring || {};

// Sun position (NOAA low-precision equations), ASHRAE clear-sky irradiance and the irradiance
// on one face of the enclosure. Angles in degrees; azimuth clockwise from north (180 = south);
// tilt 0 = facing up, 90 = vertical, 180 = facing down.
Wiring.thermalSun = (function () {
  'use strict';

  const RAD = Math.PI / 180;
  const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  // ASHRAE Handbook (1985) clear-sky model, one value per month: A = apparent extraterrestrial
  // irradiance in W/m2, B = atmospheric extinction, C = diffuse sky factor.
  const ASHRAE_A = [1230, 1215, 1186, 1136, 1104, 1088, 1085, 1107, 1151, 1192, 1221, 1233];
  const ASHRAE_B = [0.142, 0.144, 0.156, 0.180, 0.196, 0.205, 0.207, 0.201, 0.177, 0.160, 0.149, 0.142];
  const ASHRAE_C = [0.058, 0.060, 0.071, 0.097, 0.121, 0.134, 0.136, 0.122, 0.092, 0.073, 0.063, 0.057];

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function dayOfYear(month, day) {
    const m = clamp(Math.round(month) || 1, 1, 12);
    return MONTH_START[m - 1] + clamp(Math.round(day) || 1, 1, 31);
  }

  // hour: local clock time (0..24); utcOffset: hours ahead of UTC (CEST = 2).
  function position(lat, lon, utcOffset, doy, hour) {
    const g = (2 * Math.PI / 365) * (doy - 1 + (hour - utcOffset - 12) / 24);
    const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
      - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
      + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const solarMinutes = hour * 60 + eqTime + 4 * lon - 60 * utcOffset;
    const ha = (solarMinutes / 4 - 180) * RAD;
    const phi = lat * RAD;
    const sinAlt = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
    const alt = Math.asin(clamp(sinAlt, -1, 1)) / RAD;
    const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / RAD + 540) % 360;
    return { alt, az };
  }

  // Direct normal (dni) and diffuse horizontal (dhi) irradiance of a clear sky, W/m2.
  function clearSky(month, alt) {
    if (alt <= 0) return { dni: 0, dhi: 0 };
    const m = clamp(Math.round(month) || 1, 1, 12) - 1;
    const dni = ASHRAE_A[m] * Math.exp(-ASHRAE_B[m] / Math.sin(alt * RAD));
    return { dni, dhi: ASHRAE_C[m] * dni };
  }

  // Irradiance on a face: direct beam (none when shaded or the sun is behind it), isotropic sky
  // diffuse and ground-reflected parts, W/m2.
  function onFace(sun, dni, dhi, albedo, tilt, azimuth, shaded) {
    if (sun.alt <= 0) return { direct: 0, diffuse: 0, reflected: 0, total: 0, cosInc: 0 };
    const t = tilt * RAD;
    const a = sun.alt * RAD;
    const cosInc = Math.sin(a) * Math.cos(t) + Math.cos(a) * Math.sin(t) * Math.cos((sun.az - azimuth) * RAD);
    const direct = shaded ? 0 : dni * Math.max(0, cosInc);
    const diffuse = dhi * (1 + Math.cos(t)) / 2;
    const ghi = dni * Math.sin(a) + dhi;
    const reflected = ghi * albedo * (1 - Math.cos(t)) / 2;
    return { direct, diffuse, reflected, total: direct + diffuse + reflected, cosInc };
  }

  // Effective clear-sky temperature (Swinbank), K.
  function skyTemperature(airK) {
    return 0.0552 * Math.pow(airK, 1.5);
  }

  return { dayOfYear, position, clearSky, onFace, skyTemperature };
})();
