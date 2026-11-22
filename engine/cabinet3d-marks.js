window.Wiring = window.Wiring || {};

// Physical markings in the 3D cabinet view, where they are fitted (data.js note 'Labels'): the
// WMB number on every numbered WAGO block, printed labels on the fuse terminals and the diode
// carrier, a designation above each terminal group and on the front of each device, and the
// printed marker sleeves on both ends of every wire, core and factory cable. labelOf() gives
// the same texts for the detail card. Texts are drawn on canvas textures; markings never take
// part in picking.
Wiring.cabinet3dMarks = (function () {
  'use strict';

  // Sizes in mm. WMB: marker on the top of a block, its centre `above` the rail centre line,
  // clear of the jumper pockets (2.7 mm either side of it) and the inner clamps. LABEL: silver
  // polyester labels. SLEEVE: PVC marker tube, GAP behind the face the conductor leaves.
  const WMB = { h: 6, above: 8, inset: 0.3, bg: '#ffffff', ink: '#14191f', border: '#9aa3ad' };
  const LABEL = { h: 7, gap: 4, top: 3, bg: '#dde1e6', ink: '#14191f', border: '#8a939c' };
  const FUSE_LABEL = { h: 26, top: 4 };
  const SLEEVE = { length: 10, min: 4, gap: 3, wall: 0.35, bg: '#f6f6f2', ink: '#14191f' };
  const LIFT = 0.15;
  const PX = 14;
  const CHAR = 0.62;
  const SLEEVE_TYPES = new Set(['wire', 'core', 'bundle core', 'cable']);

  const devOf = (ref) => String(ref || '').split('.')[0];
  const deviceOf = (ref) => ((Wiring.data && Wiring.data.devices) || []).find((d) => d.id === ref) || null;

  /* Texts */

  function partOf(meta) {
    return (Wiring.cabinet && Wiring.cabinet.parts && Wiring.cabinet.parts[meta.part]) || {};
  }

  // Number of a WAGO block: the leading number of its term (cabinet.js rails).
  function blockNumber(meta) {
    if (!meta || meta.kind !== 'part' || !meta.ref || meta.jumper) return null;
    if (!/^WAGO/.test(partOf(meta).example || '') || /^END/.test(meta.part)) return null;
    const m = String(meta.term || '').match(/^(\d+)\b/);
    return m ? m[1] : null;
  }

  // Printed label of a fuse terminal ('FC4 T1A') or a diode carrier ('-RA1').
  function printedLabel(meta) {
    if (!meta || meta.kind !== 'part' || !meta.ref) return null;
    if (String(meta.part).startsWith('TB-FUSE')) {
      const ref = String(meta.term || '').split(' ')[0];
      const fuse = ((Wiring.cabinet && Wiring.cabinet.fuses) || []).find((f) => f.ref === ref);
      return fuse ? `${ref} ${fuse.rating}` : ref;
    }
    if (String(meta.part).startsWith('TB-DIODE')) return `-${meta.ref}`;
    return null;
  }

  // Text printed on the marker of a conductor end: the wire number, CABLE/CORE for a core and
  // the cable designation for a factory cable.
  function sleeveText(meta) {
    if (!meta || !SLEEVE_TYPES.has(meta.type)) return null;
    return meta.type === 'cable' ? `-${meta.tag}` : String(meta.tag);
  }

  // Label to look for on the real part, for the detail card; '' when it carries none.
  function labelOf(meta) {
    if (!meta) return '';
    if (meta.kind === 'wire') {
      const t = sleeveText(meta);
      if (!t) return '';
      return meta.type === 'cable' ? `${t} (cable marker at both ends)` : `${t} (marker sleeve at both ends)`;
    }
    if (meta.kind === 'part') {
      const n = blockNumber(meta);
      if (n) return `${n} on the block, -${meta.ref} above the group`;
      const printed = printedLabel(meta);
      return printed ? `${printed} (printed label)` : '';
    }
    if (meta.kind === 'device' && meta.ref) return `-${meta.ref}`;
    return '';
  }

  /* Layout: plain mark specs, independent of three.js */

  // A flat label facing the door: at = centre, size = [w, h], vertical = text along h.
  function flat(text, at, w, h, style, vertical) {
    return { kind: 'flat', text, at, w, h, style, vertical: !!vertical };
  }

  const textLength = (text, size) => text.length * CHAR * size;

  function terminalMarks(model, out) {
    model.items.forEach((item) => {
      const meta = item.meta;
      const n = blockNumber(meta);
      const printed = n ? null : printedLabel(meta);
      if (!n && !printed) return;
      const b = item.box;
      const w = b.max[0] - b.min[0];
      const z = b.max[2] + LIFT;
      if (n) {
        const railAt = partOf(meta).railAt || (b.max[1] - b.min[1]) / 2;
        out.push(flat(n, [(b.min[0] + b.max[0]) / 2, b.max[1] - railAt + WMB.above, z], w - 2 * WMB.inset, WMB.h, WMB));
      } else {
        const h = Math.min(FUSE_LABEL.h, b.max[1] - b.min[1] - 2 * FUSE_LABEL.top);
        out.push(flat(printed, [(b.min[0] + b.max[0]) / 2, b.max[1] - FUSE_LABEL.top - h / 2, z], w - 1, h, LABEL, true));
      }
    });
  }

  function groupMarks(model, out) {
    (model.groups || []).forEach((g) => {
      const w = Math.max(6, g.x2 - g.x1 - 0.5);
      out.push(flat(`-${g.ref}`, [(g.x1 + g.x2) / 2, g.top + LABEL.gap + LABEL.h / 2, g.z + LIFT], w, LABEL.h, LABEL));
    });
  }

  // Designation on the front of each device on the plate or a rail, near its top edge;
  // upright text where the device is too narrow for it.
  function deviceMarks(model, out) {
    const seen = new Set();
    model.items.forEach((item) => {
      const meta = item.meta;
      if (!meta || meta.kind !== 'device' || item.section !== 'plate' || seen.has(meta.ref)) return;
      const dev = deviceOf(meta.ref);
      if (!dev || dev.group === 'terminal') return;
      seen.add(meta.ref);
      const b = item.box;
      const w = b.max[0] - b.min[0];
      const text = `-${meta.ref}`;
      const font = LABEL.h * 0.62;
      const z = b.max[2] + LIFT;
      if (textLength(text, font) + 2 <= w - 1) {
        const lw = Math.min(w - 1, textLength(text, font) + 4);
        out.push(flat(text, [(b.min[0] + b.max[0]) / 2, b.max[1] - LABEL.top - LABEL.h / 2, z], lw, LABEL.h, LABEL));
      } else {
        const lh = textLength(text, Math.min(font, (w - 1) * 0.7)) + 4;
        out.push(flat(text, [(b.min[0] + b.max[0]) / 2, b.max[1] - LABEL.top - lh / 2, z], w - 1, lh, LABEL, true));
      }
    });
  }

  // Smallest box of the end's device that holds the stub start: the block of a terminal clamp,
  // the device box of a device pin.
  function ownerBox(items, meta) {
    const ref = devOf(meta.end);
    let best = null;
    items.forEach((it) => {
      if (it.ref !== ref || !it.meta || it.meta.kind === 'clearance' || it.meta.jumper) return;
      const b = it.box;
      if (![0, 1, 2].every((i) => meta.at[i] >= b.min[i] - 0.5 && meta.at[i] <= b.max[i] + 0.5)) return;
      const vol = (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
      if (!best || vol < best.vol) best = { box: b, vol };
    });
    return best ? best.box : null;
  }

  // Distance along dir from a point inside box to where the ray leaves it.
  function exitDistance(at, dir, box) {
    let t = Infinity;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(dir[i]) < 1e-9) continue;
      t = Math.min(t, ((dir[i] > 0 ? box.max[i] : box.min[i]) - at[i]) / dir[i]);
    }
    return Number.isFinite(t) ? Math.max(0, t) : 0;
  }

  // Marker sleeve of one stub: SLEEVE.gap after the stub leaves its box, shortened to fit.
  function sleeveMark(model, meta, radius) {
    const text = sleeveText(meta);
    if (!text || !meta.at || !meta.tip) return null;
    const dir = meta.dir;
    const len = Math.hypot(...meta.tip.map((v, i) => v - meta.at[i]));
    const box = ownerBox(model.items, meta);
    const exit = box ? exitDistance(meta.at, dir, box) : 0;
    let start = exit + SLEEVE.gap;
    let length = Math.min(SLEEVE.length, len - start - 0.5);
    if (length < SLEEVE.min) {
      start = Math.max(exit, len - SLEEVE.min - 0.5);
      length = Math.min(SLEEVE.min, len - start);
    }
    if (length < 2) return null;
    return { kind: 'sleeve', text, at: meta.at.map((v, i) => v + dir[i] * (start + length / 2)), dir, length, radius: radius + SLEEVE.wall };
  }

  function layout(model) {
    const out = [];
    terminalMarks(model, out);
    groupMarks(model, out);
    deviceMarks(model, out);
    return out;
  }

  /* three.js objects */

  const textures = new Map();
  const fontFamily = () => {
    const f = getComputedStyle(document.body).getPropertyValue('--font-sans').trim();
    return f || 'Arial, sans-serif';
  };

  // Text fitted into a canvas of w x h mm; vertical text reads from the bottom up. opts.repeat
  // splits the width into that many cells with one copy each (around a sleeve); opts.fill is the
  // share of a cell the text may take along its reading direction. null without a 2D canvas, the
  // marking then shows blank.
  function textTexture(text, w, h, style, opts) {
    const o = opts || {};
    const n = o.repeat || 1;
    const fill = o.fill || 0.88;
    const key = `${text}|${w.toFixed(2)}|${h.toFixed(2)}|${style.bg}|${!!o.vertical}|${n}|${fill}`;
    if (textures.has(key)) return textures.get(key);
    const cw = Math.max(8, Math.round(w * PX));
    const ch = Math.max(8, Math.round(h * PX));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const g = canvas.getContext && canvas.getContext('2d');
    if (!g) {
      textures.set(key, null);
      return null;
    }
    g.fillStyle = style.bg;
    g.fillRect(0, 0, cw, ch);
    if (style.border) {
      g.strokeStyle = style.border;
      g.lineWidth = Math.max(1, PX * 0.15);
      g.strokeRect(0, 0, cw, ch);
    }
    const cell = cw / n;
    const along = o.vertical ? ch : cell;
    const across = o.vertical ? cell : ch;
    let size = across * 0.72;
    g.font = `600 ${size}px ${fontFamily()}`;
    const fit = (along * fill) / Math.max(1, g.measureText(text).width);
    if (fit < 1) size *= fit;
    g.font = `600 ${size}px ${fontFamily()}`;
    g.fillStyle = style.ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      g.save();
      g.translate((i + 0.5) * cell, ch / 2);
      if (o.vertical) g.rotate(-Math.PI / 2);
      g.fillText(text, 0, size * 0.04);
      g.restore();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 4;
    textures.set(key, texture);
    return texture;
  }

  const noRaycast = (obj) => {
    obj.raycast = () => {};
    return obj;
  };

  function makeFlat(spec) {
    const map = textTexture(spec.text, spec.w, spec.h, spec.style, { vertical: spec.vertical });
    const mat = new THREE.MeshBasicMaterial(map ? { map } : { color: spec.style.bg });
    const mesh = noRaycast(new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), mat));
    mesh.position.fromArray(spec.at);
    return mesh;
  }

  // Reading direction along a sleeve: rightwards, or upwards where the conductor runs (nearly)
  // vertically in the front view, so the text reads from the bottom or the right.
  function reading(dir) {
    const flat = Math.hypot(dir.x, dir.y);
    const s = flat < 1e-3 ? dir.z : Math.abs(dir.x) > 0.1 * flat ? dir.x : dir.y;
    return s < 0 ? dir.clone().negate() : dir.clone();
  }

  // The text runs along the sleeve, twice around it; the cylinder is turned about its axis so
  // the first copy (texture u = 0.25, local +x) faces the door, or the top where the conductor
  // itself points at the door.
  function makeSleeve(spec) {
    const around = 2 * Math.PI * spec.radius;
    const map = textTexture(spec.text, around, spec.length, SLEEVE, { vertical: true, repeat: 2 });
    const mat = new THREE.MeshLambertMaterial(map ? { map } : { color: SLEEVE.bg });
    const mesh = noRaycast(new THREE.Mesh(new THREE.CylinderGeometry(spec.radius, spec.radius, spec.length, 16, 1, true), mat));
    const axis = reading(new THREE.Vector3().fromArray(spec.dir).normalize());
    const toward = Math.abs(axis.z) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const face = toward.addScaledVector(axis, -toward.dot(axis)).normalize();
    const side = new THREE.Vector3().crossVectors(face, axis);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(face, axis, side));
    mesh.position.fromArray(spec.at);
    return mesh;
  }

  // Adds the block, group and device markings to stage.sections.marks and the sleeves to
  // stage.wireMarks inside the wire section, so they hide with the wires; each sleeve names its
  // stub (userData.stub).
  function populate(stage, model) {
    layout(model).forEach((spec) => stage.sections.marks.add(makeFlat(spec)));
    const sleeves = new THREE.Group();
    stage.sections.wires.add(sleeves);
    stage.wireMarks = sleeves;
    const W = Wiring.cabinet3dWires;
    (stage.wireStubs || []).forEach((mesh) => {
      const meta = mesh.userData.meta;
      const spec = sleeveMark(model, meta, W ? W.stubRadius(meta) : 1);
      if (!spec) return;
      const sleeve = makeSleeve(spec);
      sleeve.userData.stub = mesh;
      sleeves.add(sleeve);
    });
  }

  return { layout, populate, labelOf, blockNumber, sleeveMark };
})();
