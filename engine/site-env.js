window.Wiring = window.Wiring || {};

// The outside environment of a site, shared by the rendered view and the air result: one state
// { dayOfYear (1..365), hour (local clock time, 0..24), tOut (C), rh (%), cloud (0..1),
// precip: { kind: 'none' | 'drizzle' | 'rain' | 'snow', rate (mm/h) }, wind (m/s), visibility (km) }
// with set(patch, source) and onChange(fn(state, source)) -> unsubscribe. The fields are kept on
// the object itself, so Wiring.siteEnv.tOut reads the current value; get() returns a copy. The
// first state is the project's (Wiring.scenery.env), else a mild summer day. A state already
// defined by another module is kept as it is.
Wiring.siteEnv = Wiring.siteEnv || (function () {
  'use strict';

  const KINDS = ['none', 'drizzle', 'rain', 'snow'];
  const DEFAULT = { dayOfYear: 191, hour: 13.5, tOut: 22, rh: 50, cloud: 0, precip: { kind: 'none', rate: 0 }, wind: 2, visibility: 30 };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const listeners = [];

  const env = {};

  function apply(patch) {
    const p = patch || {};
    if (typeof p.dayOfYear === 'number') env.dayOfYear = clamp(Math.round(p.dayOfYear), 1, 365);
    if (typeof p.hour === 'number') env.hour = ((p.hour % 24) + 24) % 24;
    if (typeof p.tOut === 'number') env.tOut = clamp(p.tOut, -40, 55);
    if (typeof p.rh === 'number') env.rh = clamp(p.rh, 0, 100);
    if (typeof p.cloud === 'number') env.cloud = clamp(p.cloud, 0, 1);
    if (typeof p.wind === 'number') env.wind = clamp(p.wind, 0, 40);
    if (typeof p.visibility === 'number') env.visibility = clamp(p.visibility, 0.03, 50);
    if (p.precip) {
      const kind = KINDS.includes(p.precip.kind) ? p.precip.kind : env.precip.kind;
      const rate = typeof p.precip.rate === 'number' ? clamp(p.precip.rate, 0, 50) : env.precip.rate;
      env.precip = { kind, rate: kind === 'none' ? 0 : rate };
    }
  }

  function get() {
    return {
      dayOfYear: env.dayOfYear, hour: env.hour, tOut: env.tOut, rh: env.rh, cloud: env.cloud,
      precip: { kind: env.precip.kind, rate: env.precip.rate }, wind: env.wind, visibility: env.visibility
    };
  }

  function set(patch, source) {
    apply(patch);
    const state = get();
    listeners.slice().forEach((fn) => {
      try {
        fn(state, source);
      } catch (err) {
        console.error('siteEnv listener failed', err);
      }
    });
    return state;
  }

  function onChange(fn) {
    listeners.push(fn);
    return () => {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  env.precip = { kind: 'none', rate: 0 };
  apply(DEFAULT);
  apply((Wiring.scenery && Wiring.scenery.env) || {});
  return Object.assign(env, { get, set, onChange, kinds: KINDS.slice() });
})();
