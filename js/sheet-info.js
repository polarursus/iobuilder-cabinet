window.Wiring = window.Wiring || {};

// Contents of the detail card on the drawing sheets: a device, a terminal block of the
// connection map or the cabinet sheet, a wire, cable core or cable, from the built model (so
// wire-list edits show) and the cabinet layout. Each describe* returns
// { kicker, chip, title, rows: [[label, value]], pins: [{ pin, ends: [end], hot }], more, hint }
// where an end is { tag, color, far } and chip is a wire colour or device group key.
Wiring.sheetInfo = (function () {
  'use strict';

  const MAX_PINS = 16;
  const WIRE_KINDS = {
    wire: ['Wire', 'Wire'],
    core: ['Core', 'Cable core'],
    bundle: ['Cable', 'Factory or bundled cable'],
    'bundle core': ['Core', 'Core of a factory cable'],
    extra: ['Bridge wire', 'Bridge wire (purchasing list extra)']
  };
  const CLAMPS = { 2: ['top', 'bottom'], 4: ['top outer', 'top inner', 'bottom inner', 'bottom outer'] };

  const M = () => Wiring.model;
  const devOf = (ref) => String(ref || '').split('.')[0];
  const pinPart = (ref) => String(ref || '').slice(String(ref || '').indexOf('.') + 1);

  let cache = null;

  function farName(model, ref) {
    if (!ref) return '';
    const p = model.pins.get(ref);
    if (!p) return String(ref).includes('.') ? `-${devOf(ref)}:${pinPart(ref)}` : `-${ref}`;
    return `-${p.devId}:${p.term || p.label || p.id}`;
  }

  // Conductor ends per pin ('DEV.PIN'): every model link at both ends and the cores of factory
  // cables that land on a terminal of their own.
  function endsByPin(model) {
    if (cache && cache.model === model) return cache.ends;
    const ends = new Map();
    const push = (at, end) => {
      if (!at) return;
      if (!ends.has(at)) ends.set(at, []);
      ends.get(at).push(end);
    };
    model.links.forEach((l) => {
      push(l.from, { tag: l.tag, color: l.color, far: l.to, linkId: l.id, type: l.type });
      push(l.to, { tag: l.tag, color: l.color, far: l.from, linkId: l.id, type: l.type });
    });
    model.cables.forEach((c) => {
      if (c.mode === 'cores' || !Array.isArray(c.cores)) return;
      c.cores.forEach((k) => {
        if (!k.to) return;
        const far = devOf(c.from) === devOf(k.to) ? c.to : c.from;
        push(k.to, { tag: `${c.id}/${k.core}`, color: 'CORE', far, linkId: c.id, type: 'bundle core' });
      });
    });
    cache = { model, ends };
    return ends;
  }

  function endRows(model, ends) {
    return ends.map((e) => ({ tag: e.tag, color: e.color, far: farName(model, e.far) }));
  }

  // Where a device sits, from the cabinet layout; devices it does not place keep their
  // location class from data.js.
  function locationOf(model, ref) {
    const cab = Wiring.cabinet || {};
    const rails = (cab.rails || []).filter((r) => (r.items || []).some((i) => i.ref === ref)).map((r) => r.id);
    if (rails.length) return `${rails.length > 1 ? 'rails' : 'rail'} ${rails.join(', ')}`;
    if ((cab.free || []).some((f) => f.ref === ref)) return 'mounting plate';
    const wall = (cab.walls || []).find((w) => w.ref === ref);
    if (wall) {
      if (wall.wall === 'top') return 'enclosure top';
      if (wall.wall === 'back') return 'back wall';
      return `${wall.wall} side wall${wall.inside ? ', inner face' : ''}`;
    }
    if ((cab.top || []).some((t) => t.ref === ref)) return 'on the enclosure top';
    if ((cab.door || []).some((d) => d.ref === ref)) return 'on the door';
    if ((cab.outside || []).some((o) => o.ref === ref)) return 'outside, beside the enclosure';
    const dev = model.devices.find((d) => d.id === ref);
    const loc = M().LOCATIONS.find((l) => l.key === (dev && dev.location));
    return loc ? loc.title : '';
  }

  function groupTitle(key) {
    const g = M().DEVICE_GROUPS.find((x) => x.key === key);
    return g ? g.title : '';
  }

  function rowsOf(list) {
    return list.filter(([, v]) => v !== undefined && v !== null && v !== '');
  }

  // A device with the conductors on its pins; pins used on the given sheet and the pointed pin
  // come first when the list is too long.
  function describeDevice(model, ref, opts) {
    const o = opts || {};
    const dev = model.devices.find((d) => d.id === ref);
    if (!dev) return { kicker: '', title: `-${ref}`, rows: [], pins: [] };
    const ends = endsByPin(model);
    const used = o.sheet && o.sheet.usedPins ? o.sheet.usedPins : null;
    let pins = dev.pins
      .map((p, i) => ({ i, p, list: ends.get(`${dev.id}.${p.id}`) || [] }))
      .filter((x) => x.list.length);
    const rank = (x) => (x.p.id === o.pin ? 0 : used && used.has(`${dev.id}.${x.p.id}`) ? 1 : 2);
    let more = 0;
    if (pins.length > MAX_PINS) {
      const keep = new Set(pins.slice().sort((a, b) => rank(a) - rank(b) || a.i - b.i).slice(0, MAX_PINS));
      more = pins.length - keep.size;
      pins = pins.filter((x) => keep.has(x));
    }
    const sheets = (dev.sheets || []).map((id) => `/${id}`).join(' ');
    return {
      kicker: groupTitle(dev.group),
      chip: `g-${dev.group}`,
      title: `-${dev.id} ${dev.name}`,
      rows: rowsOf([
        ['Type', dev.type],
        ['Part', dev.part && dev.part !== dev.type ? dev.part : ''],
        ['Location', locationOf(model, dev.id)],
        ['State', dev.state],
        ['Sheets', sheets]
      ]),
      pins: pins.map((x) => ({ pin: x.p.term || x.p.label || x.p.id, ends: endRows(model, x.list), hot: x.p.id === o.pin })),
      more
    };
  }

  function extraText(id) {
    const x = (((Wiring.bomDefaults || {}).extras) || []).find((e) => e.id === id);
    return x ? x.item : id;
  }

  // One terminal block on a rail (cabinet.js rail item): its clamps from the top down.
  function describeTerminal(model, item, railId) {
    const cab = Wiring.cabinet || {};
    const part = (cab.parts || {})[item.part] || {};
    const dev = item.ref ? model.devices.find((d) => d.id === item.ref) : null;
    const ends = endsByPin(model);
    const clamps = item.clamps || [];
    const names = CLAMPS[clamps.length] || [];
    const pins = clamps.map((entry, k) => {
      const at = names[k] || `clamp ${k + 1}`;
      if (!entry) return { pin: `${at}: free`, ends: [] };
      if (entry.startsWith('extra:')) return { pin: at, ends: [{ tag: 'bridge', color: 'CORE', far: extraText(entry.slice(6)) }] };
      const pin = dev && dev.pins.find((p) => p.id === entry);
      return { pin: `${at}: ${pin ? pin.term || pin.label || pin.id : entry}`, ends: endRows(model, ends.get(`${item.ref}.${entry}`) || []) };
    });
    return {
      kicker: dev ? groupTitle(dev.group) : 'Rail accessory',
      chip: 'g-terminal',
      title: item.ref ? `-${item.ref} ${item.term || part.name || ''}`.trim() : part.name || item.part,
      rows: rowsOf([
        ['Block', part.name],
        ['Part', part.example],
        ['Belongs to', dev ? `-${dev.id} ${dev.name}` : ''],
        ['Location', railId ? `rail ${railId}` : '']
      ]),
      pins: pins.filter((p) => p.ends.length || clamps.length <= 4),
      more: 0
    };
  }

  // A map route without a model link (bridge wires) names only the devices at its ends.
  function endName(model, ref, route, i) {
    if (ref) return farName(model, ref);
    const dev = route && route.devices ? route.devices[i] : '';
    return dev ? `-${dev}` : '';
  }

  function describeLink(model, link, route) {
    const names = M().COLOR_NAMES;
    const type = route && !link ? route.type : link.type;
    const [noun, kicker] = WIRE_KINDS[type] || WIRE_KINDS.wire;
    const src = link || route;
    const cable = link && link.cable && type !== 'bundle' ? `-${link.cable.id} ${link.cable.name || ''}`.trim() : '';
    const sheath = type === 'bundle';
    const length = Number(src.length) > 0 ? M().fmtLen(src.length) : '';
    return {
      kicker,
      chip: src.color,
      wire: true,
      title: `${noun} ${src.tag}`,
      rows: rowsOf([
        ['From', link ? link.fromName : endName(model, src.from, route, 0)],
        ['To', link ? link.toName : endName(model, src.to, route, 1)],
        [sheath ? 'Name' : 'Function', src.fn],
        ['Size', link ? link.section : Number(src.mm2) > 0 ? `${M().fmtNum(src.mm2)} mm²` : ''],
        ['Type', sheath && link && link.cable ? link.cable.spec : link ? link.wireType : ''],
        ['Colour', sheath ? '' : names[src.color] || src.color],
        ['Length', length],
        ['Cable', cable],
        ['Status', link ? link.status : ''],
        ['Note', link ? link.note : '']
      ]),
      pins: [],
      more: 0
    };
  }

  return { describeDevice, describeTerminal, describeLink, locationOf, endsByPin, farName };
})();
