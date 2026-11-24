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

  return {
    title: 'Camera tower and site',
    frame: S.frame,
    parts: [].concat(SP.shell, SP.head, SP.inside, SP.poc, SP.context, SP.sight, [reserve]),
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
      { key: 'poc-optics', title: 'PoC optics', on: false, icon: 'mdi-camera-outline' }
    ],
    notes: Wiring.towerNotes.notes,
    openItems: Wiring.towerNotes.openItems
  };
})();
