window.Wiring = window.Wiring || {};

// Physical conductor ends for the 3D wire stubs and the overview connection map: every wire and
// cable-core end with the pin it lands on, and the terminal clamp it takes (cabinet.js clamps).
Wiring.cabinetEnds = (function () {
  'use strict';

  const devOf = (ref) => String(ref).slice(0, Math.max(0, String(ref).indexOf('.')));
  // Conductors on pins of the l and t sides leave a device box through its top face, the others
  // through its bottom face, unless the pin names its face (data.js face).
  const leavesTop = (pin) => (pin && pin.face ? pin.face === 'top' : !!pin && (pin.side === 'l' || pin.side === 't'));
  const pinOf = (ref) => String(ref).slice(String(ref).indexOf('.') + 1);

  // Wires and the cores of 'cores' cables have two ends; a 'bundle' cable is one line: its cores
  // that name their own terminal (to) end in a clamp, and the cable itself ends at each device
  // where it does not split into such cores. id is the model link id (model.js), or
  // 'CABLE/CORE' for a bundle core, which has no link of its own; tag is the display name.
  function collectEnds(data) {
    const ends = [];
    const push = (at, other, src) => ends.push(Object.assign({ at, other }, src));
    (data.wires || []).forEach((w) => {
      const src = { id: w.id, tag: w.id, type: 'wire', fn: w.fn, from: w.from, to: w.to, mm2: w.mm2, color: w.color, kind: w.kind, length: w.length, note: w.note, freeAir: !!w.freeAir };
      push(w.from, w.to, src);
      push(w.to, w.from, src);
    });
    (data.cables || []).forEach((c) => {
      const cable = `-${c.id} ${c.name || ''}`.trim();
      if (c.mode === 'cores') {
        (c.cores || []).forEach((k) => {
          const src = { id: `${c.id}:${k.core}`, tag: `${c.id}/${k.core}`, type: 'core', fn: k.fn, from: k.from, to: k.to, mm2: k.mm2, color: k.color, kind: k.kind, length: c.length, cable, cableId: c.id, freeAir: !!(k.freeAir || c.freeAir) };
          push(k.from, k.to, src);
          push(k.to, k.from, src);
        });
        return;
      }
      const split = new Set();
      (c.cores || []).forEach((k) => {
        if (!k.to) return;
        const far = devOf(c.from) === devOf(k.to) ? c.to : c.from;
        split.add(devOf(k.to));
        push(k.to, far, { id: `${c.id}/${k.core}`, tag: `${c.id}/${k.core}`, type: 'bundle core', fn: k.fn, from: far, to: k.to, mm2: k.mm2, color: 'CORE', kind: 'bundle', length: c.length, cable, cableId: c.id });
      });
      const src = { id: c.id, tag: c.id, type: 'cable', fn: c.name, from: c.from, to: c.to, color: 'CABLE', kind: 'bundle', length: c.length, spec: c.spec, note: c.note, cableId: c.id, freeAir: !!c.freeAir };
      [[c.from, c.to], [c.to, c.from]].forEach(([at, other]) => {
        if (at && !split.has(devOf(at))) push(at, other, src);
      });
    });
    return ends;
  }

  function byPin(ends) {
    const map = new Map();
    ends.forEach((end) => {
      if (!map.has(end.at)) map.set(end.at, []);
      map.get(end.at).push(end);
    });
    return map;
  }

  // BOM extras state their cross-section in the item text and their colour by name (model.js
  // COLOR_NAMES) in the spec text.
  function extraEnd(id, extras) {
    const x = (extras || []).find((e) => e.id === id) || {};
    const size = /(\d+(?:\.\d+)?)\s*mm²/.exec(x.item || '');
    const names = (Wiring.model && Wiring.model.COLOR_NAMES) || {};
    const codes = Object.keys(names).filter((code) => code !== 'CORE' && code !== 'CABLE');
    const color = codes.find((code) => new RegExp(`\\b${names[code]}\\b`, 'i').test(x.spec || '')) || 'CORE';
    return { id: `extra:${id}`, tag: id, type: 'extra', fn: x.item || id, mm2: size ? Number(size[1]) : null, color, kind: 'extra', note: x.spec || '' };
  }

  // Terminal clamps and the conductor ends they take. items: rail parts with ref and clamps
  // (pin ids from the top down, '' = empty, 'extra:<id>' = bomDefaults extra wire). A pin listed
  // on several clamps takes one conductor per clamp; conductors beyond that share the last
  // clamp (twin ferrule). The ends placed in a clamp are removed from pins. describe(item)
  // names a clamp's block for the far end of an extra wire.
  function assignClamps(items, pins, extras, describe) {
    const name = describe || ((it) => `${it.ref} ${it.term || it.part || ''}`.trim());
    const clampsOf = new Map();
    const slots = [];
    items.forEach((item) => {
      const clamps = item.clamps || [];
      clamps.forEach((entry, k) => {
        const slot = { item, k, n: clamps.length, entry, ends: [] };
        slots.push(slot);
        if (!entry) return;
        const key = entry.startsWith('extra:') ? entry : `${item.ref}.${entry}`;
        if (!clampsOf.has(key)) clampsOf.set(key, []);
        clampsOf.get(key).push(slot);
      });
    });
    clampsOf.forEach((list, key) => {
      if (key.startsWith('extra:')) {
        list.forEach((slot) => {
          const mate = list.find((o) => o !== slot);
          slot.ends.push(Object.assign(extraEnd(key.slice(6), extras), { at: `${slot.item.ref}.${slot.entry}`, other: mate ? name(mate.item) : '' }));
        });
        return;
      }
      const ends = pins.get(key) || [];
      pins.delete(key);
      ends.forEach((end, i) => list[Math.min(i, list.length - 1)].ends.push(end));
    });
    return slots;
  }

  return { collectEnds, byPin, assignClamps, devOf, pinOf, leavesTop };
})();
