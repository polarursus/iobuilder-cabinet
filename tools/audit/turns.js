// For every conductor end: the stub direction against the first move of the route off its tip
// (reversal = the route runs back along the stub). Usage: node turns.js <root>
const root = require('path').resolve(process.argv[2]);
const modules = require(root + '/tools/lib/modules.js');
global.window = global;
['data.js', 'cabinet.js', 'cabinet-calc.js', 'model.js', 'bom-defaults.js', 'cabinet3d.js', 'cabinet3d-terminals.js', 'cabinet-ends.js', 'cabinet3d-entries.js', 'cabinet3d-wires.js', 'cabinet3d-route.js'].forEach((f) => require(modules.path(f)));
const W = global.Wiring, cab = W.cabinet;
const model = W.cabinet3d.layout(cab, W.cabinetCalc.compute(cab), W.data.devices);
const stubs = W.cabinet3dWires.layout(model, W.data, W.bomDefaults.extras || []).stubs;
const net = W.cabinet3dRoute.network(model);
const devOf = (r) => String(r || '').split('.')[0];
const byId = new Map();
stubs.forEach((s) => { if (!byId.has(s.meta.id)) byId.set(s.meta.id, []); byId.get(s.meta.id).push(s); });
const endOf = (s) => ({ tip: s.meta.tip, ref: devOf(s.meta.end), at: s.meta.at, dir: s.meta.dir, freeAir: s.meta.freeAir });
const norm = (v) => { const l = Math.hypot(...v); return l ? v.map((x) => x / l) : v; };
let ends = 0; const rev = [], side = [], fwd = [];
byId.forEach((list, id) => {
  if (list.length !== 2) return;
  const [a, b] = list;
  const r = W.cabinet3dRoute.route(net, cab, endOf(a), endOf(b));
  const pts = r.points;
  [[a, pts[0], pts[1]], [b, pts[pts.length - 1], pts[pts.length - 2]]].forEach(([s, p0, p1]) => {
    if (!p1) return;
    ends++;
    const d = norm(s.meta.dir), m = norm(p1.map((v, i) => v - p0[i]));
    const dot = d[0] * m[0] + d[1] * m[1] + d[2] * m[2];
    const rec = `${id}@${s.meta.end} stub ${d.map((v) => v.toFixed(2))} first ${m.map((v) => v.toFixed(2))} len ${Math.round(Math.hypot(...p1.map((v, i) => v - p0[i])))}`;
    if (dot < -0.5) rev.push(rec); else if (dot < 0.5) side.push(rec); else fwd.push(rec);
  });
});
console.log(`ends ${ends}: reversal ${rev.length}, sideways ${side.length}, onward ${fwd.length}`);
console.log('REV\n' + rev.slice(0, 25).join('\n'));
console.log('SIDE sample\n' + side.slice(0, 8).join('\n'));
