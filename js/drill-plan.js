window.Wiring = window.Wiring || {};

// Drilling plan derived from the layout in cabinet.js.
// Plate holes: plate coordinates, front view, from the top left corner of the plate.
// Wall cut-outs keep the wall coordinates of cabinet.js: side walls seen from outside, from the
// back edge (a) and the top edge (b); the top seen from above, from the left edge (a) and the
// back edge (b); the back wall seen from the front, centre from the left edge (a) and the top (b).
// Rectangular cut-outs on the side walls (EDGE_KINDS) are also located by their edges, seen from
// outside: the right edge from the right end of the wall (the back on the right wall, the door
// on the left wall) and the bottom edge from the bottom of the enclosure. Items carried by a
// printed panel (cabinet.js panels) are cut in the panel, not in the wall: the wall gets the
// panel's opening and fixing holes, and panels() gives the panel's own holes.
Wiring.drillPlan = (function () {
  'use strict';

  // Clearance holes, ISO 273 medium series.
  const CLEAR = { M3: 3.4, M4: 4.5, M6: 6.6 };
  const RAIL_END = 15;
  const DUCT_END = 30;
  // Ducts longer than this get a third screw in the middle.
  const DUCT_SPLIT = 320;

  // Fixing keys of the plate holes, listed under the hole table.
  const FIX = {
    A: 'M4 × 10, lock nut behind (rails; ducts through their base)',
    F: 'M4 × 10, serrated washers under head and nut (PE bond), lock nut behind',
    B: 'M4 × 10 from behind into the standoff, before the plate goes in',
    C: 'M4 × 10, lock nut; mark through the part, then drill',
    D: 'M6 × 20 from behind, on the bench: -XE3 with lug, clamps held by a plain nut',
    E: 'tie through D4 base, T1, behind the plate and out at T2, before fitting it'
  };

  // Cut-out kinds of the wall items (cut: '<kind>' in cabinet.js walls). screws: centres from
  // the cut-out centre in the view of the wall, x along the view, y down.
  const CUTS = {
    D: { dia: 24, screws: [[-9.5, -12], [9.5, 12]], thread: 'M3', spec: 'D-size, 2 × Ø3.4 diagonal 19 × 24' },
    FAN92: { dia: 89, screws: [[-41.25, -41.25], [41.25, -41.25], [-41.25, 41.25], [41.25, 41.25]], thread: 'M4', spec: '92 mm, 4 × Ø4.5 on 82.5 × 82.5' },
    D22: { dia: 22.5, spec: '22 mm control unit' },
    SLOT: { spec: 'slot, corners R5' },
    PART: { spec: 'cut-out to the part; outline shown' },
    PANEL: { spec: 'printed panel: cut-out under it' }
  };
  const EDGE_KINDS = new Set(['PART', 'PANEL']);

  const round1 = (v) => Math.round(v * 10) / 10;

  // A rail that carries a PE block with a contact foot also bonds the plate through its screws.
  function railHoles(cab) {
    return cab.rails.flatMap((r) => {
      const bonds = r.items.some((it) => it.part === 'TB-PE-4');
      return [r.x + RAIL_END, r.x + r.length - RAIL_END].map((x, i) => ({
        id: `${r.id}.${i + 1}`, x: round1(x), y: r.y, dia: CLEAR.M4, fix: bonds ? 'F' : 'A', use: `rail ${r.id}${bonds ? ' (PE bond)' : ''}`
      }));
    });
  }

  function ductHoles(cab) {
    return cab.ducts.flatMap((d) => {
      const vertical = d.h > d.w;
      const len = vertical ? d.h : d.w;
      const at = [DUCT_END, len - DUCT_END];
      if (len > DUCT_SPLIT) at.splice(1, 0, len / 2);
      return at.map((a, i) => ({
        id: `${d.id}.${i + 1}`,
        x: round1(vertical ? d.x + d.w / 2 : d.x + a),
        y: round1(vertical ? d.y + a : d.y + d.h / 2),
        dia: CLEAR.M4, fix: 'A', use: `duct ${d.id}`
      }));
    });
  }

  function deviceHoles(cab) {
    const out = [];
    cab.free.forEach((f) => {
      (f.standoffs && f.standoffs.at || []).forEach(([cx, cy], i) => out.push({
        id: `${f.ref}.${i + 1}`, x: round1(f.x + cx), y: round1(f.y + cy), dia: CLEAR.M4, fix: 'B', use: `standoff -${f.ref}`
      }));
      (f.holes || []).forEach((h, i) => out.push({
        id: `${f.ref}.${i + 1}`, x: round1(f.x + h.x), y: round1(f.y + h.y), dia: CLEAR[h.thread], fix: h.fix,
        use: h.use, transfer: !!h.transfer
      }));
    });
    (cab.fixings || []).forEach((h) => out.push({ id: h.id, x: h.x, y: h.y, dia: h.dia || CLEAR[h.thread], fix: h.fix, use: h.use }));
    return out;
  }

  function plate(cab) {
    return railHoles(cab).concat(ductHoles(cab), deviceHoles(cab));
  }

  // Cut list: rails (x1..x2 on their centre line y1) and ducts (their outline), plate coordinates.
  function pieces(cab) {
    const rails = cab.rails.map((r) => ({ id: r.id, kind: 'rail', size: 'TS 35 × 7.5', length: r.length, x1: r.x, x2: r.x + r.length, y1: r.y, y2: r.y }));
    const ducts = cab.ducts.map((d) => ({ id: d.id, kind: 'duct', size: d.size, length: Math.max(d.w, d.h), x1: d.x, x2: d.x + d.w, y1: d.y, y2: d.y + d.h }));
    return rails.concat(ducts);
  }

  // Edges of a side-wall rectangle (z, y, w, h) seen from outside: right = distance of its right
  // edge from the right end of the wall, bottom = of its bottom edge from the bottom.
  function edgesOf(cab, wall, r) {
    return {
      right: round1(wall === 'right' ? r.z : cab.enclosure.d - (r.z + r.w)),
      bottom: round1(cab.enclosure.h - (r.y + r.h))
    };
  }

  function cutOf(cab, it) {
    const kind = CUTS[it.cut] ? it.cut : 'PART';
    const def = CUTS[kind];
    const side = it.wall === 'left' || it.wall === 'right';
    const c = side ? { a: it.z + it.w / 2, b: it.y + it.h / 2 } : it.wall === 'top' ? { a: it.x, b: it.z } : { a: it.x, b: it.y };
    return {
      ref: it.ref, label: it.label, wall: it.wall, kind, spec: def.spec,
      a: round1(c.a), b: round1(c.b),
      dia: def.dia || 0,
      w: def.dia || it.w, h: def.dia || it.h,
      edge: side && EDGE_KINDS.has(kind) ? edgesOf(cab, it.wall, it) : null,
      screws: (def.screws || []).map(([dx, dy]) => ({ dx, dy, dia: CLEAR[def.thread] }))
    };
  }

  // The wall cut-out under a printed panel, centred on the panel (w, h = panel outline): its
  // opening, the fixing holes and, for orientation, the places of the panel; dx, dy from the
  // centre in the view from outside, where x runs against z on the right wall.
  function panelCut(cab, p) {
    const sign = p.wall === 'right' ? -1 : 1;
    const [iz, iy] = p.opening.inset;
    const open = { z: p.z + iz, y: p.y + iy, w: p.w - 2 * iz, h: p.h - 2 * iy };
    const cz = p.z + p.w / 2;
    const cy = p.y + p.h / 2;
    const byRef = new Map((cab.walls || []).map((it) => [it.ref, it]));
    const places = p.items.map((ref) => byRef.get(ref)).filter(Boolean).concat(p.spares || []);
    return {
      ref: p.ref, label: p.label, wall: p.wall, kind: 'PANEL', spec: CUTS.PANEL.spec,
      a: round1(cz), b: round1(cy), dia: 0, w: p.w, h: p.h,
      edge: edgesOf(cab, p.wall, p),
      opening: { w: open.w, h: open.h, r: p.opening.r, edge: edgesOf(cab, p.wall, open) },
      screws: p.screws.at.map(([dz, dy]) => ({ dx: sign * (p.z + dz - cz), dy: p.y + dy - cy, dia: CLEAR[p.screws.thread] })),
      places: places.map((it) => ({ ref: it.ref, dx: sign * (it.z + it.w / 2 - cz), dy: it.y + it.h / 2 - cy, w: it.w, h: it.h }))
    };
  }

  function walls(cab) {
    const out = { left: [], right: [], top: [], back: [] };
    const carried = new Set((cab.panels || []).flatMap((p) => p.items));
    (cab.walls || []).forEach((it) => { if (out[it.wall] && !carried.has(it.ref)) out[it.wall].push(cutOf(cab, it)); });
    (cab.panels || []).forEach((p) => { if (out[p.wall]) out[p.wall].push(panelCut(cab, p)); });
    return out;
  }

  // The printed panels with their own holes, seen from outside, x from the right edge and y
  // from the bottom edge of the panel: the cut of each place, a D-size place with all four
  // screw holes so the flange fits on either diagonal, and the fixing holes; screw dx, dy from
  // the hole centre, x to the right, y down.
  function panels(cab) {
    const byRef = new Map((cab.walls || []).map((it) => [it.ref, it]));
    return (cab.panels || []).map((p) => {
      const right = (z) => round1(p.wall === 'right' ? z - p.z : p.z + p.w - z);
      const bottom = (y) => round1(p.y + p.h - y);
      const place = (it, spare) => {
        const def = CUTS[it.cut] || CUTS.PART;
        const pair = def.screws && def.screws.length === 2 ? def.screws[0].map(Math.abs) : null;
        const screws = pair ? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [i * pair[0], j * pair[1]]) : def.screws || [];
        return {
          ref: it.ref, label: it.label, note: it.note || '', spare, kind: it.cut, spec: def.spec,
          x: right(it.z + it.w / 2), y: bottom(it.y + it.h / 2), dia: def.dia || 0, w: it.w, h: it.h,
          screws: screws.map(([dx, dy]) => ({ dx, dy, dia: CLEAR[def.thread] }))
        };
      };
      const [iz, iy] = p.opening.inset;
      return {
        ref: p.ref, label: p.label, wall: p.wall, w: p.w, h: p.h, t: p.t, note: p.note || '',
        places: p.items.map((ref) => byRef.get(ref)).filter(Boolean).map((it) => place(it, false))
          .concat((p.spares || []).map((it) => place(it, true))),
        fixing: p.screws.at.map(([dz, dy]) => ({ x: round1(p.wall === 'right' ? dz : p.w - dz), y: round1(p.h - dy), dia: CLEAR[p.screws.thread], use: p.screws.use || p.screws.thread })),
        opening: { x: iz, y: iy, w: p.w - 2 * iz, h: p.h - 2 * iy, r: p.opening.r }
      };
    });
  }

  return { plate, pieces, walls, panels, FIX, CUTS, CLEAR };
})();
