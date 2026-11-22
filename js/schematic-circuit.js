window.Wiring = window.Wiring || {};

// Circuit pages of the schematic set. Pass 1 places the symbols of every page and collects
// their ports; once all ports are known the connection ends are assigned (netlist), and pass 2
// draws each page: rails and taps, conductors between ports on the page, continuation arrows to
// ends on other pages, junctions and labels. Annotations live in schematic-annot.js.
Wiring.schematicCircuit = (function () {
  'use strict';

  const F = () => Wiring.schematicFrame;
  const SYM = () => Wiring.schematicSymbols;
  const SV = () => Wiring.schematicSvg;
  const TX = () => Wiring.schematicText;
  const TERMINALS = new Set(['terminal', 'terminalBar']);
  const SIZE = { des: 2.8, text: 2.1, wire: 2.0, ref: 2.0, rail: 2.4 };

  // Pin text: term or label without the ' \u00b7 ...' comment; terminals also drop '(...)'.
  function pinDisplay(pin, terminal) {
    if (!pin) return '';
    let s = String(pin.term || pin.label || pin.id).split(' \u00b7 ')[0].trim();
    if (terminal) s = s.replace(/\s*\(.*\)\s*$/, '').trim();
    return s;
  }

  const firstToken = (s) => String(s || '').split(/[\s(]/)[0];

  /* Pass 1 */

  function expandRows(list) {
    const out = [];
    (list || []).forEach((e) => {
      if (!e.row) {
        out.push(e);
        return;
      }
      (e.pins || []).forEach((pin, i) => {
        const x = e.xs ? e.xs[i] : e.at[0] + i * (e.dx || 10);
        const t = { sym: 'terminal', dev: e.row, pin, at: [x, e.at[1]], tap: e.tap, numSide: e.numSide, label: i === 0 ? e.label : false };
        const rail = Array.isArray(e.rail) ? e.rail[i] : e.rail;
        if (rail) t.taps = { [e.tap === 'd' ? 'b' : 't']: rail };
        if (e.cont !== undefined) t.cont = e.cont;
        if (e.nums && e.nums[i] !== undefined) t.num = e.nums[i];
        out.push(t);
      });
    });
    return out;
  }

  function normSpec(spec) {
    if (spec === undefined || spec === null || spec === '') return null;
    return typeof spec === 'string' ? { pin: spec } : Object.assign({}, spec);
  }

  function textFor(ctx, entry, dev, binds) {
    const terminal = TERMINALS.has(entry.sym);
    return (key) => {
      if (key === 'num') {
        if (entry.num !== undefined) return entry.num;
        const b = Object.values(binds).find((s) => s && s.pin);
        return b ? pinDisplay(ctx.pins.get(`${dev.id}.${b.pin}`), true) : '';
      }
      const fnKey = key.endsWith(':fn');
      const base = fnKey ? key.slice(0, -3) : key;
      const b = binds[base];
      if (entry.nums === false) return '';
      if (!fnKey && entry.nums && entry.nums[base] !== undefined) return entry.nums[base];
      if (!b) return '';
      if (fnKey) {
        if (b.fn !== undefined) return b.fn;
        const conn = b.core !== undefined ? ctx.conns.find((c) => c.core === String(b.core) && (c.from === `${dev.id}.${b.pin}` || c.to === `${dev.id}.${b.pin}`)) : null;
        return conn ? firstToken(conn.fn) : '';
      }
      if (b.text !== undefined) return b.text;
      if (!b.pin) return '';
      const pin = ctx.pins.get(`${dev.id}.${b.pin}`);
      if (b.core !== undefined) return `${pin ? String(pin.label || pin.id).split(' \u00b7 ')[0] : b.pin}.${b.core}`;
      return pinDisplay(pin, terminal);
    };
  }

  function toPageSpec(entry) {
    const at = F().toPage(entry.at[0], entry.at[1]);
    return Object.assign({}, entry, { at });
  }

  // Places the symbols of one circuit page; ports go to ctx.ports, symbols to ctx.symbols.
  function instantiate(page, ctx) {
    const def = page.def;
    page.symbols = [];
    expandRows(def.symbols).forEach((entry, idx) => {
      const dev = ctx.devices.get(entry.dev);
      const where = `page '${def.title}' #${idx}`;
      if (!dev) {
        ctx.issues.errors.push(`${where}: unknown device '${entry.dev}'`);
        return;
      }
      if (!SYM().types[entry.sym]) {
        ctx.issues.errors.push(`${where}: unknown symbol type '${entry.sym}'`);
        return;
      }
      const raw = SYM().bindings(entry);
      const binds = {};
      Object.entries(raw).forEach(([key, spec]) => { binds[key] = normSpec(spec); });
      Object.values(binds).forEach((b) => {
        if (!b) return;
        [b.pin, b.net].filter(Boolean).forEach((p) => {
          if (!ctx.pins.has(`${dev.id}.${p}`)) ctx.issues.errors.push(`${where}: -${dev.id} has no pin '${p}'`);
        });
      });
      const sym = { idx, page, entry, dev, binds, where: `${where} -${dev.id}`, txt: textFor(ctx, entry, dev, binds) };
      sym.placed = SYM().place(toPageSpec(entry), sym.txt);
      sym.ports = {};
      Object.entries(sym.placed.ports).forEach(([key, p]) => {
        const b = binds[key] || {};
        const port = {
          id: `${page.number}:${idx}:${key}`, page, sym, key, x: p.x, y: p.y, dir: p.dir,
          ref: b.pin ? `${dev.id}.${b.pin}` : null, netRef: b.net ? `${dev.id}.${b.net}` : null,
          core: b.core, to: b.to, tag: b.tag, tap: (entry.taps || {})[key] || null,
          where: `${where} -${dev.id}:${key}`
        };
        sym.ports[key] = port;
        ctx.ports.push(port);
      });
      page.symbols.push(sym);
      ctx.symbols.push(sym);
    });
    page.rails = (def.rails || []).map((r) => Object.assign({}, r, { page, y: F().toPage(0, r.y)[1] }));
    page.rails.forEach((r) => {
      if (!ctx.rails.has(r.id)) ctx.rails.set(r.id, []);
      ctx.rails.get(r.id).push(r);
    });
  }

  /* Pass 2 helpers */

  const colOf = (port) => F().columnOf(port.x - F().AREA.x);
  const refOf = (port) => `/${port.page.number}.${colOf(port)}`;

  // Rail a port belongs to: its own tap, or the tap of its terminal (one potential).
  function railOf(port) {
    if (!port) return null;
    if (port.tap) return port.tap;
    if (TERMINALS.has(port.sym.entry.sym)) {
      const t = Object.values(port.sym.ports).find((p) => p.tap);
      return t ? t.tap : null;
    }
    return null;
  }

  // Far end of a port: device and pin; a terminal is named by its number alone, as marked.
  function targetText(ctx, ref) {
    const pin = ctx.pins.get(ref);
    if (!pin) return ref;
    const dev = ctx.devices.get(pin.dev);
    return `-${pin.dev}:${pinDisplay(pin, !!dev && dev.group === 'terminal')}`;
  }

  function labelLines(ctx, sym) {
    const e = sym.entry;
    if (e.label === false) return [];
    const lines = [{ text: `-${e.des || sym.dev.id}`, size: SIZE.des, bold: true }];
    if (TERMINALS.has(e.sym) && !e.lines) return lines;
    const fuse = e.fuse ? (ctx.cab.fuses || []).find((f) => f.ref === e.fuse) : null;
    if (e.fuse && !fuse) ctx.issues.warnings.push(`${sym.where}: fuse ${e.fuse} is not in cabinet.js fuses`);
    if (fuse) {
      lines.push({ text: `${fuse.rating}`, size: SIZE.text });
      if (fuse.circuit) lines.push({ text: fuse.circuit, size: SIZE.text });
    } else if (e.name !== false) {
      lines.push({ text: typeof e.name === 'string' ? e.name : sym.dev.name, size: SIZE.text });
    }
    const segs = String(sym.dev.type || '').split(' \u00b7 ');
    [].concat(e.type === undefined ? [] : e.type).forEach((i) => { if (segs[i]) lines.push({ text: segs[i], size: SIZE.text }); });
    (e.lines || []).forEach((t) => lines.push({ text: t, size: SIZE.text }));
    if (sym.xref) lines.push({ text: sym.xref, size: SIZE.ref });
    return lines;
  }

  // Designation block beside the symbol: the preferred side first, then the other sides and
  // small shifts, until it collides with nothing already on the page.
  function labelPrims(sym, lines, R) {
    if (!lines.length) return [];
    const o = sym.placed.outline;
    const pref = sym.entry.label === undefined ? 'l' : sym.entry.label;
    const height = lines.reduce((a, l) => a + l.size * 1.22, 0);
    const width = Math.max(...lines.map((l) => TX().width(l.text, l.size, l.bold)));
    const origin = (side, dy) => {
      if (Array.isArray(side)) {
        const at = F().toPage(side[0], side[1]);
        return [at[0], at[1], side[2] || 'start'];
      }
      const top = Math.min(o.y1 + 2, (o.y1 + o.y2) / 2 - height / 2) + dy;
      if (side === 'r') return [o.x2 + 1.2, top, 'start'];
      if (side === 't') return [o.x1 + dy, o.y1 - 1 - height, 'start'];
      if (side === 'b') return [o.x1 + dy, o.y2 + 1, 'start'];
      return [o.x1 - 1.2, top, 'end'];
    };
    const build = (side, dy) => {
      let [x, y, anchor] = origin(side, dy);
      return lines.map((l) => {
        const p = { t: 'text', x, y, text: l.text, size: l.size, bold: l.bold, anchor, vb: 'top' };
        y += l.size * 1.22;
        return p;
      });
    };
    if (Array.isArray(pref)) return build(pref, 0);
    const A = F().AREA;
    const fits = (prims) => prims.every((p) => {
      const b = SV().textBox(p);
      return b.x1 >= A.x + 0.5 && b.x2 <= A.x + A.w - 0.5 && b.y1 >= A.y + 7.5 && b.y2 <= A.y + A.h - 0.5 && !R.textHits(b);
    });
    const sides = [...new Set([pref, 'l', 'r', 'b', 't'])];
    const shifts = [0, 2.5, -2.5, 5, -5, 8, -8];
    for (const side of sides) {
      for (const dy of shifts) {
        const prims = build(side, side === 't' || side === 'b' ? dy - (dy ? width / 2 : 0) : dy);
        if (fits(prims)) return prims;
      }
    }
    return build(pref, 0);
  }

  // Arrow head of a continuation; its box keeps labels off it.
  function chevron(out, x, y, dir, R) {
    const d = SV().DIRS[dir];
    const n = [-d[1], d[0]];
    const pts = [[x - d[0] * 1.5 + n[0] * 0.9, y - d[1] * 1.5 + n[1] * 0.9], [x, y], [x - d[0] * 1.5 - n[0] * 0.9, y - d[1] * 1.5 - n[1] * 0.9]];
    out.push({ t: 'poly', pts, s: 'wire' });
    if (R) R.addText({ x1: Math.min(...pts.map((q) => q[0])), y1: Math.min(...pts.map((q) => q[1])), x2: Math.max(...pts.map((q) => q[0])), y2: Math.max(...pts.map((q) => q[1])) });
  }

  function contText(x, y, dir, near, far) {
    const vertical = dir === 'u' || dir === 'd';
    const gap = 1.0;
    if (vertical) {
      const down = dir === 'd';
      return { t: 'text', x, y: y + (down ? gap : -gap), text: down ? `${far} ${near}` : `${near} ${far}`, size: SIZE.ref, rot: -90, anchor: down ? 'end' : 'start', vb: 'mid' };
    }
    const right = dir === 'r';
    return { t: 'text', x: x + (right ? gap : -gap), y, text: right ? `${near} ${far}` : `${far} ${near}`, size: SIZE.ref, anchor: right ? 'start' : 'end', vb: 'mid' };
  }

  /* Rails */

  // Potential name in bold with an optional regular sub-label after it, at the first free spot.
  function railLabel(rail, R, out) {
    const SVG = SV();
    const sub = rail.sub ? { t: 'text', text: rail.sub, size: SIZE.ref } : null;
    const head = { t: 'text', text: rail.label, size: SIZE.rail, bold: true };
    const gap = 1.2;
    const total = TX().width(rail.label, SIZE.rail, true) + (sub ? gap + TX().width(rail.sub, SIZE.ref) : 0);
    const spots = [];
    [0.8, 6, 12, 20, 30, 45].forEach((dx) => {
      spots.push({ x: rail.x1 + dx, y: rail.y - 0.7, vb: 'bottom' });
      spots.push({ x: rail.x1 + dx, y: rail.y + 0.7, vb: 'top' });
    });
    [0.8, 8].forEach((dx) => spots.push({ x: rail.x2 - dx - total, y: rail.y - 0.7, vb: 'bottom' }));
    const build = (s) => {
      const h = Object.assign({}, head, { x: s.x, y: s.y, anchor: 'start', vb: s.vb });
      const parts = [h];
      if (sub) parts.push(Object.assign({}, sub, { x: s.x + TX().width(rail.label, SIZE.rail, true) + gap, y: s.y, anchor: 'start', vb: s.vb }));
      return parts;
    };
    const union = (parts) => {
      const bs = parts.map((p) => SVG.textBox(p));
      return { x1: Math.min(...bs.map((b) => b.x1)), y1: Math.min(...bs.map((b) => b.y1)), x2: Math.max(...bs.map((b) => b.x2)), y2: Math.max(...bs.map((b) => b.y2)) };
    };
    const ownRail = (s) => s.kind === 'rail' && s.tag === `rail:${rail.id}`;
    const ok = spots.map(build).find((parts) => !R.textHits(union(parts), ownRail));
    const chosen = ok || build(spots[0]);
    chosen.forEach((p) => {
      out.push(p);
      R.addText(SVG.textBox(p));
    });
  }

  function drawRails(page, ctx, R, out) {
    const A = F().AREA;
    const drawn = [];
    page.rails.forEach((rail) => {
      const occ = ctx.rails.get(rail.id);
      const at = occ.indexOf(rail);
      rail.prev = occ[at - 1];
      rail.next = occ[at + 1];
      const taps = ctx.ports.filter((p) => p.page === page && p.tap === rail.id);
      const xs = taps.map((p) => p.x);
      rail.x1 = rail.prev ? A.x + 1.5 : Math.min(...xs);
      rail.x2 = rail.next ? A.x + A.w - 1.5 : Math.max(...xs);
      if (rail.from !== undefined) rail.x1 = F().toPage(rail.from, 0)[0];
      if (rail.to !== undefined) rail.x2 = F().toPage(rail.to, 0)[0];
      if (!taps.length) ctx.issues.warnings.push(`page ${page.number}: rail ${rail.id} has no taps`);
      if (!Number.isFinite(rail.x1) || !Number.isFinite(rail.x2)) return;
      const net = `rail:${rail.id}`;
      out.push({ t: 'line', x1: rail.x1, y1: rail.y, x2: rail.x2, y2: rail.y, s: 'rail' });
      R.addSeg(rail.x1, rail.y, rail.x2, rail.y, net, net, 'rail');
      taps.forEach((p) => {
        out.push({ t: 'line', x1: p.x, y1: p.y, x2: p.x, y2: rail.y, s: 'wire' });
        R.addSeg(p.x, p.y, p.x, rail.y, net, net, 'tap');
        R.addPort(p.x, p.y);
        const toward = rail.y < p.y ? 'u' : 'd';
        if (p.dir !== toward) ctx.issues.warnings.push(`${p.where}: taps rail ${rail.id} against its exit direction`);
      });
      drawn.push(rail);
    });
    drawn.forEach((rail) => {
      [[rail.x1, rail.prev, 'l'], [rail.x2, rail.next, 'r']].forEach(([x, other, dir]) => {
        if (!other) return;
        chevron(out, dir === 'l' ? x - 1.2 : x + 1.2, rail.y, dir, R);
        const t = { t: 'text', x: dir === 'l' ? x + 0.5 : x - 0.5, y: rail.y + 0.8, text: `/${other.page.number}.${dir === 'l' ? 9 : 0}`, size: SIZE.ref, anchor: dir === 'l' ? 'start' : 'end', vb: 'top' };
        out.push(R.placeText([t, Object.assign({}, t, { x: t.x + (dir === 'l' ? 6 : -6) })]).prim);
      });
      if (rail.label) railLabel(rail, R, out);
    });
  }

  /* Conductors */

  function wireLabelCands(pts, text, size) {
    const cands = [];
    const segs = [];
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1];
      const [x2, y2] = pts[i];
      segs.push({ x1, y1, x2, y2, len: Math.abs(x2 - x1) + Math.abs(y2 - y1) });
    }
    segs.sort((a, b) => b.len - a.len);
    segs.forEach((s) => {
      const v = Math.abs(s.x1 - s.x2) < 0.01;
      [0.5, 0.3, 0.7, 0.15, 0.85].forEach((t) => {
        const x = s.x1 + (s.x2 - s.x1) * t;
        const y = s.y1 + (s.y2 - s.y1) * t;
        if (v) {
          cands.push({ t: 'text', x: x - 0.55, y, text, size, rot: -90, anchor: 'middle', vb: 'bottom' });
          cands.push({ t: 'text', x: x + 0.55, y, text, size, rot: -90, anchor: 'middle', vb: 'top' });
        } else {
          cands.push({ t: 'text', x, y: y - 0.55, text, size, anchor: 'middle', vb: 'bottom' });
          cands.push({ t: 'text', x, y: y + 0.55, text, size, anchor: 'middle', vb: 'top' });
        }
      });
    });
    return cands;
  }

  // Preferred channel: page.def.channels keyed by connection tag or by one of its pins, a y or
  // { x } | { y } in drawing coordinates; else the channel an earlier conductor of the net took.
  function channelPref(page, c, net) {
    const ch = page.def.channels || {};
    const hit = [c.tag, c.from, c.to].map((k) => ch[k]).find((v) => v !== undefined);
    if (hit === undefined) return page.netChannel.get(net);
    if (typeof hit === 'number') return { y: F().toPage(0, hit)[1] };
    return hit.x !== undefined ? { x: F().toPage(hit.x, 0)[0] } : { y: F().toPage(0, hit.y)[1] };
  }

  function drawConnections(page, ctx, R, out, labels) {
    page.netChannel = new Map();
    const local = [];
    ctx.conns.forEach((c) => {
      const pick = ctx.ends.get(c.tag);
      const here = ['from', 'to'].filter((end) => pick[end] && pick[end].page === page);
      if (!here.length) return;
      local.push({ c, pick, here });
    });
    const dist = (x) => (x.here.length === 2 ? Math.abs(x.pick.from.x - x.pick.to.x) + Math.abs(x.pick.from.y - x.pick.to.y) : 1e6);
    local.sort((a, b) => dist(a) - dist(b));
    const stubsAt = new Map();
    local.forEach(({ c, pick, here }) => {
      const net = ctx.wireNet(c, 'from');
      const rails = [railOf(pick.from), railOf(pick.to)];
      if (rails[0] && rails[0] === rails[1]) {
        labels.absorbed.push({ c, pick, here, rail: rails[0] });
        return;
      }
      here.forEach((end) => {
        const p = pick[end];
        if (p.tap) R.union(net, `rail:${p.tap}`);
        R.addPort(p.x, p.y);
      });
      if (here.length === 2) {
        const pts = R.route(pick.from, pick.to, { net, tag: c.tag, pref: channelPref(page, c, net) });
        if (pts.length === 4) {
          const vFirst = Math.abs(pts[0][0] - pts[1][0]) < 0.01;
          page.netChannel.set(net, vFirst ? { y: pts[1][1] } : { x: pts[1][0] });
        }
        out.push({ t: 'poly', pts, s: 'wire' });
        labels.routed.push({ c, pts });
        return;
      }
      const end = here[0];
      const p = pick[end];
      const otherEnd = end === 'from' ? 'to' : 'from';
      const other = pick[otherEnd];
      const n = stubsAt.get(p.id) || 0;
      stubsAt.set(p.id, n + 1);
      const conf = p.sym.entry.cont;
      const len = typeof conf === 'number' ? conf : (conf && conf[p.key]) || 10;
      const d = SV().DIRS[p.dir];
      const side = [-d[1], d[0]];
      const pts = [[p.x, p.y]];
      if (n > 0) {
        pts.push([p.x + d[0] * 2.5, p.y + d[1] * 2.5]);
        pts.push([pts[1][0] + side[0] * 4 * n, pts[1][1] + side[1] * 4 * n]);
      }
      const last = pts[pts.length - 1];
      const remain = n > 0 ? len - 2.5 : len;
      const tip = [last[0] + d[0] * remain, last[1] + d[1] * remain];
      pts.push(tip);
      out.push({ t: 'poly', pts, s: 'wire' });
      R.addPath(pts, net, c.tag, 'stub');
      chevron(out, tip[0], tip[1], p.dir, R);
      const near = other ? refOf(other) : '/?';
      const far = targetText(ctx, c[otherEnd]);
      const t = contText(tip[0], tip[1], p.dir, near, far);
      out.push(t);
      R.addText(SV().textBox(t));
      labels.routed.push({ c, pts });
      if (!other) ctx.issues.errors.push(`page ${page.number}: ${c.tag} ${c[end]} -> ${c[otherEnd]}: far end not placed on any page`);
    });
  }

  function drawWireLabels(page, ctx, R, out, labels) {
    labels.routed.forEach(({ c, pts }) => {
      if (c.type === 'bundle') return;
      const text = labels.fullTag.has(c.tag) ? `${c.cable.id}/${c.label}` : String(c.label);
      const r = R.placeText(wireLabelCands(pts, text, SIZE.wire), c.tag);
      out.push(r.prim);
      if (!r.clean) ctx.issues.warnings.push(`page ${page.number}: no free place for the label of ${c.tag}`);
    });
    labels.absorbed.forEach(({ c, pick, here, rail }) => {
      const r = page.rails.find((x) => x.id === rail);
      if (!r) {
        ctx.issues.errors.push(`page ${page.number}: ${c.tag} lies on rail ${rail}, which is not drawn on this page`);
        return;
      }
      const base = { t: 'text', text: String(c.label), size: SIZE.wire };
      const cands = [];
      if (here.length === 2) {
        const mid = (pick.from.x + pick.to.x) / 2;
        [0, -4, 4, -8, 8].forEach((dx) => {
          cands.push(Object.assign({}, base, { x: mid + dx, y: r.y - 0.6, anchor: 'middle', vb: 'bottom' }));
          cands.push(Object.assign({}, base, { x: mid + dx, y: r.y + 0.6, anchor: 'middle', vb: 'top' }));
        });
      } else {
        const p = pick[here[0]];
        const other = pick[here[0] === 'from' ? 'to' : 'from'];
        const left = other && other.page.number < page.number;
        [3, 6, 10, 15].forEach((dx) => {
          const x = left ? p.x - dx : p.x + dx;
          cands.push(Object.assign({}, base, { x, y: r.y - 0.6, anchor: 'middle', vb: 'bottom' }));
          cands.push(Object.assign({}, base, { x, y: r.y + 0.6, anchor: 'middle', vb: 'top' }));
        });
      }
      out.push(R.placeText(cands, (s) => s.kind === 'rail' && s.tag === `rail:${rail}`).prim);
    });
  }

  // Draws one circuit page; returns its primitives.
  function render(page, ctx) {
    const A = F().AREA;
    const R = Wiring.schematicRouter.create({ x: A.x, y: A.y + 7, w: A.w, h: A.h - 7 });
    const out = F().frame(ctx.meta, page);
    F().headers(out, (page.def.headers || []).map((h) => Object.assign({}, h, { text: h.text || (ctx.devices.get(h.dev) || {}).name || h.dev })));
    const symPrims = [];
    page.symbols.forEach((sym) => {
      if (sym.placed.keepLabel) {
        const lines = labelLines(ctx, sym);
        sym.placed = SYM().place(Object.assign(toPageSpec(sym.entry), { _title: lines }), sym.txt);
      }
      sym.placed.solids.forEach((b) => R.addSolid(b));
      sym.placed.prims.forEach((p) => {
        symPrims.push(p);
        if (p.t === 'text') R.addText(SV().textBox(p));
      });
    });
    const annot = Wiring.schematicAnnot;
    annot.items(page, ctx, R, symPrims);
    annot.crossRefs(page, ctx, R, symPrims);
    page.symbols.forEach((sym) => {
      if (sym.placed.keepLabel) return;
      labelPrims(sym, labelLines(ctx, sym), R).forEach((p) => {
        symPrims.push(p);
        R.addText(SV().textBox(p));
      });
    });
    const wires = [];
    drawRails(page, ctx, R, wires);
    const labels = { routed: [], absorbed: [], fullTag: new Set() };
    drawConnections(page, ctx, R, wires, labels);
    annot.cableMarkers(page, ctx, R, wires, labels);
    drawWireLabels(page, ctx, R, wires, labels);
    R.junctions().forEach((d) => wires.push({ t: 'circle', cx: d.x, cy: d.y, r: 0.55, s: null, fill: true }));
    R.warnings.forEach((w) => ctx.issues.warnings.push(`page ${page.number}: ${w}`));
    R.faults().forEach((f) => ctx.issues.errors.push(`page ${page.number}: ${f}`));
    page.geometry = { segs: R.segs, solids: R.solids };
    return out.concat(symPrims, wires);
  }

  return { instantiate, render, pinDisplay, targetText };
})();
