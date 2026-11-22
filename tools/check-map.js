// Checks the geometry of the overview connection map (sheet 1) built from data.js and
// cabinet.js: every conductor end drawn, lines orthogonal, no two conductors on top of each
// other, no conductor through a block it does not connect to, and the number of crossings.
// Usage: node tools/check-map.js [--json scene.json] [--svg map.svg]   (exit code 1 on errors)
'use strict';

const fs = require('fs');
const path = require('path');

const modules = require('./lib/modules.js');
global.window = global;
['data.js', 'sheets.js', 'cabinet.js', 'sheet-frame.js', 'model.js', 'cabinet-calc.js', 'bom-defaults.js', 'cabinet3d-terminals.js', 'cabinet-ends.js',
  'map-blocks.js', 'map-outside.js', 'map-ends.js', 'map-graph.js', 'map-stretch.js', 'map-lanes.js', 'map-scene.js', 'map-parts.js', 'map-view.js']
  .forEach((f) => require(modules.path(f)));
const W = global.Wiring;

const TOL = 0.5;

function segmentsOf(route, errors) {
  const segs = [];
  for (let i = 1; i < route.points.length; i++) {
    const [x1, y1] = route.points[i - 1];
    const [x2, y2] = route.points[i];
    if (Math.abs(x1 - x2) < 1e-6 && Math.abs(y1 - y2) < 1e-6) continue;
    if (Math.abs(x1 - x2) > 1e-6 && Math.abs(y1 - y2) > 1e-6) {
      errors.push(`${route.tag}: segment ${i} is not orthogonal`);
      continue;
    }
    const h = Math.abs(y1 - y2) < 1e-6;
    segs.push({ route, i, last: route.points.length - 1, h, c: h ? y1 : x1, a: h ? Math.min(x1, x2) : Math.min(y1, y2), b: h ? Math.max(x1, x2) : Math.max(y1, y2), x1, y1, x2, y2 });
  }
  return segs;
}

function widthOf(route) {
  return route.type === 'bundle' ? 6.5 : 2.2;
}

