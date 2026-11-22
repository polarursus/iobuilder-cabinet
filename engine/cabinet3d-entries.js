window.Wiring = window.Wiring || {};

// Conductor entries of devices for the 3D wire stubs, measured on the manufacturers' models
// (cad/, see cabinet3d-models.js) so that a stub starts in the terminal opening of the model
// instead of on a face of the bounding box. Coordinates are millimetres from the minimum
// corner of the device's box (x right, y up, z towards the door), the box the 3D view draws
// from cabinet.js; the boxes and the models share their placement, so an entry fits both
// display modes. at lists one entry per conductor on the pin; further conductors share the
// last entry. dir: up, down, front, in (from a wall item into the enclosure), out.
// Devices and pins not listed leave their box faces (cabinet3d-wires.js deviceFaces).
Wiring.cabinet3dEntries = (function () {
  'use strict';

  const FACE_NAMES = { up: 'top', down: 'bottom', front: 'front', in: 'inner end', out: 'outer end' };

  const SPECS = [
    {
      // Acti9 iC60N 1P: cage openings in the top and bottom faces, the front one for the cable,
      // the rear one for a comb busbar or a second conductor.
      refs: ['FC1', 'FC2', 'FC3'],
      pins: {
        1: { dir: 'up', at: [[9, 85.3, 28.5], [9, 85.3, 20]] },
        2: { dir: 'down', at: [[9, 5.7, 28.5], [9, 5.7, 20]] }
      }
    },
    {
      // Mean Well XDR-120E: three screw terminals in the top face (+Vo, -Vo, -Vo) and three in
      // the bottom face (L, N, FG), near the front; pitch from the datasheet drawing.
      refs: ['TB1', 'TB2'],
      pins: {
        VP: { dir: 'up', at: [[7.5, 125.2, 106]] },
        VM: { dir: 'up', at: [[13.5, 125.2, 106], [19.5, 125.2, 106]] },
        L: { dir: 'down', at: [[7.5, 0, 106]] },
        N: { dir: 'down', at: [[13.5, 0, 106]] },
        PE: { dir: 'down', at: [[19.5, 0, 106]] }
      }
    },
    {
      // Finder 38.51: three box clamps at the top end on tiers that step down towards the front
      // (12 on the highest, then 11, then 14), two at the bottom end (A2 on the lowest tier, A1
      // in front of it); order from the Finder wiring diagram, openings from the model.
      refs: ['KF3'],
      pins: {
        12: { dir: 'up', at: [[3.1, 85.5, 5.5]] },
        11: { dir: 'up', at: [[3.1, 75.5, 24.5]] },
        14: { dir: 'up', at: [[3.1, 66.5, 44]] },
        A1: { dir: 'down', at: [[3.1, 12, 44]] },
        A2: { dir: 'down', at: [[3.1, 2, 24.5]] }
      }
    },
    {
      // A6 400 W drive: power plug with front wire entries (L1, L2, spare, U, V, W, PE from
      // the top down), CN5 STO plug on the top with entries from above, CN1 I/O, CN2 encoder
      // and CN3 EtherCAT on the front panel, PE stud under the housing.
      refs: ['TA1'],
      pins: {
        L1: { dir: 'front', at: [[14, 58.5, 140]] },
        L2: { dir: 'front', at: [[14, 52, 140]] },
        U: { dir: 'front', at: [[14, 39, 140]] },
        V: { dir: 'front', at: [[14, 32.5, 140]] },
        W: { dir: 'front', at: [[14, 26, 140]] },
        PEM: { dir: 'front', at: [[14, 19.5, 140]] },
        PE: { dir: 'down', at: [[5, 13.5, 142]] },
        STO1: { dir: 'up', at: [[12, 178.5, 112]] },
        STO2: { dir: 'up', at: [[20, 178.5, 112]] },
        COM: { dir: 'up', at: [[12, 178.5, 108]] },
        CN3: { dir: 'front', at: [[13, 126.5, 138]] },
        CN2: { dir: 'front', at: [[15, 72.5, 147]] },
        CN1: {
          dir: 'front',
          at: [[13, 108.5, 133], [17, 108.5, 133], [13, 103.5, 133], [17, 103.5, 133], [13, 98.5, 133],
            [17, 98.5, 133], [13, 93.5, 133], [17, 93.5, 133], [13, 88.5, 133], [17, 88.5, 133]]
        }
      }
    },
    // D-size feed-through sockets in the right wall, where the box minimum x is its inner end:
    // the inside cable plugs into the inner end of the insert, measured on the Neutrik models
    // of -XF1 to -XF4 and -XF6 (RJ45 29 mm, HDMI 35 mm in from the outer face; the USB insert
    // reaches past its box). -XF5 has no model, its insert ends at the inner end of its box.
    { refs: ['XF1', 'XF3'], pins: { i: { dir: 'in', at: [[5, 15.5, 13]] } } },
    { refs: ['XF2'], pins: { i: { dir: 'in', at: [[0, 16.5, 13]] } } },
    { refs: ['XF4', 'XF6'], pins: { i: { dir: 'in', at: [[5, 15, 13]] } } },
    { refs: ['XF5'], pins: { i: { dir: 'in', at: [[0, 15.5, 13]] } } },
    {
      // XB5AS8444 with two contact blocks under the roof, terminals at both ends of each block.
      refs: ['SF1'],
      pins: {
        11: { dir: 'down', at: [[18, 3, 23]] },
        12: { dir: 'down', at: [[18, 3, 41]] },
        21: { dir: 'down', at: [[40, 3, 23]] },
        22: { dir: 'down', at: [[40, 3, 41]] }
      }
    }
  ];

  const byRef = new Map();
  SPECS.forEach((s) => s.refs.forEach((ref) => byRef.set(ref, s)));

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
    const spec = byRef.get(ref);
    const p = spec && spec.pins[pin];
    const dir = p && direction(p.dir, mount);
    if (!dir) return null;
    const rel = p.at[Math.min(k, p.at.length - 1)];
    const at = rel.map((v, i) => Math.min(box.max[i], Math.max(box.min[i], box.min[i] + v)));
    const axis = dir.findIndex((v) => v !== 0);
    const exit = dir[axis] > 0 ? box.max[axis] - at[axis] : at[axis] - box.min[axis];
    return { at, dir, face: FACE_NAMES[p.dir], exit, shared: k >= p.at.length };
  }

  return { entry, has: (ref) => byRef.has(ref) };
})();
