window.Wiring = window.Wiring || {};

// Overview connection map on the JointJS paper (sheet 1), from the parts of map-parts.js: a
// static backdrop, one fixed element per block with its pins and pin labels, an overlay with
// terminal group names and jumpers, and one link per conductor that follows its computed
// route exactly (normal router through the route's corners). A conductor's link carries the
// model link id, so hover, click and the detail card reach the tables and the model; the cores
// fanning out of a split cable and BOM bridge wires are extra links grouped with their cable.
Wiring.mapView = (function () {
  'use strict';

  const CORNER = 3;
  const P = () => Wiring.mapParts;

  function defineShapes(dia) {
    const MapBlock = dia.Element.define('wiring.MapBlock', { z: 1 }, { markup: [] });
    const MapWire = dia.Link.define('wiring.MapWire', {
      z: 3,
      attrs: {
        halo: { connection: true, class: 'w-halo' },
        line: { connection: true, class: 'w-line' },
        stripe: { connection: true, class: 'w-stripe' },
        hit: { connection: true, class: 'w-hit' }
      }
    }, {
      markup: [
        { tagName: 'path', selector: 'halo', attributes: { fill: 'none' } },
        { tagName: 'path', selector: 'line', attributes: { fill: 'none' } },
        { tagName: 'path', selector: 'stripe', attributes: { fill: 'none' } },
        { tagName: 'path', selector: 'hit', attributes: { fill: 'none' } }
      ],
      defaultLabel: {
        markup: [{ tagName: 'text', selector: 'labelText' }],
        attrs: { labelText: { class: 'w-label m-tag', textAnchor: 'middle', textVerticalAnchor: 'middle' } }
      }
    });
    return { MapBlock, MapWire };
  }

  // Size of the sheet around the map: the map, a border and room for the title block below it
  // (titleBlockRect of an empty sheet gives the block's offset from the lower right corner).
  function sheetSize(scene) {
    const below = -Wiring.sheetFrame.titleBlockRect({ width: 0, height: 0 }).y;
    return { width: Math.ceil(scene.width + 2 * P().OFFSET), height: Math.ceil(scene.height + 2 * P().OFFSET + below) };
  }

  function markupOf(prims) {
    const markup = [];
    const attrs = {};
    prims.forEach((p, i) => {
      markup.push({ tagName: p.tag, selector: `p${i}` });
      attrs[`p${i}`] = Object.assign({}, p.attrs, p.text !== undefined ? { text: p.text } : {});
    });
    return { markup, attrs };
  }

  function staticCell(shapes, id, z, prims) {
    return new shapes.Sheet(Object.assign({ id, z, position: { x: 0, y: 0 }, size: { width: 1, height: 1 } }, markupOf(prims)));
  }

  function labelsOf(tags) {
    return tags.map((t) => ({ position: { distance: t.distance, offset: 0, args: { keepGradient: true, ensureLegibility: true } }, attrs: { labelText: { text: t.text } } }));
  }

  function endpoint(end) {
    if (!end.blockId) return { x: end.x, y: end.y };
    return { id: `map:${end.blockId}`, anchor: { name: 'topLeft', args: { dx: end.dx, dy: end.dy } } };
  }

  function cells(shapes, scene, model, labelMode) {
    const parts = P().build(scene, model);
    const out = [staticCell(shapes, '__map', 0, parts.backdrop)];
    parts.blocks.forEach((b) => out.push(new shapes.MapBlock(Object.assign({ id: b.id, device: b.device, position: { x: b.x, y: b.y }, size: { width: b.w, height: b.h } }, markupOf(b.prims)))));
    out.push(staticCell(shapes, '__map-overlay', 2, parts.overlay));
    parts.wires.forEach((w) => out.push(new shapes.MapWire({
      id: w.id,
      group: w.group,
      linkId: w.linkId,
      devices: w.devices,
      source: endpoint(w.source),
      target: endpoint(w.target),
      vertices: w.points.slice(1, -1).map(([x, y]) => ({ x, y })),
      router: { name: 'normal' },
      connector: { name: 'rounded', args: { radius: CORNER } },
      attrs: { line: { class: w.classes.line }, stripe: { class: w.classes.stripe } },
      labels: labelMode === 'off' ? [] : labelsOf(w.tags)
    })));
    return out;
  }

  // Colour and kind of the map links after an edit in the wire list (the detail card reads the
  // model when it opens).
  function refresh(graph, scene, model) {
    const linkById = new Map(model.links.map((l) => [l.id, l]));
    scene.routes.forEach((r) => {
      const link = r.linkId ? linkById.get(r.linkId) : null;
      const cell = link ? graph.getCell(r.linkId) : null;
      if (!cell) return;
      const cls = P().wireClasses(r, link);
      cell.attr({ line: { class: cls.line }, stripe: { class: cls.stripe } });
    });
  }

  function setLabels(graph, scene, mode) {
    const blockById = new Map(scene.blocks.map((b) => [b.id, b]));
    scene.routes.forEach((r) => {
      const cell = graph.getCell(P().wireId(r));
      if (cell) cell.labels(mode === 'off' ? [] : labelsOf(P().endTags(r, blockById)));
    });
  }

  return { defineShapes, sheetSize, cells, refresh, setLabels };
})();
