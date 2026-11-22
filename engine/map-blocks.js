window.Wiring = window.Wiring || {};

// Overview connection map, placement: every component of the cabinet as a block in its
// physical place, in millimetres from the top left corner of the enclosure front (y down).
// Rail items and free items stand on the mounting plate. The side walls and the top are folded
// out flat around the back wall, as in a box net seen from the front: a side-wall item sits
// beside its edge at its distance from the back wall, a top item above the top edge at its
// distance from the back wall, so items that only differ in depth stay apart. Back-wall entries
// keep their place at the bottom edge. Devices of data.js that the cabinet layout does not
// place are left to map-outside.js.
Wiring.mapBlocks = (function () {
  'use strict';

  // The outline of the box net blocks routing on its outer side, except at back-wall entries
  // and in front of the outer ends of wall items; the fold lines between the back wall and the
  // folded-out walls stay open.
  const WALL = 4;
  // Room left between the deepest item of a folded-out wall and its outer edge.
  const BAND_MARGIN = 12;

  // Part ids name the terminal family by prefix (TB-FUSE, TB-DIODE, TB-PE ...) and a blue N
  // block by the suffix -N, whatever the size and make that follow.
  function partClass(part) {
    const id = String(part);
    if (id.startsWith('END-STOP')) return 'stop';
    if (id.startsWith('END-PLATE')) return 'endplate';
    if (id.startsWith('TB-PE')) return 'term term-pe';
    if (id.startsWith('TB-FUSE')) return 'term term-fuse';
    if (id.startsWith('TB-DIODE')) return 'term term-diode';
    if (id.startsWith('TB-') && id.endsWith('-N')) return 'term term-n';
    return 'term';
  }

  function deviceInfo(devs, ref) {
    const d = devs.get(ref);
    return d ? { group: d.group, location: d.location || 'plate' } : { group: 'terminal', location: 'plate' };
  }

  function railBlocks(ctx, rail) {
    const { P, devs, out } = ctx;
    out.rails.push({ id: rail.id, x: P.x + rail.x, y: P.y + rail.y, length: rail.length });
    rail.placed.forEach((p, index) => {
      const base = { id: `${rail.id}-${index}`, rail: rail.id, index, x: P.x + p.x, y: P.y + p.y, w: p.w, h: p.h, obstacle: true };
      if (p.kind === 'reserve') {
        out.blocks.push(Object.assign(base, { kind: 'reserve', device: '', cls: 'reserve', label: p.label || 'reserve' }));
      } else if (p.kind === 'device') {
        const info = deviceInfo(devs, p.ref);
        out.blocks.push(Object.assign(base, { kind: 'device', device: p.ref, group: info.group, location: info.location, cls: 'dev', label: `-${p.ref}` }));
      } else {
        const cls = partClass(p.part);
        const kind = (p.clamps || []).length ? 'terminal' : cls;
        out.blocks.push(Object.assign(base, { kind, device: p.ref || '', part: p.part, term: p.term || '', clamps: p.clamps || [], cls, group: 'terminal', location: 'plate' }));
      }
    });
    terminalGroups(ctx, rail);
    jumperBars(ctx, rail);
  }

  // Consecutive parts with the same ref and no gap; groups made only of end plates carry no
  // label, as on the cabinet sheet.
  function terminalGroups(ctx, rail) {
    const { P, out } = ctx;
    let last = null;
    rail.placed.forEach((p, index) => {
      if (p.kind !== 'part' || !p.ref) {
        last = null;
        return;
      }
      const id = `${rail.id}-${index}`;
      const blocks = (p.clamps || []).length ? 1 : 0;
      if (last && last.device === p.ref && Math.abs(last.x2 - (P.x + p.x)) < 0.01) {
        last.x2 = P.x + p.x + p.w;
        last.top = Math.min(last.top, P.y + p.y);
        last.bottom = Math.max(last.bottom, P.y + p.y + p.h);
        last.blockIds.push(id);
        last.blocks += blocks;
      } else {
        last = { device: p.ref, rail: rail.id, railY: P.y + rail.y, x1: P.x + p.x, x2: P.x + p.x + p.w, top: P.y + p.y, bottom: P.y + p.y + p.h, blockIds: [id], blocks };
        out.groups.push(last);
      }
    });
    out.groups = out.groups.filter((g) => g.blocks > 0);
  }

  function jumperBars(ctx, rail) {
    const T = Wiring.cabinet3dTerminals;
    if (!T || !T.jumperGroups) return;
    const { P, out } = ctx;
    T.jumperGroups(rail).forEach(({ key, members, body, slot }) => {
      const first = members[0].p;
      const last = members[members.length - 1].p;
      const y = P.y + first.y + first.h / 2 - (slot.x - body.mid.x);
      out.jumpers.push({ key, device: first.ref, x1: P.x + first.x + first.w / 2, x2: P.x + last.x + last.w / 2, y });
    });
  }

  function freeBlocks(ctx) {
    const { P, cab, devs, out } = ctx;
    cab.free.forEach((f) => {
      const info = deviceInfo(devs, f.ref);
      const named = devs.has(f.ref);
      out.blocks.push({
        id: `free-${f.ref}`, kind: 'device', device: named ? f.ref : '', x: P.x + f.x, y: P.y + f.y, w: f.w, h: f.h,
        group: info.group, location: info.location, cls: 'dev', label: named ? `-${f.ref}` : f.label || f.ref, obstacle: true
      });
    });
    (cab.door || []).forEach((d) => {
      const w = d.dia || d.w;
      const h = d.dia || d.h;
      const info = deviceInfo(devs, d.ref);
      out.blocks.push({ id: `door-${d.ref}`, kind: 'door', device: d.ref, x: d.x - w / 2, y: d.y - h / 2, w, h, group: info.group, location: 'door', cls: 'dev', label: `-${d.ref}`, obstacle: false });
    });
  }

  // Depth of each folded-out wall: how far its deepest item lies from the back wall.
  function bandDepths(cab) {
    const depth = { left: 0, right: 0, top: 0 };
    (cab.walls || []).forEach((it) => {
      if (it.wall === 'left' || it.wall === 'right') depth[it.wall] = Math.max(depth[it.wall], it.z + it.w + BAND_MARGIN);
      else if (it.wall === 'top') depth.top = Math.max(depth.top, it.z + it.h / 2 + BAND_MARGIN);
    });
    (cab.top || []).forEach((t) => { depth.top = Math.max(depth.top, cab.enclosure.d / 2 + t.dia / 2 + BAND_MARGIN); });
    return depth;
  }

  // Side-wall items: z (distance of the edge from the back wall) and w (along the depth) run
  // outward from the side edge; their conductors leave the top and bottom faces as on the 3D
  // stubs, those from outside the far face. Top items: z is the centre, h the size along the
  // depth; they all leave the face towards the top edge.
  function wallBlocks(ctx) {
    const { cab, devs, out, W } = ctx;
    (cab.walls || []).forEach((it) => {
      const isDevice = devs.has(it.ref);
      const info = deviceInfo(devs, it.ref);
      const outer = !it.inside && it.out > 0;
      let rect;
      let faces;
      if (it.wall === 'left') {
        rect = { x: -(it.z + it.w), y: it.y, w: it.w, h: it.h };
        faces = { rule: 'updown', outer: outer ? 'left' : null };
      } else if (it.wall === 'right') {
        rect = { x: W + it.z, y: it.y, w: it.w, h: it.h };
        faces = { rule: 'updown', outer: outer ? 'right' : null };
      } else if (it.wall === 'top') {
        rect = { x: it.x - it.w / 2, y: -(it.z + it.h / 2), w: it.w, h: it.h };
        faces = { inner: 'bottom', outer: outer ? 'top' : null };
      } else {
        rect = { x: it.x - it.w / 2, y: it.y - it.h / 2, w: it.w, h: it.h };
        faces = { inner: 'top', outer: outer ? 'bottom' : null };
      }
      if (!isDevice) {
        out.entries.push(Object.assign({ id: `entry-${it.ref}`, ref: it.ref, wall: it.wall, label: it.label || it.ref, note: it.note || '' }, rect));
        return;
      }
      out.blocks.push(Object.assign({
        id: `wall-${it.ref}`, kind: 'wall', wall: it.wall, device: it.ref, group: info.group, location: info.location,
        cls: `dev${it.inside ? ' inside' : ''}`, label: `-${it.ref}`, obstacle: true, faces, round: !!it.round, outer
      }, rect));
    });
    (cab.top || []).forEach((t) => {
      const info = deviceInfo(devs, t.ref);
      out.blocks.push({
        id: `top-${t.ref}`, kind: 'wall', wall: 'top', device: t.ref, group: info.group, location: info.location,
        x: t.x - t.dia / 2, y: -(cab.enclosure.d / 2 + t.dia / 2), w: t.dia, h: t.dia, cls: 'dev', label: `-${t.ref}`, obstacle: true,
        faces: { inner: 'bottom', outer: null }, round: true
      });
    });
  }

  // Devices beside the enclosure with a position in cabinet.js (enclosure coordinates).
  function outsideBlocks(ctx) {
    const { cab, devs, out } = ctx;
    (cab.outside || []).forEach((o) => {
      const info = deviceInfo(devs, o.ref);
      out.blocks.push({ id: `out-${o.ref}`, kind: 'outside', device: o.ref, x: o.x, y: o.y, w: o.w, h: o.h, group: info.group, location: 'outside', cls: 'dev', label: `-${o.ref}`, obstacle: true });
    });
  }

  // A wall band along [a, b] of an axis, minus the openings.
  function band(list, horizontal, fixed, a, b, openings) {
    let cursor = a;
    openings.slice().sort((p, q) => p[0] - q[0]).forEach(([p, q]) => {
      if (q <= cursor || p >= b) return;
      if (p > cursor) list.push(horizontal ? { x: cursor, y: fixed, w: p - cursor, h: WALL } : { x: fixed, y: cursor, w: WALL, h: p - cursor });
      cursor = Math.max(cursor, q);
    });
    if (cursor < b) list.push(horizontal ? { x: cursor, y: fixed, w: b - cursor, h: WALL } : { x: fixed, y: cursor, w: WALL, h: b - cursor });
  }

  // Outline of the box net: back wall plus the folded-out walls. Back-wall entries open the
  // bottom edge, outer ends of wall items open the far edge of their wall.
  function wallBands(ctx) {
    const { out, W, H, depth } = ctx;
    const L = depth.left;
    const R = depth.right;
    const T = depth.top;
    const outerOf = (wall) => out.blocks.filter((b) => b.kind === 'wall' && b.wall === wall && b.outer);
    const openBottom = out.entries.filter((e) => e.wall === 'back').map((e) => [e.x, e.x + e.w]);
    const w = out.walls;
    band(w, true, H, -L - WALL, W + R + WALL, openBottom);
    band(w, false, -L - WALL, -WALL, H, outerOf('left').map((b) => [b.y, b.y + b.h]));
    band(w, false, W + R, -WALL, H, outerOf('right').map((b) => [b.y, b.y + b.h]));
    band(w, true, -T - WALL, -WALL, W + WALL, outerOf('top').map((b) => [b.x, b.x + b.w]));
    if (L > 0) w.push({ x: -L - WALL, y: -WALL, w: L + WALL, h: WALL });
    if (R > 0) w.push({ x: W, y: -WALL, w: R + WALL, h: WALL });
    if (T > 0) {
      w.push({ x: -WALL, y: -T - WALL, w: WALL, h: T });
      w.push({ x: W, y: -T - WALL, w: WALL, h: T });
    }
    out.openings = openBottom;
    out.bands = { left: L, right: R, top: T };
  }

  function build(data, cab, calc) {
    const devs = new Map(data.devices.map((d) => [d.id, d]));
    const P = { x: cab.plate.x, y: cab.plate.y };
    const W = cab.enclosure.w;
    const H = cab.enclosure.h;
    const out = {
      enclosure: { w: W, h: H },
      plate: { x: P.x, y: P.y, w: cab.plate.w, h: cab.plate.h },
      ducts: cab.ducts.map((d) => ({ id: d.id, x: P.x + d.x, y: P.y + d.y, w: d.w, h: d.h, axis: d.w >= d.h ? 'h' : 'v', size: d.size })),
      rails: [],
      blocks: [],
      groups: [],
      jumpers: [],
      entries: [],
      walls: [],
      openings: [],
      bands: null,
      warnings: []
    };
    const ctx = { cab, devs, out, P, W, H, depth: bandDepths(cab) };
    calc.rails.forEach((r) => railBlocks(ctx, r));
    freeBlocks(ctx);
    wallBlocks(ctx);
    outsideBlocks(ctx);
    wallBands(ctx);
    return out;
  }

  // Face geometry of a rect: the edge line, its outward direction and its axis along the edge.
  function face(rect, name) {
    switch (name) {
      case 'top': return { name, x1: rect.x, y1: rect.y, x2: rect.x + rect.w, y2: rect.y, dir: [0, -1], along: 'x' };
      case 'bottom': return { name, x1: rect.x, y1: rect.y + rect.h, x2: rect.x + rect.w, y2: rect.y + rect.h, dir: [0, 1], along: 'x' };
      case 'left': return { name, x1: rect.x, y1: rect.y, x2: rect.x, y2: rect.y + rect.h, dir: [-1, 0], along: 'y' };
      default: return { name: 'right', x1: rect.x + rect.w, y1: rect.y, x2: rect.x + rect.w, y2: rect.y + rect.h, dir: [1, 0], along: 'y' };
    }
  }

  return { build, face };
})();
