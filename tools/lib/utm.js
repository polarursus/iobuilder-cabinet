'use strict';
// ETRS89 (GRS80) latitude and longitude to UTM easting and northing in a zone (Krueger series to
// the sixth order, as the Hessen grids use), and the local east-north tangent plane of
// engine/osm-site.js around a point.
function utm(lat, lon, zone) {
  const a = 6378137;
  const f = 1 / 298.257222101;
  const k0 = 0.9996;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180;
  const lamc = ((zone * 6 - 183) * Math.PI) / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const t = Math.tan(phi) ** 2;
  const c = ep2 * Math.cos(phi) ** 2;
  const A = Math.cos(phi) * (lam - lamc);
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const M = a * ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi - ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi)
    + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) - ((35 * e6) / 3072) * Math.sin(6 * phi));
  const E = 500000 + k0 * N * (A + ((1 - t + c) * A ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * ep2) * A ** 5) / 120);
  const Nn = k0 * (M + N * Math.tan(phi) * ((A * A) / 2 + ((5 - t + 9 * c + 4 * c * c) * A ** 4) / 24 + ((61 - 58 * t + t * t + 600 * c - 330 * ep2) * A ** 6) / 720));
  return [E, Nn];
}

// local east-north metres around (lat0, lon0) -> [lat, lon]
function tangent(lat0, lon0) {
  const EARTH = 6378137;
  const kE = (Math.PI / 180) * EARTH * Math.cos((lat0 * Math.PI) / 180);
  const kN = (Math.PI / 180) * EARTH;
  return (E, N) => [lat0 + N / kN, lon0 + E / kE];
}

module.exports = { utm, tangent };
