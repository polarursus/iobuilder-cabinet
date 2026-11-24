window.Wiring = window.Wiring || {};

// Flat ground of an OpenStreetMap site (features from osm-site.js, plan mm): land use and paved
// areas, roads, taxiways and runways at their width, and the paint on them (taxiway centre and
// edge lines, stand lead-in lines, runway-holding positions, runway threshold, designation,
// centre line, aiming point, touchdown zone and side stripes, after the ICAO pattern). Pieces of
// the same surface and layer are merged into one mesh; the layers stack a few millimetres apart
// below the site ground (LAYER), so overlaps resolve by kind, not by depth precision alone.
//   build(features, rules, material(preset), opts) -> { meshes: [Mesh], aprons: [area], paintCheck
//   (totals of the photo check, m, or null) }; opts: { north, east, height(x, z) mm: the terrain,
//   tin: tin(height) shared with the other ground, photo }
//   rules (project): surfaces { 'key=value': preset }, roads { highway: width m }, taxiway,
//   taxilane, runway { width m, material, shoulder m, shoulderMaterial }, paint { yellow, white }
//   presets, unpaved [presets the shoulders border], airside { roads: [highway kinds], near m }:
//   those roads on an apron or near a taxiway or runway are drawn as dashed lane edges on the
//   pavement, tyreMarks { radius m, material }: the wheel tracks along taxiways and stand lines.
// With the site's orthophoto (opts.photo: (x, z) plan mm -> [r, g, b] with .pixel, or null) the
// paint lines are checked against it (ortho-paint.js: drawn where and as the photo shows them),
// and the wheel tracks and stains are left to the photo.
Wiring.osmGround = (function () {
  'use strict';

  const MM = 1000;
  const LAYER = {
    landuse: -50, natural: -46, grass: -42, water: -40, road: -34, taxiway: -30, shoulder: -28,
    edge: -26, apron: -20, centre: -16, runway: -12, marking: -8
  };
  const S = () => Wiring.osmSite;

  // Triangle soup per key; every triangle is turned to face up.
  function soup() {
    const parts = new Map();
    function tri(key, y, a, b, c) {
      if (!parts.has(key)) parts.set(key, []);
      const cross = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
      const p = parts.get(key);
      if (cross >= 0) p.push(a[0], y, a[1], b[0], y, b[1], c[0], y, c[1]);
      else p.push(a[0], y, a[1], c[0], y, c[1], b[0], y, b[1]);
    }
    const quad = (key, y, a, b, c, d) => {
      tri(key, y, a, b, c);
      tri(key, y, a, c, d);
    };
    function meshes(material, h) {
      const out = [];
      parts.forEach((flatPos, key) => {
        if (!flatPos.length) return;
        const pos = h ? h.drape(flatPos) : flatPos;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        // straight up also on the terrain (its slopes stay under a few per cent): the planes of
        // the draping cells would otherwise shade, and mirror the sky, cell by cell
        const nrm = new Float32Array(pos.length);
        for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
        g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
        g.computeBoundingSphere();
        g.userData.open = true;
        const m = new THREE.Mesh(g, material(key.split('|')[0]));
        m.receiveShadow = true;
        m.raycast = () => {};
        out.push(m);
      });
      return out;
    }
    return { tri, quad, meshes };
  }

  // Draping on the terrain: a triangulated grid of the ground (square cells, each cut along the
  // same diagonal; small cells near the site, coarser in square bands farther out) on which every
  // flat piece is cut cell by cell and laid onto the cell's two planes. Each layer then lies
  // exactly parallel to the others, so their few millimetres apart hold at any distance. Cells:
  // 4 m within about 200 m of the site, 16 m within 800 m, 64 m beyond.
  //   tin(h)       -> { drape(pos [x, y, z, ...]) -> pos }; h(x, z) mm; y keeps the layer offset
  // [half size of the band's square, cell] mm; each half size a whole number of its own and the
  // next band's cells, so the bands tile without overlap
  const BANDS = [[208000, 4000], [832000, 16000], [2432000, 64000], [8064000, 128000]];
  function tin(h) {
    const corners = new Map();
    const at = (x, z) => {
      const k = `${x},${z}`;
      if (!corners.has(k)) corners.set(k, h(x, z));
      return corners.get(k);
    };
    const clip = (poly, a, b, c) => {
      // keep a x + b z <= c
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i];
        const q = poly[(i + 1) % poly.length];
        const dp = a * p[0] + b * p[2] - c;
        const dq = a * q[0] + b * q[2] - c;
        if (dp <= 0) out.push(p);
        if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
          const t = dp / (dp - dq);
          out.push([p[0] + (q[0] - p[0]) * t, p[1], p[2] + (q[2] - p[2]) * t]);
        }
      }
      return out;
    };
    function drape(pos) {
      const out = [];
      const emit = (poly, plane) => {
        if (poly.length < 3) return;
        const y = (q) => q[1] + plane(q[0], q[2]);
        for (let k = 1; k < poly.length - 1; k++) {
          [poly[0], poly[k], poly[k + 1]].forEach((q) => out.push(q[0], y(q), q[2]));
        }
      };
      for (let i = 0; i < pos.length; i += 9) {
        const tri = [[pos[i], pos[i + 1], pos[i + 2]], [pos[i + 3], pos[i + 4], pos[i + 5]], [pos[i + 6], pos[i + 7], pos[i + 8]]];
        const xs = tri.map((q) => q[0]);
        const zs = tri.map((q) => q[2]);
        const bb = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
        let inner = 0;
        let placed = false;
        BANDS.forEach(([L, c]) => {
          // the cells of this band: inside +-L, outside the band within it
          const x0 = Math.floor(Math.max(bb[0], -L) / c) * c;
          const z0 = Math.floor(Math.max(bb[1], -L) / c) * c;
          for (let x = x0; x < Math.min(bb[2], L); x += c) {
            for (let z = z0; z < Math.min(bb[3], L); z += c) {
              if (inner && x >= -inner && x + c <= inner && z >= -inner && z + c <= inner) continue;
              let poly = clip(tri, 1, 0, x + c);
              poly = clip(poly, -1, 0, -x);
              poly = clip(poly, 0, 1, z + c);
              poly = clip(poly, 0, -1, -z);
              if (poly.length < 3) continue;
              placed = true;
              const h00 = at(x, z);
              const h10 = at(x + c, z);
              const h01 = at(x, z + c);
              const h11 = at(x + c, z + c);
              // the diagonal from (x, z) to (x + c, z + c): below it the plane of 00 10 11, above 00 11 01
              const lower = clip(poly, -1, 1, z - x);
              const upper = clip(poly, 1, -1, x - z);
              emit(lower, (px, pz) => h00 + ((h10 - h00) * (px - x)) / c + ((h11 - h10) * (pz - z)) / c);
              emit(upper, (px, pz) => h00 + ((h11 - h01) * (px - x)) / c + ((h01 - h00) * (pz - z)) / c);
            }
          }
          inner = L;
        });
        if (!placed) tri.forEach((q) => out.push(q[0], q[1], q[2]));
      }
      return out;
    }
    return { drape };
  }

  function polygon(sp, key, y, rings) {
    const contour = rings[0].map(([x, z]) => new THREE.Vector2(x, z));
    const holes = rings.slice(1).map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
    let faces;
    try {
      faces = THREE.ShapeUtils.triangulateShape(contour, holes);
    } catch (e) {
      return;
    }
    const all = rings.flat();
    faces.forEach(([a, b, c]) => sp.tri(key, y, all[a], all[b], all[c]));
  }

  // Left normals of a polyline's vertices, mitred (limited at sharp turns).
  function normals(pts) {
    const seg = [];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0];
      const dz = pts[i][1] - pts[i - 1][1];
      const l = Math.hypot(dx, dz) || 1;
      seg.push([-dz / l, dx / l]);
    }
    return pts.map((_, i) => {
      const a = seg[Math.max(0, i - 1)];
      const b = seg[Math.min(seg.length - 1, i)];
      let mx = a[0] + b[0];
      let mz = a[1] + b[1];
      const ml = Math.hypot(mx, mz) || 1;
      mx /= ml;
      mz /= ml;
      const k = 1 / Math.max(0.5, mx * b[0] + mz * b[1]);
      return [mx * k, mz * k];
    });
  }

  function clean(pts) {
    return pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1);
  }

  function ribbon(sp, key, y, pts, width) {
    const p = clean(pts);
    if (p.length < 2) return;
    const n = normals(p);
    const h = width / 2;
    for (let i = 1; i < p.length; i++) {
      const leftA = [p[i - 1][0] + n[i - 1][0] * h, p[i - 1][1] + n[i - 1][1] * h];
      const rightA = [p[i - 1][0] - n[i - 1][0] * h, p[i - 1][1] - n[i - 1][1] * h];
      const leftB = [p[i][0] + n[i][0] * h, p[i][1] + n[i][1] * h];
      const rightB = [p[i][0] - n[i][0] * h, p[i][1] - n[i][1] * h];
      sp.quad(key, y, leftA, rightA, rightB, leftB);
    }
  }

  const offset = (pts, d) => {
    const p = clean(pts);
    const n = normals(p);
    return p.map((q, i) => [q[0] + n[i][0] * d, q[1] + n[i][1] * d]);
  };

  // Pieces of a polyline: [from, to] lengths along it.
  function pieces(pts, ranges) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const at = (s) => {
      let i = 1;
      while (i < pts.length - 1 && cum[i] < s) i++;
      const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    };
    return ranges.map(([a, b]) => {
      const out = [at(a)];
      cum.forEach((c, i) => { if (c > a && c < b) out.push(pts[i]); });
      out.push(at(b));
      return out;
    });
  }

  const lengthOf = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

  function dashes(pts, dash, gap, start) {
    const L = lengthOf(pts);
    const r = [];
    for (let s = start || 0; s < L; s += dash + gap) r.push([s, Math.min(L, s + dash)]);
    return pieces(pts, r);
  }

  // Runs of a polyline (resampled every step) inside the given areas.
  function inside(pts, areas, step) {
    const L = lengthOf(pts);
    const n = Math.max(1, Math.ceil(L / step));
    const runs = [];
    let from = null;
    for (let k = 0; k <= n; k++) {
      const s = (L * k) / n;
      const p = pieces(pts, [[s, s + 1e-3]])[0][0];
      const hit = areas.some((a) => p[0] >= a.b[0] && p[0] <= a.b[2] && p[1] >= a.b[1] && p[1] <= a.b[3] && S().inArea(p, a));
      if (hit && from === null) from = s;
      if ((!hit || k === n) && from !== null) {
        if (s - from > step * 0.5) runs.push([from, s]);
        from = null;
      }
    }
    return pieces(pts, runs);
  }

  // Runs of a polyline (resampled every step) outside the given areas.
  function outside(pts, areas, step) {
    const L = lengthOf(pts);
    const n = Math.max(1, Math.ceil(L / step));
    const runs = [];
    let from = null;
    for (let k = 0; k <= n; k++) {
      const s = (L * k) / n;
      const p = pieces(pts, [[s, s + 1e-3]])[0][0];
      const hit = areas.some((a) => p[0] >= a.b[0] && p[0] <= a.b[2] && p[1] >= a.b[1] && p[1] <= a.b[3] && S().inArea(p, a));
      if (!hit && from === null) from = s;
      if ((hit || k === n) && from !== null) {
        if (s - from > step * 0.5) runs.push([from, s]);
        from = null;
      }
    }
    return pieces(pts, runs);
  }

  // Runway paint (ICAO): rectangles in the runway frame (s along, t across, from end A).
  function runwayPaint(sp, line, width, paintKey, texts) {
    const A = line.points[0];
    const B = line.points[line.points.length - 1];
    const dx = B[0] - A[0];
    const dz = B[1] - A[1];
    const L = Math.hypot(dx, dz);
    if (L < 200 * MM) return;
    const d = [dx / L, dz / L];
    const n = [-d[1], d[0]];
    const y = LAYER.marking;
    const pt = (s, t) => [A[0] + d[0] * s + n[0] * t, A[1] + d[1] * s + n[1] * t];
    const rect = (s0, s1, t0, t1) => sp.quad(paintKey, y, pt(s0, t0), pt(s1, t0), pt(s1, t1), pt(s0, t1));
    const W = width;
    const half = W / 2;
    // side stripes
    rect(0, L, half - 1.35 * MM, half - 0.45 * MM);
    rect(0, L, -half + 0.45 * MM, -half + 1.35 * MM);
    const ends = [{ from: 0, sign: 1 }, { from: L, sign: -1 }];
    const designators = String(line.tags.ref || '').split('/');
    const bearingAB = ((Math.atan2(d[0] * line.east[0] + d[1] * line.east[1], d[0] * line.north[0] + d[1] * line.north[1]) * 180) / Math.PI + 360) % 360;
    ends.forEach((end, k) => {
      const S0 = (s) => end.from + end.sign * s;
      const r = (a, b, t0, t1) => rect(Math.min(S0(a), S0(b)), Math.max(S0(a), S0(b)), t0, t1);
      // threshold stripes: 1.8 m wide, 1.8 m apart, 30 m long, 6 m from the end
      const count = W >= 60 * MM ? 16 : W >= 45 * MM ? 12 : W >= 30 * MM ? 8 : 6;
      const sw = 1.8 * MM;
      for (let i = 0; i < count / 2; i++) {
        const t0 = 1.8 * MM + i * 2 * sw;
        r(6 * MM, 36 * MM, t0, t0 + sw);
        r(6 * MM, 36 * MM, -t0 - sw, -t0);
      }
      // aiming point at 400 m, touchdown zone pairs
      r(400 * MM, 460 * MM, 9 * MM, 19 * MM);
      r(400 * MM, 460 * MM, -19 * MM, -9 * MM);
      [[150, 3], [300, 2], [600, 2], [750, 1], [900, 1]].forEach(([s, bars]) => {
        for (let b = 0; b < bars; b++) {
          const t0 = 9 * MM + b * 4.5 * MM;
          r(s * MM, (s + 22.5) * MM, t0, t0 + 3 * MM);
          r(s * MM, (s + 22.5) * MM, -t0 - 3 * MM, -t0);
        }
      });
      // designation, read from the approach: the end whose heading matches
      const heading = (bearingAB + (k ? 180 : 0)) % 360;
      const name = designators.find((x) => Math.abs((((parseInt(x, 10) * 10 - heading) % 360) + 540) % 360 - 180) < 30) || designators[k] || '';
      if (name) texts.push({ text: name, at: pt(S0(48 * MM + 13.5 * MM), 0), along: [d[0] * end.sign, d[1] * end.sign], size: [18 * MM, 27 * MM] });
    });
    // centre line: 30 m stripes, 20 m gaps, between the designations
    const cl = [pt(80 * MM, 0), pt(L - 80 * MM, 0)];
    dashes(cl, 30 * MM, 20 * MM, 0).forEach((p) => ribbon(sp, paintKey, y, p, 0.9 * MM));
  }

  // Designation text: a canvas texture on a quad, upright for the approaching pilot.
  function textMesh(t, y, h) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 384;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 170px sans-serif';
    const num = t.text.replace(/[A-Z]/g, '');
    const letter = t.text.replace(/[0-9]/g, '');
    g.fillText(num, 128, letter ? 270 : 192);
    if (letter) g.fillText(letter, 128, 100);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const right = [-t.along[1], t.along[0]];
    const w = t.size[0] / 2;
    const hh = t.size[1] / 2;
    const corner = (u, v) => {
      const x = t.at[0] + right[0] * u * w + t.along[0] * v * hh;
      const z = t.at[1] + right[1] * u * w + t.along[1] * v * hh;
      return [x, y + (h ? h(x, z) : 0), z];
    };
    const pos = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)].flat();
    const g3 = new THREE.BufferGeometry();
    g3.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g3.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g3.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    const a = new THREE.Vector3(...pos.slice(0, 3));
    const b = new THREE.Vector3(...pos.slice(3, 6));
    const cc = new THREE.Vector3(...pos.slice(6, 9));
    const up = b.clone().sub(a).cross(cc.clone().sub(a)).y > 0;
    g3.setIndex(up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    g3.userData.open = true;
    const m = new THREE.Mesh(g3, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.6, color: 0xe8e8e4 }));
    m.receiveShadow = true;
    m.raycast = () => {};
    return m;
  }

  // Oil and fuel stains where aircraft stand: soft dark blotches at the stop point and under the
  // engines of each stand near the site, turned and sized by the stand's id.
  function stains(features, airLines, r, h) {
    const R = (r.radius || 300) * MM;
    const spots = [];
    features.lines.forEach((l) => {
      if (l.tags.aeroway !== 'parking_position' || l.points.length < 2) return;
      const a = l.points[0];
      const b = l.points[l.points.length - 1];
      const far = (p) => airLines.reduce((m, q) => Math.min(m, S().distToLine(p, q.points).d), Infinity);
      const [from, end] = far(a) > far(b) ? [b, a] : [a, b];
      if (Math.hypot(end[0], end[1]) > R) return;
      const dx = end[0] - from[0];
      const dz = end[1] - from[1];
      const dl = Math.hypot(dx, dz) || 1;
      const seed = (Number(String(l.id).slice(-6)) % 997) / 997;
      [[0, 0], [-10, 5.7], [-10, -5.7], [-14, 0]].forEach(([u, v], k) => {
        const x = end[0] + ((dx / dl) * u - (dz / dl) * v) * MM;
        const z = end[1] + ((dz / dl) * u + (dx / dl) * v) * MM;
        spots.push({ x, z, yaw: seed * 6.28 + k * 1.7, size: (5 + 4 * ((seed * (k + 3)) % 1)) * MM });
      });
    });
    if (!spots.length) return null;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    for (let i = 0; i < 9; i++) {
      const x = 64 + Math.cos(i * 2.3) * 26 * ((i % 3) / 2);
      const y = 64 + Math.sin(i * 1.7) * 26 * ((i % 4) / 3);
      const rad = 14 + 10 * ((i * 0.37) % 1);
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, 'rgba(255,255,255,0.15)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.35, transparent: true, alphaMap: tex, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.InstancedMesh(geo, mat, spots.length);
    const mx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    spots.forEach((p, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
      m.setMatrixAt(i, mx.compose(new THREE.Vector3(p.x, (h ? h(p.x, p.z) : 0) + 30, p.z), q, new THREE.Vector3(p.size, 1, p.size)));
    });
    m.computeBoundingSphere();
    m.receiveShadow = true;
    m.raycast = () => {};
    return m;
  }

  function surfaceOf(tags, rules) {
    const table = rules.surfaces || {};
    const keys = ['aeroway', 'landuse', 'landcover', 'natural', 'leisure', 'amenity'];
    for (const k of keys) {
      if (k in tags && table[`${k}=${tags[k]}`]) return { preset: table[`${k}=${tags[k]}`], kind: k === 'aeroway' ? 'apron' : k };
    }
    return null;
  }

  function build(features, rules, material, opts) {
    const sp = soup();
    const o = opts || {};
    const h = o.height || null;
    const T = h ? (o.tin || tin(h)) : null;
    const yellow = (rules.paint && rules.paint.yellow) || 'paint-yellow';
    const white = (rules.paint && rules.paint.white) || 'paint-white';
    const photo = o.photo || null;
    const paintCheck = photo && Wiring.orthoPaint ? {} : null;
    // a paint line, drawn where the photo shows it (all of it without a photo)
    const paint = (key, kind, y, pts, w) => (paintCheck ? Wiring.orthoPaint.confirm(pts, kind, photo, paintCheck) : [pts]).forEach((q) => ribbon(sp, key, y, q, w));
    // Areas: land use under natural cover under grass under water, aprons on the taxiways.
    const aprons = [];
    const unpaved = [];
    const soft = rules.unpaved || ['grass', 'field', 'forest-floor'];
    features.areas.forEach((a) => {
      if (a.tags.building || a.tags.aeroway === 'hangar' || a.tags.aeroway === 'terminal') return;
      const s = surfaceOf(a.tags, rules);
      if (!s) return;
      const layer = s.kind === 'apron' ? LAYER.apron
        : s.preset === 'water' ? LAYER.water
          : s.preset === 'grass' ? LAYER.grass
            : s.kind === 'natural' ? LAYER.natural : LAYER.landuse;
      polygon(sp, `${s.preset}|${layer}`, layer, a.rings);
      if (s.kind === 'apron') aprons.push(Object.assign({ b: S().bounds(a.rings[0]) }, a));
      if (soft.includes(s.preset)) unpaved.push(Object.assign({ b: S().bounds(a.rings[0]) }, a));
    });
    // parking spaces: their outline painted
    features.areas.forEach((a) => {
      if (a.tags.amenity !== 'parking_space') return;
      a.rings.forEach((ring) => paint(`${white}|marking`, 'white', LAYER.marking, ring.concat([ring[0]]), 0.12 * MM));
    });
    const roads = rules.roads || {};
    const texts = [];
    // Airside roads (on an apron, or near a taxiway or runway centre line) are lane paint on the
    // pavement, not a band of their own.
    const airLines = features.lines.filter((l) => /^(taxiway|taxilane|runway)$/.test(l.tags.aeroway || ''));
    const air = rules.airside || {};
    const nearAir = (air.near || 60) * MM;
    const airside = (l) => {
      if (!air.roads || !air.roads.includes(l.tags.highway)) return false;
      const step = Math.max(1, Math.floor(l.points.length / 6));
      return l.points.some((p, i) => i % step === 0 && (aprons.some((a) => p[0] >= a.b[0] && p[0] <= a.b[2] && p[1] >= a.b[1] && p[1] <= a.b[3] && S().inArea(p, a))
        || airLines.some((q) => S().distToLine(p, q.points).d < nearAir)));
    };
    // tyre marks along the lines aircraft follow, near the site (transparent, darkening)
    const marks = photo ? null : rules.tyreMarks;
    const markNear = (pts) => marks && pts.some((p) => Math.hypot(p[0], p[1]) < (marks.radius || 300) * MM);
    const tyreMarks = (pts) => {
      if (!markNear(pts)) return;
      ribbon(sp, `${marks.material || 'tyre-marks'}|tyres`, LAYER.centre - 1, pts, 0.9 * MM);
      [1, -1].forEach((side) => ribbon(sp, `${marks.material || 'tyre-marks'}|tyres`, LAYER.centre - 1, offset(pts, side * 3.8 * MM), 1.5 * MM));
    };
    features.lines.forEach((l) => {
      const t = l.tags;
      const wTag = parseFloat(t.width);
      if (t.highway && roads[t.highway] && t.tunnel !== 'yes' && t.area !== 'yes') {
        const w = (wTag || roads[t.highway]) * MM;
        if (airside(l)) {
          [1, -1].forEach((side) => dashes(offset(l.points, (side * w) / 2), 3 * MM, 3 * MM, 0).forEach((p) => paint(`${white}|marking`, 'white', LAYER.marking, p, 0.12 * MM)));
        } else {
          ribbon(sp, `${(rules.roadMaterial || {})[t.highway] || 'asphalt'}|road`, LAYER.road, l.points, w);
        }
      } else if (t.aeroway === 'taxiway' || t.aeroway === 'taxilane') {
        const r = rules[t.aeroway] || rules.taxiway || {};
        const w = (wTag || r.width || 23) * MM;
        ribbon(sp, `${r.material || 'asphalt'}|taxiway`, LAYER.taxiway, l.points, w);
        // shoulders only where the taxiway's edge meets unpaved ground
        if (r.shoulder) {
          [1, -1].forEach((side) => {
            inside(offset(l.points, side * (w / 2 + (r.shoulder * MM) / 2)), unpaved, 5 * MM).forEach((p) => ribbon(sp, `${r.shoulderMaterial || 'asphalt'}|shoulder-taxiway`, LAYER.taxiway - 3, p, r.shoulder * MM + 400));
          });
        }
        tyreMarks(l.points);
        paint(`${yellow}|centre`, 'yellow', LAYER.centre, l.points, 0.15 * MM);
        // edge lines (two 0.15 m lines 0.15 m apart, 0.5 m in from the edge) where it is not on an apron
        [1, -1].forEach((side) => [0.5, 0.8].forEach((inset) => {
          outside(offset(l.points, side * (w / 2 - inset * MM)), aprons, 5 * MM).forEach((p) => paint(`${yellow}|edge`, 'yellow', LAYER.edge, p, 0.15 * MM));
        }));
      } else if (t.aeroway === 'runway') {
        const r = rules.runway || {};
        const w = (wTag || r.width || 45) * MM;
        ribbon(sp, `${r.material || 'asphalt'}|shoulder`, LAYER.shoulder, l.points, w + 2 * (r.shoulder === undefined ? 7.5 : r.shoulder) * MM);
        ribbon(sp, `${r.material || 'asphalt'}|runway`, LAYER.runway, l.points, w);
        runwayPaint(sp, Object.assign({ north: o.north, east: o.east }, l), w, `${white}|marking`, texts);
      } else if (t.aeroway === 'parking_position') {
        paint(`${yellow}|centre`, 'yellow', LAYER.centre, l.points, 0.15 * MM);
        tyreMarks(l.points);
      }
    });
    // Runway-holding positions across the nearest taxiway: two solid and two dashed lines.
    const taxi = features.lines.filter((l) => l.tags.aeroway === 'taxiway' || l.tags.aeroway === 'taxilane');
    features.nodes.filter((n) => n.tags.aeroway === 'holding_position').forEach((n) => {
      let best = null;
      taxi.forEach((l) => {
        const r = S().distToLine(n.at, l.points);
        if (r.d < 15 * MM && (!best || r.d < best.r.d)) best = { r, l };
      });
      if (!best) return;
      const w = (parseFloat(best.l.tags.width) || (rules.taxiway || {}).width || 23) * MM;
      const d = best.r.dir;
      const across = [-d[1], d[0]];
      [0, 0.3, 0.9, 1.2].forEach((s, i) => {
        const c = [best.r.at[0] + d[0] * s * MM, best.r.at[1] + d[1] * s * MM];
        const line = [[c[0] - across[0] * w / 2, c[1] - across[1] * w / 2], [c[0] + across[0] * w / 2, c[1] + across[1] * w / 2]];
        (i < 2 ? [line] : dashes(line, 0.9 * MM, 0.9 * MM, 0)).forEach((p) => paint(`${yellow}|centre`, 'yellow', LAYER.centre + 1, p, 0.15 * MM));
      });
    });
    const meshes = sp.meshes(material, T);
    texts.forEach((t) => meshes.push(textMesh(t, LAYER.marking + 1, h)));
    if (rules.stains && !photo) {
      const st = stains(features, airLines, rules.stains, h);
      if (st) meshes.push(st);
    }
    return { meshes, aprons, paintCheck };
  }

  return { build, LAYER, ribbon, soup, tin };
})();
