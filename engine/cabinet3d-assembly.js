window.Wiring = window.Wiring || {};

// Site assembly of a project (Wiring.surroundings): the things that stand beside the cabinet,
// drawn in the same 3D scene at their real place. The project gives them in its own assembly
// frame (mm, Y up) and the frame's place in the cabinet's world frame:
//   frame     { rotY: degrees about Y, offset: [x, y, z] }: world = rotY(p) + offset
//   parts     [{ id, label, group, moves ('rotating', 'stationary', 'flexible'), layer, colour,
//               alpha, edges, dims, note, material (surface preset, cabinet3d-materials.js), prims (engine/assembly-geom.js specs: box, cyl, pipe,
//               ring, plate, tube, mesh), model: { file,
//               opacity, own (keeps the model's own textured materials) } (a converted model under cad/, in the assembly frame), bbox: [min, max]
//               (assembly frame; required with a model, else taken from the prims), lift: mm
//               the part (model, box and prims) moves up in the assembly frame, frame: false
//               keeps a large overlay out of the view framing, morph: { degs: [turn, ...],
//               prims: [[spec, ...] per turn] } (a 'flexible' part whose shape follows the turn:
//               the same primitives at each listed turn of the head, tubes and meshes with the
//               same number of points; prims is the shape at the home position) }]
//   labels    [{ text, sub, at: [x, y, z] }]
//   air       [{ kind, legs: [{ pts } | { curve, samples }], heads: [0..1], thin }]: air paths
//   section   { point, normal, title }: the cut plane of the Section toggle (normal towards the
//             kept side)
//   layers    [{ key, title, on, icon (MDI class), follows, hiddenBy }]: parts with that layer show
//             only while its toggle is on; a layer with `follows` (another layer's key) has no
//             toggle and shows with that one, one with `hiddenBy` (a key or a list) hides while one of those is on
//   motion    { axis: [x, z], sweep: degrees, period: s }: while Motion is on, the 'rotating'
//             parts turn about the vertical axis through (x, z), across sweep and back
//   notes     [{ title, kind, items: [text] }] for the notes panel; openItems [{ topic, text }]
//   light     a camera window for the Sunlight view (engine/cabinet3d-light.js: pane, mirror,
//             detector, glass, parts, models, danger, start), passed on as it is
// Plain specs only; three.js objects come from engine/assembly-geom.js.
Wiring.cabinet3dAssembly = (function () {
  'use strict';

  const D2R = Math.PI / 180;
  const site = () => Wiring.surroundings || null;

  function transform(frame) {
    const a = ((frame && frame.rotY) || 0) * D2R;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const o = (frame && frame.offset) || [0, 0, 0];
    return {
      point: (p) => [c * p[0] + s * p[2] + o[0], p[1] + o[1], -s * p[0] + c * p[2] + o[2]],
      dir: (p) => [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]],
      // Column-major 4 x 4 matrix, as THREE.Matrix4.fromArray reads it.
      matrix: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, o[0], o[1], o[2], 1]
    };
  }

  // The assembly frame moved up by a part's lift.
  const lifted = (frame, lift) => (lift ? Object.assign({}, frame, { offset: [frame.offset[0], frame.offset[1] + lift, frame.offset[2]] }) : frame);

  const corners = (min, max) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]);

  function boundsOf(points) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    points.forEach((p) => p.forEach((v, k) => {
      min[k] = Math.min(min[k], v);
      max[k] = Math.max(max[k], v);
    }));
    return { min, max };
  }

  // Bounding box of one primitive in the assembly frame (conservative for arcs and curves).
  function primBounds(spec) {
    let b;
    if (spec.box) {
      const [x0, x1, y0, y1, z0, z1] = spec.box;
      b = { min: [x0, y0, z0], max: [x1, y1, z1] };
    } else if (spec.cyl || spec.pipe) {
      const c = spec.cyl || spec.pipe;
      const r = c.r || c.rOut;
      b = boundsOf([c.a, c.b]);
      b = { min: b.min.map((v) => v - r), max: b.max.map((v) => v + r) };
    } else if (spec.ring) {
      const g = spec.ring;
      b = { min: [-g.rOut, g.y0, -g.rOut], max: [g.rOut, g.y1, g.rOut] };
    } else if (spec.plate) {
      const p = spec.plate;
      const uv = boundsOf(p.outline.map(([u, v]) => [u, v, 0]));
      const along = [p.at, p.at + p.t];
      if (p.axis === 'z') b = { min: [uv.min[0], uv.min[1], along[0]], max: [uv.max[0], uv.max[1], along[1]] };
      else if (p.axis === 'x') b = { min: [along[0], uv.min[1], uv.min[0]], max: [along[1], uv.max[1], uv.max[0]] };
      else b = { min: [uv.min[0], along[0], uv.min[1]], max: [uv.max[0], along[1], uv.max[1]] };
    } else if (spec.tube) {
      const r = spec.tube.r;
      b = boundsOf(spec.tube.points);
      b = { min: b.min.map((v) => v - r), max: b.max.map((v) => v + r) };
    } else if (spec.mesh) {
      b = boundsOf(spec.mesh.points);
    } else if (spec.loft && Wiring.loftShape) {
      b = Wiring.loftShape.bounds(Wiring.loftShape.prepare(spec.loft));
    } else {
      return null;
    }
    const rot = transform({ rotY: spec.rotY || 0, offset: spec.move || [0, 0, 0] });
    return boundsOf(corners(b.min, b.max).map(rot.point));
  }

  function partBounds(part) {
    if (part.bbox) return { min: part.bbox[0], max: part.bbox[1] };
    const list = (part.prims || []).map(primBounds).filter(Boolean);
    return list.length ? boundsOf(list.flatMap((b) => [b.min, b.max])) : null;
  }

  // Items, labels and the extras (air paths, section plane, layers, notes) of the site assembly,
  // added to the cabinet layout (cabinet3d.js layout).
  function layout(ctx) {
    const S = site();
    if (!S) return null;
    const T = transform(S.frame);
    const where = S.title || 'site';
    (S.parts || []).forEach((part) => {
      const P = transform(lifted(S.frame, part.lift));
      const local = partBounds(part);
      if (!local) return;
      const box = boundsOf(corners(local.min, local.max).map(P.point));
      const size = local.max.map((v, k) => v - local.min[k]);
      // A part drawn by its converted model shows its bounding box until the models load.
      const prims = part.prims || [{ box: [local.min[0], local.max[0], local.min[1], local.max[1], local.min[2], local.max[2]] }];
      ctx.items.push({
        section: 'site', kind: 'site', ref: part.id, fill: part.colour || '#c9ced6', alpha: part.model ? Math.min(part.alpha === undefined ? 0.35 : part.alpha, 0.35) : part.alpha,
        edges: part.edges, prims, frame: P.matrix, box, noBounds: part.frame === false, material: part.material, face: part.face,
        meta: { kind: 'entry', ref: part.id, label: part.label || part.id, where: [where, part.moves].filter(Boolean).join(', '), size, note: [part.dims, part.note].filter(Boolean).join('; '), kicker: part.kicker || where, listGroup: 'site', moves: part.moves || '', layer: part.layer || '', morph: part.morph ? Object.assign({ frame: P.matrix }, part.morph) : null }
      });
    });
    (S.labels || []).forEach((l) => ctx.labels.push({ section: 'site', kind: 'device', lines: [l.text, l.sub || ''], at: T.point(l.at) }));
    const sec = S.section;
    return {
      title: where,
      frame: T.matrix,
      air: S.air || [],
      section: sec ? { normal: T.dir(sec.normal), point: T.point(sec.point), title: sec.title || '' } : null,
      layers: S.layers || [],
      motion: S.motion || null,
      light: S.light || null,
      notes: S.notes || []
    };
  }

  // Model manifest entries (cabinet3d-models.js) of the parts drawn by converted models.
  function models() {
    const S = site();
    if (!S) return [];
    return (S.parts || []).filter((p) => p.model).map((p) => ({ ref: p.id, file: p.model.file, frame: transform(lifted(S.frame || {}, p.lift)).matrix, opacity: p.model.opacity, material: p.material, own: !!p.model.own }));
  }

  // Open items the site assembly adds to the project's list.
  const openItems = () => ((site() || {}).openItems || []).slice();

  return { layout, models, openItems, transform, partBounds };
})();
