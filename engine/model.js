window.Wiring = window.Wiring || {};

Wiring.model = (function () {
  'use strict';

  // DIN 46228-4 ferrule colour code.
  const FERRULE_SIZES = [0.25, 0.34, 0.5, 0.75, 1, 1.5, 2.5, 4, 6];
  const FERRULE_COLORS = {
    0.25: 'light blue', 0.34: 'turquoise', 0.5: 'white', 0.75: 'grey', 1: 'red',
    1.5: 'black', 2.5: 'blue', 4: 'grey', 6: 'yellow'
  };
  // Insulated ring lugs (DIN 46237): conductor range by the colour of the sleeve.
  const LUG_RANGES = [
    { max: 1.5, range: '0.5\u20131.5', color: 'red' },
    { max: 2.5, range: '1.5\u20132.5', color: 'blue' },
    { max: 6, range: '4\u20136', color: 'yellow' }
  ];
  const COLOR_NAMES = {
    BK: 'black', BN: 'brown', BU: 'light blue', DBU: 'dark blue', DBUWH: 'dark blue / white',
    GNYE: 'green-yellow', GN: 'green', GY: 'grey', RD: 'red', VT: 'violet', WH: 'white', OG: 'orange',
    OGBK: 'orange / black', YE: 'yellow', CORE: 'per cable', CABLE: 'cable'
  };
  // Circuit kinds of the single wires: the project's (wireKinds), or these.
  const WIRE_KINDS = (Wiring.project || {}).wireKinds || [
    { kind: 'ac', title: 'AC mains' },
    { kind: 'pe', title: 'Protective earth (PE)' },
    { kind: 'dc', title: 'DC supply' },
    { kind: 'ctl', title: 'DC control' }
  ];
  // Element types: colour of the device header in the sheets and of the device in the
  // cabinet layout, and the grouping of the device list: the project's (deviceGroups), or these.
  const DEVICE_GROUPS = (Wiring.project || {}).deviceGroups || [
    { key: 'protection', title: 'Protection and switching', classes: 'FB, FC' },
    { key: 'supply', title: 'Power supplies', classes: 'TB' },
    { key: 'drive', title: 'Drives', classes: 'TA' },
    { key: 'controller', title: 'Controllers', classes: 'KF' },
    { key: 'relay', title: 'Relays and diodes', classes: 'KF, RA' },
    { key: 'operator', title: 'Operator controls and indication', classes: 'SF, PF' },
    { key: 'terminal', title: 'Terminals and earthing', classes: 'XD, XE' },
    { key: 'connector', title: 'Plugs and couplings', classes: 'XD' },
    { key: 'cooling', title: 'Enclosure cooling', classes: 'GQ' },
    { key: 'field', title: 'Field devices', classes: 'MA, BR' }
  ];
  // Outline of the device box: solid on the plate, dotted on the door, dash-dot in an enclosure
  // wall, dashed outside.
  const LOCATIONS = [
    { key: 'plate', title: 'on the mounting plate' },
    { key: 'door', title: 'on the enclosure door' },
    { key: 'wall', title: 'in an enclosure wall' },
    { key: 'outside', title: 'outside the enclosure' }
  ];
  // Length source: 'routed', cut to the route in the cabinet 3D layout (cabinet-lengths.js).
  const STATUSES = ['routed', 'estimated', 'measured', 'factory', 'to verify'];
  const SECTIONS = [0.25, 0.34, 0.5, 0.75, 1, 1.5, 2.5, 4];
  const WIRE_COLORS = ['BK', 'BN', 'BU', 'RD', 'GNYE', 'GY', 'VT', 'WH', 'OG', 'YE'];
  const CHECK_STEPS = [
    { key: 'cut', title: 'Cut + marked' },
    { key: 'a', title: 'End A' },
    { key: 'b', title: 'End B' },
    { key: 'test', title: 'Tested' }
  ];
  const EDITABLE_WIRE = ['length', 'status', 'note', 'mm2', 'color'];
  const EDITABLE_CABLE = ['length', 'status', 'note'];
  const ORDER_RESERVE = Wiring.settings.get('purchasing.wireReserve', 1.2);

  const numberFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 3 });

  function fmtNum(n) {
    if (n === null || n === undefined || n === '' || Number.isNaN(Number(n))) return '';
    return numberFormat.format(Number(n)).replace(/,/g, '\u2009');
  }

  function fmtLen(n) {
    const s = fmtNum(n);
    return s ? `${s} m` : '–';
  }

  function emptyState() {
    return { positions: {}, vertices: {}, labels: {}, wireEdits: {}, cableEdits: {}, checks: {}, stock: {}, meter: {} };
  }

  // EN 50525-2-31 single-core flexible PVC conductors.
  function wireType(mm2) {
    return mm2 >= 1.5 ? 'H07V-K' : 'H05V-K';
  }

  function splitRef(ref) {
    const s = String(ref || '');
    const i = s.indexOf('.');
    return i < 0 ? { dev: s, pin: '' } : { dev: s.slice(0, i), pin: s.slice(i + 1) };
  }

  function fmtSection(item) {
    if (!item.mm2) return '';
    return item.awg ? `${fmtNum(item.mm2)} mm² (AWG ${item.awg})` : `${fmtNum(item.mm2)} mm²`;
  }

  function ferruleSize(mm2) {
    if (!mm2) return null;
    return FERRULE_SIZES.find((s) => s >= mm2 * 0.9) ?? FERRULE_SIZES[FERRULE_SIZES.length - 1];
  }

  function lugRange(mm2) {
    return LUG_RANGES.find((r) => mm2 && mm2 <= r.max + 1e-9) || null;
  }

  function ferruleText(f) {
    if (!f) return '–';
    if (f.lug) return f.range ? `ring lug ${f.lug} ${f.range} ${f.color}` : `ring lug ${f.lug}`;
    const size = fmtNum(f.size);
    const color = FERRULE_COLORS[f.size] || '';
    return f.twin ? `twin 2×${size} ${color}` : `${size} ${color}`;
  }

  function pinOffset(dev, pin) {
    switch (pin.side) {
      case 'r': return { x: dev.w, y: pin.at };
      case 't': return { x: pin.at, y: 0 };
      case 'b': return { x: pin.at, y: dev.h };
      default: return { x: 0, y: pin.at };
    }
  }

  // A map sheet computes its own layout (map-scene.js): positions saved for it are kept in the
  // state but not used.
  function positionOf(sheet, dev, state, index) {
    if (sheet.map) return { x: dev.x, y: dev.y };
    const saved = (state.positions[sheet.id] || {})[dev.id];
    if (saved) return { x: saved.x, y: saved.y };
    if (sheet.overview) return { x: dev.x, y: dev.y };
    const p = sheet.positions && sheet.positions[dev.id];
    if (p) return { x: p[0], y: p[1] };
    return { x: sheet.width - 320, y: 80 + (index || 0) * 200 };
  }

  function makeLink(source, extra, pins, warnings) {
    const link = Object.assign({}, source, extra);
    link.fromRef = splitRef(source.from);
    link.toRef = splitRef(source.to);
    link.mm2 = Number(source.mm2) > 0 ? Number(source.mm2) : null;
    link.section = fmtSection(source);
    link.sectionShort = link.mm2 ? `${fmtNum(link.mm2)} mm²` : '';
    link.wireType = extra.type === 'wire' && link.mm2 ? wireType(link.mm2) : '';
    link.valid = pins.has(source.from) && pins.has(source.to);
    if (!link.valid) {
      const missing = [source.from, source.to].filter((r) => !pins.has(r)).join(', ');
      warnings.push({ level: 'error', text: `${link.tag}: unknown terminal (${missing}); not drawn.` });
    }
    return link;
  }

  function terminalName(pins, ref) {
    const p = pins.get(ref);
    if (!p) return ref;
    return `-${p.devId}:${p.term || p.label || p.id}`;
  }

  function collectFerrules(links, pins, warnings, bundleEnds) {
    const usage = new Map();
    // Cores of factory cables that land on terminals need ferrules too.
    // Such a core lands on its own clamp of the terminal, so it is counted separately.
    bundleEnds.forEach((b) => {
      const pin = pins.get(b.ref);
      if (!pin || pin.kind !== 'term') return;
      const key = `${b.ref}#${b.tag}`;
      if (!usage.has(key)) usage.set(key, []);
      usage.get(key).push({ link: { tag: b.tag, mm2: b.mm2, ferrules: {} }, end: 'to' });
    });
    links.forEach((l) => {
      l.ferrules = { from: null, to: null };
      if (!l.valid || l.type === 'bundle') return;
      ['from', 'to'].forEach((end) => {
        const ref = l[end];
        const pin = pins.get(ref);
        if (pin.kind === 'stud') {
          const r = lugRange(l.mm2);
          l.ferrules[end] = Object.assign({ lug: pin.lug || 'ring' }, r ? { range: r.range, color: r.color } : {});
          return;
        }
        if (pin.kind !== 'term') return;
        if (!usage.has(ref)) usage.set(ref, []);
        usage.get(ref).push({ link: l, end });
      });
    });

    const totals = new Map();
    const add = (key) => totals.set(key, (totals.get(key) || 0) + 1);
    usage.forEach((entries, ref) => {
      const sizes = entries.map((u) => ferruleSize(u.link.mm2));
      if (entries.length === 1) {
        entries[0].link.ferrules[entries[0].end] = { size: sizes[0], twin: false };
        add(`single|${sizes[0]}`);
        return;
      }
      if (entries.length === 2 && sizes[0] === sizes[1]) {
        entries.forEach((u) => { u.link.ferrules[u.end] = { size: sizes[0], twin: true }; });
        add(`twin|${sizes[0]}`);
        return;
      }
      entries.forEach((u, i) => {
        u.link.ferrules[u.end] = { size: sizes[i], twin: false, conflict: true };
        add(`single|${sizes[i]}`);
      });
      const tags = entries.map((u) => u.link.tag).join(', ');
      const reason = entries.length > 2 ? `${entries.length} wires` : 'different cross-sections';
      warnings.push({ level: 'warn', text: `${terminalName(pins, ref.split('#')[0])}: ${reason} in one terminal (${tags}). Use a separate terminal or a bridge.` });
    });

    return [...totals.entries()].map(([key, count]) => {
      const [type, size] = key.split('|');
      return { twin: type === 'twin', size: Number(size), color: FERRULE_COLORS[size] || '', count };
    }).sort((a, b) => a.size - b.size || Number(a.twin) - Number(b.twin));
  }

  // Ring lugs per thread and conductor range, with the conductor ends that take them.
  function collectLugs(links) {
    const groups = new Map();
    links.forEach((l) => ['from', 'to'].forEach((end) => {
      const f = l.ferrules && l.ferrules[end];
      if (!f || !f.lug) return;
      const key = `${f.lug}|${f.color || ''}`;
      const g = groups.get(key) || { lug: f.lug, range: f.range || '', color: f.color || '', count: 0, ends: [] };
      g.count += 1;
      g.ends.push(`${l.tag} at ${terminalNameOf(l, end)}`);
      groups.set(key, g);
    }));
    return [...groups.values()].sort((a, b) => a.lug.localeCompare(b.lug) || a.range.localeCompare(b.range));
  }

  function terminalNameOf(link, end) {
    return end === 'from' ? link.fromName : link.toName;
  }

  function collectStock(links) {
    const groups = new Map();
    links.filter((l) => l.type === 'wire' && l.valid).forEach((l) => {
      const key = `${l.wireType}|${l.mm2}|${l.color}`;
      const g = groups.get(key) || { key, wireType: l.wireType, mm2: l.mm2, color: l.color, count: 0, length: 0 };
      g.count += 1;
      g.length += Number(l.length) || 0;
      groups.set(key, g);
    });
    return [...groups.values()]
      .map((g) => Object.assign(g, { required: Math.round(g.length * ORDER_RESERVE * 100) / 100 }))
      .sort((a, b) => a.mm2 - b.mm2 || a.color.localeCompare(b.color));
  }

  function buildSheets(sheetDefs, devices, links, state) {
    const wiringSheets = sheetDefs.filter((s) => s.kind === 'wiring');
    const devById = new Map(devices.map((d) => [d.id, d]));
    const result = wiringSheets.map((s) => {
      const sheetLinks = links.filter((l) => l.valid && (s.overview || l.sheet === s.id));
      const devIds = s.overview
        ? devices.map((d) => d.id)
        : [...new Set(sheetLinks.flatMap((l) => [l.fromRef.dev, l.toRef.dev]))];
      const positions = {};
      devIds.forEach((id, i) => { positions[id] = positionOf(s, devById.get(id), state, i); });
      return Object.assign({}, s, {
        linkIds: sheetLinks.map((l) => l.id),
        devIds,
        usedPins: new Set(sheetLinks.flatMap((l) => [l.from, l.to])),
        positions
      });
    });
    devices.forEach((d) => {
      d.sheets = result.filter((s) => !s.overview && s.devIds.includes(d.id)).map((s) => s.id);
    });
    return result;
  }

  function locateLinks(links, sheets, devices, pins) {
    const devById = new Map(devices.map((d) => [d.id, d]));
    links.forEach((l) => {
      if (!l.valid) return;
      const sheet = sheets.find((s) => s.id === l.sheet);
      if (!sheet) return;
      const dev = devById.get(l.fromRef.dev);
      const pos = sheet.positions[dev.id];
      const off = pinOffset(dev, pins.get(l.from));
      l.zone = Wiring.sheetFrame.zoneOf(sheet, pos.x + off.x, pos.y + off.y);
    });
  }

  // The terminals a link connects; a tick stores it as 'at'.
  function connectionOf(link) {
    return `${link.from}|${link.to}`;
  }

  // The saved ticks of a link, or {} when they were made for another connection: a tick with
  // 'at' counts only while the link still connects those terminals, a tick without it does not
  // count on a link listed in data.relinked.
  function checkOf(checks, link) {
    const c = checks ? checks[link.id] : null;
    if (!c || typeof c !== 'object' || Array.isArray(c)) return {};
    if (c.at !== undefined) return c.at === connectionOf(link) ? c : {};
    return link.relinked ? {} : c;
  }

  function checkProgress(links, checks) {
    const rows = links.filter((l) => l.valid);
    const done = rows.filter((l) => {
      const c = checkOf(checks, l);
      return CHECK_STEPS.every((s) => c[s.key]);
    }).length;
    return { done, total: rows.length };
  }

  const unset = (v) => v === undefined || v === null || v === '';

  // Length and length source of a wire or cut-to-length cable: a length typed in the lists
  // stands unless the source is set to 'routed', and so does a length data.js gives as
  // 'measured' (cut and fitted, so a later route no longer changes it); otherwise the cut
  // length of the route.
  function lengthOf(base, edit, route) {
    const fitted = base.status === 'measured' && edit.status !== 'routed';
    if (route && !fitted && (edit.status === 'routed' || unset(edit.length))) {
      return { length: route.cut, status: unset(edit.status) ? 'routed' : edit.status };
    }
    if (edit.status === 'routed') return { length: unset(edit.length) ? base.length : edit.length, status: base.status };
    return {};
  }

  // opts.lengths: the route lengths of cabinet-lengths.js, or null to keep the lengths of data.
  function build(data, sheetDefs, state, opts) {
    const warnings = [];
    const lengths = (opts && opts.lengths) || null;
    const devices = data.devices.map((d) => Object.assign({ location: 'plate' }, d));
    devices.forEach((d) => {
      if (!DEVICE_GROUPS.some((g) => g.key === d.group)) {
        warnings.push({ level: 'warn', text: `-${d.id}: unknown element type "${d.group}"` });
      }
      if (!LOCATIONS.some((l) => l.key === d.location)) {
        warnings.push({ level: 'warn', text: `-${d.id}: unknown location "${d.location}"` });
      }
    });

    const pins = new Map();
    devices.forEach((d) => d.pins.forEach((p) => {
      pins.set(`${d.id}.${p.id}`, Object.assign({ kind: 'term' }, p, { devId: d.id }));
    }));

    const cables = data.cables.map((c) => {
      const edit = state.cableEdits[c.id] || {};
      const route = lengths ? lengths.cables.get(c.id) || null : null;
      const cutToLength = c.sold === 'm' && route && route.complete;
      const cable = Object.assign({}, c, edit, lengthOf(c, edit, cutToLength ? route : null));
      cable.routeLength = route ? route.route : null;
      if (route && route.complete && !cutToLength && Number(cable.length) > 0 && Number(cable.length) < route.need) {
        warnings.push({ level: 'warn', text: `-${c.id}: the ${fmtNum(cable.length)} m cable does not reach; its route in the cabinet is ${fmtNum(route.route)} m, ${fmtNum(route.need)} m with ${Math.round(Wiring.cabinetLengths.DUCT_SHARE * 100)} % reserve.` });
        cable.short = true;
      }
      return cable;
    });
    const links = [];

    data.wires.forEach((w) => {
      const edit = state.wireEdits[w.id] || {};
      const route = lengths ? lengths.conductors.get(w.id) || null : null;
      const edited = Object.assign({}, w, edit, lengthOf(w, edit, route));
      const link = makeLink(edited, { type: 'wire', id: w.id, tag: w.id }, pins, warnings);
      link.routeLength = route ? route.route : null;
      link.bridge = !!(route && route.bridge);
      links.push(link);
    });

    cables.forEach((c) => {
      if (c.mode === 'cores') {
        c.cores.forEach((k) => {
          const core = Object.assign({}, k, { length: c.length, status: c.status });
          const link = makeLink(core, { type: 'core', id: `${c.id}:${k.core}`, tag: `${c.id}/${k.core}`, cable: c }, pins, warnings);
          const route = lengths ? lengths.conductors.get(link.id) : null;
          link.routeLength = route ? route.route : null;
          links.push(link);
        });
      } else {
        const bundle = { from: c.from, to: c.to, kind: 'bundle', color: 'CABLE', fn: c.name, length: c.length, status: c.status, sheet: c.sheet };
        const link = makeLink(bundle, { type: 'bundle', id: c.id, tag: c.id, cable: c }, pins, warnings);
        link.routeLength = c.routeLength;
        links.push(link);
      }
    });

    const relinked = new Set(Array.isArray(data.relinked) ? data.relinked : []);
    links.forEach((l) => {
      l.fromName = terminalName(pins, l.from);
      l.toName = terminalName(pins, l.to);
      l.relinked = relinked.has(l.id);
    });

    const bundleEnds = cables
      .filter((c) => c.mode === 'bundle' && Array.isArray(c.cores))
      .flatMap((c) => c.cores.filter((k) => k.to && Number(k.mm2) > 0).map((k) => ({ ref: k.to, mm2: Number(k.mm2), tag: `${c.id}/${k.core}` })));
    const ferrules = collectFerrules(links, pins, warnings, bundleEnds);
    const lugs = collectLugs(links);
    const stock = collectStock(links);
    const sheets = buildSheets(sheetDefs, devices, links, state);
    locateLinks(links, sheets, devices, pins);
    const singles = links.filter((l) => l.type === 'wire');

    return {
      meta: data.meta,
      sheetDefs,
      sheets,
      devices,
      pins,
      cables,
      links,
      warnings,
      ferrules,
      lugs,
      stock,
      openItems: siteOpenItems(data),
      bundleCoreEnds: bundleEnds.length,
      progress: checkProgress(links, state.checks),
      stats: {
        devices: devices.length,
        wires: singles.length,
        cables: cables.length,
        wireLength: singles.reduce((a, l) => a + (Number(l.length) || 0), 0),
        cableLength: cables.reduce((a, c) => a + (Number(c.length) || 0), 0),
        estimated: singles.filter((l) => l.status === 'estimated').length + cables.filter((c) => c.status === 'estimated').length,
        toVerify: singles.filter((l) => l.status === 'to verify').length + cables.filter((c) => c.status === 'to verify').length,
        warnings: warnings.length
      }
    };
  }

  // Open items of data.js plus those of the project's site assembly (cabinet3d-assembly.js).
  function siteOpenItems(data) {
    const extra = Wiring.cabinet3dAssembly ? Wiring.cabinet3dAssembly.openItems() : [];
    return extra.length ? (data.openItems || []).concat(extra) : data.openItems;
  }

  function exportDocument(data, sheetDefs, state) {
    const m = build(data, sheetDefs, state);
    const positions = {};
    m.sheets.forEach((s) => {
      if (!s.map) positions[s.id] = s.positions;
      else if (state.positions[s.id]) positions[s.id] = state.positions[s.id];
    });
    return {
      format: 'iobuilder-wiring',
      version: 2,
      exportedAt: new Date().toISOString(),
      meta: data.meta,
      devices: m.devices.map((d) => Object.assign({}, d, { sheets: undefined })),
      wires: data.wires.map((w) => Object.assign({}, w, state.wireEdits[w.id] || {})),
      cables: m.cables,
      openItems: data.openItems,
      layout: { positions, vertices: state.vertices, labels: state.labels },
      checks: state.checks,
      stock: state.stock,
      meter: state.meter
    };
  }

  function diffFields(item, base, fields) {
    const edit = {};
    fields.forEach((k) => {
      if (item[k] !== undefined && item[k] !== base[k]) edit[k] = item[k];
    });
    return edit;
  }

  function stateFromDocument(doc, data) {
    if (!doc || doc.format !== 'iobuilder-wiring' || doc.version !== 2) throw new Error('Unsupported wiring file format');
    const state = emptyState();
    const baseWires = new Map(data.wires.map((w) => [w.id, w]));
    (doc.wires || []).forEach((w) => {
      const base = baseWires.get(w.id);
      if (!base) return;
      const edit = diffFields(w, base, EDITABLE_WIRE);
      if (Object.keys(edit).length) state.wireEdits[w.id] = edit;
    });
    const baseCables = new Map(data.cables.map((c) => [c.id, c]));
    (doc.cables || []).forEach((c) => {
      const base = baseCables.get(c.id);
      if (!base) return;
      const edit = diffFields(c, base, EDITABLE_CABLE);
      if (Object.keys(edit).length) state.cableEdits[c.id] = edit;
    });
    const layout = doc.layout || {};
    state.positions = layout.positions || {};
    state.vertices = layout.vertices || {};
    state.labels = layout.labels || {};
    state.checks = doc.checks || {};
    state.stock = doc.stock || {};
    state.meter = doc.meter || {};
    return state;
  }

  return {
    build,
    emptyState,
    exportDocument,
    stateFromDocument,
    connectionOf,
    checkOf,
    pinOffset,
    fmtNum,
    fmtLen,
    ferruleText,
    wireType,
    COLOR_NAMES,
    WIRE_KINDS,
    DEVICE_GROUPS,
    LOCATIONS,
    STATUSES,
    SECTIONS,
    WIRE_COLORS,
    CHECK_STEPS
  };
})();
