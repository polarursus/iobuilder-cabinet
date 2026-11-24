window.Wiring = window.Wiring || {};

// The multimeter of the continuity test in the 3D view (cabinet3d-measure.js): a handheld meter
// set to continuity, standing in front of the measured points and turned to the screen, with a
// red and a black probe whose tips touch the two points and whose leads hang down to its COM
// and V-ohm jacks. The display shows what a good result reads: a beep near 0 Ω on a conductor,
// OL across a gap that must not conduct. The probes and leads draw over everything, so a tip
// on a clamp deep inside a block stays in sight. Sizes in millimetres.
Wiring.cabinet3dMeter = (function () {
  'use strict';

  const BODY = { w: 76, h: 150, d: 32 };
  const FACE = { w: 66, h: 138 };
  // Face texture in pixels; one pixel is FACE.w / TEX.w millimetres.
  const TEX = { w: 330, h: 690 };
  const JACKS = { a: [70, 625], com: [165, 625], v: [260, 625] };
  const DIAL = { at: [165, 420], r: 104, knob: 17 };
  const PROBE_LEN = 96;
  const LEAD_RADIUS = 1.4;
  const ON_TOP = 20;
  const COLOURS = { body: '#f0b416', bumper: '#cf9208', face: '#262a31', red: '#c62828', black: '#202327', metal: '#c9ced6', knob: '#30353d' };

  const v3 = (a) => new THREE.Vector3().fromArray(a);
  const toLocal = (px) => [(px[0] / TEX.w - 0.5) * FACE.w, (0.5 - px[1] / TEX.h) * FACE.h, BODY.d / 2 + 0.8];

  function onTop(mat) {
    mat.depthTest = false;
    mat.transparent = true;
    return mat;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Speaker with sound waves: the continuity beep.
  function beepIcon(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.25);
    ctx.lineTo(x + s * 0.3, y - s * 0.25);
    ctx.lineTo(x + s * 0.65, y - s * 0.6);
    ctx.lineTo(x + s * 0.65, y + s * 0.6);
    ctx.lineTo(x + s * 0.3, y + s * 0.25);
    ctx.lineTo(x, y + s * 0.25);
    ctx.closePath();
    ctx.fill();
    [0.9, 1.25, 1.6].forEach((r) => {
      ctx.beginPath();
      ctx.arc(x + s * 0.45, y, s * r * 0.55, -0.7, 0.7);
      ctx.stroke();
    });
  }

  function drawDial(ctx) {
    const [cx, cy] = DIAL.at;
    ctx.strokeStyle = '#59606b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, DIAL.r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#d7dbe0';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const marks = [['OFF', -150], ['V~', -110], ['V=', -70], ['Ω', -30], ['', 10], ['mA', 50], ['A', 90]];
    marks.forEach(([text, deg]) => {
      const a = THREE.MathUtils.degToRad(deg - 90);
      const x = cx + Math.cos(a) * DIAL.r * 0.86;
      const y = cy + Math.sin(a) * DIAL.r * 0.86;
      if (text) ctx.fillText(text, x, y);
      else {
        ctx.strokeStyle = '#d7dbe0';
        ctx.lineWidth = 2.5;
        beepIcon(ctx, x - 12, y, 22);
      }
    });
  }

  function drawJacks(ctx) {
    ctx.font = '600 20px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    [['a', 'A', '#c62828'], ['com', 'COM', '#9aa1ab'], ['v', 'VΩ', '#c62828']].forEach(([key, text, ring]) => {
      const [x, y] = JACKS[key];
      ctx.fillStyle = '#d7dbe0';
      ctx.fillText(text, x, y - 38);
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d0f12';
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // The face: display with the expected reading, the range dial and the jacks.
  function drawFace(canvas, reading) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, TEX.w, TEX.h);
    ctx.fillStyle = COLOURS.face;
    roundRect(ctx, 0, 0, TEX.w, TEX.h, 26);
    ctx.fill();
    ctx.fillStyle = '#b9c7a6';
    roundRect(ctx, 24, 30, TEX.w - 48, 190, 10);
    ctx.fill();
    ctx.fillStyle = '#1e2619';
    ctx.strokeStyle = '#1e2619';
    ctx.lineWidth = 3;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'right';
    ctx.font = '600 92px "IBM Plex Mono", monospace';
    ctx.fillText(reading.value, TEX.w - 78, 168);
    ctx.font = '600 40px "IBM Plex Mono", monospace';
    ctx.fillText(reading.unit, TEX.w - 36, 168);
    ctx.textAlign = 'left';
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillText('AUTO', 42, 64);
    if (reading.beep) beepIcon(ctx, 44, 196, 26);
    drawDial(ctx);
    drawJacks(ctx);
  }

  function knob(materials) {
    const g = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(DIAL.knob, DIAL.knob + 1.5, 7, 32), materials.knob);
    cap.rotation.x = Math.PI / 2;
    g.add(cap);
    const pointer = new THREE.Mesh(new THREE.BoxGeometry(3, DIAL.knob * 1.6, 2), materials.metal);
    pointer.position.set(0, DIAL.knob * 0.5, 3.6);
    g.add(pointer);
    const [x, y] = toLocal(DIAL.at);
    g.position.set(x, y, BODY.d / 2 + 3.5);
    // The pointer stands on the continuity range of the dial (10 degrees clockwise from the top).
    g.rotation.z = -THREE.MathUtils.degToRad(10);
    return g;
  }

  function body(materials, faceMaterial) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(BODY.w, BODY.h, BODY.d), materials.body));
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(BODY.w + 4, BODY.h + 4, BODY.d - 10), materials.bumper);
    g.add(bumper);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(FACE.w, FACE.h), faceMaterial);
    face.position.z = BODY.d / 2 + 0.6;
    g.add(face);
    g.add(knob(materials));
    return g;
  }

  // A probe from its tip at the origin along +y: metal tip, collar, finger guard, grip, boot.
  function probe(colour, materials) {
    const g = new THREE.Group();
    const grip = onTop(new THREE.MeshLambertMaterial({ color: colour }));
    // [radius on the tip side, radius on the back side, length, centre along the probe]
    const parts = [
      [0.45, 1.0, 10, 5, materials.metalTop],
      [1.6, 1.6, 4, 12, grip],
      [4.6, 4.6, 2.5, 24, grip],
      [3.0, 3.4, 56, 54, grip],
      [3.0, 2.0, 14, 89, grip]
    ];
    parts.forEach(([tipR, backR, h, y, mat]) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(backR, tipR, h, 16), mat);
      m.position.y = y;
      m.renderOrder = ON_TOP;
      g.add(m);
    });
    return g;
  }

  function label(cls) {
    const el = document.createElement('div');
    el.className = `lbl lbl-probe ${cls}`;
    const span = document.createElement('span');
    el.appendChild(span);
    const obj = new THREE.CSS2DObject(el);
    obj.visible = false;
    return { obj, span };
  }

  // Returns { show(spec), hide(), box(), group }. spec: { red, black, reading, frame, camera }:
  // red and black as { at: [x, y, z], dir: [x, y, z], text }, reading 'beep' or 'open'.
  function create(stage) {
    const materials = {
      body: new THREE.MeshLambertMaterial({ color: COLOURS.body }),
      bumper: new THREE.MeshLambertMaterial({ color: COLOURS.bumper }),
      knob: new THREE.MeshLambertMaterial({ color: COLOURS.knob }),
      metal: new THREE.MeshLambertMaterial({ color: COLOURS.metal }),
      metalTop: onTop(new THREE.MeshLambertMaterial({ color: COLOURS.metal, emissive: 0x333333 }))
    };
    const canvas = document.createElement('canvas');
    canvas.width = TEX.w;
    canvas.height = TEX.h;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const faceMaterial = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });

    const group = new THREE.Group();
    group.visible = false;
    group.userData.meter = true;
    stage.scene.add(group);
    const meter = body(materials, faceMaterial);
    group.add(meter);
    const probes = { red: probe(COLOURS.red, materials), black: probe(COLOURS.black, materials) };
    const leadMaterials = {
      red: onTop(new THREE.MeshLambertMaterial({ color: COLOURS.red })),
      black: onTop(new THREE.MeshLambertMaterial({ color: COLOURS.black }))
    };
    const leads = { red: null, black: null };
    const labels = { red: label('lbl-probe-red'), black: label('lbl-probe-black') };
    Object.values(probes).forEach((p) => group.add(p));
    Object.values(labels).forEach((l) => group.add(l.obj));
    let lastReading = '';

    function setReading(kind) {
      if (kind === lastReading) return;
      lastReading = kind;
      drawFace(canvas, kind === 'beep' ? { value: '0.1', unit: 'Ω', beep: true } : { value: 'OL', unit: 'Ω', beep: false });
      texture.needsUpdate = true;
    }

    // In front of the points, below them and off to the side with more room, turned to the
    // screen with a slight twist so it reads as a solid.
    function placeMeter(a, b, spec) {
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const side = mid.x > spec.frame.W / 2 ? -1 : 1;
      meter.position.set(mid.x + side * 120, Math.min(a.y, b.y) - 105, Math.max(a.z, b.z) + 150);
      meter.quaternion.copy(spec.camera.quaternion);
      meter.rotateY(side * 0.32);
      meter.rotateX(-0.12);
      meter.updateMatrixWorld(true);
    }

    function jackPoint(key) {
      const [x, y, z] = toLocal(JACKS[key]);
      return meter.localToWorld(new THREE.Vector3(x, y, z));
    }

    function setLead(key, from, dir, to) {
      if (leads[key]) {
        group.remove(leads[key]);
        leads[key].geometry.dispose();
      }
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(meter.quaternion);
      const span = from.distanceTo(to);
      const sag = from.clone().lerp(to, 0.55).add(new THREE.Vector3(0, -30 - span * 0.25, 0));
      const curve = new THREE.CatmullRomCurve3([
        from, from.clone().addScaledVector(dir, 18), sag, to.clone().addScaledVector(normal, 16).add(new THREE.Vector3(0, -12, 0)), to
      ], false, 'centripetal');
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, LEAD_RADIUS, 8, false), leadMaterials[key]);
      mesh.renderOrder = ON_TOP;
      leads[key] = mesh;
      group.add(mesh);
    }

    function setProbe(key, spec) {
      const tip = v3(spec.at);
      const out = v3(spec.dir || [0, 0, 1]).normalize();
      const toMeter = meter.position.clone().sub(tip).normalize();
      const dir = out.multiplyScalar(0.7).add(toMeter.multiplyScalar(0.6)).normalize();
      const p = probes[key];
      p.position.copy(tip);
      p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const back = tip.clone().addScaledVector(dir, PROBE_LEN);
      setLead(key, back, dir, jackPoint(key === 'red' ? 'v' : 'com'));
      const l = labels[key];
      l.span.textContent = spec.text;
      l.obj.position.copy(back.addScaledVector(dir, 8));
      l.obj.visible = true;
    }

    function show(spec) {
      setReading(spec.reading);
      placeMeter(v3(spec.red.at), v3(spec.black.at), spec);
      setProbe('red', spec.red);
      setProbe('black', spec.black);
      group.visible = true;
      stage.requestRender();
    }

    function hide() {
      group.visible = false;
      Object.values(labels).forEach((l) => { l.obj.visible = false; });
      stage.requestRender();
    }

    // World box of the meter, its probes and their tips, for framing the view.
    function box() {
      group.updateMatrixWorld(true);
      return new THREE.Box3().setFromObject(group);
    }

    return { show, hide, box, group };
  }

  return { create };
})();
