// Polyline of the 3D route of given conductor ids, with each segment length.
const root = require('path').resolve(process.argv[2]);
const ids = process.argv.slice(3);
global.window = global;
const modules = require(root + '/tools/lib/modules.js');
['data.js', 'cabinet.js', 'cabinet-calc.js', 'model.js', 'bom-defaults.js', 'cabinet3d.js', 'cabinet3d-terminals.js', 'cabinet-ends.js', 'cabinet3d-entries.js', 'cabinet3d-wires.js', 'cabinet3d-route.js'].forEach((f) => require(modules.path(f)));
const W = global.Wiring;
const cab = W.cabinet;
const model = W.cabinet3d.layout(cab, W.cabinetCalc.compute(cab), W.data.devices);
const res = W.cabinet3dWires.layout(model, W.data, W.bomDefaults.extras || []);
const net = W.cabinet3dRoute.network(model);
const devOf = (r) => String(r || '').split('.')[0];
const F = model.frame;
console.log('frame', JSON.stringify({ W: F.W, H: F.H, plateZ: F.plateZ }));
net.ducts.forEach((d) => console.log('duct', d.id, 'axis', d.axis, d.a.map(Math.round).join(','), '->', d.b.map(Math.round).join(','), 'z', d.z));
ids.forEach((id) => {
  const st = res.stubs.filter((s) => s.meta.id === id);
  if (st.length < 2) { console.log(id, 'stubs', st.length); return; }
  const [s, o] = st;
  const box = (ref) => { const it = model.items.find((i) => i.ref === ref && i.meta && (i.meta.kind === 'device' || i.meta.kind === 'part')); return it ? `${it.box.min.map(Math.round)} .. ${it.box.max.map(Math.round)}` : '?'; };
  console.log(`\n${id}: ${s.meta.end} [${box(devOf(s.meta.end))}] -> ${o.meta.end} [${box(devOf(o.meta.end))}]`);
  console.log(`  stub A at ${s.meta.at.map(Math.round)} tip ${s.meta.tip.map(Math.round)} len ${Math.round(s.length)} ; stub B at ${o.meta.at.map(Math.round)} tip ${o.meta.tip.map(Math.round)} len ${Math.round(o.length)}`);
  const r = W.cabinet3dRoute.route(net, cab, { tip: s.meta.tip, ref: devOf(s.meta.end) }, { tip: o.meta.tip, ref: devOf(o.meta.end) });
  for (let i = 1; i < r.points.length; i++) {
    const a = r.points[i - 1], b = r.points[i];
    console.log(`  ${a.map(Math.round).join(',')} -> ${b.map(Math.round).join(',')}  ${Math.round(Math.hypot(...a.map((v, k) => v - b[k])))} mm`);
  }
});
