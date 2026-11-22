window.Wiring = window.Wiring || {};

// Builds the printable schematic set from data.js, cabinet.js and the page definitions
// (schematic-pages.js): page numbering, symbol placement on all circuit pages, end assignment,
// rendering, the generated pages and the self-check. Runs in the browser and in Node.js.
// build({ data, state }) may pass data.js with page edits applied and the page state (stock and
// bill of materials); without them data.js and the purchasing defaults are used.
// edition: 'customer' leaves out the bill of materials, the purchasing part texts and the order
// state of the device list, and marks the title blocks AS BUILT.
Wiring.schematic = (function () {
  'use strict';

  const W = () => Wiring;
  const GENERATED = new Set(['terminals', 'cables', 'devices', 'bom']);
  const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true });

  function createCtx(o) {
    const w = W();
    const data = o.data || w.data;
    const cab = w.cabinet;
    const calc = w.cabinetCalc.compute(cab);
    const N = w.schematicNetlist;
    const pins = N.pinMap(data);
    const conns = N.connections(data);
    const edition = o.edition === 'customer' ? 'customer' : 'internal';
    const meta = edition === 'customer' ? Object.assign({}, data.meta, { state: 'AS BUILT' }) : data.meta;
    return {
      data, cab, calc, meta, edition, pins, conns, state: o.state || null,
      devices: new Map(data.devices.map((d) => [d.id, d])),
      wireNet: N.wireNets(conns, pins),
      elNet: N.electricalNets(conns, pins, calc),
      ports: [], symbols: [], rails: new Map(), ends: new Map(),
      issues: { errors: [], warnings: [] }
    };
  }

  function refOfPort(port) {
    return `/${port.page.number}.${Wiring.schematicFrame.columnOf(port.x - Wiring.schematicFrame.AREA.x)}`;
  }

  function tableSpec(kind, ctx) {
    const L = W().schematicLists;
    const refOfPin = (ref) => {
      const p = ctx.ports.find((x) => x.ref === ref);
      return p ? refOfPort(p) : '';
    };
    const refsOfDevice = (id) => [...new Set(ctx.symbols.filter((s) => s.dev.id === id)
      .map((s) => `/${s.page.number}.${Wiring.schematicFrame.columnOf((s.placed.outline.x1 + s.placed.outline.x2) / 2 - Wiring.schematicFrame.AREA.x)}`))]
      .sort(Wiring.schematicFrame.compareRefs);
    if (kind === 'terminals') return { columns: W().schematicTerminals.COLUMNS, rows: W().schematicTerminals.rows(ctx, refOfPin) };
    if (kind === 'cables') return { columns: L.CABLE_COLUMNS, rows: L.cableRows(ctx, refOfPort) };
    if (kind === 'devices') return { columns: ctx.edition === 'customer' ? L.DEVICE_COLUMNS_CUSTOMER : L.DEVICE_COLUMNS, rows: L.deviceRows(ctx, refsOfDevice) };
    const rows = L.bomRows(ctx);
    if (!rows) ctx.issues.warnings.push('bill of materials: model.js, materials.js, bom.js or sheets.js not loaded; page left out');
    return { columns: L.BOM_COLUMNS, rows: rows || [] };
  }

  function generatedTitle(def, chunk, i, n) {
    if (def.kind === 'terminals') {
      const strips = [...new Set(chunk.filter((r) => r.strip).map((r) => `-${r.strip}`))];
      return `${def.title} ${strips.join(', ')}`;
    }
    return n > 1 ? `${def.title} (${i + 1}/${n})` : def.title;
  }

  // Rows, titles and contents of the listed pages from the current table chunks.
  function finalize(pages, ctx) {
    pages.forEach((p) => {
      p.count = pages.length;
      if (p.kind === 'circuit') {
        Object.assign(ctx.circuitByDef.get(p.def), { number: p.number });
        p.symbols = ctx.circuitByDef.get(p.def).symbols;
      } else if (GENERATED.has(p.kind)) {
        const t = ctx.tables.get(p.def);
        p.rows = t.chunks[p.chunk] || [];
        p.columns = t.columns;
        p.title = generatedTitle(p.def, p.rows, p.chunk, t.chunks.length);
      }
      p.contents = contentsOf(p);
    });
  }

  // Expands the page definitions into numbered pages. Generated tables carry page references,
  // so they are paginated again with the new numbering until the page counts are stable.
  function paginate(defs, ctx) {
    const T = W().schematicTable;
    const L = W().schematicLists;
    let counts = new Map();
    let pages = [];
    let stable = false;
    ctx.tables = new Map();
    for (let round = 0; round < 5 && !stable; round++) {
      pages = [];
      defs.forEach((def) => {
        const n = def.kind === 'toc' || GENERATED.has(def.kind) ? (counts.has(def) ? counts.get(def) : 1) : 1;
        for (let i = 0; i < n; i++) pages.push({ def, kind: def.kind, chunk: i, title: def.title });
      });
      pages.forEach((p, i) => { p.number = i + 1; });
      pages.filter((p) => p.kind === 'circuit').forEach((p) => { ctx.circuitByDef.get(p.def).number = p.number; });
      const next = new Map();
      defs.filter((d) => GENERATED.has(d.kind)).forEach((def) => {
        const spec = tableSpec(def.kind, ctx);
        const chunks = spec.rows.length ? T.paginate(spec.columns, spec.rows, T.AREA_HEIGHT()) : [];
        ctx.tables.set(def, { columns: spec.columns, chunks });
        next.set(def, chunks.length);
      });
      finalize(pages, ctx);
      defs.filter((d) => d.kind === 'toc').forEach((def) => {
        const chunks = T.paginate(L.TOC_COLUMNS, L.tocRows(pages), T.AREA_HEIGHT());
        ctx.tables.set(def, { columns: L.TOC_COLUMNS, chunks });
        next.set(def, Math.max(1, chunks.length));
      });
      stable = [...next.entries()].every(([d, n]) => (counts.has(d) ? counts.get(d) : 1) === n);
      counts = next;
    }
    if (!stable) ctx.issues.warnings.push('page numbering did not settle; check the contents pages');
    pages.filter((p) => p.kind === 'toc').forEach((p) => {
      const t = ctx.tables.get(p.def);
      p.rows = t.chunks[p.chunk] || [];
      p.columns = t.columns;
      if (t.chunks.length > 1) p.title = `${p.def.title} (${p.chunk + 1}/${t.chunks.length})`;
    });
    return pages;
  }

  function contentsOf(page) {
    if (page.kind === 'circuit') {
      const ids = [...new Set(page.symbols.map((s) => `-${s.entry.des || s.dev.id}`))].sort(natural);
      return ids.join(' ');
    }
    if (page.kind === 'terminals') return [...new Set(page.rows.filter((r) => r.strip).map((r) => `-${r.strip}`))].join(' ');
    return '';
  }

  // All taps of one rail id, on every page, must be on one electrical potential.
  function checkRails(ctx) {
    ctx.rails.forEach((occ, id) => {
      const taps = ctx.ports.filter((p) => p.tap === id);
      const nets = new Map();
      taps.forEach((p) => {
        let ref = p.ref || p.netRef;
        if (!ref) {
          const other = Object.values(p.sym.ports).find((q) => q.ref);
          ref = other ? other.ref : null;
        }
        if (!ref) return;
        const net = ctx.elNet(ref);
        if (!nets.has(net)) nets.set(net, []);
        nets.get(net).push(ref);
      });
      if (nets.size > 1) ctx.issues.errors.push(`rail ${id}: its taps are on ${nets.size} different potentials (${[...nets.values()].map((l) => l.join(', ')).join(' | ')})`);
    });
    ctx.ports.filter((p) => p.tap && !ctx.rails.has(p.tap)).forEach((p) => ctx.issues.errors.push(`${p.where}: taps rail ${p.tap}, which no page defines`));
    ctx.ports.filter((p) => p.tap && ctx.rails.has(p.tap) && !ctx.rails.get(p.tap).some((r) => r.page === p.page)).forEach((p) => ctx.issues.errors.push(`${p.where}: taps rail ${p.tap}, which is not drawn on its page`));
  }

  function selfCheck(ctx, pages) {
    const N = W().schematicNetlist;
    const cov = N.coverage(ctx.conns, ctx.ends);
    const missing = cov.missing.map((m) => `${m.conn.tag} (${m.conn.type}) ${m.conn.from} -> ${m.conn.to}: not placed ${m.ends.join(', ')}`);
    const drawn = new Set(ctx.symbols.map((s) => s.dev.id));
    const used = new Set(ctx.conns.flatMap((c) => [c.from, c.to]).map(N.devOf));
    const notDrawn = ctx.data.devices.filter((d) => used.has(d.id) && !drawn.has(d.id)).map((d) => `-${d.id}`);
    const fmt = (g) => `${g[0]}/${g[1]}`;
    return {
      ok: !ctx.issues.errors.length && !missing.length,
      coverage: { wires: fmt(cov.groups.wire), cores: fmt(cov.groups.core), bundles: fmt(cov.groups.bundle) },
      totals: cov.groups,
      missing,
      devicesNotDrawn: notDrawn,
      errors: ctx.issues.errors.slice(),
      warnings: ctx.issues.warnings.slice(),
      pages: pages.map((p) => ({ number: p.number, title: p.title, kind: p.kind }))
    };
  }

  function renderTable(page, ctx) {
    const T = W().schematicTable;
    const out = Wiring.schematicFrame.frame(ctx.meta, page);
    const r = T.render(page.columns, page.rows, T.AREA_BOX(), { indentCol: 1 });
    return out.concat(r.prims);
  }

  // Returns { pages: [{ number, title, kind, prims, svg }], check, ctx }.
  function build(opts) {
    const o = opts || {};
    const ctx = createCtx(o);
    const defs = W().schematicPages.pages.filter((d) => ctx.edition !== 'customer' || d.kind !== 'bom');
    ctx.circuitByDef = new Map();
    defs.filter((d) => d.kind === 'circuit').forEach((def, i) => {
      const page = { def, kind: 'circuit', title: def.title, number: 100 + i };
      ctx.circuitByDef.set(def, page);
      Wiring.schematicCircuit.instantiate(page, ctx);
    });
    const assigned = W().schematicNetlist.assignEnds(ctx.conns, ctx.ports);
    ctx.ends = assigned.ends;
    assigned.duplicates.forEach((d) => ctx.issues.errors.push(d));
    assigned.unmatched.forEach((d) => ctx.issues.warnings.push(d));
    const listed = paginate(defs, ctx);
    const pages = listed.map((p) => {
      if (p.kind !== 'circuit') return p;
      const page = ctx.circuitByDef.get(p.def);
      return Object.assign(page, { number: p.number, count: p.count, title: p.title, contents: p.contents });
    });
    checkRails(ctx);
    W().schematicAnnot.prepare(ctx);
    pages.forEach((p) => {
      if (p.kind === 'circuit') p.prims = Wiring.schematicCircuit.render(p, ctx);
      else if (p.kind === 'cover') p.prims = W().schematicLists.cover(ctx, p);
      else p.prims = renderTable(p, ctx);
      if (o.svg !== false) p.svg = Wiring.schematicSvg.sheet(p.prims, { title: `${p.number} ${p.title}` });
    });
    return { pages, check: selfCheck(ctx, pages), ctx };
  }

  return { build };
})();
