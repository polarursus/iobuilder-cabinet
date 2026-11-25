window.Wiring = window.Wiring || {};

// Purchasing list: rows derived from the drawing (devices, cabinet parts, wire, cables,
// ferrules, markers) plus defaults and user-added rows. Edits are kept per row key.
// Quantities are per unit; the defaults may order several units (units), and a row with
// perOrder counts once for the whole order. Without conductor routes (a placement layout) the
// wire and cable rows are estimates: their quantities come from the defaults, they are not
// orderable and their status reads "estimate".
Wiring.bom = (function () {
  'use strict';

  const M = Wiring.model;
  // Groups in list order: the project's (bomGroups), or these.
  const GROUPS = (Wiring.project || {}).bomGroups || [
    'Devices', 'Terminal blocks and rail', 'Jumpers', 'Fuses', 'Wire', 'Cables',
    'Ferrules and markers', 'Enclosure and mechanics', 'Custom'
  ];
  const CABLE_RESERVE = Wiring.settings.get('purchasing.cableReserve', 1.2);
  const STATUSES = ['to order', 'ordered', 'received', 'in stock'];
  const CURRENCIES = ['HUF', 'EUR', 'USD'];
  const TEXT_FIELDS = ['item', 'spec', 'mfrPart', 'supplier', 'url', 'note', 'unit', 'group', 'stock', 'leadTime', 'source'];
  const NUMBER_FIELDS = ['price', 'pack', 'qty'];
  // Fields whose saved edit can differ from the default; status and the quantity override are
  // the user's own state and are never reset.
  const DEFAULT_FIELDS = ['item', 'spec', 'mfrPart', 'supplier', 'url', 'note', 'price', 'currency', 'pack', 'stock', 'leadTime', 'source'];
  const ESTIMATE = 'estimate';
  // Groups whose quantities need conductor lengths.
  const LENGTH_GROUPS = ['Wire', 'Cables'];
  // Saved exchange rates (HUF per EUR, HUF per USD) that can override Wiring.bomDefaults.
  const RATE_FIELDS = ['rate', 'usdRate'];

  function emptyBom() {
    return { edits: {}, custom: [], rate: null, usdRate: null, nextId: 1 };
  }

  function derivedRows(model, mat) {
    const defaults = Wiring.bomDefaults;
    const rows = [];
    const add = (key, group, item, spec, qty, unit) => rows.push({ key, group, item, spec, autoQty: qty, unit });

    model.devices
      .filter((d) => defaults.devices.includes(d.id))
      .forEach((d) => add(`dev:${d.id}`, 'Devices', `-${d.id} ${d.name}`, d.type, 1, 'pcs'));

    mat.terminals.forEach((t) => add(`part:${t.key}`, 'Terminal blocks and rail', t.name, t.example, t.count, 'pcs'));
    add('rail:ts35', 'Terminal blocks and rail', 'TS 35 × 7.5 rail, perforated', `${M.fmtNum(mat.rail.total)} mm needed`, mat.rail.bars, `× ${M.fmtNum(mat.rail.stock)} mm`);
    mat.ducts.forEach((d) => add(`duct:${d.size}`, 'Terminal blocks and rail', `Wire duct ${d.size} mm with cover`, `${M.fmtNum(d.total)} mm needed`, d.lengths, `× ${M.fmtNum(d.stock)} mm`));

    mat.fuses.forEach((f) => add(`fuse:${f.rating}`, 'Fuses', `Fuse 5 × 20 mm ${f.rating} time-lag`, `${f.refs.join(', ')} + ${f.spare} spare`, f.count + f.spare, 'pcs'));

    // Without routes the lengths are not known: the quantity is the estimate of the defaults.
    const routed = Wiring.settings.hasRoutes();
    const UNROUTED = 'length not known until the conductors are routed';
    mat.wires.forEach((w) => add(
      `wire:${w.key}`, 'Wire', `${w.wireType} ${M.fmtNum(w.mm2)} mm² ${w.color}`,
      routed
        ? `${M.COLOR_NAMES[w.color] || ''}; ${M.fmtNum(Math.round(w.required * 10) / 10)} m incl. 20 %${w.onHand ? `, ${M.fmtNum(w.onHand)} m on hand` : ''}`
        : `${M.COLOR_NAMES[w.color] || ''}; ${UNROUTED}`,
      w.toOrder, 'm'
    ));

    // Cut-to-length cables are bought in whole metres with the order reserve.
    mat.cables.forEach((c) => {
      if (!routed) add(`cable:${c.id}`, 'Cables', `-${c.id} ${c.name}`, c.soldPerMetre ? `${c.spec}; ${UNROUTED}` : c.spec, c.soldPerMetre ? 0 : 1, c.soldPerMetre ? 'm' : 'pcs');
      else if (c.soldPerMetre) add(`cable:${c.id}`, 'Cables', `-${c.id} ${c.name}`, `${c.spec}; ${M.fmtNum(Math.round(c.length * (CABLE_RESERVE * 10)) / 10)} m incl. ${Math.round((CABLE_RESERVE - 1) * 100)} %`, Math.ceil(c.length * CABLE_RESERVE), 'm');
      else add(`cable:${c.id}`, 'Cables', `-${c.id} ${c.name}`, `${c.spec}; ${M.fmtLen(c.length)}`, 1, 'pcs');
    });

    mat.ferrules.forEach((f) => add(
      `ferrule:${f.twin ? 'twin' : 'single'}:${f.size}`, 'Ferrules and markers',
      `Ferrule ${f.twin ? 'twin 2×' : ''}${M.fmtNum(f.size)} mm², ${f.color}`, 'DIN 46228-4, insulated', f.order, 'pcs'
    ));
    (mat.lugs || []).forEach((g) => add(
      `lug:${g.lug}:${g.color}`, 'Ferrules and markers',
      `Ring lug ${g.lug}, ${g.range} mm\u00b2, ${g.color}, insulated`,
      `DIN 46237, tinned copper; ${g.ends.join(', ')}; + ${g.spare} for trial crimps`, g.order, 'pcs'
    ));
    mat.markers.forEach((m, i) => add(`marker:${i}`, 'Ferrules and markers', m.item, '', m.count, 'pcs'));

    add('enclosure', 'Enclosure and mechanics', 'Enclosure', mat.enclosure, 1, 'pcs');

    defaults.extras.forEach((x) => add(`extra:${x.id}`, x.group, x.item, x.spec || '', x.qty, x.unit || 'pcs'));
    return rows;
  }

  function customRows(bomState) {
    return (bomState.custom || []).map((c) => ({
      key: `custom:${c.id}`, group: 'Custom', item: '', spec: '', autoQty: 1, unit: 'pcs', custom: true
    }));
  }

  // A custom row may name its own category (one of GROUPS) and unit; derived rows keep theirs.
  function customPlace(r, merged) {
    if (!r.custom) return { group: r.group, unit: r.unit };
    return {
      group: GROUPS.includes(merged.group) ? merged.group : r.group,
      unit: String(merged.unit || '').trim() || r.unit
    };
  }

  // The saved edit of a row; anything but a plain object (a damaged record) counts as none.
  function editOf(state, key) {
    const e = state.edits ? state.edits[key] : null;
    return e && typeof e === 'object' && !Array.isArray(e) ? e : null;
  }

  function num(v) {
    const n = Number(v);
    return v === '' || v === null || v === undefined || Number.isNaN(n) ? null : n;
  }

  // Prices in an unknown currency count as HUF.
  function rateOf(rates, currency) {
    return rates[currency] || 1;
  }

  // Saved edits of a derived row that differ from its default: [{ field, def }].
  function changedFields(r, defaults, edit) {
    if (r.custom || !edit) return [];
    const def = defaults.rows[r.key] || {};
    const base = { item: r.item, spec: r.spec, currency: 'HUF' };
    return DEFAULT_FIELDS.filter((f) => Object.prototype.hasOwnProperty.call(edit, f)).map((f) => {
      const d = def[f] !== undefined ? def[f] : base[f];
      if (f === 'price' || f === 'pack') return num(edit[f]) === num(d) ? null : { field: f, def: d ?? null };
      if ((f === 'item' || f === 'spec') && (edit[f] === '' || edit[f] === undefined)) return null;
      if (f === 'currency') return (edit[f] || 'HUF') === (d || 'HUF') ? null : { field: f, def: d || 'HUF' };
      return String(edit[f] ?? '') === String(d ?? '') ? null : { field: f, def: d ?? '' };
    }).filter(Boolean);
  }

  // Saved exchange rates whose effective value differs from the default: [{ field, def }].
  // An empty, zero or unreadable saved rate falls back to the default and is no override.
  function changedRates(state, defaults) {
    return RATE_FIELDS
      .filter((f) => (num(state[f]) || defaults[f]) !== defaults[f])
      .map((f) => ({ field: f, def: defaults[f] }));
  }

  function isSafeUrl(url) {
    return /^https?:\/\/\S+$/i.test(String(url || '').trim());
  }

  // Number of units the list is for (the defaults' units, at least 1).
  function unitCount() {
    return Math.max(1, Math.round(num((Wiring.bomDefaults || {}).units) || 1));
  }

  function build(model, mat, bomState) {
    const defaults = Wiring.bomDefaults;
    const state = Object.assign(emptyBom(), bomState || {});
    if (!state.edits || typeof state.edits !== 'object') state.edits = {};
    const rate = num(state.rate) || defaults.rate;
    const usdRate = num(state.usdRate) || defaults.usdRate;
    const rates = { HUF: 1, EUR: rate, USD: usdRate };
    const unitsOrdered = unitCount();
    const routed = Wiring.settings.hasRoutes();
    const rows = derivedRows(model, mat).concat(customRows(state)).map((r) => {
      const edit = editOf(state, r.key);
      const def = defaults.rows[r.key] || {};
      const merged = Object.assign({ status: 'to order', currency: 'HUF' }, def, edit || {});
      const row = Object.assign({}, r, merged, customPlace(r, merged));
      row.item = merged.item !== undefined && merged.item !== '' ? merged.item : r.item;
      row.spec = merged.spec !== undefined && merged.spec !== '' ? merged.spec : r.spec;
      row.estimate = !!merged.estimate || (!routed && !r.custom && LENGTH_GROUPS.includes(r.group));
      if (row.estimate && !(edit && edit.status) && !def.status) row.status = ESTIMATE;
      row.responsibility = String(merged.responsibility || defaults.responsibility || '');
      row.perOrder = !!merged.perOrder;
      row.qtyOverride = num(merged.qty);
      row.qty = row.qtyOverride !== null ? row.qtyOverride : r.autoQty;
      row.qtyAll = row.perOrder ? row.qty : row.qty * unitsOrdered;
      row.price = num(merged.price);
      row.pack = num(merged.pack);
      row.units = row.pack && row.pack > 1 ? Math.ceil(row.qtyAll / row.pack) : row.qtyAll;
      row.lineHuf = row.price === null ? null : row.price * row.units * rateOf(rates, row.currency);
      row.urlOk = isSafeUrl(row.url);
      row.changed = changedFields(r, defaults, edit);
      return row;
    });
    const rateChanges = changedRates(state, defaults);

    const priced = rows.filter((r) => r.lineHuf !== null);
    const net = priced.reduce((a, r) => a + r.lineHuf, 0);
    const toOrder = rows.filter((r) => r.status === 'to order');
    return {
      rows,
      groups: GROUPS.filter((g) => rows.some((r) => r.group === g)),
      rate,
      usdRate,
      rates,
      rateChanges,
      vat: defaults.vat,
      units: unitsOrdered,
      totals: {
        net,
        perUnit: net / unitsOrdered,
        estimateNet: priced.filter((r) => r.estimate).reduce((a, r) => a + r.lineHuf, 0),
        gross: net * (1 + defaults.vat),
        openNet: toOrder.filter((r) => r.lineHuf !== null).reduce((a, r) => a + r.lineHuf, 0),
        unpriced: rows.filter((r) => r.lineHuf === null && r.qty > 0).length,
        toOrder: toOrder.length,
        overrides: rows.filter((r) => r.changed.length).length,
        rateOverrides: rateChanges.length,
        rows: rows.length
      }
    };
  }

  // Applies one edited field to the persisted BOM state; returns the new state.
  function applyEdit(bomState, key, field, value) {
    const state = Object.assign(emptyBom(), bomState || {});
    state.edits = Object.assign({}, state.edits);
    const edit = Object.assign({}, editOf(state, key));
    if (NUMBER_FIELDS.includes(field)) {
      const n = num(value);
      if (n !== null) edit[field] = n;
      else if (field === 'qty') delete edit[field];
      else edit[field] = null;
    } else if (TEXT_FIELDS.includes(field) || field === 'status' || field === 'currency') {
      edit[field] = String(value ?? '');
    } else {
      return state;
    }
    state.edits[key] = edit;
    return state;
  }

  // Drops the saved edits of one row that override its defaults; status and quantity stay.
  function resetEdits(bomState, key) {
    const state = Object.assign(emptyBom(), bomState || {});
    state.edits = Object.assign({}, state.edits);
    const edit = Object.assign({}, editOf(state, key));
    DEFAULT_FIELDS.forEach((f) => delete edit[f]);
    if (Object.keys(edit).length) state.edits[key] = edit;
    else delete state.edits[key];
    return state;
  }

  // Drops every saved edit that overrides a default of a row from the drawing (also of rows the
  // drawing no longer has) and both saved exchange rates; status and quantity stay, and custom
  // rows keep all their fields.
  function resetAllEdits(bomState) {
    const state = Object.assign(emptyBom(), bomState || {});
    if (!state.edits || typeof state.edits !== 'object') state.edits = {};
    let next = state;
    Object.keys(state.edits).filter((k) => !k.startsWith('custom:')).forEach((k) => { next = resetEdits(next, k); });
    RATE_FIELDS.forEach((f) => { next[f] = null; });
    return next;
  }

  // Sets the status of several rows at once.
  function setStatus(bomState, keys, status) {
    let state = Object.assign(emptyBom(), bomState || {});
    if (!STATUSES.includes(status)) return state;
    keys.forEach((k) => { state = applyEdit(state, k, 'status', status); });
    return state;
  }

  // Ids must not collide when two windows add rows between saves.
  function newId() {
    return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  }

  // Adds a custom row with the given fields ({ item, spec, qty, ... } as entered); returns
  // { state, key }.
  function addCustom(bomState, fields) {
    let state = Object.assign(emptyBom(), bomState || {});
    const id = newId();
    const key = `custom:${id}`;
    state.custom = (state.custom || []).concat([{ id }]);
    state.edits = Object.assign({}, state.edits, { [key]: { item: 'New item' } });
    Object.entries(fields || {}).forEach(([f, v]) => { state = applyEdit(state, key, f, v); });
    return { state, key };
  }

  function removeCustom(bomState, key) {
    const state = Object.assign(emptyBom(), bomState || {});
    const id = String(key).replace('custom:', '');
    state.custom = (state.custom || []).filter((c) => String(c.id) !== id);
    state.edits = Object.assign({}, state.edits);
    delete state.edits[key];
    return state;
  }

  return {
    build, applyEdit, resetEdits, resetAllEdits, setStatus, addCustom, removeCustom, emptyBom, rateOf, unitCount,
    GROUPS, STATUSES, CURRENCIES, ESTIMATE
  };
})();
