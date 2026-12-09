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

  // The new tower (tower-mi.js) is the authority from 2026-12-09 (user). The parts drawn before
  // it that it replaces go to the layer Earlier tower (off); the ones it lacks stay drawn: the
  // plinth and the placeholder base under its base plate, the supply ducts, mirror line and
  // mirror mount of assembly 4, and the scanned camera and mirror.
  const KEEP = new Set(['tower-plinth', 'tower-base', 'tower-base-lugs', 'assy4-inline', 'assy4-middle-line', 'assy4-y-branch',
    'assy4-top-pipe-line', 'assy4-mirror-line', 'assy4-mirror-mount', 'scan-camera-lens', 'scan-mirror']);
  const earlier = (list) => list.map((p) => (p.layer || KEEP.has(p.id) ? p : Object.assign({}, p, { layer: 'earlier-tower' })));

  return {
    title: 'Camera tower and site',
    frame: S.frame,
    parts: [].concat(SP.mi, earlier(SP.shell), earlier(SP.head), earlier(SP.inside), earlier(SP.poc), SP.context, SP.sight, [reserve]),
    labels: Wiring.towerNotes.labels,
    air: Wiring.towerAir,
    section: { point: [0, 0, 0], normal: [-1, 0, 0], title: 'through the tower axis' },
    // Motion sweep: the rotating parts turn about the tower axis across the working sector.
    motion: { axis: [0, 0], sweep: Wiring.towerParams.sector, period: 8 },
    layers: [
      { key: 'footprint', title: 'Footprint', on: true, icon: 'mdi-vector-square' },
      { key: 'sight', title: 'Sight line', on: false, icon: 'mdi-eye-outline' },
      { key: 'reserve', title: 'Reserve', on: false, icon: 'mdi-waves-arrow-up' },
      { key: 'poc-frame', title: 'PoC frame', on: false, icon: 'mdi-cube-scan' },
      { key: 'scan-optics', title: 'Scanned optics', on: true, icon: 'mdi-camera-iris' },
      { key: 'poc-optics', title: 'PoC optics', on: false, icon: 'mdi-camera-outline' },
      { key: 'earlier-tower', title: 'Earlier tower', on: false, icon: 'mdi-history' },
      { key: 'mi-placeholder', title: 'New tower camera placeholder', on: false, icon: 'mdi-cube-outline' }
    ],
    notes: Wiring.towerNotes.notes,
    openItems: Wiring.towerNotes.openItems
  };
})();
