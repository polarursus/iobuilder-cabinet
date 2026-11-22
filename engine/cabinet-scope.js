window.Wiring = window.Wiring || {};

// Internal and external cabling: a conductor is internal when both of its ends are on the
// mounting plate (the devices, rails and terminal blocks the 3D layout of cabinet3d.js puts in
// its 'plate' section); one that reaches a wall, the top, the door, the outside or a device
// without a place in the cabinet is external. Ends are terminal references as in data.js
// ('<device>.<pin>') or device ids.
Wiring.cabinetScope = (function () {
  'use strict';

  const OPTIONS = [
    { value: '', label: 'All wires' },
    { value: 'internal', label: 'Internal' },
    { value: 'external', label: 'External' }
  ];

  let cabinetRefs = null;
  let failed = false;

  const refOf = (end) => String(end || '').split(/[.\s]/)[0];

  function plateRefs(model) {
    return new Set(model.items.filter((it) => it.section === 'plate' && it.ref).map((it) => it.ref));
  }

  // Plate refs of the cabinet in cabinet.js, laid out on the first call; null when the 3D
  // layout is not loaded or fails (the lists then leave the conductors unclassified, and the
  // 3D section reports the layout error itself).
  function cabinetPlateRefs() {
    if (!Wiring.settings.hasLayout()) return null;
    if (!cabinetRefs && !failed && Wiring.cabinet3d && Wiring.cabinet && Wiring.cabinetCalc) {
      try {
        const cab = Wiring.cabinet;
        cabinetRefs = plateRefs(Wiring.cabinet3d.layout(cab, Wiring.cabinetCalc.compute(cab), Wiring.data.devices));
      } catch (err) {
        failed = true;
      }
    }
    return cabinetRefs;
  }

  function isInternal(onPlate, a, b) {
    return onPlate.has(refOf(a)) && onPlate.has(refOf(b));
  }

  return { OPTIONS, refOf, plateRefs, cabinetPlateRefs, isInternal };
})();
