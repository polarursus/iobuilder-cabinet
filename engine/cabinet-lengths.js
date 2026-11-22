window.Wiring = window.Wiring || {};

// Lengths of the conductors from the cabinet 3D layout: a conductor runs from its terminal
// entry along its stub (cabinet3d-wires.js), the route between the stub tips and the other stub,
// bent at its corners, as the 3D view draws it (cabinet3d-route.js conductor): through the
// ducts at half their depth or, for a cable laid in free air, straight. A conductor in the wire
// ducts is cut to its route plus DUCT_SHARE of it (it does not lie straight in the duct) plus
// END_RESERVE at each end (the stripped end in the clamp and slack for one re-termination),
// rounded up to STEP; a bridge between neighbouring terminals is cut to its route plus its
// stripped ends, rounded up to BRIDGE_STEP. A factory cable needs its route plus DUCT_SHARE.
// Conductors with an end outside the enclosure or on a device without a place in the cabinet
// have no route. model.js takes the lengths of the lists, the purchasing list and the 3D view
// from here.
Wiring.cabinetLengths = (function () {
  'use strict';

  const L = Wiring.settings.merged('lengths', { ductShare: 0.1, endReserve: 50, strip: 10, step: 50, bridgeStep: 10 });
  const DUCT_SHARE = L.ductShare;
  const END_RESERVE = L.endReserve;
  const STRIP = L.strip;
  const STEP = L.step;
  const BRIDGE_STEP = L.bridgeStep;

  let table = null;
  let failed = false;

  const devOf = (ref) => String(ref || '').split('.')[0];

  // Millimetres up to the next step, in metres.
  const up = (mm, step) => Math.round(Math.ceil(mm / step - 1e-6) * step) / 1000;

  // Cut length in metres of a conductor with the given route in millimetres.
  function cutOf(mm, bridge) {
    return bridge ? up(mm + 2 * STRIP, BRIDGE_STEP) : up(mm * (1 + DUCT_SHARE) + 2 * END_RESERVE, STEP);
  }

  const endOf = (s) => ({ at: s.meta.at, tip: s.meta.tip, ref: devOf(s.meta.end), dir: s.meta.dir, exit: s.meta.exit, freeAir: s.meta.freeAir, type: s.meta.type, mm2: s.meta.mm2 });

  // { conductors: Map id -> { route, cut, bridge }, cables: Map cable id -> { route, cut, need,
  // complete } } in metres. conductors: wires, cores of 'cores' cables and 'bundle' cables by
  // model link id, bundle cores by 'CABLE/CORE'. A cable takes its longest conductor; complete
  // when every conductor of it has a route.
  function compute() {
    const cab = Wiring.cabinet;
    const model = Wiring.cabinet3d.layout(cab, Wiring.cabinetCalc.compute(cab), Wiring.data.devices);
    const stubs = Wiring.cabinet3dWires.layout(model, Wiring.data, (Wiring.bomDefaults || {}).extras || []).stubs;
    const net = Wiring.cabinet3dRoute.network(model);
    const byId = new Map();
    stubs.forEach((s) => {
      if (!byId.has(s.meta.id)) byId.set(s.meta.id, []);
      byId.get(s.meta.id).push(s);
    });
    // The far stub of a bundle core is the end of its cable at the far device.
    const partner = (s) => (byId.get(s.meta.id) || []).find((o) => o !== s && o.meta.end !== s.meta.end)
      || (s.meta.type === 'bundle core' ? (byId.get(s.meta.cableId) || []).find((o) => devOf(o.meta.end) === devOf(s.meta.other)) : null);
    const conductors = new Map();
    const perCable = new Map();
    byId.forEach((list, id) => {
      const a = list[0];
      const b = partner(a);
      const cableId = a.meta.cableId || null;
      if (cableId && !perCable.has(cableId)) perCable.set(cableId, { mm: 0, routed: 0 });
      if (!b) return;
      const run = Wiring.cabinet3dRoute.conductor(net, cab, endOf(a), endOf(b));
      const mm = run.length;
      conductors.set(id, { route: Math.round(mm) / 1000, cut: cutOf(mm, run.bridge), bridge: run.bridge });
      if (cableId) {
        const c = perCable.get(cableId);
        c.mm = Math.max(c.mm, mm);
        c.routed += 1;
      }
    });
    const cables = new Map();
    (Wiring.data.cables || []).forEach((c) => {
      const p = perCable.get(c.id);
      if (!p || !p.routed) return;
      const split = (c.cores || []).filter((k) => k.to).map((k) => `${c.id}/${k.core}`);
      const ids = c.mode === 'cores' ? (c.cores || []).map((k) => `${c.id}:${k.core}`) : (split.length ? split : [c.id]);
      cables.set(c.id, {
        route: Math.round(p.mm) / 1000,
        cut: cutOf(p.mm, false),
        need: up(p.mm * (1 + DUCT_SHARE), 10),
        complete: ids.every((id) => conductors.has(id))
      });
    });
    return { conductors, cables };
  }

  // The lengths of the cabinet in cabinet.js, computed on the first call; null when the 3D
  // layout is not loaded or fails (the lists then keep the lengths of data.js).
  function lengths() {
    if (!Wiring.settings.hasLayout()) return null;
    if (!table && !failed && Wiring.cabinet3d && Wiring.cabinet && Wiring.cabinetCalc && Wiring.cabinet3dWires && Wiring.cabinet3dRoute) {
      try {
        table = compute();
      } catch (err) {
        failed = true;
        console.error('Cabinet lengths failed', err);
      }
    }
    return table;
  }

  return { lengths, cutOf, DUCT_SHARE, END_RESERVE, STRIP };
})();
