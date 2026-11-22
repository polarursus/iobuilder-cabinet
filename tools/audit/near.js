// Distance between the two terminal points of every two-ended conductor and its 3D route, sorted
// by distance: shows which conductors are short bridges between neighbouring terminals.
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
const byId = new Map();
res.stubs.forEach((s) => { const id = s.meta.id; if (!byId.has(id)) byId.set(id, []); byId.get(id).push(s); });
const lenOf = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])); return L; };
const rows = [];
byId.forEach((st, id) => {
  if (st.length !== 2) return;
  const [s, o] = st;
  const at = s.meta.at, bt = o.meta.at;
  const d = Math.abs(at[0] - bt[0]) + Math.abs(at[1] - bt[1]) + Math.abs(at[2] - bt[2]);
  const r = W.cabinet3dRoute.route(net, cab, { tip: s.meta.tip, ref: devOf(s.meta.end) }, { tip: o.meta.tip, ref: devOf(o.meta.end) });
  const total = lenOf(r.points) + s.length + o.length;
  const w = W.data.wires.find((x) => x.id === id);
  rows.push({ id, a: s.meta.end, b: o.meta.end, dirA: s.label && s.label.dir, dirB: o.label && o.label.dir, d: Math.round(d), total: Math.round(total), stated: w ? w.length : '' });
});
rows.sort((x, y) => x.d - y.d).slice(0, 30).forEach((r) => console.log(`${r.id.padEnd(8)} ${r.a.padEnd(10)} (${r.dirA}) -> ${r.b.padEnd(10)} (${r.dirB})  terminals ${r.d} mm apart, 3D ${r.total} mm, list ${r.stated}`));
