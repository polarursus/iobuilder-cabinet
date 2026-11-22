window.Wiring = window.Wiring || {};

// Overview connection map, routing: an orthogonal grid over the free space of the map (blocks
// and the enclosure outline are obstacles), plus the centre line of every wire duct, plus a
// private stub per conductor end that leaves the end perpendicular to its face. A* finds each
// conductor the cheapest path: duct centre lines cost their length, free space `free` times its
// length and every bend `bend`, so conductors run in the ducts and leave them only to reach
// their ends. Units are millimetres.
Wiring.mapGraph = (function () {
  'use strict';

  const DEFAULTS = Wiring.settings.merged('map', { grid: 4, clear: 1, margin: 20, free: 12, bend: 10, minStub: 1.5 });
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const EPS = 1e-6;

  const round = (v) => Math.round(v * 1000) / 1000;

  // Open intervals along a line that obstacles (grown by pad) cover: [lo, hi] pairs, sorted.
  function blockedOn(line, rects, pad) {
    const out = [];
    rects.forEach((r) => {
      const [a, b, lo, hi] = line.axis === 'h' ? [r.y, r.y + r.h, r.x, r.x + r.w] : [r.x, r.x + r.w, r.y, r.y + r.h];
      if (line.c > a - pad + EPS && line.c < b + pad - EPS) out.push([lo - pad, hi + pad]);
    });
    return out.sort((p, q) => p[0] - q[0]);
  }

  const covers = (intervals, v) => intervals.some(([lo, hi]) => v > lo + EPS && v < hi - EPS);
  const overlaps = (intervals, a, b) => intervals.some(([lo, hi]) => b > lo + EPS && a < hi - EPS);

  function ductLines(ducts) {
    const lines = ducts.map((d) => (d.axis === 'h'
      ? { axis: 'h', track: `D:${d.id}`, duct: d, c: d.y + d.h / 2, a: d.x, b: d.x + d.w, band: [d.y, d.y + d.h] }
      : { axis: 'v', track: `D:${d.id}`, duct: d, c: d.x + d.w / 2, a: d.y, b: d.y + d.h, band: [d.x, d.x + d.w] }));
    // Junctions: a centre line runs on to the centre line of a duct it meets.
    lines.forEach((h) => {
      if (h.axis !== 'h') return;
      lines.forEach((v) => {
        if (v.axis !== 'v') return;
        const dh = h.duct;
        const dv = v.duct;
        const xMeet = dv.x <= dh.x + dh.w + EPS && dv.x + dv.w >= dh.x - EPS;
        const yMeet = dv.y <= dh.y + dh.h + EPS && dv.y + dv.h >= dh.y - EPS;
        if (!xMeet || !yMeet) return;
        h.a = Math.min(h.a, v.c);
        h.b = Math.max(h.b, v.c);
        v.a = Math.min(v.a, h.c);
        v.b = Math.max(v.b, h.c);
      });
    });
    return lines;
  }

  function bounds(layout, ends, margin) {
    const rects = layout.blocks.concat(layout.walls, layout.entries);
    const xs = rects.flatMap((r) => [r.x, r.x + r.w]).concat(ends.map((e) => e.x));
    const ys = rects.flatMap((r) => [r.y, r.y + r.h]).concat(ends.map((e) => e.y));
    return { x0: Math.min(...xs) - margin, y0: Math.min(...ys) - margin, x1: Math.max(...xs) + margin, y1: Math.max(...ys) + margin };
  }

  function build(layout, endsInfo, options) {
    const opt = Object.assign({}, DEFAULTS, options || {});
    const ends = endsInfo.ends;
    const hard = layout.blocks.filter((b) => b.obstacle).concat(layout.walls);
    const soft = endsInfo.zones || [];
    const ducts = ductLines(layout.ducts);
    const box = bounds(layout, ends, opt.margin);
    const G = opt.grid;

    const near = (v, list) => list.some((c) => Math.abs(c - v) < 0.5);
    const hDuct = ducts.filter((l) => l.axis === 'h');
    const vDuct = ducts.filter((l) => l.axis === 'v');
    const lines = [];
    for (let y = Math.ceil(box.y0 / G) * G; y <= box.y1; y += G) {
      if (!near(y, hDuct.map((l) => l.c))) lines.push({ axis: 'h', track: `H:${round(y)}`, c: round(y), a: box.x0, b: box.x1 });
    }
    for (let x = Math.ceil(box.x0 / G) * G; x <= box.x1; x += G) {
      if (!near(x, vDuct.map((l) => l.c))) lines.push({ axis: 'v', track: `V:${round(x)}`, c: round(x), a: box.y0, b: box.y1 });
    }
    ducts.forEach((d) => lines.push(d));
    // Per line: where obstacles block it, and where it runs strictly inside a parallel duct
    // band (no free edges there: inside a duct, conductors run on its centre line).
    lines.forEach((l) => {
      l.points = new Map();
      l.blocked = blockedOn(l, hard.concat(soft), opt.clear);
      l.inDuct = l.duct ? [] : ducts.filter((d) => d.axis === l.axis && l.c > d.band[0] + EPS && l.c < d.band[1] - EPS).map((d) => [d.a, d.b]);
    });
    const hLines = lines.filter((l) => l.axis === 'h');
    const vLines = lines.filter((l) => l.axis === 'v');

    const nodeX = [];
    const nodeY = [];
    const keyOf = new Map();
    // Coordinates are kept to 1 um; the key packs both into one number.
    const nodeAt = (x, y) => {
      const k = (Math.round(x * 1000) + 5e6) * 1e7 + (Math.round(y * 1000) + 5e6);
      let id = keyOf.get(k);
      if (id === undefined) {
        id = nodeX.length;
        keyOf.set(k, id);
        nodeX.push(round(x));
        nodeY.push(round(y));
      }
      return id;
    };

    hLines.forEach((h) => vLines.forEach((v) => {
      if (v.c < h.a - EPS || v.c > h.b + EPS || h.c < v.a - EPS || h.c > v.b + EPS) return;
      if (covers(h.blocked, v.c)) return;
      const id = nodeAt(v.c, h.c);
      h.points.set(round(v.c), id);
      v.points.set(round(h.c), id);
    }));

    // Stubs: from each end along its direction up to the first obstacle; every grid line the
    // stub crosses gets a node there, joined to the line.
    const stubs = new Map();
    const stubAt = new Map();
    const warnings = [];
    ends.forEach((e, index) => {
      const [dx, dy] = e.dir;
      const own = layout.blocks.find((b) => b.id === e.blockId);
      let hit = Infinity;
      hard.forEach((r) => {
        if (r === own) return;
        if (dx !== 0) {
          if (e.y <= r.y + EPS || e.y >= r.y + r.h - EPS) return;
          const t = dx > 0 ? r.x - e.x : e.x - (r.x + r.w);
          if (t > -EPS) hit = Math.min(hit, t);
        } else {
          if (e.x <= r.x + EPS || e.x >= r.x + r.w - EPS) return;
          const t = dy > 0 ? r.y - e.y : e.y - (r.y + r.h);
          if (t > -EPS) hit = Math.min(hit, t);
        }
      });
      const limit = Math.min(hit - opt.clear, dx !== 0 ? (dx > 0 ? box.x1 - e.x : e.x - box.x0) : (dy > 0 ? box.y1 - e.y : e.y - box.y0));
      const cross = dx !== 0 ? vLines : hLines;
      const along = dx !== 0 ? e.y : e.x;
      const list = [];
      cross.forEach((l) => {
        if (along < l.a - EPS || along > l.b + EPS) return;
        const t = dx !== 0 ? (l.c - e.x) * dx : (l.c - e.y) * dy;
        if (t < opt.minStub - EPS || t > limit + EPS) return;
        list.push({ t, l });
      });
      list.sort((p, q) => p.t - q.t);
      const start = nodeAt(e.x, e.y);
      const chain = [start];
      // A stub stops before a node that already lies on the stub of another conductor (two
      // ends exactly in line), so the two never share an edge.
      for (const { l } of list) {
        const x = dx !== 0 ? l.c : e.x;
        const y = dx !== 0 ? e.y : l.c;
        const id = nodeAt(x, y);
        const holder = stubAt.get(id);
        if (holder && holder !== e.conductor) break;
        stubAt.set(id, e.conductor);
        l.points.set(round(along), id);
        chain.push(id);
      }
      if (chain.length < 2) warnings.push({ level: 'warn', text: `${e.src ? e.src.tag : e.conductor}: no room to leave ${e.ref || 'its split point'} on the overview map.` });
      stubs.set(e.id, { index, chain });
    });

    const n = nodeX.length;
    const nb = new Int32Array(n * 4).fill(-1);
    const len = new Float64Array(n * 4);
    const factor = new Float64Array(n * 4);
    const owner = new Int32Array(n * 4).fill(-1);
    const trackIds = [];
    const trackIndex = new Map();
    const track = new Int32Array(n * 4).fill(-1);
    const trackOf = (key) => {
      if (!trackIndex.has(key)) {
        trackIndex.set(key, trackIds.length);
        trackIds.push(key);
      }
      return trackIndex.get(key);
    };
    const dirIndex = (a, b) => {
      const dx = Math.sign(nodeX[b] - nodeX[a]);
      const dy = Math.sign(nodeY[b] - nodeY[a]);
      return DIRS.findIndex((d) => d[0] === dx && d[1] === dy);
    };
    const link = (a, b, f, own, key) => {
      const d = dirIndex(a, b);
      const r = (d + 2) % 4;
      const L = Math.abs(nodeX[b] - nodeX[a]) + Math.abs(nodeY[b] - nodeY[a]);
      const t = trackOf(key);
      [[a, d, b], [b, r, a]].forEach(([from, k, to]) => {
        nb[from * 4 + k] = to;
        len[from * 4 + k] = L;
        factor[from * 4 + k] = f;
        owner[from * 4 + k] = own;
        track[from * 4 + k] = t;
      });
    };
    lines.forEach((l) => {
      const pts = [...l.points.entries()].sort((p, q) => p[0] - q[0]);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1][1];
        const b = pts[i][1];
        const u = pts[i - 1][0];
        const v = pts[i][0];
        if (overlaps(l.inDuct, u, v) || overlaps(l.blocked, u, v)) continue;
        link(a, b, l.duct ? 1 : opt.free, -1, l.track);
      }
    });
    stubs.forEach((s, endId) => {
      for (let i = 1; i < s.chain.length; i++) link(s.chain[i - 1], s.chain[i], opt.free, s.index, `S:${endId}`);
    });

    return { opt, nodeX, nodeY, nb, len, factor, owner, track, trackIds, stubs, ends, warnings, box, ducts };
  }

  /* A* over (node, arrival direction) */

  // Binary min-heap of state ids keyed by cost, on growable typed arrays.
  function makeHeap() {
    let keys = new Float64Array(1024);
    let items = new Int32Array(1024);
    let size = 0;
    return {
      get size() { return size; },
      clear() { size = 0; },
      push(key, item) {
        if (size === keys.length) {
          const k2 = new Float64Array(size * 2);
          const i2 = new Int32Array(size * 2);
          k2.set(keys);
          i2.set(items);
          keys = k2;
          items = i2;
        }
        let i = size++;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (keys[p] <= key) break;
          keys[i] = keys[p];
          items[i] = items[p];
          i = p;
        }
        keys[i] = key;
        items[i] = item;
      },
      pop() {
        const top = items[0];
        const key = keys[--size];
        const item = items[size];
        let i = 0;
        for (;;) {
          let m = 2 * i + 1;
          if (m >= size) break;
          if (m + 1 < size && keys[m + 1] < keys[m]) m += 1;
          if (keys[m] >= key) break;
          keys[i] = keys[m];
          items[i] = items[m];
          i = m;
        }
        keys[i] = key;
        items[i] = item;
        return top;
      }
    };
  }

  // Cheapest path between two ends; returns node ids or null. States are (node, direction of
  // arrival); costs of an earlier search count as unset when their stamp is stale.
  function route(g, endA, endB) {
    const sa = g.stubs.get(endA);
    const sb = g.stubs.get(endB);
    if (!sa || !sb || sa.chain.length < 2 || sb.chain.length < 2) return null;
    const start = sa.chain[0];
    const goal = sb.chain[0];
    const S = g.nodeX.length * 5;
    if (!g.scratch || g.scratch.cost.length !== S) {
      g.scratch = { cost: new Float64Array(S), prev: new Int32Array(S), stamp: new Int32Array(S), gen: 0, heap: makeHeap() };
    }
    const sc = g.scratch;
    sc.gen += 1;
    const { cost, prev, stamp, heap, gen } = sc;
    const gx = g.nodeX[goal];
    const gy = g.nodeY[goal];
    const h = (v) => Math.abs(g.nodeX[v] - gx) + Math.abs(g.nodeY[v] - gy);
    const costOf = (t) => (stamp[t] === gen ? cost[t] : Infinity);
    heap.clear();
    const s0 = start * 5 + 4;
    stamp[s0] = gen;
    cost[s0] = 0;
    prev[s0] = -1;
    heap.push(h(start), s0);
    let found = -1;
    while (heap.size) {
      const s = heap.pop();
      const v = (s / 5) | 0;
      const arrive = s - v * 5;
      if (v === goal) {
        found = s;
        break;
      }
      const base = cost[s];
      for (let d = 0; d < 4; d++) {
        const e = v * 4 + d;
        const w = g.nb[e];
        if (w < 0) continue;
        if (arrive < 4 && d === (arrive + 2) % 4) continue;
        const own = g.owner[e];
        if (own >= 0 && own !== sa.index && own !== sb.index) continue;
        let c = g.len[e] * g.factor[e];
        if (arrive < 4 && d !== arrive) c += g.opt.bend;
        const t = w * 5 + d;
        if (base + c < costOf(t) - EPS) {
          stamp[t] = gen;
          cost[t] = base + c;
          prev[t] = s;
          heap.push(cost[t] + h(w), t);
        }
      }
    }
    if (found < 0) return null;
    const path = [];
    for (let s = found; s >= 0; s = prev[s]) path.push((s / 5) | 0);
    return path.reverse();
  }

  function edgeTrack(g, a, b) {
    for (let d = 0; d < 4; d++) if (g.nb[a * 4 + d] === b) return g.trackIds[g.track[a * 4 + d]];
    return null;
  }

  return { build, route, edgeTrack, DEFAULTS };
})();
