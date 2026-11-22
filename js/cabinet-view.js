window.Wiring = window.Wiring || {};

// Cabinet layout sheet: front view of the mounting plate, door view and side view, drawn
// in proportion from the millimetre data in cabinet.js, inside the shared drawing frame.
// Device and terminal shapes carry data-ref (terminal blocks also data-rail and data-index of
// their place on the calculated rail) for the detail card (cabinet-interact.js).
Wiring.cabinetView = (function () {
  'use strict';

  const FRONT_AREA = { x: 200, y: 130, w: 700, h: 740 };
  const ZOOM_MIN = 0.25;
  const ZOOM_MAX = 2.5;

  // Placement of the views, scaled to the enclosure size.
  let FRONT = null;
  let SMALL = null;
  let LEFT_ORIGIN = null;
  let RIGHT_ORIGIN = null;
  let SIDE_ORIGIN = null;
  let NOTES = null;
  let TOP = null;

  let host = null;
  let zoom = 1;
  let sheet = null;

  const esc = (s) => Wiring.ui.esc(s);
  const n = (v) => Math.round(v * 10) / 10;

  // Text extents for label placement: IBM Plex Mono advances 0.6 em, and the sheet uses it at
  // 10.5 px (cab-label), 9 px (cab-label-small) and 10 px (cab-group).
  const CHAR_W = { label: 6.3, small: 5.4, group: 6 };
  const textW = (value, kind) => String(value).length * CHAR_W[kind];
  const textBox = (cx, cy, w, h) => ({ x1: cx - w / 2, x2: cx + w / 2, y1: cy - h / 2, y2: cy + h / 2 });
  const hits = (a, list) => list.some((b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2);

  function attrs(a) {
    return Object.entries(a).map(([k, v]) => `${k}="${esc(v)}"`).join(' ');
  }

  function el(tag, a, text) {
    return text === undefined ? `<${tag} ${attrs(a)}/>` : `<${tag} ${attrs(a)}>${esc(text)}</${tag}>`;
  }

  function rect(x, y, w, h, cls, extra) {
    return el('rect', Object.assign({ x: n(x), y: n(y), width: n(w), height: n(h), class: cls }, extra || {}));
  }

  function text(x, y, value, cls, extra) {
    return el('text', Object.assign({ x: n(x), y: n(y), class: cls }, extra || {}), value);
  }

  function line(x1, y1, x2, y2, cls, extra) {
    return el('line', Object.assign({ x1: n(x1), y1: n(y1), x2: n(x2), y2: n(y2), class: cls }, extra || {}));
  }

  function dimH(x1, x2, yObj, yDim, label) {
    const dir = yDim < yObj ? -1 : 1;
    return [
      line(x1, yObj, x1, yDim + dir * 4, 'dim-ext'),
      line(x2, yObj, x2, yDim + dir * 4, 'dim-ext'),
      line(x1, yDim, x2, yDim, 'dim-line', { 'marker-start': 'url(#dim-arrow)', 'marker-end': 'url(#dim-arrow)' }),
      text((x1 + x2) / 2, yDim - 4, label, 'dim-text', { 'text-anchor': 'middle' })
    ].join('');
  }

  function dimV(y1, y2, xObj, xDim, label) {
    const dir = xDim < xObj ? -1 : 1;
    const cx = xDim - 4;
    const cy = (y1 + y2) / 2;
    return [
      line(xObj, y1, xDim + dir * 4, y1, 'dim-ext'),
      line(xObj, y2, xDim + dir * 4, y2, 'dim-ext'),
      line(xDim, y1, xDim, y2, 'dim-line', { 'marker-start': 'url(#dim-arrow)', 'marker-end': 'url(#dim-arrow)' }),
      text(cx, cy, label, 'dim-text', { 'text-anchor': 'middle', transform: `rotate(-90 ${n(cx)} ${n(cy)})` })
    ].join('');
  }

  function defs() {
    return `<defs>
      <marker id="dim-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,1 L10,5 L0,9 Z" class="dim-head"/>
      </marker>
      <pattern id="hatch-duct" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="7" class="hatch-duct"/>
      </pattern>
      <pattern id="hatch-clear" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(-45)">
        <line x1="0" y1="0" x2="0" y2="8" class="hatch-clear"/>
      </pattern>
    </defs>`;
  }

  function placeViews(cab) {
    const e = cab.enclosure;
    FRONT = { x: FRONT_AREA.x, y: FRONT_AREA.y, s: Math.min(FRONT_AREA.w / e.w, FRONT_AREA.h / e.h) };
    SMALL = { s: Math.min(0.6, 300 / e.h) };
    // Items on the enclosure top stand above the side views, which move down to make room.
    const top = (cab.top || []).reduce((a, t) => Math.max(a, t.h * SMALL.s + 8), 0);
    const rightX = FRONT.x + e.w * FRONT.s + 120;
    const step = e.d * SMALL.s + 70;
    LEFT_ORIGIN = { x: rightX, y: FRONT_AREA.y + top };
    RIGHT_ORIGIN = { x: rightX + step, y: FRONT_AREA.y + top };
    SIDE_ORIGIN = { x: rightX + 2 * step, y: FRONT_AREA.y + top };
    NOTES = { x: rightX, y: FRONT_AREA.y + top + e.h * SMALL.s + 110, w: 500 };
    // The top view sits right of the notes, below the key, as wide as the sheet frame allows.
    const topX = NOTES.x + 430;
    TOP = { x: topX, y: NOTES.y + 190, s: Math.min(SMALL.s, (sheet.width - 28 - topX - 40) / e.w) };
  }

  function frame(meta, count) {
    return Wiring.sheetFrame.primitives(meta, sheet, count).map((p) => el(p.tag, p.attrs, p.text)).join('');
  }

  function plateToSheet(cab) {
    const s = FRONT.s;
    return {
      X: (x) => FRONT.x + (cab.plate.x + x) * s,
      Y: (y) => FRONT.y + (cab.plate.y + y) * s,
      L: (v) => v * s
    };
  }

  function groupOf(devices, ref) {
    const d = devices.find((x) => x.id === ref);
    return d ? d.group : 'terminal';
  }

  // Wall cut-outs without a device or cable of their own (outlet grille, cable slot) are
  // named by their label instead of a reference designation.
  function isRef(devices, ref) {
    const cables = (Wiring.data && Wiring.data.cables) || [];
    return devices.some((d) => d.id === ref) || cables.some((c) => c.id === ref);
  }

  function itemClass(item) {
    if (item.part === 'END-STOP') return 'cab-stop';
    if (String(item.part).startsWith('END-PLATE')) return 'cab-endplate';
    if (String(item.part).startsWith('TB-PE')) return 'cab-term cab-term-pe';
    if (item.part === 'TB-2.5-N' || item.part === 'TB-2.5-Q-N') return 'cab-term cab-term-n';
    if (item.part === 'TB-FUSE-WSI') return 'cab-term cab-term-fuse';
    if (item.part === 'TB-DIODE-V3') return 'cab-term cab-term-diode';
    return 'cab-term';
  }

  // The designation turns upright when it is wider than the box; the name wraps to the box.
  function deviceLabel(item, x, y, w, h) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const name = item.label.replace(item.ref, '').trim();
    if (w < textW(`-${item.ref}`, 'label') + 2) {
      const upright = name && textW(`-${item.ref} ${name}`, 'small') < h - 6 ? `-${item.ref} ${name}` : `-${item.ref}`;
      return text(cx, cy, upright, 'cab-label cab-label-small', { 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `rotate(-90 ${n(cx)} ${n(cy)})` });
    }
    const lines = name ? wrapWords(name, Math.max(1, Math.floor((w - 8) / CHAR_W.small))) : [];
    const lift = lines.length > 1 ? (lines.length - 1) * 5.5 : 0;
    return text(cx, cy - 6 - lift, `-${item.ref}`, 'cab-label', { 'text-anchor': 'middle', 'dominant-baseline': 'central' })
      + lines.map((ln, i) => text(cx, cy + 9 + i * 11 - lift, ln, 'cab-label cab-label-small', { 'text-anchor': 'middle', 'dominant-baseline': 'central' })).join('');
  }

  function terminalGroups(placed) {
    const groups = [];
    placed.forEach((p) => {
      if (p.kind !== 'part' || !p.ref) return;
      const plate = String(p.part).startsWith('END-PLATE');
      const last = groups[groups.length - 1];
      if (last && last.ref === p.ref && Math.abs(last.x2 - p.x) < 0.01) {
        last.x2 = p.x + p.w;
        last.top = Math.min(last.top, p.y);
        last.count += plate ? 0 : 1;
      } else {
        groups.push({ ref: p.ref, x1: p.x, x2: p.x + p.w, top: p.y, count: plate ? 0 : 1 });
      }
    });
    return groups.filter((g) => g.count > 0);
  }

  // Middle of the longest part of a duct that no raised device covers, along its length.
  function labelSpan(cab, d, vertical) {
    const a0 = vertical ? d.y : d.x;
    const a1 = vertical ? d.y + d.h : d.x + d.w;
    const cuts = cab.free.filter((f) => f.raise && f.x < d.x + d.w && d.x < f.x + f.w && f.y < d.y + d.h && d.y < f.y + f.h)
      .map((f) => (vertical ? [f.y, f.y + f.h] : [f.x, f.x + f.w]))
      .sort((p, q) => p[0] - q[0]);
    let best = [a0, a1];
    let cursor = a0;
    let longest = -1;
    cuts.concat([[a1, a1]]).forEach(([p, q]) => {
      if (p - cursor > longest) {
        longest = p - cursor;
        best = [cursor, p];
      }
      cursor = Math.max(cursor, q);
    });
    return (best[0] + best[1]) / 2;
  }

  // Standoff columns of a raised device in plate coordinates: [{ x, y, d }] (centres).
  function standoffsOf(f) {
    const st = f.standoffs;
    if (!st || !Array.isArray(st.at)) return [];
    return st.at.map(([cx, cy]) => ({ x: f.x + cx, y: f.y + cy, d: st.d }));
  }

  function frontView(cab, calc, devices) {
    const T = plateToSheet(cab);
    const s = FRONT.s;
    const ex = FRONT.x;
    const ey = FRONT.y;
    const ew = cab.enclosure.w * s;
    const eh = cab.enclosure.h * s;
    const out = [];

    out.push(text(ex, ey - 62, 'FRONT VIEW · MOUNTING PLATE', 'cab-view-title'));
    out.push(rect(ex, ey, ew, eh, 'cab-enc'));
    out.push(rect(T.X(0), T.Y(0), T.L(cab.plate.w), T.L(cab.plate.h), 'cab-plate'));

    cab.ducts.forEach((d) => {
      out.push(rect(T.X(d.x), T.Y(d.y), T.L(d.w), T.L(d.h), 'cab-duct'));
      const vertical = d.h > d.w;
      const span = labelSpan(cab, d, vertical);
      const cx = T.X(vertical ? d.x + d.w / 2 : span);
      const cy = T.Y(vertical ? span : d.y + d.h / 2);
      out.push(text(cx, cy, `${d.id} · ${d.size} · ${Wiring.model.fmtNum(Math.max(d.w, d.h))} mm`, 'cab-duct-label', Object.assign(
        { 'text-anchor': 'middle', 'dominant-baseline': 'central' },
        vertical ? { transform: `rotate(-90 ${n(cx)} ${n(cy)})` } : {}
      )));
    });

    calc.rails.forEach((r) => {
      out.push(rect(T.X(r.x), T.Y(r.y - 17.5), T.L(r.length), T.L(35), 'cab-rail'));
      r.placed.forEach((p, index) => {
        const x = T.X(p.x);
        const y = T.Y(p.y);
        const w = T.L(p.w);
        const h = T.L(p.h);
        if (p.kind === 'reserve') {
          out.push(rect(x, y, w, h, 'cab-reserve'));
          const cx = x + w / 2;
          out.push(text(cx, y + h / 2 - 7, 'reserve', 'cab-label cab-label-small', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
          out.push(text(cx, y + h / 2 + 7, `${Wiring.model.fmtNum(p.w)} mm`, 'cab-label cab-label-small', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
        } else if (p.kind === 'device') {
          out.push(rect(x, y, w, h, `cab-dev g-${groupOf(devices, p.ref)}`, { 'data-ref': p.ref }));
          if (p.slices) {
            let sx = p.x;
            p.slices.slice(0, -1).forEach((sw) => {
              sx += sw;
              out.push(line(T.X(sx), y, T.X(sx), y + h, 'cab-slice'));
            });
          }
          out.push(deviceLabel(p, x, y, w, h));
        } else {
          out.push(rect(x, y, w, h, itemClass(p), p.ref ? { 'data-ref': p.ref, 'data-rail': r.id, 'data-index': index } : {}));
        }
      });
      // Group labels share one baseline above the tallest group of the rail; a label that
      // would touch its neighbour moves up a row.
      const groups = terminalGroups(r.placed);
      const base = groups.length ? T.Y(Math.min(...groups.map((g) => g.top))) - 5 : 0;
      const taken = [];
      groups.forEach((g) => {
        const cx = T.X((g.x1 + g.x2) / 2);
        const w = textW(`-${g.ref}`, 'group') + 2;
        const y = hits(textBox(cx, base - 4, w, 10), taken) ? base - 11 : base;
        taken.push(textBox(cx, y - 4, w, 10));
        out.push(text(cx, y, `-${g.ref}`, 'cab-group', { 'text-anchor': 'middle' }));
      });
      const ly = T.Y(r.y);
      out.push(el('text', { x: ex - 14, y: n(ly - 8), class: 'cab-rail-label', 'text-anchor': 'end' }, `${r.id} · TS 35`));
      out.push(el('text', { x: ex - 14, y: n(ly + 7), class: 'cab-rail-sub', 'text-anchor': 'end' }, `${Wiring.model.fmtNum(r.length)} mm rail`));
      out.push(el('text', { x: ex - 14, y: n(ly + 21), class: r.reserveOk ? 'cab-rail-sub' : 'cab-rail-sub cab-warn', 'text-anchor': 'end' },
        `used ${Wiring.model.fmtNum(Math.round(r.used))} mm · ${Math.round(r.reserve * 100)} % free`));
    });

    cab.free.forEach((f) => {
      const x = T.X(f.x);
      const y = T.Y(f.y);
      const w = T.L(f.w);
      const h = T.L(f.h);
      if (f.clearance) {
        const c = f.clearance;
        out.push(rect(x, y - T.L(c.t), w, T.L(c.t), 'cab-clear'));
        out.push(rect(x, y + h, w, T.L(c.b), 'cab-clear'));
        out.push(rect(x - T.L(c.l), y, T.L(c.l), h, 'cab-clear'));
        out.push(rect(x + w, y, T.L(c.r), h, 'cab-clear'));
        out.push(text(x + w / 2, y - T.L(c.t) / 2, `≥${c.t}`, 'cab-clear-label', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
        out.push(text(x + w / 2, y + h + T.L(c.b) / 2, `≥${c.b}`, 'cab-clear-label', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
      }
      if (f.plugs) {
        out.push(rect(x, y + h, w, T.L(f.plugs), 'cab-clear'));
        out.push(text(x + w / 2, y + h + T.L(f.plugs) / 2, `plugs ≥${f.plugs}`, 'cab-clear-label', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
      }
      out.push(rect(x, y, w, h, `cab-dev g-${groupOf(devices, f.ref)}`, { 'data-ref': f.ref }));
      // A raised device hides the ducts it overhangs and its standoff columns; their outlines
      // stay visible, dashed.
      if (f.raise) {
        cab.ducts.forEach((d) => {
          const x1 = Math.max(f.x, d.x);
          const x2 = Math.min(f.x + f.w, d.x + d.w);
          const y1 = Math.max(f.y, d.y);
          const y2 = Math.min(f.y + f.h, d.y + d.h);
          if (x2 > x1 && y2 > y1) out.push(rect(T.X(x1), T.Y(y1), T.L(x2 - x1), T.L(y2 - y1), 'cab-hidden'));
        });
        standoffsOf(f).forEach((c) => out.push(el('circle', { cx: n(T.X(c.x)), cy: n(T.Y(c.y)), r: n(T.L(c.d / 2)), class: 'cab-hidden' })));
      }
      if (h >= 30) out.push(deviceLabel(f, x, y, w, h));
      if (h < 30) {
        const rest = f.label.replace(f.ref, '').trim();
        out.push(text(x + w / 2, y + h + 12, `-${f.ref}${rest ? ` ${rest}` : ''}`, 'cab-label cab-label-small', { 'text-anchor': 'middle' }));
      }
    });

    // Strain relief fixings on the plate, tagged as on the drilling plan.
    (cab.fixings || []).forEach((h) => {
      out.push(el('circle', { cx: n(T.X(h.x)), cy: n(T.Y(h.y)), r: n(T.L(3)), class: 'cab-fixing' }));
      out.push(text(T.X(h.x), T.Y(h.y) - T.L(3) - 3, h.id, 'cab-label cab-label-small', { 'text-anchor': 'middle' }));
    });

    out.push(dimH(ex, ex + ew, ey, ey - 30, `${cab.enclosure.w} enclosure`));
    out.push(dimV(ey, ey + eh, ex + ew, ex + ew + 30, `${cab.enclosure.h} enclosure`));
    out.push(dimH(T.X(0), T.X(cab.plate.w), ey + eh, ey + eh + 58, `${cab.plate.w} plate`));
    out.push(dimV(T.Y(0), T.Y(cab.plate.h), ex + ew, ex + ew + 62, `${cab.plate.h} plate`));

    const drive = cab.free.find((f) => f.clearance);
    if (drive) {
      out.push(dimH(T.X(drive.x), T.X(drive.x + drive.w), T.Y(drive.y + drive.h), T.Y(drive.y + drive.h) + 22, `${drive.w}`));
      out.push(dimV(T.Y(drive.y), T.Y(drive.y + drive.h), T.X(drive.x + drive.w), T.X(drive.x + drive.w) + 22, `${drive.h}`));
    }
    return out.join('');
  }

  function wallItemShape(it, x, y, w, h, cls) {
    const ref = { 'data-ref': it.ref };
    return it.round
      ? el('circle', Object.assign({ cx: n(x + w / 2), cy: n(y + h / 2), r: n(Math.min(w, h) / 2), class: cls }, ref))
      : rect(x, y, w, h, cls, ref);
  }

  // A side wall seen from outside: on the left wall the back is on the left, on the right
  // wall the back is on the right. Items fixed on the inner face are drawn dashed.
  function wallView(cab, devices, side, origin) {
    const s = SMALL.s;
    const D = cab.enclosure.d;
    const H = cab.enclosure.h;
    const ox = origin.x;
    const oy = origin.y;
    const top = (cab.top || []).reduce((a, t) => Math.max(a, t.h * s + 8), 0);
    const out = [text(ox, oy - 62 - top, `${side.toUpperCase()} SIDE · OUTSIDE`, 'cab-view-title')];
    out.push(rect(ox, oy, D * s, H * s, 'cab-enc'));
    const zx = (z, w) => (side === 'left' ? ox + z * s : ox + (D - z - w) * s);
    if (side === 'left') {
      (cab.top || []).forEach((t) => {
        const x = ox + (D / 2 - t.dia / 2) * s;
        const h = t.h * s;
        const levels = t.levels || ['cab-top-dev'];
        levels.forEach((cls, i) => out.push(rect(x, oy - h + (h * i) / levels.length, t.dia * s, h / levels.length, cls, { 'data-ref': t.ref })));
        out.push(text(x + t.dia * s + 6, oy - h / 2, `-${t.ref}`, 'cab-label cab-label-small', { 'dominant-baseline': 'central' }));
      });
      (cab.walls || []).filter((it) => it.wall === 'top').forEach((it) => {
        const x = zx(it.z - it.h / 2, it.h);
        const h = it.out * s;
        out.push(rect(x, oy - h, it.h * s, h, `cab-dev cab-wall-item g-${groupOf(devices, it.ref)}`, { 'data-ref': it.ref }));
        out.push(text(x + (it.h * s) / 2, oy - h - 7, isRef(devices, it.ref) ? `-${it.ref}` : it.label || it.ref, 'cab-label cab-label-small', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
      });
    }
    // Printed panels under the items they carry; their spare places are listed with the items.
    const panels = (cab.panels || []).filter((p) => p.wall === side);
    panels.forEach((p) => out.push(rect(zx(p.z, p.w), oy + p.y * s, p.w * s, p.h * s, 'cab-plate', { 'data-ref': p.ref })));
    // Large items carry their label inside (wrapped to the box); small ones below, or above
    // when that place is taken by another item or label.
    const items = (cab.walls || []).filter((it) => it.wall === side)
      .concat(panels.flatMap((p) => (p.spares || []).map((sp) => Object.assign({ spare: true }, sp))))
      .map((it) => ({ it, x: zx(it.z, it.w), y: oy + it.y * s, w: it.w * s, h: it.h * s }));
    const taken = items.map((b) => ({ x1: b.x, x2: b.x + b.w, y1: b.y, y2: b.y + b.h }));
    items.forEach(({ it, x, y, w, h }) => {
      const cls = it.spare ? 'drill-ghost' : `cab-dev cab-wall-item g-${groupOf(devices, it.ref)}${it.inside ? ' cab-inside' : ''}`;
      out.push(wallItemShape(it, x, y, w, h, cls));
      const named = isRef(devices, it.ref);
      const name = named ? `-${it.ref}` : it.label || it.ref;
      const cx = x + w / 2;
      const opts = { 'text-anchor': 'middle', 'dominant-baseline': 'central' };
      if (h > 40) {
        const lines = (named ? [name] : []).concat(wrapWords(named ? it.label || '' : name, Math.max(1, Math.floor((w - 4) / CHAR_W.small))));
        lines.forEach((ln, i) => out.push(text(cx, y + h / 2 + (i - (lines.length - 1) / 2) * 13, ln, 'cab-label cab-label-small', opts)));
        return;
      }
      const tw = textW(name, 'small') + 2;
      const nearBottom = it.y + it.h > cab.enclosure.h - 30;
      const tries = nearBottom ? [y - 7, y - 17] : [y + h + 9, y - 7, y + h + 19, y - 17];
      const ty = tries.find((t) => !hits(textBox(cx, t, tw, 10), taken)) ?? tries[0];
      taken.push(textBox(cx, ty, tw, 10));
      out.push(text(cx, ty, name, 'cab-label cab-label-small', opts));
    });
    const yb = oy + H * s + 14;
    out.push(text(ox, yb, side === 'left' ? 'back' : 'door', 'cab-label cab-label-small'));
    out.push(text(ox + D * s, yb, side === 'left' ? 'door' : 'back', 'cab-label cab-label-small', { 'text-anchor': 'end' }));
    out.push(dimH(ox, ox + D * s, oy, oy - 26 - top, `${D}`));
    return out.join('');
  }

  // The enclosure top seen from above, the back wall at the top and the door at the bottom,
  // with the hole centres from the left edge and from the back edge. The side views draw
  // items of the top that share a depth on top of each other; this view keeps them apart.
  function topView(cab, devices) {
    const items = (cab.walls || []).filter((it) => it.wall === 'top').sort((a, b) => a.x - b.x);
    if (!items.length) return '';
    const W = cab.enclosure.w;
    const D = cab.enclosure.d;
    const s = TOP.s;
    const ox = TOP.x;
    const oy = TOP.y;
    const opts = { 'text-anchor': 'middle', 'dominant-baseline': 'central' };
    const nameOf = (it) => (isRef(devices, it.ref) ? `-${it.ref}` : it.label || it.ref);
    const out = [text(ox, oy - 40, 'TOP · OUTSIDE', 'cab-view-title')];
    out.push(rect(ox, oy, W * s, D * s, 'cab-enc'));
    out.push(text(ox + (W * s) / 2, oy - 10, 'back', 'cab-label cab-label-small', opts));
    out.push(text(ox + (W * s) / 2, oy + D * s + 10, 'door', 'cab-label cab-label-small', opts));
    // Labels above their item, or below it when a neighbour's label already takes that place
    // or the item sits too close to the back wall for a label above it.
    const taken = [];
    items.forEach((it) => {
      const w = it.w * s;
      const h = it.h * s;
      const cx = ox + it.x * s;
      const cy = oy + it.z * s;
      out.push(wallItemShape(it, cx - w / 2, cy - h / 2, w, h, `cab-dev cab-wall-item g-${groupOf(devices, it.ref)}`));
      const name = nameOf(it);
      const tw = textW(name, 'small') + 2;
      const above = cy - h / 2 - 7;
      const below = cy + h / 2 + 8;
      const tries = above - 5 < oy ? [below, above] : [above, below];
      const ty = tries.find((y) => !hits(textBox(cx, y, tw, 10), taken)) ?? tries[0];
      taken.push(textBox(cx, ty, tw, 10));
      out.push(text(cx, ty, name, 'cab-label cab-label-small', opts));
    });
    const fmt = Wiring.model.fmtNum;
    const lines = ['Hole centres (mm): left edge / back edge', 'all holes and cut-outs: sheet /8'].concat(items.map((it) => `${nameOf(it)}  ${fmt(it.x)} / ${fmt(it.z)}`));
    lines.forEach((ln, i) => out.push(text(ox, oy + D * s + 28 + i * 13, ln, 'cab-label cab-label-small')));
    return out.join('');
  }

  // Entries in the back wall, below the plate, as seen through the front view.
  function backEntries(cab, devices) {
    const s = FRONT.s;
    const out = [];
    // One label row per entry, left to right, so long notes never run into each other.
    (cab.walls || []).filter((it) => it.wall === 'back').sort((a, b) => a.x - b.x).forEach((it, i) => {
      const x = FRONT.x + (it.x - it.w / 2) * s;
      const y = FRONT.y + (it.y - it.h / 2) * s;
      out.push(wallItemShape(it, x, y, it.w * s, it.h * s, `cab-entry g-${groupOf(devices, it.ref)}`));
      const by = FRONT.y + cab.enclosure.h * s + 12 + i * 26;
      out.push(text(x + (it.w * s) / 2, by, isRef(devices, it.ref) ? `-${it.ref}` : it.label || it.ref, 'cab-label cab-label-small', { 'text-anchor': 'middle' }));
      out.push(text(x + (it.w * s) / 2, by + 11, it.note || '', 'cab-label cab-label-small', { 'text-anchor': 'middle' }));
    });
    return out.join('');
  }

  function wrapWords(textValue, width) {
    const lines = [];
    String(textValue).split(/\s+/).filter(Boolean).forEach((word) => {
      const last = lines[lines.length - 1];
      if (last && (last + ' ' + word).length <= width) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    });
    return lines;
  }

  // Devices beside the enclosure, at the door-view scale, right of the side view.
  function outsideView(cab, devices) {
    const items = cab.outside || [];
    if (!items.length) return '';
    const M = Wiring.model;
    const s = SMALL.s;
    const ox = SIDE_ORIGIN.x + cab.enclosure.d * s + 60;
    const oy = SIDE_ORIGIN.y;
    const out = [text(ox, oy - 62, 'OUTSIDE', 'cab-view-title')];
    let y = oy;
    items.forEach((o) => {
      const w = o.w * s;
      const h = o.h * s;
      out.push(rect(ox, y, w, h, `cab-dev cab-outside g-${groupOf(devices, o.ref)}`, { 'data-ref': o.ref }));
      out.push(text(ox + w / 2, y + h / 2 - 6, `-${o.ref}`, 'cab-label', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
      out.push(text(ox + w / 2, y + h / 2 + 9, `${M.fmtNum(o.w)} × ${M.fmtNum(o.h)} × ${M.fmtNum(o.d)}`, 'cab-label cab-label-small', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
      const lines = wrapWords(o.note || '', 26);
      lines.forEach((ln, i) => out.push(text(ox, y + h + 14 + i * 13, ln, 'cab-label cab-label-small')));
      y += h + 40 + lines.length * 13;
    });
    return out.join('');
  }

  function sideView(cab, calc, devices) {
    const s = SMALL.s;
    const ox = SIDE_ORIGIN.x;
    const oy = SIDE_ORIGIN.y;
    const D = cab.enclosure.d;
    const out = [];
    out.push(text(ox, oy - 62, 'SIDE VIEW · DEPTH', 'cab-view-title'));
    out.push(rect(ox, oy, D * s, cab.enclosure.h * s, 'cab-enc'));
    const plateX = ox + cab.plate.standoff * s;
    out.push(line(plateX, oy + cab.plate.y * s, plateX, oy + (cab.plate.y + cab.plate.h) * s, 'cab-plate-edge'));

    const drive = cab.free.find((f) => f.clearance);
    if (drive) {
      const y = oy + (cab.plate.y + drive.y) * s;
      out.push(rect(plateX, y, drive.d * s, drive.h * s, 'cab-dev g-drive', { 'data-ref': drive.ref }));
      out.push(rect(plateX + drive.d * s, y, cab.cableBend * s, drive.h * s, 'cab-clear'));
      out.push(text(plateX + (drive.d * s) / 2, y + (drive.h * s) / 2, `-${drive.ref}`, 'cab-label cab-label-small', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }));
    }
    // Raised devices: the standoff columns from the plate (one per height), the device on top.
    cab.free.filter((f) => f.raise).forEach((f) => {
      const levels = [...new Map(standoffsOf(f).map((c) => [c.y, c])).values()];
      levels.forEach((c) => out.push(rect(plateX, oy + (cab.plate.y + c.y - c.d / 2) * s, f.raise * s, c.d * s, 'cab-bracket')));
      const y = oy + (cab.plate.y + f.y) * s;
      out.push(rect(plateX + f.raise * s, y, f.d * s, f.h * s, `cab-dev g-${groupOf(devices, f.ref)}`, { 'data-ref': f.ref }));
      out.push(text(plateX + (f.raise + f.d / 2) * s, y + (f.h * s) / 2, `-${f.ref}`, 'cab-label cab-label-small', { 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `rotate(-90 ${n(plateX + (f.raise + f.d / 2) * s)} ${n(y + (f.h * s) / 2)})` }));
    });
    cab.door.forEach((d) => {
      const y = oy + d.y * s;
      const size = d.dia || d.h;
      out.push(rect(ox + (D - d.depth) * s, y - (size / 2) * s, d.depth * s, size * s, 'cab-door-side'));
    });
    const doorInner = ox + (D - cab.doorClearance) * s;
    out.push(line(doorInner, oy, doorInner, oy + cab.enclosure.h * s, 'cab-door-clear'));
    const yDim = oy + cab.enclosure.h * s;
    out.push(dimH(ox, ox + D * s, yDim, yDim + 26, `${D}`));
    out.push(dimH(plateX, doorInner, yDim, yDim + 52, `${Wiring.model.fmtNum(calc.depth.available)} usable`));
    return out.join('');
  }

  function notes(cab, calc) {
    const M = Wiring.model;
    const t = calc.thermal;
    const worst = t.cases[t.cases.length - 1];
    const lines = [
      ['Enclosure', `${cab.enclosure.h} × ${cab.enclosure.w} × ${cab.enclosure.d} mm (H × W × D)`],
      ['Mounting plate', `${cab.plate.w} × ${cab.plate.h} mm`],
      ...calc.rails.map((r) => [`Rail ${r.id}`, `${M.fmtNum(Math.round(r.used))} / ${M.fmtNum(r.length)} mm · ${Math.round(r.reserve * 100)} % free`]),
      ['Depth', `${M.fmtNum(calc.depth.required)} mm needed · ${M.fmtNum(calc.depth.available)} mm usable`],
      ...calc.supplies.map((sup) => [`${sup.voltage} V load`, `${M.fmtNum(Math.round(sup.total * 10) / 10)} / ${sup.ratedW} W (${Math.round(sup.ratio * 100)} %)${sup.reserveW ? `, incl. ${M.fmtNum(sup.reserveW)} W reserve` : ''}`]),
      ['Heat loss', `${M.fmtNum(Math.round(t.power * 10) / 10)} W · ΔT ${M.fmtNum(Math.round(t.delta * 10) / 10)} K`],
      ['No fan', `${worst.ambient} °C room: ${M.fmtNum(Math.round(worst.internal * 10) / 10)} °C inside (sealed)`],
      ['Fan', `≈ ${M.fmtNum(Math.round(t.airflowLimit))} m³/h keeps ≤ ${cab.thermal.insideLimit} °C at ${t.maxAmbient} °C room`]
    ];
    const out = [text(NOTES.x, NOTES.y, 'KEY AND RESULTS', 'cab-view-title')];
    const keys = [
      ['cab-duct', 'Wire duct (hatched)'],
      ['cab-rail', 'TS 35 rail'],
      ['cab-clear', 'Clearance / cable bend'],
      ['cab-term', 'Feed-through terminal'],
      ['cab-term cab-term-pe', 'PE terminal'],
      ['cab-term cab-term-fuse', 'Fuse terminal'],
      ['cab-reserve', 'Reserved space'],
      ['cab-hidden', 'Duct under a raised device']
    ];
    keys.forEach(([cls, label], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = NOTES.x + col * 250;
      const y = NOTES.y + 22 + row * 24;
      out.push(rect(x, y, 26, 14, cls));
      out.push(text(x + 36, y + 7, label, 'cab-note', { 'dominant-baseline': 'central' }));
    });
    const first = NOTES.y + 136;
    const room = Wiring.sheetFrame.titleBlockRect(sheet).y - 10 - first;
    const pitch = Math.min(21, room / Math.max(1, lines.length - 1));
    lines.forEach(([k, v], i) => {
      const y = first + i * pitch;
      out.push(text(NOTES.x, y, k, 'cab-note-key'));
      out.push(text(NOTES.x + 120, y, v, 'cab-note'));
    });
    return out.join('');
  }

  // Primitives shared with the drilling plan sheet (drill-view.js), drawn in this frame.
  const prims = { el, rect, text, line, dimH, dimV, n };

  function layoutViews(model, cab, calc) {
    return [
      frontView(cab, calc, model.devices),
      backEntries(cab, model.devices),
      wallView(cab, model.devices, 'left', LEFT_ORIGIN),
      wallView(cab, model.devices, 'right', RIGHT_ORIGIN),
      sideView(cab, calc, model.devices),
      topView(cab, model.devices),
      outsideView(cab, model.devices),
      notes(cab, calc)
    ].join('');
  }

  function render(model, cab, calc, sheetDef) {
    sheet = sheetDef;
    placeViews(cab);
    const views = sheet.variant === 'drill' ? Wiring.drillView.body(model, cab, prims, calc) : layoutViews(model, cab, calc);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet.width} ${sheet.height}" class="cab-svg" role="img" aria-label="${esc(sheet.short)}">
      ${defs()}
      <rect x="0" y="0" width="${sheet.width}" height="${sheet.height}" class="cab-paper"/>
      ${frame(model.meta, model.sheetDefs.length)}
      ${views}
    </svg>`;
    host.innerHTML = svg;
    applyZoom();
  }

  function applyZoom() {
    const svg = host && host.querySelector('svg');
    if (!svg || !sheet) return;
    svg.setAttribute('width', Math.round(sheet.width * zoom));
    svg.setAttribute('height', Math.round(sheet.height * zoom));
  }

  function mount(el) {
    host = el;
  }

  // The smallest zoom also shows the whole sheet in the viewport around the host.
  function limits() {
    const vp = host && host.parentElement;
    const min = !sheet || !vp || !vp.clientWidth || !vp.clientHeight ? ZOOM_MIN
      : Math.min(ZOOM_MIN, (vp.clientWidth - 2) / sheet.width, (vp.clientHeight - 2) / sheet.height);
    return { min, max: ZOOM_MAX };
  }

  function setZoom(z) {
    const { min, max } = limits();
    zoom = Math.min(max, Math.max(min, z));
    applyZoom();
    return zoom;
  }

  function fit(viewport) {
    if (!sheet) return zoom;
    return setZoom((viewport.clientWidth - 2) / sheet.width);
  }

  return { mount, render, setZoom, fit, limits, getZoom: () => zoom };
})();
