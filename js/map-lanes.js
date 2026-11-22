window.Wiring = window.Wiring || {};

// Overview connection map, lanes: turns the grid paths of map-graph.js into drawn lines. A path
// is a chain of straight segments; segments on the same duct centre line or grid line (a
// track) that overlap get their own lane, a parallel offset across the duct or gap, so no two
// conductors ever share a line. Lane order follows the paths: two conductors that run together
// keep the side they need where they part (the one turning left of the other runs on its
// left), which leaves crossings only where both ends of a shared run demand opposite sides.
// A free track whose lanes do not fit takes room beside it; what still does not fit widens
// the map there (map-stretch.js).
Wiring.mapLanes = (function () {
  'use strict';

  const DEFAULTS = { scale: 4, gapMin: 2.6, gapMax: 7, pad: 2.5, touch: 1.5, widthBundle: 6.5, widthWire: 2.4 };
  const EPS = 1e-6;
  // Weight of a pair whose two ends want opposite sides: it crosses once whatever the order, so
  // its preference only keeps the order the same on every track of the run.
  const CONFLICT = 0.25;
  // Two conductors that leave a shared run towards opposite sides within NEAR millimetres must
  // keep those sides, or their perpendicular pieces would run on top of each other.
  const NEAR = 1.5;
  const STRONG = 20;
  // Room kept between the lanes of a free track and a stub running beside it, in millimetres.
  const PIN_CLEAR = 1.25;

  const along = (g, n, axis) => (axis === 'h' ? g.nodeX[n] : g.nodeY[n]);

  function dirOf(g, a, b) {
    return [Math.sign(g.nodeX[b] - g.nodeX[a]), Math.sign(g.nodeY[b] - g.nodeY[a])];
  }

  function segmentsOf(g, route, r) {
    const nodes = route.nodes;
    const segs = [];
    let cur = null;
    for (let i = 1; i < nodes.length; i++) {
      const key = Wiring.mapGraph.edgeTrack(g, nodes[i - 1], nodes[i]);
      if (cur && cur.track === key) {
        cur.i1 = i;
        continue;
      }
      cur = { r, track: key, axis: g.nodeY[nodes[i - 1]] === g.nodeY[nodes[i]] ? 'h' : 'v', i0: i - 1, i1: i, pinned: key.startsWith('S:') };
      segs.push(cur);
    }
    segs.forEach((s, k) => {
      const p = nodes[s.i0];
      const q = nodes[s.i1];
      s.k = k;
      s.c = s.axis === 'h' ? g.nodeY[p] : g.nodeX[p];
      s.a = Math.min(along(g, p, s.axis), along(g, q, s.axis));
      s.b = Math.max(along(g, p, s.axis), along(g, q, s.axis));
      s.width = route.width;
    });
    return segs;
  }

  // Side to which the path leaves the track at the segment end near coordinate v: -1 towards
  // the smaller coordinate (up or left), +1 towards the larger, 0 if the path ends there.
  function departure(g, route, s, v) {
    const nodes = route.nodes;
    const atStart = Math.abs(along(g, nodes[s.i0], s.axis) - v) <= Math.abs(along(g, nodes[s.i1], s.axis) - v);
    const i = atStart ? s.i0 : s.i1;
    const j = atStart ? i - 1 : i + 1;
    if (j < 0 || j >= nodes.length) return 0;
    const d = dirOf(g, nodes[i], nodes[j]);
    return s.axis === 'h' ? d[1] : d[0];
  }

  // How a path leaves node k of a run walking `step`: its direction, and for a straight
  // continuation the turn that follows within NEAR millimetres, if any.
  function leave(g, at, n, k, step, tin) {
    const next = k + step;
    if (next < 0 || next >= n) return { dir: null, turn: null };
    const d = dirOf(g, at(k), at(next));
    if (d[0] !== tin[0] || d[1] !== tin[1]) return { dir: d, turn: d };
    let dist = 0;
    for (let i = k; i + step >= 0 && i + step < n; i += step) {
      const dd = dirOf(g, at(i), at(i + step));
      if (dd[0] !== tin[0] || dd[1] !== tin[1]) return { dir: d, turn: dd };
      dist += Math.abs(g.nodeX[at(i + step)] - g.nodeX[at(i)]) + Math.abs(g.nodeY[at(i + step)] - g.nodeY[at(i)]);
      if (dist > NEAR) break;
    }
    return { dir: d, turn: null };
  }

  // Vote of one end of a shared run: +1 when A leaves further left than B, -1 when further
  // right, with its weight.
  function vote(tin, la, lb) {
    let ra = rank(tin, la.dir);
    let rb = rank(tin, lb.dir);
    let weight = 1;
    if (ra === 1 && rb !== 1 && la.turn && rank(tin, la.turn) === 2 - rb) {
      ra = 2 - rb;
      weight = STRONG;
    } else if (rb === 1 && ra !== 1 && lb.turn && rank(tin, lb.turn) === 2 - ra) {
      rb = 2 - ra;
      weight = STRONG;
    }
    return { v: Math.sign(rb - ra), w: weight };
  }

  function rank(tin, out) {
    if (!out) return 1;
    if (out[0] === tin[1] && out[1] === -tin[0]) return 0;
    if (out[0] === tin[0] && out[1] === tin[1]) return 1;
    return 2;
  }

  // Preferred order of s and t on their track: { rel: -1 = s before t (smaller coordinate),
  // +1 = after, 0 = none; weight: how much keeping it matters }. Both ends of the run the two
  // share vote; when they disagree one crossing is unavoidable and the heavier end wins (the
  // forward end on a tie). Segments that only meet end to end are ordered by the sides they
  // leave to.
  function compare(g, routes, s, t) {
    const A = routes[s.r].nodes;
    const Bfull = routes[t.r].nodes;
    const lo = Math.max(s.a, t.a);
    const hi = Math.min(s.b, t.b);
    let k = -1;
    let m = -1;
    let rev = false;
    if (hi - lo > EPS) {
      for (let i = s.i0; i < s.i1 && k < 0; i++) {
        const mid = (along(g, A[i], s.axis) + along(g, A[i + 1], s.axis)) / 2;
        if (mid <= lo || mid >= hi) continue;
        for (let j = t.i0; j < t.i1; j++) {
          if (Bfull[j] === A[i] && Bfull[j + 1] === A[i + 1]) { k = i; m = j; break; }
          if (Bfull[j] === A[i + 1] && Bfull[j + 1] === A[i]) { k = i; m = j; rev = true; break; }
        }
      }
    }
    if (k < 0) {
      const v = Math.abs(s.b - t.a) < Math.abs(t.b - s.a) ? (s.b + t.a) / 2 : (t.b + s.a) / 2;
      const ds = departure(g, routes[s.r], s, v);
      const dt = departure(g, routes[t.r], t, v);
      if (ds !== 0 && dt !== 0 && ds !== dt) return { rel: ds < dt ? -1 : 1, weight: STRONG };
      return { rel: 0, weight: 0 };
    }
    const nB = Bfull.length;
    const B = (q) => (rev ? Bfull[nB - 1 - q] : Bfull[q]);
    const At = (q) => A[q];
    const jb = rev ? nB - 1 - (m + 1) : m;
    let p = k + 1;
    let q = jb + 1;
    while (p + 1 < A.length && q + 1 < nB && A[p + 1] === B(q + 1)) { p++; q++; }
    const tf = dirOf(g, A[p - 1], A[p]);
    const fwd = vote(tf, leave(g, At, A.length, p, 1, tf), leave(g, B, nB, q, 1, tf));
    p = k;
    q = jb;
    while (p - 1 >= 0 && q - 1 >= 0 && A[p - 1] === B(q - 1)) { p--; q--; }
    const tb = dirOf(g, A[p + 1], A[p]);
    const back = vote(tb, leave(g, At, A.length, p, -1, tb), leave(g, B, nB, q, -1, tb));
    // A leaving further left ahead runs left of B; behind them the frame is reversed.
    const vF = fwd.v;
    const vB = -back.v;
    let left;
    let weight;
    if (vF === vB) {
      left = vF;
      weight = vF ? fwd.w + back.w : 0;
    } else if (!vF || !vB) {
      left = vF || vB;
      weight = vF ? fwd.w : back.w;
    } else if (fwd.w === back.w) {
      left = vF;
      weight = CONFLICT;
    } else {
      left = fwd.w > back.w ? vF : vB;
      weight = Math.abs(fwd.w - back.w);
    }
    if (left === 0) return { rel: 0, weight: 0 };
    const d = dirOf(g, A[k], A[k + 1]);
    const leftIsBefore = s.axis === 'h' ? d[0] > 0 : d[1] < 0;
    return { rel: (left > 0) === leftIsBefore ? -1 : 1, weight };
  }

  // Linear order of the segments that keeps the heaviest preferences (greedy feedback arc set
  // after Eades, Lin and Smyth, then adjacent swaps while they help).
  function linearOrder(n, w) {
    const out = new Array(n).fill(0);
    const inn = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { out[i] += w[i][j]; inn[j] += w[i][j]; }
    const left = new Set([...Array(n).keys()]);
    const head = [];
    const tail = [];
    const drop = (u) => {
      left.delete(u);
      left.forEach((v) => { out[v] -= w[v][u]; inn[v] -= w[u][v]; });
    };
    while (left.size) {
      let moved = true;
      while (moved) {
        moved = false;
        for (const u of left) {
          if (out[u] === 0) { tail.unshift(u); drop(u); moved = true; break; }
        }
        for (const u of left) {
          if (inn[u] === 0) { head.push(u); drop(u); moved = true; break; }
        }
      }
      if (!left.size) break;
      let best = -1;
      let score = -Infinity;
      left.forEach((u) => { if (out[u] - inn[u] > score) { score = out[u] - inn[u]; best = u; } });
      head.push(best);
      drop(best);
    }
    const order = head.concat(tail);
    for (let pass = 0; pass < 4 * n; pass++) {
      let changed = false;
      for (let i = 0; i + 1 < order.length; i++) {
        const a = order[i];
        const b = order[i + 1];
        if (w[b][a] > w[a][b]) {
          order[i] = b;
          order[i + 1] = a;
          changed = true;
        }
      }
      if (!changed) break;
    }
    return order;
  }

  function orderTrack(g, routes, segs, touch) {
    segs.sort((p, q) => p.a - q.a || p.r - q.r);
    const n = segs.length;
    const w = segs.map(() => new Array(n).fill(0));
    const overlaps = segs.map(() => []);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n && segs[j].a <= segs[i].b + touch; j++) {
        if (segs[i].a > segs[j].b + touch) continue;
        overlaps[i].push(j);
        overlaps[j].push(i);
        if (segs[i].r === segs[j].r) continue;
        const { rel, weight } = compare(g, routes, segs[i], segs[j]);
        if (rel < 0) w[i][j] = weight;
        else if (rel > 0) w[j][i] = weight;
      }
    }
    const order = linearOrder(n, w);
    const pos = new Array(n);
    order.forEach((i, k) => { pos[i] = k; });
    // Lowest free lane above every overlapping segment that has to come before.
    const lane = new Array(n).fill(-1);
    order.forEach((i) => {
      let min = 0;
      overlaps[i].forEach((j) => { if (lane[j] >= 0 && w[j][i] > 0 && pos[j] < pos[i]) min = Math.max(min, lane[j] + 1); });
      const used = new Set(overlaps[i].filter((j) => lane[j] >= 0).map((j) => lane[j]));
      let l = min;
      while (used.has(l)) l += 1;
      lane[i] = l;
    });
    segs.forEach((s, i) => { s.lane = lane[i]; });
    return lane.length ? Math.max(...lane) + 1 : 0;
  }

  // Room across a free track: half a grid step either side, widened as far as its lanes need
  // into free room beside it. The room ends at the nearest block, wall or duct beside the
  // stretch the track's segments use, half-way to the next free track in use there, and short
  // of any stub that runs beside it; what still does not fit is left to map-stretch.js.
  function band(track, layout, g, zones, pinned, tracks, needMm) {
    if (track.duct) return track.duct.axis === 'h' ? [track.duct.y, track.duct.y + track.duct.h] : [track.duct.x, track.duct.x + track.duct.w];
    const G = g.opt.grid;
    const c = track.c;
    const a = track.a;
    const b = track.b;
    let limLo = track.axis === 'h' ? g.box.y0 : g.box.x0;
    let limHi = track.axis === 'h' ? g.box.y1 : g.box.x1;
    const rects = layout.blocks.filter((r) => r.obstacle).concat(layout.walls, layout.ducts, zones);
    rects.forEach((r) => {
      const [ra, rb, rlo, rhi] = track.axis === 'h' ? [r.x, r.x + r.w, r.y, r.y + r.h] : [r.y, r.y + r.h, r.x, r.x + r.w];
      if (rb <= a + EPS || ra >= b - EPS) return;
      if (rhi <= c + EPS) limLo = Math.max(limLo, rhi);
      else if (rlo >= c - EPS) limHi = Math.min(limHi, rlo);
    });
    tracks.forEach((o) => {
      if (o === track || o.duct || o.axis !== track.axis || o.b <= a + EPS || o.a >= b - EPS) return;
      if (o.c > c) limHi = Math.min(limHi, (o.c + c) / 2);
      else if (o.c < c) limLo = Math.max(limLo, (o.c + c) / 2);
    });
    pinned.forEach((p) => {
      if (p.axis !== track.axis || Math.min(p.b, b) - Math.max(p.a, a) <= EPS) return;
      if (p.c >= c) limHi = Math.min(limHi, p.c - PIN_CLEAR);
      else limLo = Math.max(limLo, p.c + PIN_CLEAR);
    });
    let lo = Math.max(limLo, c - G / 2);
    let hi = Math.min(limHi, c + G / 2);
    const short = needMm - (hi - lo);
    if (short > 0) {
      const roomLo = Math.max(0, lo - limLo);
      const roomHi = Math.max(0, limHi - hi);
      const up = Math.min(short - Math.min(short / 2, roomLo), roomHi);
      lo -= Math.min(short - up, roomLo);
      hi += up;
    }
    return hi - lo > 0.2 ? [lo, hi] : [lo, lo + 0.2];
  }

  function assign(g, routes, layout, endsInfo, options) {
    const opt = Object.assign({}, DEFAULTS, options || {});
    const segsByRoute = routes.map((route, r) => (route.nodes ? segmentsOf(g, route, r) : []));
    const tracks = new Map();
    segsByRoute.flat().forEach((s) => {
      if (s.pinned) return;
      if (!tracks.has(s.track)) {
        const duct = s.track.startsWith('D:') ? layout.ducts.find((d) => `D:${d.id}` === s.track) : null;
        tracks.set(s.track, { key: s.track, axis: s.axis, c: s.c, duct, segs: [] });
      }
      tracks.get(s.track).segs.push(s);
    });
    const pinned = segsByRoute.flat().filter((s) => s.pinned);
    const needs = { h: [], v: [] };
    tracks.forEach((t) => {
      t.a = Math.min(...t.segs.map((s) => s.a));
      t.b = Math.max(...t.segs.map((s) => s.b));
      t.lanes = orderTrack(g, routes, t.segs, opt.touch);
      t.widths = new Array(t.lanes).fill(0);
      t.segs.forEach((s) => { t.widths[s.lane] = Math.max(t.widths[s.lane], s.width); });
      t.need = t.widths.reduce((a, w) => a + w, 0) + (t.lanes - 1) * opt.gapMin + 2 * opt.pad;
    });
    const all = [...tracks.values()];
    tracks.forEach((t) => {
      t.band = band(t, layout, g, endsInfo.zones || [], pinned, all, t.need / opt.scale);
      needs[t.axis].push({ lo: t.band[0], hi: t.band[1], px: t.need });
    });
    // A horizontal track needs room along y, a vertical one along x.
    const X = Wiring.mapStretch.create(opt.scale, g.box.x0, needs.v);
    const Y = Wiring.mapStretch.create(opt.scale, g.box.y0, needs.h);
    tracks.forEach((t) => {
      const map = t.axis === 'h' ? Y : X;
      const p0 = map(t.band[0]);
      const p1 = map(t.band[1]);
      const sum = t.widths.reduce((a, w) => a + w, 0);
      const gap = t.lanes > 1 ? Math.min(opt.gapMax, Math.max(opt.gapMin, (p1 - p0 - sum - 2 * opt.pad) / (t.lanes - 1))) : 0;
      const span = sum + (t.lanes - 1) * gap;
      let cursor = (p0 + p1) / 2 - span / 2;
      t.pos = t.widths.map((w) => {
        const at = cursor + w / 2;
        cursor += w + gap;
        return at;
      });
      t.px = [p0, p1];
    });
    const polylines = routes.map((route, r) => {
      const segs = segsByRoute[r];
      if (!segs.length) return null;
      const nodes = route.nodes;
      const fixed = (s) => (s.pinned ? (s.axis === 'h' ? Y(s.c) : X(s.c)) : tracks.get(s.track).pos[s.lane]);
      const pts = [[X(g.nodeX[nodes[0]]), Y(g.nodeY[nodes[0]])]];
      for (let i = 0; i + 1 < segs.length; i++) {
        const s = segs[i];
        const t = segs[i + 1];
        if (s.axis !== t.axis) {
          pts.push(s.axis === 'h' ? [fixed(t), fixed(s)] : [fixed(s), fixed(t)]);
        } else if (Math.abs(fixed(s) - fixed(t)) > EPS) {
          const n = nodes[s.i1];
          if (s.axis === 'h') pts.push([X(g.nodeX[n]), fixed(s)], [X(g.nodeX[n]), fixed(t)]);
          else pts.push([fixed(s), Y(g.nodeY[n])], [fixed(t), Y(g.nodeY[n])]);
        }
      }
      const last = nodes[nodes.length - 1];
      pts.push([X(g.nodeX[last]), Y(g.nodeY[last])]);
      return pts;
    });
    return { X, Y, polylines, tracks, segments: segsByRoute };
  }

  return { assign, DEFAULTS };
})();
