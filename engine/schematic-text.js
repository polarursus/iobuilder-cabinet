window.Wiring = window.Wiring || {};

// Text metrics for the schematic set. Advance widths in 1/1000 em of IBM Plex Sans Condensed
// (Regular and SemiBold), the drawing font; unknown characters count as a wide glyph so a
// measured box never comes out too small.
Wiring.schematicText = (function () {
  'use strict';

  const CHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' +
    '\u00b7\u2013\u2212\u00b2\u00d7\u00d8\u00b0\u0394\u2192\u00b1\u00b5\u2265\u2264\u00e1\u00e9\u00f6\u00fc\u2026\u2019';
  const REGULAR = [212, 258, 382, 637, 538, 837, 626, 220, 302, 302, 414, 540, 248, 360, 248, 349, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 258, 258, 540, 540, 540, 431, 803, 579, 589, 561, 607, 526, 505, 627, 637, 362, 462, 574, 453, 730, 637, 638, 548, 638, 578, 525, 516, 611, 549, 808, 555, 534, 524, 286, 349, 286, 540, 508, 540, 483, 524, 454, 524, 495, 294, 477, 513, 228, 228, 477, 247, 787, 513, 504, 524, 524, 332, 439, 318, 513, 445, 698, 459, 451, 421, 310, 288, 310, 540, 296, 528, 540, 320, 540, 638, 422, 424, 780, 540, 518, 540, 540, 483, 495, 504, 513, 729, 248];
  const BOLD = [212, 284, 429, 582, 533, 870, 644, 235, 303, 303, 514, 540, 274, 362, 274, 401, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 282, 282, 540, 540, 540, 447, 811, 606, 600, 581, 625, 544, 523, 641, 651, 387, 494, 614, 473, 737, 651, 642, 583, 642, 601, 546, 524, 624, 583, 861, 595, 566, 540, 299, 401, 299, 540, 502, 540, 507, 544, 464, 544, 505, 328, 492, 532, 252, 255, 511, 268, 802, 532, 506, 544, 544, 357, 449, 334, 533, 476, 739, 488, 483, 452, 329, 346, 329, 540, 316, 528, 540, 319, 540, 641, 422, 424, 810, 540, 539, 540, 540, 507, 505, 506, 533, 790, 269];
  const FALLBACK = 640;
  const index = new Map([...CHARS].map((c, i) => [c, i]));

  // Width in mm of text at font size (mm, the em size); bold uses the SemiBold widths.
  function width(text, size, bold) {
    const table = bold ? BOLD : REGULAR;
    let units = 0;
    for (const c of String(text)) {
      const i = index.get(c);
      units += i === undefined ? FALLBACK : table[i];
    }
    return (units / 1000) * size;
  }

  // Shortens text with a trailing '...' until it fits maxWidth.
  function fit(text, size, maxWidth, bold) {
    const s = String(text);
    if (width(s, size, bold) <= maxWidth) return s;
    let lo = 0;
    let hi = s.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (width(`${s.slice(0, mid).trimEnd()}...`, size, bold) <= maxWidth) lo = mid;
      else hi = mid - 1;
    }
    return lo ? `${s.slice(0, lo).trimEnd()}...` : '';
  }

  // Greedy word wrap into at most maxLines lines; the last line is shortened to fit.
  function wrap(text, size, maxWidth, maxLines, bold) {
    if (maxLines <= 1) return [fit(text || '', size, maxWidth, bold)];
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    let i = 0;
    for (; i < words.length; i++) {
      const next = line ? `${line} ${words[i]}` : words[i];
      if (width(next, size, bold) <= maxWidth || !line) {
        line = next;
        continue;
      }
      lines.push(line);
      line = words[i];
      if (lines.length === maxLines - 1) break;
    }
    if (lines.length === maxLines - 1 && i < words.length) line = words.slice(i).join(' ');
    if (line) lines.push(line);
    return lines.map((l, k) => (k === lines.length - 1 ? fit(l, size, maxWidth, bold) : l));
  }

  return { width, fit, wrap };
})();
