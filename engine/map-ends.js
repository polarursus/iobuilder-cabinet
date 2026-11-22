window.Wiring = window.Wiring || {};

// Overview connection map, attach points: where every conductor end sits on its block, in the
// same millimetre coordinates as map-blocks.js. Ends on terminal blocks take their clamp
// (cabinet.js clamps, assigned as for the 3D stubs by cabinet-ends.js); a 4-conductor block
// shows its outer clamps right of its inner ones, so the conductor of an inner clamp passes
// beside the outer clamp. Device ends follow the 3D stubs: pins on the l and t sides leave the
// top face, the others the bottom face, unless the pin names its face (cabinetEnds.leavesTop),
// on plate and side-wall items alike; top, back-wall and
// outside items use the face towards the cabinet, and conductors from outside take a wall
// item's outer face. Ends of one face are spread evenly, ordered by where their far ends lie.
// A ready-made cable whose cores land on terminals ends in a split point just outside those
// clamps, from which the cores fan out.
Wiring.mapEnds = (function () {
  'use strict';

  const TWIN = 1.2;
  const FACE_MARGIN = 1.5;
  const SPLIT_GAP = 3.5;
  const COMB_PITCH = 0.45;
  const LABEL_MAX = 9;

  const E = () => Wiring.cabinetEnds;

  // Terminal marking without notes: the text before the first middle-dot separator, without
  // bracketed notes ('DI1 (CN1)' -> 'DI1').
  function shortLabel(pin) {
    const raw = String(pin.term || pin.label || pin.id).split(' · ')[0].replace(/\s*\([^)]*\)/g, '').trim() || pin.id;
    return raw.length > LABEL_MAX ? `${raw.slice(0, LABEL_MAX - 1)}…` : raw;
  }

  // Distance of clamp k from the top edge of a rail part, from the conductor entry the 3D view
  // uses (world y runs up the cabinet), so measured and datasheet geometry carry over; parts
  // without geometry fall back to fixed fractions.
  function clampOffset(part, k, n, h) {
    const T = Wiring.cabinet3dTerminals;
    const entry = T && T.clampEntry ? T.clampEntry(part, { min: [0, 0, 0], max: [1, h, 1] }, k) : null;
    if (entry) return h - entry.at[1];
    const fractions = n === 4 ? [0.08, 0.23, 0.77, 0.92] : [0.1, 0.9];
    return h * (fractions[k] ?? (k + 0.5) / n);
  }

  function context(layout, data) {
    const devs = new Map(data.devices.map((d) => [d.id, d]));
    const blocksOf = new Map();
    layout.blocks.forEach((b) => {
      if (!b.device) return;
      if (!blocksOf.has(b.device)) blocksOf.set(b.device, []);
      blocksOf.get(b.device).push(b);
    });
    const centreOf = (dev) => {
      const b = (blocksOf.get(dev) || [])[0];
      return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null;
    };
    const outside = (dev) => {
      const list = blocksOf.get(dev) || [];
      return !list.length || list.every((b) => b.kind === 'outside');
    };
    return { layout, devs, blocksOf, centreOf, outside, out: { ends: [], pins: [], conductors: [], combs: [], zones: [], warnings: [] } };
  }

  // Coordinates are kept to 1 um, the resolution of the routing grid.
  const snap = (v) => Math.round(v * 1000) / 1000;

  function addEnd(ctx, src, block, x, y, dir, pinRec) {
    const rec = { id: `e${ctx.out.ends.length}`, conductor: src.id, src, blockId: block ? block.id : null, device: block ? block.device : '', ref: src.at, x: snap(x), y: snap(y), dir };
    ctx.out.ends.push(rec);
    if (pinRec) pinRec.endIds.push(rec.id);
    return rec;
  }

  function clampEnds(ctx, pins, extras) {
    const terminals = ctx.layout.blocks.filter((b) => b.kind === 'terminal');
    const items = terminals.map((b) => ({ ref: b.device, clamps: b.clamps, term: b.term, part: b.part, block: b }));
    const slots = E().assignClamps(items, pins, extras);
    slots.forEach((slot) => {
      const b = slot.item.block;
      const { k, n, entry } = slot;
      const outer = k === 0 || k === n - 1;
      const x = n === 4 ? b.x + b.w * (outer ? 0.68 : 0.32) : b.x + b.w / 2;
      const y = b.y + clampOffset(b.part, k, n, b.h);
      const dir = k < n / 2 ? [0, -1] : [0, 1];
      const dev = ctx.devs.get(b.device);
      const pin = entry && !entry.startsWith('extra:') && dev ? dev.pins.find((p) => p.id === entry) : null;
      const pinRec = { id: `${b.id}#${k}`, blockId: b.id, device: b.device, pin: entry, x, y, dir, label: pin ? shortLabel(pin) : '', idle: !slot.ends.length, clamp: true, endIds: [] };
      slot.ends.forEach((end, i) => addEnd(ctx, end, b, x + (i - (slot.ends.length - 1) / 2) * TWIN, y, dir, pinRec));
      ctx.out.pins.push(pinRec);
    });
  }

  function faceBlock(ctx, dev) {
    const list = ctx.blocksOf.get(dev) || [];
    return list.find((b) => b.kind !== 'terminal' && b.kind !== 'endplate' && b.kind !== 'stop') || list.find((b) => b.kind === 'terminal') || null;
  }

  // Face of each pin: the face rule (cabinetEnds.leavesTop) for plate items and side-wall
  // items, the inner face for top, back-wall and outside items; conductors from outside take the
  // outer face where the item has one, unless the pin names its face (a conductor that enters
  // through the cable slot and plugs in inside). An unused pin keeps the face its side has on a used pin;
  // when only inner faces are in use, an unused pin of another side is taken as the outer one.
  function pinFaces(ctx, block, dev, endsByPin) {
    const faces = new Map();
    const f = block.faces || { rule: 'updown', outer: null };
    const inner = (p) => (f.rule === 'updown' ? (E().leavesTop(p) ? 'top' : 'bottom') : f.inner);
    const known = new Map();
    dev.pins.forEach((p) => {
      const ends = endsByPin.get(p.id) || [];
      if (!ends.length) return;
      const fromOutside = f.outer && !p.face && ends.some((e) => ctx.outside(E().devOf(e.other)));
      const face = fromOutside ? f.outer : inner(p);
      faces.set(p.id, face);
      if (!known.has(p.side)) known.set(p.side, face);
    });
    const onlyInner = known.size && [...known.values()].every((face) => face !== f.outer);
    dev.pins.forEach((p) => {
      if (faces.has(p.id)) return;
      if (known.has(p.side)) faces.set(p.id, known.get(p.side));
      else if (f.outer && onlyInner) faces.set(p.id, f.outer);
      else faces.set(p.id, inner(p));
    });
    return faces;
  }

  // Pins of a face run in the order of their far ends along the face (unused pins last), so
  // the conductors of one face fan out without crossing each other. far(end, axis) gives the
  // position of an end's far end.
  function deviceEnds(ctx, pins, far) {
    const byDevice = new Map();
    pins.forEach((ends, key) => {
      const dev = E().devOf(key);
      if (!byDevice.has(dev)) byDevice.set(dev, new Map());
      byDevice.get(dev).set(E().pinOf(key), ends);
    });
    const devices = new Set([...byDevice.keys(), ...ctx.blocksOf.keys()]);
    devices.forEach((ref) => {
      const dev = ctx.devs.get(ref);
      const endsByPin = byDevice.get(ref) || new Map();
      const block = faceBlock(ctx, ref);
      if (!dev || !block) {
        endsByPin.forEach((ends) => ends.forEach((e) => ctx.out.warnings.push({ level: 'warn', text: `${e.tag}: -${ref} ${dev ? 'has no place in the cabinet layout' : 'is not a device'}; end not drawn on the overview map.` })));
        return;
      }
      if (block.kind === 'terminal' && !endsByPin.size) return;
      endsByPin.forEach((ends, pin) => {
        if (!dev.pins.some((p) => p.id === pin)) {
          ends.forEach((e) => ctx.out.warnings.push({ level: 'warn', text: `${e.tag}: unknown pin ${e.at}; end not drawn on the overview map.` }));
          endsByPin.delete(pin);
        }
      });
      const faces = pinFaces(ctx, block, dev, endsByPin);
      const showIdle = block.kind !== 'terminal';
      ['top', 'bottom', 'left', 'right'].forEach((name) => {
        const face = Wiring.mapBlocks.face(block, name);
        const slots = [];
        const axis = face.along;
        const key = (p) => {
          const ends = endsByPin.get(p.id) || [];
          return ends.length ? ends.reduce((a, e) => a + far(e, axis), 0) / ends.length : Infinity;
        };
        dev.pins.filter((p) => faces.get(p.id) === name).map((p, i) => ({ p, i, k: key(p) }))
          .sort((a, b) => (a.k === b.k ? a.i - b.i : a.k - b.k)).forEach(({ p }) => {
          const ends = (endsByPin.get(p.id) || []).slice();
          if (!ends.length && !showIdle) return;
          ends.sort((a, b) => far(a, axis) - far(b, axis));
          const pinRec = { id: `${block.id}:${p.id}`, blockId: block.id, device: ref, pin: p.id, dir: face.dir, label: shortLabel(p), idle: !ends.length, clamp: false, endIds: [], kind: p.kind || 'term' };
          if (ends.length) ends.forEach((e) => slots.push({ end: e, pinRec }));
          else slots.push({ end: null, pinRec });
          ctx.out.pins.push(pinRec);
        });
        if (!slots.length) return;
        const len = face.along === 'x' ? face.x2 - face.x1 : face.y2 - face.y1;
        const margin = Math.min(FACE_MARGIN, len * 0.1);
        const at = (i) => margin + ((i + 0.5) / slots.length) * (len - 2 * margin);
        const sums = new Map();
        slots.forEach((s, i) => {
          const x = face.along === 'x' ? face.x1 + at(i) : face.x1;
          const y = face.along === 'y' ? face.y1 + at(i) : face.y1;
          if (s.end) addEnd(ctx, s.end, block, x, y, face.dir, s.pinRec);
          const acc = sums.get(s.pinRec) || { x: 0, y: 0, n: 0 };
          sums.set(s.pinRec, { x: acc.x + x, y: acc.y + y, n: acc.n + 1 });
        });
        sums.forEach((acc, pinRec) => Object.assign(pinRec, { x: acc.x / acc.n, y: acc.y / acc.n }));
      });
    });
  }

  // Split point of a ready-made cable at the device where its cores land, and the fan of the
  // cores: each core runs out of its clamp to its own level, across to the split point and into
  // it beside its neighbours; outer cores take the levels nearest the split point, so the fan
  // has no crossings.
  function splitComb(ctx, cableId, cores) {
    const dir = cores[0].dir;
    const vertical = dir[0] === 0;
    const u = (p) => (vertical ? p.x : p.y);
    const v = (p) => (vertical ? p.y : p.x);
    const sign = vertical ? dir[1] : dir[0];
    const blocks = cores.map((c) => ctx.layout.blocks.find((b) => b.id === c.blockId)).filter(Boolean);
    const edges = blocks.map((b) => (vertical ? (sign > 0 ? b.y + b.h : b.y) : (sign > 0 ? b.x + b.w : b.x)));
    const edge = sign > 0 ? Math.max(...edges) : Math.min(...edges);
    const su = cores.reduce((a, c) => a + u(c), 0) / cores.length;
    const sv = edge + sign * SPLIT_GAP;
    const sorted = cores.slice().sort((a, b) => u(a) - u(b));
    const offset = (i) => (i - (sorted.length - 1) / 2) * COMB_PITCH;
    const left = sorted.filter((c) => u(c) < su);
    const right = sorted.filter((c) => u(c) >= su).reverse();
    const levels = Math.max(left.length, right.length, 1);
    const near = sv - sign * 0.6;
    const far = edge + sign * 0.6;
    const levelOf = (rank) => near + ((far - near) * rank) / levels;
    const point = (pu, pv) => (vertical ? { x: pu, y: pv } : { x: pv, y: pu });
    // A core whose clamp faces away from the comb crosses its own block to reach it: it runs on
    // the centre line of the block, between the clamp columns, so it does not lie on the line of
    // the conductor that enters the clamp facing the comb in the same column.
    const centreOf = (c) => {
      const b = ctx.layout.blocks.find((x) => x.id === c.blockId);
      return b ? (vertical ? b.x + b.w / 2 : b.y + b.h / 2) : u(c);
    };
    const against = (c) => (vertical ? c.dir[1] : c.dir[0]) === -sign;
    const pieces = sorted.map((c, i) => {
      const side = left.includes(c) ? left : right;
      const lev = levelOf(side.indexOf(c));
      const ju = su + offset(i);
      const lu = against(c) ? centreOf(c) : u(c);
      const head = Math.abs(lu - u(c)) < 1e-6 ? [point(u(c), v(c))] : [point(u(c), v(c)), point(lu, v(c))];
      const pts = Math.abs(lu - ju) < 1e-6 ? head.concat([point(ju, sv)]) : head.concat([point(lu, lev), point(ju, lev), point(ju, sv)]);
      return { endId: c.id, conductor: c.conductor, src: c.src, points: pts };
    });
    const us = sorted.map(u).concat([su - 1, su + 1]);
    const zone = vertical
      ? { x: Math.min(...us), y: Math.min(edge, sv), w: Math.max(...us) - Math.min(...us), h: Math.abs(sv - edge) }
      : { x: Math.min(edge, sv), y: Math.min(...us), w: Math.abs(sv - edge), h: Math.max(...us) - Math.min(...us) };
    const split = { id: `e${ctx.out.ends.length}`, conductor: cableId, src: null, blockId: null, device: cores[0].device, ref: '', x: snap(vertical ? su : sv), y: snap(vertical ? sv : su), dir, virtual: true };
    ctx.out.ends.push(split);
    ctx.out.combs.push({ id: `${cableId}@${cores[0].device}`, group: cableId, split: split.id, pieces });
    ctx.out.zones.push(zone);
    return split;
  }

  function conductors(ctx) {
    const byId = new Map();
    ctx.out.ends.forEach((e) => {
      if (e.virtual) return;
      if (!byId.has(e.conductor)) byId.set(e.conductor, []);
      byId.get(e.conductor).push(e);
    });
    const cores = new Map();
    byId.forEach((list, id) => {
      const src = list[0].src;
      if (src.type !== 'bundle core') return;
      const key = `${src.cableId}|${list[0].device}`;
      if (!cores.has(key)) cores.set(key, []);
      cores.get(key).push(...list);
      byId.delete(id);
    });
    const splits = new Map();
    cores.forEach((list) => {
      const cableId = list[0].src.cableId;
      if (!splits.has(cableId)) splits.set(cableId, []);
      splits.get(cableId).push(splitComb(ctx, cableId, list));
    });
    byId.forEach((list, id) => {
      const src = list[0].src;
      const ends = list.concat(src.type === 'cable' ? splits.get(id) || [] : []);
      if (ends.length !== 2) {
        ctx.out.warnings.push({ level: 'warn', text: `${src.tag}: ${ends.length} drawable end${ends.length === 1 ? '' : 's'}; not drawn on the overview map.` });
        return;
      }
      ctx.out.conductors.push({
        id, linkId: src.type === 'extra' ? null : id, group: id, type: src.type === 'cable' ? 'bundle' : src.type,
        kind: src.kind, color: src.color, mm2: src.mm2, tag: src.tag, fn: src.fn, from: src.from, to: src.to, a: ends[0].id, b: ends[1].id
      });
    });
  }

  // Device ends are placed twice: first against the centres of the far devices, then against
  // the far ends placed by the first pass.
  function build(layout, data, extras) {
    const ctx = context(layout, data);
    const pins = E().byPin(E().collectEnds(data));
    clampEnds(ctx, pins, extras);
    const fixedEnds = ctx.out.ends.length;
    const fixedPins = ctx.out.pins.length;
    const fixedWarnings = ctx.out.warnings.length;
    const placed = () => {
      const at = new Map();
      ctx.out.ends.forEach((e) => at.set(`${e.conductor}|${e.ref}`, e));
      return at;
    };
    const lookup = (at) => (e, axis) => {
      const hit = at.get(`${e.id}|${e.other}`);
      if (hit) return hit[axis];
      const c = ctx.centreOf(E().devOf(e.other));
      return c ? c[axis] : 0;
    };
    deviceEnds(ctx, pins, lookup(placed()));
    const first = placed();
    ctx.out.ends.length = fixedEnds;
    ctx.out.pins.length = fixedPins;
    ctx.out.warnings.length = fixedWarnings;
    deviceEnds(ctx, pins, lookup(first));
    conductors(ctx);
    return ctx.out;
  }

  return { build };
})();
