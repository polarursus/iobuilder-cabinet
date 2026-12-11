window.Wiring = window.Wiring || {};

// Section plane of the 3D view, the toolbar group [data-cut-group]: Section cuts the scene with a
// plane across one axis of the view (Front: parallel to the front, moved along the depth; Side:
// across the width; Plan: horizontal, moved up and down, seen from above). The slider or the
// round grip drawn on the plane moves it; Flip keeps the other side; an axis button turns the
// view to face the cut. A site assembly may give the first plane (model.site.section, normal
// towards the kept side); the readout then gives the plane in the assembly frame. While the cut
// is on, every surface but the printed faces of the markings draws both sides, pointing ignores what was cut away (stage.cutPlane), and
// the cut face of every closed opaque part is filled in that part's colour (section caps), so
// the walls, linings and decks read as solid bands where the plane opens them.
Wiring.cabinet3dCut = (function () {
  'use strict';

  const KEYS = ['x', 'y', 'z'];
  const LETTERS = ['X', 'Y', 'Z'];

  function unit(axis, sign) {
    const v = new THREE.Vector3();
    v.setComponent(axis, sign);
    return v;
  }

  function attach(stage, root, model) {
    const box = root.querySelector('[data-cut-group]');
    if (!box) return null;
    const toggle = box.querySelector('[data-cut="toggle"]');
    const range = box.querySelector('[data-cut="pos"]');
    const readout = box.querySelector('.c3d-cut-at');
    const canvas = stage.renderer.domElement;
    const bounds = stage.bounds;
    const site = model.site;
    const section = site && site.section;
    const toLocal = site && site.frame ? new THREE.Matrix4().fromArray(site.frame).invert() : null;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2f78b7';

    // The site's plane gives the first axis, side and position; Plan keeps the part below.
    const firstAxis = section ? [0, 1, 2].reduce((a, k) => (Math.abs(section.normal[k]) > Math.abs(section.normal[a]) ? k : a), 0) : 2;
    const startOf = (axis) => (section && axis !== 1 ? section.point[axis] : bounds.getCenter(new THREE.Vector3()).getComponent(axis));
    const signOf = (axis) => (axis === 1 ? -1 : (section && axis === firstAxis && section.normal[axis] < 0 ? -1 : 1));
    let axis = firstAxis;
    let sign = signOf(axis);
    let pos = startOf(axis);
    let on = false;
    const plane = new THREE.Plane();

    // Plane outline, a faint fill and the grip, drawn just on the kept side so the cut leaves
    // them; the grip draws over everything.
    const helper = new THREE.Group();
    helper.visible = false;
    helper.renderOrder = 20;
    const fillMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false });
    const lineMat = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.7 });
    const gripMat = new THREE.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true, opacity: 0.9 });
    const size = bounds.getSize(new THREE.Vector3());
    const gripR = Math.max(12, size.length() * 0.012);
    const fill = new THREE.Mesh(new THREE.BufferGeometry(), fillMat);
    const line = new THREE.LineLoop(new THREE.BufferGeometry(), lineMat);
    const grip = new THREE.Mesh(new THREE.SphereGeometry(gripR, 20, 14), gripMat);
    grip.renderOrder = 21;
    helper.add(fill, line, grip);
    stage.scene.add(helper);

    // Section caps by stencil parity: for every part, behind the plane its back faces count up
    // and its front faces count down, so the count is non-zero exactly where the plane lies
    // inside the part; a quad on the plane then draws there in the part's colour and clears the
    // count. Parts are capped one colour at a time (a writer pass per part, then the colour's
    // quad, ordered by renderOrder). See-through parts, basic-material overlays, open geometry
    // (geometry.userData.open) and converted models (not known to be closed) are not capped.
    // Writers follow their part's world matrix and visibility at every frame, so the motion
    // sweep and the layer switches carry them.
    const CAP_ORDER = 1000;
    const capRoot = new THREE.Object3D();
    capRoot.userData.capRoot = true;
    let capQuad = new THREE.BufferGeometry();
    const noRaycast = () => {};
    const writerMaterial = (side, op) => new THREE.MeshBasicMaterial({
      side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op
    });
    const backWriter = writerMaterial(THREE.BackSide, THREE.IncrementWrapStencilOp);
    const frontWriter = writerMaterial(THREE.FrontSide, THREE.DecrementWrapStencilOp);
    let writers = [];

    function inModel(o) {
      for (let p = o; p; p = p.parent) if (p.userData.isModel) return true;
      return false;
    }

    function cappable(o) {
      if (!o.isMesh || o.parent === helper || o.parent === capRoot) return false;
      const m = o.material;
      if (!m || Array.isArray(m) || m.transparent || m.isMeshBasicMaterial || !m.color || m.colorWrite === false) return false;
      if (!o.geometry || o.geometry.userData.open) return false;
      return !inModel(o);
    }

    function shown(o) {
      for (let p = o; p; p = p.parent) if (!p.visible) return false;
      return true;
    }

    // Cells about 0.7 mm across on the cap of a closed-cell foam, from the world position.
    function foamCap(mat) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCapWorld;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n\tvCapWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'varying vec3 vCapWorld;',
            'float capHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }'
          ].join('\n'))
          .replace('#include <color_fragment>', [
            '#include <color_fragment>',
            '\tvec3 an = abs( normalize( cross( dFdx( vCapWorld ), dFdy( vCapWorld ) ) ) );',
            '\tvec2 p = ( an.x > 0.5 ? vCapWorld.yz : ( an.y > 0.5 ? vCapWorld.xz : vCapWorld.xy ) ) / 0.7;',
            '\tvec2 i = floor( p ); vec2 f = fract( p ); float d1 = 8.0; float d2 = 8.0;',
            '\tfor ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {',
            '\t\tvec2 g = vec2( float( x ), float( y ) );',
            '\t\tfloat d = length( g + vec2( capHash( i + g ), capHash( i + g + 17.0 ) ) - f );',
            '\t\tif ( d < d1 ) { d2 = d1; d1 = d; } else if ( d < d2 ) d2 = d;',
            '\t}',
            '\tdiffuseColor.rgb = mix( vec3( 0.04 ), vec3( 0.16 ), 1.0 - smoothstep( 0.0, 0.18, d2 - d1 ) );'
          ].join('\n'));
      };
      mat.customProgramCacheKey = () => 'cap-foam';
      // the same cells for the WebGPU renderer (cabinet3d-webgpu-marked.js)
      mat.userData.gpu = { kind: 'cap-foam' };
    }

    function clearCaps() {
      capRoot.children.slice().forEach((c) => {
        capRoot.remove(c);
        if (c.userData.capQuad) c.material.dispose();
      });
      writers = [];
    }

    function buildCaps() {
      clearCaps();
      const byColour = new Map();
      Object.values(stage.sections).forEach((section) => section.traverse((o) => {
        if (!cappable(o)) return;
        const key = o.material.color.getHex();
        if (!byColour.has(key)) byColour.set(key, []);
        byColour.get(key).push(o);
      }));
      let g = 0;
      byColour.forEach((parts, hex) => {
        const order = CAP_ORDER + 2 * g;
        parts.forEach((src) => {
          [backWriter, frontWriter].forEach((mat) => {
            const w = new THREE.Mesh(src.geometry, mat);
            w.matrixAutoUpdate = false;
            w.renderOrder = order;
            w.raycast = noRaycast;
            w.frustumCulled = false;
            w.userData.capSource = src;
            capRoot.add(w);
            writers.push(w);
          });
        });
        const colour = new THREE.Color(hex).multiplyScalar(0.82);
        const capMat = new THREE.MeshBasicMaterial({
          color: colour, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0,
          stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp,
          stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp
        });
        // a foam lining's cut shows its cells (material-details.js), so its thickness reads
        if (parts.some((src) => src.material.userData && src.material.userData.preset === 'kflex')) foamCap(capMat);
        const quad = new THREE.Mesh(capQuad, capMat);
        quad.renderOrder = order + 1;
        quad.raycast = noRaycast;
        quad.frustumCulled = false;
        quad.userData.capQuad = true;
        capRoot.add(quad);
        g++;
      });
    }

    // After the scene's world matrices are updated and before the render list is built.
    const before = stage.scene.onBeforeRender;
    stage.scene.onBeforeRender = function (...args) {
      if (typeof before === 'function') before.apply(this, args);
      if (!capRoot.parent) return;
      writers.forEach((w) => {
        const src = w.userData.capSource;
        w.visible = shown(src);
        if (w.visible) w.matrixWorld.copy(src.matrixWorld);
      });
    };

    function setSides(both) {
      stage.scene.traverse((o) => {
        if (!o.isMesh || o.parent === helper || o.parent === capRoot) return;
        [].concat(o.material).forEach((m) => {
          // a printed face reads only from the front; its back would show through the wall it is on
          if (!m || m.userData.sticker) return;
          if (m.userData.baseSide === undefined) m.userData.baseSide = m.side;
          m.side = both ? THREE.DoubleSide : m.userData.baseSide;
        });
      });
    }

    function corners() {
      const [u, v] = [0, 1, 2].filter((k) => k !== axis);
      const at = pos + sign * 0.5;
      const p = (a, b) => {
        const c = new THREE.Vector3();
        c.setComponent(axis, at);
        c.setComponent(u, a);
        c.setComponent(v, b);
        return c;
      };
      const [u0, u1] = [bounds.min.getComponent(u), bounds.max.getComponent(u)];
      const [v0, v1] = [bounds.min.getComponent(v), bounds.max.getComponent(v)];
      return { list: [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)], u, v, u0, u1, v0, v1 };
    }

    function readoutText() {
      if (!toLocal) return `${KEYS[axis]} ${Math.round(pos)} mm`;
      const p = bounds.getCenter(new THREE.Vector3());
      p.setComponent(axis, pos);
      p.applyMatrix4(toLocal);
      const n = unit(axis, 1).transformDirection(toLocal);
      const k = [0, 1, 2].reduce((a, i) => (Math.abs(n.getComponent(i)) > Math.abs(n.getComponent(a)) ? i : a), 0);
      return `${LETTERS[k]} ${Math.round(p.getComponent(k))} mm`;
    }

    // Listeners of the plane (the result slice follows it): fn({ on, axis, sign, pos }).
    const listeners = [];
    const notify = () => listeners.forEach((fn) => fn({ on, axis, sign, pos }));

    function draw() {
      plane.set(unit(axis, sign), -sign * pos);
      const c = corners();
      fill.geometry.dispose();
      fill.geometry = new THREE.BufferGeometry().setFromPoints([c.list[0], c.list[1], c.list[2], c.list[0], c.list[2], c.list[3]]);
      // The caps sit a hair inside the kept side, so the plane does not clip them.
      const capAt = c.list.map((p) => p.clone().setComponent(axis, pos + sign * 0.05));
      const quadGeometry = new THREE.BufferGeometry().setFromPoints([capAt[0], capAt[1], capAt[2], capAt[0], capAt[2], capAt[3]]);
      capRoot.children.forEach((q) => { if (q.userData.capQuad) q.geometry = quadGeometry; });
      capQuad.dispose();
      capQuad = quadGeometry;
      line.geometry.dispose();
      line.geometry = new THREE.BufferGeometry().setFromPoints(c.list);
      // Grip in the middle of the top edge; on a horizontal plane in the middle of the far edge.
      const g = new THREE.Vector3();
      const top = axis === 1 ? c.u : 1;
      const other = c.u === top ? c.v : c.u;
      g.setComponent(axis, pos + sign * gripR * 1.2);
      g.setComponent(top, bounds.max.getComponent(top));
      g.setComponent(other, (bounds.min.getComponent(other) + bounds.max.getComponent(other)) / 2);
      grip.position.copy(g);
      helper.visible = on;
      clip(on);
      stage.cutPlane = on ? plane : null;
      const lo = bounds.min.getComponent(axis);
      const hi = bounds.max.getComponent(axis);
      if (range) range.value = String(Math.round(((pos - lo) / Math.max(1, hi - lo)) * 1000));
      if (readout) readout.textContent = on ? readoutText() : '';
      if (toggle) toggle.setAttribute('aria-pressed', String(on));
      box.querySelectorAll('[data-cut-axis]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.cutAxis) === axis)));
      notify();
      stage.requestRender();
    }

    // The plane cuts the unit only: the materials of the scene sections (enclosure, parts, site
    // assembly, wires, marks, air paths) and the cap writers clip, through per-material clipping;
    // the surroundings, the sky, the weather and the overlays at the scene root are never cut.
    // stage.clipPlanes lets later materials (the hover tint) clip the same way.
    const clipList = [plane];
    stage.renderer.localClippingEnabled = true;
    function clip(enable) {
      const planes = enable ? clipList : null;
      Object.values(stage.sections).forEach((section) => section.traverse((o) => {
        [].concat(o.material || []).forEach((m) => {
          if (m && m.clippingPlanes !== planes) m.clippingPlanes = planes;
        });
      }));
      backWriter.clippingPlanes = planes;
      frontWriter.clippingPlanes = planes;
      stage.clipPlanes = planes;
    }

    function setOn(value) {
      if (value === on) return;
      on = value;
      setSides(on);
      if (on) {
        buildCaps();
        stage.scene.add(capRoot);
      } else {
        stage.scene.remove(capRoot);
        clearCaps();
      }
      draw();
    }

    function setPos(v) {
      pos = Math.min(bounds.max.getComponent(axis), Math.max(bounds.min.getComponent(axis), v));
      draw();
    }

    // The view looks into the cut: from the side that was cut away, along the plane's normal.
    function face() {
      const dir = [0, 0, 0];
      dir[axis] = -sign;
      if (axis === 1) dir[2] = 0.001;
      Wiring.cabinet3dStage.setView(stage, dir);
    }

    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cut], [data-cut-axis]');
      if (!b || b.disabled || b === range) return;
      if (b.dataset.cut === 'toggle') {
        setOn(!on);
      } else if (b.dataset.cut === 'flip') {
        sign = -sign;
        if (!on) setOn(true);
        else draw();
      } else if (b.dataset.cutAxis !== undefined) {
        const next = Number(b.dataset.cutAxis);
        if (next !== axis) {
          axis = next;
          sign = signOf(axis);
          pos = startOf(axis);
        }
        if (!on) setOn(true);
        else draw();
        face();
      }
    });
    if (range) {
      range.addEventListener('input', () => {
        const lo = bounds.min.getComponent(axis);
        const hi = bounds.max.getComponent(axis);
        if (!on) setOn(true);
        setPos(lo + (hi - lo) * Number(range.value) / 1000);
      });
    }

    // Dragging the grip moves the plane along its normal: the pointer is followed on a plane
    // through the grip that holds the normal and faces the camera. The press is kept from the
    // orbit controls and the picking.
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let drag = null;
    function cast(e) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, stage.camera);
      return ray;
    }
    const onGrip = (e) => on && cast(e).intersectObject(grip, false).length > 0;
    stage.host.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !onGrip(e)) return;
      const n = unit(axis, 1);
      const look = stage.camera.getWorldDirection(new THREE.Vector3());
      const across = look.clone().addScaledVector(n, -look.dot(n));
      if (across.lengthSq() < 1e-6) return;
      const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(across.normalize(), grip.position);
      const hit = new THREE.Vector3();
      if (!ray.ray.intersectPlane(dragPlane, hit)) return;
      e.stopPropagation();
      e.preventDefault();
      drag = { plane: dragPlane, start: hit.getComponent(axis), from: pos };
      stage.controls.enabled = false;
      canvas.style.cursor = 'grabbing';
    }, true);
    window.addEventListener('pointermove', (e) => {
      if (!drag) {
        if (on && e.target === canvas) canvas.style.cursor = onGrip(e) ? 'grab' : '';
        return;
      }
      const hit = new THREE.Vector3();
      if (cast(e).ray.intersectPlane(drag.plane, hit)) setPos(drag.from + hit.getComponent(axis) - drag.start);
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      stage.controls.enabled = true;
      canvas.style.cursor = '';
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);

    draw();
    // Models that load later take both sides too, and the caps are gathered again.
    return {
      refresh: () => {
        if (!on) return;
        setSides(true);
        clip(true);
        buildCaps();
        stage.requestRender();
      },
      // Materials swapped in since (models, hover tint): they clip too.
      clip: () => { if (on) clip(true); },
      // The plane's handle and the caps (left out of a path-traced photo).
      objects: () => [helper, capRoot],
      isOn: () => on,
      // The bounds changed (parts moved apart): the plane, its caps quad and the slider follow.
      redraw: () => {
        pos = Math.min(bounds.max.getComponent(axis), Math.max(bounds.min.getComponent(axis), pos));
        draw();
      },
      state: () => ({ on, axis, sign, pos }),
      onChange: (fn) => { listeners.push(fn); }
    };
  }

  return { attach };
})();
