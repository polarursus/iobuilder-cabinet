window.Wiring = window.Wiring || {};

// Settings of the flow simulation (CFD) that the lumped thermal model does not have: the grid
// and where the fan and the outlet sit. Saved as overrides in state.thermalCfd = { values };
// every other input comes from the thermal simulation (state.thermal). ctx = { drawn, size }:
// the drawn openings (Wiring.cfdScene.drawnOpenings) and the inside size of the enclosure in
// mm, for the default positions.
Wiring.cfdParams = (function () {
  'use strict';

  const GRIDS = [[20, 'Coarse, 20 mm cells (seconds)'], [10, 'Medium, 10 mm cells (about a minute)'], [7.5, 'Fine, 7.5 mm cells (a few minutes)']];
  const FACES = [['drawn', 'As drawn'], ['xmin', 'Left side wall'], ['xmax', 'Right side wall'], ['ymax', 'Top'], ['ymin', 'Bottom'], ['zmin', 'Back wall'], ['zmax', 'Door']];
  // In-face coordinates of a face: the two axes of its plane and what they measure.
  const PLANE = { x: [1, 2], y: [0, 2], z: [0, 1] };
  const AXIS_TEXT = ['from the left wall', 'above the floor', 'from the back wall'];

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  function planeOf(face) {
    return PLANE[face[0]];
  }

  // Default face and centre of an opening: the drawn one, or the middle of a chosen face.
  function openingDefault(ctx, key, face) {
    const d = ctx.drawn && ctx.drawn[key];
    if (face === 'drawn') return d ? { face: d.face, centre: d.centre.slice() } : null;
    if (d && d.face === face) return { face, centre: d.centre.slice() };
    const pl = planeOf(face);
    return { face, centre: [ctx.size[pl[0]] / 2, ctx.size[pl[1]] / 2] };
  }

  const FIELDS = [
    { key: 'cell', label: 'Grid', type: 'select', def: () => 20, options: GRIDS },
    { key: 'fanFace', label: 'Fan or inlet in the', type: 'select', def: () => 'drawn', options: FACES },
    { key: 'fanA', label: 'Fan centre', unit: 'mm', def: (v, ctx) => coord(ctx, 'fan', v.fanFace, 0), axis: (v, ctx) => axisOf(ctx, 'fan', v.fanFace, 0), show: (v) => v.fanFace !== 'drawn' },
    { key: 'fanB', label: 'Fan centre', unit: 'mm', def: (v, ctx) => coord(ctx, 'fan', v.fanFace, 1), axis: (v, ctx) => axisOf(ctx, 'fan', v.fanFace, 1), show: (v) => v.fanFace !== 'drawn' },
    { key: 'outletFace', label: 'Outlet in the', type: 'select', def: () => 'drawn', options: FACES },
    { key: 'outletA', label: 'Outlet centre', unit: 'mm', def: (v, ctx) => coord(ctx, 'outlet', v.outletFace, 0), axis: (v, ctx) => axisOf(ctx, 'outlet', v.outletFace, 0), show: (v) => v.outletFace !== 'drawn' },
    { key: 'outletB', label: 'Outlet centre', unit: 'mm', def: (v, ctx) => coord(ctx, 'outlet', v.outletFace, 1), axis: (v, ctx) => axisOf(ctx, 'outlet', v.outletFace, 1), show: (v) => v.outletFace !== 'drawn' },
    { key: 'cableHole', label: 'Cable slot in the back wall open to the outside air', type: 'bool', def: () => false }
  ];

  function coord(ctx, key, face, i) {
    const o = openingDefault(ctx, key, face);
    return o ? Math.round(o.centre[i]) : 0;
  }

  // Axis index (0 x, 1 y, 2 z) the coordinate i of an opening measures.
  function axisOf(ctx, key, face, i) {
    const o = openingDefault(ctx, key, face);
    return o ? planeOf(o.face)[i] : i;
  }

  function validValue(f, v) {
    if (f.type === 'select') return f.options.some((o) => o[0] === v);
    if (f.type === 'bool') return typeof v === 'boolean';
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 5000;
  }

  // The saved settings with broken or foreign entries dropped.
  function normalize(saved) {
    const s = isObject(saved) ? saved : {};
    const values = isObject(s.values) ? s.values : {};
    const out = { values: {} };
    FIELDS.forEach((f) => { if (validValue(f, values[f.key])) out.values[f.key] = values[f.key]; });
    return out;
  }

  // Field states in order: value, default, whether it is overridden and applies.
  function fieldStates(saved, ctx) {
    const s = normalize(saved);
    const v = {};
    return FIELDS.map((f) => {
      const def = f.def(v, ctx);
      const has = Object.prototype.hasOwnProperty.call(s.values, f.key);
      v[f.key] = has ? s.values[f.key] : def;
      return { field: f, value: v[f.key], def, overridden: has && s.values[f.key] !== def, values: v };
    }).map((st) => Object.assign(st, { shown: !st.field.show || st.field.show(v), axis: st.field.axis ? st.field.axis(v, ctx) : null }));
  }

  function values(saved, ctx) {
    const v = {};
    fieldStates(saved, ctx).forEach((st) => { v[st.field.key] = st.value; });
    return v;
  }

  // Overrides that equal their default are dropped, so a value typed back leaves no trace.
  function compact(saved, ctx) {
    const out = { values: {} };
    fieldStates(saved, ctx).forEach((st) => { if (st.overridden) out.values[st.field.key] = st.value; });
    return out;
  }

  // Settings for the CFD scene: grid in mm and the openings as { face, centre } (null = drawn).
  function resolve(saved, ctx) {
    const v = values(saved, ctx);
    const at = (face, a, b) => {
      if (face === 'drawn') return null;
      const pl = planeOf(face);
      const clamp = (x, axis) => Math.max(0, Math.min(ctx.size[axis], x));
      return { face, centre: [clamp(a, pl[0]), clamp(b, pl[1])] };
    };
    return { cell: v.cell, fanAt: at(v.fanFace, v.fanA, v.fanB), outletAt: at(v.outletFace, v.outletA, v.outletB), cableHole: v.cableHole, values: v };
  }

  return { FIELDS, GRIDS, FACES, AXIS_TEXT, normalize, fieldStates, values, compact, resolve };
})();
