window.Wiring = window.Wiring || {};

// IEC 60617 symbol library of the schematic set, part 1: registry, placement and the switching
// devices. A symbol is drawn in local mm coordinates with current flowing top to bottom; its
// connection points (ports) carry an exit direction. Pole pitch P is the spacing of the poles of
// multi-pole devices. Part 2 (schematic-symbols-devices.js) adds converters, loads, terminals,
// connectors and boxes.
Wiring.schematicSymbols = (function () {
  'use strict';

  const P = 6;
  const SIZE = { pin: 1.9, des: 2.8, text: 2.1, small: 1.7 };
  const types = {};

  /* Local drawing helper */

  function canvas() {
    const prims = [];
    const solids = [];
    const g = {
      prims,
      solids,
      line(x1, y1, x2, y2, s) { prims.push({ t: 'line', x1, y1, x2, y2, s: s || 'sym' }); return g; },
      poly(pts, closed, s, fill) { prims.push({ t: 'poly', pts, closed: !!closed, s: s || 'sym', fill: !!fill }); return g; },
      circle(cx, cy, r, s, fill) { prims.push({ t: 'circle', cx, cy, r, s: s === null ? null : (s || 'sym'), fill: !!fill }); return g; },
      ellipse(cx, cy, rx, ry, s) { prims.push({ t: 'ellipse', cx, cy, rx, ry, s: s || 'sym' }); return g; },
      arc(x1, y1, x2, y2, r, large, sweep, s) { prims.push({ t: 'arc', x1, y1, x2, y2, r, large, sweep, s: s || 'sym' }); return g; },
      rect(x, y, w, h, s, fill) { prims.push({ t: 'rect', x, y, w, h, s: s || 'sym', fill: !!fill }); return g; },
      // side: direction from the point to the text, kept upright after rotation.
      text(x, y, text, size, o) {
        if (text === undefined || text === null || text === '') return g;
        prims.push(Object.assign({ t: 'text', x, y, text: String(text), size: size || SIZE.pin }, o || {}));
        return g;
      },
      solid(x1, y1, x2, y2) { solids.push({ x1, y1, x2, y2 }); return g; }
    };
    return g;
  }

  // Pin number beside a vertical lead: right of the lead near its port end.
  function pinNum(g, x, y, text, up) {
    g.text(x + 0.7, up ? y + 1.9 : y - 1.9, text, SIZE.pin, { side: [1, 0], gap: 0 });
  }

  function define(name, def) {
    types[name] = def;
  }

  /* Placement */

  function placeText(p, T) {
    const at = T.pt(p.x, p.y);
    const out = Object.assign({}, p, { x: at[0], y: at[1] });
    if (!p.side) {
      out.anchor = p.anchor || 'middle';
      out.vb = p.vb || 'mid';
      return out;
    }
    const v = T.vec(p.side[0], p.side[1]);
    const gap = p.gap === undefined ? 0.6 : p.gap;
    out.anchor = v[0] > 0.3 ? 'start' : v[0] < -0.3 ? 'end' : 'middle';
    out.vb = v[1] > 0.3 ? 'top' : v[1] < -0.3 ? 'bottom' : 'mid';
    out.x += v[0] * gap;
    out.y += v[1] * gap;
    delete out.side;
    return out;
  }

  function placePrim(p, T) {
    switch (p.t) {
      case 'line': {
        const a = T.pt(p.x1, p.y1);
        const b = T.pt(p.x2, p.y2);
        return Object.assign({}, p, { x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
      }
      case 'poly':
        return Object.assign({}, p, { pts: p.pts.map((q) => T.pt(q[0], q[1])) });
      case 'rect': {
        const pts = [[p.x, p.y], [p.x + p.w, p.y], [p.x + p.w, p.y + p.h], [p.x, p.y + p.h]].map((q) => T.pt(q[0], q[1]));
        return { t: 'poly', pts, closed: true, s: p.s, fill: p.fill };
      }
      case 'circle': {
        const c = T.pt(p.cx, p.cy);
        return Object.assign({}, p, { cx: c[0], cy: c[1] });
      }
      case 'ellipse': {
        const c = T.pt(p.cx, p.cy);
        const v = T.vec(1, 0);
        return Object.assign({}, p, { cx: c[0], cy: c[1], rx: v[0] ? p.rx : p.ry, ry: v[0] ? p.ry : p.rx });
      }
      case 'arc': {
        const a = T.pt(p.x1, p.y1);
        const b = T.pt(p.x2, p.y2);
        return Object.assign({}, p, { x1: a[0], y1: a[1], x2: b[0], y2: b[1], sweep: T.mirrored ? !p.sweep : p.sweep });
      }
      case 'text':
        return placeText(p, T);
      default:
        return p;
    }
  }

  function boxOf(pts) {
    return {
      x1: Math.min(...pts.map((q) => q[0])), y1: Math.min(...pts.map((q) => q[1])),
      x2: Math.max(...pts.map((q) => q[0])), y2: Math.max(...pts.map((q) => q[1]))
    };
  }

  function primPoints(p) {
    switch (p.t) {
      case 'line': return [[p.x1, p.y1], [p.x2, p.y2]];
      case 'poly': return p.pts;
      case 'circle': return [[p.cx - p.r, p.cy - p.r], [p.cx + p.r, p.cy + p.r]];
      case 'ellipse': return [[p.cx - p.rx, p.cy - p.ry], [p.cx + p.rx, p.cy + p.ry]];
      case 'arc': return [[p.x1, p.y1], [p.x2, p.y2], [(p.x1 + p.x2) / 2 - p.r, (p.y1 + p.y2) / 2 - p.r], [(p.x1 + p.x2) / 2 + p.r, (p.y1 + p.y2) / 2 + p.r]];
      default: return [];
    }
  }

  // spec: the page-definition entry (sym, at, rot, flip, anchor and symbol parameters);
  // txt(key): pin text of a port. Returns page-space prims, ports, solids and the outline box.
  function place(spec, txt) {
    const def = types[spec.sym];
    if (!def) throw new Error(`unknown symbol type '${spec.sym}'`);
    const built = def.build(spec, txt || (() => ''));
    let at = spec.at || [0, 0];
    if (spec.anchor && built.ports[spec.anchor]) {
      const probe = Wiring.schematicSvg.transform([0, 0], spec.rot, spec.flip);
      const v = probe.pt(built.ports[spec.anchor].x, built.ports[spec.anchor].y);
      at = [at[0] - v[0], at[1] - v[1]];
    }
    const T = Wiring.schematicSvg.transform(at, spec.rot, spec.flip);
    const prims = built.prims.map((p) => Object.assign(placePrim(p, T), p.t === 'text' ? { own: 'sym' } : {}));
    const ports = {};
    Object.entries(built.ports).forEach(([key, port]) => {
      const q = T.pt(port.x, port.y);
      ports[key] = Object.assign({}, port, { key, x: q[0], y: q[1], dir: T.dir(port.dir) });
    });
    const solids = built.solids.map((s) => boxOf([T.pt(s.x1, s.y1), T.pt(s.x2, s.y2)]));
    const graphic = prims.filter((p) => p.t !== 'text').flatMap(primPoints);
    const outline = graphic.length ? boxOf(graphic) : { x1: at[0], y1: at[1], x2: at[0], y2: at[1] };
    return { prims, ports, solids, outline, keepLabel: built.keepLabel };
  }

  // Port-key to pin-spec bindings of a page-definition entry.
  function bindings(spec) {
    const def = types[spec.sym];
    return def && def.bind ? def.bind(spec) : Object.assign({}, spec.ports || {});
  }

  /* Binding helpers shared by the symbol types */

  // poles: [[topPin, bottomPin], ...] or pins: [topPin, bottomPin] for one pole.
  function polePairs(spec) {
    if (spec.poles) return spec.poles.map((p) => (Array.isArray(p) ? p : p.pins || []));
    if (spec.pins) return [spec.pins];
    return [[]];
  }

  function bindPoles(spec) {
    const out = {};
    polePairs(spec).forEach((pair, i) => {
      if (pair[0] !== undefined && pair[0] !== null && pair[0] !== '') out[`t${i}`] = pair[0];
      if (pair[1] !== undefined && pair[1] !== null && pair[1] !== '') out[`b${i}`] = pair[1];
    });
    return Object.assign(out, spec.ports || {});
  }

  /* Switching devices */

  // Moving contact pivoting at (x, 9.5); NO leans left, open.
  function noPole(g, x, txt, i) {
    g.line(x, 0, x, 4.5).line(x, 9.5, x - 2.6, 4.8).line(x, 9.5, x, 12);
    pinNum(g, x, 0, txt(`t${i}`), true);
    pinNum(g, x, 12, txt(`b${i}`), false);
    g.solid(x - 2.8, 3.5, x + 1, 10);
    return x - 1.38;
  }

  function ncPole(g, x, txt, i) {
    g.line(x, 0, x, 4.5).line(x, 4.5, x + 2.2, 4.5).line(x, 9.5, x + 2.6, 4.0).line(x, 9.5, x, 12);
    pinNum(g, x, 0, txt(`t${i}`), true);
    pinNum(g, x, 12, txt(`b${i}`), false);
    g.solid(x - 0.5, 3.5, x + 2.8, 10);
    return x + 1.18;
  }

  // Change-over: common at the bottom, NC fixed contact top left, NO top right.
  function coPole(g, x, txt, i) {
    g.line(x - 2.5, 0, x - 2.5, 4.5).line(x - 2.5, 4.5, x - 0.9, 4.5)
      .line(x + 2.5, 0, x + 2.5, 4.5)
      .line(x, 9.5, x - 1.8, 4.0).line(x, 9.5, x, 12);
    g.text(x - 3.2, 1.9, txt(`nc${i}`), SIZE.pin, { side: [-1, 0], gap: 0 });
    g.text(x + 3.2, 1.9, txt(`no${i}`), SIZE.pin, { side: [1, 0], gap: 0 });
    pinNum(g, x, 12, txt(`c${i}`), false);
    g.solid(x - 2.9, 3.5, x + 2.9, 10);
    return x - 0.82;
  }

  function linkage(g, from, mids, y) {
    const xs = [from].concat(mids).sort((a, b) => a - b);
    g.line(xs[0], y, xs[xs.length - 1], y, 'link');
  }

  function actuatorGlyph(g, kind, ax, y) {
    switch (kind) {
      case 'mushroom':
        g.line(ax, y - 2.2, ax, y + 2.2).arc(ax, y - 2.2, ax, y + 2.2, 2.2, false, false);
        g.solid(ax - 2.3, y - 2.3, ax, y + 2.3);
        break;
      case 'position':
        g.poly([[ax, y], [ax - 2.2, y - 1.4], [ax - 2.2, y + 1.4]], true);
        g.solid(ax - 2.3, y - 1.5, ax, y + 1.5);
        break;
      case 'rotary':
        g.poly([[ax + 0.9, y - 1.6], [ax, y - 1.6], [ax, y + 1.6], [ax - 0.9, y + 1.6]]);
        g.solid(ax - 1, y - 1.7, ax + 1, y + 1.7);
        break;
      case 'push':
        g.poly([[ax - 0.9, y - 1.6], [ax, y - 1.6], [ax, y + 1.6], [ax - 0.9, y + 1.6]]);
        g.solid(ax - 1, y - 1.7, ax, y + 1.7);
        break;
      default:
        break;
    }
  }

  // Positive opening (IEC 60947-5-1 Annex K): arrow in a circle on the linkage.
  function positiveGlyph(g, cx, y) {
    g.circle(cx, y, 1.1).line(cx - 0.6, y, cx + 0.6, y).poly([[cx + 0.75, y], [cx + 0.1, y - 0.45], [cx + 0.1, y + 0.45]], true, 'sym', true);
  }

  // Latching (detent): notch below the linkage.
  function latchGlyph(g, x, y) {
    g.poly([[x - 0.6, y], [x, y + 1.1], [x + 0.6, y]]);
  }

  // switch: poles [{ type: 'no'|'nc'|'co', pins: [...], dx }], actuator, latch, positive.
  define('switch', {
    bind(spec) {
      const out = {};
      (spec.poles || []).forEach((p, i) => {
        const pins = p.pins || [];
        if (p.type === 'co') {
          ['c', 'nc', 'no'].forEach((k, j) => { if (pins[j]) out[`${k}${i}`] = pins[j]; });
        } else {
          if (pins[0]) out[`t${i}`] = pins[0];
          if (pins[1]) out[`b${i}`] = pins[1];
        }
      });
      return out;
    },
    build(spec, txt) {
      const g = canvas();
      const ports = {};
      const mids = [];
      (spec.poles || []).forEach((p, i) => {
        const x = p.dx !== undefined ? p.dx : i * P;
        if (p.type === 'co') {
          mids.push(coPole(g, x, txt, i));
          ports[`nc${i}`] = { x: x - 2.5, y: 0, dir: 'u' };
          ports[`no${i}`] = { x: x + 2.5, y: 0, dir: 'u' };
          ports[`c${i}`] = { x, y: 12, dir: 'd' };
        } else {
          mids.push(p.type === 'nc' ? ncPole(g, x, txt, i) : noPole(g, x, txt, i));
          ports[`t${i}`] = { x, y: 0, dir: 'u' };
          ports[`b${i}`] = { x, y: 12, dir: 'd' };
        }
      });
      const act = spec.actuator && spec.actuator !== 'none';
      if (act || mids.length > 1) {
        const first = Math.min(...(spec.poles || []).map((p, i) => (p.dx !== undefined ? p.dx : i * P)));
        const ax = first - (spec.positive ? 7.5 : 4.5);
        linkage(g, act ? ax : Math.min(...mids), mids, 7);
        if (act) actuatorGlyph(g, spec.actuator, ax, 7);
        if (spec.latch) latchGlyph(g, ax + 1.6, 7);
        if (spec.positive) positiveGlyph(g, ax + 3.6, 7);
      }
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Circuit breaker: switch with the breaker cross on the fixed contact.
  define('mcb', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      const ports = {};
      const mids = polePairs(spec).map((_, i) => {
        const x = i * P;
        g.line(x - 0.8, 3.7, x + 0.8, 5.3).line(x - 0.8, 5.3, x + 0.8, 3.7);
        ports[`t${i}`] = { x, y: 0, dir: 'u' };
        ports[`b${i}`] = { x, y: 12, dir: 'd' };
        return noPole(g, x, txt, i);
      });
      if (mids.length > 1) linkage(g, mids[0], mids, 7);
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Residual current device: switch poles through a summation transformer with I-delta release;
  // rcdType ('A', 'F', 'B') is written under the release.
  define('rccb', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      const ports = {};
      const pairs = polePairs(spec);
      const mids = pairs.map((_, i) => {
        const x = i * P;
        g.line(x, 0, x, 4.5).line(x, 9.5, x - 2.6, 4.8).line(x, 9.5, x, 16);
        pinNum(g, x, 0, txt(`t${i}`), true);
        pinNum(g, x, 16, txt(`b${i}`), false);
        ports[`t${i}`] = { x, y: 0, dir: 'u' };
        ports[`b${i}`] = { x, y: 16, dir: 'd' };
        return x - 1.38;
      });
      const last = (pairs.length - 1) * P;
      const cx = last / 2;
      const rx = last / 2 + 2;
      g.ellipse(cx, 11.6, rx, 1.2);
      g.rect(-9, 9.6, 4.2, 4).text(-6.9, 11.6, 'I\u0394', SIZE.small);
      g.line(-4.8, 11.6, cx - rx, 11.6, 'link').line(-6.9, 9.6, -6.9, 7, 'link');
      if (spec.rcdType) g.text(-6.9, 15.1, `type ${spec.rcdType}`, SIZE.small);
      linkage(g, -6.9, mids, 7);
      g.solid(-9.1, 3.5, last + 1, spec.rcdType ? 16 : 13.7);
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Switch-disconnector with rotary handle: isolating bar and load-break circle on the fixed contact.
  define('switchDisc', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      const ports = {};
      const mids = polePairs(spec).map((_, i) => {
        const x = i * P;
        g.line(x, 0, x, 3.6).line(x - 0.8, 3.6, x + 0.8, 3.6).circle(x, 4.15, 0.55);
        g.line(x, 9.5, x - 2.6, 4.8).line(x, 9.5, x, 12);
        pinNum(g, x, 0, txt(`t${i}`), true);
        pinNum(g, x, 12, txt(`b${i}`), false);
        g.solid(x - 2.8, 3.4, x + 1, 10);
        ports[`t${i}`] = { x, y: 0, dir: 'u' };
        ports[`b${i}`] = { x, y: 12, dir: 'd' };
        return x - 1.38;
      });
      linkage(g, -4.6, mids, 7);
      actuatorGlyph(g, 'rotary', -4.6, 7);
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  define('fuse', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      g.line(0, 0, 0, 3.5).rect(-0.9, 3.5, 1.8, 5).line(0, 3.5, 0, 8.5).line(0, 8.5, 0, 12);
      pinNum(g, 0.6, 0, txt('t0'), true);
      pinNum(g, 0.6, 12, txt('b0'), false);
      g.solid(-1, 3.4, 1, 8.6);
      return { prims: g.prims, ports: { t0: { x: 0, y: 0, dir: 'u' }, b0: { x: 0, y: 12, dir: 'd' } }, solids: g.solids };
    }
  });

  // Relay coil; the contact mirror is drawn by the page renderer.
  define('coil', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      g.line(0, 0, 0, 4.4).rect(-2.8, 4.4, 5.6, 3.2).line(0, 7.6, 0, 12);
      pinNum(g, 0, 0, txt('t0'), true);
      pinNum(g, 0, 12, txt('b0'), false);
      g.solid(-2.9, 4.3, 2.9, 7.7);
      return { prims: g.prims, ports: { t0: { x: 0, y: 0, dir: 'u' }, b0: { x: 0, y: 12, dir: 'd' } }, solids: g.solids };
    }
  });

  // Electromagnetic brake: actuating coil coupled to the brake.
  define('brake', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      g.line(0, 0, 0, 4.2).rect(-2.8, 4.2, 5.6, 3.6).line(0, 7.8, 0, 12);
      g.line(2.8, 6, 5.2, 6, 'link').line(5.2, 4.2, 5.2, 7.8).line(6.2, 4.2, 6.2, 7.8).line(4.6, 6, 6.8, 6);
      pinNum(g, 0, 0, txt('t0'), true);
      pinNum(g, 0, 12, txt('b0'), false);
      g.solid(-2.9, 4.1, 6.9, 7.9);
      return { prims: g.prims, ports: { t0: { x: 0, y: 0, dir: 'u' }, b0: { x: 0, y: 12, dir: 'd' } }, solids: g.solids };
    }
  });

  return { define, place, bindings, canvas, pinNum, polePairs, bindPoles, types, P, SIZE };
})();
