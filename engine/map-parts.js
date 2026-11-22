window.Wiring = window.Wiring || {};

// Overview connection map, drawing parts: plain SVG primitives ({ tag, attrs, text }) and wire
// specs for a map scene (map-scene.js), in sheet pixels. map-view.js turns them into JointJS
// cells; tools/map-svg.js writes them into a standalone SVG.
Wiring.mapParts = (function () {
  'use strict';

  const OFFSET = 30;
  const TAG_CHAR = 4.6;
  const TAG_GAP = 7;
  const PIN_LABEL_GAP = 4;
  const BAND_TITLES = { left: 'LEFT SIDE WALL · folded out', right: 'RIGHT SIDE WALL · folded out', top: 'TOP · folded out' };

  function prim(list, tag, attrs, text) {
    list.push({ tag, attrs, text });
  }

  function backdrop(scene, o) {
    const out = [];
    const r = (rc, cls) => prim(out, 'rect', { x: rc.x + o, y: rc.y + o, width: rc.w, height: rc.h, class: cls });
    scene.bands.forEach((b) => {
      r(b, 'm-band');
      const anchor = { left: 'start', right: 'end' }[b.side] || 'middle';
      const x = b.side === 'left' ? b.x + 8 : b.side === 'right' ? b.x + b.w - 8 : b.x + b.w / 2;
      prim(out, 'text', { x: x + o, y: b.y + 14 + o, class: 'm-band-title', 'text-anchor': anchor }, BAND_TITLES[b.side] || b.side);
    });
    r(scene.enclosure, 'm-enc');
    r(scene.plate, 'm-plate');
    scene.rails.forEach((rail) => {
      r({ x: rail.x, y: rail.y - rail.h / 2, w: rail.x2 - rail.x, h: rail.h }, 'm-rail');
      prim(out, 'text', { x: rail.x - 5 + o, y: rail.y + o, class: 'm-duct-label', 'text-anchor': 'end', 'dominant-baseline': 'central' }, rail.id);
    });
    scene.ducts.forEach((d) => {
      r(d, 'm-duct');
      const h = d.axis === 'h';
      prim(out, 'text', {
        x: (h ? d.x - 5 : d.x + d.w / 2) + o, y: (h ? d.y + d.h / 2 : d.y + d.h + 12) + o,
        class: 'm-duct-label', 'text-anchor': h ? 'end' : 'middle', 'dominant-baseline': 'central'
      }, d.id);
    });
    scene.entries.forEach((e) => {
      r(e, 'm-entry');
      prim(out, 'text', { x: e.x + e.w / 2 + o, y: e.y + e.h / 2 + o, class: 'm-entry-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, e.label);
    });
    return out;
  }

  // Terminal group names sit below the rail line, clear of the clamp labels; jumpers are bars
  // across the blocks they bridge.
  function overlay(scene, o) {
    const out = [];
    scene.jumpers.forEach((j) => prim(out, 'line', { x1: j.x1 + o, y1: j.y + o, x2: j.x2 + o, y2: j.y + o, class: 'm-jumper' }));
    scene.groups.forEach((g) => {
      const text = `-${g.device}`;
      const cx = (g.x + g.x2) / 2 + o;
      const cy = g.railY + 6.5 * scene.scale + o;
      const len = text.length * 6.6 + 6;
      if (g.x2 - g.x >= len) {
        prim(out, 'rect', { x: cx - len / 2, y: cy - 7, width: len, height: 14, rx: 2, class: 'm-group-box' });
        prim(out, 'text', { x: cx, y: cy, class: 'm-group', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, text);
      } else {
        prim(out, 'rect', { x: cx - 7, y: cy - len / 2, width: 14, height: len, rx: 2, class: 'm-group-box' });
        prim(out, 'text', { x: cx, y: cy, class: 'm-group', 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `rotate(-90 ${cx} ${cy})` }, text);
      }
    });
    return out;
  }

  // Pin labels run into the block from the pin: rotated on the top and bottom faces and at
  // clamps, level on the side faces.
  function pinLabel(p, b) {
    const x = p.x - b.x;
    const y = p.y - b.y;
    const [dx, dy] = p.dir;
    if (dx === 0) {
      const ty = y - dy * PIN_LABEL_GAP;
      return { x, y: ty, 'text-anchor': dy < 0 ? 'end' : 'start', transform: `rotate(-90 ${x} ${ty})` };
    }
    return { x: x - dx * PIN_LABEL_GAP, y, 'text-anchor': dx > 0 ? 'end' : 'start' };
  }

  // Block tag away from the faces that carry pins.
  function tagPosition(b, pins) {
    const faces = new Set(pins.filter((p) => !p.clamp).map((p) => `${p.dir[0]},${p.dir[1]}`));
    let fx = 0.5;
    let fy = 0.5;
    if (faces.has('0,-1') && !faces.has('0,1')) fy = 0.75;
    if (faces.has('0,1') && !faces.has('0,-1')) fy = 0.25;
    if (faces.has('1,0') && !faces.has('-1,0')) fx = 0.4;
    if (faces.has('-1,0') && !faces.has('1,0')) fx = 0.6;
    return { x: b.w * fx, y: b.h * fy };
  }

  // Primitives of one block, relative to its top left corner.
  function blockPrims(b, pins) {
    const prims = [];
    const loc = b.location ? ` loc-${b.location}` : '';
    const group = b.group ? ` g-${b.group}` : '';
    const cls = `m-block m-${b.kind} ${b.cls.split(' ').map((c) => `m-${c}`).join(' ')}${group}${loc}`;
    // Round items keep straight faces for their pins, with strongly rounded corners.
    const r = b.round ? Math.min(b.w, b.h) / 4 : 0;
    prim(prims, 'rect', Object.assign({ x: 0, y: 0, width: b.w, height: b.h, class: cls }, r ? { rx: r, ry: r } : {}));
    const named = ['device', 'wall', 'outside', 'door', 'reserve'].includes(b.kind);
    if (named && b.label) {
      const text = b.kind === 'reserve' ? 'reserve' : b.label;
      const at = tagPosition(b, pins);
      const vertical = b.w < text.length * 6.8 + 6 && b.h > b.w;
      prim(prims, 'text', Object.assign({ x: at.x, y: at.y, class: b.kind === 'reserve' ? 'm-reserve-label' : 'm-tag-block', 'text-anchor': 'middle', 'dominant-baseline': 'central' },
        vertical ? { transform: `rotate(-90 ${at.x} ${at.y})` } : {}), text);
    }
    pins.forEach((p) => {
      const pcls = `m-pin${p.idle ? ' m-pin-idle' : ''}${p.kind === 'conn' ? ' m-pin-conn' : ''}`;
      const ends = p.endPoints.length ? p.endPoints : [[p.x, p.y]];
      ends.forEach(([ex, ey]) => prim(prims, 'rect', { x: ex - b.x - 2, y: ey - b.y - 2, width: 4, height: 4, class: pcls }));
      if (p.label) prim(prims, 'text', Object.assign({ class: `m-pin-label${p.idle ? ' m-pin-idle' : ''}`, 'dominant-baseline': 'central' }, pinLabel(p, b)), p.label);
    });
    return prims;
  }

  function tipText(route, link) {
    const name = link ? `${link.tag}: ${link.fromName} – ${link.toName}` : `${route.tag}: ${route.from || ''} – ${route.to || ''}`;
    return [name, route.fn || (link && link.fn) || ''].filter(Boolean).join('\n');
  }

  // Tags beside both ends on the first and last straight piece: just outside the block when the
  // piece leaves enough room there, else between a clamp and the block edge, else none.
  // Distance from the start (negative: from the end) of the line.
  function endTags(route, blockById) {
    const pts = route.points;
    const tag = route.tag;
    const text = tag.length * TAG_CHAR;
    const len = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    const place = (end, piece) => {
      const b = end.blockId ? blockById.get(end.blockId) : null;
      if (!b) return null;
      const [dx, dy] = end.dir;
      const inside = dx > 0 ? b.x + b.w - end.x : dx < 0 ? end.x - b.x : dy > 0 ? b.y + b.h - end.y : end.y - b.y;
      if (piece - inside >= text + 2 * TAG_GAP) return inside + TAG_GAP + text / 2;
      if (inside >= text + 2 * TAG_GAP) return TAG_GAP + text / 2;
      return null;
    };
    const tags = [];
    const a = place(route.source, len(pts[0], pts[1]));
    const b = place(route.target, len(pts[pts.length - 1], pts[pts.length - 2]));
    if (a !== null) tags.push({ distance: a, text: tag });
    if (b !== null) tags.push({ distance: -b, text: tag });
    return tags;
  }

  function wireClasses(route, link) {
    const kind = link ? link.kind : route.type === 'bundle core' ? 'core' : route.kind;
    const color = link ? link.color : route.color;
    return { line: `w-line k-${kind} c-${color}`, stripe: `w-stripe k-${kind} s-${color}` };
  }

  const wireId = (route) => route.linkId || `map:${route.type}:${route.id}`.replace(/\s+/g, '-');

  // Everything to draw, offset into the sheet border. Links take colour and kind from the model
  // so wire-list edits show at once.
  function build(scene, model) {
    const o = OFFSET;
    const linkById = new Map(model.links.map((l) => [l.id, l]));
    const endPoints = new Map();
    scene.routes.forEach((r) => [r.source, r.target].forEach((e) => { if (e.endId) endPoints.set(e.endId, [e.x, e.y]); }));
    const pinsByBlock = new Map();
    scene.pins.forEach((p) => {
      if (!pinsByBlock.has(p.blockId)) pinsByBlock.set(p.blockId, []);
      pinsByBlock.get(p.blockId).push(Object.assign({}, p, { endPoints: p.endIds.map((id) => endPoints.get(id)).filter(Boolean) }));
    });
    const shift = (e) => Object.assign({}, e, { x: e.x + o, y: e.y + o });
    const blockById = new Map(scene.blocks.map((b) => [b.id, b]));
    return {
      offset: o,
      backdrop: backdrop(scene, o),
      overlay: overlay(scene, o),
      blocks: scene.blocks.map((b) => ({ id: `map:${b.id}`, device: b.device || '', x: b.x + o, y: b.y + o, w: b.w, h: b.h, prims: blockPrims(b, pinsByBlock.get(b.id) || []) })),
      wires: scene.routes.map((r) => {
        const link = r.linkId ? linkById.get(r.linkId) : null;
        return {
          id: wireId(r), group: r.group, linkId: r.linkId || null, devices: r.devices, route: r,
          source: shift(r.source), target: shift(r.target), points: r.points.map(([x, y]) => [x + o, y + o]),
          classes: wireClasses(r, link), tip: tipText(r, link), tags: endTags(r, blockById)
        };
      })
    };
  }

  return { build, wireClasses, tipText, endTags, wireId, OFFSET };
})();
