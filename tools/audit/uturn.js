// Ends whose stub leaves up (down) while the route heads down (up) from the tip: the conductor
// must turn back past its own terminal. Usage: node uturn.js <root>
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
let ends = 0, vertical = 0; const back = [], kinds = {};
byId.forEach((list, id) => {
  if (list.length !== 2) return;
  const [a, b] = list;
  const r = W.cabinet3dRoute.route(net, cab, endOf(a), endOf(b));
  const pts = r.points;
  [[a, pts, 1], [b, pts.slice().reverse(), 1]].forEach(([s, p]) => {
    ends++;
    const sy = s.meta.dir[1];
    if (Math.abs(sy) < 0.1) return;
    vertical++;
    // y of the first route point on a duct centre line, against the tip
    const onDuct = (q) => net.ducts.some((d) => Math.abs(q[2] - d.z) < 0.01 && (d.axis === 0 ? Math.abs(q[1] - d.a[1]) < 0.01 && q[0] >= d.a[0] - 0.01 && q[0] <= d.b[0] + 0.01 : Math.abs(q[0] - d.a[0]) < 0.01 && q[1] >= d.a[1] - 0.01 && q[1] <= d.b[1] + 0.01));
    const hit = p.find((q, i) => i > 0 && onDuct(q));
    if (!hit) return;
    const dy = Math.abs(hit[1] - p[0][1]) > 0.5 ? hit[1] - p[0][1] : 0;
    const k = s.meta.where.replace(/^-\S+ /, '').replace(/,.*$/, '');
    if (dy && Math.sign(dy) !== Math.sign(sy)) { back.push(`${id}@${s.meta.end} (${s.meta.where}) stub ${sy > 0 ? 'up' : 'down'}, route ${dy > 0 ? 'up' : 'down'}`); kinds[k] = (kinds[k] || 0) + 1; }
  });
});
console.log(`ends ${ends}, leaving up or down ${vertical}, turning back ${back.length}`);
console.log(back.join('\n'));
