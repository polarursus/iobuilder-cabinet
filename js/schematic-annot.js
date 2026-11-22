window.Wiring = window.Wiring || {};

// Annotations of the circuit pages: cross-references (relay contact mirror under the coil,
// coil location at each contact, the other parts of a device drawn in several places), cable
// markers across the cores of a cable, and page items (load budget table, device memo, note).
Wiring.schematicAnnot = (function () {
  'use strict';

  const F = () => Wiring.schematicFrame;
  const SV = () => Wiring.schematicSvg;
  const TX = () => Wiring.schematicText;
  const CI = () => Wiring.schematicCircuit;
  const X = '\u00d7';

  const refAt = (page, x) => `/${page.number}.${F().columnOf(x - F().AREA.x)}`;
  const symRef = (sym) => refAt(sym.page, (sym.placed.outline.x1 + sym.placed.outline.x2) / 2);
  const shownDes = (sym) => sym.entry.des || sym.dev.id;

  /* Cross-references, computed once after pass 1 */

  function contactPoles(sym, ctx) {
    const num = (key) => CI().pinDisplay(ctx.pins.get(`${sym.dev.id}.${(sym.binds[key] || {}).pin}`), false);
    return (sym.entry.poles || []).map((p, i) => {
      const port = sym.ports[p.type === 'co' ? `c${i}` : `t${i}`];
      const ref = refAt(sym.page, port.x);
      if (p.type === 'co') {
        return [{ kind: 'NO', text: `${num(`c${i}`)}-${num(`no${i}`)}`, ref }, { kind: 'NC', text: `${num(`c${i}`)}-${num(`nc${i}`)}`, ref }];
      }
      return [{ kind: p.type === 'nc' ? 'NC' : 'NO', text: `${num(`t${i}`)}-${num(`b${i}`)}`, ref }];
    }).flat();
  }

  function prepare(ctx) {
    const byDes = new Map();
    ctx.symbols.forEach((s) => {
      if (s.entry.sym === 'terminal' || s.entry.sym === 'terminalBar') return;
      const key = `${s.dev.id}|${shownDes(s)}`;
      if (!byDes.has(key)) byDes.set(key, []);
      byDes.get(key).push(s);
    });
    byDes.forEach((list) => {
      const coil = list.find((s) => s.entry.sym === 'coil');
      if (coil) {
        coil.mirror = list.filter((s) => s.entry.sym === 'switch').flatMap((s) => contactPoles(s, ctx));
        list.filter((s) => s.entry.sym === 'switch').forEach((s) => { s.xref = `coil ${symRef(coil)}`; });
        return;
      }
      if (list.length < 2) return;
      list.forEach((s) => {
        const others = [...new Set(list.filter((o) => o !== s).map(symRef))].sort(F().compareRefs);
        s.xref = `see ${others.join(' ')}`;
      });
    });
  }

  // Contact mirror: NO and NC columns with the terminal numbers and location of each contact.
  function mirrorPrims(sym, R, out) {
    const rows = sym.mirror || [];
    const at = sym.entry.mirror ? F().toPage(sym.entry.mirror[0], sym.entry.mirror[1]) : [sym.placed.outline.x1 - 30, sym.placed.outline.y2 + 2];
    const colW = 13;
    const no = rows.filter((r) => r.kind === 'NO');
    const nc = rows.filter((r) => r.kind === 'NC');
    const n = Math.max(no.length, nc.length, 1);
    const [x, y] = at;
    out.push({ t: 'text', x: x + colW / 2, y, text: 'NO', size: 1.7, bold: true, anchor: 'middle', vb: 'top' });
    out.push({ t: 'text', x: x + colW * 1.5, y, text: 'NC', size: 1.7, bold: true, anchor: 'middle', vb: 'top' });
    out.push({ t: 'line', x1: x, y1: y + 2.2, x2: x + 2 * colW, y2: y + 2.2, s: 'thin' });
    out.push({ t: 'line', x1: x + colW, y1: y, x2: x + colW, y2: y + 2.6 + n * 2.6, s: 'thin' });
    [no, nc].forEach((list, c) => list.forEach((r, i) => {
      out.push({ t: 'text', x: x + c * colW + colW / 2, y: y + 2.8 + i * 2.6, text: `${r.text} ${r.ref}`, size: 1.8, anchor: 'middle', vb: 'top' });
    }));
    R.addText({ x1: x, y1: y, x2: x + 2 * colW, y2: y + 2.8 + n * 2.6 });
  }

  function crossRefs(page, ctx, R, out) {
    page.symbols.filter((s) => s.mirror).forEach((s) => mirrorPrims(s, R, out));
  }

  /* Cable markers */

  // Conductor build stated in the cable spec ('3G1.5', '2 x 0.75', '4 x 0.5 mm2 + 2 x 0.25 mm2',
  // written with the multiplication sign): a whole core count, G or the sign and a cross-section
  // that reads as one (a decimal, a G build or a following mm2), so a plug layout such as
  // '(2 x 2)' or a size such as '5.5 x 2.5' does not count. Several builds joined by '+' add up.
  // Returns { text, count } or null.
  const BUILD = /(?<![\d.,])(\d+)\s*(G|\u00d7|x)\s*(\d+(?:[.,]\d+)?)(?![\d.,])(\s*mm\u00b2)?/g;
  function specBuild(cable) {
    const spec = String(cable.spec || '');
    const parts = [];
    let end = -1;
    BUILD.lastIndex = 0;
    for (let m = BUILD.exec(spec); m; m = BUILD.exec(spec)) {
      const isSection = m[2] === 'G' || /[.,]/.test(m[3]) || !!m[4];
      if (!isSection) continue;
      if (parts.length && !/^\s*\+\s*$/.test(spec.slice(end, m.index))) break;
      parts.push({ n: Number(m[1]), text: `${m[1]}${m[2] === 'G' ? 'G' : X}${m[3].replace(',', '.')}` });
      end = m.index + m[0].length;
    }
    if (!parts.length) return null;
    return { text: parts.map((p) => p.text).join('+'), count: parts.reduce((a, p) => a + p.n, 0) };
  }

  // Build of the defined cores, for cables whose spec states none.
  function definedBuild(cable) {
    const cores = cable.cores || [];
    if (!cores.length) return '';
    const sizes = new Map();
    cores.forEach((k) => sizes.set(Number(k.mm2) || 0, (sizes.get(Number(k.mm2) || 0) || 0) + 1));
    const pe = cores.some((k) => k.color === 'GNYE' || /^PE$/i.test(k.core));
    if (sizes.size === 1) {
      const [mm2, n] = [...sizes.entries()][0];
      return mm2 ? `${n}${pe ? 'G' : X}${mm2}` : `${n} cores`;
    }
    return [...sizes.entries()].sort((a, b) => b[0] - a[0]).map(([mm2, n]) => `${n}${X}${mm2}`).join('+');
  }

  // Cable build for markers and the cable list: the spec's build, else the defined cores.
  function coreSummary(cable) {
    const spec = specBuild(cable);
    return spec ? spec.text : definedBuild(cable);
  }

  // Cable list entry: the build, and how many cores data.js uses when that is fewer.
  function coreListing(cable) {
    const spec = specBuild(cable);
    if (!spec) return definedBuild(cable);
    const used = (cable.cores || []).length;
    return used && used < spec.count ? `${spec.text} (${used} used)` : spec.text;
  }

  // Runs shorter than this (continuation stubs) get no marker; their cores are labelled with
  // the cable instead.
  const MIN_RUN = 10;

  function runsOf(pts, axis) {
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1];
      const [x2, y2] = pts[i];
      const v = Math.abs(x1 - x2) < 0.01;
      if ((axis === 'v') !== v) continue;
      const a = v ? Math.min(y1, y2) : Math.min(x1, x2);
      const b = v ? Math.max(y1, y2) : Math.max(x1, x2);
      if (b - a >= MIN_RUN) out.push({ c: v ? x1 : y1, a, b });
    }
    return out;
  }

  // Groups the cores whose runs share an interval; each group gets one marker line across.
  function markerGroups(cores, axis) {
    const items = cores.map((k) => ({ k, runs: runsOf(k.pts, axis) })).filter((i) => i.runs.length);
    items.sort((p, q) => p.runs[0].c - q.runs[0].c);
    const groups = [];
    items.forEach((it) => {
      const g = groups.find((gr) => it.runs.some((r) => Math.min(r.b, gr.b) - Math.max(r.a, gr.a) >= 3));
      if (g) {
        const r = it.runs.filter((x) => Math.min(x.b, g.b) - Math.max(x.a, g.a) >= 3).sort((p, q) => (q.b - q.a) - (p.b - p.a))[0];
        g.a = Math.max(g.a, r.a);
        g.b = Math.min(g.b, r.b);
        g.cs.push(r.c);
        g.cores.push(it.k);
        return;
      }
      const r = it.runs.slice().sort((p, q) => (q.b - q.a) - (p.b - p.a))[0];
      groups.push({ a: r.a, b: r.b, cs: [r.c], cores: [it.k] });
    });
    return groups;
  }

  function drawMarker(g, axis, cable, R, out) {
    const lo = Math.min(...g.cs) - 2;
    const hi = Math.max(...g.cs) + 2;
    const label = `-${cable.id} ${coreSummary(cable)}`.trim();
    const mids = [0.5, 0.35, 0.65, 0.2, 0.8].map((t) => g.a + (g.b - g.a) * t);
    let chosen = null;
    mids.some((m) => {
      const cands = axis === 'v'
        ? [{ t: 'text', x: hi + 0.8, y: m, text: label, size: 1.9, anchor: 'start', vb: 'mid' }, { t: 'text', x: lo - 0.8, y: m, text: label, size: 1.9, anchor: 'end', vb: 'mid' }]
        : [{ t: 'text', x: m, y: lo - 0.8, text: label, size: 1.9, rot: -90, anchor: 'start', vb: 'mid' }, { t: 'text', x: m, y: hi + 0.8, text: label, size: 1.9, rot: -90, anchor: 'end', vb: 'mid' }];
      const free = cands.find((p) => !R.textHits(SV().textBox(p)));
      if (free) chosen = { m, prim: free };
      return !!free;
    });
    if (!chosen) chosen = { m: mids[0], prim: axis === 'v' ? { t: 'text', x: hi + 0.8, y: mids[0], text: label, size: 1.9, anchor: 'start', vb: 'mid' } : { t: 'text', x: mids[0], y: lo - 0.8, text: label, size: 1.9, rot: -90, anchor: 'start', vb: 'mid' } };
    const m = chosen.m;
    // Screened cable: the screen drawn as an oval around the cores at the marker (IEC 60617).
    if (cable.shielded) {
      const half = (hi - lo) / 2 + 0.3;
      out.push(axis === 'v'
        ? { t: 'ellipse', cx: (lo + hi) / 2, cy: m, rx: half, ry: 1.3, s: 'thin' }
        : { t: 'ellipse', cx: m, cy: (lo + hi) / 2, rx: 1.3, ry: half, s: 'thin' });
    }
    if (axis === 'v') {
      out.push({ t: 'line', x1: lo, y1: m, x2: hi, y2: m, s: 'cable' });
      g.cs.forEach((c) => out.push({ t: 'line', x1: c - 0.7, y1: m + 0.7, x2: c + 0.7, y2: m - 0.7, s: 'thin' }));
    } else {
      out.push({ t: 'line', x1: m, y1: lo, x2: m, y2: hi, s: 'cable' });
      g.cs.forEach((c) => out.push({ t: 'line', x1: m - 0.7, y1: c + 0.7, x2: m + 0.7, y2: c - 0.7, s: 'thin' }));
    }
    out.push(chosen.prim);
    R.addText(SV().textBox(chosen.prim));
    R.addText(axis === 'v' ? { x1: lo, y1: m - 0.8, x2: hi, y2: m + 0.8 } : { x1: m - 0.8, y1: lo, x2: m + 0.8, y2: hi });
  }

  function cableMarkers(page, ctx, R, out, labels) {
    const byCable = new Map();
    labels.routed.forEach(({ c, pts }) => {
      if (!c.cable) return;
      if (c.type === 'bundle') {
        bundleMark(c, pts, R, out);
        return;
      }
      if (!byCable.has(c.cable.id)) byCable.set(c.cable.id, { cable: c.cable, cores: [] });
      byCable.get(c.cable.id).cores.push({ c, pts });
    });
    // The axis whose groups take in more cores (then fewer markers) goes first; cores left
    // over get a marker on the other axis or, without a long enough run, the cable in their label.
    byCable.forEach(({ cable, cores }) => {
      const v = markerGroups(cores, 'v');
      const h = markerGroups(cores, 'h');
      const covered = (gs) => gs.reduce((n, g) => n + g.cores.length, 0);
      const hFirst = covered(h) > covered(v) || (covered(h) === covered(v) && h.length && h.length < v.length);
      const [first, axis] = hFirst ? [h, 'h'] : [v, 'v'];
      first.forEach((g) => drawMarker(g, axis, cable, R, out));
      const done = new Set(first.flatMap((g) => g.cores));
      const second = markerGroups(cores.filter((k) => !done.has(k)), axis === 'v' ? 'h' : 'v');
      second.forEach((g) => drawMarker(g, axis === 'v' ? 'h' : 'v', cable, R, out));
      second.forEach((g) => g.cores.forEach((k) => done.add(k)));
      cores.filter((k) => !done.has(k)).forEach((k) => labels.fullTag.add(k.c.tag));
    });
  }

  // A bundle cable is one line: an oblique stroke and the cable designation on its longest run.
  function bundleMark(c, pts, R, out) {
    let best = null;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]);
      if (!best || len > best.len) best = { a: pts[i - 1], b: pts[i], len };
    }
    if (!best) return;
    const v = Math.abs(best.a[0] - best.b[0]) < 0.01;
    const screened = !!(c.cable && c.cable.shielded);
    const gap = screened ? 2 : 1.2;
    const cands = [];
    [0.5, 0.3, 0.7, 0.2, 0.8].forEach((t) => {
      const x = best.a[0] + (best.b[0] - best.a[0]) * t;
      const y = best.a[1] + (best.b[1] - best.a[1]) * t;
      if (v) {
        cands.push({ at: [x, y], prim: { t: 'text', x: x - gap, y, text: c.label, size: 1.9, rot: -90, anchor: 'middle', vb: 'bottom' } });
        cands.push({ at: [x, y], prim: { t: 'text', x: x + gap, y, text: c.label, size: 1.9, rot: -90, anchor: 'middle', vb: 'top' } });
      } else {
        cands.push({ at: [x, y], prim: { t: 'text', x, y: y - gap, text: c.label, size: 1.9, anchor: 'middle', vb: 'bottom' } });
        cands.push({ at: [x, y], prim: { t: 'text', x, y: y + gap, text: c.label, size: 1.9, anchor: 'middle', vb: 'top' } });
      }
    });
    const pick = cands.find((k) => !R.textHits(SV().textBox(k.prim), c.tag)) || cands[0];
    const [x, y] = pick.at;
    out.push({ t: 'line', x1: x - 0.8, y1: y + 0.8, x2: x + 0.8, y2: y - 0.8, s: 'sym' });
    if (screened) out.push({ t: 'ellipse', cx: x, cy: y, rx: v ? 1.6 : 1, ry: v ? 1 : 1.6, s: 'thin' });
    out.push(pick.prim);
    R.addText(SV().textBox(pick.prim));
  }

  /* Page items */

  // Up to d decimals (default 2), trailing zeros dropped: 3.15, 0.5, 37.
  function fmt(n, d) {
    return String(Number(Number(n).toFixed(d === undefined ? 2 : d)));
  }

  function supplyTable(item, ctx, R, out) {
    const sup = ctx.calc.supplies.find((s) => s.ref === item.supply);
    if (!sup) {
      ctx.issues.warnings.push(`supply table: no supply ${item.supply} in cabinet.js`);
      return;
    }
    const [x, y] = F().toPage(item.at[0], item.at[1]);
    const w = item.w || 110;
    const cols = [0, 14, 26, w - 14, w];
    const rowH = 3.4;
    const lines = [];
    lines.push({ t: 'text', x, y, text: `Load budget -${sup.ref} (${sup.voltage} V, ${sup.ratedW} W)`, size: 2.3, bold: true, vb: 'top' });
    let yy = y + 4;
    const head = ['Branch', 'Fuse', 'Load', 'W'];
    const row = (cells, bold) => {
      cells.forEach((cell, i) => {
        const right = i === 3;
        const maxW = cols[i + 1] - cols[i] - 1.2;
        lines.push({ t: 'text', x: right ? x + cols[i + 1] - 0.6 : x + cols[i] + 0.6, y: yy + rowH / 2, text: TX().fit(cell, 1.9, maxW, bold), size: 1.9, bold, anchor: right ? 'end' : 'start', vb: 'mid' });
      });
      yy += rowH;
      lines.push({ t: 'line', x1: x, y1: yy, x2: x + w, y2: yy, s: 'grid' });
    };
    lines.push({ t: 'line', x1: x, y1: yy, x2: x + w, y2: yy, s: 'thin' });
    row(head, true);
    sup.loads.forEach((l) => row([l.branch, `${fmt(l.fuseA)} A`, l.label, fmt(l.w, 1)]));
    row(['Total', '', `${fmt(sup.current, 2)} A, ${Math.round(sup.ratio * 100)} % of rated power`, fmt(sup.total, 1)], true);
    out.push(...lines);
    R.addText({ x1: x, y1: y, x2: x + w, y2: yy });
  }

  function memo(item, ctx, R, out) {
    const dev = ctx.devices.get(item.dev);
    if (!dev || !dev.memo) return;
    const [x, y] = F().toPage(item.at[0], item.at[1]);
    const lines = dev.memo.filter((l) => l !== '');
    const w = item.w || Math.max(...lines.map((l) => TX().width(l, 1.9))) + 3;
    const h = 4 + lines.length * 2.5 + 1;
    out.push({ t: 'rect', x, y, w, h, s: 'thin' });
    out.push({ t: 'text', x: x + 1.5, y: y + 1.2, text: `-${dev.id} notes`, size: 1.9, bold: true, vb: 'top' });
    lines.forEach((l, i) => out.push({ t: 'text', x: x + 1.5, y: y + 4 + i * 2.5, text: TX().fit(l, 1.9, w - 3), size: 1.9, vb: 'top' }));
    R.addText({ x1: x, y1: y, x2: x + w, y2: y + h });
  }

  // Table from the page definition: title, head, rows; cols = widths of all columns but the last,
  // which takes the rest of w and wraps.
  function table(item, ctx, R, out) {
    const [x, y] = F().toPage(item.at[0], item.at[1]);
    const w = item.w || 80;
    const size = 1.9;
    const widths = (item.cols || []).slice();
    widths.push(Math.max(10, w - widths.reduce((a, b) => a + b, 0)));
    const lefts = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
    const lines = [];
    let yy = y;
    if (item.title) {
      lines.push({ t: 'text', x, y: yy, text: item.title, size: 2.3, bold: true, vb: 'top' });
      yy += 4;
    }
    lines.push({ t: 'line', x1: x, y1: yy, x2: x + w, y2: yy, s: 'thin' });
    const row = (cells, bold) => {
      const wrapped = cells.map((cell, i) => (i === cells.length - 1
        ? TX().wrap(String(cell), size, widths[i] - 1.2, 3)
        : [TX().fit(String(cell), size, widths[i] - 1.2, bold)]));
      const n = Math.max(...wrapped.map((l) => l.length));
      const h = 0.9 + n * size * 1.3;
      wrapped.forEach((ls, i) => ls.forEach((l, k) => lines.push({ t: 'text', x: x + lefts[i] + 0.6, y: yy + 0.6 + k * size * 1.3, text: l, size, bold, vb: 'top' })));
      yy += h;
      lines.push({ t: 'line', x1: x, y1: yy, x2: x + w, y2: yy, s: bold ? 'thin' : 'grid' });
    };
    if (item.head) row(item.head, true);
    (item.rows || []).forEach((r) => row(r, false));
    out.push(...lines);
    R.addText({ x1: x, y1: y, x2: x + w, y2: yy });
  }

  function note(item, ctx, R, out) {
    const [x, y] = F().toPage(item.at[0], item.at[1]);
    const size = item.size || 1.9;
    const lines = TX().wrap(item.text, size, item.w || 60, item.maxLines || 6);
    lines.forEach((l, i) => out.push({ t: 'text', x, y: y + i * size * 1.3, text: l, size, vb: 'top' }));
    R.addText({ x1: x, y1: y, x2: x + (item.w || 60), y2: y + lines.length * size * 1.3 });
  }

  function items(page, ctx, R, out) {
    (page.def.items || []).forEach((item) => {
      if (item.type === 'supplyTable') supplyTable(item, ctx, R, out);
      else if (item.type === 'memo') memo(item, ctx, R, out);
      else if (item.type === 'note') note(item, ctx, R, out);
      else if (item.type === 'table') table(item, ctx, R, out);
      else ctx.issues.warnings.push(`page ${page.number}: unknown item type '${item.type}'`);
    });
  }

  return { prepare, crossRefs, cableMarkers, items, coreListing };
})();
