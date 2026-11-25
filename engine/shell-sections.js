window.Wiring = window.Wiring || {};

// Register of the sections of the single drawing-set page: drawer groups, the URL hash of
// every section, its code in the drawer and the element that holds it. The drawing sheets
// come from sheets.js; all of them share one element and one adapter (section-drawing.js).
Wiring.shellSections = (function () {
  'use strict';

  const GROUPS = [
    { key: 'drawings', title: 'Drawings' },
    { key: 'views', title: 'Schematic and 3D' },
    { key: 'lists', title: 'Lists' },
    { key: 'purchasing', title: 'Purchasing' },
    { key: 'engineering', title: 'Engineering' }
  ];

  const FIXED = [
    { route: 'schematic', group: 'views', code: 'SCH', title: 'Schematic (A4)', el: 'section-schematic', kind: 'schematic' },
    { route: '3d', group: 'views', code: '3D', title: 'Cabinet 3D', el: 'section-3d', kind: '3d' },
    { route: 'board', group: 'views', code: 'PCB', title: 'Boards', el: 'section-board', kind: 'board' },
    { route: 'checklist', group: 'lists', code: 'CHK', title: 'Assembly checklist', el: 'section-checklist', kind: 'table' },
    { route: 'wires', group: 'lists', code: 'WIR', title: 'Wire list', el: 'section-wires', kind: 'table' },
    { route: 'cables', group: 'lists', code: 'CBL', title: 'Cable list', el: 'section-cables', kind: 'table' },
    { route: 'devices', group: 'lists', code: 'DEV', title: 'Device list', el: 'section-devices', kind: 'table' },
    { route: 'material', group: 'purchasing', code: 'MAT', title: 'Material schedule', el: 'section-material', kind: 'table' },
    { route: 'bom', group: 'purchasing', code: 'BOM', title: 'Bill of materials', el: 'section-bom', kind: 'table' },
    { route: 'cabinet', group: 'engineering', code: 'DIM', title: 'Cabinet dimensioning', el: 'section-cabinet', kind: 'table' },
    { route: 'thermal', group: 'engineering', code: 'THM', title: 'Thermal simulation', el: 'section-thermal', kind: 'thermal' },
    { route: 'open', group: 'engineering', code: 'OPN', title: 'Open items', el: 'section-open', kind: 'table' }
  ];

  // Sections that need the enclosure layout, and those that also need the conductor routes; a
  // project without them does not list them, except the bill of materials as a cost estimate
  // (settings hasBom).
  const LAYOUT_ROUTES = new Set(['3d', 'material', 'bom', 'cabinet', 'thermal']);
  const ROUTED_ROUTES = new Set(['material', 'bom', 'thermal']);

  const DEFAULT_ROUTE = 'map';

  function routeOfSheet(id) {
    const s = (Wiring.sheets || []).find((x) => x.id === String(id));
    return s && s.map ? 'map' : `sheet-${id}`;
  }

  function sheetTitle(s) {
    if (s.map) return 'Connection map';
    if (s.kind === 'cabinet') return s.short;
    return s.short;
  }

  let cached = null;

  function list() {
    if (cached) return cached;
    const sheets = (Wiring.sheets || []).map((s) => ({
      route: routeOfSheet(s.id),
      aliases: [`sheet-${s.id}`],
      group: 'drawings',
      code: `/${s.id}`,
      title: sheetTitle(s),
      long: s.title,
      el: 'section-drawing',
      kind: 'drawing',
      sheet: s.id
    }));
    // The Boards section only for a project that lists boards in the registry.
    const boards = ((Wiring.projectLoader && Wiring.projectLoader.entry.boards) || []).length;
    const fixed = FIXED.filter((f) => (Wiring.settings.hasLayout() || !LAYOUT_ROUTES.has(f.route))
      && (Wiring.settings.hasRoutes() || !ROUTED_ROUTES.has(f.route) || (f.route === 'bom' && Wiring.settings.hasBom()))
      && (boards || f.route !== 'board'));
    cached = sheets.concat(fixed.map((f) => Object.assign({ aliases: [] }, f)));
    return cached;
  }

  // Section for a hash (with or without '#'), by route or alias; null when unknown.
  function find(hash) {
    const key = String(hash || '').replace(/^#/, '');
    if (!key) return null;
    return list().find((s) => s.route === key || s.aliases.includes(key)) || null;
  }

  function byRoute(route) {
    return list().find((s) => s.route === route) || null;
  }

  // Drawer badges from the current model and bill of materials: { route: [text, tone, label] }.
  function badges(model, bom) {
    const out = {};
    if (!model) return out;
    const p = model.progress;
    const s = model.stats;
    out.checklist = [`${p.done}/${p.total}`, p.total && p.done === p.total ? 'ok' : '', `${p.done} of ${p.total} connections ticked`];
    out.wires = [String(s.wires), '', `${s.wires} single wires`];
    out.cables = [String(s.cables), '', `${s.cables} cables`];
    out.devices = [String(s.devices), '', `${s.devices} devices`];
    const open = (model.openItems || []).length;
    out.open = [open ? String(open) : '', open ? 'warn' : '', `${open} open items`];
    const unpriced = bom && bom.totals ? bom.totals.unpriced : 0;
    out.bom = [unpriced ? `${unpriced} unpriced` : '', 'warn', `${unpriced} ${unpriced === 1 ? 'row' : 'rows'} without price`];
    return out;
  }

  return { GROUPS, DEFAULT_ROUTE, list, find, byRoute, routeOfSheet, badges };
})();
