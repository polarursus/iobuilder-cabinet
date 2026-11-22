// Clamp assignment optimizer (offline): for every terminal block with clamps (cabinet.js), tries
// every order of its clamp entries and keeps the one with the shortest total length of the
// conductors that end on it (cabinet3d-route.js conductor, bends included). Two passes, as the
// far ends move too. Usage: node clampopt.js <root> [skipRef,...]  -> JSON proposals
const root = require('path').resolve(process.argv[2]);
const skip = new Set((process.argv[3] || '').split(',').filter(Boolean));
const modules = require(root + '/tools/lib/modules.js');
global.window = global;
['data.js', 'cabinet.js', 'cabinet-calc.js', 'model.js', 'bom-defaults.js', 'cabinet3d.js', 'cabinet3d-terminals.js', 'cabinet-ends.js', 'cabinet3d-entries.js', 'cabinet3d-wires.js', 'cabinet3d-route.js'].forEach((f) => require(modules.path(f)));
const W = global.Wiring, cab = W.cabinet;
const devOf = (r) => String(r || '').split('.')[0];
const endOf = (s) => ({ at: s.meta.at, tip: s.meta.tip, ref: devOf(s.meta.end), dir: s.meta.dir, exit: s.meta.exit, freeAir: s.meta.freeAir, type: s.meta.type, mm2: s.meta.mm2 });
function evaluate(ids) {
  const model = W.cabinet3d.layout(cab, W.cabinetCalc.compute(cab), W.data.devices);
  const stubs = W.cabinet3dWires.layout(model, W.data, W.bomDefaults.extras || []).stubs;
  const net = W.cabinet3dRoute.network(model);
  const byId = new Map();
  stubs.forEach((s) => { if (!byId.has(s.meta.id)) byId.set(s.meta.id, []); byId.get(s.meta.id).push(s); });
  const partner = (s) => (byId.get(s.meta.id) || []).find((o) => o !== s && o.meta.end !== s.meta.end)
    || (s.meta.type === 'bundle core' ? (byId.get(s.meta.cableId) || []).find((o) => devOf(o.meta.end) === devOf(s.meta.other)) : null);
  let total = 0;
  ids.forEach((id) => {
    const list = byId.get(id) || [];
    const a = list[0];
    if (!a) return;
    const b = partner(a);
    total += W.cabinet3dRoute.conductor(net, cab, endOf(a), b ? endOf(b) : null).length;
  });
  return total;
}
function perms(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const out = [];
  arr.forEach((x, i) => perms(arr.slice(0, i).concat(arr.slice(i + 1))).forEach((p) => out.push([x].concat(p))));
  return out;
}
// Conductor ids that end on the pins of an item.
const ends = W.cabinetEnds.collectEnds(W.data);
function idsOn(ref, pins) {
  return [...new Set(ends.filter((e) => devOf(e.at) === ref && pins.includes(String(e.at).slice(ref.length + 1))).map((e) => e.id))];
}
const items = [];
cab.rails.forEach((r) => r.items.forEach((it) => { if (it.ref && (it.clamps || []).length > 1 && !skip.has(it.ref)) items.push({ rail: r.id, it }); }));
const changes = new Map();
for (let pass = 0; pass < 2; pass++) {
  items.forEach(({ rail, it }) => {
    const ids = idsOn(it.ref, it.clamps.filter(Boolean));
    if (!ids.length) return;
    const original = it.clamps.slice();
    let best = { order: original, len: evaluate(ids) };
    const base = best.len;
    const seen = new Set([original.join('|')]);
    perms(original).forEach((p) => {
      const key = p.join('|');
      if (seen.has(key)) return;
      seen.add(key);
      it.clamps = p;
      const len = evaluate(ids);
      if (len < best.len - 15) best = { order: p, len };
    });
    it.clamps = best.order;
    if (best.order !== original) {
      const k = `${rail} ${it.ref} ${it.term}`;
      const prev = changes.get(k);
      changes.set(k, { rail, ref: it.ref, term: it.term, part: it.part, from: prev ? prev.from : original, to: best.order, ids, saved: Math.round((prev ? prev.saved : 0) + base - best.len) });
    }
  });
}
console.log(JSON.stringify([...changes.values()], null, 1));
