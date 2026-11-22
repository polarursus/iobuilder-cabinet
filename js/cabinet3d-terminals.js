window.Wiring = window.Wiring || {};

// Geometry of the WAGO TOPJOB S terminal blocks and push-in jumpers for the 3D view, measured
// on the models under cad/ (cad/WAGO_*/*_HI.glb). Model millimetres: x along the terminal
// (+x = up in the cabinet, 0 = rail centre line), y height above the rail top, z across the
// block. cabinet3d-models.js turns the models with axes ['z', 'x', 'y'] and centres them in
// their boxes, so world = (box centre x + z - mid.z, box centre y + x - mid.x, rail top + y).
// Parts without a measured model (GENERIC) get their clamp entries from the datasheet box.
Wiring.cabinet3dTerminals = (function () {
  'use strict';

  // Conductor entries are listed in clamp order (cabinet.js clamps): [top, bottom] or
  // [top outer, top inner, bottom inner, bottom outer]; x, y = centre of the entry floor.
  // Jumper slots: x of the pocket centre, floor = height of the pocket bottom.
  const SLOTS = { A: { x: -2.7, floor: 18.8 }, B: { x: 2.7, floor: 18.8 } };
  const BODY_2 = {
    mid: { x: -4.325, z: 2.6 },
    entries: [{ x: 15.25, y: 27.17 }, { x: -23.9, y: 27.17 }],
    slots: SLOTS
  };
  const BODY_4 = {
    mid: { x: -4.325, z: 2.6 },
    entries: [{ x: 25.23, y: 26.78 }, { x: 14.53, y: 26.78 }, { x: -23.18, y: 26.78 }, { x: -33.88, y: 26.78 }],
    slots: SLOTS
  };
  const BODIES = {
    'TB-2.5': BODY_2,
    'TB-2.5-Q': BODY_4,
    'TB-2.5-Q-N': BODY_4,
    'TB-PE-Q': BODY_4
  };
  // Blocks without a measured model: the entry sits inset mm from the end of the box along the
  // terminal and height x box depth above the rail top (estimates from the datasheet outline,
  // not measured). One inset: clamps [top, bottom]; two insets [outer, inner]: clamps [top
  // outer, top inner, bottom inner, bottom outer]. The 2004-1407 insets scale the 2002 entries.
  const GENERIC = {
    'TB-FUSE-WSI': { inset: 7, height: 0.72 },
    'TB-DIODE-V3': { inset: 8, height: 0.7 },
    'TB-PE-4': { inset: [6, 18], height: 0.8 }
  };
  const ENTRY_Z = 2.8;
  // A conductor leaves a top clamp along +x/+y at 15 degrees from the front; bottom clamps mirror x.
  const LEAVE = [0.259, 0.966];

  // Push-in jumpers: legs across the blocks along z, pins at y = 0 pointing into the pockets.
  // pinZ = pin centres, width = model extent along z.
  const JUMPER_SERIES = { '5.2': '2002-40' };
  const JUMPERS = {
    '2002-402': { name: 'Push-in jumper, 2-way, 25 A', pinZ: [1.7, 6.92], width: 8.62 }
  };
  const JUMPER_THICKNESS = 3.9;
  const JUMPER_HEIGHT = 19;
  const JUMPER_LEG = 3.4;
  const SLOT_Z = 2.7;
  const JUMPER_FILL = '#7d8794';

  const centre = (box) => box.min.map((v, i) => (v + box.max[i]) / 2);

  function toWorld(box, body, x, y, z) {
    const c = centre(box);
    return [c[0] + z - body.mid.z, c[1] + x - body.mid.x, box.min[2] + y];
  }

  function genericEntry(spec, box, k) {
    const insets = Array.isArray(spec.inset) ? spec.inset : [spec.inset];
    const n = insets.length * 2;
    if (k >= n) return null;
    const top = k < n / 2;
    const inset = insets.length === 1 ? insets[0] : insets[top ? k : n - 1 - k];
    const c = centre(box);
    const y = top ? box.max[1] - inset : box.min[1] + inset;
    const z = box.min[2] + spec.height * (box.max[2] - box.min[2]);
    return { at: [c[0], y, z], dir: [0, top ? LEAVE[0] : -LEAVE[0], LEAVE[1]], top };
  }

  // Start point and unit direction (world) of the conductor in clamp k of a rail part whose box
  // starts at the rail top; null for parts without geometry.
  function clampEntry(part, box, k) {
    if (GENERIC[part]) return genericEntry(GENERIC[part], box, k);
    const body = BODIES[part];
    const e = body && body.entries[k];
    if (!e) return null;
    const top = k < body.entries.length / 2;
    return { at: toWorld(box, body, e.x, e.y, ENTRY_Z), dir: [0, top ? LEAVE[0] : -LEAVE[0], LEAVE[1]], top };
  }

  function jumperSpec(pitch, ways) {
    const series = JUMPER_SERIES[String(pitch)];
    const code = series ? `${series}${ways}` : `${pitch} mm ${ways}-way`;
    const known = JUMPERS[code];
    if (known) return Object.assign({ code }, known);
    return { code, name: `Push-in jumper, ${ways}-way`, pinZ: [JUMPER_LEG / 2], width: (ways - 1) * pitch + JUMPER_LEG };
  }

  function pickSlot(body, members, used) {
    const ids = body.inputSlot ? [body.inputSlot] : Object.keys(body.slots);
    const free = ids.find((id) => members.every((m) => !(used.get(m.index) || new Set()).has(id)));
    return free || ids[0];
  }

  // Jumpers of one calculated rail: every jumper key sits on the adjacent blocks it bridges; two
  // jumpers sharing a block take different pockets. Returns [{ key, members: [{ p, index }],
  // body, slotId, slot }] in rail order.
  function jumperGroups(rail) {
    const groups = new Map();
    rail.placed.forEach((p, index) => (p.jumper || []).forEach((key) => {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ p, index });
    }));
    const used = new Map();
    const out = [];
    [...groups.entries()]
      .sort((a, b) => a[1][0].index - b[1][0].index)
      .forEach(([key, members]) => {
        members.sort((a, b) => a.index - b.index);
        const body = BODIES[members[0].p.part];
        if (!body) return;
        const slotId = pickSlot(body, members, used);
        const slot = body.slots[slotId];
        if (!slot) return;
        members.forEach((m) => {
          if (!used.has(m.index)) used.set(m.index, new Set());
          used.get(m.index).add(slotId);
        });
        out.push({ key, members, body, slotId, slot });
      });
    return out;
  }

  // Layout items (cabinet3d.js item shape) for the jumpers of one calculated rail.
  function jumperItems(rail, F) {
    return jumperGroups(rail).map(({ key, members, body, slotId, slot }) => {
      const first = members[0].p;
      const spec = jumperSpec(first.w, members.length);
      const firstBox = F.plate(first.x, first.y, first.w, first.h, F.railTopZ, F.railTopZ + first.d);
      const origin = toWorld(firstBox, body, slot.x, slot.floor, SLOT_Z - spec.pinZ[0]);
      const box = {
        min: [origin[0], origin[1] - JUMPER_THICKNESS / 2, origin[2]],
        max: [origin[0] + spec.width, origin[1] + JUMPER_THICKNESS / 2, origin[2] + JUMPER_HEIGHT]
      };
      const terms = members.map((m) => m.p.term).filter(Boolean).join(' + ');
      return {
        section: 'plate',
        kind: 'part',
        ref: first.ref,
        group: 'terminal',
        fill: JUMPER_FILL,
        box,
        meta: {
          kind: 'part',
          ref: first.ref,
          part: `JUMPER-${spec.code}`,
          term: terms,
          where: `rail ${rail.id}`,
          size: [spec.width, JUMPER_THICKNESS, JUMPER_HEIGHT],
          mount: { axis: 'z', at: origin[2], dir: 1 },
          jumper: {
            key,
            name: spec.name,
            example: `WAGO ${spec.code}`,
            ways: members.length,
            slot: slotId,
            bridges: `${terms}${body.inputSlot ? ' (fuse inputs)' : ' (all clamps)'}`,
            note: body.slotNote || ''
          }
        }
      };
    });
  }

  return { clampEntry, jumperGroups, jumperItems };
})();
