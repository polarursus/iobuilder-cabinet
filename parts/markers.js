window.Wiring = window.Wiring || {};
Wiring.partsLibrary = Wiring.partsLibrary || {};

// Marking products as the 3D view draws them, sizes in mm. block: marker card on the top of a
// numbered terminal block (WAGO WMB), its centre `above` the rail centre line, clear of the
// jumper pockets (2.7 mm either side of it) and the inner clamps. label: silver polyester device
// labels. fuseLabel: printed label on a fuse terminal. sleeve: PVC marker tube, `gap` behind the
// face the conductor leaves.
Wiring.partsLibrary.markers = {
  block: { h: 6, above: 8, inset: 0.3, bg: '#ffffff', ink: '#14191f', border: '#9aa3ad' },
  label: { h: 7, gap: 4, top: 3, bg: '#dde1e6', ink: '#14191f', border: '#8a939c' },
  fuseLabel: { h: 26, top: 4 },
  sleeve: { length: 10, min: 4, gap: 3, wall: 0.35, bg: '#f6f6f2', ink: '#14191f' }
};
