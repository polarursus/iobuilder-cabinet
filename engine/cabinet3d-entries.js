window.Wiring = window.Wiring || {};

// Conductor entries of devices for the 3D wire stubs, from the parts library (parts/devices.js
// entries, measured on the manufacturers' models under cad/) for the library part the project
// maps the device to: a stub starts in the terminal opening of the model instead of on a face of
// the bounding box. Coordinates are millimetres from the minimum corner of the device's box (x
// right, y up, z towards the door), the box the 3D view draws from cabinet.js; the boxes and the
// models share their placement, so an entry fits both display modes. at lists one entry per
// conductor on the pin; further conductors share the last entry. dir: up, down, front, in (from a
// wall item into the enclosure), out. Devices and pins not listed leave their box faces
// (cabinet3d-wires.js deviceFaces).
Wiring.cabinet3dEntries = (function () {
  'use strict';

  const FACE_NAMES = { up: 'top', down: 'bottom', front: 'front', in: 'inner end', out: 'outer end' };

  function direction(name, mount) {
    const inward = mount && mount.axis === 'x' ? -Math.sign(mount.dir || 1) : 1;
    switch (name) {
      case 'up': return [0, 1, 0];
      case 'down': return [0, -1, 0];
      case 'front': return [0, 0, 1];
      case 'in': return [inward, 0, 0];
      case 'out': return [-inward, 0, 0];
      default: return null;
    }
  }

  // Entry k of a pin of device ref whose box is box: { at (world, kept inside the box), dir,
  // face, exit (distance from at to where the stub leaves the box) } or null when not listed.
  function entry(ref, pin, k, box, mount) {
    const pins = Wiring.parts.entriesOf(ref);
    const p = pins && pins[pin];
    const dir = p && direction(p.dir, mount);
    if (!dir) return null;
    const rel = p.at[Math.min(k, p.at.length - 1)];
    const at = rel.map((v, i) => Math.min(box.max[i], Math.max(box.min[i], box.min[i] + v)));
    const axis = dir.findIndex((v) => v !== 0);
    const exit = dir[axis] > 0 ? box.max[axis] - at[axis] : at[axis] - box.min[axis];
    return { at, dir, face: FACE_NAMES[p.dir], exit, shared: k >= p.at.length };
  }

  return { entry, has: (ref) => !!Wiring.parts.entriesOf(ref) };
})();
