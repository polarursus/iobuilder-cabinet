window.Wiring = window.Wiring || {};

// Overview connection map, outside devices: every device of data.js that the cabinet layout
// does not place gets a compact block outside the enclosure, on the side its conductors enter
// from. A conductor to a side-wall or top item enters on that side; one to the plate enters
// through the back-wall entries, drawn at the bottom edge. Devices that only meet other outside
// devices take their side over. Along its side a device sits near the mean position of the
// devices it connects to, so the rows run roughly in the order of their entries.
Wiring.mapOutside = (function () {
  'use strict';

  const PRIORITY = ['bottom', 'left', 'right', 'top'];
  const TOWARD = { bottom: 'top', top: 'bottom', left: 'right', right: 'left' };
  const DEFAULTS = { gap: 55, itemGap: 8, pitch: 4.5, minLength: 24, depth: 16, sideDepth: 30 };

  const devOf = (ref) => Wiring.cabinetEnds.devOf(ref);
  const centre = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

  function neighbours(ends) {
    const map = new Map();
    ends.forEach((e) => {
      const d = devOf(e.at);
      const o = devOf(e.other);
      if (!d || !o || d === o) return;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(o);
    });
    return map;
  }

  function sideOfBlock(layout, b) {
    if (b.kind === 'wall') return b.wall === 'back' ? 'bottom' : b.wall;
    if (layout.openings.length) return 'bottom';
    const c = centre(b);
    const W = layout.enclosure.w;
    const H = layout.enclosure.h;
    const dist = { left: c.x, right: W - c.x, top: c.y, bottom: H - c.y };
    return PRIORITY.slice().sort((p, q) => dist[p] - dist[q])[0];
  }

  function pickSide(votes) {
    let best = null;
    PRIORITY.forEach((s) => {
      if (votes[s] > 0 && (!best || votes[s] > votes[best])) best = s;
    });
    return best || 'bottom';
  }

  function decide(layout, pending, nb, placed) {
    const sides = new Map();
    const prefs = new Map();
    const W = layout.enclosure.w;
    const H = layout.enclosure.h;
    for (let iter = 0; iter < 4; iter++) {
      pending.forEach((d) => {
        const votes = { bottom: 0, left: 0, right: 0, top: 0 };
        (nb.get(d.id) || []).forEach((o) => {
          if (placed.has(o)) votes[sideOfBlock(layout, placed.get(o)[0])] += 1;
          else if (sides.has(o)) votes[sides.get(o)] += 1;
        });
        sides.set(d.id, pickSide(votes));
      });
      pending.forEach((d) => {
        const side = sides.get(d.id);
        const axis = side === 'bottom' || side === 'top' ? 'x' : 'y';
        const values = [];
        (nb.get(d.id) || []).forEach((o) => {
          if (placed.has(o)) values.push(centre(placed.get(o)[0])[axis]);
          else if (prefs.has(o)) values.push(prefs.get(o));
        });
        const fallback = axis === 'x' ? W / 2 : H / 2;
        prefs.set(d.id, values.length ? values.reduce((a, v) => a + v, 0) / values.length : fallback);
      });
    }
    return { sides, prefs };
  }

  function extent(layout) {
    const all = layout.blocks.concat(layout.entries);
    return {
      x1: Math.min(0, ...all.map((b) => b.x)),
      y1: Math.min(0, ...all.map((b) => b.y)),
      x2: Math.max(layout.enclosure.w, ...all.map((b) => b.x + b.w)),
      y2: Math.max(layout.enclosure.h, ...all.map((b) => b.y + b.h))
    };
  }

  // Packs a row in the order of the preferred centres, then shifts it so the centres sit on
  // their preferences on average.
  function pack(items, gap) {
    items.sort((a, b) => a.pref - b.pref);
    let cursor = -Infinity;
    items.forEach((it) => {
      it.pos = Math.max(it.pref - it.len / 2, cursor);
      cursor = it.pos + it.len + gap;
    });
    const shift = items.reduce((a, it) => a + (it.pref - (it.pos + it.len / 2)), 0) / Math.max(1, items.length);
    items.forEach((it) => { it.pos += shift; });
  }

  function place(layout, data, ends, options) {
    const opt = Object.assign({}, DEFAULTS, options || {});
    const placed = new Map();
    layout.blocks.forEach((b) => {
      if (!b.device) return;
      if (!placed.has(b.device)) placed.set(b.device, []);
      placed.get(b.device).push(b);
    });
    const pending = data.devices.filter((d) => !placed.has(d.id));
    if (!pending.length) return;
    const nb = neighbours(ends);
    const { sides, prefs } = decide(layout, pending, nb, placed);
    const box = extent(layout);
    const rows = { bottom: [], top: [], left: [], right: [] };
    pending.forEach((d) => {
      const side = sides.get(d.id);
      const counts = new Map();
      ends.forEach((e) => {
        if (devOf(e.at) === d.id) counts.set(e.at, (counts.get(e.at) || 0) + 1);
      });
      const slots = d.pins.reduce((a, p) => a + Math.max(1, counts.get(`${d.id}.${p.id}`) || 0), 0);
      const len = Math.max(opt.minLength, slots * opt.pitch + 6);
      rows[side].push({ d, side, pref: prefs.get(d.id), len });
      if ((d.location || 'plate') !== 'outside') {
        layout.warnings.push({ level: 'warn', text: `-${d.id}: not in the cabinet layout; the overview map draws it outside the enclosure.` });
      }
    });
    Object.entries(rows).forEach(([side, items]) => {
      if (!items.length) return;
      pack(items, opt.itemGap);
      const horizontal = side === 'bottom' || side === 'top';
      const depth = horizontal ? opt.depth : opt.sideDepth;
      items.forEach((it) => {
        let rect;
        if (side === 'bottom') rect = { x: it.pos, y: box.y2 + opt.gap, w: it.len, h: depth };
        else if (side === 'top') rect = { x: it.pos, y: box.y1 - opt.gap - depth, w: it.len, h: depth };
        else if (side === 'left') rect = { x: box.x1 - opt.gap - depth, y: it.pos, w: depth, h: it.len };
        else rect = { x: box.x2 + opt.gap, y: it.pos, w: depth, h: it.len };
        layout.blocks.push(Object.assign({
          id: `out-${it.d.id}`, kind: 'outside', side, device: it.d.id, group: it.d.group, location: it.d.location || 'outside',
          cls: 'dev', label: `-${it.d.id}`, obstacle: true, faces: { inner: TOWARD[side], outer: null }
        }, rect));
      });
    });
  }

  return { place };
})();
