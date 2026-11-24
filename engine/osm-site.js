window.Wiring = window.Wiring || {};

// OpenStreetMap extract of a site (an Overpass API JSON with `out geom`) turned into plain
// features in the site plan: millimetres, [x, z] with z along the site's north vector and x along
// its east vector (east = [-north.z, north.x], as scenery-geom.js), the origin at the given place.
// Local east-north metres come from the latitude and longitude around the origin (a local
// tangent plane; under 0.01 % off within a few kilometres).
//   load(url)                         -> promise of the raw JSON
//   parse(raw, origin, north, radius) -> { areas, lines, nodes }
//     areas  [{ id, tags, rings: [outer, ...holes] }]   rings: [[x, z], ...], closed, outer
//            counter-clockwise seen from above (+Y); multipolygon relations are assembled
//     lines  [{ id, tags, points }]
//     nodes  [{ id, tags, at: [x, z] }]
//   Features whose bounds lie wholly beyond radius (m) are left out.
//   merge(a, b)                       -> the features of b added to a, each element once
// Helpers: ringArea, inRing, inArea (outer and holes), bounds, distToLine.
Wiring.osmSite = (function () {
  'use strict';

  const EARTH = 6378137;
  const AREA_KEYS = ['building', 'landuse', 'landcover', 'leisure', 'amenity'];
  const AREA_VALUES = {
    aeroway: ['apron', 'hangar', 'terminal', 'helipad', 'blast_pad'],
    natural: ['wood', 'scrub', 'grassland', 'heath', 'water', 'wetland', 'sand', 'bare_rock'],
    man_made: ['silo', 'storage_tank', 'bridge'],
    barrier: []
  };

  function load(url) {
    return fetch(url, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return r.json();
    });
  }

  function isArea(tags) {
    if (tags.area === 'yes') return true;
    if (tags.area === 'no') return false;
    if (AREA_KEYS.some((k) => k in tags)) return true;
    return Object.keys(AREA_VALUES).some((k) => k in tags && AREA_VALUES[k].includes(tags[k]));
  }

  // Signed area in the plan (positive: counter-clockwise seen from above, with x east and z north
  // turned into a right-handed plan; computed on [x, -z] like the shapes of scenery-geom.js).
  function ringArea(r) {
    let a = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * -r[i][1] - r[i][0] * -r[j][1];
    return a / 2;
  }

  function inRing(p, r) {
    let inside = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i];
      const [xj, zj] = r[j];
      if ((zi > p[1]) !== (zj > p[1]) && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }

  const inArea = (p, a) => inRing(p, a.rings[0]) && !a.rings.slice(1).some((h) => inRing(p, h));

  function bounds(points) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    points.forEach(([x, z]) => {
      if (x < b[0]) b[0] = x;
      if (z < b[1]) b[1] = z;
      if (x > b[2]) b[2] = x;
      if (z > b[3]) b[3] = z;
    });
    return b;
  }

  // Distance from p to a polyline, with the direction of the nearest segment.
  function distToLine(p, pts) {
    let best = { d: Infinity, at: null, dir: [1, 0] };
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1];
      const dx = pts[i][0] - ax;
      const dz = pts[i][1] - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / l2));
      const x = ax + t * dx;
      const z = az + t * dz;
      const d = Math.hypot(p[0] - x, p[1] - z);
      if (d < best.d) {
        const l = Math.sqrt(l2);
        best = { d, at: [x, z], dir: [dx / l, dz / l] };
      }
    }
    return best;
  }

  // Joins member ways into closed rings by their shared end points.
  function assemble(parts) {
    const key = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    const left = parts.filter((p) => p.length > 1).map((p) => p.slice());
    const rings = [];
    while (left.length) {
      let ring = left.shift();
      let guard = left.length + 1;
      while (key(ring[0]) !== key(ring[ring.length - 1]) && guard-- > 0) {
        const end = key(ring[ring.length - 1]);
        const i = left.findIndex((p) => key(p[0]) === end || key(p[p.length - 1]) === end);
        if (i < 0) break;
        const next = left.splice(i, 1)[0];
        ring = ring.concat(key(next[0]) === end ? next.slice(1) : next.slice(0, -1).reverse());
      }
      if (ring.length > 3 && key(ring[0]) === key(ring[ring.length - 1])) rings.push(ring);
    }
    return rings;
  }

  function parse(raw, origin, northVec, radiusM) {
    const nl = Math.hypot(northVec[0], northVec[1]) || 1;
    const n = [northVec[0] / nl, northVec[1] / nl];
    const e = [-n[1], n[0]];
    const lat0 = (origin.lat * Math.PI) / 180;
    const kx = ((Math.PI / 180) * EARTH * Math.cos(lat0)) * 1000;
    const kz = ((Math.PI / 180) * EARTH) * 1000;
    const plan = (g) => {
      const E = (g.lon - origin.lon) * kx;
      const N = (g.lat - origin.lat) * kz;
      return [E * e[0] + N * n[0], E * e[1] + N * n[1]];
    };
    const R = (radiusM || 2000) * 1000;
    const near = (pts) => {
      const b = bounds(pts);
      const dx = Math.max(b[0], 0, -b[2]);
      const dz = Math.max(b[1], 0, -b[3]);
      return Math.hypot(dx, dz) <= R;
    };
    const orient = (ring, outer) => {
      const ccw = ringArea(ring) > 0;
      return ccw === outer ? ring : ring.slice().reverse();
    };
    const out = { areas: [], lines: [], nodes: [] };
    (raw.elements || []).forEach((el) => {
      const tags = el.tags || {};
      if (el.type === 'node') {
        if (!el.tags) return;
        const at = plan(el);
        if (Math.hypot(at[0], at[1]) <= R) out.nodes.push({ id: el.id, tags, at });
        return;
      }
      if (el.type === 'way' && el.geometry) {
        const pts = el.geometry.filter(Boolean).map(plan);
        if (pts.length < 2 || !near(pts)) return;
        const closed = pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
        if (closed && isArea(tags)) out.areas.push({ id: el.id, tags, rings: [orient(pts.slice(0, -1), true)] });
        else out.lines.push({ id: el.id, tags, points: pts });
        return;
      }
      if (el.type === 'relation' && (tags.type === 'multipolygon' || tags.type === 'building') && el.members) {
        const ways = (role) => el.members.filter((m) => m.type === 'way' && m.geometry && (m.role || 'outer') === role).map((m) => m.geometry.filter(Boolean).map(plan));
        const outers = assemble(ways('outer'));
        const inners = assemble(ways('inner'));
        outers.forEach((o, k) => {
          if (!near(o)) return;
          const ring = o.slice(0, -1);
          const holes = inners.filter((h) => inRing(h[0], ring)).map((h) => orient(h.slice(0, -1), false));
          out.areas.push({ id: outers.length > 1 ? `${el.id}.${k}` : el.id, tags, rings: [orient(ring, true)].concat(holes) });
        });
      }
    });
    return out;
  }

  // Features of a second extract added to the first, each element once (by its id).
  function merge(a, b) {
    const out = { areas: a.areas.slice(), lines: a.lines.slice(), nodes: a.nodes.slice() };
    ['areas', 'lines', 'nodes'].forEach((k) => {
      const seen = new Set(out[k].map((f) => String(f.id)));
      b[k].forEach((f) => {
        if (!seen.has(String(f.id))) out[k].push(f);
      });
    });
    return out;
  }

  return { load, parse, merge, ringArea, inRing, inArea, bounds, distToLine };
})();
