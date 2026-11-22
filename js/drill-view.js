window.Wiring = window.Wiring || {};

// Drilling plan sheet: the mounting plate seen from the front with every hole, the enclosure
// walls seen from outside with their cut-outs, and the hole tables. Drawn by cabinetView into
// the shared frame; the holes come from Wiring.drillPlan.
Wiring.drillView = (function () {
  'use strict';

  const PLATE = { x: 74, y: 124, s: 1.6 };
  const TABLE = { x: 668, y: 112, row: 13.5, cols: [0, 44, 84, 124, 156, 186] };
  const TOP = { x: 668, s: 0.6 };
  const BACK = { s: 0.3 };
  const SIDES = { y: 124, s: 0.8, right: 1100, left: 1360 };
  const CUT_TABLE = { x: 1090, row: 13.5, cols: [0, 86, 160, 240] };
  const CUT_LIST = { cols: [0, 40, 120, 170] };
  const PANEL = { x: 84, y: 968, s: 1, table: 236, cols: [0, 50, 118, 186, 256], row: 12 };

  function body(model, cab, p, calc) {
    const fmt = Wiring.model.fmtNum;
    const plan = Wiring.drillPlan;
    const holes = plan.plate(cab);
    const cuts = plan.walls(cab);
    const out = [];
    const small = 'cab-label cab-label-small';
    const mid = { 'text-anchor': 'middle', 'dominant-baseline': 'central' };
    const mark = (cx, cy, r, cls) => [
      p.el('circle', { cx: p.n(cx), cy: p.n(cy), r: p.n(r), class: cls }),
      p.line(cx - r - 3, cy, cx + r + 3, cy, 'drill-cross'),
      p.line(cx, cy - r - 3, cx, cy + r + 3, 'drill-cross')
    ].join('');
    const W = cab.enclosure.w;
    const D = cab.enclosure.d;
    const H = cab.enclosure.h;
    const nameOf = (cut) => (model.devices.some((d) => d.id === cut.ref) ? `-${cut.ref}` : cut.label);

    // Mounting plate, front view.
    const s = PLATE.s;
    const X = (x) => PLATE.x + x * s;
    const Y = (y) => PLATE.y + y * s;
    out.push(p.text(PLATE.x, PLATE.y - 66, 'MOUNTING PLATE · FRONT', 'cab-view-title'));
    out.push(p.rect(X(0), Y(0), cab.plate.w * s, cab.plate.h * s, 'cab-plate'));
    cab.ducts.forEach((d) => out.push(p.rect(X(d.x), Y(d.y), d.w * s, d.h * s, 'drill-ghost')));
    cab.rails.forEach((r) => out.push(p.rect(X(r.x), Y(r.y - 17.5), r.length * s, 35 * s, 'drill-ghost')));
    cab.free.filter((f) => f.w > 20).forEach((f) => {
      out.push(p.rect(X(f.x), Y(f.y), f.w * s, f.h * s, 'drill-ghost'));
      out.push(p.text(X(f.x + f.w / 2), Y(f.y + f.h / 2), `-${f.ref}`, 'drill-ghost-label', mid));
    });
    holes.forEach((h) => {
      out.push(mark(X(h.x), Y(h.y), (h.dia / 2) * s, h.transfer ? 'drill-hole drill-transfer' : 'drill-hole'));
      out.push(p.text(X(h.x) + 5, Y(h.y) - 7, h.id, 'drill-id'));
    });
    out.push(p.text(X(0) - 4, Y(0) - 6, '0,0', 'drill-id', { 'text-anchor': 'end' }));
    out.push(p.dimH(X(0), X(cab.plate.w), Y(0), Y(0) - 30, `${fmt(cab.plate.w)}`));
    out.push(p.dimV(Y(0), Y(cab.plate.h), X(0), X(0) - 30, `${fmt(cab.plate.h)}`));
    [
      'x to the right, y down, from the top left corner of the plate, seen from the front.',
      'Dashed outlines: ducts, rails and devices, for orientation only. Dashed hole: mark through the part.',
      'Drill from the front and deburr both sides; the galvanised plate needs no paint removed.',
      'Before drilling, measure the gap from the back of the plate to the back wall: at least 7 mm',
      '(M6 heads with washer 6.7 mm, M4 screw tails 7 mm); use low heads (ISO 7380) if it is less.',
      'Rails: drill the first hole of each to the table, mark the second through the rail slot.'
    ].forEach((t, i) => out.push(p.text(X(0), Y(cab.plate.h) + 22 + i * 14, t, small)));

    // Plate hole table with the fixing keys below it.
    const c = TABLE.cols;
    out.push(p.text(TABLE.x, TABLE.y - 22, 'PLATE HOLES (mm)', 'cab-view-title'));
    ['HOLE', 'X', 'Y', 'Ø', 'FIX', 'USE'].forEach((h, i) => out.push(p.text(TABLE.x + c[i], TABLE.y, h, 'drill-th')));
    holes.forEach((h, k) => {
      const y = TABLE.y + (k + 1) * TABLE.row;
      const approx = h.transfer ? '≈' : '';
      [h.id, approx + fmt(h.x), approx + fmt(h.y), fmt(h.dia), h.fix || '', h.use]
        .forEach((v, i) => out.push(p.text(TABLE.x + c[i], y, v, 'drill-td')));
    });
    let y = TABLE.y + (holes.length + 1) * TABLE.row + 10;
    const used = new Set(holes.map((h) => h.fix));
    Object.entries(plan.FIX).filter(([k]) => used.has(k)).forEach(([k, v]) => {
      out.push(p.text(TABLE.x, y, k, 'drill-th'));
      out.push(p.text(TABLE.x + 16, y, v, 'drill-td'));
      y += TABLE.row;
    });

    // Top of the enclosure, seen from above with the back at the top.
    const ty = y + 66;
    const ts = TOP.s;
    out.push(p.text(TOP.x, ty - 40, 'TOP · OUTSIDE', 'cab-view-title'));
    out.push(p.rect(TOP.x, ty, W * ts, D * ts, 'cab-enc'));
    out.push(p.text(TOP.x + (W * ts) / 2, ty - 8, 'back', small, { 'text-anchor': 'middle' }));
    out.push(p.text(TOP.x + (W * ts) / 2, ty + D * ts + 14, 'door', small, { 'text-anchor': 'middle' }));
    const topBand = cab.wallBands && cab.wallBands.top;
    if (topBand) topBand.forEach((x) => out.push(p.line(TOP.x + x * ts, ty, TOP.x + x * ts, ty + D * ts, 'drill-band')));
    cuts.top.forEach((cut) => {
      out.push(mark(TOP.x + cut.a * ts, ty + cut.b * ts, (cut.w / 2) * ts, 'drill-hole'));
      out.push(p.text(TOP.x + cut.a * ts, ty + cut.b * ts + (cut.w / 2) * ts + 10, `-${cut.ref}`, 'drill-id', { 'text-anchor': 'middle' }));
    });
    out.push(p.dimH(TOP.x, TOP.x + W * ts, ty + D * ts, ty + D * ts + 30, `${fmt(W)}`));
    out.push(p.dimV(ty, ty + D * ts, TOP.x, TOP.x - 18, `${fmt(D)}`));

    // Back wall seen from the front (inside), with the plate outline.
    const bs = BACK.s;
    const bx = TOP.x + W * ts + 40;
    out.push(p.text(bx, ty - 40, 'BACK · INSIDE', 'cab-view-title'));
    out.push(p.rect(bx, ty, W * bs, H * bs, 'cab-enc'));
    out.push(p.rect(bx + cab.plate.x * bs, ty + cab.plate.y * bs, cab.plate.w * bs, cab.plate.h * bs, 'drill-ghost'));
    cuts.back.forEach((cut) => {
      const x1 = bx + (cut.a - cut.w / 2) * bs;
      const y1 = ty + (cut.b - cut.h / 2) * bs;
      out.push(p.rect(x1, y1, cut.w * bs, cut.h * bs, 'drill-hole'));
      out.push(p.dimH(bx, bx + cut.a * bs, ty + H * bs, ty + H * bs + 16, `${fmt(cut.a)}`));
      out.push(p.text(TOP.x, ty + H * bs + 46, `Back ${cut.label}: ${fmt(cut.w)} × ${fmt(cut.h)}, centre ${fmt(cut.a)} from the left, ${fmt(cut.b)} from the top (inside)`, 'drill-id'));
      out.push(p.text(TOP.x, ty + H * bs + 58, `seen from outside: centre ${fmt(W - cut.a)} from the left`, 'drill-id'));
    });

    // Cut lengths of the rails and ducts, below the top and back views.
    const ly = ty + H * bs + 104;
    const lc = CUT_LIST.cols;
    const pieces = plan.pieces(cab);
    out.push(p.text(TOP.x, ly - 22, 'CUT LENGTHS (mm)', 'cab-view-title'));
    ['PART', 'SIZE', 'LENGTH', 'ON THE PLATE'].forEach((h, i) => out.push(p.text(TOP.x + lc[i], ly, h, 'drill-th')));
    pieces.forEach((q, k) => {
      const at = q.kind === 'rail'
        ? `x ${fmt(q.x1)}–${fmt(q.x2)}, centre line y ${fmt(q.y1)}`
        : `x ${fmt(q.x1)}–${fmt(q.x2)}, y ${fmt(q.y1)}–${fmt(q.y2)}`;
      [q.id, q.size, fmt(q.length), at].forEach((v, i) => out.push(p.text(TOP.x + lc[i], ly + (k + 1) * TABLE.row, v, 'drill-td')));
    });
    const m = calc.materials;
    const stock = [`rail ${m.railBars} × ${fmt(cab.stockLengths.rail)} mm bars`]
      .concat(m.ducts.map((d) => `duct ${d.size} with cover ${d.lengths} × ${fmt(cab.stockLengths.duct)} mm`));
    [`Stock: ${stock.join(', ')}.`, `${m.kerf} mm saw cut between pieces; cut each cover to its duct.`]
      .forEach((t, i) => out.push(p.text(TOP.x, ly + (pieces.length + 1) * TABLE.row + 10 + i * 14, t, small)));

    // Side walls, seen from outside: on the right wall the back is on the right.
    const ss = SIDES.s;
    const side = (name, ox) => {
      const zx = (a) => (name === 'left' ? ox + a * ss : ox + (D - a) * ss);
      out.push(p.text(ox, SIDES.y - 40, `${name.toUpperCase()} SIDE · OUTSIDE`, 'cab-view-title'));
      out.push(p.rect(ox, SIDES.y, D * ss, H * ss, 'cab-enc'));
      const band = cab.wallBands && cab.wallBands.side;
      if (band) band.forEach((b) => out.push(p.line(ox, SIDES.y + b * ss, ox + D * ss, SIDES.y + b * ss, 'drill-band')));
      // Outlines in the view; a name goes below its cut-out, or above it when another one
      // is there.
      const outline = (cut) => ({ x1: zx(cut.a) - (cut.w / 2) * ss, x2: zx(cut.a) + (cut.w / 2) * ss, y1: SIDES.y + (cut.b - cut.h / 2) * ss, y2: SIDES.y + (cut.b + cut.h / 2) * ss });
      const boxes = cuts[name].map(outline);
      cuts[name].forEach((cut, k) => {
        const cx = zx(cut.a);
        const cy = SIDES.y + cut.b * ss;
        if (cut.kind === 'PANEL') {
          const o = cut.opening;
          out.push(p.rect(cx - (cut.w / 2) * ss, cy - (cut.h / 2) * ss, cut.w * ss, cut.h * ss, 'drill-ghost'));
          out.push(p.rect(cx - (o.w / 2) * ss, cy - (o.h / 2) * ss, o.w * ss, o.h * ss, 'drill-hole', { rx: p.n(o.r * ss) }));
          cut.places.forEach((g) => out.push(p.rect(cx + (g.dx - g.w / 2) * ss, cy + (g.dy - g.h / 2) * ss, g.w * ss, g.h * ss, 'drill-ghost')));
        } else if (cut.dia) out.push(mark(cx, cy, (cut.dia / 2) * ss, 'drill-hole'));
        else out.push(p.rect(cx - (cut.w / 2) * ss, cy - (cut.h / 2) * ss, cut.w * ss, cut.h * ss, 'drill-hole drill-transfer'));
        cut.screws.forEach((sc) => {
          out.push(p.el('circle', { cx: p.n(cx + sc.dx * ss), cy: p.n(cy + sc.dy * ss), r: p.n((sc.dia / 2) * ss), class: 'drill-hole' }));
        });
        const half = (nameOf(cut).length * 5.2) / 2;
        const below = cy + (cut.h / 2) * ss + 10;
        const blocked = boxes.some((b, j) => j !== k && b.x1 < cx + half && b.x2 > cx - half && b.y1 < below + 2 && b.y2 > below - 9);
        out.push(p.text(cx, blocked ? cy - (cut.h / 2) * ss - 4 : below, nameOf(cut), 'drill-id', { 'text-anchor': 'middle' }));
      });
      // Edge-located cut-outs: right edge from the right end of the wall, at the item's
      // mid-height; bottom edge from the bottom, beside the wall.
      const right = ox + D * ss;
      const bottom = SIDES.y + H * ss;
      cuts[name].filter((cut) => cut.edge).sort((a, b) => a.edge.bottom - b.edge.bottom).forEach((cut, i) => {
        const x = right - cut.edge.right * ss;
        const y = bottom - cut.edge.bottom * ss;
        const ym = y - (cut.h / 2) * ss;
        out.push(p.dimH(x, right, ym, ym, fmt(cut.edge.right)));
        out.push(p.dimV(y, bottom, x, right + 14 + i * 16, fmt(cut.edge.bottom)));
      });
      const yb = SIDES.y + H * ss + 14;
      out.push(p.text(ox, yb, name === 'left' ? 'back' : 'door', small));
      out.push(p.text(ox + D * ss, yb, name === 'left' ? 'door' : 'back', small, { 'text-anchor': 'end' }));
      out.push(p.dimH(ox, ox + D * ss, SIDES.y, SIDES.y - 18, `${fmt(D)}`));
    };
    side('right', SIDES.right);
    side('left', SIDES.left);
    out.push(p.dimV(SIDES.y, SIDES.y + H * ss, SIDES.left + D * ss, SIDES.left + D * ss + 24, `${fmt(H)}`));

    // Wall cut-out table.
    const cc = CUT_TABLE.cols;
    const rows = [];
    const add = (title, list) => {
      if (!list.length) return;
      rows.push({ head: title });
      const size = (cut) => (cut.dia ? `Ø${fmt(cut.dia)}` : `${fmt(cut.w)} × ${fmt(cut.h)}`);
      list.forEach((cut) => {
        const at = cut.edge ? `${fmt(cut.edge.right)} / ${fmt(cut.edge.bottom)}` : `${fmt(cut.a)} / ${fmt(cut.b)}`;
        rows.push({ cells: [nameOf(cut), at, size(cut), cut.spec] });
        if (cut.opening) {
          const o = cut.opening;
          rows.push({ cells: ['  cut-out', `${fmt(o.edge.right)} / ${fmt(o.edge.bottom)}`, `${fmt(o.w)} × ${fmt(o.h)} R${fmt(o.r)}`, `${cut.screws.length} × Ø${fmt(cut.screws[0].dia)} through the panel`] });
        }
      });
    };
    const sideRows = (name, ends) => {
      add(`${name.toUpperCase()} SIDE · right edge from ${ends} / bottom edge from bottom`, cuts[name].filter((cut) => cut.edge));
      add(`${name.toUpperCase()} SIDE · centre from back / top`, cuts[name].filter((cut) => !cut.edge));
    };
    sideRows('right', 'back');
    sideRows('left', 'door');
    add('TOP · centre from left / back', cuts.top);
    add('BACK, from inside · centre from left / top', cuts.back);
    const cy0 = SIDES.y + H * ss + 70;
    out.push(p.text(CUT_TABLE.x, cy0 - 22, 'ENCLOSURE CUT-OUTS (mm)', 'cab-view-title'));
    ['REF', 'AT', 'SIZE', 'CUT'].forEach((h, i) => out.push(p.text(CUT_TABLE.x + cc[i], cy0, h, 'drill-th')));
    rows.forEach((r, k) => {
      const ry = cy0 + (k + 1) * CUT_TABLE.row;
      if (r.head) out.push(p.text(CUT_TABLE.x, ry, r.head, 'drill-th'));
      else r.cells.forEach((v, i) => out.push(p.text(CUT_TABLE.x + cc[i], ry, v, 'drill-td')));
    });
    const ny = cy0 + (rows.length + 2) * CUT_TABLE.row;
    [
      'Walls 4 mm ABS: hole saw Ø89 for the fan and the outlet;',
      'Ø22.5 with a PG16 step or a 22.5 mm punch, Ø24 on a 2 mm step drill;',
      'slot and panel cut-out: drill the corners Ø10 (R5) and saw between.',
      'Panel: hold it at its edges, drill the fixing holes through it, trace its outline;',
      'the cut-out lies inside the outline (panel table). Dashed: usable band of the walls.'
    ].forEach((t, i) => out.push(p.text(CUT_TABLE.x, ny + i * 14, t, small)));
    plan.panels(cab).slice(0, 1).forEach((panel) => out.push(panelView(p, panel, fmt)));
    return out.join('');
  }

  // A printed panel seen from outside with its hole table: x from its right edge, y from its
  // bottom edge, as it is marked out.
  function panelView(p, panel, fmt) {
    const out = [];
    const s = PANEL.s;
    const X = (x) => PANEL.x + (panel.w - x) * s;
    const Y = (y) => PANEL.y + (panel.h - y) * s;
    const mid = { 'text-anchor': 'middle', 'dominant-baseline': 'central' };
    out.push(p.text(PANEL.x, PANEL.y - 18, `${panel.label.toUpperCase()} · OUTSIDE`, 'cab-view-title'));
    out.push(p.rect(X(panel.w), Y(panel.h), panel.w * s, panel.h * s, 'cab-plate'));
    const o = panel.opening;
    out.push(p.rect(X(panel.w - o.x), Y(panel.h - o.y), o.w * s, o.h * s, 'drill-ghost', { rx: p.n(o.r * s) }));
    panel.places.forEach((h) => {
      const cx = X(h.x);
      const cy = Y(h.y);
      out.push(p.el('circle', { cx: p.n(cx), cy: p.n(cy), r: p.n((h.dia / 2) * s), class: 'drill-hole' }));
      h.screws.forEach((sc) => out.push(p.el('circle', { cx: p.n(cx + sc.dx * s), cy: p.n(cy + sc.dy * s), r: p.n((sc.dia / 2) * s), class: 'drill-hole' })));
      out.push(p.text(cx, cy, h.spare ? h.label : `-${h.ref}`, 'drill-id', mid));
    });
    panel.fixing.forEach((f) => out.push(p.el('circle', { cx: p.n(X(f.x)), cy: p.n(Y(f.y)), r: p.n((f.dia / 2) * s), class: 'drill-hole' })));
    out.push(p.dimH(X(panel.w), X(0), Y(0), Y(0) + 16, fmt(panel.w)));
    out.push(p.dimV(Y(panel.h), Y(0), X(panel.w), X(panel.w) - 14, fmt(panel.h)));

    const c = PANEL.cols;
    const tx = PANEL.table;
    ['HOLE', 'FROM RIGHT', 'FROM BOTTOM', 'SIZE', 'USE'].forEach((h, i) => out.push(p.text(tx + c[i], PANEL.y, h, 'drill-th')));
    const xs = (list) => [...new Set(list)].sort((a, b) => a - b).map(fmt).join(', ');
    const f0 = panel.fixing[0];
    const rows = panel.places.map((h) => [h.spare ? h.label : `-${h.ref}`, fmt(h.x), fmt(h.y), h.dia ? `Ø${fmt(h.dia)}` : `${fmt(h.w)} × ${fmt(h.h)}`, h.spare ? h.note : h.label])
      .concat([
        ['fixing', xs(panel.fixing.map((f) => f.x)), xs(panel.fixing.map((f) => f.y)), `${panel.fixing.length} × Ø${fmt(f0.dia)}`, f0.use],
        ['cut-out', fmt(o.x), fmt(o.y), `${fmt(o.w)} × ${fmt(o.h)} R${fmt(o.r)}`, 'wall, inset from the panel edges']
      ]);
    rows.forEach((r, k) => r.forEach((v, i) => out.push(p.text(tx + c[i], PANEL.y + (k + 1) * PANEL.row, v, 'drill-td'))));
    const d = panel.places.find((h) => h.screws.length === 4);
    const ny = PANEL.y + panel.h * s + 10;
    [
      `${fmt(panel.w)} × ${fmt(panel.h)} × ${fmt(panel.t)} mm, ${panel.note}.`,
      d ? `Each Ø${fmt(d.dia)}: 4 × Ø${fmt(d.screws[0].dia)} on ${fmt(Math.abs(d.screws[0].dx) * 2)} × ${fmt(Math.abs(d.screws[0].dy) * 2)}, the flange takes either diagonal.` : ''
    ].filter(Boolean).forEach((t, i) => out.push(p.text(tx, ny + i * 12, t, 'cab-label cab-label-small')));
    return out.join('');
  }

  return { body };
})();
