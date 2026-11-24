window.Wiring = window.Wiring || {};

// Position of the sun for a place and a moment, computed here (low-precision almanac, a few
// tenths of a degree): position(lat, lon, date) -> { elevation, azimuth } in degrees, azimuth
// from north towards east. direction(azimuth, elevation, north) gives the unit vector towards the
// sun in a Y-up frame whose north is the horizontal vector north [x, z] (east = north x up).
// dateOf(dayOfYear, hour, zone) turns a local clock time into the moment; dayLabel names the day.
Wiring.sunPosition = (function () {
  'use strict';

  const R = Math.PI / 180;

  function position(lat, lon, date) {
    const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
    const L = (280.46 + 0.9856474 * n) % 360;
    const g = ((357.528 + 0.9856003 * n) % 360) * R;
    const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
    const eps = (23.439 - 4e-7 * n) * R;
    const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
    const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
    const H = (gmst * 15 + lon) * R - ra;
    const phi = lat * R;
    const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
    return { elevation: el / R, azimuth: (az / R + 360) % 360 };
  }

  function direction(azimuth, elevation, north) {
    const nl = Math.hypot(north[0], north[1]) || 1;
    const nx = north[0] / nl;
    const nz = north[1] / nl;
    // east = north x up, with up = +Y: (nz, 0, -nx) for north (nx, 0, nz)
    const ex = -nz;
    const ez = nx;
    const a = azimuth * R;
    const e = elevation * R;
    const h = Math.cos(e);
    return [h * (Math.cos(a) * nx + Math.sin(a) * ex), Math.sin(e), h * (Math.cos(a) * nz + Math.sin(a) * ez)];
  }

  // Last Sunday of a month (0-based) at 01:00 UTC, the EU summer time switch.
  function lastSunday(year, month) {
    const d = new Date(Date.UTC(year, month + 1, 0, 1));
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
  }

  // The moment of a local clock time: day of the year (1..365), hour (0..24) and the zone
  // { utc: offset in hours, dst: 'eu' or none } in a non-leap year (2026 by default).
  function dateOf(dayOfYear, hour, zone, year) {
    const y = year || 2026;
    const z = zone || { utc: 0 };
    const local = Date.UTC(y, 0, 1) + (dayOfYear - 1) * 86400000 + hour * 3600000;
    let utc = local - (z.utc || 0) * 3600000;
    if (z.dst === 'eu' && utc >= lastSunday(y, 2) && utc < lastSunday(y, 9)) utc -= 3600000;
    return new Date(utc);
  }

  // Month day label of a day of the year, for example '10 Jul'.
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayLabel(dayOfYear) {
    const d = new Date(Date.UTC(2026, 0, 1) + (dayOfYear - 1) * 86400000);
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  }

  return { position, direction, dateOf, dayLabel };
})();
