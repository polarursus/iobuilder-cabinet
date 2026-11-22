window.Wiring = window.Wiring || {};

// Route of a conductor through the cabinet for the 3D view, as an orthogonal polyline in world
// millimetres (cabinet3d.js frame): from the tip of a wire stub into the nearest wire duct,
// along the ducts (cabinet.js ducts, joined where one ends on another) and out of the duct to
// the tip of the other end, or down through the cable slot in the back wall for a far end
// outside the enclosure. In a duct the line runs on its centre line at half its depth, where
// the conductors lie on average, and never behind the mounting plate. The way from a tip into
// a duct avoids the other components
// (a raised device over a duct, wall items): when the direct approach is blocked it takes the
// other order of moves or a free point further along the duct. A tip below the plate with
// a far end outside runs along the floor to the slot. A bridge between neighbouring terminals
// (entries at most BRIDGE apart, stubs leaving the same way) and a cable laid in free air
// (data.js freeAir) run straight from tip to tip, in front of the nearer one. Independent of
// three.js. conductor() gives the whole conductor from terminal to terminal with its corners
// bent to the bending radius of the wire, which the 3D view draws and cabinet-lengths.js
// measures.
Wiring.cabinet3dRoute = (function () {
  'use strict';

  // A duct end this close to another duct joins it.
  const JOIN = 4;
  // How far the line continues out of the back wall at the cable slot.
  const OUT = 40;
  // Room kept beside a component when the approach moves along the duct to pass it.
  const PASS = 2;
  // A segment blocks on a component when it comes closer to its box than this.
  const CLEAR = 1;
  // Most duct points tried for one approach.
  const TRIES = 40;
  const R = Wiring.settings.merged('route', { bridge: 30, bridgeOut: 8, cross: 60, crossDepth: 5, bendFactor: 4, bendMin: 8, bendCable: 25 });
  // Largest distance between the terminal entries of a bridge, and how far a bridge comes out of
  // its device before it loops over to the other terminal.
  const BRIDGE = R.bridge;
  const BRIDGE_OUT = R.bridgeOut;
  // A conductor that runs less than CROSS along a duct only crosses it, just under the cover
  // (CROSS_DEPTH below its front), instead of dropping to half its depth.
  const CROSS = R.cross;
  const CROSS_DEPTH = R.crossDepth;
  // Bending radius: BEND_FACTOR times the outer diameter of a single wire, at least BEND_MIN;
  // BEND_CABLE for a ready-made cable.
  const BEND_FACTOR = R.bendFactor;
  const BEND_MIN = R.bendMin;
  const BEND_CABLE = R.bendCable;

  const same = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01 && Math.abs(a[2] - b[2]) < 0.01;

  // Ducts as centre lines at half their depth, with the points where they join each other. model:
  // the 3D layout (cabinet3d.js), whose duct items carry their boxes.
  function network(model) {
    const ducts = model.items.filter((it) => it.kind === 'duct').map((it) => {
      const b = it.box;
      const axis = b.max[0] - b.min[0] >= b.max[1] - b.min[1] ? 0 : 1;
      const z = (b.min[2] + b.max[2]) / 2;
      const c = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
      const a = axis === 0 ? [b.min[0], c[1], z] : [c[0], b.min[1], z];
      const e = axis === 0 ? [b.max[0], c[1], z] : [c[0], b.max[1], z];
      return { id: it.ref, axis, box: b, z, a, b: e, points: [a, e] };
    });
    const joins = [];
    ducts.forEach((d) => [d.a, d.b].forEach((end) => {
      ducts.forEach((o) => {
        if (o === d) return;
        const inside = [0, 1].every((i) => end[i] >= o.box.min[i] - JOIN && end[i] <= o.box.max[i] + JOIN);
        if (!inside) return;
        const j = o.axis === 0 ? [Math.min(o.b[0], Math.max(o.a[0], end[0])), o.a[1], o.z] : [o.a[0], Math.min(o.b[1], Math.max(o.a[1], end[1])), o.z];
        // The joining duct runs on to the centre line of the duct it ends on.
        const k = d.axis === 0 ? [j[0], end[1], d.z] : [end[0], j[1], d.z];
        d.points.push(k);
        o.points.push(j);
        joins.push([k, j]);
      });
    }));
    const solids = model.items
      .filter((it) => it.meta && (it.meta.kind === 'device' || it.meta.kind === 'part') && it.style !== 'ghost' && !it.meta.jumper)
      .map((it) => ({ ref: it.ref, box: it.box }));
    const plate = model.items.find((it) => it.kind === 'plate');
    return { ducts, joins, solids, plate: plate ? plate.box : null, frame: model.frame };
  }

  function hits(a, b, box) {
    return [0, 1, 2].every((i) => Math.min(a[i], b[i]) < box.max[i] + CLEAR && Math.max(a[i], b[i]) > box.min[i] - CLEAR);
  }

  // True when a segment of the polyline passes through a component; the first segment, which
  // leaves the stub tip, may pass the end's own device (own, a device id).
  function blocked(net, pts, own) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (net.solids.some((s) => !(i === 1 && s.ref === own) && hits(a, b, s.box))) return true;
    }
    return false;
  }

  // Point on the centre line of a duct nearest to p (in the plate plane) and its distance.
  function access(duct, p) {
    const q = duct.axis === 0
      ? [Math.min(duct.b[0], Math.max(duct.a[0], p[0])), duct.a[1], duct.z]
      : [duct.a[0], Math.min(duct.b[1], Math.max(duct.a[1], p[1])), duct.z];
    return { point: q, dist: Math.hypot(q[0] - p[0], q[1] - p[1]), duct };
  }

  function nearest(net, p) {
    return net.ducts.map((d) => access(d, p)).sort((a, b) => a.dist - b.dist)[0] || null;
  }

  // From a stub tip into a duct: with forwardFirst the line first moves to the plane of the duct
  // line and then across to the duct, otherwise across first and then down into the duct.
  function onto(tip, acc, forwardFirst) {
    const q = acc.point;
    const pts = [tip.slice()];
    const across = acc.duct.axis === 0 ? [[q[0], tip[1]], [q[0], q[1]]] : [[tip[0], q[1]], [q[0], q[1]]];
    if (forwardFirst) {
      pts.push([tip[0], tip[1], q[2]]);
      across.forEach(([x, y]) => pts.push([x, y, q[2]]));
    } else {
      across.forEach(([x, y]) => pts.push([x, y, tip[2]]));
      pts.push([q[0], q[1], q[2]]);
    }
    return pts;
  }

  // Duct points to try for a tip: the nearest point of every duct, then points beside the
  // components between the tip and the duct, nearest first.
  function candidates(net, tip) {
    const out = [];
    net.ducts.forEach((d) => {
      const base = access(d, tip);
      out.push(base);
      const ax = d.axis;
      const cross = 1 - ax;
      const lo = Math.min(tip[cross], base.point[cross]);
      const hi = Math.max(tip[cross], base.point[cross]);
      net.solids.forEach((s) => {
        if (s.box.max[cross] < lo - PASS || s.box.min[cross] > hi + PASS) return;
        [s.box.min[ax] - PASS, s.box.max[ax] + PASS].forEach((v) => {
          if (v < d.a[ax] - PASS || v > d.b[ax] + PASS) return;
          const p = tip.slice();
          p[ax] = v;
          const c = access(d, p);
          c.dist = Math.hypot(c.point[0] - tip[0], c.point[1] - tip[1]);
          out.push(c);
        });
      });
    });
    return out.sort((a, b) => a.dist - b.dist).slice(0, TRIES);
  }

  // The first free approach: { acc, points } (points from the tip to the duct line). A tip
  // behind the plane of the duct line first tries to come forward, a tip in front of it first
  // tries to move across, so the line passes neither behind the plate nor back through the
  // component the stub leaves; without a free way it keeps that order to the nearest duct.
  function approach(net, tip, own) {
    const list = candidates(net, tip);
    for (const acc of list) {
      const first = tip[2] <= acc.point[2];
      for (const order of [first, !first]) {
        const points = onto(tip, acc, order);
        if (!blocked(net, points, own)) return { acc, points };
      }
    }
    const acc = nearest(net, tip);
    return acc ? { acc, points: onto(tip, acc, tip[2] <= acc.point[2]) } : null;
  }

  // Shortest way along the ducts between two duct points (Dijkstra on the joined centre lines).
  function alongDucts(net, from, to) {
    const nodes = [];
    const key = (p) => p.map((v) => v.toFixed(2)).join(',');
    const index = new Map();
    const node = (p) => {
      const k = key(p);
      if (!index.has(k)) {
        index.set(k, nodes.length);
        nodes.push({ p, edges: [] });
      }
      return index.get(k);
    };
    const link = (a, b) => {
      const d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
      const i = node(a);
      const j = node(b);
      nodes[i].edges.push([j, d]);
      nodes[j].edges.push([i, d]);
    };
    net.ducts.forEach((d) => {
      const pts = d.points.slice();
      if (from.duct === d) pts.push(from.point);
      if (to.duct === d) pts.push(to.point);
      pts.sort((p, q) => p[d.axis] - q[d.axis]);
      for (let i = 1; i < pts.length; i++) link(pts[i - 1], pts[i]);
    });
    net.joins.forEach(([k, j]) => link(k, j));
    const start = node(from.point);
    const goal = node(to.point);
    const dist = nodes.map(() => Infinity);
    const prev = nodes.map(() => -1);
    const done = nodes.map(() => false);
    dist[start] = 0;
    for (;;) {
      let u = -1;
      dist.forEach((v, i) => { if (!done[i] && v < Infinity && (u < 0 || v < dist[u])) u = i; });
      if (u < 0 || u === goal) break;
      done[u] = true;
      nodes[u].edges.forEach(([v, w]) => {
        if (dist[u] + w < dist[v]) {
          dist[v] = dist[u] + w;
          prev[v] = u;
        }
      });
    }
    if (dist[goal] === Infinity) return [from.point, to.point];
    const path = [];
    for (let v = goal; v >= 0; v = prev[v]) path.unshift(nodes[v].p);
    return path;
  }

  // Straight runs only: consecutive duplicates and points in the middle of a straight run go.
  function simplify(points) {
    const out = [];
    points.forEach((p) => {
      if (out.length && same(out[out.length - 1], p)) return;
      if (out.length >= 2) {
        const a = out[out.length - 2];
        const b = out[out.length - 1];
        const d1 = b.map((v, i) => Math.sign(Math.round((v - a[i]) * 100)));
        const d2 = p.map((v, i) => Math.sign(Math.round((p[i] - b[i]) * 100)));
        if (d1.every((v, i) => v === d2[i])) out.pop();
      }
      out.push(p);
    });
    return out;
  }

  function slotPoint(net, cab) {
    const slot = (cab.walls || []).find((w) => w.wall === 'back');
    return slot ? net.frame.encPoint(slot.x, slot.y, 0) : null;
  }

  // From the duct system out through the slot in the back wall (cabinet.js walls, wall
  // 'back'), or straight back when there is none.
  function toSlot(net, cab, start) {
    const s = slotPoint(net, cab);
    if (!s) return [start.point, [start.point[0], start.point[1], -OUT]];
    const acc = nearest(net, s);
    const pts = acc ? alongDucts(net, start.acc, acc) : [start.point];
    const last = pts[pts.length - 1];
    return pts.concat([[last[0], s[1], last[2]], [s[0], s[1], last[2]], [s[0], s[1], 0], [s[0], s[1], -OUT]]);
  }

  // Along the floor below the plate to the slot, for a tip that is below the plate itself.
  function floorToSlot(net, cab, tip, own) {
    const s = slotPoint(net, cab);
    if (!s || !net.plate || tip[1] >= net.plate.min[1] || s[1] >= net.plate.min[1]) return null;
    const pts = [tip.slice(), [tip[0], s[1], tip[2]], [s[0], s[1], tip[2]], [s[0], s[1], 0], [s[0], s[1], -OUT]];
    return blocked(net, pts.slice(0, 4), own) ? null : pts;
  }

  // Two ends ({ at, dir }) of one conductor on neighbouring terminals that leave the same way.
  function isBridge(a, b) {
    if (!a.at || !b.at || !a.dir || !b.dir) return false;
    const apart = [0, 1, 2].reduce((s, i) => s + Math.abs(a.at[i] - b.at[i]), 0);
    const dot = [0, 1, 2].reduce((s, i) => s + a.dir[i] * b.dir[i], 0) / (Math.hypot(...a.dir) * Math.hypot(...b.dir));
    return apart <= BRIDGE && dot > 0.99;
  }

  // Straight polyline between the stub tips of two neighbouring terminals, or null when the
  // ends are no bridge. A bridge is a short loop of flexible wire, so it is not checked against
  // the components around it.
  function bridge(a, b) {
    if (!isBridge(a, b)) return null;
    return simplify([a.tip.slice(), [b.tip[0], a.tip[1], a.tip[2]], [b.tip[0], b.tip[1], a.tip[2]], b.tip.slice()]);
  }

  // Straight from tip to tip outside the ducts, one axis at a time: first forward to the front
  // of the two tips and across there, else in another order of the axes; the first way that
  // passes no component (the own devices only on the first and last move) is taken.
  const ORDERS = [[0, 1], [1, 0]];
  const AXES = [[2, 0, 1], [2, 1, 0], [0, 1, 2], [1, 0, 2], [0, 2, 1], [1, 2, 0]];

  function freeAir(net, a, b) {
    const z = Math.max(a.tip[2], b.tip[2]);
    const ways = ORDERS.map((order) => {
      const pts = [a.tip.slice(), [a.tip[0], a.tip[1], z]];
      order.forEach((ax) => { const p = pts[pts.length - 1].slice(); p[ax] = b.tip[ax]; pts.push(p); });
      pts.push(b.tip.slice());
      return simplify(pts);
    }).concat(AXES.map((axes) => {
      const pts = [a.tip.slice()];
      axes.forEach((ax) => { const p = pts[pts.length - 1].slice(); p[ax] = b.tip[ax]; pts.push(p); });
      return simplify(pts);
    }));
    const free = (pts) => pts.every((p, i) => i === 0 || !net.solids.some((s) => !(i === 1 && s.ref === a.ref) && !(i === pts.length - 1 && s.ref === b.ref) && hits(pts[i - 1], p, s.box)));
    return ways.find(free) || ways[0];
  }

  // Polyline from end a to end b ({ tip, ref, at, dir, freeAir }: ref, the device of the end,
  // which the first move off its tip may pass; at and dir, the terminal entry and the stub
  // direction, which find bridges; freeAir, a cable outside the ducts); b null: out through the
  // cable slot. Also returns the ducts it runs in, and bridge: true for a bridge.
  function route(net, cab, a, b) {
    const direct = b ? bridge(a, b) : null;
    if (direct) return { points: direct, ducts: [], bridge: true };
    if (b && a.freeAir) return { points: freeAir(net, a, b), ducts: [] };
    if (!b) {
      const floor = floorToSlot(net, cab, a.tip, a.ref);
      if (floor) return { points: simplify(floor), ducts: [] };
    }
    const startA = approach(net, a.tip, a.ref);
    if (!startA) return { points: b ? simplify([a.tip, b.tip]) : [a.tip], ducts: [] };
    const accA = startA.acc;
    const head = startA.points;
    if (!b) {
      const tail = toSlot(net, cab, { point: accA.point, acc: accA });
      return { points: simplify(head.concat(tail)), ducts: [accA.duct.id] };
    }
    const startB = approach(net, b.tip, b.ref);
    const accB = startB.acc;
    const middle = alongDucts(net, accA, accB);
    const tail = startB.points.slice().reverse();
    const ducts = [...new Set(net.ducts.filter((d) => middle.some((p) => Math.abs(p[2] - d.z) < 0.01 && d.box.min[0] - JOIN <= p[0] && p[0] <= d.box.max[0] + JOIN && d.box.min[1] - JOIN <= p[1] && p[1] <= d.box.max[1] + JOIN)).map((d) => d.id))];
    let points = head.concat(middle, tail);
    const run = middle.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - middle[i - 1][0], p[1] - middle[i - 1][1]) : 0), 0);
    if (accA.duct === accB.duct && run < CROSS) {
      const d = accA.duct;
      const z = d.box.max[2] - CROSS_DEPTH;
      points = points.map((p) => (Math.abs(p[2] - d.z) < 0.01 ? [p[0], p[1], z] : p));
    }
    return { points: simplify(points), ducts };
  }

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const toward = (p, q, t) => { const d = dist(p, q); return p.map((v, i) => v + ((q[i] - v) * t) / d); };

  // Without spikes and straight-through points: a point where the line goes straight on, or
  // turns straight back on itself (a stub that reaches past its turn), goes.
  function unfold(points) {
    const out = [];
    points.forEach((p) => {
      out.push(p);
      while (out.length >= 2 && dist(out[out.length - 2], out[out.length - 1]) < 0.01) out.splice(out.length - 1, 1);
      while (out.length >= 3) {
        const [a, b, c] = out.slice(-3);
        const u = b.map((v, i) => v - a[i]);
        const w = c.map((v, i) => v - b[i]);
        const cos = (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (Math.hypot(...u) * Math.hypot(...w));
        if (Math.abs(cos) < 0.999) break;
        out.splice(out.length - 2, 1);
      }
    });
    return out;
  }

  // The polyline with its corners bent: pieces { line: [a, b] } and { curve: [a, c, b] }, a
  // quadratic curve from a to b about the corner c, which starts r before the corner (less
  // where a neighbouring run is shorter than 2r) and so bends with about radius r at a right
  // angle.
  function rounded(points, r) {
    const pieces = [];
    let from = points[0];
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      const t = Math.min(r, dist(points[i - 1], p) / 2, dist(p, points[i + 1]) / 2);
      if (t < 0.01) {
        pieces.push({ line: [from, p] });
        from = p;
        continue;
      }
      const a = toward(p, points[i - 1], t);
      const b = toward(p, points[i + 1], t);
      if (dist(from, a) > 0.01) pieces.push({ line: [from, a] });
      pieces.push({ curve: [a, p, b] });
      from = b;
    }
    if (points.length > 1) pieces.push({ line: [from, points[points.length - 1]] });
    return pieces;
  }

  function curvePoint([a, c, b], t) {
    const u = 1 - t;
    return a.map((v, i) => u * u * v + 2 * u * t * c[i] + t * t * b[i]);
  }

  function piecesLength(pieces) {
    return pieces.reduce((sum, p) => {
      if (p.line) return sum + dist(p.line[0], p.line[1]);
      let len = 0;
      let prev = p.curve[0];
      for (let k = 1; k <= 16; k++) {
        const q = curvePoint(p.curve, k / 16);
        len += dist(prev, q);
        prev = q;
      }
      return sum + len;
    }, 0);
  }

  // Bending radius of a conductor (meta.type, mm2): the outer diameter of an H05V-K / H07V-K
  // wire is estimated from its cross-section.
  function bendRadius(type, mm2) {
    if (type === 'cable') return BEND_CABLE;
    const od = 1.3 * Math.sqrt(Number(mm2) > 0 ? Number(mm2) : 0.5) + 1.4;
    return Math.max(BEND_MIN, BEND_FACTOR * od);
  }

  // The stub is the straight end of the conductor (ferrule and marker sleeve), so its bend
  // starts at the tip: where the route turns off the stub, its first run moves out along the
  // stub by the bending radius k. A route that goes straight on or turns straight back is kept.
  function bendAtTip(points, end, k) {
    if (!end || !end.dir || points.length < 2) return points;
    const d = end.dir.map((v) => v / Math.hypot(...end.dir));
    const n = points[1].map((v, i) => v - points[0][i]);
    const cos = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / (Math.hypot(...n) || 1);
    if (Math.abs(cos) > 0.9) return points;
    const shift = (p) => p.map((v, i) => v + d[i] * k);
    // The far tip itself stays where it is.
    const rest = points.length > 2 ? [shift(points[1])].concat(points.slice(2)) : points.slice(1);
    return [points[0], shift(points[0])].concat(rest);
  }

  // Where an end leaves its device: exit millimetres along the stub from the terminal entry.
  const outOf = (end) => (end.at && end.dir && end.exit > 0 ? end.at.map((v, i) => v + end.dir[i] * end.exit) : end.at || end.tip);

  // The whole conductor between ends a and b ({ at, tip, ref, dir, exit, freeAir, type, mm2 };
  // b null: out through the cable slot): from the terminal entry along the stub, the route and
  // the other stub into the other terminal, bent at every corner; with visible, only the part
  // outside the devices (from where each stub leaves its device). A bridge loops straight over.
  // Returns { pieces, length, bridge, ducts }.
  function conductor(net, cab, a, b, visible) {
    const r = route(net, cab, a, b);
    const k = bendRadius(a.type, a.mm2);
    let pts = r.points;
    if (!r.bridge) {
      pts = bendAtTip(pts, a, k);
      if (b) pts = bendAtTip(pts.slice().reverse(), b, k).reverse();
    }
    const start = visible ? outOf(a) : a.at || a.tip;
    const end = b ? [visible ? outOf(b) : b.at || b.tip] : [];
    const points = unfold([start].concat(pts, end));
    const pieces = rounded(points, k);
    return { pieces, length: piecesLength(pieces), bridge: !!r.bridge, ducts: r.ducts };
  }

  return { network, route, simplify, conductor, rounded, unfold, piecesLength, bendRadius, curvePoint, isBridge, BRIDGE_OUT };
})();
