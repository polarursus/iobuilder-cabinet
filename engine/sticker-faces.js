window.Wiring = window.Wiring || {};

// Printed faces of stickers and plates in the 3D view: a canvas drawn from a plain spec, laid on
// the outer face of a marking (a curved patch of a site ring, or the front of a door decal).
//   face { kind: 'warning', symbol: 'lightning' | 'auto-start' | 'general' }
//          yellow ISO 7010 style triangle with a black border and the symbol, on a white carrier
//   face { kind: 'label', title, lines: [...], fill, ink, band }
//          text plate: an optional title band (band colour), the lines fitted to the width
//   face { kind: 'plate', title, fields: [...], ce: true }
//          rating plate: title, one row per field name with a blank for the value, CE marking
// size [w, h] in mm sets the canvas aspect. Textures are cached per spec and size.
Wiring.stickerFaces = (function () {
  'use strict';

  const PX_PER_MM = 6;
  const MAX_PX = 1024;
  const YELLOW = '#f9c000';
  const INK = '#111111';
  const cache = new Map();

  function canvasFor(w, h) {
    const s = Math.min(PX_PER_MM, MAX_PX / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(16, Math.round(w * s));
    c.height = Math.max(16, Math.round(h * s));
    return c;
  }

  // Equilateral triangle, point up, centred on (cx, cy) (centroid), corners rounded.
  function roundedTriangle(g, cx, cy, side, radius) {
    const hgt = side * Math.sqrt(3) / 2;
    const p = [[cx, cy - hgt * 2 / 3], [cx + side / 2, cy + hgt / 3], [cx - side / 2, cy + hgt / 3]];
    g.beginPath();
    g.moveTo((p[2][0] + p[0][0]) / 2, (p[2][1] + p[0][1]) / 2);
    for (let i = 0; i < 3; i++) g.arcTo(p[i][0], p[i][1], p[(i + 1) % 3][0], p[(i + 1) % 3][1], radius);
    g.closePath();
  }

  // Symbols drawn in a unit box centred on (0, 0), about 1 high.
  const SYMBOLS = {
    lightning(g) {
      g.beginPath();
      g.moveTo(0.12, -0.5);
      g.lineTo(-0.2, 0.06);
      g.lineTo(0.02, 0.06);
      g.lineTo(-0.1, 0.5);
      g.lineTo(0.24, -0.12);
      g.lineTo(0.02, -0.12);
      g.lineTo(0.16, -0.5);
      g.closePath();
      g.fill();
    },
    'auto-start'(g) {
      g.lineWidth = 0.1;
      g.beginPath();
      g.arc(0, 0.02, 0.34, -Math.PI * 0.35, Math.PI * 1.45);
      g.stroke();
      const a = -Math.PI * 0.35;
      const tip = [0.34 * Math.cos(a), 0.02 + 0.34 * Math.sin(a)];
      g.beginPath();
      g.moveTo(tip[0] + 0.2, tip[1] - 0.02);
      g.lineTo(tip[0] - 0.08, tip[1] - 0.16);
      g.lineTo(tip[0] - 0.02, tip[1] + 0.14);
      g.closePath();
      g.fill();
      g.beginPath();
      g.arc(0, 0.02, 0.1, 0, Math.PI * 2);
      g.fill();
    },
    general(g) {
      g.fillRect(-0.06, -0.42, 0.12, 0.6);
      g.beginPath();
      g.arc(0, 0.36, 0.08, 0, Math.PI * 2);
      g.fill();
    }
  };

  function drawWarning(g, W, H, face) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
    const side = Math.min(W * 0.96, (H * 0.96) / (Math.sqrt(3) / 2));
    const hgt = side * Math.sqrt(3) / 2;
    const cy = H / 2 + hgt / 6;
    roundedTriangle(g, W / 2, cy, side, side * 0.06);
    g.fillStyle = INK;
    g.fill();
    roundedTriangle(g, W / 2, cy, side * 0.8, side * 0.04);
    g.fillStyle = YELLOW;
    g.fill();
    const draw = SYMBOLS[face.symbol] || SYMBOLS.general;
    g.save();
    g.translate(W / 2, cy + hgt * 0.06);
    const s = hgt * 0.42;
    g.scale(s, s);
    g.fillStyle = INK;
    g.strokeStyle = INK;
    draw(g);
    g.restore();
  }

  // Largest font size (px) at which every line fits the width and all lines the height.
  function fit(g, lines, maxW, maxH, weight) {
    let size = maxH / Math.max(1, lines.length) / 1.25;
    for (; size > 6; size *= 0.94) {
      g.font = `${weight} ${size.toFixed(1)}px Roboto, Arial, sans-serif`;
      if (lines.every((l) => g.measureText(l).width <= maxW)) break;
    }
    return size;
  }

  function drawLabel(g, W, H, face) {
    g.fillStyle = face.fill || '#f4f5f2';
    g.fillRect(0, 0, W, H);
    const pad = Math.min(W, H) * 0.08;
    let top = pad;
    if (face.title) {
      const band = H * (face.lines && face.lines.length ? 0.34 : 0.8);
      g.fillStyle = face.band || YELLOW;
      g.fillRect(0, 0, W, band);
      g.fillStyle = face.bandInk || INK;
      const s = fit(g, [face.title], W - 2 * pad, band * 0.9, 700);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 ${s.toFixed(1)}px Roboto, Arial, sans-serif`;
      g.fillText(face.title, W / 2, band / 2);
      top = band + pad * 0.6;
    }
    const lines = face.lines || [];
    if (lines.length) {
      const s = fit(g, lines, W - 2 * pad, H - top - pad, 500);
      g.fillStyle = face.ink || INK;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `500 ${s.toFixed(1)}px Roboto, Arial, sans-serif`;
      const step = (H - top - pad) / lines.length;
      lines.forEach((l, i) => g.fillText(l, W / 2, top + step * (i + 0.5)));
    }
    g.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    g.lineWidth = Math.max(2, Math.min(W, H) * 0.015);
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth);
  }

  function drawPlate(g, W, H, face) {
    g.fillStyle = face.fill || '#d9dde2';
    g.fillRect(0, 0, W, H);
    const pad = W * 0.05;
    const fields = face.fields || [];
    const titleH = H * 0.16;
    g.fillStyle = INK;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    if (face.title) {
      const s = fit(g, [face.title], W * 0.7 - pad, titleH * 0.8, 700);
      g.font = `700 ${s.toFixed(1)}px Roboto, Arial, sans-serif`;
      g.fillText(face.title, pad, pad + titleH / 2);
    }
    if (face.ce) {
      const ch = titleH * 0.9;
      g.font = `700 ${ch.toFixed(1)}px Arial, sans-serif`;
      g.textAlign = 'right';
      g.fillText('CE', W - pad, pad + titleH / 2);
      g.textAlign = 'left';
    }
    const y0 = pad + titleH + pad * 0.4;
    const rowH = (H - y0 - pad) / Math.max(1, fields.length);
    const s = fit(g, fields, W * 0.5, rowH * fields.length, 400);
    g.font = `400 ${Math.min(s, rowH * 0.75).toFixed(1)}px Roboto, Arial, sans-serif`;
    g.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    g.lineWidth = Math.max(1, H * 0.004);
    fields.forEach((f, i) => {
      const y = y0 + rowH * (i + 0.5);
      g.fillText(f, pad, y);
      g.beginPath();
      g.moveTo(W * 0.56, y + rowH * 0.3);
      g.lineTo(W - pad, y + rowH * 0.3);
      g.stroke();
    });
    g.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    g.lineWidth = Math.max(2, W * 0.01);
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth);
  }

  const DRAW = { warning: drawWarning, label: drawLabel, plate: drawPlate };

  function texture(face, size) {
    const key = JSON.stringify([face, size]);
    if (cache.has(key)) return cache.get(key);
    const c = canvasFor(size[0], size[1]);
    const g = c.getContext('2d');
    (DRAW[face.kind] || drawLabel)(g, c.width, c.height, face);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    cache.set(key, tex);
    return tex;
  }

  function faceMaterial(face, size) {
    const m = new THREE.MeshStandardMaterial({ map: texture(face, size), roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.userData.sticker = true;
    return m;
  }

  // Face on a curved patch: the outer surface of a ring arc (rOut, y0..y1, phi [start, length]),
  // 0.05 mm proud of it; the print reads left to right seen from outside.
  function ringFace(face, ring) {
    const [start, length] = ring.phi;
    const r = ring.rOut + 0.05;
    const h = ring.y1 - ring.y0;
    const g = new THREE.CylinderGeometry(r, r, h, Math.max(8, Math.ceil(length / 2)), 1, true, start * Math.PI / 180, length * Math.PI / 180);
    g.translate(0, (ring.y0 + ring.y1) / 2, 0);
    const mesh = new THREE.Mesh(g, faceMaterial(face, [r * length * Math.PI / 180, h]));
    mesh.userData.sticker = true;
    return mesh;
  }

  // Face on the front (+z) of a flat decal w x h, centred on (cx, cy) at z.
  function flatFace(face, w, h, cx, cy, z) {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(cx, cy, z + 0.05);
    const mesh = new THREE.Mesh(g, faceMaterial(face, [w, h]));
    mesh.userData.sticker = true;
    return mesh;
  }

  return { texture, ringFace, flatFace };
})();
