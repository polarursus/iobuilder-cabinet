window.Wiring = window.Wiring || {};

// Overview connection map: runs placement, attach points, routing and lanes, and returns the
// whole map in pixels, ready to draw. The geometry depends only on data.js, cabinet.js and the
// BOM extras, so it is built once per page; wire colours come from the model when drawn.
// options (sheets.js, sheet 1 'map'): scale = pixels per millimetre, pad = border in pixels,
// outside / graph / lanes = settings of map-outside.js, map-graph.js and map-lanes.js.
Wiring.mapScene = (function () {
  'use strict';

  const DEFAULTS = { scale: 4, pad: 30 };
  let cache = null;

  function routeOrder(conductors, endIndex) {
    const dist = (c) => {
      const a = endIndex.get(c.a);
      const b = endIndex.get(c.b);
      return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    };
    return conductors.map((c, i) => i).sort((i, j) => dist(conductors[i]) - dist(conductors[j]) || i - j);
  }

  function rectPx(T, r) {
    const x = T.x(r.x);
    const y = T.y(r.y);
    return { x, y, w: T.x(r.x + r.w) - x, h: T.y(r.y + r.h) - y };
  }

  function build(data, cab, extras, options) {
    const opt = Object.assign({}, DEFAULTS, options || {});
    const calc = Wiring.cabinetCalc.compute(cab);
    const layout = Wiring.mapBlocks.build(data, cab, calc);
    Wiring.mapOutside.place(layout, data, Wiring.cabinetEnds.collectEnds(data), opt.outside);
    const endsInfo = Wiring.mapEnds.build(layout, data, extras || []);
    const g = Wiring.mapGraph.build(layout, endsInfo, opt.graph);
    const endIndex = new Map(endsInfo.ends.map((e) => [e.id, e]));
    const lanesOpt = Object.assign({ scale: opt.scale }, opt.lanes || {});
    const widthOf = (c) => (c.type === 'bundle' ? lanesOpt.widthBundle || Wiring.mapLanes.DEFAULTS.widthBundle : lanesOpt.widthWire || Wiring.mapLanes.DEFAULTS.widthWire);
    const routes = endsInfo.conductors.map((c) => ({ conductor: c, nodes: null, width: widthOf(c) }));
    const warnings = layout.warnings.concat(endsInfo.warnings, g.warnings);
    routeOrder(endsInfo.conductors, endIndex).forEach((i) => {
      const c = endsInfo.conductors[i];
      routes[i].nodes = Wiring.mapGraph.route(g, c.a, c.b);
      if (!routes[i].nodes) warnings.push({ level: 'warn', text: `${c.tag}: no route found on the overview map.` });
    });
    const lanes = Wiring.mapLanes.assign(g, routes, layout, endsInfo, lanesOpt);
    const T = { x: (v) => lanes.X(v) + opt.pad, y: (v) => lanes.Y(v) + opt.pad };
    const pt = (p) => [T.x(p.x), T.y(p.y)];
    const shift = (pts) => pts.map(([x, y]) => [x + opt.pad, y + opt.pad]);

    const blocks = layout.blocks.map((b) => Object.assign({}, b, rectPx(T, b)));
    const blockById = new Map(blocks.map((b) => [b.id, b]));
    const scene = {
      width: Math.ceil(T.x(g.box.x1) + opt.pad),
      height: Math.ceil(T.y(g.box.y1) + opt.pad),
      scale: opt.scale,
      enclosure: rectPx(T, { x: 0, y: 0, w: layout.enclosure.w, h: layout.enclosure.h }),
      plate: rectPx(T, layout.plate),
      ducts: layout.ducts.map((d) => Object.assign({ id: d.id, axis: d.axis, size: d.size }, rectPx(T, d))),
      rails: layout.rails.map((r) => ({ id: r.id, x: T.x(r.x), x2: T.x(r.x + r.length), y: T.y(r.y), h: T.y(r.y + 17.5) - T.y(r.y - 17.5) })),
      entries: layout.entries.map((e) => Object.assign({}, e, rectPx(T, e))),
      openings: layout.openings.map(([a, b]) => [T.x(a), T.x(b)]),
      walls: layout.walls.map((w) => rectPx(T, w)),
      bands: Object.entries(layout.bands).filter(([, d]) => d > 0).map(([side, d]) => Object.assign({ side }, rectPx(T, {
        left: { x: -d, y: 0, w: d, h: layout.enclosure.h },
        right: { x: layout.enclosure.w, y: 0, w: d, h: layout.enclosure.h },
        top: { x: 0, y: -d, w: layout.enclosure.w, h: d }
      }[side]))),
      groups: layout.groups.map((gr) => ({ device: gr.device, x: T.x(gr.x1), x2: T.x(gr.x2), top: T.y(gr.top), bottom: T.y(gr.bottom), railY: T.y(gr.railY), blockIds: gr.blockIds })),
      jumpers: layout.jumpers.map((j) => ({ key: j.key, device: j.device, x1: T.x(j.x1), x2: T.x(j.x2), y: T.y(j.y) })),
      blocks,
      pins: endsInfo.pins.map((p) => Object.assign({}, p, { x: T.x(p.x), y: T.y(p.y) })),
      routes: [],
      warnings,
      stats: { tracks: [...lanes.tracks.values()].map((t) => ({ key: t.key, lanes: t.lanes, band: t.px })), stretchX: lanes.X.extraTotal, stretchY: lanes.Y.extraTotal }
    };
    const deviceOf = (endId) => {
      const e = endIndex.get(endId);
      return e ? e.device : '';
    };
    const anchor = (endId) => {
      const e = endIndex.get(endId);
      const [x, y] = pt(e);
      const b = e.blockId ? blockById.get(e.blockId) : null;
      return { endId, blockId: b ? b.id : null, x, y, dx: b ? x - b.x : 0, dy: b ? y - b.y : 0, dir: e.dir };
    };
    routes.forEach((route, i) => {
      const pts = lanes.polylines[i];
      if (!pts) return;
      const c = route.conductor;
      scene.routes.push({
        id: c.id, linkId: c.linkId, group: c.group, type: c.type, kind: c.kind, color: c.color, mm2: c.mm2, tag: c.tag, fn: c.fn,
        from: c.from, to: c.to, devices: [deviceOf(c.a), deviceOf(c.b)], source: anchor(c.a), target: anchor(c.b), points: shift(pts)
      });
    });
    endsInfo.combs.forEach((comb) => comb.pieces.forEach((piece) => {
      const src = piece.src;
      const pts = piece.points.map(pt);
      scene.routes.push({
        id: piece.conductor, linkId: null, group: comb.group, type: 'bundle core', kind: 'bundle', color: 'CORE', mm2: src.mm2, tag: src.tag, fn: src.fn,
        from: src.from, to: src.to, devices: [deviceOf(piece.endId), ''], source: anchor(piece.endId), target: { endId: null, blockId: null, x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] }, points: pts
      });
    }));
    return scene;
  }

  // The scene for the current data, built on first use.
  function get(options) {
    const data = Wiring.data;
    const cab = Wiring.cabinet;
    const extras = (Wiring.bomDefaults || {}).extras || [];
    const key = JSON.stringify(options || {});
    if (!cache || cache.data !== data || cache.cab !== cab || cache.key !== key) {
      cache = { data, cab, key, scene: build(data, cab, extras, options) };
    }
    return cache.scene;
  }

  // Notes of the map sheet among sheetDefs (devices it cannot place, conductors it cannot
  // draw) for the page's warning list; a map that cannot be built is one error.
  function warningsFor(sheetDefs) {
    const def = sheetDefs.find((s) => s.map);
    if (!def) return [];
    try {
      return get(def.map).warnings;
    } catch (err) {
      return [{ level: 'error', text: `Overview map could not be built (${err.message}); sheet ${def.id} shows the plain overview.` }];
    }
  }

  return { build, get, warningsFor };
})();
