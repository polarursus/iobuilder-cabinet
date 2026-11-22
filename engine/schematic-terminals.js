window.Wiring = window.Wiring || {};

// Terminal diagrams: one table section per terminal strip (cabinet.js rail items with a ref and
// clamps), terminals in rail order. Each row pairs a top clamp with the bottom clamp across from
// it (4-conductor blocks: outer with outer, inner with inner) and lists the conductor landing
// there, its far end and where the terminal is drawn in the schematic.
Wiring.schematicTerminals = (function () {
  'use strict';

  const CE = () => Wiring.cabinetEnds;
  const CI = () => Wiring.schematicCircuit;
  const PAIRS = { 2: [[0, 1]], 4: [[0, 3], [1, 2]] };

  const COLUMNS = [
    { key: 'tTarget', title: 'Target (top)', w: 52 },
    { key: 'tCond', title: 'Conductor', w: 18 },
    { key: 'tSec', title: 'mm\u00b2 / colour', w: 18 },
    { key: 'tPin', title: 'Clamp', w: 12 },
    { key: 'term', title: 'Terminal', w: 34, wrap: 2, bold: false },
    { key: 'bPin', title: 'Clamp', w: 12 },
    { key: 'bSec', title: 'mm\u00b2 / colour', w: 18 },
    { key: 'bCond', title: 'Conductor', w: 18 },
    { key: 'bTarget', title: 'Target (bottom)', w: 51 },
    { key: 'bridge', title: 'Jumper', w: 12, kind: 'bridge' },
    { key: 'page', title: 'Drawn at', w: 12 }
  ];

  function sizeText(end) {
    if (!end) return '';
    const mm2 = Number(end.mm2) > 0 ? String(end.mm2) : '';
    const color = end.color && !['CORE', 'CABLE'].includes(end.color) ? end.color : '';
    return [mm2, color].filter(Boolean).join(' ');
  }

  // Clamp marking as the circuit pages print it ('M', 'DI1', '9'), from the pin of the clamp.
  function clampText(ctx, ref, entry) {
    if (!entry) return '';
    if (entry.startsWith('extra:')) return 'bridge';
    const pin = ctx.pins.get(`${ref}.${entry}`);
    return pin ? CI().pinDisplay(pin, true) : entry;
  }

  function targetText(ctx, end) {
    if (!end) return '';
    if (end.type === 'extra') return `bridge wire to ${end.other || '?'}`;
    return CI().targetText(ctx, end.other);
  }

  function stripItems(calc) {
    const strips = new Map();
    const entries = [];
    calc.rails.forEach((rail) => rail.placed.forEach((p, index) => {
      if (p.kind !== 'part' || !p.ref) return;
      const item = { rail: rail.id, index, p, ref: p.ref, clamps: p.clamps || [] };
      if (!strips.has(p.ref)) strips.set(p.ref, []);
      strips.get(p.ref).push(item);
      if (item.clamps.length) entries.push(item);
    }));
    return { strips, entries };
  }

  function jumperMarks(items) {
    const groups = new Map();
    items.forEach((it) => (it.p.jumper || []).forEach((key) => {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(it);
    }));
    // Neighbouring jumpers share a terminal, so alternating lanes keep their bars apart.
    const lanes = new Map();
    let i = 0;
    groups.forEach((members, key) => lanes.set(key, i++ % 2));
    return { groups, lanes };
  }

  // Table rows of all terminal strips; refOfPin(ref) gives where a pin is drawn.
  function rows(ctx, refOfPin) {
    const { strips, entries } = stripItems(ctx.calc);
    const byPin = CE().byPin(CE().collectEnds(ctx.data));
    const extras = (Wiring.bomDefaults || {}).extras || [];
    const slots = CE().assignClamps(entries, byPin, extras, (it) => `-${it.ref} ${it.p.term || it.p.part}`);
    const out = [];
    strips.forEach((items, ref) => {
      const dev = ctx.devices.get(ref);
      const terminals = items.filter((it) => (it.p.clamps || []).length);
      if (!terminals.length) return;
      const railIds = [...new Set(items.map((it) => it.rail))];
      out.push({ type: 'group', text: `Terminal strip -${ref}${dev ? ` \u00b7 ${dev.name}` : ''} \u00b7 rail ${railIds.join(', ')}`, strip: ref });
      const { groups, lanes } = jumperMarks(terminals);
      let rail = items[0].rail;
      items.forEach((it) => {
        if (it.rail !== rail) {
          rail = it.rail;
          out.push({ type: 'group', text: `Terminal strip -${ref}, continued on rail ${rail}`, strip: ref });
        }
        if (!(it.p.clamps || []).length) {
          out.push({ type: 'sep' });
          return;
        }
        const part = ctx.cab.parts[it.p.part] || {};
        const fuse = String(it.p.part).startsWith('TB-FUSE') ? (ctx.cab.fuses || []).find((f) => f.ref === String(it.p.term).split(' ')[0]) : null;
        const termLines = [[it.p.term || it.p.part, fuse ? fuse.rating : ''].filter(Boolean).join(' \u00b7 '), part.example || ''];
        const mySlots = slots.filter((s) => s.item === it);
        const at = (k) => mySlots.find((s) => s.k === k) || null;
        const sub = [];
        (PAIRS[it.p.clamps.length] || [[0, 1]]).forEach(([kt, kb]) => {
          if (!it.p.clamps[kt] && !it.p.clamps[kb]) return;
          const top = at(kt);
          const bottom = at(kb);
          const n = Math.max(1, top ? top.ends.length : 0, bottom ? bottom.ends.length : 0);
          for (let j = 0; j < n; j++) {
            const te = top && top.ends[j];
            const be = bottom && bottom.ends[j];
            const pins = [top && top.entry, bottom && bottom.entry].filter((c) => c && !c.startsWith('extra:'));
            sub.push({
              tTarget: targetText(ctx, te), tCond: te ? te.tag : '', tSec: sizeText(te), tPin: j === 0 && top ? clampText(ctx, ref, top.entry) : '',
              bTarget: targetText(ctx, be), bCond: be ? be.tag : '', bSec: sizeText(be), bPin: j === 0 && bottom ? clampText(ctx, ref, bottom.entry) : '',
              page: [...new Set(pins.map((c) => refOfPin(`${ref}.${c}`)).filter(Boolean))].join(' ')
            });
          }
        });
        if (!sub.length) sub.push({});
        sub.forEach((cells, i) => {
          if (i === 0) cells.term = termLines;
          cells.bridge = (it.p.jumper || []).map((key) => {
            const members = groups.get(key);
            return { lane: lanes.get(key), first: members[0] === it && i === 0, last: members[members.length - 1] === it && i === sub.length - 1 };
          });
          out.push({ type: 'row', cells, strip: ref, strong: i === sub.length - 1 });
        });
      });
    });
    return out;
  }

  return { rows, COLUMNS };
})();
