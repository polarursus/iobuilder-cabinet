window.Wiring = window.Wiring || {};

// Geometry of the terminal blocks and push-in jumpers for the 3D view, from the parts library
// (parts/terminals.js): a block with a measured body takes its clamp entries and jumper slots
// from the model's coordinates, world = (box centre x + z - mid.z, box centre y + x - mid.x, rail
// top + y); a block with an outline estimate takes them from its datasheet box.
Wiring.cabinet3dTerminals = (function () {
  'use strict';

  const lib = () => Wiring.partsLibrary || {};
  const terminal = (part) => (lib().terminals || {})[part] || {};
  const bodyOf = (part) => terminal(part).body || null;
  const outlineOf = (part) => terminal(part).outline || null;
  const ENTRY = () => lib().clampEntry || { entryZ: 0, leave: [0, 1] };
  const JUMPER = () => lib().jumperBody || {};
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
    const leave = ENTRY().leave;
    return { at: [c[0], y, z], dir: [0, top ? leave[0] : -leave[0], leave[1]], top };
  }

  // Start point and unit direction (world) of the conductor in clamp k of a rail part whose box
  // starts at the rail top; null for parts without geometry.
  function clampEntry(part, box, k) {
    const outline = outlineOf(part);
    if (outline) return genericEntry(outline, box, k);
    const body = bodyOf(part);
    const e = body && body.entries[k];
    if (!e) return null;
    const top = k < body.entries.length / 2;
    const { entryZ, leave } = ENTRY();
    return { at: toWorld(box, body, e.x, e.y, entryZ), dir: [0, top ? leave[0] : -leave[0], leave[1]], top };
  }

  // Jumper of the series the part takes, ways wide: the library entry of its code, or a generic
  // one sized from the pitch.
  function jumperSpec(part, pitch, ways) {
    const series = terminal(part).jumper;
    const code = series ? `${series}${String(ways).padStart(2, '0')}` : `${pitch} mm ${ways}-way`;
    const known = (lib().jumpers || {})[code];
    if (known) return { code, name: known.name, example: known.example, pinZ: known.pinZ, width: known.width };
    const leg = JUMPER().leg;
    return { code, name: `Push-in jumper, ${ways}-way`, example: code, pinZ: [leg / 2], width: (ways - 1) * pitch + leg };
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
        const body = bodyOf(members[0].p.part);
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
      const spec = jumperSpec(first.part, first.w, members.length);
      const J = JUMPER();
      const firstBox = F.plate(first.x, first.y, first.w, first.h, F.railTopZ, F.railTopZ + first.d);
      const origin = toWorld(firstBox, body, slot.x, slot.floor, J.slotZ - spec.pinZ[0]);
      const box = {
        min: [origin[0], origin[1] - J.thickness / 2, origin[2]],
        max: [origin[0] + spec.width, origin[1] + J.thickness / 2, origin[2] + J.height]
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
          size: [spec.width, J.thickness, J.height],
          mount: { axis: 'z', at: origin[2], dir: 1 },
          jumper: {
            key,
            name: spec.name,
            example: spec.example,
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
