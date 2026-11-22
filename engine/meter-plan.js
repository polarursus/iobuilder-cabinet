window.Wiring = window.Wiring || {};

// Continuity test plan for the 3D view (cabinet3d-measure.js), from data.js, the rail layout
// (cabinet-calc.js) and meter-devices.js.
// Wire check: every conductor measured end to end twice. Pass 1 starts each one at the end met
// first walking the panel (rows top to bottom, each row left to right), pass 2 at its other
// end; both list the steps by the point the black probe stays on, so every point is visited
// with the conductors that land on it.
// Short check: one measurement per pair of nets that must stay apart: neighbouring terminals on
// a rail, neighbouring pins of a device, every net against PE, and the nets a device splits
// when it is operated. A net is the set of points joined by conductors, terminal-block
// internals, jumpers, the rail and plate bonding of PE blocks, and the device paths that
// conduct in the test condition; a short anywhere between two nets shows between any two of
// their points, so each pair of nets is measured once.
Wiring.meterPlan = (function () {
  'use strict';

  const NL = () => Wiring.schematicNetlist;
  const DEV = () => Wiring.meterDevices || {};
  // Main earthing terminal of the project: the far side of every protective-conductor check.
  const PE_TERMINAL = () => DEV().peTerminal;
  // Points whose heights differ by less than this (mm) are walked as one row.
  const ROW_GAP = 15;
  const PLATE = 'plate:bond';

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
    return { find, union: (a, b) => parent.set(find(a), find(b)) };
  }

  const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const refsOf = (entry) => entry.pins.map((p) => `${entry.dev}.${p}`);

  // Conductors with an id as the 3D stubs carry it (cabinet-ends.js) and a node per end: a
  // connector pin carrying several cores keeps one node per core (schematic-netlist.js).
  function conductors(data, pins) {
    const skip = new Set(DEV().unplugged || []);
    const list = NL().connections(data).filter((c) => c.type !== 'bundle' && !(c.cable && skip.has(c.cable.id)));
    const count = new Map();
    list.forEach((c) => [c.from, c.to].forEach((r) => count.set(r, (count.get(r) || 0) + 1)));
    const node = (ref, tag) => {
      const pin = pins.get(ref);
      return pin && pin.kind === 'conn' && count.get(ref) > 1 ? `${ref}#${tag}` : ref;
    };
    return list.map((c) => Object.assign({}, c, {
      id: c.type === 'core' ? `${c.cable.id}:${c.core}` : c.tag,
      fromNode: node(c.from, c.tag),
      toNode: node(c.to, c.tag),
      at: `${c.from}|${c.to}`
    }));
  }

  // Net of every node. opts.skip leaves one conductor out; opts.closed replaces the device
  // paths of meter-devices.js.
  function nets(ctx, opts) {
    const o = opts || {};
    const u = dsu();
    ctx.conductors.forEach((c) => {
      if (c === o.skip) {
        u.find(c.fromNode);
        u.find(c.toNode);
      } else {
        u.union(c.fromNode, c.toNode);
      }
    });
    ctx.calc.rails.forEach((rail) => rail.placed.forEach((p, index) => {
      if (p.kind !== 'part' || !p.ref || !(p.clamps || []).length) return;
      const node = (k) => (p.clamps[k] ? `${p.ref}.${p.clamps[k]}` : `${rail.id}#${index}/${k}`);
      if (NL().isThrough(p.part)) p.clamps.forEach((_, k) => u.union(node(0), node(k)));
      if (/^TB-PE/.test(p.part)) u.union(node(0), PLATE);
      (p.jumper || []).forEach((key) => u.union(`jumper:${key}`, node(0)));
    }));
    (DEV().plateStuds || []).forEach((ref) => u.union(ref, PLATE));
    (o.closed || ctx.closed).forEach((entry) => {
      const refs = refsOf(entry);
      refs.slice(1).forEach((r) => u.union(refs[0], r));
    });
    return u.find;
  }

  function pointName(pin, ref, core) {
    const dev = NL().devOf(ref);
    const text = pin ? pin.term || pin.label || pin.id : NL().pinOf(ref);
    return `-${dev}:${text}${core !== null ? ` · core ${core}` : ''}`;
  }

  // Every conductor end as a point: name, place in the 3D view (positions: pin ref ->
  // { pos, where }), whether a probe can reach it, and its device and pin order.
  function points(ctx, positions) {
    const devIndex = new Map(ctx.data.devices.map((d, i) => [d.id, i]));
    const sealed = new Set((DEV().sealed || []).map((s) => s.dev));
    const map = new Map();
    const count = new Map();
    ctx.conductors.forEach((c) => ['from', 'to'].forEach((end) => {
      const ref = c[end];
      const node = c[`${end}Node`];
      count.set(ref, (count.get(ref) || 0) + 1);
      if (map.has(node)) return;
      const pin = ctx.pins.get(ref);
      const dev = ctx.data.devices.find((d) => d.id === NL().devOf(ref));
      const split = node !== ref;
      const place = positions.get(ref) || null;
      map.set(node, {
        node, ref, dev: dev ? dev.id : NL().devOf(ref),
        name: pointName(pin, ref, split ? c.label : null),
        where: place ? place.where || '' : '',
        pos: place ? place.pos : null,
        connector: !!pin && pin.kind === 'conn',
        outside: !dev || dev.location === 'outside',
        sealed: !!dev && sealed.has(dev.id),
        terminal: !!dev && dev.group === 'terminal',
        order: (devIndex.get(NL().devOf(ref)) ?? 999) * 1000 + (dev ? dev.pins.findIndex((p) => `${dev.id}.${p.id}` === ref) : 0)
      });
    }));
    map.forEach((p) => {
      p.count = count.get(p.ref) || 0;
      p.probe = !!p.pos && !p.sealed;
    });
    walk(map);
    return map;
  }

  // rank: the order of the points walking the panel, rows top to bottom, each left to right;
  // points without a place in the view follow in device order.
  function walk(map) {
    const placed = [...map.values()].filter((p) => p.pos).sort((a, b) => b.pos[1] - a.pos[1]);
    const rows = [];
    placed.forEach((p) => {
      const row = rows[rows.length - 1];
      if (row && row.y - p.pos[1] <= ROW_GAP) row.list.push(p);
      else rows.push({ y: p.pos[1], list: [p] });
    });
    let rank = 0;
    rows.forEach((r) => r.list.sort((a, b) => a.pos[0] - b.pos[0] || a.order - b.order).forEach((p) => { p.rank = rank++; }));
    [...map.values()].filter((p) => !p.pos).sort((a, b) => a.order - b.order).forEach((p) => { p.rank = rank++; });
  }

  /* Wire check */

  function wireNotes(ctx, c, parallel) {
    const notes = [];
    if (parallel) notes.push({ kind: 'parallel', text: 'These points are also joined another way (other conductors, a jumper or the rail and plate bonding), so a beep does not prove this conductor. Check it by its marker and by pulling it gently.' });
    [c.fromNode, c.toNode].map((n) => ctx.points.get(n)).forEach((p) => {
      if (p.connector) notes.push({ kind: 'connector', text: `${p.name} is a connector pin: probe it from the back of the plug, or unplug it.` });
      if (p.outside) notes.push({ kind: 'outside', text: `${p.name} is outside the cabinet.` });
    });
    if (c.kind === 'pe' || c.color === 'GNYE') notes.push({ kind: 'pe', text: 'Protective conductor: read the value too. With the leads zeroed it stays well below 1 Ω; the formal test needs a low-resistance tester (EN 60204-1 18.2).' });
    return notes;
  }

  function wireCheck(ctx) {
    const sealed = new Map((DEV().sealed || []).map((s) => [s.dev, s.why]));
    const skipped = [];
    const steps = { ab: [], ba: [] };
    ctx.conductors.forEach((c) => {
      const a = ctx.points.get(c.fromNode);
      const b = ctx.points.get(c.toNode);
      const shut = [a, b].find((p) => p.sealed);
      if (shut) {
        skipped.push({ id: c.id, tag: c.tag, why: `${shut.name}: ${sealed.get(shut.dev)}` });
        return;
      }
      const find = nets(ctx, { skip: c });
      const parallel = find(c.fromNode) === find(c.toNode);
      const notes = wireNotes(ctx, c, parallel);
      const [first, second] = a.rank <= b.rank ? [a, b] : [b, a];
      const base = { id: c.id, tag: c.tag, type: c.type, core: c.core, cable: c.cable ? c.cable.id : null, fn: c.fn, kind: c.kind, mm2: c.mm2, color: c.color, at: c.at, parallel, notes };
      steps.ab.push(Object.assign({ key: `ab:${c.id}`, pass: 'ab', home: first, away: second }, base));
      steps.ba.push(Object.assign({ key: `ba:${c.id}`, pass: 'ba', home: second, away: first }, base));
    });
    const order = (x, y) => x.home.rank - y.home.rank || x.away.rank - y.away.rank;
    return {
      passes: [
        { key: 'ab', title: 'Pass 1', sub: 'from the end met first', steps: steps.ab.sort(order) },
        { key: 'ba', title: 'Pass 2', sub: 'from the other end', steps: steps.ba.sort(order) }
      ],
      skipped
    };
  }

  /* Short check */

  const dist = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);

  // The point a probe goes on for a net: terminal clamps first, then the first in the walk.
  function bestPoint(list) {
    const pool = list.filter((p) => p.terminal).length ? list.filter((p) => p.terminal) : list;
    return pool.slice().sort((a, b) => a.rank - b.rank)[0] || null;
  }

  // The two closest probe points of two point lists, terminal clamps first on each side.
  function closest(listA, listB) {
    const pick = (l) => (l.some((p) => p.terminal) ? l.filter((p) => p.terminal) : l);
    let best = null;
    pick(listA).forEach((a) => pick(listB).forEach((b) => {
      const d = dist(a, b);
      if (!best || d < best.d) best = { a, b, d };
    }));
    return best;
  }

  function netLabels(ctx, find, peNet) {
    const labels = new Map([[peNet, 'PE / 0 V']]);
    ctx.conductors.forEach((c) => [c.fromNode, c.toNode].forEach((n) => {
      const net = find(n);
      if (!labels.has(net)) labels.set(net, c.fn || c.tag);
    }));
    return labels;
  }

  function loadNotes(ctx, find) {
    const map = new Map();
    (DEV().loads || []).forEach((l) => {
      const [a, b] = refsOf(l).map(find);
      if (a === b) return;
      const key = pairKey(a, b);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(l.text);
    });
    return map;
  }

  // Block on a rail: the first clamp with a probe point per net it carries.
  function blockEnds(ctx, find, p) {
    const seen = new Set();
    const ends = [];
    p.clamps.forEach((clamp) => {
      if (!clamp) return;
      const pt = ctx.points.get(`${p.ref}.${clamp}`);
      if (!pt || !pt.probe) return;
      const net = find(pt.node);
      if (seen.has(net)) return;
      seen.add(net);
      ends.push({ pt, net });
    });
    return ends;
  }

  function neighbourTerminals(ctx, find, add) {
    ctx.calc.rails.forEach((rail) => {
      let prev = null;
      rail.placed.forEach((p) => {
        const touching = prev && Math.abs(p.x - prev.end) < 0.5;
        if (p.kind !== 'part' || /^END-STOP/.test(p.part)) {
          prev = null;
          return;
        }
        // End plates are thin: the blocks either side of one are still neighbours.
        if (!(p.clamps || []).length) {
          prev = touching ? Object.assign(prev, { end: p.x + p.w }) : null;
          return;
        }
        const token = String(p.term || '').split(' ')[0];
        const name = token && token !== p.ref ? `-${p.ref}:${token}` : `-${p.ref}`;
        const ends = blockEnds(ctx, find, p);
        if (touching) {
          prev.ends.forEach((e1) => ends.forEach((e2) => {
            if (e1.net !== e2.net) add('neighbours', e1.pt, e2.pt, `Neighbouring terminals ${prev.name} and ${name} on rail ${rail.id}`);
          }));
        }
        // A block with nothing landed parts the blocks either side of it.
        prev = ends.length ? { end: p.x + p.w, ends, name } : null;
      });
    });
  }

  function neighbourPins(ctx, find, add) {
    ctx.data.devices.forEach((d) => {
      if (d.group === 'terminal' || d.location === 'outside') return;
      const sides = new Map();
      d.pins.forEach((pin) => {
        if (!sides.has(pin.side)) sides.set(pin.side, []);
        sides.get(pin.side).push(ctx.points.get(`${d.id}.${pin.id}`) || null);
      });
      sides.forEach((list) => list.forEach((a, i) => {
        const b = list[i + 1];
        if (!a || !b || !a.probe || !b.probe || find(a.node) === find(b.node)) return;
        add('pins', a, b, `Neighbouring pins of -${d.id}`);
      }));
    });
  }

  function againstPe(ctx, find, peNet, add) {
    const byNet = new Map();
    [...ctx.points.values()].filter((p) => p.probe).sort((a, b) => a.rank - b.rank).forEach((p) => {
      const net = find(p.node);
      if (!byNet.has(net)) byNet.set(net, []);
      byNet.get(net).push(p);
    });
    const pe = byNet.get(peNet) || [];
    if (!pe.length) return;
    byNet.forEach((list, net) => {
      if (net === peNet) return;
      const best = closest(list, pe);
      if (best) add('pe', best.a, best.b, 'Against PE / 0 V, at the nearest PE or 0 V terminal');
    });
  }

  function operated(ctx, find, peNet, add) {
    (DEV().operated || []).forEach((op) => {
      const opens = (op.open || []).map((pair) => pair.slice().sort().join('|'));
      const closed = ctx.closed
        .filter((e) => !(e.dev === op.dev && opens.includes(e.pins.slice().sort().join('|'))))
        .concat((op.close || []).map((pins) => ({ dev: op.dev, pins })));
      const findOp = nets(ctx, { closed });
      const dev = ctx.data.devices.find((d) => d.id === op.dev);
      if (!dev) return;
      const rest = new Set(dev.pins.map((p) => find(`${dev.id}.${p.id}`)));
      const groups = new Map();
      [...ctx.points.values()].filter((p) => p.probe && rest.has(find(p.node))).forEach((p) => {
        const net = findOp(p.node);
        if (!groups.has(net)) groups.set(net, []);
        groups.get(net).push(p);
      });
      const reps = [...groups.values()].map(bestPoint).filter(Boolean);
      const labels = netLabels(ctx, findOp, findOp(PE_TERMINAL()));
      reps.forEach((a, i) => reps.slice(i + 1).forEach((b) => add(`op:${op.dev}`, a, b, op.action, { find: findOp, labels })));
    });
  }

  function shortCheck(ctx) {
    const find = nets(ctx);
    const peNet = find(PE_TERMINAL());
    const labels = netLabels(ctx, find, peNet);
    const loads = loadNotes(ctx, find);
    const steps = [];
    const seen = new Set();
    // op: { find, labels } of a device operated; its pairs are counted apart from the rest.
    function add(group, p1, p2, reason, op) {
      const f = op ? op.find : find;
      const named = op ? op.labels : labels;
      const key = `${op ? `${group}:` : ''}${pairKey(f(p1.node), f(p2.node))}`;
      if (seen.has(key)) return;
      seen.add(key);
      // Black stays on PE / 0 V where one side is that net: diodes towards 0 V then block.
      const [a, b] = find(p1.node) === peNet ? [p2, p1] : [p1, p2];
      const notes = op ? [] : loads.get(pairKey(find(a.node), find(b.node))) || [];
      steps.push({
        key: `${group}~${a.node}~${b.node}`, group, reason, a, b,
        netA: named.get(f(a.node)) || '', netB: named.get(f(b.node)) || '', notes
      });
    }
    neighbourTerminals(ctx, find, add);
    neighbourPins(ctx, find, add);
    againstPe(ctx, find, peNet, add);
    operated(ctx, find, peNet, add);
    const groups = [
      { key: 'neighbours', title: 'Neighbouring terminals', hint: 'Where a stray strand or a wrong clamp would short.' },
      { key: 'pins', title: 'Neighbouring device pins', hint: 'Screw and push-in terminals side by side on a device.' },
      { key: 'pe', title: 'Against PE / 0 V', hint: DEV().peHint || 'Every other net once against earth.' }
    ].concat((DEV().operated || []).map((op) => ({ key: `op:${op.dev}`, title: `With -${op.dev} operated`, hint: op.action, condition: op.action })));
    return { groups: groups.filter((g) => steps.some((s) => s.group === g.key)), steps };
  }

  // opts: { data, calc, positions: Map(pin ref -> { pos: [x, y, z], where }) }.
  function build(opts) {
    const data = opts.data;
    const pins = NL().pinMap(data);
    const ctx = { data, calc: opts.calc, pins, closed: DEV().closed || [] };
    ctx.conductors = conductors(data, pins);
    ctx.points = points(ctx, opts.positions || new Map());
    return {
      condition: DEV().condition || [],
      points: ctx.points,
      wire: wireCheck(ctx),
      shorts: shortCheck(ctx)
    };
  }

  return { build };
})();
