// Routed length of every conductor in the 3D model (cabinet3d-route.js, the same function the
// 3D view draws with) against the length in data.js. Usage: node audit.js <root> -> JSON
const root = require('path').resolve(process.argv[2]);
global.window = global;
const modules = require(root + '/tools/lib/modules.js');
['data.js', 'cabinet.js', 'cabinet-calc.js', 'model.js', 'bom-defaults.js', 'cabinet3d.js', 'cabinet3d-terminals.js', 'cabinet-ends.js', 'cabinet3d-entries.js', 'cabinet3d-wires.js', 'cabinet3d-route.js'].forEach((f) => require(modules.path(f)));
const W = global.Wiring;
const cab = W.cabinet;
const model = W.cabinet3d.layout(cab, W.cabinetCalc.compute(cab), W.data.devices);
const res = W.cabinet3dWires.layout(model, W.data, W.bomDefaults.extras || []);
const net = W.cabinet3dRoute.network(model);
const devOf = (r) => String(r || '').split('.')[0];
const placed = new Set(model.items.filter((it) => it.meta && it.meta.kind !== 'clearance').map((it) => it.ref).filter(Boolean));
const byId = new Map();
res.stubs.forEach((s) => { const id = s.meta.id; if (!byId.has(id)) byId.set(id, []); byId.get(id).push(s); });
const partner = (s) => (byId.get(s.meta.id) || []).find((o) => o !== s && o.meta.end !== s.meta.end)
  || (s.meta.type === 'bundle core' ? (byId.get(s.meta.cableId) || []).find((o) => devOf(o.meta.end) === devOf(s.meta.other)) : null) || null;
const lenOf = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])); return L; };
const out = {};
byId.forEach((stubs, id) => {
  const s = stubs[0];
  const other = partner(s);
  const outside = !other && !placed.has(devOf(s.meta.other));
  const r = W.cabinet3dRoute.route(net, cab, { tip: s.meta.tip, ref: devOf(s.meta.end) }, other ? { tip: other.meta.tip, ref: devOf(other.meta.end) } : null);
  const route = lenOf(r.points);
  const stubA = s.length || 0;
  const stubB = other ? other.length || 0 : 0;
  out[id] = { id, tag: s.meta.tag, type: s.meta.type, cableId: s.meta.cableId || null, a: s.meta.end, b: other ? other.meta.end : s.meta.other, outside, unplacedFar: !other && !outside, stubs: stubs.length,
    route: Math.round(route), stubA: Math.round(stubA), stubB: Math.round(stubB), total: Math.round(route + stubA + stubB), ducts: r.ducts, stated: s.meta.length };
});
console.log(JSON.stringify(out));
