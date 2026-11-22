window.Wiring = window.Wiring || {};

// Running bill of materials for the wiring: single-core wire per type, cross-section and
// colour (with on-hand stock), cables, ferrules, ring lugs, markers and the cabinet hardware.
Wiring.materials = (function () {
  'use strict';

  const FERRULE_RESERVE = Wiring.settings.get('purchasing.ferruleReserve', 1.2);
  // Ring lugs: a few extra of each size for trial crimps.
  const LUG_SPARE = Wiring.settings.get('purchasing.lugSpare', 3);

  function wireRows(model, state) {
    return model.stock.map((g) => {
      const onHand = Number(state.stock[g.key]) || 0;
      return Object.assign({}, g, { onHand, toOrder: Math.max(0, Math.ceil(g.required - onHand)) });
    });
  }

  function cableRows(model) {
    return model.cables.map((c) => ({
      id: c.id,
      name: c.name,
      spec: c.spec,
      length: Number(c.length) || 0,
      soldPerMetre: c.sold === 'm',
      state: c.state,
      toBuy: c.state === 'proposed'
    }));
  }

  function markerCounts(model) {
    const singles = model.links.filter((l) => l.type === 'wire' && l.valid).length;
    const coreEnds = model.links
      .filter((l) => l.type === 'core' && l.valid)
      .reduce((a, l) => a + (l.ferrules.from ? 1 : 0) + (l.ferrules.to ? 1 : 0), 0) + (model.bundleCoreEnds || 0);
    return [
      { item: 'Wire markers, both ends of every single wire', count: singles * 2 },
      { item: 'Core markers where cable cores land on terminals', count: coreEnds },
      { item: 'Cable markers, both ends of every cable', count: model.cables.length * 2 }
    ];
  }

  function fuseRows(cabinet) {
    const groups = new Map();
    cabinet.fuses.forEach((f) => {
      const g = groups.get(f.rating) || { rating: f.rating, refs: [], count: 0 };
      g.refs.push(f.ref);
      g.count += 1;
      groups.set(f.rating, g);
    });
    return [...groups.values()].map((g) => Object.assign(g, { spare: 1 }));
  }

  function compute(model, calc, cabinet, state) {
    return {
      wires: wireRows(model, state),
      cables: cableRows(model),
      ferrules: model.ferrules.map((f) => Object.assign({}, f, { order: Math.ceil(f.count * FERRULE_RESERVE) })),
      lugs: (model.lugs || []).map((g) => Object.assign({}, g, { spare: LUG_SPARE, order: g.count + LUG_SPARE })),
      markers: markerCounts(model),
      terminals: calc.materials.parts,
      rail: { total: calc.materials.railTotal, pieces: calc.materials.railPieces, bars: calc.materials.railBars, stock: cabinet.stockLengths.rail, count: cabinet.rails.length },
      ducts: calc.materials.ducts.map((d) => Object.assign({}, d, { stock: cabinet.stockLengths.duct })),
      fuses: fuseRows(cabinet),
      enclosure: cabinet.enclosure.part
    };
  }

  return { compute };
})();
