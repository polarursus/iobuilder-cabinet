window.Wiring = window.Wiring || {};

// 3D view of the cabinet from the millimetre data in cabinet.js: every component is a
// labelled bounding box, 1 scene unit = 1 mm.
Wiring.cabinet3d = (function () {
  'use strict';

  const GROUP_FILL = {
    protection: '#f1c4ad',
    supply: '#b9d4f1',
    drive: '#d2c6ee',
    controller: '#a9ddd3',
    relay: '#c7e5b8',
    operator: '#f5dc7a',
    terminal: '#dcdcd8',
    connector: '#ecc9e4',
    cooling: '#c6e3ee',
    field: '#e6dfd1'
  };
  const LEVEL_FILL = { 'cab-top-red': '#e57368', 'cab-top-orange': '#f0a83c', 'cab-top-green': '#79c27a' };
  const FILL = { plate: '#c3c9d0', duct: '#e4e7eb', rail: '#a9b2bc', loose: '#8a96a3', reserve: '#5f6b78', clearance: '#c95817', entry: '#c9ced6', pe: '#d8bf2c', air: '#6fa8dc', context: '#d9dde2' };
  const EDGE = '#374250';
  const SHELL = { wall: '#7d8a99', door: '#8fb4dc', edge: '#7d8a99' };
  const RAIL_WIDTH = 35;
  const PLATE_THICKNESS = 2;

  const fmt = (v) => String(Math.round(v * 10) / 10);
  const sizeText = (w, h, d) => `${fmt(w)} × ${fmt(h)} × ${fmt(d)} mm`;

  /* Coordinate mapping */

  // World origin is the bottom-left corner of the back wall: x to the right, y up, z from the
  // back wall towards the door. Enclosure and plate drawing coordinates have y pointing down
  // and start at the top-left corner of the front view. A box is { min: [x, y, z], max }.
  function frameOf(cab) {
    const W = cab.enclosure.w;
    const H = cab.enclosure.h;
    const D = cab.enclosure.d;
    const p = cab.plate;
    const enc = (x, y, w, h, z0, z1) => ({ min: [x, H - (y + h), z0], max: [x + w, H - y, z1] });
    return {
      W,
      H,
      D,
      plateZ: p.standoff,
      railTopZ: p.standoff + cab.railHeight,
      enc,
      plate: (x, y, w, h, z0, z1) => enc(p.x + x, p.y + y, w, h, z0, z1),
      encPoint: (x, y, z) => [x, H - y, z],
      platePoint: (x, y, z) => [p.x + x, H - (p.y + y), z]
    };
  }

  const centre = (box) => box.min.map((v, i) => (v + box.max[i]) / 2);
  const sizeOf = (box) => box.max.map((v, i) => v - box.min[i]);

  function frontCentre(box) {
    const c = centre(box);
    c[2] = box.max[2];
    return c;
  }

  /* Scene layout: plain box specs, independent of three.js */

  function groupOf(devices, ref) {
    const d = devices.find((x) => x.id === ref);
    return d && GROUP_FILL[d.group] ? d.group : 'terminal';
  }

  // The duct size string ('25 x 60', with x or the multiplication sign) is width x depth.
  function ductDepth(duct) {
    const m = String(duct.size || '').match(/([\d.]+)\s*[×xX]\s*([\d.]+)/);
    return m ? Number(m[2]) : Math.min(duct.w, duct.h);
  }

  function deviceLabel(section, ref, w, h, d, at) {
    return { section, kind: 'device', lines: [`-${ref}`, sizeText(w, h, d)], at };
  }

  // extra.group: element type of a part that data.js does not list yet (else from data.js).
  function addDevice(ctx, section, ref, box, extra) {
    const opts = extra || {};
    const group = opts.group && GROUP_FILL[opts.group] ? opts.group : groupOf(ctx.devices, ref);
    ctx.items.push(Object.assign({ section, kind: 'device', ref }, opts, { group, fill: opts.fill || GROUP_FILL[group], box }));
  }

  // Consecutive terminal parts with the same ref and no gap; groups made only of end plates
  // carry no label, matching the 2D cabinet sheet.
  function terminalGroups(placed) {
    const groups = [];
    placed.forEach((p) => {
      if (p.kind !== 'part' || !p.ref) return;
      const block = String(p.part).startsWith('END-PLATE') ? 0 : 1;
      const last = groups[groups.length - 1];
      if (last && last.ref === p.ref && Math.abs(last.x2 - p.x) < 0.01) {
        last.x2 = p.x + p.w;
        last.top = Math.min(last.top, p.y);
        last.d = Math.max(last.d, p.d);
        last.blocks += block;
      } else {
        groups.push({ ref: p.ref, x1: p.x, x2: p.x + p.w, top: p.y, d: p.d, blocks: block });
      }
    });
    return groups.filter((g) => g.blocks > 0);
  }

  function layoutPlate(ctx) {
    const { cab, F } = ctx;
    const t = Math.min(PLATE_THICKNESS, F.plateZ);
    ctx.items.push({
      section: 'plate', kind: 'plate', fill: FILL.plate, box: F.plate(0, 0, cab.plate.w, cab.plate.h, F.plateZ - t, F.plateZ),
      meta: { kind: 'plate', size: [cab.plate.w, cab.plate.h], standoff: cab.plate.standoff }
    });
    cab.ducts.forEach((d) => {
      ctx.items.push({
        section: 'plate', kind: 'duct', ref: d.id, fill: FILL.duct, box: F.plate(d.x, d.y, d.w, d.h, F.plateZ, F.plateZ + ductDepth(d)),
        meta: { kind: 'duct', ref: d.id, spec: d.size, length: Math.max(d.w, d.h) }
      });
    });
  }

  function layoutRails(ctx) {
    const { F } = ctx;
    ctx.calc.rails.forEach((r) => {
      ctx.items.push({
        section: 'plate', kind: 'rail', ref: r.id, fill: FILL.rail, box: F.plate(r.x, r.y - RAIL_WIDTH / 2, r.length, RAIL_WIDTH, F.plateZ, F.railTopZ),
        meta: { kind: 'rail', ref: r.id, title: r.title, length: r.length, used: r.used, reserve: r.reserve, mount: { axis: 'z', at: F.plateZ, dir: 1 } }
      });
      ctx.labels.push({ section: 'plate', kind: 'rail', lines: [r.id], at: F.platePoint(r.x, r.y, F.railTopZ) });
      let nth = 0;
      r.placed.forEach((p) => {
        // Depth of a rail item counts from the rail top.
        const box = F.plate(p.x, p.y, p.w, p.h, F.railTopZ, F.railTopZ + p.d);
        const where = `rail ${r.id}`;
        const size = [p.w, p.h, p.d];
        const mount = { axis: 'z', at: F.railTopZ, dir: 1 };
        if (p.kind === 'reserve') {
          ctx.items.push({ section: 'plate', kind: 'reserve', fill: FILL.reserve, style: 'dashed', box, meta: { kind: 'reserve', label: p.label, where, size } });
          ctx.labels.push({ section: 'plate', kind: 'reserve', lines: [p.label || 'Reserve', sizeText(p.w, p.h, p.d)], at: frontCentre(box) });
        } else if (p.kind === 'device') {
          addDevice(ctx, 'plate', p.ref, box, { group: p.group, meta: { kind: 'device', ref: p.ref, label: p.label, where, size, mount, note: p.note } });
          // Neighbouring devices on a rail alternate their label height so narrow devices
          // side by side keep readable labels.
          const at = frontCentre(box);
          at[1] -= [0, 0.35, -0.35][nth++ % 3] * p.h;
          ctx.labels.push(deviceLabel('plate', p.ref, p.w, p.h, p.d, at));
        } else if (p.ref) {
          // Ground terminal blocks keep the green-yellow of their housing when no model replaces the box.
          const pe = String(p.part).startsWith('TB-PE') ? { fill: FILL.pe } : {};
          addDevice(ctx, 'plate', p.ref, box, Object.assign({ kind: 'part', clamps: p.clamps || [], meta: { kind: 'part', ref: p.ref, part: p.part, term: p.term, where, size, mount } }, pe));
        } else {
          ctx.items.push({ section: 'plate', kind: 'part', fill: FILL.loose, box, meta: { kind: 'part', part: p.part, where, size, mount } });
        }
      });
      if (Wiring.cabinet3dTerminals) Wiring.cabinet3dTerminals.jumperItems(r, F).forEach((item) => ctx.items.push(item));
      terminalGroups(r.placed).forEach((g) => {
        // World x span, top edge and plate face of the group, for its designation label.
        const [x1, top] = F.platePoint(g.x1, g.top, F.plateZ);
        ctx.groups.push({ ref: g.ref, x1, x2: x1 + (g.x2 - g.x1), top, z: F.plateZ });
        ctx.labels.push({
          section: 'plate',
          kind: 'group',
          lines: [`-${g.ref} · ${fmt(g.x2 - g.x1)} mm`],
          at: F.platePoint((g.x1 + g.x2) / 2, g.top, F.railTopZ + g.d)
        });
      });
    });
  }

  function clearanceBoxes(cab, F, f) {
    const c = f.clearance || {};
    const z0 = F.plateZ;
    const z1 = F.plateZ + f.d;
    return [
      c.t && F.plate(f.x, f.y - c.t, f.w, c.t, z0, z1),
      c.b && F.plate(f.x, f.y + f.h, f.w, c.b, z0, z1),
      c.l && F.plate(f.x - c.l, f.y, c.l, f.h, z0, z1),
      c.r && F.plate(f.x + f.w, f.y, c.r, f.h, z0, z1),
      f.cableBend && cab.cableBend && F.plate(f.x, f.y, f.w, f.h, z1, z1 + cab.cableBend)
    ].filter(Boolean);
  }

  // A raised device stands on standoff columns, drawn as loose parts between the plate and
  // the underside of the device. standoffs.from / to: heights above the plate where the columns
  // start and end when they do not run from the plate to the underside (a board stacked on
  // another board stands on that board, and its columns may end above a heatsink that hangs
  // below it).
  function standoffItems(F, f) {
    const s = f.standoffs;
    if (!s || !Array.isArray(s.at)) return [];
    const from = typeof s.from === 'number' ? s.from : 0;
    const to = typeof s.to === 'number' ? s.to : f.raise;
    const on = from ? (s.on ? `on -${s.on}` : `${fmt(from)} mm above the mounting plate`) : 'on the mounting plate';
    return s.at.map(([cx, cy], i) => {
      const box = F.plate(f.x + cx - s.d / 2, f.y + cy - s.d / 2, s.d, s.d, F.plateZ + from, F.plateZ + to);
      return {
        section: 'plate', kind: 'part', fill: FILL.loose, shape: 'cylinder', axis: 'z', segments: 6, box,
        meta: { kind: 'part', ref: f.ref, part: 'STANDOFF', term: `standoff ${i + 1}, ${fmt(to - from)} mm`, where: `under -${f.ref}, ${on}`, size: [s.d, s.d, to - from], mount: { axis: 'z', at: F.plateZ + from, dir: 1 } }
      };
    });
  }

  function layoutFree(ctx) {
    const { cab, F } = ctx;
    cab.free.forEach((f) => {
      const z0 = F.plateZ + (f.raise || 0);
      const box = F.plate(f.x, f.y, f.w, f.h, z0, z0 + f.d);
      const where = f.where || (f.raise ? `on ${fmt(f.raise)} mm standoffs on the mounting plate` : 'on the mounting plate');
      // A part with its own primitives (assembly-geom.js specs in the enclosure frame, x, y up, z)
      // is drawn from them; its box stays the envelope.
      const shape = f.prims ? { prims: f.prims, frame: IDENTITY, material: f.material, profile: f.profile } : f.shape === 'cylinder' ? { shape: 'cylinder', axis: f.axis || 'z' } : {};
      addDevice(ctx, 'plate', f.ref, box, Object.assign(shape, { group: f.group, meta: { kind: 'device', ref: f.ref, label: f.label, where, size: [f.w, f.h, f.d], mount: { axis: 'z', at: z0, dir: 1 }, note: f.note } }));
      standoffItems(F, f).forEach((item) => ctx.items.push(item));
      ctx.labels.push(deviceLabel('plate', f.ref, f.w, f.h, f.d, frontCentre(box)));
      clearanceBoxes(cab, F, f).forEach((b) => {
        ctx.items.push({ section: 'plate', kind: 'clearance', ref: f.ref, fill: FILL.clearance, style: 'ghost', box: b, meta: { kind: 'clearance', ref: f.ref, clearance: f.clearance, cableBend: cab.cableBend } });
      });
    });
  }

  // Door items: depth reaches into the box behind the door; out (optional) reaches out of its
  // front face, which then is the mounting plane of the item's model (a button with its head
  // outside). decal: a sign or plate on the outer face, t thick (default 0.6), in its fill, with
  // its printed face when it gives one (face, engine/sticker-faces.js).
  function layoutDoor(ctx) {
    const { cab, F } = ctx;
    cab.door.forEach((d) => {
      // x, y give the centre of the item front, seen from outside like the plate view.
      const w = d.dia || d.w;
      const h = d.dia || d.h;
      if (d.decal) {
        const t = d.t || 0.6;
        ctx.items.push({
          section: 'door', kind: 'entry', ref: d.ref, fill: d.fill || FILL.context, face: d.face, box: F.enc(d.x - w / 2, d.y - h / 2, w, h, F.D, F.D + t),
          meta: { kind: 'entry', ref: d.ref, label: d.title || d.ref, where: 'on the door, outside', size: [w, h, t], note: d.note, kicker: 'Marking', listGroup: 'outside' }
        });
        return;
      }
      const out = d.out || 0;
      const box = F.enc(d.x - w / 2, d.y - h / 2, w, h, F.D - d.depth, F.D + out);
      const mount = out ? { axis: 'z', at: F.D, dir: 1 } : undefined;
      addDevice(ctx, 'door', d.ref, box, { shape: d.dia ? 'cylinder' : 'box', axis: 'z', meta: { kind: 'device', ref: d.ref, where: out ? 'on the door, through it' : 'on the door, inside', size: [w, h, d.depth + out], note: d.note, mount } });
      const inner = centre(box);
      inner[2] = box.min[2];
      ctx.labels.push(deviceLabel('door', d.ref, w, h, d.depth, inner));
    });
  }

  // Decals inside the box (cab.decals: warning labels on a duct cover, a device front): each a
  // thin plate w x h, t thick (default 0.6), its back on the plane z of the enclosure frame at
  // at = [x, y, z] (the centre of its back), facing the door, with its printed face.
  function layoutDecals(ctx) {
    (ctx.cab.decals || []).forEach((d) => {
      const t = d.t || 0.6;
      const [x, y, z] = d.at;
      ctx.items.push({
        section: 'plate', kind: 'entry', ref: d.ref, fill: d.fill || FILL.context, face: d.face,
        box: { min: [x - d.w / 2, y - d.h / 2, z], max: [x + d.w / 2, y + d.h / 2, z + t] },
        meta: { kind: 'entry', ref: d.ref, label: d.title || d.ref, where: d.where || 'inside the box', size: [d.w, d.h, t], note: d.note, kicker: 'Marking', listGroup: 'enclosure' }
      });
    });
  }

  function layoutRoof(ctx) {
    const { cab, F } = ctx;
    (cab.top || []).forEach((t) => {
      const levels = t.levels && t.levels.length ? t.levels : [null];
      const band = t.h / levels.length;
      // The data gives no depth position for roof items; they stand centred in depth.
      const z0 = F.D / 2 - t.dia / 2;
      levels.forEach((level, i) => {
        // Levels run from the top down; drawing y above the roof is negative.
        const box = F.enc(t.x - t.dia / 2, -t.h + i * band, t.dia, band, z0, z0 + t.dia);
        addDevice(ctx, 'roof', t.ref, box, Object.assign({ shape: 'cylinder', axis: 'y', meta: { kind: 'device', ref: t.ref, where: 'on the enclosure top', size: [t.dia, t.h, t.dia], note: t.note, mount: { axis: 'y', at: F.H, dir: 1 } } }, LEVEL_FILL[level] ? { fill: LEVEL_FILL[level] } : {}));
      });
      ctx.labels.push(deviceLabel('roof', t.ref, t.dia, t.h, t.dia, F.encPoint(t.x, -t.h - 14, F.D / 2)));
    });
  }

  // Devices beside the enclosure stand on the same wall (z from 0, or from z when given, in
  // front of the back wall; negative behind it). context: a part that is not in the cabinet but
  // shows its surroundings (a base frame, a sun shield), drawn plain with its label; label:
  // false keeps it unlabelled (the parts of one assembly share one label).
  function layoutOutside(ctx) {
    const { cab, F } = ctx;
    (cab.outside || []).forEach((o) => {
      const z0 = o.z || 0;
      const box = F.enc(o.x, o.y, o.w, o.h, z0, z0 + o.d);
      const size = [o.w, o.h, o.d];
      if (o.context) {
        ctx.items.push({
          section: 'outside', kind: 'entry', ref: o.ref, fill: o.fill || FILL.context, style: o.style, box,
          meta: { kind: 'entry', ref: o.ref, label: o.title || o.ref, where: o.where || 'outside the enclosure', size, note: o.note, kicker: 'Outside the enclosure (context)', listGroup: 'outside' }
        });
        if (o.label !== false) ctx.labels.push({ section: 'outside', kind: 'device', lines: [o.title || o.ref], at: o.labelAt ? F.encPoint(...o.labelAt) : frontCentre(box) });
        return;
      }
      addDevice(ctx, 'outside', o.ref, box, { meta: { kind: 'device', ref: o.ref, where: 'outside, beside the enclosure', size, note: o.note } });
      ctx.labels.push({ section: 'outside', kind: 'device', lines: [`-${o.ref} (outside)`, sizeText(o.w, o.h, o.d)], at: frontCentre(box) });
    });
  }

  // Air ducts inside the enclosure (not wire ducts) and the lining of its walls and door: boxes
  // in enclosure coordinates (x, y of the top left corner seen from the front, z from the back
  // wall, w, h, d), drawn translucent; the pieces of one duct or lining share its ref and one
  // label. A lining piece with on: 'door' belongs to the door (hidden and swung with it).
  const INNER_BOXES = [['airDucts', 'Air duct', 'air', FILL.air], ['lining', 'Lining', 'enclosure', FILL.context]];

  function layoutAir(ctx) {
    const { cab, F } = ctx;
    INNER_BOXES.forEach(([list, kicker, listGroup, fill]) => (cab[list] || []).forEach((a) => {
      const section = a.on === 'door' ? 'door' : 'walls';
      const box = F.enc(a.x, a.y, a.w, a.h, a.z, a.z + a.d);
      // the project's materials may tint a duct by its air path (supply, return)
      const tint = Wiring.cabinet3dMaterials && Wiring.cabinet3dMaterials.ghostColour ? Wiring.cabinet3dMaterials.ghostColour(a.ref) : null;
      // a solid piece (a printed fitting) is drawn in its material, the others see-through
      ctx.items.push({
        section, kind: 'entry', ref: a.ref, fill: a.solid ? a.fill || fill : tint || a.fill || fill, style: a.solid ? undefined : 'ghost', box,
        meta: { kind: 'entry', ref: a.ref, label: a.title || a.ref, where: a.where || 'inside the enclosure', size: [a.w, a.h, a.d], note: a.note, kicker, listGroup }
      });
      if (a.label !== false) ctx.labels.push({ section, kind: 'device', lines: [a.title || a.ref], at: centre(box) });
    }));
    layoutHoses(ctx);
  }

  // A centreline through the points with each inner corner rounded by an arc of radius r (as far
  // as half of each neighbouring segment allows), sampled every 10 deg or less.
  function filletPath(pts, r) {
    if (!(r > 0) || pts.length < 3) return pts.map((p) => p.slice());
    const sub = (a, b) => a.map((v, i) => v - b[i]);
    const len = (a) => Math.hypot(a[0], a[1], a[2]);
    const at = (p, d, t) => p.map((v, i) => v + d[i] * t);
    const out = [pts[0].slice()];
    for (let i = 1; i + 1 < pts.length; i++) {
      const a = sub(pts[i - 1], pts[i]);
      const b = sub(pts[i + 1], pts[i]);
      const la = len(a);
      const lb = len(b);
      const ua = a.map((v) => v / la);
      const ub = b.map((v) => v / lb);
      const cos = Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2]));
      const half = Math.acos(cos) / 2;
      if (half < 1e-3 || half > Math.PI / 2 - 1e-3) { out.push(pts[i].slice()); continue; }
      const t = Math.min(r / Math.tan(half), la / 2, lb / 2);
      const rr = t * Math.tan(half);
      const p0 = at(pts[i], ua, t);
      const p1 = at(pts[i], ub, t);
      const bis = ua.map((v, k) => v + ub[k]);
      const lbis = len(bis);
      const c = at(pts[i], bis.map((v) => v / lbis), rr / Math.sin(half));
      const v0 = sub(p0, c);
      const v1 = sub(p1, c);
      const turn = Math.PI - 2 * half;
      const n = Math.max(1, Math.ceil(turn / (Math.PI / 18)));
      for (let k = 0; k <= n; k++) {
        const s = k / n;
        // slerp between the two radius vectors
        const w0 = Math.sin((1 - s) * turn) / Math.sin(turn);
        const w1 = Math.sin(s * turn) / Math.sin(turn);
        out.push(c.map((v, j) => v + w0 * v0[j] + w1 * v1[j]));
      }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  }

  // Flexible hoses inside the enclosure (cab.hoses: ref, d bore, od outer diameter, bend radius,
  // path through enclosure points x, y from the box top, z from the back wall): a round tube of
  // the outer diameter along the rounded centreline, in the hose's material; the centreline and
  // the bore go with the item (hose) for the air model.
  const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  function layoutHoses(ctx) {
    const { cab, F } = ctx;
    (cab.hoses || []).forEach((h) => {
      const points = filletPath(h.path, h.bend || 0).map(([x, y, z]) => F.encPoint(x, y, z));
      const rOut = h.od / 2;
      const min = [0, 1, 2].map((a) => Math.min(...points.map((p) => p[a])) - rOut);
      const max = [0, 1, 2].map((a) => Math.max(...points.map((p) => p[a])) + rOut);
      let length = 0;
      for (let i = 1; i < points.length; i++) length += Math.hypot(...points[i].map((v, k) => v - points[i - 1][k]));
      ctx.items.push({
        section: 'walls', kind: 'entry', ref: h.ref, fill: h.fill || FILL.entry, material: h.material, box: { min, max },
        prims: [{ tube: { points, r: rOut } }], frame: IDENTITY, hose: { points, rIn: h.d / 2, rOut },
        meta: { kind: 'entry', ref: h.ref, label: h.title || h.ref, where: h.where || 'inside the enclosure', size: [h.od, h.od, Math.round(length)], note: h.note, kicker: 'Hose', listGroup: 'air' }
      });
      if (h.label !== false) ctx.labels.push({ section: 'walls', kind: 'device', lines: [h.title || h.ref], at: points[Math.floor(points.length / 2)] });
    });
  }

  // Wall items: side walls reach from outside (out) through the wall into the enclosure (in);
  // items fixed on the inner face start at the wall. Back wall entries run along z, top items
  // along y (drawing y above the roof is negative). Items in a printed panel mount on its outer
  // face; the panel is a plate on the outer face of the wall with a blank on each spare place.
  function layoutWalls(ctx) {
    const { cab, F, devices } = ctx;
    const lift = new Map();
    (cab.panels || []).forEach((p) => p.items.forEach((ref) => lift.set(ref, p.t)));
    (cab.walls || []).forEach((it) => {
      const isDevice = devices.some((d) => d.id === it.ref) || !!it.group;
      const reach = it.in + (it.inside ? 0 : it.out);
      let box;
      let axis;
      let where;
      // mount: the outer face of the wall and the outward direction along its normal.
      let mount;
      if (it.wall === 'back') {
        box = F.enc(it.x - it.w / 2, it.y - it.h / 2, it.w, it.h, -it.out, it.in);
        axis = 'z';
        where = 'back wall, bottom';
        mount = { axis: 'z', at: 0, dir: -1 };
      } else if (it.wall === 'bottom') {
        // Bottom items mirror the top ones: x, z = centre, w across the width, h along the depth.
        box = F.enc(it.x - it.w / 2, F.H - it.in, it.w, reach, it.z - it.h / 2, it.z + it.h / 2);
        axis = 'y';
        where = `enclosure bottom${it.inside ? ', inner face' : ''}`;
        mount = { axis: 'y', at: 0, dir: -1 };
      } else if (it.wall === 'top') {
        box = F.enc(it.x - it.w / 2, -it.out, it.w, reach, it.z - it.h / 2, it.z + it.h / 2);
        axis = 'y';
        where = 'enclosure top';
        mount = { axis: 'y', at: F.H, dir: 1 };
      } else {
        const x0 = it.wall === 'left' ? (it.inside ? 0 : -it.out) : F.W - it.in;
        box = F.enc(x0, it.y, reach, it.h, it.z, it.z + it.w);
        axis = 'x';
        where = `${it.wall} side wall${it.inside ? ', inner face' : ''}`;
        const t = lift.get(it.ref) || 0;
        mount = it.wall === 'left' ? { axis: 'x', at: -t, dir: -1 } : { axis: 'x', at: F.W + t, dir: 1 };
      }
      const meta = { kind: isDevice ? 'device' : 'entry', ref: it.ref, label: it.label, where: it.where || where, size: [it.w, it.h, reach], note: it.note, mount };
      const extra = Object.assign({ meta, shape: it.round ? 'cylinder' : 'box', axis, group: it.group }, it.fill ? { fill: it.fill } : {});
      if (isDevice) addDevice(ctx, 'walls', it.ref, box, extra);
      else ctx.items.push(Object.assign({ section: 'walls', kind: 'entry', ref: it.ref, fill: FILL.entry, box }, extra));
      if (it.labelled !== false) ctx.labels.push({ section: 'walls', kind: 'device', lines: [isDevice ? `-${it.ref}` : it.label, it.tag === undefined ? it.note || '' : it.tag], at: centre(box) });
    });
    const BLANK = 2;
    (cab.panels || []).filter((p) => p.wall === 'left' || p.wall === 'right').forEach((p) => {
      const left = p.wall === 'left';
      const where = `${p.wall} side wall, outside`;
      const entry = (ref, box, label, size, note) => ctx.items.push({
        section: 'walls', kind: 'entry', ref, fill: FILL.entry, box, shape: 'box', axis: 'x',
        meta: { kind: 'entry', ref, label, where, size, note }
      });
      entry(p.ref, F.enc(left ? -p.t : F.W, p.y, p.t, p.h, p.z, p.z + p.w), p.label, [p.w, p.h, p.t], p.note);
      (p.spares || []).forEach((sp) => {
        entry(sp.ref, F.enc(left ? -p.t - BLANK : F.W + p.t, sp.y, BLANK, sp.h, sp.z, sp.z + sp.w), `${p.label}: ${sp.label}`, [sp.w, sp.h, BLANK], sp.note);
      });
    });
  }

  function layout(cab, calc, devices) {
    const ctx = { cab, calc, devices, F: frameOf(cab), items: [], labels: [], groups: [] };
    layoutPlate(ctx);
    layoutRails(ctx);
    layoutFree(ctx);
    layoutDoor(ctx);
    layoutDecals(ctx);
    layoutRoof(ctx);
    layoutOutside(ctx);
    layoutWalls(ctx);
    layoutAir(ctx);
    const site = Wiring.cabinet3dAssembly ? Wiring.cabinet3dAssembly.layout(ctx) : null;
    return { frame: ctx.F, items: ctx.items, labels: ctx.labels, groups: ctx.groups, site };
  }

  /* three.js objects */

  const materials = new Map();

  function material(key, make) {
    if (!materials.has(key)) materials.set(key, make());
    return materials.get(key);
  }

  function geometryFor(item) {
    const [w, h, d] = sizeOf(item.box);
    if (item.shape !== 'cylinder') return new THREE.BoxGeometry(w, h, d);
    const length = { x: w, y: h, z: d }[item.axis] || h;
    const radius = (item.axis === 'x' ? Math.min(h, d) : item.axis === 'z' ? Math.min(w, h) : w) / 2;
    const geo = new THREE.CylinderGeometry(radius, radius, length, item.segments || 40);
    if (item.axis === 'z') geo.rotateX(Math.PI / 2);
    if (item.axis === 'x') geo.rotateZ(Math.PI / 2);
    return geo;
  }

  function makeObject(item) {
    // Parts of a site assembly carry their own geometry, already in world coordinates.
    if (item.prims && Wiring.assemblyGeom) return Wiring.assemblyGeom.object(item);
    const geo = geometryFor(item);
    const edges = new THREE.EdgesGeometry(geo, 30);
    let obj;
    if (item.style === 'dashed' || item.style === 'ghost') {
      obj = new THREE.Group();
      const dashed = item.style === 'dashed';
      const lines = new THREE.LineSegments(edges, dashed
        ? material(`dash${item.fill}`, () => new THREE.LineDashedMaterial({ color: item.fill, dashSize: 5, gapSize: 3 }))
        : material(`ghost${item.fill}`, () => new THREE.LineBasicMaterial({ color: item.fill, transparent: true, opacity: 0.45 })));
      if (dashed) lines.computeLineDistances();
      obj.add(lines);
      obj.add(new THREE.Mesh(geo, material(`veil${item.fill}`, () => new THREE.MeshBasicMaterial({
        color: item.fill, transparent: true, opacity: dashed ? 0.08 : 0.05, depthWrite: false
      }))));
    } else {
      // a box's own frame for the surface details (edge wear, foam) of its material
      if (item.shape !== 'cylinder' && Wiring.materialDetails) Wiring.materialDetails.tag(geo, 'box', {});
      // A sign cut to its shape shows only its printed face: its carrier box is not drawn.
      const cut = !!(item.face && item.face.kind === 'sign');
      obj = new THREE.Mesh(geo, cut ? material('hidden', () => new THREE.MeshBasicMaterial({ visible: false })) : Wiring.cabinet3dMaterials ? Wiring.cabinet3dMaterials.forItem(item) : material(`solid${item.fill}`, () => new THREE.MeshLambertMaterial({ color: item.fill })));
      if (!cut) obj.add(new THREE.LineSegments(edges, material('edge', () => new THREE.LineBasicMaterial({ color: EDGE, transparent: true, opacity: 0.7 }))));
      if (item.face && Wiring.stickerFaces) {
        const [w, h, d] = sizeOf(item.box);
        obj.add(Wiring.stickerFaces.flatFace(item.face, w, h, 0, 0, d / 2));
      }
    }
    obj.position.fromArray(centre(item.box));
    if (item.meta) obj.userData.meta = Object.assign({ fill: item.fill, ghost: item.style === 'ghost' }, item.meta);
    return obj;
  }

  // Enclosure panels: see-through, in the enclosure material when the materials are loaded.
  function panel(w, h, colour, opacity) {
    const M = Wiring.cabinet3dMaterials;
    const g = new THREE.PlaneGeometry(w, h);
    // a single sheet encloses nothing: the section plane must not cap it
    g.userData.open = true;
    return new THREE.Mesh(g, M ? M.material(M.keyFor(null, 'enclosure'), colour, { opacity }) : new THREE.MeshBasicMaterial({
      color: colour, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false
    }));
  }

  // Every wall and the door leaf come twice: see-through (userData.look 'see', shown) and solid
  // ('solid', hidden); shellLook() shows one set.
  function makeShell(F) {
    const { W, H, D } = F;
    const shell = new THREE.Group();
    const pair = (parent, w, h, colour, opacity, place) => ['see', 'solid'].map((look) => {
      const mesh = panel(w, h, colour, look === 'see' ? opacity : 1);
      mesh.userData.look = look;
      mesh.visible = look === 'see';
      place(mesh);
      parent.add(mesh);
      return mesh;
    });
    pair(shell, W, H, SHELL.wall, 0.22, (m) => m.position.set(W / 2, H / 2, 0));
    [0, W].forEach((x) => pair(shell, D, H, SHELL.wall, 0.07, (m) => {
      m.rotation.y = Math.PI / 2;
      m.position.set(x, H / 2, D / 2);
    }));
    [0, H].forEach((y) => pair(shell, W, D, SHELL.wall, 0.07, (m) => {
      m.rotation.x = -Math.PI / 2;
      m.position.set(W / 2, y, D / 2);
    }));
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)), new THREE.LineBasicMaterial({ color: SHELL.edge }));
    outline.position.set(W / 2, H / 2, D / 2);
    shell.add(outline);

    const door = new THREE.Group();
    pair(door, W, H, SHELL.door, 0.08, (m) => {
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: SHELL.edge })));
      m.position.set(W / 2, H / 2, D);
    });
    return { shell, door };
  }

  // Draws the enclosure walls and the door solid or see-through (makeShell's two sets); the door
  // may differ from the walls (doorSolid, the rendered view's closed door).
  function shellLook(stage, solid, doorSolid = solid) {
    ['shell', 'door'].forEach((name) => {
      const look = (name === 'door' ? doorSolid : solid) ? 'solid' : 'see';
      stage.sections[name].traverse((o) => {
        if (o.userData.look) o.visible = o.userData.look === look;
      });
    });
  }

  function makeLabel(spec) {
    const el = document.createElement('div');
    el.className = `lbl lbl-${spec.kind}`;
    spec.lines.forEach((text) => {
      const span = document.createElement('span');
      span.textContent = text;
      el.appendChild(span);
    });
    const obj = new THREE.CSS2DObject(el);
    obj.position.fromArray(spec.at);
    obj.userData.section = spec.section;
    return obj;
  }

  function populate(stage, model) {
    const shell = makeShell(model.frame);
    stage.sections = { shell: shell.shell, door: shell.door, plate: new THREE.Group(), roof: new THREE.Group(), outside: new THREE.Group(), walls: new THREE.Group(), site: new THREE.Group(), air: new THREE.Group(), wires: new THREE.Group(), marks: new THREE.Group() };
    stage.sections.air.visible = false;
    Object.values(stage.sections).forEach((g) => stage.scene.add(g));
    stage.bounds.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(model.frame.W, model.frame.H, model.frame.D));
    // Parts of a layer (meta.layer) sit in one group per layer, shown by its toggle.
    stage.layerGroups = {};
    const parentOf = (item) => {
      const layer = item.meta && item.meta.layer;
      if (!layer) return stage.sections[item.section];
      if (!stage.layerGroups[layer]) {
        stage.layerGroups[layer] = new THREE.Group();
        stage.layerGroups[layer].visible = false;
        stage.sections[item.section].add(stage.layerGroups[layer]);
      }
      return stage.layerGroups[layer];
    };
    model.items.forEach((item) => {
      parentOf(item).add(makeObject(item));
      // Large overlays (a sight plane) do not set the framing of the views.
      if (item.noBounds) return;
      stage.bounds.expandByPoint(new THREE.Vector3().fromArray(item.box.min));
      stage.bounds.expandByPoint(new THREE.Vector3().fromArray(item.box.max));
    });
    model.labels.forEach((spec) => {
      const label = makeLabel(spec);
      stage.sections[spec.section].add(label);
      stage.labels.push(label);
    });
    if (Wiring.cabinet3dWires && Wiring.settings.hasRoutes()) Wiring.cabinet3dWires.populate(stage, model);
    if (Wiring.cabinet3dMarks) Wiring.cabinet3dMarks.populate(stage, model);
  }

  return { layout, populate, shellLook, GROUP_FILL };
})();
