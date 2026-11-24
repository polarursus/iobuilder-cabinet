window.Wiring = window.Wiring || {};

// Image-based light for the three.js views: a closed grey room with bright panels above and
// around, prefiltered once per renderer into an environment map (PMREM), so metal and glass have
// something to reflect. Built in, nothing downloaded. The colours are raw linear values (setRGB),
// so a room looks the same whatever the colour management. environment(renderer, name): name
// 'board' (the board view) or 'cabinet' (the cabinet 3D view).
Wiring.studioRoom = (function () {
  'use strict';

  const H = Math.PI / 2;
  // wall: rgb of the room; panels: [w, h, x, y, z, rx, ry, level] in a 10 x 10 x 10 room.
  const ROOMS = {
    board: {
      wall: [0x5a / 255, 0x5f / 255, 0x66 / 255],
      panels: [[6, 6, 0, 4.9, 0, H, 0, 3.0], [4, 3, -4.9, 1.5, 0, 0, H, 1.6], [4, 3, 4.9, 1.5, 0, 0, -H, 1.2], [5, 3, 0, 1.5, 4.9, 0, Math.PI, 1.4]]
    },
    cabinet: {
      wall: [0.2, 0.205, 0.215],
      panels: [[7, 5, 0, 4.9, 0, H, 0, 2.4], [3.5, 3, 4.9, 2.0, 1.5, 0, -H, 1.9], [4, 2.5, -4.9, 1.0, 0, 0, H, 0.9],
        [5, 2.5, 0, 1.8, 4.9, 0, Math.PI, 1.3], [5, 2, 0, 1.2, -4.9, 0, 0, 0.7], [8, 8, 0, -4.9, 0, -H, 0, 0.3]]
    }
  };
  const built = new Map();

  function environment(renderer, name) {
    const spec = ROOMS[name] || ROOMS.cabinet;
    const key = name || 'cabinet';
    if (!built.has(renderer)) built.set(renderer, {});
    const mine = built.get(renderer);
    if (mine[key]) return mine[key];
    const room = new THREE.Scene();
    const wall = new THREE.Color().setRGB(spec.wall[0], spec.wall[1], spec.wall[2]);
    room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: wall, side: THREE.BackSide })));
    spec.panels.forEach(([w, h, x, y, z, rx, ry, level]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(level, level, level), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      room.add(m);
    });
    const pmrem = new THREE.PMREMGenerator(renderer);
    mine[key] = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    room.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    return mine[key];
  }

  // Clear colour from a CSS colour, written to the frame as given: the clear colour is not
  // encoded on output, so it must not be converted to linear.
  function clearColour(renderer, css) {
    const c = new THREE.Color();
    const legacy = THREE.ColorManagement.legacyMode;
    THREE.ColorManagement.legacyMode = true;
    c.set(css);
    THREE.ColorManagement.legacyMode = legacy;
    renderer.setClearColor(c);
  }

  return { environment, clearColour };
})();
