window.Wiring = window.Wiring || {};

// Site assembly of the MVP unit for the 3D view (engine/cabinet3d-assembly.js): the camera tower
// and the parts around the box, in the site frame of site.js, with the air loop, the section
// through the tower axis, the layers and the notes.
Wiring.surroundings = (function () {
  'use strict';

  const SP = Wiring.siteParts;
  // A thin plane at the bottom reserve height around the tower and the box.
  const S = Wiring.site;
  const reserve = {
    id: 'site-reserve', label: `Bottom reserve: nothing open or electrical below Y ${S.reserve}`, group: 'sight', moves: '', layer: 'reserve', colour: '#4a90c2', alpha: 0.1, edges: false, kicker: 'Bottom reserve', frame: false,
    dims: 'user working assumption of 2026-11-23, to confirm',
    prims: [{ box: [-700, 700, S.reserve - 0.5, S.reserve + 0.5, -700, S.box.z1 + S.ac.d + 200] }]
  };

  // The new tower (tower-mi.js) is the authority from 2026-12-09 (user) and stands on the ground
  // (2026-12-10); tower-fit.js fits into it what it lacks (the assembly 4 supply duct, ring
  // channel and mirror line, the user's mirror mount 3, the return stub). The parts drawn before
  // it go to the layer Earlier tower (off), the plinth and the placeholder base under it and the
  // assembly 4 parts in their own place too; the scanned camera and mirror stay drawn.
  const KEEP = new Set(['scan-camera-lens', 'scan-mirror']);
  const earlier = (list) => list.map((p) => (p.layer || KEEP.has(p.id) ? p : Object.assign({}, p, { layer: 'earlier-tower' })));
  // MI's cable bracket and channel and its home and limit sensors with their stops go to their own
  // layer (off): the cable cassette (tower-loop.js) and the new end stops (tower-stops.js) replace them.
  const MI_CABLE = new Set(['mi-cable-bracket', 'mi-cable-buffer', 'mi-limit-sensors']);

  return {
    title: 'Camera tower and site',
    frame: S.frame,
    parts: [].concat(SP.mi.map((p) => (MI_CABLE.has(p.id) ? Object.assign({}, p, { layer: 'mi-cable' }) : p)), SP.fit, SP.loop || [], SP.stops || [], earlier(SP.shell), earlier(SP.head), earlier(SP.inside), earlier(SP.poc), SP.context, SP.sight, [reserve]),
    labels: Wiring.towerNotes.labels,
    air: Wiring.towerAir,
    section: { point: [0, 0, 0], normal: [-1, 0, 0], title: 'through the tower axis' },
    // Motion sweep: the rotating parts turn about the tower axis across the working sector.
    motion: { axis: [0, 0], sweep: Wiring.towerParams.sector, period: 8 },
    // The camera window for the Sunlight view (tower-sunhood.js).
    light: Wiring.towerSunHood.light(),
    layers: [
      { key: 'footprint', title: 'Footprint', on: true, icon: 'mdi-vector-square' },
      { key: 'people', title: 'People for scale', on: true, icon: 'mdi-human-male-female' },
      { key: 'sight', title: 'Sight line', on: false, icon: 'mdi-eye-outline' },
      { key: 'reserve', title: 'Reserve', on: false, icon: 'mdi-waves-arrow-up' },
      { key: 'poc-frame', title: 'PoC frame', on: false, icon: 'mdi-cube-scan' },
      { key: 'scan-optics', title: 'Scanned optics', on: true, icon: 'mdi-camera-iris' },
      { key: 'poc-optics', title: 'PoC optics', on: false, icon: 'mdi-camera-outline' },
      { key: 'earlier-tower', title: 'Earlier tower', on: false, icon: 'mdi-history' },
      { key: 'earlier-fittings', title: 'Earlier fittings', on: false, icon: 'mdi-history' },
      { key: 'light', title: 'Sun and field', on: true, icon: 'mdi-white-balance-sunny' },
      { key: 'air-path', title: 'Air path', on: true, icon: 'mdi-weather-windy' },
      { key: 'cable-loop', title: 'Cable cassette', on: true, icon: 'mdi-cable-data' },
      // the clipped band shows with the cassette unless a chain is drawn in its place
      { key: 'cable-band', follows: 'cable-loop', hiddenBy: ['cable-chain', 'cable-chain-cps'] },
      { key: 'cable-chain', title: 'Cable chain instead of the band', on: false, icon: 'mdi-link-variant' },
      { key: 'cable-chain-cps', title: 'Cable chain CPS015 instead of the band', on: false, icon: 'mdi-link-variant' },
      { key: 'end-stops', title: 'End stops and sensors', on: true, icon: 'mdi-car-brake-alert' },
      { key: 'mi-cable', title: 'MI cable buffer and sensors (replaced)', on: false, icon: 'mdi-history' },
      { key: 'mi-placeholder', title: 'New tower camera placeholder', on: false, icon: 'mdi-cube-outline' }
    ],
    notes: Wiring.towerNotes.notes,
    openItems: Wiring.towerNotes.openItems
  };
})();