function check(scene, model) {
  const errors = [];
  const notes = [];
  const routes = scene.routes;
  const byLink = new Map();
  routes.forEach((r) => { if (r.linkId) byLink.set(r.linkId, r); });
  model.links.filter((l) => l.valid).forEach((l) => {
    if (!byLink.has(l.id)) errors.push(`${l.tag}: model link not drawn`);
  });
  // Every conductor end of data.js: a route end on its pin, or a fan of a split cable.
  const ends = W.cabinetEnds.collectEnds(W.data);
  const drawnEnds = new Map();
  routes.forEach((r) => [r.source, r.target].forEach((e) => {
    if (e.endId) drawnEnds.set(`${r.id}|${e.x.toFixed(2)}|${e.y.toFixed(2)}`, true);
  }));
  const endCount = new Map();
  routes.forEach((r) => {
    const own = r.type === 'bundle core' ? 1 : 2;
    endCount.set(r.id, (endCount.get(r.id) || 0) + own);
  });
  const expected = new Map();
  ends.forEach((e) => expected.set(e.id, (expected.get(e.id) || 0) + 1));
  expected.forEach((n, id) => {
    const drawn = endCount.get(id) || 0;
    const route = routes.find((r) => r.id === id);
    const split = route && route.type === 'bundle' && n === 1;
    if (drawn < n || (!split && drawn !== n)) errors.push(`${id}: ${n} ends in data.js, ${drawn} drawn`);
  });
  routes.forEach((r) => {
    const [sx, sy] = r.points[0];
    const [tx, ty] = r.points[r.points.length - 1];
    if (Math.abs(sx - r.source.x) > 1e-6 || Math.abs(sy - r.source.y) > 1e-6) errors.push(`${r.tag}: line does not start on its end`);
    if (Math.abs(tx - r.target.x) > 1e-6 || Math.abs(ty - r.target.y) > 1e-6) errors.push(`${r.tag}: line does not end on its end`);
  });

  const segs = routes.flatMap((r) => segmentsOf(r, errors));
  let overlaps = 0;
  let close = 0;
  let crossings = 0;
  let touches = 0;
  const sameGroup = (p, q) => p.route.group === q.route.group;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    for (let j = i + 1; j < segs.length; j++) {
      const t = segs[j];
      if (s.route === t.route) continue;
      if (s.h === t.h) {
        const lo = Math.max(s.a, t.a);
        const hi = Math.min(s.b, t.b);
        if (hi - lo <= TOL) continue;
        const d = Math.abs(s.c - t.c);
        if (d < TOL) {
          if (sameGroup(s, t)) continue;
          overlaps += 1;
          errors.push(`overlap: ${s.route.tag} and ${t.route.tag} share ${(hi - lo).toFixed(1)} px of line`);
        } else if (d < (widthOf(s.route) + widthOf(t.route)) / 2 + 0.6 && !sameGroup(s, t)) {
          close += 1;
          notes.push(`close: ${s.route.tag} and ${t.route.tag} run ${d.toFixed(1)} px apart for ${(hi - lo).toFixed(1)} px`);
        }
        continue;
      }
      const hs = s.h ? s : t;
      const vs = s.h ? t : s;
      const x = vs.c;
      const y = hs.c;
      const inH = x > hs.a + TOL && x < hs.b - TOL;
      const inV = y > vs.a + TOL && y < vs.b - TOL;
      const onH = x >= hs.a - TOL && x <= hs.b + TOL;
      const onV = y >= vs.a - TOL && y <= vs.b + TOL;
      if (inH && inV) crossings += 1;
      else if (onH && onV && (inH || inV) && !sameGroup(s, t)) {
        touches += 1;
        errors.push(`touch: ${s.route.tag} ends on ${t.route.tag}`);
      }
    }
  }

  // Blocks a line may enter: the blocks of its own two ends, and only on its stub, the moves
  // from its end until it first leaves that block (a comb leg may step across inside its block).
  const insideOf = (b, p) => p[0] > b.x + TOL && p[0] < b.x + b.w - TOL && p[1] > b.y + TOL && p[1] < b.y + b.h - TOL;
  const stubMoves = (pts, b) => {
    let k = 1;
    while (k < pts.length - 1 && insideOf(b, pts[k])) k++;
    return k;
  };
  let through = 0;
  scene.blocks.filter((b) => b.obstacle).forEach((b) => {
    segs.forEach((s) => {
      const r = s.route;
      const fromOwn = r.source.blockId === b.id && s.i <= stubMoves(r.points, b);
      const toOwn = r.target.blockId === b.id && s.i > s.last - stubMoves(r.points.slice().reverse(), b);
      const own = fromOwn || toOwn;
      if (own) return;
      const ax = Math.min(s.x1, s.x2);
      const bx = Math.max(s.x1, s.x2);
      const ay = Math.min(s.y1, s.y2);
      const by = Math.max(s.y1, s.y2);
      if (bx > b.x + TOL && ax < b.x + b.w - TOL && by > b.y + TOL && ay < b.y + b.h - TOL) {
        through += 1;
        errors.push(`through: ${r.tag} passes through ${b.label || b.id}`);
      }
    });
  });
  (scene.walls || []).forEach((w) => {
    segs.forEach((s) => {
      const ax = Math.min(s.x1, s.x2);
      const bx = Math.max(s.x1, s.x2);
      const ay = Math.min(s.y1, s.y2);
      const by = Math.max(s.y1, s.y2);
      if (bx > w.x + TOL && ax < w.x + w.w - TOL && by > w.y + TOL && ay < w.y + w.h - TOL) {
        through += 1;
        errors.push(`through: ${s.route.tag} crosses the enclosure outline outside an entry`);
      }
    });
  });

  const pinKeys = new Map();
  scene.pins.forEach((p) => {
    const key = `${p.x.toFixed(1)}|${p.y.toFixed(1)}`;
    if (pinKeys.has(key)) errors.push(`pins on top of each other: ${pinKeys.get(key)} and ${p.id}`);
    pinKeys.set(key, p.id);
  });
  return { errors, notes, stats: { routes: routes.length, segments: segs.length, overlaps, close, crossings, touches, through } };
}

function main() {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : null;
  };
  const state = W.model.emptyState();
  const model = W.model.build(W.data, W.sheets, state);
  const sheet = W.sheets.find((s) => s.map);
  const t0 = Date.now();
  const scene = W.mapScene.build(W.data, W.cabinet, W.bomDefaults.extras, sheet ? sheet.map : {});
  const ms = Date.now() - t0;
  const res = check(scene, model);
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(scene));
  if (opt('--svg')) {
    const svg = require('./map-svg.js').render(scene, model, fs.readFileSync(path.join(__dirname, '..', 'css', 'wiring.css'), 'utf8'));
    fs.writeFileSync(opt('--svg'), svg);
  }
  console.log(`overview map: ${scene.width} x ${scene.height} px, built in ${ms} ms`);
  console.log(`routes ${res.stats.routes} (segments ${res.stats.segments}), crossings ${res.stats.crossings}`);
  console.log(`overlaps ${res.stats.overlaps}, touches ${res.stats.touches}, through blocks or walls ${res.stats.through}, closer than the line width ${res.stats.close}`);
  console.log(`busiest tracks: ${scene.stats.tracks.slice().sort((a, b) => b.lanes - a.lanes).slice(0, 6).map((t) => `${t.key} ${t.lanes}`).join(', ')}`);
  if (scene.warnings.length) console.log(`map warnings:\n  ${scene.warnings.map((w) => w.text).join('\n  ')}`);
  if (args.includes('--notes') && res.notes.length) console.log(`notes:\n  ${res.notes.join('\n  ')}`);
  console.log(res.errors.length ? `errors (${res.errors.length}):\n  ${res.errors.join('\n  ')}` : 'errors: none');
  process.exitCode = res.errors.length ? 1 : 0;
}

if (require.main === module) main();

module.exports = { check };
