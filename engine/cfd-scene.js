globalThis.Wiring = globalThis.Wiring || {};

// Builds a CFD scene from the cabinet: the boxes of the 3D layout (Wiring.cabinet3d.layout)
// become solids, the devices that give off heat become sources, the fan and the outlet in the
// side walls become openings and the mounting plate a conducting sheet. Heat per reference
// comes from the caller.
Wiring.cfdScene = (function () {
  'use strict';

  // wetted area over the box surface (fins), conductance into the plate in W/K, emissivity.
  const SURFACE = {
    KF1: { areaFactor: 2.5, plateG: 0.17, eps: 0.85 },
    TA1: { areaFactor: 1.5, plateG: 0.5, eps: 0.85 },
    TB1: { plateG: 0.05, eps: 0.9 },
    TB2: { plateG: 0.05, eps: 0.9 },
    reserve: { plateG: 0.05, eps: 0.9 }
  };
  const SURFACE_DEFAULT = { areaFactor: 1, plateG: 0.02, eps: 0.9, view: 0.7 };
  const HEAT_CAPACITY = 1.2e6;

  const MATERIALS = {
    plastic: { k: 0.17, t: 0.004, rhoC: 1050 * 1300 },
    steel: { k: 50, t: 0.0015, rhoC: 7850 * 460 },
    stainless: { k: 16, t: 0.0015, rhoC: 7900 * 500 },
    aluminium: { k: 160, t: 0.002, rhoC: 2700 * 900 }
  };
  const DOOR = { k: 0.2, t: 0.003, rhoC: 1200 * 1200 };

  function centreOf(box) {
    return box.min.map((v, a) => (v + box.max[a]) / 2);
  }

  // Domain face of a wall item from its mounting surface (outer face of the wall).
  function faceOf(item, F) {
    const m = item.meta && item.meta.mount;
    if (!m) return null;
    if (m.axis === 'x') return m.at <= 0 ? 'xmin' : 'xmax';
    if (m.axis === 'y') return m.at >= F.H ? 'ymax' : 'ymin';
    return m.at <= 0 ? 'zmin' : 'zmax';
  }

  // Opening on the enclosure face of a wall item, in face-plane coordinates (mm).
  function openingOf(item, F, extra) {
    const face = faceOf(item, F);
    if (!face) return null;
    const c = centreOf(item.box);
    const plane = face[0] === 'x' ? [1, 2] : face[0] === 'y' ? [0, 2] : [0, 1];
    return Object.assign({ id: item.ref, face, centre: [c[plane[0]], c[plane[1]]] }, extra);
  }

  // Drawn positions of the fan, the outlet and the cable slot: { face, centre } in face-plane
  // coordinates (mm), as cfdVoxel takes them.
  function drawnOpenings(model) {
    const out = {};
    model.items.forEach((it) => {
      if (it.section !== 'walls') return;
      const key = /^GQ/.test(it.ref || '') ? 'fan' : it.ref === 'outlet' ? 'outlet' : it.ref === 'hole' ? 'hole' : null;
      if (!key || out[key]) return;
      const o = openingOf(it, model.frame, {});
      if (o) out[key] = { id: it.ref, face: o.face, centre: o.centre, size: [it.box.max[0] - it.box.min[0], it.box.max[1] - it.box.min[1]] };
    });
    return out;
  }

  // cab: Wiring.cabinet; model: Wiring.cabinet3d.layout(); o: { heat: { ref: W }, surface:
  // { ref: {...} }, air: { mode: 'sealed' | 'fans' | 'vents', fanFlow (m3/s), fanHeat (W),
  // fanR, inletR, outletR (mm), fanAt, outletAt ({ face, centre } instead of the drawn
  // position), cableHole (bool) }, ambient: { T }, faces: { name: {...} }, contentsHeat (W,
  // sunlight through the door onto the plate and the devices) }.
  function fromCabinet(cab, model, o) {
    const opts = o || {};
    const heat = opts.heat || {};
    const air = Object.assign({ mode: 'fans', fanFlow: 0, fanHeat: 0, fanR: 44, inletR: 44, outletR: 44, cableHole: false }, opts.air || {});
    const F = model.frame;
    const solids = [];
    const sources = [];
    const srcIndex = new Map();
    const boxesOf = new Map();
    const patches = [];
    let plate = null;

    const sourceFor = (ref, onWall) => {
      if (!ref || !(heat[ref] > 0)) return -1;
      if (!srcIndex.has(ref)) {
        srcIndex.set(ref, sources.length);
        const s = Object.assign({}, SURFACE_DEFAULT, onWall ? { plateG: 0 } : {}, SURFACE[ref] || {}, (opts.surface || {})[ref] || {});
        sources.push(Object.assign(s, { id: ref, label: ref, watts: heat[ref] }));
      }
      return srcIndex.get(ref);
    };

    model.items.forEach((it) => {
      if (it.kind === 'clearance' || it.section === 'outside' || it.section === 'roof') return;
      if (it.kind === 'plate') {
        plate = { min: [it.box.min[0], it.box.min[1]], max: [it.box.max[0], it.box.max[1]], z: it.box.max[2] };
        return;
      }
      const ref = it.kind === 'reserve' ? 'reserve' : it.ref;
      if (it.section === 'walls' && (/^GQ/.test(ref || '') || ref === 'outlet' || ref === 'hole')) return;
      const s = sourceFor(ref, it.section === 'walls');
      solids.push({ min: it.box.min.slice(), max: it.box.max.slice(), source: s, ref: ref || '' });
      if (s >= 0) {
        if (!boxesOf.has(s)) boxesOf.set(s, []);
        boxesOf.get(s).push(it.box);
      }
    });

    const drawn = drawnOpenings(model);
    const at = (key, over) => (over && over.face && over.centre ? over : drawn[key]);
    const fanAt = at('fan', air.fanAt);
    const outletAt = at('outlet', air.outletAt);
    if (fanAt && air.mode === 'fans') patches.push({ id: (drawn.fan || {}).id || 'fan', face: fanAt.face, centre: fanAt.centre, kind: 'fan', r: air.fanR, flow: air.fanFlow, heat: air.fanHeat });
    else if (fanAt && air.mode === 'vents') patches.push({ id: (drawn.fan || {}).id || 'inlet', face: fanAt.face, centre: fanAt.centre, kind: 'vent', r: air.inletR });
    if (outletAt && air.mode !== 'sealed') patches.push({ id: 'outlet', face: outletAt.face, centre: outletAt.centre, kind: 'vent', r: air.outletR });
    if (drawn.hole && air.cableHole && air.mode !== 'sealed') patches.push({ id: 'hole', face: drawn.hole.face, centre: drawn.hole.centre, kind: 'vent', size: drawn.hole.size });

    sources.forEach((s, n) => {
      const boxes = boxesOf.get(n) || [];
      const min = [0, 1, 2].map((a) => Math.min(...boxes.map((b) => b.min[a])));
      const max = [0, 1, 2].map((a) => Math.max(...boxes.map((b) => b.max[a])));
      s.footprint = { min, max };
      s.L = Math.max(0.02, (max[1] - min[1]) / 1000);
      if (!(s.capacity > 0)) {
        s.capacity = boxes.reduce((a, b) => a + (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]), 0) * 1e-9 * HEAT_CAPACITY;
      }
    });

    const enc = cab.enclosure || {};
    const mat = MATERIALS[enc.material] || MATERIALS.plastic;
    const wall = { R: mat.t / mat.k, C: mat.rhoC * mat.t };
    const door = { R: DOOR.t / DOOR.k, C: DOOR.rhoC * DOOR.t };
    const covered = enc.mounting === 'wall' ? 0.5 / 0.9 : 1;
    const faces = {
      xmin: { wall },
      xmax: { wall },
      ymin: { wall },
      ymax: { wall },
      zmin: { wall, outer: { scale: covered } },
      zmax: { wall: door }
    };
    Object.entries(opts.faces || {}).forEach(([name, spec]) => {
      faces[name] = Object.assign({}, faces[name], spec, {
        wall: Object.assign({}, faces[name] && faces[name].wall, spec.wall || {}),
        outer: Object.assign({}, faces[name] && faces[name].outer, spec.outer || {})
      });
    });
    if (plate) Object.assign(plate, { k: 50, t: 0.002, rhoC: 7850 * 460, eps: 0.3 }, opts.plate || {});

    return {
      size: [F.W, F.H, F.D],
      solids,
      sources,
      plate,
      patches: patches.filter(Boolean),
      faces,
      ambient: { T: opts.ambient && typeof opts.ambient.T === 'number' ? opts.ambient.T : 25 },
      contentsHeat: opts.contentsHeat || 0,
      tInit: opts.tInit
    };
  }

  return { fromCabinet, drawnOpenings, SURFACE, MATERIALS };
})();
