window.Wiring = window.Wiring || {};

// The site sources of the rendered view, loaded once per page for either renderer
// (cabinet3d-render.js, cabinet3d-webgpu-site.js): the OpenStreetMap extract with its near-field
// detail, the terrain, the user's aircraft model, the orthophoto levels and the measured
// building heights, as the project's scenery.js names them. A missing extract, photo or height
// file leaves its source null (the site is built without it); a terrain or aircraft model that
// does not load rejects, and is asked for again on the next load.
//   load(S) -> promise of { osmRaw, terrain, aircraft, ortho, buildings }
Wiring.cabinet3dSiteSources = (function () {
  'use strict';

  const got = { osmRaw: null, terrain: null, aircraft: null, ortho: null, buildings: null };

  function load(S) {
    return Promise.all([
      S.osm && S.osm.file && !got.osmRaw ? Promise.all([
        Wiring.osmSite.load(S.osm.file),
        S.osm.detail && S.osm.detail.file ? Wiring.osmSite.load(S.osm.detail.file).catch(() => null) : null
      ]).then(([main, detail]) => { got.osmRaw = { main, detail }; }, () => { got.osmRaw = null; }) : null,
      S.terrain && S.terrain.file && Wiring.siteTerrain && !got.terrain ? Wiring.siteTerrain.load(S.terrain.file, S.location).then((t) => { got.terrain = t; }) : null,
      S.osm && S.osm.traffic && S.osm.traffic.model && Wiring.sceneryAircraftModel && !got.aircraft ? Wiring.sceneryAircraftModel.load(S.osm.traffic.model).then((m) => { got.aircraft = m; }) : null,
      S.ortho && S.ortho.file && Wiring.siteOrtho && !got.ortho ? Wiring.siteOrtho.load(S.ortho.file, { gain: S.ortho.gain, location: S.location }).then((x) => { got.ortho = x; }, () => { got.ortho = null; }) : null,
      S.terrain && S.terrain.buildings && !got.buildings ? fetch(S.terrain.buildings, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((x) => { got.buildings = x; }, () => { got.buildings = null; }) : null
    ]).then(() => got);
  }

  return { load };
})();
