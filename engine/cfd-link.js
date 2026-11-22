window.Wiring = window.Wiring || {};

// Inputs of the flow simulation from the thermal simulation, so both models run on the same
// data: the heat per device and the fan airflow at its operating point (Wiring.thermalScene,
// Wiring.thermalModel), the outside conditions at the hour the lumped model evaluates, and the
// faces with their exposure, colour and sun. The geometry is the drawn cabinet
// (Wiring.cabinet3d.layout); the CFD settings (Wiring.cfdParams) add the grid and the opening
// positions.
Wiring.cfdLink = (function () {
  'use strict';

  const FACE_OF = { door: 'zmax', back: 'zmin', left: 'xmin', right: 'xmax', top: 'ymax', bottom: 'ymin' };
  const B_EXPOSED = { side: 0.9, top: 1.4 };
  // Thermal conductivity of the wall material (W/mK); extra resistance of a double wall.
  const CONDUCTIVITY = { plastic: 0.17, grp: 0.25, steel: 50, stainless: 16, aluminium: 160, 'aluminium-dw': 160 };
  const DOUBLE_WALL_R = 0.15;
  const DOOR_WINDOW = { k: 0.2, mm: 4 };
  const FAN_HOLE_MM = 88;
  const MAX_TIME_S = 200;

  const radiusOf = (areaM2) => Math.sqrt(Math.max(areaM2, 1e-6) / Math.PI) * 1000;

  function wallOf(cfg, isDoor) {
    const v = cfg.values;
    if (isDoor && v.door !== 'opaque') return { R: DOOR_WINDOW.mm / 1000 / DOOR_WINDOW.k, C: cfg.enc.wallJ };
    const k = CONDUCTIVITY[v.material] || CONDUCTIVITY.plastic;
    return { R: v.wallMm / 1000 / k + (v.material === 'aluminium-dw' ? DOUBLE_WALL_R : 0), C: cfg.enc.wallJ };
  }

  // Lumped faces (door, back, left, right, top, bottom) as CFD domain faces.
  function facesOf(cfg, F, env) {
    const out = {};
    F.forEach((f) => {
      const name = FACE_OF[f.id];
      if (!name) return;
      const wall = wallOf(cfg, f.id === 'door');
      if (f.exposure === 'floor') {
        out[name] = { type: 'adiabatic', wall };
      } else if (f.exposure === 'exposed') {
        const tRad = f.skyView * env.tSky + (1 - f.skyView) * env.tGnd;
        out[name] = { wall, outer: { eps: f.eps, wind: env.wind, tAir: env.tAmb, tRad, absorbed: f.alpha * (env.irr[f.id] || 0) } };
      } else {
        out[name] = { wall, outer: { eps: f.eps, wind: 0, tAir: env.tAdj, tRad: env.tAdj, scale: f.b / (B_EXPOSED[f.kind] || 0.9) } };
      }
    });
    return out;
  }

  // snap: Wiring.thermalView.snapshot() ({ config, scene, result }); settings:
  // Wiring.cfdParams.resolve(); returns { scene, options, meta } for Wiring.cfdRun.
  function build(snap, settings, cab, calc, devices) {
    const M = Wiring.thermalModel;
    const cfg = snap.config;
    const lumped = snap.result || M.run(cfg);
    const st = lumped.steady;
    const env = M.environment(cfg, lumped.faces, lumped.hour);
    const heat = {};
    snap.scene.devices.forEach((d) => { if (d.heatW > 0 && Wiring.settings.wallRole(d.ref) !== 'fan') heat[d.ref] = d.heatW; });
    const model = Wiring.cabinet3d.layout(cab, calc, devices);
    const mode = cfg.air.mode === 'fans' && !(cfg.air.fanCount > 0) ? 'vents' : cfg.air.mode;
    const scene = Wiring.cfdScene.fromCabinet(cab, model, {
      heat,
      air: {
        mode,
        fanFlow: st.flow.forced,
        fanHeat: mode === 'fans' ? cfg.fanHeat : 0,
        fanR: FAN_HOLE_MM / 2,
        inletR: radiusOf(cfg.air.inlet),
        outletR: radiusOf(cfg.air.outlet),
        fanAt: settings.fanAt,
        outletAt: settings.outletAt,
        cableHole: settings.cableHole
      },
      ambient: { T: env.tAmb },
      faces: facesOf(cfg, lumped.faces, env),
      contentsHeat: st.heat.solarIn || 0
    });
    // Name of every heat source: its rating, the device list, or the heat source table.
    const labels = {};
    Object.keys(heat).forEach((ref) => {
      const rating = cfg.ratings.find((r) => r.ref === ref);
      const dev = (devices || []).find((d) => d.id === ref);
      const src = cfg.heat.sources.find((x) => x.ref === ref);
      labels[ref] = rating ? rating.label : dev ? dev.name : src ? src.label : ref;
    });
    const notes = [];
    const e = cab.enclosure;
    if (Math.abs(cfg.enc.w * 1000 - e.w) > 0.5 || Math.abs(cfg.enc.h * 1000 - e.h) > 0.5 || Math.abs(cfg.enc.d * 1000 - e.d) > 0.5) {
      notes.push(`The flow simulation uses the drawn enclosure, ${e.w} × ${e.h} × ${e.d} mm, not the size entered for the thermal simulation.`);
    }
    if (cfg.air.circulation > 0) notes.push('The internal circulation fan is not part of the flow simulation.');
    if (cfg.air.coolingW > 0) notes.push('Active cooling is not part of the flow simulation.');
    if (cfg.air.mode === 'fans' && cfg.air.thermostat !== null) notes.push('The fan runs all the time in the flow simulation; the thermostat is not modelled.');
    return {
      scene,
      options: { cell: settings.cell, mode: 'steady', maxTime: MAX_TIME_S },
      meta: {
        hour: lumped.hour,
        daily: cfg.outdoor || cfg.ambient.mode === 'daily',
        tAmb: env.tAmb,
        lumped: { mean: st.tAir, top: st.tTop, bottom: st.tBottom, flowM3h: st.flow.total * 3600, devices: lumped.devices },
        ratings: cfg.ratings,
        labels,
        heatW: Object.values(heat).reduce((a, w) => a + w, 0) + (mode === 'fans' ? cfg.fanHeat : 0) + (st.heat.solarIn || 0),
        mode,
        notes
      }
    };
  }

  return { build, facesOf };
})();
