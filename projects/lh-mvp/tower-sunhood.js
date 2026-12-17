window.Wiring = window.Wiring || {};

// Sun hood in front of the window (user 2026-12-13: bring the shade in front of the window out so
// the sun cannot shine in, the optics being a fire risk at 840 mm, with no loss of light; of a
// reasonable size): a flared rectangular tube from the head tube's surface round the window
// pocket out to its mouth, in place of the MI rain hood. Its walls stay outside the camera's field
// (the field widened by CLEAR, from 6 mm outside the window's 160 mm aperture), so no light of
// the picture is lost; knife-edge baffles inside stop the glancing light off its walls. Printed
// ASA in three pieces, matt white outside (no glint towards the taxiway), matt black inside.
// Chain frame (the tower's own, before the lift), as tower-shroud.js: the window looks along -z,
// its centre at (0, 1056.7).
//   make(opts)   -> { prims(), z1 (the mouth), half(z) [hx, hy] inner, mouth, entry, ... }
//   part(Yrange) -> the site part
//   cones()      -> display parts: the camera's field, where the direct sun still reaches the lens
//                   front, and the danger cone round the axis
//   FOV, DANGER, PANE_OUT
Wiring.towerSunHood = (function () {
  'use strict';

  const P = Wiring.towerParams;
  const S = Wiring.towerShroud;
  const LS = Wiring.loftShape;
  const D2R = Math.PI / 180;
  const r1 = (v) => Math.round(v * 10) / 10;
  // Half field of the 600 mm F4 with the 1.4x converter (840 mm) on the a9 III's 35.9 x 24 mm
  // sensor (a longer focal length only narrows it).
  const FOCAL = 840;
  const FOV = { h: Math.atan(17.95 / FOCAL) / D2R, v: Math.atan(12 / FOCAL) / D2R };
  // The walls stand this far outside the field: 0.15 deg wider and 6 mm outside the aperture.
  const CLEAR = { deg: 0.15, mm: 6 };
  // Half angle round the axis where the sun is focused into the lens and the camera (the field
  // and its surround; an assumption, not from Sony): the controller keeps the sun out of it.
  const DANGER = 5;
  // The pane's outer face, the head tube's outer radius, the beam's half size at the pane, the
  // lens front's height and the path from the pane to it along the axis (to the mirror's middle,
  // then down to the lens front).
  const PANE_OUT = -179.5;
  const TUBE_R = 209.5;
  const BEAM = 72;
  const LENS_FRONT = 978;
  const TO_LENS = S.M.cz - PANE_OUT + (S.plane(S.M.cz) - LENS_FRONT);
  // The lens front under the window's axis, and its near edge towards the window.
  const DROP = S.WIN.y - LENS_FRONT;
  const NEAR_EDGE = S.M.cz - BEAM;
  // visor (user 2026-12-13: like a traffic light's, so snow and water cannot collect in it): no
  // floor, the top falling outwards (its inside rise mm higher at the head than the field needs,
  // down to the field's edge at the mouth), the sides cut along a line from the window's bottom
  // edge at the head to frontCut mm over the axis at the mouth; null for a closed tube. Its top
  // is crowned (crown mm higher in the middle than at its edges) and carries a rounded rim (rim:
  // h high, w wide) along the mouth's edge (user 2026-12-13: melt water must not run down in front
  // of the picture): the water runs to the sides and down the outside of the side walls.
  const DEFAULTS = { length: 220, wall: 3, liner: 0.6, rc: 6, flange: { w: 12, t: 4 }, baffle: { pitch: 50, depth: 4, t: 2, from: 40 }, visor: { rise: 15, frontCut: 0, span: 150, crown: 6, rim: { h: 6, w: 5 } } };
  const N = 120;
  const ringAngles = Array.from({ length: N }, (_, i) => (i * 360) / N);
  // Radius at angle a (0 up, 90 towards +x) of a rounded rectangle whose top is crowned: the top
  // y = hy + crown (1 - |x| / hx) over its flat part.
  function crownR(hx, hy, rc, crown, a) {
    const r0 = LS.rectR(hx, hy, rc, a);
    const ca = Math.cos(a * D2R);
    const sa = Math.abs(Math.sin(a * D2R));
    if (!crown || ca <= 0) return r0;
    const r = (hy + crown) / (ca + (crown * sa) / hx);
    return r * sa <= hx - rc ? Math.max(r0, r) : r0;
  }
  const rect = (angles, hx, hy, rc, crown) => angles.map((a) => Math.round(crownR(hx, hy, rc, crown || 0, a) * 100) / 100);

  function make(opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    const c = [S.WIN.x, S.yn(S.WIN.y)];
    const z1 = PANE_OUT - o.length;
    const z0 = -(TUBE_R - 12);
    const half = (z) => {
      const s = PANE_OUT - z;
      return [S.WIN.half + CLEAR.mm + s * Math.tan((FOV.h + CLEAR.deg) * D2R), S.WIN.half + CLEAR.mm + s * Math.tan((FOV.v + CLEAR.deg) * D2R)];
    };
    const V = o.visor;
    const angles = V ? Array.from({ length: N + 1 }, (_, i) => -V.span + (i * 2 * V.span) / N) : ringAngles;
    // The visor's top rises towards the head: its section is taller there (the sides follow).
    const lift = (z) => (V ? V.rise * (z - z1) / (z0 - z1) : 0);
    const crown = V ? V.crown || 0 : 0;
    const sec = (z, dIn, dOut, rcIn, list) => {
      const [hx, hy0] = half(z);
      const hy = hy0 + lift(z);
      const at = list || angles;
      return { z, c, rIn: rect(at, hx + dIn, hy + dIn, rcIn + dIn, crown), rOut: rect(at, hx + dOut, hy + dOut, o.rc + dOut, crown) };
    };
    // Outside the head tube; for the visor also above the sides' cut, a plane along x through the
    // window's bottom edge at the head and frontCut over the axis at the mouth.
    const outside = [{ cylY: [0, 0, TUBE_R + 0.3] }];
    if (V) {
      const yr = c[1] - half(z0)[1];
      const yf = c[1] + V.frontCut;
      const m = (yf - yr) / (z1 - z0);
      outside.push({ plane: [0, -1, m, m * z0 - yr] });
    }
    const loft = (sections) => ({ loft: Object.assign({ n: angles.length, sections }, V ? { span: [-V.span, V.span] } : {}) });
    const mouth = half(z1);
    // Directions from which the direct sun still reaches the lens front's glass (half angles,
    // deg): by the mirror, a ray at slope t through the mouth (half m, the hood's length out from
    // the pane) lands within the beam (half BEAM) after the path TO_LENS: t (length + TO_LENS) <
    // m + BEAM; from above it can also pass under the mirror and fall on the lens front's near
    // half at a steep angle (not focused, glare only): t < (m + DROP) / (NEAR_EDGE - z1).
    const viaMirror = (m) => Math.atan((m + BEAM) / (o.length + TO_LENS)) / D2R;
    const entry = { h: viaMirror(mouth[0]), v: Math.max(viaMirror(mouth[1]), Math.atan((mouth[1] + DROP) / (NEAR_EDGE - z1)) / D2R), focus: DANGER };
    function prims() {
      const out = [];
      // Black liner inside, the white wall round it, a saddle flange on the tube.
      out.push(Object.assign(loft([sec(z1, 0, o.liner, o.rc), sec(z0, 0, o.liner, o.rc)]), { clip: outside, material: 'pps-black', colour: '#1c1d20' }));
      out.push(Object.assign(loft([sec(z1, o.liner, o.wall, o.rc), sec(z0, o.liner, o.wall, o.rc)]), { clip: outside }));
      const zf = -(TUBE_R + o.flange.t);
      out.push(Object.assign(loft([sec(zf, o.wall, o.wall + o.flange.w, o.rc), sec(z0, o.wall, o.wall + o.flange.w, o.rc)]), { clip: outside }));
      // The rim along the mouth's edge, over the top's flat part (the water leaves at its ends).
      if (V && V.rim) {
        const [hx, hy] = half(z1);
        const aTop = Math.atan((hx - o.rc) / hy) / D2R;
        const at = Array.from({ length: 41 }, (_, i) => -aTop + (i * 2 * aTop) / 40);
        out.push({ loft: { n: at.length, span: [-aTop, aTop], sections: [sec(z1, o.wall, o.wall + V.rim.h, o.rc, at), sec(z1 + V.rim.w, o.wall, o.wall + V.rim.h, o.rc, at)] } });
      }
      // Knife-edge baffles from the mouth inwards, standing depth into the hood (black).
      for (let z = z1 + o.baffle.pitch; PANE_OUT - z >= o.baffle.from; z += o.baffle.pitch) {
        out.push(Object.assign(loft([sec(z - o.baffle.t, -o.baffle.depth, 0.1, o.rc), sec(z, -o.baffle.depth, 0.1, o.rc)]), { clip: V ? outside.slice(1) : [], material: 'pps-black', colour: '#1c1d20', sim: false }));
      }
      return out;
    }
    // The farthest point from the tower axis (the mouth's outer corners): the head's new reach.
    const reach = Math.hypot(-z1, mouth[0] + o.wall);
    // Wall area for the mass (ASA 1.07 g/cm3, the wall 3 mm; baffles and flange on top); the
    // visor has the top and the sides, those from the window's height at the head down to the cut
    // at the mouth.
    const perim = (h) => (V ? 2 * h[0] + (2 * h[1] + (h[1] - V.frontCut)) : 2 * (h[0] + h[1]) * 2 + (2 * Math.PI - 8) * o.rc);
    const slope = V ? Math.atan((V.rise + half(z0)[1] - mouth[1]) / (z0 - z1)) / D2R : 0;
    const area = ((perim(mouth) + perim(half(z0))) / 2) * (z0 - z1);
    const nBaffles = Math.max(0, Math.floor((o.length - o.baffle.from) / o.baffle.pitch));
    const cm3 = (area * o.wall + nBaffles * perim(mouth) * o.baffle.depth * o.baffle.t + perim(half(z0)) * o.flange.w * o.flange.t) / 1000;
    return { o, c, z0, z1, half, mouth, entry, reach, cm3, nBaffles, slope, prims };
  }

  function part(Yrange, opts) {
    const d = make(opts);
    const m = d.mouth;
    return {
      id: 'sun-hood', group: 'head', moves: 'rotating', material: 'powder-white', colour: '#eef1f4', kicker: 'Sun hood',
      label: d.o.visor
        ? 'Sun hood (ASA print, matt white outside, matt black inside): a visor over the window like a traffic light\'s, open below, clear of the camera\'s field'
        : 'Sun hood (ASA print, matt white outside, matt black inside): a flared tube in front of the window, clear of the camera\'s field',
      dims: `from the head tube (r ${TUBE_R}) to the mouth ${d.o.length} mm out from the pane (z ${r1(d.z1)}), inner ${r1(2 * m[0])} x ${r1(2 * m[1])} mm there;${d.o.visor ? ` a visor with no floor, its top falling ${r1(d.slope)} deg outwards and crowned ${d.o.visor.crown} mm (the water to the sides), a rounded rim ${d.o.visor.rim.h} x ${d.o.visor.rim.w} mm along the mouth's edge, its sides cut from the window's bottom edge at the head to ${d.o.visor.frontCut} mm over the axis at the mouth;` : ''} walls ${CLEAR.deg} deg outside the field (${r1(FOV.h)} x ${r1(FOV.v)} deg half, 840 mm on the a9 III) and ${CLEAR.mm} mm outside the 160 mm aperture; ${d.o.wall} mm wall with a ${d.o.liner} mm black liner, ${d.nBaffles} knife-edge baffles ${d.o.baffle.depth} mm deep every ${d.o.baffle.pitch} mm, a saddle flange on the tube; the direct sun reaches the lens front's glass only within ${r1(d.entry.h)} deg aside and ${r1(d.entry.v)} deg up of the axis (focused only within ${DANGER} deg); the head now reaches r ${Math.round(d.reach)} (the rain hood: 292.5); about ${Math.round(d.cm3)} cm3, ${r1(d.cm3 * 1.07 / 1000)} kg in ASA; ${Yrange(r1(S.WIN.y - m[1] - d.o.wall), r1(S.WIN.y + m[1] + d.o.wall))} at the mouth`,
      prims: d.prims()
    };
  }

  // Display only (layer 'light'): the camera's field from the pane out to 3 m (blue), the
  // directions from which the direct sun still reaches the lens front, from the mouth out to
  // 1.5 m (amber), the danger cone round the axis out to 3 m (red outline).
  function cones(opts) {
    const d = make(opts);
    const [cx, cy] = d.c;
    // A four-sided frustum along -z from z0 to z1: half sizes h0 at z0, widening at ah, av deg.
    const frustum = (z0, z1, h0, ah, av) => {
      const pts = [];
      [z0, z1].forEach((z) => {
        const s = Math.abs(z - z0);
        const hx = h0[0] + s * Math.tan(ah * D2R);
        const hy = h0[1] + s * Math.tan(av * D2R);
        pts.push([cx - hx, cy - hy, z], [cx + hx, cy - hy, z], [cx + hx, cy + hy, z], [cx - hx, cy + hy, z]);
      });
      return { mesh: { points: pts, faces: [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]] } };
    };
    // overlays reaching 3 m out: the view frames the unit, not them (frame: false)
    const base = { group: 'head', moves: 'rotating', layer: 'light', edges: false, frame: false };
    return [
      Object.assign({ id: 'light-field', colour: '#3d8bfd', alpha: 0.12, kicker: 'Camera field', label: `The camera's field (${r1(2 * FOV.h)} x ${r1(2 * FOV.v)} deg at 840 mm), from the pane out to 3 m`, dims: 'display only', prims: [frustum(PANE_OUT, PANE_OUT - 3000, [BEAM, BEAM], FOV.h, FOV.v)] }, base),
      Object.assign({ id: 'light-entry', colour: '#f2b705', alpha: 0.14, kicker: 'Sun entry', label: `Directions from which the direct sun still reaches the lens front's glass past the sun hood: within ${r1(d.entry.h)} deg aside and ${r1(d.entry.v)} deg up of the axis (drawn from the mouth out to 1.5 m); only within ${DANGER} deg is it focused`, dims: 'display only', prims: [frustum(d.z1, d.z1 - 1500, d.mouth, d.entry.h, d.entry.v)] }, base),
      Object.assign({ id: 'light-danger', colour: '#e5484d', alpha: 0.1, kicker: 'Danger cone', label: `Danger cone: the sun within ${DANGER} deg of the axis is focused into the lens and the camera; the controller keeps the camera off it (DECISIONS sun-in-view)`, dims: 'display only', prims: [frustum(PANE_OUT, PANE_OUT - 3000, [BEAM, BEAM], DANGER, DANGER)] }, base)
    ];
  }

  // The window for the Sunlight view (engine/cabinet3d-light.js), assembly frame at home: the
  // pane's outer face, the mirror's face plane and outline, the lens front, what passes the light
  // and what stops it.
  function light() {
    const M = S.M;
    return {
      pane: { centre: [S.WIN.x, S.yn(S.WIN.y), PANE_OUT], half: [83.8, 83.8], axis: [0, 0, -1] },
      mirror: { y0: S.yn(M.y0), k: M.k, cx: M.cx, cz: M.cz, r: M.r },
      detector: { y: S.yn(LENS_FRONT), cx: M.cx, cz: M.cz, r: BEAM },
      glass: ['window-pane'],
      parts: ['sun-hood', 'optics-shroud', 'window-block', 'window-clamp-frame', 'mi-head-tube', 'mi-roof', 'mount3-mirror-mount'],
      models: ['window-block', 'window-clamp-frame', 'window-pane', 'mi-head-tube', 'mi-roof', 'mount3-mirror-mount'],
      danger: DANGER, start: 800, ground: 0
    };
  }

  return { make, part, cones, light, FOV, DANGER, PANE_OUT, BEAM, TO_LENS, CLEAR, DEFAULTS };
})();
