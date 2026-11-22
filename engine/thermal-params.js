window.Wiring = window.Wiring || {};

// Inputs of the thermal simulation: the editable fields with their defaults, the presets
// behind the material, colour, door and installation choices, the heat sources and the
// temperature ratings of the devices inside. resolve(saved, cab, calc) turns the saved
// overrides (state.thermal) into one configuration for Wiring.thermalModel; a field without
// an override takes its default, which may follow from other fields (k from the material).
Wiring.thermalParams = (function () {
  'use strict';

  // k: heat transfer coefficient of the enclosure for IEC/TR 60890 (W/m2K); rho, cp and wall
  // thickness give the heat capacity of the walls.
  const MATERIALS = {
    plastic: { label: 'Plastic: ABS body, polycarbonate door', k: 3.5, wallMm: 3, rho: 1050, cp: 1400 },
    grp: { label: 'Glass-fibre reinforced polyester', k: 3.5, wallMm: 3, rho: 1800, cp: 1200 },
    steel: { label: 'Sheet steel, painted', k: 5.5, wallMm: 1.5, rho: 7850, cp: 460 },
    stainless: { label: 'Stainless steel', k: 4.5, wallMm: 1.5, rho: 7900, cp: 500 },
    aluminium: { label: 'Aluminium', k: 12, wallMm: 2, rho: 2700, cp: 900 },
    'aluminium-dw': { label: 'Aluminium, double-walled', k: 4.5, wallMm: 3, rho: 2700, cp: 900 }
  };

  // Solar absorptance and long-wave emissivity of the outer surface (typical values).
  const COLOURS = {
    'light-grey': { label: 'Light grey (RAL 7035)', alpha: 0.45, eps: 0.9 },
    white: { label: 'White (RAL 9010, 9016)', alpha: 0.25, eps: 0.9 },
    'dark-grey': { label: 'Dark grey (RAL 7016)', alpha: 0.85, eps: 0.9 },
    black: { label: 'Black', alpha: 0.95, eps: 0.9 },
    aluminium: { label: 'Bare aluminium', alpha: 0.2, eps: 0.1 },
    stainless: { label: 'Brushed stainless steel', alpha: 0.45, eps: 0.25 }
  };

  // tau: share of the sunlight on the door that reaches the inside.
  const DOORS = {
    clear: { label: 'Transparent polycarbonate window', tau: 0.75, alpha: 0.1, eps: 0.9 },
    tinted: { label: 'Window with a solar control film', tau: 0.3, alpha: 0.45, eps: 0.9 },
    opaque: { label: 'Opaque, like the body', tau: 0, alpha: null, eps: null }
  };

  // IEC/TR 60890 installation types; 'side' is the neighbour side of the end-of-row types.
  const INSTALLS = {
    free: { label: '1 Single, free-standing', back: 'exposed', sides: 'exposed', top: 'exposed' },
    wall: { label: '2 Single, wall-mounted', back: 'covered', sides: 'exposed', top: 'exposed' },
    'end-free': { label: '3 End of a row, free-standing', back: 'exposed', sides: 'one', top: 'exposed' },
    'end-wall': { label: '4 End of a row, wall-mounted', back: 'covered', sides: 'one', top: 'exposed' },
    'mid-free': { label: '5 Inside a row, free-standing', back: 'exposed', sides: 'adjacent', top: 'exposed' },
    'mid-wall': { label: '6 Inside a row, wall-mounted', back: 'covered', sides: 'adjacent', top: 'exposed' },
    'mid-wall-roof': { label: '7 Inside a row, wall-mounted, roof covered', back: 'covered', sides: 'adjacent', top: 'covered' }
  };

  const AIR_MODES = {
    fans: 'Fans blowing in',
    vents: 'Natural ventilation through openings',
    sealed: 'Sealed, no openings'
  };

  // Temperature distribution factor c = top rise / mid-height rise when no value is entered.
  const C_AUTO = { sealed: 1.3, vents: 1.5, fans: 1.15 };


  // Project inputs (the project's thermal.js): the default site, the scenario buttons, the heat
  // sources, the supplies whose loss stays inside and the temperature ratings of the devices.
  const P = Wiring.projectThermal || {};
  const SITE = P.site || { name: 'no site set', lat: 0, lon: 0 };
  const PRESETS = P.presets || [];
  const SOURCES = P.sources || [];
  const SUPPLIES = P.supplies || [];
  const RATINGS = P.ratings || [];
  const DEFAULTS = P.defaults || {};
  const FAN_SUPPLY = P.fanSupply || null;

  const pick = (table, key, fallback) => table[key] || table[fallback];
  const options = (table) => Object.keys(table).map((k) => [k, table[k].label || table[k]]);
  const daily = (v) => v.ambientMode === 'daily';
  const outdoor = (v) => v.placement === 'outdoor';
  const fans = (v) => v.airMode === 'fans';
  const openings = (v) => v.airMode !== 'sealed';

  // type: 'num' (empty field = default), 'select', 'bool'. show(values) hides a field that does
  // not apply; a hidden field keeps its saved value.
  const FIELDS = [
    { key: 'placement', group: 'air', label: 'Placement', type: 'select', def: 'indoor', options: [['indoor', 'Indoors: room air, no sun'], ['outdoor', 'Outdoors: sun, sky and wind']] },
    { key: 'ambientMode', group: 'air', label: 'Air temperature', type: 'select', def: 'steady', options: [['steady', 'Constant'], ['daily', 'Daily cycle, minimum to maximum']] },
    { key: 'tSteady', group: 'air', label: 'Air around the enclosure', unit: '°C', def: 25, min: -50, max: 70, show: (v) => !daily(v) },
    { key: 'tMin', group: 'air', label: 'Daily minimum', unit: '°C', def: 20, min: -50, max: 70, show: daily },
    { key: 'tMax', group: 'air', label: 'Daily maximum', unit: '°C', def: 35, min: -50, max: 70, show: daily },
    { key: 'tPeakHour', group: 'air', label: 'Warmest hour', unit: 'h', def: 15, min: 0, max: 24, show: daily },
    { key: 'wind', group: 'air', label: 'Air speed at the enclosure', unit: 'm/s', def: 0, min: 0, max: 40, hint: '0 = still air, natural convection only' },

    { key: 'sunMode', group: 'sun', label: 'Sunshine', type: 'select', def: 'clear', options: [['clear', 'Clear-sky model'], ['fixed', 'Fixed irradiance'], ['off', 'No sun (overcast or in shade)']], show: outdoor },
    { key: 'lat', group: 'sun', label: 'Latitude', unit: '° N', def: SITE.lat, min: -90, max: 90, show: outdoor },
    { key: 'lon', group: 'sun', label: 'Longitude', unit: '° E', def: SITE.lon, min: -180, max: 180, show: outdoor },
    { key: 'month', group: 'sun', label: 'Month', unit: '1-12', def: 7, min: 1, max: 12, step: 1, show: outdoor },
    { key: 'day', group: 'sun', label: 'Day', unit: '1-31', def: 21, min: 1, max: 31, step: 1, show: outdoor },
    { key: 'utcOffset', group: 'sun', label: 'Clock time zone', unit: 'h from UTC', def: (v) => (v.month >= 4 && v.month <= 10 ? 2 : 1), min: -12, max: 14, show: outdoor },
    { key: 'sunStrength', group: 'sun', label: 'Sun strength', unit: '% of clear sky', def: 100, min: 0, max: 120, show: (v) => outdoor(v) && v.sunMode === 'clear' },
    { key: 'dni', group: 'sun', label: 'Direct normal irradiance', unit: 'W/m²', def: 800, min: 0, max: 1200, show: (v) => outdoor(v) && v.sunMode === 'fixed' },
    { key: 'dhi', group: 'sun', label: 'Diffuse irradiance', unit: 'W/m²', def: 120, min: 0, max: 800, show: (v) => outdoor(v) && v.sunMode === 'fixed' },
    { key: 'albedo', group: 'sun', label: 'Ground reflectance', unit: '0-1', def: 0.2, min: 0, max: 1, show: outdoor },
    { key: 'groundRise', group: 'sun', label: 'Ground warmer than the air in full sun', unit: 'K', def: 0, min: 0, max: 40, show: outdoor },

    { key: 'encW', group: 'enclosure', label: 'Width', unit: 'mm', def: (v, cab) => cab.enclosure.w, min: 50, max: 3000 },
    { key: 'encH', group: 'enclosure', label: 'Height', unit: 'mm', def: (v, cab) => cab.enclosure.h, min: 50, max: 3000 },
    { key: 'encD', group: 'enclosure', label: 'Depth', unit: 'mm', def: (v, cab) => cab.enclosure.d, min: 50, max: 2000 },
    { key: 'material', group: 'enclosure', label: 'Material', type: 'select', def: (v, cab) => (cab.enclosure.material === 'plastic' ? 'plastic' : 'steel'), options: options(MATERIALS) },
    { key: 'k', group: 'enclosure', label: 'Heat transfer coefficient k', unit: 'W/m²K', def: (v) => pick(MATERIALS, v.material, 'plastic').k, min: 0.5, max: 30 },
    { key: 'wallMm', group: 'enclosure', label: 'Wall thickness', unit: 'mm', def: (v) => pick(MATERIALS, v.material, 'plastic').wallMm, min: 0.5, max: 20 },
    { key: 'colour', group: 'enclosure', label: 'Colour', type: 'select', def: 'light-grey', options: options(COLOURS) },
    { key: 'alpha', group: 'enclosure', label: 'Solar absorptance', unit: '0-1', def: (v) => pick(COLOURS, v.colour, 'light-grey').alpha, min: 0, max: 1, show: outdoor },
    { key: 'eps', group: 'enclosure', label: 'Emissivity', unit: '0-1', def: (v) => pick(COLOURS, v.colour, 'light-grey').eps, min: 0.02, max: 1 },
    { key: 'door', group: 'enclosure', label: 'Door', type: 'select', def: (v, cab) => (/transparent/i.test(cab.enclosure.part || '') ? 'clear' : 'opaque'), options: options(DOORS) },
    { key: 'doorTau', group: 'enclosure', label: 'Sunlight through the door', unit: '0-1', def: (v) => pick(DOORS, v.door, 'opaque').tau, min: 0, max: 1, show: (v) => outdoor(v) && v.door !== 'opaque' },
    { key: 'install', group: 'enclosure', label: 'Installation (IEC/TR 60890)', type: 'select', def: (v, cab) => (cab.enclosure.mounting === 'wall' ? 'wall' : 'free'), options: options(INSTALLS) },
    { key: 'adjacentSide', group: 'enclosure', label: 'Neighbour on the', type: 'select', def: 'right', options: [['left', 'left side'], ['right', 'right side']], show: (v) => INSTALLS[v.install] && INSTALLS[v.install].sides === 'one' },
    { key: 'adjacentRise', group: 'enclosure', label: 'Wall or neighbour warmer than the air', unit: 'K', def: 0, min: -20, max: 40, show: (v) => v.install !== 'free' },
    { key: 'azimuth', group: 'enclosure', label: 'Door faces', unit: '° from north', def: 180, min: 0, max: 360, show: outdoor, hint: '90 east, 180 south, 270 west' },
    { key: 'shadeDoor', group: 'shade', label: 'Door', type: 'bool', def: false, show: outdoor },
    { key: 'shadeLeft', group: 'shade', label: 'Left side', type: 'bool', def: false, show: outdoor },
    { key: 'shadeRight', group: 'shade', label: 'Right side', type: 'bool', def: false, show: outdoor },
    { key: 'shadeTop', group: 'shade', label: 'Top', type: 'bool', def: false, show: outdoor },
    { key: 'shadeBack', group: 'shade', label: 'Back', type: 'bool', def: false, show: outdoor },

    { key: 'airMode', group: 'airflow', label: 'Ventilation', type: 'select', def: (v, cab) => ((cab.walls || []).some((w) => Wiring.settings.wallRole(w.ref) === 'fan') ? 'fans' : 'sealed'), options: options(AIR_MODES) },
    { key: 'fanCount', group: 'airflow', label: 'Number of fans', unit: 'pcs', def: 1, min: 0, max: 20, step: 1, show: fans },
    { key: 'fanFlow', group: 'airflow', label: 'Fan airflow, free-blowing', unit: 'm³/h', def: DEFAULTS.fanFlow, min: 0, max: 5000, show: fans },
    { key: 'fanPmax', group: 'airflow', label: 'Fan maximum static pressure', unit: 'Pa', def: DEFAULTS.fanPmax, min: 0, max: 2000, show: fans, hint: '0 = the free-blowing airflow, whatever the openings' },
    { key: 'fanW', group: 'airflow', label: 'Fan power', unit: 'W', def: DEFAULTS.fanW, min: 0, max: 200, show: fans },
    { key: 'filter', group: 'airflow', label: 'Filter: airflow left', unit: '%', def: 100, min: 5, max: 100, show: fans, hint: '100 = no filter mat' },
    { key: 'thermostat', group: 'airflow', label: 'Fan thermostat', unit: '°C', def: null, min: -40, max: 80, show: fans, hint: 'empty = always on; otherwise the fan runs as much as it takes to hold the air here' },
    { key: 'outletCm2', group: 'airflow', label: 'Outlet open area', unit: 'cm²', def: 55, min: 0, max: 5000, show: openings },
    { key: 'inletCm2', group: 'airflow', label: 'Inlet open area for natural draught', unit: 'cm²', def: (v) => (v.airMode === 'fans' ? 30 : 55), min: 0, max: 5000, show: openings, hint: 'with fans: the stopped fan in its hole' },
    { key: 'cd', group: 'airflow', label: 'Discharge coefficient of the openings', unit: '0-1', def: 0.61, min: 0.1, max: 1, show: openings },
    { key: 'ventHeight', group: 'airflow', label: 'Height from inlet to outlet', unit: 'mm', def: (v, cab) => Wiring.thermalScene.ventHeight(cab), min: 0, max: 3000, show: openings },
    { key: 'windCp', group: 'airflow', label: 'Wind pressure difference across the openings', unit: 'ΔCp', def: 0, min: 0, max: 1.5, show: (v) => openings(v) && v.wind > 0, hint: '0 = ignore wind-driven airflow' },
    { key: 'circulation', group: 'airflow', label: 'Internal circulation fan', unit: 'm³/h', def: 0, min: 0, max: 5000 },
    { key: 'coolingW', group: 'airflow', label: 'Active cooling, continuous', unit: 'W', def: 0, min: 0, max: 5000 },
    { key: 'limit', group: 'airflow', label: 'Keep the air at the top at or below', unit: '°C', def: DEFAULTS.limit, min: -20, max: 100 },

    { key: 'evalHour', group: 'model', label: 'Steady state at', unit: 'h', def: null, min: 0, max: 23.99, hint: 'empty = the hottest hour of the day' },
    { key: 'cFactor', group: 'model', label: 'Temperature distribution factor c', unit: 'top / mid', def: null, min: 1, max: 2.5, hint: 'empty: sealed 1.3, vents 1.5, fans 1.15' },
    { key: 'contentsKJ', group: 'model', label: 'Heat capacity of plate and devices', unit: 'kJ/K', def: 5, min: 0.1, max: 500 }
  ];

  const GROUPS = [
    { key: 'air', title: 'Surrounding air' },
    { key: 'sun', title: 'Sun and sky', note: () => `Default site ${SITE.name} (${SITE.lat} N, ${SITE.lon} E); clock time in summer time from April to October.` },
    { key: 'enclosure', title: 'Enclosure' },
    { key: 'shade', title: 'Faces shaded from direct sun' },
    { key: 'airflow', title: 'Airflow and cooling' },
    { key: 'model', title: 'Model' }
  ];





  function validNumber(field, v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return false;
    if (field.min !== undefined && v < field.min) return false;
    if (field.max !== undefined && v > field.max) return false;
    return true;
  }

  function validValue(field, v) {
    if (field.type === 'select') return field.options.some((o) => o[0] === v);
    if (field.type === 'bool') return typeof v === 'boolean';
    return validNumber(field, v);
  }

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  // The saved thermal settings with every bucket present; foreign or broken entries dropped.
  function normalize(saved) {
    const s = isObject(saved) ? saved : {};
    const values = isObject(s.values) ? s.values : {};
    const sources = isObject(s.sources) ? s.sources : {};
    const out = { values: {}, sources: {} };
    FIELDS.forEach((f) => { if (validValue(f, values[f.key])) out.values[f.key] = values[f.key]; });
    SOURCES.forEach((src) => {
      const e = sources[src.id];
      if (!isObject(e)) return;
      const keep = {};
      ['full', 'idle'].forEach((k) => { if (typeof e[k] === 'number' && e[k] >= 0 && e[k] < 1e5) keep[k] = e[k]; });
      if (typeof e.load === 'number' && e.load >= 0 && e.load <= 1.5) keep.load = e.load;
      if (Object.keys(keep).length) out.sources[src.id] = keep;
    });
    return out;
  }

  // Field values: saved overrides on top of the defaults, in field order.
  function values(saved, cab) {
    const s = normalize(saved);
    const v = {};
    FIELDS.forEach((f) => {
      const def = typeof f.def === 'function' ? f.def(v, cab) : f.def;
      v[f.key] = Object.prototype.hasOwnProperty.call(s.values, f.key) ? s.values[f.key] : def;
    });
    return v;
  }

  // Drops overrides that equal the default they would replace, so a preset or a value typed
  // back to its default leaves no trace in the saved data.
  function compact(saved, cab) {
    const s = normalize(saved);
    const v = {};
    const out = { values: {}, sources: {} };
    FIELDS.forEach((f) => {
      const def = typeof f.def === 'function' ? f.def(v, cab) : f.def;
      const has = Object.prototype.hasOwnProperty.call(s.values, f.key);
      v[f.key] = has ? s.values[f.key] : def;
      if (has && s.values[f.key] !== def) out.values[f.key] = s.values[f.key];
    });
    SOURCES.forEach((src) => {
      const e = s.sources[src.id];
      if (!e) return;
      const keep = {};
      Object.keys(e).forEach((k) => { if (e[k] !== src[k]) keep[k] = e[k]; });
      if (Object.keys(keep).length) out.sources[src.id] = keep;
    });
    return out;
  }

  // Every field with its value, the default it would have and whether it is overridden.
  function fieldStates(saved, cab) {
    const s = normalize(saved);
    const v = {};
    return FIELDS.map((f) => {
      const def = typeof f.def === 'function' ? f.def(v, cab) : f.def;
      const overridden = Object.prototype.hasOwnProperty.call(s.values, f.key);
      v[f.key] = overridden ? s.values[f.key] : def;
      return { field: f, value: v[f.key], def, overridden };
    });
  }

  function defaultOf(key, partial, cab) {
    const f = FIELDS.find((x) => x.key === key);
    if (!f) return undefined;
    return typeof f.def === 'function' ? f.def(partial, cab) : f.def;
  }

  function sourcesOf(saved) {
    const s = normalize(saved);
    return SOURCES.map((src) => {
      const e = s.sources[src.id] || {};
      const full = e.full !== undefined ? e.full : src.full;
      const idle = e.idle !== undefined ? e.idle : src.idle;
      const load = e.load !== undefined ? e.load : src.load;
      return Object.assign({}, src, { full, idle, load, w: idle + (full - idle) * load, edited: Object.keys(e) });
    });
  }

  // Supply loss from the output it delivers; fanW joins the 24 V output while the fans run.
  function supplyLosses(sources, fanW) {
    return SUPPLIES.map((sup) => {
      const out = sources.filter((s) => s.supply === sup.ref).reduce((a, s) => a + s.w, 0) + (sup.ref === FAN_SUPPLY ? fanW : 0);
      return Object.assign({}, sup, { out, load: out / sup.rated, w: sup.noLoad + out * (1 / sup.eff - 1) });
    });
  }

  function heatOf(saved, fanW) {
    const sources = sourcesOf(saved);
    const supplies = supplyLosses(sources, fanW);
    const inside = sources.filter((s) => s.where === 'inside').reduce((a, s) => a + s.w, 0) + supplies.reduce((a, s) => a + s.w, 0);
    return { sources, supplies, inside };
  }

  // Full configuration for the model; lengths in metres, flows in m3/s.
  function resolve(saved, cab, calc) {
    const v = values(saved, cab);
    const mat = pick(MATERIALS, v.material, 'plastic');
    const colour = { alpha: v.alpha, eps: v.eps };
    const doorPreset = pick(DOORS, v.door, 'opaque');
    const door = v.door === 'opaque'
      ? { tau: 0, alpha: colour.alpha, eps: colour.eps }
      : { tau: v.doorTau, alpha: doorPreset.alpha, eps: doorPreset.eps };
    const fansOn = v.airMode === 'fans' && v.fanCount > 0;
    const fanW = fansOn ? v.fanCount * v.fanW : 0;
    const heat = heatOf(saved, fanW);
    const placed = Wiring.thermalScene.boxes(cab, calc);
    const H = v.encH;
    const ratings = RATINGS.filter((r) => placed[r.ref]).map((r) => {
      const b = placed[r.ref];
      const loadSrc = r.loadOf ? heat.sources.find((s) => s.id === r.loadOf) : null;
      const loadSup = r.loadOf ? heat.supplies.find((s) => s.ref === r.loadOf) : null;
      const load = loadSup ? loadSup.load : loadSrc ? loadSrc.load : null;
      return Object.assign({}, r, { z: Math.min(1, Math.max(0, 1 - (b.y + b.h / 2) / H)), box: b, load });
    });
    const doy = Wiring.thermalSun.dayOfYear(v.month, v.day);
    return {
      values: v,
      outdoor: v.placement === 'outdoor',
      ambient: { mode: v.ambientMode, steady: v.tSteady, min: Math.min(v.tMin, v.tMax), max: Math.max(v.tMin, v.tMax), peakHour: v.tPeakHour },
      wind: v.wind,
      site: { lat: v.lat, lon: v.lon, utcOffset: v.utcOffset, month: v.month, doy },
      sun: { mode: v.sunMode, strength: v.sunStrength / 100, dni: v.dni, dhi: v.dhi, albedo: v.albedo, groundRise: v.groundRise },
      enc: {
        w: v.encW / 1000, h: v.encH / 1000, d: v.encD / 1000,
        k: v.k, alpha: colour.alpha, eps: colour.eps, door,
        wallJ: mat.rho * mat.cp * v.wallMm / 1000,
        install: INSTALLS[v.install] ? v.install : 'wall', adjacentSide: v.adjacentSide, adjacentRise: v.adjacentRise,
        azimuth: v.azimuth,
        shaded: { door: v.shadeDoor, left: v.shadeLeft, right: v.shadeRight, top: v.shadeTop, back: v.shadeBack }
      },
      air: {
        mode: v.airMode, fanCount: v.airMode === 'fans' ? v.fanCount : 0, fanFlow: v.fanFlow / 3600, fanPmax: v.fanPmax,
        fanW: v.fanW, filter: v.filter / 100, thermostat: v.thermostat,
        outlet: v.outletCm2 / 1e4, inlet: v.inletCm2 / 1e4, cd: v.cd, ventHeight: v.ventHeight / 1000, windCp: v.windCp,
        circulation: v.circulation / 3600, coolingW: v.coolingW, limit: v.limit
      },
      model: { evalHour: v.evalHour, c: v.cFactor || C_AUTO[v.airMode] || 1.3, cAuto: !v.cFactor, contentsJ: v.contentsKJ * 1000, contentsArea: Wiring.thermalScene.contentsArea(cab, calc) },
      heat,
      fanHeat: fanW,
      ratings,
      boxes: placed
    };
  }

  return {
    FIELDS, GROUPS, PRESETS, SOURCES, SUPPLIES, RATINGS, MATERIALS, COLOURS, DOORS, INSTALLS, SITE,
    normalize, compact, values, fieldStates, defaultOf, resolve, heatOf, sourcesOf
  };
})();
