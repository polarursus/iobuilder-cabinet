// Checks the 3D conductor routes (cabinet3d-route.js) for every wire stub: orthogonal, from tip
// to partner tip (or out through the slot), never behind the mounting plate, and how many
// segments pass through other components. Usage: node routes3d.js <root>
const root = require('path').resolve(process.argv[2]);
global.window = global;
const modules = require(root + '/tools/lib/modules.js');
['data.js', 'cabinet.js', 'cabinet-calc.js', 'model.js', 'bom-defaults.js', 'cabinet3d.js', 'cabinet3d-terminals.js', 'cabinet-ends.js', 'cabinet3d-entries.js', 'cabinet3d-wires.js', 'cabinet3d-route.js'].forEach((f) => require(modules.path(f)));
const W = global.Wiring;
const cab = W.cabinet;
const model = W.cabinet3d.layout(cab, W.cabinetCalc.compute(cab), W.data.devices);
const res = W.cabinet3dWires.layout(model, W.data, W.bomDefaults.extras || []);
const net = W.cabinet3dRoute.network(model);
console.log('ducts', net.ducts.map((d) => `${d.id} axis ${d.axis} ${d.a.map(Math.round)} - ${d.b.map(Math.round)} pts ${d.points.length}`).join(' | '), 'joins', net.joins.length);
const devOf = (r) => String(r || '').split('.')[0];
const placed = new Set(model.items.filter((it) => it.meta && it.meta.kind !== 'clearance').map((it) => it.ref).filter(Boolean));
const solids = model.items.filter((it) => it.meta && (it.meta.kind === 'device' || it.meta.kind === 'part') && it.style !== 'ghost' && !it.meta.jumper);
const F = model.frame;
const plateBox = model.items.find((it) => it.kind === 'plate').box;
const byId = new Map();
res.stubs.forEach((s) => { const id = s.meta.id; if (!byId.has(id)) byId.set(id, []); byId.get(id).push(s); });
const partner = (s) => (byId.get(s.meta.id) || []).find((o) => o !== s && o.meta.end !== s.meta.end)
  || (s.meta.type === 'bundle core' ? (byId.get(s.meta.cableId) || []).find((o) => devOf(o.meta.end) === devOf(s.meta.other)) : null) || null;
const segHits = (a, b, box, shrink) => {
  const lo = box.min.map((v) => v + shrink), hi = box.max.map((v) => v - shrink);
  const mn = a.map((v, i) => Math.min(v, b[i])), mx = a.map((v, i) => Math.max(v, b[i]));
  return [0, 1, 2].every((i) => mn[i] < hi[i] && mx[i] > lo[i]);
};
let bad = 0, nonOrtho = 0, behind = 0, through = 0, outside = 0, noPartner = 0, total = 0;
const throughList = new Map();
res.stubs.forEach((s) => {
  const other = partner(s);
  const out = !other && !placed.has(devOf(s.meta.other));
  if (!other && !out) noPartner++;
  if (out) outside++;
  const r = W.cabinet3dRoute.route(net, cab, { tip: s.meta.tip, ref: devOf(s.meta.end), at: s.meta.at, dir: s.meta.dir, freeAir: s.meta.freeAir }, other ? { tip: other.meta.tip, ref: devOf(other.meta.end), at: other.meta.at, dir: other.meta.dir, freeAir: other.meta.freeAir } : null);
  const pts = r.points;
  total++;
  if (Math.hypot(...pts[0].map((v, i) => v - s.meta.tip[i])) > 0.01) bad++;
  if (other && Math.hypot(...pts[pts.length - 1].map((v, i) => v - other.meta.tip[i])) > 0.01) bad++;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const changed = [0, 1, 2].filter((k) => Math.abs(a[k] - b[k]) > 0.01).length;
    if (changed > 1) nonOrtho++;
    // Behind the plate: a segment with z below the plate front inside the plate's x/y extent.
    const zmin = Math.min(a[2], b[2]);
    if (zmin < F.plateZ - 0.01 && segHits(a, b, { min: [plateBox.min[0], plateBox.min[1], -1000], max: [plateBox.max[0], plateBox.max[1], F.plateZ] }, 0.01)) behind++;
    const own = new Set([devOf(s.meta.end), other ? devOf(other.meta.end) : '']);
    solids.forEach((it) => {
      if (own.has(it.ref)) return;
      if (segHits(a, b, it.box, 0.5)) { through++; const k = `${it.ref || it.meta.part}`; throughList.set(k, (throughList.get(k) || []).concat(`${s.meta.tag}@${s.meta.end}`)); }
    });
  }
});
console.log(`routes ${total}, endpoint mismatches ${bad}, non-orthogonal segments ${nonOrtho}, behind the plate ${behind}, outside far ends ${outside}, inside far ends without stub ${noPartner}`);
console.log(`segments through other components: ${through}`);
[...throughList.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([k, v]) => console.log(`  ${k}: ${v.length} (${[...new Set(v)].slice(0, 8).join(', ')})`));
// Self-test of the box test: a segment straight through -TB1 must count.
const tb1 = solids.find((it) => it.ref === 'TB1');
const c = tb1.box.min.map((v, i) => (v + tb1.box.max[i]) / 2);
console.log('self-test through TB1:', segHits([c[0] - 100, c[1], c[2]], [c[0] + 100, c[1], c[2]], tb1.box, 0.5));
