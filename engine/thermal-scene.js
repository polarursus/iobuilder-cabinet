window.Wiring = window.Wiring || {};

// Cabinet geometry for the thermal models, as plain data built from cabinet.js and the rail
// layout (Wiring.cabinetCalc). Coordinates in millimetres: front-view boxes have x from the
// inner left wall and y down from the top; scene() boxes have x from the left wall, y up from
// the floor and z from the back wall towards the door.
Wiring.thermalScene = (function () {
  'use strict';

  function union(out, ref, b) {
    if (!ref) return;
    const a = out[ref];
    if (!a) {
      out[ref] = Object.assign({}, b);
      return;
    }
    ['x', 'y', 'z'].forEach((axis) => {
      const size = { x: 'w', y: 'h', z: 'd' }[axis];
      const lo = Math.min(a[axis], b[axis]);
      const hi = Math.max(a[axis] + a[size], b[axis] + b[size]);
      a[axis] = lo;
      a[size] = hi - lo;
    });
  }

  // Every placed item with a reference as a 3D box: rail items stand on the rail (neighbouring
  // items of one ref on one rail form one block), plate items on their standoffs, wall items
  // reach in from their wall. Returns [{ ref, where, box }].
  function items3d(cab, calc) {
    const out = [];
    const E = cab.enclosure;
    const P = cab.plate;
    const up = (yFromTop, h) => E.h - yFromTop - h;
    calc.rails.forEach((r) => {
      let block = null;
      r.placed.forEach((p) => {
        const ref = p.ref || (p.kind === 'reserve' ? 'reserve' : '');
        if (!ref || !(p.kind === 'device' || p.kind === 'part' || p.kind === 'reserve')) {
          block = null;
          return;
        }
        const box = { x: P.x + p.x, y: up(P.y + p.y, p.h), z: P.standoff, w: p.w, h: p.h, d: cab.railHeight + (p.d || 0) };
        if (block && block.ref === ref) {
          const one = {};
          union(one, ref, block.box);
          union(one, ref, box);
          block.box = one[ref];
          return;
        }
        block = { ref, where: `rail ${r.id}`, box };
        out.push(block);
      });
    });
    (cab.free || []).forEach((f) => {
      out.push({ ref: f.ref, where: 'plate', box: { x: P.x + f.x, y: up(P.y + f.y, f.h), z: P.standoff + (f.raise || 0), w: f.w, h: f.h, d: f.d || 0 } });
    });
    (cab.walls || []).forEach((w) => {
      const depth = w.in || 0;
      let box = null;
      if (w.wall === 'left' || w.wall === 'right') box = { x: w.wall === 'left' ? 0 : E.w - depth, y: up(w.y, w.h), z: w.z, w: depth, h: w.h, d: w.w };
      else if (w.wall === 'top') box = { x: w.x - w.w / 2, y: E.h - depth, z: w.z - w.h / 2, w: w.w, h: depth, d: w.h };
      else if (w.wall === 'back') box = { x: w.x - w.w / 2, y: E.h - w.y - w.h / 2, z: 0, w: w.w, h: w.h, d: depth };
      if (box) out.push({ ref: w.ref, where: `${w.wall} wall`, box });
    });
    return out;
  }

  // One box per ref around all of its items.
  function boxes3d(cab, calc) {
    const out = {};
    items3d(cab, calc).forEach((it) => union(out, it.ref, it.box));
    return out;
  }

  const frontOf = (cab, b) => ({ x: b.x, y: cab.enclosure.h - b.y - b.h, w: b.w, h: b.h, d: b.d });

  // Front view of every item (x, y from the top left).
  function items(cab, calc) {
    return items3d(cab, calc).map((it) => ({ ref: it.ref, where: it.where, box: frontOf(cab, it.box) }));
  }

  // Front view of the union box of each ref.
  function boxes(cab, calc) {
    const out = {};
    Object.entries(boxes3d(cab, calc)).forEach(([ref, b]) => { out[ref] = frontOf(cab, b); });
    return out;
  }

  // Surface of the plate and of the devices on it that the inside air washes, m2.
  function contentsArea(cab, calc) {
    let mm2 = cab.plate.w * cab.plate.h;
    calc.rails.forEach((r) => r.placed.forEach((p) => {
      if (p.kind === 'device' || p.kind === 'reserve') mm2 += p.w * p.h + 2 * (p.w + p.h) * (p.d || 0);
    }));
    (cab.free || []).forEach((f) => { mm2 += f.w * f.h + 2 * (f.w + f.h) * (f.d || 0); });
    return mm2 / 1e6;
  }

  function fanOf(cab) {
    return (cab.walls || []).find((w) => Wiring.settings.wallRole(w.ref) === 'fan') || null;
  }

  function outletOf(cab) {
    return (cab.walls || []).find((w) => Wiring.settings.wallRole(w.ref) === 'outlet') || null;
  }

  // Vertical distance from the centre of the fan (inlet) to the centre of the outlet, mm.
  function ventHeight(cab) {
    const fan = fanOf(cab);
    const out = outletOf(cab);
    if (!fan || !out) return 150;
    return Math.max(0, (fan.y + fan.h / 2) - (out.y + out.h / 2));
  }

  function opening(cab, w, kind, areaCm2, flow) {
    const E = cab.enclosure;
    return {
      ref: w.ref,
      kind,
      wall: w.wall,
      centre: { x: w.wall === 'left' ? 0 : E.w, y: E.h - w.y - w.h / 2, z: w.z + w.w / 2 },
      size: { along: w.w, high: w.h },
      areaCm2,
      flowM3h: flow
    };
  }

  // Plain data for another model (a CFD run, an export): the enclosure, the plate, every device
  // box with the heat it gives off in W, and the openings. heat: Wiring.thermalParams.heatOf()
  // with the fan running; cfg: Wiring.thermalParams.resolve() for the opening sizes.
  function scene(cab, calc, cfg) {
    const list = items3d(cab, calc);
    const refs = new Set(list.map((it) => it.ref));
    const heat = cfg.heat;
    const watts = {};
    const put = (ref, w) => { if (refs.has(ref) && w) watts[ref] = (watts[ref] || 0) + w; };
    heat.sources.filter((s) => s.where === 'inside').forEach((s) => {
      if (s.id === 'gear') {
        const on = ((Wiring.projectThermal || {}).gear || []).filter((r) => refs.has(r));
        on.forEach((r) => put(r, s.w / on.length));
      } else {
        put(s.ref, s.w);
      }
    });
    heat.supplies.forEach((s) => put(s.ref, s.w));
    const fan = fanOf(cab);
    if (fan) put(fan.ref, cfg.fanHeat);
    const volume = (b) => Math.max(1, b.w * b.h * b.d);
    const refVolume = {};
    list.forEach((it) => { refVolume[it.ref] = (refVolume[it.ref] || 0) + volume(it.box); });
    const ratings = new Map(cfg.ratings.map((r) => [r.ref, r]));
    const round = (v) => Math.round(v * 1000) / 1000;
    const devices = list.map((it) => ({
      ref: it.ref,
      where: it.where,
      box: it.box,
      heatW: round(((watts[it.ref] || 0) * volume(it.box)) / refVolume[it.ref]),
      maxC: ratings.has(it.ref) ? ratings.get(it.ref).max : null,
      minC: ratings.has(it.ref) ? ratings.get(it.ref).min : null
    }));
    const openings = [];
    const out = outletOf(cab);
    if (fan && cfg.air.mode === 'fans') openings.push(opening(cab, fan, 'fan', cfg.air.inlet * 1e4, cfg.air.fanCount * cfg.air.fanFlow * 3600 * cfg.air.filter));
    else if (fan && cfg.air.mode === 'vents') openings.push(opening(cab, fan, 'inlet', cfg.air.inlet * 1e4, null));
    if (out && cfg.air.mode !== 'sealed') openings.push(opening(cab, out, 'outlet', cfg.air.outlet * 1e4, null));
    return {
      units: 'mm, W; x from the left wall, y up from the floor, z from the back wall towards the door',
      enclosure: { w: cab.enclosure.w, h: cab.enclosure.h, d: cab.enclosure.d, part: cab.enclosure.part || '' },
      plate: { x: cab.plate.x, y: cab.enclosure.h - cab.plate.y - cab.plate.h, z: cab.plate.standoff, w: cab.plate.w, h: cab.plate.h },
      ducts: (cab.ducts || []).map((d) => ({ id: d.id, x: cab.plate.x + d.x, y: cab.enclosure.h - cab.plate.y - d.y - d.h, z: cab.plate.standoff, w: d.w, h: d.h, d: 60 })),
      devices,
      openings,
      heatInsideW: round(Object.values(watts).reduce((a, w) => a + w, 0))
    };
  }

  return { items, items3d, boxes, boxes3d, contentsArea, ventHeight, scene };
})();
