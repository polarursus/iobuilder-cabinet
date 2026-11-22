window.Wiring = window.Wiring || {};

// Drawing primitives of the schematic set and their SVG output. All coordinates are mm on the
// A4 sheet. Text baselines are computed here instead of using dominant-baseline, which not every
// SVG renderer honours.
Wiring.schematicSvg = (function () {
  'use strict';

  const FONT = "'IBM Plex Sans Condensed', 'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif";
  // Line weights per ISO 128 group 0.25 / 0.5; dashes in mm.
  const STYLES = {
    sym: { w: 0.3 },
    wire: { w: 0.3 },
    rail: { w: 0.5 },
    thin: { w: 0.18 },
    link: { w: 0.25, dash: '1.2 0.8' },
    box: { w: 0.25, dash: '4 1 0.8 1' },
    solidBox: { w: 0.25 },
    cable: { w: 0.2, dash: '2.5 0.8 0.6 0.8' },
    frame: { w: 0.5 },
    cell: { w: 0.25 },
    grid: { w: 0.15 },
    bold: { w: 0.6 }
  };
  // Cap height and descender of the drawing font, in em.
  const CAP = 0.7;
  const DESC = 0.22;

  const r2 = (v) => Math.round(v * 100) / 100;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function strokeAttrs(name, fill) {
    const s = STYLES[name] || STYLES.sym;
    let a = ` stroke="#000" stroke-width="${s.w}"`;
    if (s.dash) a += ` stroke-dasharray="${s.dash}"`;
    return a + (fill ? ' fill="#000"' : ' fill="none"');
  }

  // Baseline offset from the alignment point, measured across the reading direction.
  function baselineOffset(p) {
    if (p.vb === 'top') return CAP * p.size;
    if (p.vb === 'bottom') return 0;
    return (CAP / 2) * p.size;
  }

  function textWidth(p) {
    return Wiring.schematicText.width(p.text, p.size, p.bold);
  }

  // Box of a text primitive: cap height above the baseline, descender below it.
  function textBox(p) {
    const w = textWidth(p);
    const off = baselineOffset(p);
    const a0 = p.anchor === 'end' ? -w : p.anchor === 'middle' ? -w / 2 : 0;
    const across0 = off - CAP * p.size;
    const across1 = off + DESC * p.size;
    if (p.rot === -90) {
      return { x1: p.x + across0, x2: p.x + across1, y1: p.y - (a0 + w), y2: p.y - a0 };
    }
    return { x1: p.x + a0, x2: p.x + a0 + w, y1: p.y + across0, y2: p.y + across1 };
  }

  function textSvg(p) {
    const anchor = p.anchor && p.anchor !== 'start' ? ` text-anchor="${p.anchor}"` : '';
    const weight = p.bold ? ' font-weight="600"' : '';
    const off = baselineOffset(p);
    if (p.rot === -90) {
      return `<text x="${r2(p.x)}" y="${r2(p.y + off)}" font-size="${p.size}"${anchor}${weight} transform="rotate(-90 ${r2(p.x)} ${r2(p.y)})">${esc(p.text)}</text>`;
    }
    return `<text x="${r2(p.x)}" y="${r2(p.y + off)}" font-size="${p.size}"${anchor}${weight}>${esc(p.text)}</text>`;
  }

  function primSvg(p) {
    switch (p.t) {
      case 'line':
        return `<line x1="${r2(p.x1)}" y1="${r2(p.y1)}" x2="${r2(p.x2)}" y2="${r2(p.y2)}"${strokeAttrs(p.s)}/>`;
      case 'poly': {
        const pts = p.pts.map((q) => `${r2(q[0])},${r2(q[1])}`).join(' ');
        return `<${p.closed ? 'polygon' : 'polyline'} points="${pts}"${strokeAttrs(p.s, p.fill)}/>`;
      }
      case 'circle':
        return `<circle cx="${r2(p.cx)}" cy="${r2(p.cy)}" r="${r2(p.r)}"${p.fill && !p.s ? ' fill="#000"' : strokeAttrs(p.s, p.fill)}/>`;
      case 'ellipse':
        return `<ellipse cx="${r2(p.cx)}" cy="${r2(p.cy)}" rx="${r2(p.rx)}" ry="${r2(p.ry)}"${strokeAttrs(p.s)}/>`;
      case 'arc':
        return `<path d="M${r2(p.x1)} ${r2(p.y1)}A${r2(p.r)} ${r2(p.r)} 0 ${p.large ? 1 : 0} ${p.sweep ? 1 : 0} ${r2(p.x2)} ${r2(p.y2)}"${strokeAttrs(p.s)}/>`;
      case 'rect':
        return `<rect x="${r2(p.x)}" y="${r2(p.y)}" width="${r2(p.w)}" height="${r2(p.h)}"${p.fillColor ? ` fill="${p.fillColor}" stroke="none"` : strokeAttrs(p.s, p.fill)}/>`;
      case 'text':
        return textSvg(p);
      default:
        return '';
    }
  }

  // One A4 landscape sheet as a standalone SVG document string.
  function sheet(prims, opts) {
    const o = opts || {};
    const body = prims.map(primSvg).join('\n');
    const title = o.title ? `<title>${esc(o.title)}</title>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210" class="sch-sheet">${title}` +
      `<rect x="0" y="0" width="297" height="210" fill="#fff"/>` +
      `<g font-family="${FONT}" fill="#000" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  }

  /* Placement transforms: rotation in 90 degree steps, then translation; flip mirrors first. */

  const DIRS = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };

  function transform(at, rot, flip) {
    const k = (((rot || 0) % 360) + 360) % 360;
    const cos = Math.round(Math.cos((k * Math.PI) / 180));
    const sin = Math.round(Math.sin((k * Math.PI) / 180));
    const fx = flip === 'x' ? -1 : 1;
    const fy = flip === 'y' ? -1 : 1;
    const vec = (x, y) => [cos * x * fx - sin * y * fy, sin * x * fx + cos * y * fy];
    const pt = (x, y) => {
      const v = vec(x, y);
      return [at[0] + v[0], at[1] + v[1]];
    };
    const dir = (d) => {
      const v = vec(DIRS[d][0], DIRS[d][1]);
      return Object.keys(DIRS).find((key) => DIRS[key][0] === v[0] && DIRS[key][1] === v[1]);
    };
    const mirrored = (fx * fy) < 0;
    return { pt, vec, dir, mirrored };
  }

  return { sheet, textBox, transform, esc, DIRS };
})();
