window.Wiring = window.Wiring || {};

// Orthogonal conductor routing on one schematic page. Every candidate path is scored against
// what is already on the page: overlapping or touching a conductor of another net and running
// through a symbol are heavy faults, close parallels, crossings, text hits and length are light.
// Conductors of one net may share segments; junction dots mark their branch points.
Wiring.schematicRouter = (function () {
  'use strict';

  const EPS = 0.01;
  const STUB = 1.5;
  const SV = () => Wiring.schematicSvg;

  const isV = (s) => Math.abs(s.x1 - s.x2) < EPS;
  const norm = (x1, y1, x2, y2) => ({ x1: Math.min(x1, x2), y1: Math.min(y1, y2), x2: Math.max(x1, x2), y2: Math.max(y1, y2) });
  const overlaps = (a, b, pad) => a.x1 < b.x2 + pad && b.x1 < a.x2 + pad && a.y1 < b.y2 + pad && b.y1 < a.y2 + pad;

  // A conductor counts as running through a box only when it enters it by more than the
  // shrink margin, so ends on a symbol's connection point do not count.
  function segBoxHit(s, b) {
    const shrink = 0.3;
    return s.x1 < b.x2 - shrink && s.x2 > b.x1 + shrink && s.y1 < b.y2 - shrink && s.y2 > b.y1 + shrink;
  }

  function create(area) {
    const segs = [];
    const solids = [];
    const texts = [];
    const portPts = [];
    const parent = new Map();
    const warnings = [];

    const find = (a) => {
      if (!parent.has(a)) parent.set(a, a);
      let r = a;
      while (parent.get(r) !== r) r = parent.get(r);
      parent.set(a, r);
      return r;
    };
    const union = (a, b) => { if (a && b) parent.set(find(a), find(b)); };

    function addSeg(x1, y1, x2, y2, net, tag, kind) {
      if (Math.abs(x1 - x2) < EPS && Math.abs(y1 - y2) < EPS) return;
      segs.push(Object.assign(norm(x1, y1, x2, y2), { net, tag, kind: kind || 'wire' }));
    }

    function addPath(pts, net, tag, kind) {
      for (let i = 1; i < pts.length; i++) addSeg(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], net, tag, kind);
    }

    /* Path scoring */

    function segCost(s, net) {
      let cost = 0;
      const root = find(net);
      const v = isV(s);
      segs.forEach((e) => {
        const same = find(e.net) === root;
        const ev = isV(e);
        if (v === ev) {
          const axisGap = v ? Math.abs(s.x1 - e.x1) : Math.abs(s.y1 - e.y1);
          const span = v ? Math.min(s.y2, e.y2) - Math.max(s.y1, e.y1) : Math.min(s.x2, e.x2) - Math.max(s.x1, e.x1);
          if (same) return;
          if (axisGap < 0.4 && span > -0.05) cost += 600;
          else if (axisGap < 1.3 && span > 0.5) cost += 40;
          return;
        }
        const h = v ? e : s;
        const vv = v ? s : e;
        const cx = vv.x1;
        const cy = h.y1;
        const onH = cx >= h.x1 - EPS && cx <= h.x2 + EPS;
        const onV = cy >= vv.y1 - EPS && cy <= vv.y2 + EPS;
        if (!onH || !onV) return;
        const hInterior = cx > h.x1 + EPS && cx < h.x2 - EPS;
        const vInterior = cy > vv.y1 + EPS && cy < vv.y2 - EPS;
        if (hInterior && vInterior) cost += same ? 30 : 2;
        else if (!same) cost += 600;
      });
      solids.forEach((b) => { if (segBoxHit(s, b)) cost += 300; });
      texts.forEach((b) => { if (segBoxHit(s, b)) cost += 25; });
      return cost;
    }

    function clean(pts) {
      const out = [];
      pts.forEach((p) => {
        const last = out[out.length - 1];
        if (last && Math.abs(last[0] - p[0]) < EPS && Math.abs(last[1] - p[1]) < EPS) return;
        out.push(p);
      });
      for (let i = out.length - 2; i > 0; i--) {
        const a = out[i - 1];
        const b = out[i];
        const c = out[i + 1];
        if ((Math.abs(a[0] - b[0]) < EPS && Math.abs(b[0] - c[0]) < EPS) || (Math.abs(a[1] - b[1]) < EPS && Math.abs(b[1] - c[1]) < EPS)) out.splice(i, 1);
      }
      return out;
    }

    function pathCost(pts, net) {
      let cost = 0;
      let len = 0;
      for (let i = 1; i < pts.length; i++) {
        const s = norm(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
        cost += segCost(s, net);
        len += s.x2 - s.x1 + s.y2 - s.y1;
      }
      return cost + len * 0.01 + (pts.length - 2) * 0.5;
    }

    /* Candidate paths */

    const sgn = { u: -1, d: 1, l: -1, r: 1 };
    const vertical = (d) => d === 'u' || d === 'd';

    function range(lo, hi, step) {
      const out = [];
      if (lo > hi) return out;
      const n = Math.min(400, Math.floor((hi - lo) / step));
      for (let i = 0; i <= n; i++) out.push(lo + i * step);
      if (out[out.length - 1] < hi - EPS) out.push(hi);
      return out;
    }

    // Channel interval on the axis across two ports pointing along it; null when one port
    // points away from the other.
    function channel(a, b, axis) {
      let lo = axis === 'y' ? area.y + 1 : area.x + 1;
      let hi = axis === 'y' ? area.y + area.h - 1 : area.x + area.w - 1;
      [a, b].forEach((p) => {
        const c = axis === 'y' ? p.y : p.x;
        if (sgn[p.dir] > 0) lo = Math.max(lo, c + STUB);
        else hi = Math.min(hi, c - STUB);
      });
      return lo <= hi ? [lo, hi] : null;
    }

    function candidates(a, b, pref) {
      const out = [];
      const va = vertical(a.dir);
      const vb = vertical(b.dir);
      if (va && vb) {
        if (Math.abs(a.x - b.x) < EPS && ((a.dir === 'd' && b.dir === 'u' && a.y < b.y) || (a.dir === 'u' && b.dir === 'd' && a.y > b.y))) {
          return [{ pts: [[a.x, a.y], [b.x, b.y]], dev: 0 }];
        }
        const ch = channel(a, b, 'y');
        if (ch) {
          const mid = pref && pref.y !== undefined ? pref.y : (Math.max(ch[0], Math.min(a.y, b.y)) + Math.min(ch[1], Math.max(a.y, b.y))) / 2;
          range(ch[0], ch[1], 0.5).forEach((y) => out.push({ pts: [[a.x, a.y], [a.x, y], [b.x, y], [b.x, b.y]], dev: Math.abs(y - mid) }));
        } else {
          const ya = a.y + sgn[a.dir] * 3;
          const yb = b.y + sgn[b.dir] * 3;
          const xs = range(Math.max(a.x, b.x) + 3, Math.max(a.x, b.x) + 30, 1).concat(range(Math.min(a.x, b.x) - 30, Math.min(a.x, b.x) - 3, 1));
          xs.forEach((x) => out.push({ pts: [[a.x, a.y], [a.x, ya], [x, ya], [x, yb], [b.x, yb], [b.x, b.y]], dev: 5 + Math.abs(x - a.x) * 0.1 }));
        }
        return out;
      }
      if (!va && !vb) {
        if (Math.abs(a.y - b.y) < EPS && ((a.dir === 'r' && b.dir === 'l' && a.x < b.x) || (a.dir === 'l' && b.dir === 'r' && a.x > b.x))) {
          return [{ pts: [[a.x, a.y], [b.x, b.y]], dev: 0 }];
        }
        const ch = channel(a, b, 'x');
        if (ch) {
          const mid = pref && pref.x !== undefined ? pref.x : (Math.max(ch[0], Math.min(a.x, b.x)) + Math.min(ch[1], Math.max(a.x, b.x))) / 2;
          range(ch[0], ch[1], 0.5).forEach((x) => out.push({ pts: [[a.x, a.y], [x, a.y], [x, b.y], [b.x, b.y]], dev: Math.abs(x - mid) }));
        } else {
          const xa = a.x + sgn[a.dir] * 3;
          const xb = b.x + sgn[b.dir] * 3;
          const ys = range(Math.max(a.y, b.y) + 3, Math.max(a.y, b.y) + 30, 1).concat(range(Math.min(a.y, b.y) - 30, Math.min(a.y, b.y) - 3, 1));
          ys.forEach((y) => out.push({ pts: [[a.x, a.y], [xa, a.y], [xa, y], [xb, y], [xb, b.y], [b.x, b.y]], dev: 5 + Math.abs(y - a.y) * 0.1 }));
        }
        return out;
      }
      const h = va ? b : a;
      const v = va ? a : b;
      const flip = (pts) => (va ? pts.slice().reverse() : pts);
      if ((v.x - h.x) * sgn[h.dir] >= STUB && (h.y - v.y) * sgn[v.dir] >= STUB) {
        out.push({ pts: flip([[h.x, h.y], [v.x, h.y], [v.x, v.y]]), dev: 0 });
      }
      const ys = (sgn[v.dir] > 0 ? range(v.y + STUB, v.y + 40, 1) : range(v.y - 40, v.y - STUB, 1));
      range(2, 30, 2).forEach((k) => {
        const xa = h.x + sgn[h.dir] * k;
        ys.forEach((y) => out.push({ pts: flip([[h.x, h.y], [xa, h.y], [xa, y], [v.x, y], [v.x, v.y]]), dev: 3 + k * 0.05 + Math.abs(y - v.y) * 0.02 }));
      });
      return out;
    }

    // Routes a conductor between two ports and records it; returns the polyline.
    function route(a, b, opts) {
      const o = opts || {};
      let best = null;
      candidates(a, b, o.pref).forEach((c) => {
        const pts = clean(c.pts);
        const cost = pathCost(pts, o.net) + c.dev * (o.pref ? 0.3 : 0.02);
        if (!best || cost < best.cost) best = { pts, cost };
      });
      if (!best) {
        best = { pts: [[a.x, a.y], [b.x, b.y]], cost: 9999 };
      }
      if (best.cost >= 300) warnings.push(`${o.tag || '?'}: no clean route (cost ${Math.round(best.cost)})`);
      addPath(best.pts, o.net, o.tag, 'wire');
      return best.pts;
    }

    /* Junctions: branch points of one net, on merged collinear runs */

    // Drawing faults on the finished page: conductors of different nets on one line or one
    // ending on the other (both read as a connection), and conductors through a symbol body.
    function faults() {
      const out = [];
      for (let i = 0; i < segs.length; i++) {
        for (let j = i + 1; j < segs.length; j++) {
          const s = segs[i];
          const t = segs[j];
          if (find(s.net) === find(t.net)) continue;
          const sv = isV(s);
          if (sv === isV(t)) {
            const gap = sv ? Math.abs(s.x1 - t.x1) : Math.abs(s.y1 - t.y1);
            const span = sv ? Math.min(s.y2, t.y2) - Math.max(s.y1, t.y1) : Math.min(s.x2, t.x2) - Math.max(s.x1, t.x1);
            if (gap < 0.05 && span > -EPS) out.push(`conductors ${s.tag} and ${t.tag} lie on top of each other`);
            continue;
          }
          const h = sv ? t : s;
          const v = sv ? s : t;
          const meet = v.x1 >= h.x1 - EPS && v.x1 <= h.x2 + EPS && h.y1 >= v.y1 - EPS && h.y1 <= v.y2 + EPS;
          const crossing = v.x1 > h.x1 + EPS && v.x1 < h.x2 - EPS && h.y1 > v.y1 + EPS && h.y1 < v.y2 - EPS;
          if (meet && !crossing) out.push(`conductor ${s.tag} ends on ${t.tag}`);
        }
      }
      segs.forEach((s) => solids.forEach((b) => { if (segBoxHit(s, b)) out.push(`conductor ${s.tag} runs through a symbol`); }));
      return [...new Set(out)];
    }

    function junctions() {
      const byNet = new Map();
      segs.forEach((s) => {
        const r = find(s.net);
        if (!byNet.has(r)) byNet.set(r, []);
        byNet.get(r).push(s);
      });
      const dots = [];
      byNet.forEach((list) => {
        const runs = [];
        ['v', 'h'].forEach((axis) => {
          const groups = new Map();
          list.filter((s) => (axis === 'v') === isV(s)).forEach((s) => {
            const key = (axis === 'v' ? s.x1 : s.y1).toFixed(2);
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(axis === 'v' ? [s.y1, s.y2] : [s.x1, s.x2]);
          });
          groups.forEach((ivs, key) => {
            ivs.sort((p, q) => p[0] - q[0]);
            let cur = ivs[0].slice();
            const flush = () => runs.push({ axis, c: Number(key), a: cur[0], b: cur[1] });
            ivs.slice(1).forEach((iv) => {
              if (iv[0] <= cur[1] + EPS) cur[1] = Math.max(cur[1], iv[1]);
              else { flush(); cur = iv.slice(); }
            });
            flush();
          });
        });
        const pts = [];
        runs.forEach((r) => {
          pts.push(r.axis === 'v' ? [r.c, r.a] : [r.a, r.c]);
          pts.push(r.axis === 'v' ? [r.c, r.b] : [r.b, r.c]);
        });
        const seen = new Set();
        pts.forEach(([x, y]) => {
          const key = `${x.toFixed(2)},${y.toFixed(2)}`;
          if (seen.has(key)) return;
          seen.add(key);
          let deg = portPts.some((p) => Math.abs(p[0] - x) < EPS && Math.abs(p[1] - y) < EPS) ? 1 : 0;
          runs.forEach((r) => {
            const along = r.axis === 'v' ? y : x;
            const across = r.axis === 'v' ? x : y;
            if (Math.abs(across - r.c) > EPS) return;
            if (Math.abs(along - r.a) < EPS || Math.abs(along - r.b) < EPS) deg += 1;
            else if (along > r.a && along < r.b) deg += 2;
          });
          if (deg >= 3) dots.push({ x, y });
        });
      });
      return dots;
    }

    /* Free spots for texts */

    // ignore: a connection tag (its own conductor) or a predicate over segments. Texts keep
    // TEXT_GAP to every other line; touching counts as a hit.
    const TEXT_GAP = 0.25;
    function textHits(box, ignore) {
      if (texts.some((t) => overlaps(t, box, 0.15))) return true;
      if (solids.some((b) => overlaps(b, box, 0.1))) return true;
      const skip = typeof ignore === 'function' ? ignore : (s) => ignore !== undefined && s.tag === ignore;
      return segs.some((s) => !skip(s) && s.x1 <= box.x2 + TEXT_GAP && s.x2 >= box.x1 - TEXT_GAP && s.y1 <= box.y2 + TEXT_GAP && s.y2 >= box.y1 - TEXT_GAP);
    }

    function inArea(box) {
      return box.x1 >= area.x + 0.3 && box.x2 <= area.x + area.w - 0.3 && box.y1 >= area.y + 0.3 && box.y2 <= area.y + area.h - 0.3;
    }

    // First candidate text primitive that collides with nothing; falls back to the first.
    function placeText(cands, ignoreTag) {
      const ok = cands.find((p) => {
        const box = SV().textBox(p);
        return inArea(box) && !textHits(box, ignoreTag);
      });
      const chosen = ok || cands[0];
      if (chosen) texts.push(SV().textBox(chosen));
      return { prim: chosen, clean: !!ok };
    }

    return {
      segs, solids, texts, warnings,
      addSeg, addPath, union, find, route, junctions, faults, placeText, textHits,
      addSolid: (b) => solids.push(b),
      addText: (b) => texts.push(b),
      addPort: (x, y) => portPts.push([x, y])
    };
  }

  return { create };
})();
