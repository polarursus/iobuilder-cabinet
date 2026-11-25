window.Wiring = window.Wiring || {};

// Manufacturer models for the 3D view, as one manifest built from the parts library: the models
// of every device and rail the project maps to a library part (Wiring.projectParts), then those
// of the terminal types the project uses and of the push-in jumpers. tools/step-to-glb.js
// converts the files under cad/ to .glb and lists them in cad/models.json; file is the path
// below cad/.
//   ref    device or rail whose boxes the model replaces (all boxes of the ref together)
//   part   rail part type (cabinet.js parts) whose every box gets its own model instance
//   axes   model axis that becomes world x, y, z ('-' flips it); world: x right, y up,
//          z towards the door. Default: unchanged. A project that mounts a device turned
//          against its library part gives that device's axes in projectParts.axes { ref: axes }.
//   plane  model coordinate, along the axis that becomes the mounting normal, that lands on
//          the mounting surface (outer face of a wall, the roof). Without it a model on the
//          plate or a rail stands on that surface and other models are centred in their box.
//   anchor { axis: value }: along that world axis this model coordinate, instead of the
//          middle of the model, lands on the box centre. Rail parts need none: their boxes
//          carry the off-centre clip position (railAt in cabinet.js), so the middles match.
//   fit    'stretch' scales the model to its box (rails cut to length).
//   frame  column-major world matrix of a model converted in a site assembly's frame
//          (cabinet3d-assembly.js); the model stands there instead of being fitted to a box.
//   opacity  below 1 draws the model see-through.
//   material surface preset of the part (cabinet3d-materials.js), from the library part or the
//          model entry.
Wiring.cabinetModels = (function () {
  'use strict';

  const lib = Wiring.partsLibrary || {};
  const project = Wiring.projectParts || {};
  const used = (Wiring.cabinet && Wiring.cabinet.parts) || {};
  const out = [];
  const turned = project.axes || {};
  const byRef = (map) => Object.keys(map || {}).forEach((ref) => Wiring.parts.devicesOf(ref)
    .forEach((part) => (part.models || []).forEach((m) => out.push(Object.assign({ ref, material: part.material }, m, turned[ref] ? { axes: turned[ref] } : {})))));

  // Attachments of the project's boards (registry boards[].attachments with a model, such as a
  // computer stacked on a board) on the board's device in the cabinet: the attachment frame maps
  // the model into the board frame (outline coordinates from its bottom left corner, z up from
  // the board underside), and the board's plate item puts that frame in the enclosure (its left
  // edge, its bottom edge and its underside on the standoffs). The attachment's id is the device
  // whose boxes the model replaces.
  function boardAttachments() {
    const cab = Wiring.cabinet;
    const reg = Wiring.projectRegistry;
    const id = Wiring.project && Wiring.project.id;
    if (!cab || !cab.plate || !cab.enclosure || !reg || !id) return [];
    const entry = (reg.projects || []).find((p) => p.id === id);
    const list = [];
    ((entry && entry.boards) || []).forEach((board) => {
      const f = (cab.free || []).find((it) => it.ref === board.ref);
      if (!f) return;
      const x0 = cab.plate.x + f.x;
      const y0 = cab.enclosure.h - (cab.plate.y + f.y + f.h);
      const z0 = cab.plate.standoff + (f.raise || 0);
      (board.attachments || []).filter((a) => a.model && Array.isArray(a.frame) && a.frame.length === 16).forEach((a) => {
        const frame = a.frame.slice();
        frame[12] += x0;
        frame[13] += y0;
        frame[14] += z0;
        list.push({ ref: a.id, file: String(a.model).replace(/^cad\//, ''), frame, material: a.material });
      });
    });
    return list;
  }

  byRef(project.devices);
  Object.entries(lib.terminals || {}).forEach(([type, t]) => {
    if (t.model && used[type]) out.push(Object.assign({ part: type, material: t.material }, t.model));
  });
  Object.entries(lib.jumpers || {}).forEach(([code, j]) => {
    if (j.model) out.push(Object.assign({ part: `JUMPER-${code}` }, j.model));
  });
  byRef(project.rails);
  boardAttachments().forEach((m) => out.push(m));
  // Parts of a site assembly drawn by converted models, placed in the assembly frame.
  if (Wiring.cabinet3dAssembly) Wiring.cabinet3dAssembly.models().forEach((m) => out.push(m));
  return out;
})();
