window.Wiring = window.Wiring || {};

// Printed faces of stickers and plates in the 3D view: a canvas drawn from a plain spec, laid on
// the outer face of a marking (a curved patch of a site ring, or the front of a decal). Safety
// signs and the CE marking are the standard drawings in vendor/signs/<name>.svg (ISO 7010 and the
// CE marking, see vendor/signs/SOURCES.txt), never redrawn here.
//   face { kind: 'sign', sign: 'ISO_7010_W018' }
//          the sign alone, fitted to the marking; transparent round it (a sign cut to its shape)
//   face { kind: 'label', sign, title, lines: [...], fill, ink, band }
//          product safety label: the sign beside the text (above it on a tall label), an optional
//          title band (band colour), the lines fitted to the space
//   face { kind: 'plate', title, fields: [...], ce: true }
//          rating plate: title, one row per field name with a blank for the value, the CE marking
// size [w, h] in mm sets the canvas aspect. Textures are cached per spec and size; a sign drawn
// from its file appears when the file has loaded.
Wiring.stickerFaces = (function () {
  'use strict';

  const PX_PER_MM = 6;
  const MAX_PX = 1024;
  const INK = '#111111';
  const cache = new Map();
  const images = new Map();

  function canvasFor(w, h) {
    const s = Math.min(PX_PER_MM, MAX_PX / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(16, Math.round(w * s));
    c.height = Math.max(16, Math.round(h * s));
    return c;
  }

  // The sign file as an image, loaded once; then() runs when it is drawable.
  function image(name) {
    if (!images.has(name)) {
      const img = new Image();
      // Loaded with CORS: in a sandboxed microsite (opaque origin) every file is cross-origin, and
      // a sign drawn without it would taint the canvas, which WebGL then refuses to upload.
      img.crossOrigin = 'anonymous';
      const entry = { img, ready: false, waiters: [] };
      img.onload = () => {
        entry.ready = true;
        entry.waiters.splice(0).forEach((fn) => fn());
      };
      img.src = `vendor/signs/${encodeURIComponent(name)}.svg`;
      images.set(name, entry);
    }
    return images.get(name);
  }

  // Draws a sign file into the box (x, y, w, h), keeping its aspect, centred.
  function drawSign(g, name, x, y, w, h) {
    const e = image(name);
    if (!e.ready) return false;
    const iw = e.img.naturalWidth || e.img.width || 1;
    const ih = e.img.naturalHeight || e.img.height || 1;
    const s = Math.min(w / iw, h / ih);
    g.drawImage(e.img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
    return true;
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

  function drawLines(g, lines, x, y, w, h, colour) {
    if (!lines.length) return;
    const s = fit(g, lines, w, h, 500);
    g.fillStyle = colour || INK;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `500 ${s.toFixed(1)}px Roboto, Arial, sans-serif`;
    const step = h / lines.length;
    lines.forEach((l, i) => g.fillText(l, x + w / 2, y + step * (i + 0.5)));
  }

  function border(g, W, H) {
    g.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    g.lineWidth = Math.max(2, Math.min(W, H) * 0.015);
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth);
  }

  function drawSignFace(g, W, H, face) {
    g.clearRect(0, 0, W, H);
    drawSign(g, face.sign, 0, 0, W, H);
  }

  function drawLabel(g, W, H, face) {
    g.fillStyle = face.fill || '#f4f5f2';
    g.fillRect(0, 0, W, H);
    const pad = Math.min(W, H) * 0.08;
    let top = 0;
    if (face.title) {
      const band = H * (face.lines && face.lines.length ? 0.3 : 0.8);
      g.fillStyle = face.band || '#f9a800';
      g.fillRect(0, 0, W, band);
      const s = fit(g, [face.title], W - 2 * pad, band * 0.85, 700);
      g.fillStyle = INK;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 ${s.toFixed(1)}px Roboto, Arial, sans-serif`;
      g.fillText(face.title, W / 2, band / 2);
      top = band;
    }
    const lines = face.lines || [];
    const free = { x: pad, y: top + pad, w: W - 2 * pad, h: H - top - 2 * pad };
    if (face.sign) {
      if (free.h > free.w * 1.2) {
        // tall label: the sign on top, the text under it
        const sh = Math.min(free.w, free.h * 0.55);
        drawSign(g, face.sign, free.x, free.y, free.w, sh);
        drawLines(g, lines, free.x, free.y + sh + pad * 0.5, free.w, free.h - sh - pad * 0.5, face.ink);
      } else {
        const sw = Math.min(free.h, free.w * 0.35);
        drawSign(g, face.sign, free.x, free.y, sw, free.h);
        drawLines(g, lines, free.x + sw + pad, free.y, free.w - sw - pad, free.h, face.ink);
      }
    } else {
      drawLines(g, lines, free.x, free.y, free.w, free.h, face.ink);
    }
    border(g, W, H);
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
    if (face.ce) drawSign(g, 'CE_marking', W - pad - titleH * 1.6, pad, titleH * 1.6, titleH);
    const y0 = pad + titleH + pad * 0.4;
    const rowH = (H - y0 - pad) / Math.max(1, fields.length);
    const s = fit(g, fields, W * 0.5, rowH * fields.length, 400);
    g.font = `400 ${Math.min(s, rowH * 0.75).toFixed(1)}px Roboto, Arial, sans-serif`;
    g.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    g.lineWidth = Math.max(1, H * 0.004);
    fields.forEach((f, i) => {
      const y = y0 + rowH * (i + 0.5);
      g.fillStyle = INK;
      g.fillText(f, pad, y);
      g.beginPath();
      g.moveTo(W * 0.56, y + rowH * 0.3);
      g.lineTo(W - pad, y + rowH * 0.3);
      g.stroke();
    });
    border(g, W, H);
  }

  const DRAW = { sign: drawSignFace, label: drawLabel, plate: drawPlate };

  function signsOf(face) {
    return [face.sign, face.ce ? 'CE_marking' : null].filter(Boolean);
  }

  function texture(face, size) {
    const key = JSON.stringify([face, size]);
    if (cache.has(key)) return cache.get(key);
    const c = canvasFor(size[0], size[1]);
    const g = c.getContext('2d');
    const draw = () => (DRAW[face.kind] || drawLabel)(g, c.width, c.height, face);
    draw();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    signsOf(face).forEach((name) => {
      const e = image(name);
      if (e.ready) return;
      e.waiters.push(() => {
        draw();
        tex.needsUpdate = true;
        const st = Wiring.section3d && Wiring.section3d.stage ? Wiring.section3d.stage() : null;
        if (st && st.requestRender) st.requestRender();
      });
    });
    cache.set(key, tex);
    return tex;
  }

  function faceMaterial(face, size) {
    // A sign cut to its shape: what lies round it is not drawn.
    const cut = face.kind === 'sign';
    const m = new THREE.MeshStandardMaterial({ map: texture(face, size), roughness: 0.55, metalness: 0, transparent: false, alphaTest: cut ? 0.5 : 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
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
