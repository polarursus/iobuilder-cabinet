window.Wiring = window.Wiring || {};

// Connections of the schematic set, derived from data.js: single wires, cable cores and bundle
// cables, the conductor nets they form, the electrical nets including terminal-block internals
// (cabinet.js clamps and jumpers), and which placed port each connection end lands on.
Wiring.schematicNetlist = (function () {
  'use strict';

  const devOf = (ref) => String(ref).slice(0, Math.max(0, String(ref).indexOf('.')));
  const pinOf = (ref) => String(ref).slice(String(ref).indexOf('.') + 1);
  // Through and ground terminal blocks join all their clamps; fuse and component (diode)
  // blocks keep top and bottom apart. Part ids name the family by prefix (cabinet.js parts).
  const isThrough = (part) => /^TB-/.test(String(part)) && !/^TB-(FUSE|DIODE)/.test(String(part));

  function dsu() {
    const parent = new Map();
    const find = (a) => {
      if (!parent.has(a)) parent.set(a, a);
      let r = a;
      while (parent.get(r) !== r) r = parent.get(r);
      let c = a;
      while (parent.get(c) !== r) {
        const n = parent.get(c);
        parent.set(c, r);
        c = n;
      }
      return r;
    };
    const union = (a, b) => { parent.set(find(a), find(b)); };
    return { find, union };
  }

  function pinMap(data) {
    const pins = new Map();
    data.devices.forEach((d) => d.pins.forEach((p) => {
      pins.set(`${d.id}.${p.id}`, Object.assign({ kind: 'term' }, p, { dev: d.id, ref: `${d.id}.${p.id}` }));
    }));
    return pins;
  }

  // Every conductor as a two-ended connection. A bundle cable whose cores name their terminal
  // becomes one connection per such core (to the far end of the cable), like the clamp mapping.
  function connections(data) {
    const out = [];
    data.wires.forEach((w, i) => out.push({
      tag: w.id, type: 'wire', label: w.id, from: w.from, to: w.to, kind: w.kind, mm2: w.mm2, color: w.color,
      fn: w.fn, sheet: w.sheet, cable: null, core: null, order: i
    }));
    data.cables.forEach((c, ci) => {
      const base = { cable: c, order: 1000 + ci };
      if (c.mode === 'cores') {
        (c.cores || []).forEach((k, i) => out.push(Object.assign({}, base, {
          tag: `${c.id}/${k.core}`, type: 'core', label: k.core, from: k.from, to: k.to, kind: k.kind, mm2: k.mm2,
          color: k.color, fn: k.fn, sheet: k.sheet, core: k.core, order: base.order + i / 100
        })));
        return;
      }
      const split = (c.cores || []).filter((k) => k.to);
      if (split.length) {
        split.forEach((k, i) => {
          const far = devOf(c.from) === devOf(k.to) ? c.to : c.from;
          out.push(Object.assign({}, base, {
            tag: `${c.id}/${k.core}`, type: 'bundle core', label: k.core, from: k.to, to: far, kind: 'dc', mm2: k.mm2,
            color: 'CORE', fn: k.fn, sheet: c.sheet, core: k.core, order: base.order + i / 100
          }));
        });
        return;
      }
      out.push(Object.assign({}, base, {
        tag: c.id, type: 'bundle', label: `-${c.id}`, from: c.from, to: c.to, kind: 'bundle', mm2: null,
        color: 'CABLE', fn: c.name, sheet: c.sheet, core: null
      }));
    });
    return out;
  }

  // A factory connector pin carrying several cores (one pin, many signals) must not join them
  // into one net; with a single conductor it is an ordinary pin.
  function endNodes(conns, pins) {
    const count = new Map();
    conns.forEach((c) => [c.from, c.to].forEach((r) => count.set(r, (count.get(r) || 0) + 1)));
    return (ref, tag) => {
      const pin = pins.get(ref);
      return pin && pin.kind === 'conn' && count.get(ref) > 1 ? `${ref}#${tag}` : ref;
    };
  }

  // Conductor nets: pins joined by conductors only (terminal internals keep nets apart).
  function wireNets(conns, pins) {
    const u = dsu();
    const node = endNodes(conns, pins);
    conns.forEach((c) => u.union(node(c.from, c.tag), node(c.to, c.tag)));
    return (c, end) => u.find(node(c[end], c.tag));
  }

  // Electrical nets: conductors plus through blocks, jumpers and bridge wires of cabinet.js.
  function electricalNets(conns, pins, calc) {
    const u = dsu();
    const endNode = endNodes(conns, pins);
    conns.forEach((c) => u.union(endNode(c.from, c.tag), endNode(c.to, c.tag)));
    const jumpers = new Map();
    calc.rails.forEach((rail) => rail.placed.forEach((p, index) => {
      if (p.kind !== 'part' || !p.ref || !(p.clamps || []).length) return;
      const node = (k) => {
        const clamp = p.clamps[k];
        if (!clamp) return `${rail.id}#${index}/${k}`;
        return clamp.startsWith('extra:') ? clamp : `${p.ref}.${clamp}`;
      };
      p.clamps.forEach((_, k) => u.find(node(k)));
      if (isThrough(p.part)) p.clamps.forEach((_, k) => u.union(node(0), node(k)));
      (p.jumper || []).forEach((key) => {
        if (!jumpers.has(key)) jumpers.set(key, []);
        jumpers.get(key).push(node(0));
      });
    }));
    jumpers.forEach((nodes) => nodes.forEach((n) => u.union(nodes[0], n)));
    return (ref) => u.find(ref);
  }

  /* Ports and end assignment */

  // A bound port accepts a connection end when its filters match: core (core id), to (far pin
  // ref or far device) and tag (connection tag).
  function accepts(port, conn, end) {
    const other = end === 'from' ? conn.to : conn.from;
    if (port.core !== undefined && String(conn.core) !== String(port.core)) return false;
    if (port.tag !== undefined && conn.tag !== port.tag) return false;
    if (port.to !== undefined && other !== port.to && devOf(other) !== port.to) return false;
    return true;
  }

  const filtered = (port) => port.core !== undefined || port.tag !== undefined || port.to !== undefined;

  // ports: [{ id, ref (DEV.PIN), core?, to?, tag?, ... }] over all pages. Returns the end
  // assignment per connection and the port problems found on the way.
  function assignEnds(conns, ports) {
    const byRef = new Map();
    ports.forEach((p) => {
      if (!p.ref) return;
      if (!byRef.has(p.ref)) byRef.set(p.ref, []);
      byRef.get(p.ref).push(p);
    });
    const used = new Map(ports.map((p) => [p.id, 0]));
    const ends = new Map();
    conns.forEach((c) => {
      const pick = {};
      ['from', 'to'].forEach((end) => {
        const list = (byRef.get(c[end]) || []).filter((p) => accepts(p, c, end));
        const port = list.find(filtered) || list[0] || null;
        if (port) used.set(port.id, used.get(port.id) + 1);
        pick[end] = port;
      });
      ends.set(c.tag, pick);
    });
    const duplicates = [];
    byRef.forEach((list, ref) => {
      const plain = list.filter((p) => !filtered(p));
      if (plain.length > 1) duplicates.push(`${ref} is placed ${plain.length} times without a filter (${plain.map((p) => p.where).join(', ')})`);
    });
    const unmatched = ports.filter((p) => p.ref && filtered(p) && !used.get(p.id)).map((p) => `${p.where}: ${p.ref} filter ${JSON.stringify({ core: p.core, to: p.to, tag: p.tag })} matches no conductor`);
    return { ends, duplicates, unmatched };
  }

  function coverage(conns, ends) {
    const groups = { wire: [0, 0], core: [0, 0], bundle: [0, 0] };
    const missing = [];
    conns.forEach((c) => {
      const g = c.type === 'wire' ? 'wire' : c.type === 'bundle' ? 'bundle' : 'core';
      groups[g][1] += 1;
      const pick = ends.get(c.tag);
      const lost = ['from', 'to'].filter((end) => !pick[end]);
      if (!lost.length) groups[g][0] += 1;
      else missing.push({ conn: c, ends: lost.map((end) => c[end]) });
    });
    return { groups, missing };
  }

  return { pinMap, connections, wireNets, electricalNets, assignEnds, coverage, devOf, pinOf, isThrough };
})();
