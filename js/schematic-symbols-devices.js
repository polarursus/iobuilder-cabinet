window.Wiring = window.Wiring || {};

// IEC 60617 symbol library, part 2: converter, lamps, motor, sensor, terminals, plug and socket, splice,
// mains inlet module, earthing, diode, fan and black boxes (PC, drive) with terminal lists.
(function () {
  'use strict';

  const S = Wiring.schematicSymbols;
  const { canvas, pinNum, define, bindPoles, P, SIZE } = S;

  const listBind = (prefix, list) => {
    const out = {};
    (list || []).forEach((pin, i) => { if (pin !== undefined && pin !== null && pin !== '') out[`${prefix}${i}`] = pin; });
    return out;
  };
  const portBind = (list) => listBind('p', list);

  // AC/DC converter: square with diagonal, inputs on top, outputs at the bottom.
  define('psu', {
    bind: (spec) => Object.assign(listBind('in', spec.inputs), listBind('out', spec.outputs)),
    build(spec, txt) {
      const g = canvas();
      const ins = spec.inputs || [];
      const outs = spec.outputs || [];
      const n = Math.max(ins.length, outs.length, 2);
      const x0 = -P / 2 - 1;
      const x1 = (n - 1) * P + P / 2 + 1;
      const cx = ((n - 1) * P) / 2;
      const ports = {};
      g.rect(x0, 4, x1 - x0, 16).line(x0, 20, x1, 4);
      g.text(x0 + (x1 - x0) * 0.27, 8.2, '~', 3.6).text(x0 + (x1 - x0) * 0.73, 15.6, '=', 3.6);
      ins.forEach((_, i) => {
        const x = i * P;
        g.line(x, 0, x, 4);
        pinNum(g, x, 0, txt(`in${i}`), true);
        ports[`in${i}`] = { x, y: 0, dir: 'u' };
      });
      outs.forEach((_, j) => {
        const x = cx + (j - (outs.length - 1) / 2) * P;
        g.line(x, 20, x, 24);
        pinNum(g, x, 24, txt(`out${j}`), false);
        ports[`out${j}`] = { x, y: 24, dir: 'd' };
      });
      g.solid(x0, 4, x1, 20);
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  function lampAt(g, x, color) {
    g.line(x, 0, x, 3.5).circle(x, 6, 2.5).line(x, 8.5, x, 12);
    const d = 2.5 * Math.SQRT1_2;
    g.line(x - d, 6 - d, x + d, 6 + d).line(x + d, 6 - d, x - d, 6 + d);
    g.text(x + 3.1, 6, color, SIZE.pin, { side: [1, 0], gap: 0 });
    g.solid(x - 2.6, 3.4, x + 2.6, 8.6);
  }

  define('lamp', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      lampAt(g, 0, spec.color);
      pinNum(g, 0, 0, txt('t0'), true);
      pinNum(g, 0, 12, txt('b0'), false);
      return { prims: g.prims, ports: { t0: { x: 0, y: 0, dir: 'u' }, b0: { x: 0, y: 12, dir: 'd' } }, solids: g.solids };
    }
  });

  // Light column: one lamp per tier, commoned at the bottom.
  define('lightColumn', {
    bind: (spec) => Object.assign(listBind('t', (spec.tiers || []).map((t) => t.pin)), spec.common ? { com: spec.common } : {}),
    build(spec, txt) {
      const g = canvas();
      const tiers = spec.tiers || [];
      const pitch = spec.pitch || 10;
      const last = (tiers.length - 1) * pitch;
      const ports = {};
      tiers.forEach((t, i) => {
        const x = i * pitch;
        lampAt(g, x, t.color);
        g.text(x + 0.7, 1.2, txt(`t${i}`), SIZE.pin, { side: [1, 0], gap: 0 });
        ports[`t${i}`] = { x, y: 0, dir: 'u' };
      });
      const cx = last / 2;
      g.line(0, 12, last, 12).line(cx, 12, cx, 16.5);
      g.text(cx + 0.7, 15.1, txt('com'), SIZE.pin, { side: [1, 0], gap: 0 });
      ports.com = { x: cx, y: 16.5, dir: 'd' };
      g.rect(-4, 2.6, last + 10.5, 10.6, 'box');
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Three-phase motor with PE and an optional encoder coupled to the shaft.
  define('motor', {
    build(spec, txt) {
      const g = canvas();
      const r = 7;
      const cy = 13;
      const edge = (dx) => cy - Math.sqrt(r * r - dx * dx);
      g.circle(6, cy, r).text(6, 11.6, 'M', 3.6, { bold: true }).text(6, 16.4, spec.phases || '3~', 2.4);
      g.line(0, 0, 0, edge(6)).line(6, 0, 6, cy - r).line(12, 0, 12, edge(6));
      g.line(18, 0, 18, 12).line(18, 12, 6 + Math.sqrt(r * r - 1), 12);
      const ports = { U: { x: 0, y: 0, dir: 'u' }, V: { x: 6, y: 0, dir: 'u' }, W: { x: 12, y: 0, dir: 'u' }, PE: { x: 18, y: 0, dir: 'u' } };
      ['U', 'V', 'W', 'PE'].forEach((k) => pinNum(g, ports[k].x, 0, txt(k), true));
      g.solid(-1, cy - r, 13, cy + r);
      if (spec.encoder) {
        g.line(6 + Math.sqrt(r * r - 9), 16, 22, 16, 'link').rect(22, 13.5, 5, 5).text(24.5, 16, 'G', 2.4);
        ports.ENC = { x: 29.5, y: 16, dir: 'r' };
        g.line(27, 16, 29.5, 16);
        g.text(27.4, 14.6, txt('ENC'), SIZE.pin, { side: [1, -1], gap: 0 });
        g.solid(22, 13.5, 27, 18.5);
      }
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Three-wire proximity sensor: supply on top (BN +, BU 0 V), switching output (BK) below.
  define('sensor3', {
    build(spec, txt) {
      const g = canvas();
      g.rect(-2, 4, 16, 10).line(0, 0, 0, 4).line(12, 0, 12, 4).line(6, 14, 6, 18);
      g.poly([[2.6, 7.3], [4.3, 9], [2.6, 10.7], [0.9, 9]], true);
      (spec.inner || []).forEach((t, i) => g.text(9.2, 7.6 + i * 2.8, t, SIZE.small));
      const lead = (key) => String(txt(key)).split(/\s/)[0];
      g.text(-0.7, 1.9, lead('BN'), SIZE.pin, { side: [-1, 0], gap: 0 });
      g.text(12.7, 1.9, lead('BU'), SIZE.pin, { side: [1, 0], gap: 0 });
      g.text(6.7, 16.1, lead('BK'), SIZE.pin, { side: [1, 0], gap: 0 });
      g.solid(-2, 4, 14, 14);
      return { prims: g.prims, ports: { BN: { x: 0, y: 0, dir: 'u' }, BU: { x: 12, y: 0, dir: 'u' }, BK: { x: 6, y: 18, dir: 'd' } }, solids: g.solids };
    }
  });

  // Terminal: circle with its number. tap 'u'/'d' joins the rail on that side internally, so
  // the pin's conductors use the other end.
  define('terminal', {
    bind(spec) {
      if (spec.t || spec.b) return Object.assign({}, spec.t ? { t: spec.t } : {}, spec.b ? { b: spec.b } : {});
      if (!spec.pin) return {};
      return spec.tap === 'd' ? { t: spec.pin } : { b: spec.pin };
    },
    build(spec, txt) {
      const g = canvas();
      g.circle(0, 0, 0.8);
      const side = spec.numSide || [1, 0];
      g.text(side[0] * 1.3, side[1] * 1.3, txt('num'), SIZE.pin, { side, gap: 0 });
      g.solid(-0.8, -0.8, 0.8, 0.8);
      return { prims: g.prims, ports: { t: { x: 0, y: -0.8, dir: 'u' }, b: { x: 0, y: 0.8, dir: 'd' } }, solids: g.solids };
    }
  });

  // Terminal with several clamps on one potential: a bar with clamps on top and bottom.
  define('terminalBar', {
    bind: (spec) => portBind(spec.ports),
    build(spec, txt) {
      const g = canvas();
      const list = spec.ports || [];
      const xs = list.map((p) => p.dx || 0);
      const xa = Math.min(...xs) - 1.2;
      const xb = Math.max(...xs) + 1.2;
      g.rect(xa, -0.9, xb - xa, 1.8);
      const ports = {};
      list.forEach((p, i) => {
        const up = p.side !== 'b';
        ports[`p${i}`] = { x: p.dx || 0, y: up ? -0.9 : 0.9, dir: up ? 'u' : 'd' };
      });
      g.text(xa - 0.8, 0, txt('num'), SIZE.pin, { side: [-1, 0], gap: 0 });
      g.solid(xa, -0.9, xb, 0.9);
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Poles bound as a{i} on top and b{i} below; merge 'b' binds every lower pin to one port b.
  const poleBind = (spec) => {
    const out = {};
    S.polePairs(spec).forEach((pair, i) => {
      if (pair[0]) out[`a${i}`] = pair[0];
      if (pair[1]) out[spec.merge === 'b' ? 'b' : `b${i}`] = pair[1];
    });
    return Object.assign(out, spec.ports || {});
  };

  // Plug and socket per pole: socket (a) on top, plug (b) below. male / female draw one half;
  // merge 'b' joins the plug leads into one cable port.
  define('plug', {
    bind: poleBind,
    build(spec, txt) {
      const g = canvas();
      const pairs = S.polePairs(spec);
      const ports = {};
      const last = (pairs.length - 1) * P;
      pairs.forEach((_, i) => {
        const x = i * P;
        if (!spec.male) {
          g.line(x, 0, x, 3.2).arc(x - 1.5, 4.7, x + 1.5, 4.7, 1.5, false, true);
          pinNum(g, x, 0, txt(`a${i}`), true);
          ports[`a${i}`] = { x, y: 0, dir: 'u' };
        }
        if (!spec.female) {
          g.rect(x - 0.45, 4.1, 0.9, 2.6, 'sym', true);
          if (spec.merge === 'b') {
            g.line(x, 6.7, x, 8.5);
          } else {
            g.line(x, 6.7, x, 10);
            pinNum(g, x, 10, txt(`b${i}`), false);
            ports[`b${i}`] = { x, y: 10, dir: 'd' };
          }
        }
        g.solid(x - 1.6, 3.1, x + 1.6, 6.8);
      });
      if (spec.merge === 'b' && !spec.female) {
        g.line(0, 8.5, last, 8.5).line(last / 2, 8.5, last / 2, 10);
        pinNum(g, last / 2, 10, txt('b'), false);
        ports.b = { x: last / 2, y: 10, dir: 'd' };
      }
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Soldered splice per pole (IEC 60617 junction): the lead runs through a filled dot, the
  // incoming lead (a) on top, the outgoing one (b) below; merge 'b' as for the plug.
  define('splice', {
    bind: poleBind,
    build(spec, txt) {
      const g = canvas();
      const pairs = S.polePairs(spec);
      const ports = {};
      const last = (pairs.length - 1) * P;
      const merged = spec.merge === 'b';
      pairs.forEach((_, i) => {
        const x = i * P;
        g.line(x, 0, x, merged ? 8.5 : 10).circle(x, 5, 0.7, 'sym', true);
        pinNum(g, x, 0, txt(`a${i}`), true);
        ports[`a${i}`] = { x, y: 0, dir: 'u' };
        if (!merged) {
          pinNum(g, x, 10, txt(`b${i}`), false);
          ports[`b${i}`] = { x, y: 10, dir: 'd' };
        }
        g.solid(x - 1.2, 3.8, x + 1.2, 6.2);
      });
      if (merged) {
        g.line(0, 8.5, last, 8.5).line(last / 2, 8.5, last / 2, 10);
        pinNum(g, last / 2, 10, txt('b'), false);
        ports.b = { x: last / 2, y: 10, dir: 'd' };
      }
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Mains inlet module drawn as one device in a dash-dot outline. Poles L, N, PE: the cord
  // connector (a, socket half) on the inlet pin, the fuse in L, the 2-pole rocker switch, its
  // lamp across the switched L and N, the filter over all three poles, the output tabs (b).
  // rating: text beside the fuse.
  define('inletModule', {
    bind(spec) {
      const out = {};
      S.polePairs(spec).slice(0, 3).forEach((pair, i) => {
        if (pair[0]) out[`a${i}`] = pair[0];
        if (pair[1]) out[`b${i}`] = pair[1];
      });
      return Object.assign(out, spec.ports || {});
    },
    build(spec, txt) {
      const g = canvas();
      const ports = {};
      const xs = [0, P, 2 * P];
      xs.forEach((x, i) => {
        g.line(x, 0, x, 3.2).arc(x - 1.5, 4.7, x + 1.5, 4.7, 1.5, false, true);
        g.rect(x - 0.45, 4.1, 0.9, 2.6, 'sym', true);
        pinNum(g, x, 0, txt(`a${i}`), true);
        ports[`a${i}`] = { x, y: 0, dir: 'u' };
        g.solid(x - 1.6, 3.1, x + 1.6, 6.8);
        g.line(x, 37, x, 41);
        pinNum(g, x, 41, txt(`b${i}`), false);
        ports[`b${i}`] = { x, y: 41, dir: 'd' };
      });
      const [xl, xn, xpe] = xs;
      g.line(xl, 6.7, xl, 8).rect(xl - 0.9, 8, 1.8, 5).line(xl, 8, xl, 13).line(xl, 13, xl, 14);
      g.text(xl - 1.5, 10.5, spec.rating, SIZE.small, { side: [-1, 0], gap: 0 });
      g.line(xn, 6.7, xn, 14);
      const mids = [xl, xn].map((x) => {
        g.line(x, 14, x, 18.5).line(x, 23.5, x - 2.6, 18.8).line(x, 23.5, x, 31);
        return x - 1.38;
      });
      const ax = xl - 4.5;
      g.line(ax, 21, Math.max(...mids), 21, 'link').line(ax, 19.4, ax, 22.6);
      const ly = 27.5;
      const cx = (xl + xn) / 2;
      const r = 1.9;
      const d = r * Math.SQRT1_2;
      g.line(xl, ly, cx - r, ly).line(cx + r, ly, xn, ly).circle(cx, ly, r);
      g.line(cx - d, ly - d, cx + d, ly + d).line(cx + d, ly - d, cx - d, ly + d);
      g.circle(xl, ly, 0.45, 'sym', true).circle(xn, ly, 0.45, 'sym', true);
      g.line(xpe, 6.7, xpe, 31);
      g.rect(xl - 2.5, 31, xpe - xl + 10.5, 6);
      g.text(xpe + 4.5, 32.9, 'EMI', SIZE.small).text(xpe + 4.5, 35.2, 'filter', SIZE.small);
      g.text(xpe + 9.5, 7.3, 'C14', SIZE.small, { side: [-1, 0], gap: 0 });
      g.rect(xl - 7.5, 5.6, xpe - xl + 17.5, 32, 'box');
      g.solid(xl - 7.6, 5.5, xpe + 10.1, 37.7);
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  function earthGlyph(g, x, y) {
    g.line(x, y, x, y + 2).circle(x, y + 4.6, 2.6).line(x, y + 2, x, y + 4.4)
      .line(x - 1.5, y + 4.4, x + 1.5, y + 4.4).line(x - 0.95, y + 5.3, x + 0.95, y + 5.3).line(x - 0.4, y + 6.2, x + 0.4, y + 6.2);
    g.solid(x - 2.7, y + 1.9, x + 2.7, y + 7.3);
  }

  // Protective earth point (IEC 60417-5019).
  define('earth', {
    bind: (spec) => (spec.pin ? { p: spec.pin } : Object.assign({}, spec.ports || {})),
    build() {
      const g = canvas();
      earthGlyph(g, 0, 0);
      return { prims: g.prims, ports: { p: { x: 0, y: 0, dir: 'u' } }, solids: g.solids };
    }
  });

  // Earth bar or PE terminal block with one port per conductor: 'u' on top, 'r' / 'l' along the
  // bar; each port carries the number of its clamp.
  define('earthBar', {
    bind: (spec) => portBind(spec.ports),
    build(spec, txt) {
      const g = canvas();
      const list = spec.ports || [];
      const side = list.filter((p) => p.side !== 'u');
      const pitch = spec.pitch || P;
      const len = Math.max(0, side.length - 1) * pitch;
      g.line(0, 0, 0, len, 'bold');
      const ports = {};
      let k = 0;
      list.forEach((p, i) => {
        const label = txt ? txt(`p${i}`) : '';
        if (p.side === 'u') {
          g.line(0, 0, 0, -2.5);
          if (label) g.text(-0.7, -1.3, label, SIZE.pin, { side: [-1, 0], gap: 0 });
          ports[`p${i}`] = { x: 0, y: -2.5, dir: 'u' };
          return;
        }
        const y = k++ * pitch;
        const sx = p.side === 'l' ? -1 : 1;
        g.line(0, y, sx * 2.5, y);
        if (label) g.text(sx * 1.3, y - 0.7, label, SIZE.pin, { side: [0, -1], gap: 0 });
        ports[`p${i}`] = { x: sx * 2.5, y, dir: p.side === 'l' ? 'l' : 'r' };
      });
      earthGlyph(g, 0, len);
      g.solid(-0.4, 0, 0.4, len);
      return { prims: g.prims, ports, solids: g.solids };
    }
  });

  // Diode, cathode on top.
  define('diode', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      g.line(0, 0, 0, 4.5).line(-1.6, 4.5, 1.6, 4.5).poly([[0, 4.5], [-1.6, 7.5], [1.6, 7.5]], true).line(0, 7.5, 0, 12);
      pinNum(g, 0, 0, txt('t0'), true);
      pinNum(g, 0, 12, txt('b0'), false);
      g.solid(-1.7, 4.4, 1.7, 7.6);
      return { prims: g.prims, ports: { t0: { x: 0, y: 0, dir: 'u' }, b0: { x: 0, y: 12, dir: 'd' } }, solids: g.solids };
    }
  });

  define('fan', {
    bind: bindPoles,
    build(spec, txt) {
      const g = canvas();
      g.line(0, 0, 0, 3.5).circle(0, 7.5, 4).line(0, 11.5, 0, 15);
      g.poly([[0, 7.5], [2.4, 5.4], [3, 6.5]], true).poly([[0, 7.5], [-2.4, 9.6], [-3, 8.5]], true);
      pinNum(g, 0, 0, txt('t0'), true);
      pinNum(g, 0, 15, txt('b0'), false);
      g.solid(-4.1, 3.4, 4.1, 11.6);
      return { prims: g.prims, ports: { t0: { x: 0, y: 0, dir: 'u' }, b0: { x: 0, y: 15, dir: 'd' } }, solids: g.solids };
    }
  });

  // Black box with a terminal list; partial draws the outline dash-dot (device shown in parts).
  define('box', {
    bind: (spec) => portBind(spec.terminals),
    build(spec, txt) {
      const g = canvas();
      const w = spec.w;
      const h = spec.h;
      g.rect(0, 0, w, h, spec.partial ? 'box' : 'solidBox');
      const ports = {};
      (spec.terminals || []).forEach((t, i) => {
        const key = `p${i}`;
        const label = txt(key);
        const fn = txt(`${key}:fn`);
        if (t.side === 't' || t.side === 'b') {
          const top = t.side === 't';
          const y = top ? 0 : h;
          g.line(t.at, y, t.at, top ? -2.5 : h + 2.5);
          ports[key] = { x: t.at, y: top ? -2.5 : h + 2.5, dir: top ? 'u' : 'd' };
          g.text(t.at, top ? 1.0 : h - 1.0, label, SIZE.pin, { side: [0, top ? 1 : -1], gap: 0 });
          g.text(t.at, top ? 3.4 : h - 3.4, fn, SIZE.small, { side: [0, top ? 1 : -1], gap: 0 });
        } else {
          const left = t.side === 'l';
          const x = left ? 0 : w;
          g.line(x, t.at, left ? -2.5 : w + 2.5, t.at);
          ports[key] = { x: left ? -2.5 : w + 2.5, y: t.at, dir: left ? 'l' : 'r' };
          g.text(left ? 1.2 : w - 1.2, t.at, fn ? `${label} ${fn}` : label, SIZE.pin, { side: [left ? 1 : -1, 0], gap: 0 });
        }
      });
      const lines = spec._title || [];
      const pos = spec.titlePos || 'tl';
      const right = pos[1] === 'r';
      const bottom = pos[0] === 'b';
      lines.forEach((line, i) => {
        const y = bottom ? h - 1.4 - (lines.length - 1 - i) * 2.9 : 1.4 + i * 2.9;
        g.text(right ? w - 1.5 : 1.5, y, line.text, line.size, { side: [right ? -1 : 1, bottom ? -1 : 1], gap: 0, bold: line.bold });
      });
      g.solid(0, 0, w, h);
      return { prims: g.prims, ports, solids: g.solids, keepLabel: true };
    }
  });
})();
