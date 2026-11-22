window.Wiring = window.Wiring || {};

// Front view of the enclosure with every device box tinted by the air temperature at its
// height (the model has one temperature per height), the rated devices outlined by their
// status, and the fan and outlet arrows. Drawn on light paper in both themes, like the
// cabinet layout sheet.
Wiring.thermalMap = (function () {
  'use strict';

  // Openings without a device: the outlet and the cable hole.
  const SKIP = new Set(['hole', 'outlet']);
  const esc = (s) => Wiring.ui.esc(s);
  const fmt = (v) => (Math.round(v * 10) / 10).toFixed(1);

  // Blue at the cold end of the scale through yellow to red at the hot end.
  function colour(t) {
    const u = Math.min(1, Math.max(0, t));
    const hue = 215 - 215 * u;
    return `hsl(${hue.toFixed(0)}, 70%, ${(78 - 10 * Math.sin(Math.PI * u)).toFixed(0)}%)`;
  }

  // opts: { cab, items (front view, [{ ref, box }] in mm), devices (checked ratings), tempAt(z), lo, hi,
  // airMode, title }
  function render(opts) {
    const cab = opts.cab;
    const E = cab.enclosure;
    const pad = 34;
    const scale = 0.62;
    const w = E.w * scale;
    const h = E.h * scale;
    const barW = 14;
    const width = w + pad * 2 + 70;
    const height = h + pad * 2;
    const X = (mm) => pad + mm * scale;
    const Y = (mm) => pad + mm * scale;
    const norm = (t) => (t - opts.lo) / Math.max(0.1, opts.hi - opts.lo);
    const rated = new Map(opts.devices.map((d) => [d.ref, d]));
    const inWall = new Set((cab.walls || []).map((x) => x.ref));
    let out = `<svg class="th-map" viewBox="0 0 ${width.toFixed(0)} ${height.toFixed(0)}" role="img" aria-label="${esc(opts.title)}">`;
    out += `<rect class="th-map-paper" x="0" y="0" width="${width.toFixed(0)}" height="${height.toFixed(0)}"/>`;
    out += `<defs><linearGradient id="th-map-grad" x1="0" y1="1" x2="0" y2="0">`;
    for (let i = 0; i <= 10; i++) out += `<stop offset="${i * 10}%" stop-color="${colour(norm(opts.tempAt(i / 10)))}"/>`;
    out += '</linearGradient></defs>';
    out += `<rect x="${X(0)}" y="${Y(0)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="url(#th-map-grad)" opacity="0.35"/>`;
    out += `<rect class="th-map-enc" x="${X(0)}" y="${Y(0)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>`;
    out += `<rect class="th-map-plate" x="${X(cab.plate.x).toFixed(1)}" y="${Y(cab.plate.y).toFixed(1)}" width="${(cab.plate.w * scale).toFixed(1)}" height="${(cab.plate.h * scale).toFixed(1)}"/>`;
    (cab.ducts || []).forEach((d) => {
      out += `<rect class="th-map-duct" x="${X(cab.plate.x + d.x).toFixed(1)}" y="${Y(cab.plate.y + d.y).toFixed(1)}" width="${(d.w * scale).toFixed(1)}" height="${(d.h * scale).toFixed(1)}"/>`;
    });
    opts.items.forEach(({ ref, box: b }) => {
      if (SKIP.has(Wiring.settings.wallRole(ref)) || (inWall.has(ref) && !rated.has(ref))) return;
      const z = 1 - (b.y + b.h / 2) / E.h;
      const t = opts.tempAt(z);
      const d = rated.get(ref);
      const cls = d ? ` is-${d.status}` : '';
      out += `<rect class="th-map-box${cls}" x="${X(b.x).toFixed(1)}" y="${Y(b.y).toFixed(1)}" width="${Math.max(1, b.w * scale).toFixed(1)}" height="${(b.h * scale).toFixed(1)}" fill="${colour(norm(t))}"><title>${esc(ref === 'reserve' ? 'Reserve' : `-${ref}`)}: ${fmt(t)} °C</title></rect>`;
      if (b.w * scale >= 16 && b.h * scale >= 18) {
        const cx = X(b.x + b.w / 2).toFixed(1);
        const cy = Y(b.y + b.h / 2);
        out += `<text class="th-map-ref" x="${cx}" y="${(cy - 2).toFixed(1)}" text-anchor="middle">${esc(ref === 'reserve' ? 'res.' : ref)}</text>`;
        out += `<text class="th-map-t" x="${cx}" y="${(cy + 9).toFixed(1)}" text-anchor="middle">${fmt(t)}°</text>`;
      }
    });
    if (opts.airMode !== 'sealed') {
      const fan = (cab.walls || []).find((x) => Wiring.settings.wallRole(x.ref) === 'fan');
      const outlet = (cab.walls || []).find((x) => Wiring.settings.wallRole(x.ref) === 'outlet');
      const arrow = (x0, x1, y, label, anchor) => `<path class="th-map-arrow" d="M${x0.toFixed(1)} ${y.toFixed(1)}H${x1.toFixed(1)}M${(x1 - Math.sign(x1 - x0) * 6).toFixed(1)} ${(y - 4).toFixed(1)}L${x1.toFixed(1)} ${y.toFixed(1)}L${(x1 - Math.sign(x1 - x0) * 6).toFixed(1)} ${(y + 4).toFixed(1)}"/>`
        + `<text class="th-map-note" x="${(anchor === 'end' ? x0 - 3 : x0 + 3).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="${anchor}">${esc(label)}</text>`;
      if (fan) out += arrow(X(0) - 28, X(0) + 4, Y(fan.y + fan.h / 2), 'in', 'start');
      if (outlet) out += arrow(X(E.w) - 4, X(E.w) + 28, Y(outlet.y + outlet.h / 2), 'out', 'end');
    }
    const bx = X(E.w) + 34;
    out += `<rect x="${bx.toFixed(1)}" y="${Y(0)}" width="${barW}" height="${h.toFixed(1)}" fill="url(#th-map-grad)" class="th-map-bar"/>`;
    [0, 0.5, 1].forEach((z) => {
      const y = Y(E.h * (1 - z));
      out += `<text class="th-map-note" x="${(bx + barW + 4).toFixed(1)}" y="${(y + 3).toFixed(1)}">${fmt(opts.tempAt(z))}°</text>`;
    });
    out += '</svg>';
    return out;
  }

  return { render, colour };
})();
