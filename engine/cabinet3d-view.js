window.Wiring = window.Wiring || {};

// 3D cabinet section: builds the scene from cabinet.js (cabinet3d.js layout), binds the view,
// display and show/hide buttons, the component list and the detail card. init(container) runs
// once, on the first visit of the section, after three.js has loaded; every element is looked
// up inside container.
Wiring.cabinet3dView = (function () {
  'use strict';

  const C3 = () => Wiring.cabinet3d;
  const ST = () => Wiring.cabinet3dStage;

  // Render on (either renderer) draws the enclosure door solid; switching Render on shows the door
  // closed (stage.setToggles), the toggles still open or hide it.
  function rendering(stage) {
    const r = (stage.webgpu && stage.webgpu.render) || stage.rendered;
    return !!(r && r.isOn && r.isOn());
  }

  function applyVisibility(stage, state) {
    if (stage.site) stage.site.apply(state);
    if (stage.fans) stage.fans.apply(state);
    stage.sections.shell.visible = state.shell;
    stage.sections.door.visible = state.door;
    if (C3() && C3().shellLook) C3().shellLook(stage, state.solid, state.solid || rendering(stage));
    stage.sections.wires.visible = state.wires;
    if (stage.sections.marks) stage.sections.marks.visible = state.marks;
    if (stage.wireMarks) stage.wireMarks.visible = state.marks;
    if (stage.wiresOnTop !== state.ontop) {
      stage.wiresOnTop = state.ontop;
      applyWireLayer(stage);
    }
    // CSS2DRenderer ignores the visibility of parents, so labels follow their section and
    // their stub here.
    stage.labels.forEach((label) => {
      const stub = label.userData.stub;
      label.visible = state.labels && stage.sections[label.userData.section].visible && (!stub || stub.visible);
    });
    if (stage.explode) stage.explode.apply(state);
    if (stage.cut && stage.cut.clip) stage.cut.clip();
    stage.requestRender();
  }

  // Wires on top: the markings, the wires and their sleeves draw in that order after
  // everything else and without the depth test, so whole runs show through ducts and devices
  // and no marking covers a wire. The drawn runs of pointed and kept conductors (groups with
  // userData.selection) always draw last that way, over everything. The shared hover tint is
  // left alone.
  const LAYERS = [['marks', 10], ['wires', 11], ['wireMarks', 12]];
  const SELECTION_LAYER = 13;

  function lift(root, order, on) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.renderOrder = on ? order : 0;
      [].concat(o.material).forEach((m) => {
        if (!m || m.userData.hoverTint) return;
        if (m.userData.baseTransparent === undefined) m.userData.baseTransparent = m.transparent;
        if (m.depthTest === !on && m.transparent === (on || m.userData.baseTransparent)) return;
        m.depthTest = !on;
        m.transparent = on || m.userData.baseTransparent;
        m.needsUpdate = true;
      });
    });
  }

  function applyWireLayer(stage) {
    const on = !!stage.wiresOnTop;
    LAYERS.forEach(([name, order]) => {
      const root = name === 'wireMarks' ? stage.wireMarks : stage.sections[name];
      if (root) lift(root, order, on);
    });
    stage.sections.wires.children.forEach((g) => {
      if (g.userData.selection) lift(g, SELECTION_LAYER, true);
    });
    stage.requestRender();
  }

  // Cabling filter: 'internal' keeps the conductors with both ends on the mounting plate,
  // 'external' those that leave it, 'all' every one (meta.internal, cabinet3d-wires.js). While
  // the wire finder holds a search (stage.wireFind, cabinet3d-find.js) only its stubs show.
  // Stubs, sleeves and stub labels hide together; a hidden stub cannot be picked.
  function applyScope(stage, scope) {
    const found = stage.wireFind;
    (stage.wireStubs || []).forEach((m) => {
      m.visible = found ? found.has(m) : scope === 'all' || !!m.userData.meta.internal === (scope === 'internal');
    });
    if (stage.wireMarks) {
      stage.wireMarks.children.forEach((s) => {
        if (s.userData.stub) s.visible = s.userData.stub.visible;
      });
    }
    if (stage.onScopeChange) stage.onScopeChange();
  }

  function applyTheme(stage) {
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--scene-bg').trim();
    if (Wiring.studioRoom) Wiring.studioRoom.clearColour(stage.renderer, bg || '#f4f6f8');
    else stage.renderer.setClearColor(bg || '#f4f6f8');
    stage.requestRender();
  }

  // Returns { state, set(key, value), refresh() } for toggles switched and the wire visibility
  // applied again from elsewhere. Picking a cabling filter ends a wire search.
  function bindToolbar(stage, root, onView) {
    const state = { labels: Wiring.settings.get('view3d.labels', true), door: true, shell: true, solid: false, wires: true, marks: true, ontop: false, scope: 'all', air: false, motion: false, dooropen: false };
    // Toggles added at run time (the layers of a site assembly) bring their default in data-on.
    root.querySelectorAll('[data-toggle]').forEach((btn) => {
      if (!(btn.dataset.toggle in state)) state[btn.dataset.toggle] = btn.dataset.on === 'true';
    });
    root.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => onView(btn.dataset.view));
    });
    // for modules that change what a toggle does (the arrival takes over Motion)
    stage.viewState = state;
    stage.reapply = () => applyVisibility(stage, state);
    // sets several toggles at once (Render on: the door shown and closed)
    stage.setToggles = (values) => {
      Object.entries(values).forEach(([key, value]) => {
        state[key] = value;
        const btn = root.querySelector(`[data-toggle="${key}"]`);
        if (btn) btn.setAttribute('aria-pressed', String(value));
      });
      applyVisibility(stage, state);
    };
    root.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(state[btn.dataset.toggle]));
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle;
        state[key] = !state[key];
        btn.setAttribute('aria-pressed', String(state[key]));
        applyVisibility(stage, state);
      });
    });
    const scopes = root.querySelectorAll('[data-scope]');
    const markScope = () => scopes.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.scope === state.scope)));
    scopes.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.scope = btn.dataset.scope;
        markScope();
        if (stage.clearWireFind) stage.clearWireFind();
        applyScope(stage, state.scope);
        applyVisibility(stage, state);
      });
    });
    markScope();
    applyVisibility(stage, state);
    return {
      state,
      set: (key, value) => {
        state[key] = value;
        const btn = root.querySelector(`[data-toggle="${key}"]`);
        if (btn) btn.setAttribute('aria-pressed', String(value));
        applyVisibility(stage, state);
      },
      refresh: () => {
        applyScope(stage, state.scope);
        applyVisibility(stage, state);
      }
    };
  }

  // Lengths of the lists (model.js links) on the wire stubs; a core of a bundle cable takes the
  // length of its cable.
  function applyLengths(stage, links) {
    const byId = new Map((links || []).map((l) => [l.id, l]));
    (stage.wireStubs || []).forEach((m) => {
      const meta = m.userData.meta;
      const link = byId.get(meta.id) || (meta.type === 'bundle core' ? byId.get(meta.cableId) : null);
      if (!link) return;
      meta.length = link.length;
      meta.lengthSource = link.status || '';
      meta.routeLength = link.routeLength ?? null;
      meta.bridge = !!link.bridge;
    });
  }

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function keptHtml(w) {
    return `<li><span class="c3d-chip" style="background:${esc(w.colour)}"></span>`
      + `<span class="c3d-kept-text"><b>${esc(w.tag)}</b> ${esc(w.from)} - ${esc(w.to)}</span>`
      + `<span class="c3d-kept-len">${w.length === null ? '' : `${esc(w.length)} m`}</span>`
      + `<button type="button" data-release="${esc(w.id)}" aria-label="Drop wire ${esc(w.tag)}" title="Drop this wire">\u00d7</button></li>`;
  }

  // Kept wires: the Clear button with their count and the list beside the view with their ends
  // and lengths, as the view itself carries no labels for them. While any wire is kept the
  // component labels are switched off, so they do not cover the drawn runs, and switched back
  // on when the last one goes if they were on before.
  function bindSelection(stage, root, paths, hover, toggles) {
    const btn = root.querySelector('[data-action="clear-wires"]');
    const box = root.querySelector('.c3d-kept');
    const list = box && box.querySelector('ol');
    let labelsBefore = null;
    const update = (items) => {
      const n = items.length;
      if (btn) {
        btn.disabled = !n;
        btn.textContent = n ? `Clear (${n})` : 'Clear';
      }
      if (list) {
        list.innerHTML = items.map(keptHtml).join('');
        box.hidden = !n;
      }
      if (n && labelsBefore === null) {
        labelsBefore = toggles.state.labels;
        if (labelsBefore) toggles.set('labels', false);
      } else if (!n && labelsBefore !== null) {
        if (labelsBefore && !toggles.state.labels) toggles.set('labels', true);
        labelsBefore = null;
      }
    };
    stage.onKeptChange = update;
    update([]);
    if (btn) {
      btn.addEventListener('click', () => {
        if (stage.clearWireFind) stage.clearWireFind();
        if (paths) paths.clearKept();
        hover.pin(null);
      });
    }
    if (list) {
      list.addEventListener('click', (e) => {
        const drop = e.target.closest('[data-release]');
        if (!drop || !paths) return;
        const id = drop.dataset.release;
        const pinned = hover.pinned();
        paths.release(id);
        if (pinned && pinned.meta && pinned.meta.kind === 'wire' && String(pinned.meta.id) === id) hover.pin(null);
      });
    }
  }

  function fillHeader(root, cab, model) {
    const e = cab.enclosure;
    const fills = C3().GROUP_FILL;
    root.querySelector('.c3d-enclosure').textContent = `Enclosure ${e.h} \u00d7 ${e.w} \u00d7 ${e.d} mm (H \u00d7 W \u00d7 D) \u00b7 plate ${cab.plate.w} \u00d7 ${cab.plate.h} mm`;
    const used = Object.keys(fills).filter((g) => model.items.some((i) => i.group === g));
    root.querySelector('.c3d-legend').innerHTML = used
      .map((g) => `<li><span class="c3d-chip" style="background:${fills[g]}"></span>${g}</li>`)
      .join('');
  }

  function showError(host, message) {
    host.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'c3d-error';
    p.textContent = message;
    host.appendChild(p);
  }

  function watchSize(stage, onSize) {
    if (typeof window.ResizeObserver === 'function') new ResizeObserver(onSize).observe(stage.host);
    else window.addEventListener('resize', onSize);
  }

  function watchTheme(stage) {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(stage);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  // Returns { show, hide, snapshot, clearSnapshot, findWire(text), setLengths(links),
  // refreshMeasure(), stage } or null when the view cannot run. ctx.meter: { get, save } of the
  // saved multimeter results (cabinet3d-measure.js).
  function init(container, ctx) {
    const host = container.querySelector('.c3d-view');
    if (!window.THREE || !THREE.OrbitControls || !THREE.CSS2DRenderer) {
      showError(host, 'three.js did not load; expected in vendor/three-0.187.0/.');
      return null;
    }
    const cab = Wiring.cabinet;
    const model = C3().layout(cab, Wiring.cabinetCalc.compute(cab), Wiring.data.devices);
    fillHeader(container, cab, model);
    // Without conductor routes (placement layout) the wire tools have nothing to show.
    const routed = Wiring.settings.hasRoutes();
    if (!routed) container.querySelectorAll('[data-needs="routes"]').forEach((el) => { el.hidden = true; });
    let stage;
    try {
      stage = ST().create(host);
    } catch (err) {
      showError(host, `WebGL is not available in this browser: ${err.message}`);
      return null;
    }
    stage.root = container;
    stage.applyWireLayer = () => applyWireLayer(stage);
    C3().populate(stage, model);
    if (Wiring.cabinet3dFans) stage.fans = Wiring.cabinet3dFans.attach(stage, container);
    if (Wiring.cabinet3dSite) stage.site = Wiring.cabinet3dSite.attach(stage, container, model, cab);
    if (Wiring.cabinet3dCut) stage.cut = Wiring.cabinet3dCut.attach(stage, container, model);
    if (Wiring.cabinet3dExplode) stage.explode = Wiring.cabinet3dExplode.attach(stage, container, model);
    if (Wiring.cabinet3dSim) stage.sim = Wiring.cabinet3dSim.attach(stage, container, model);
    if (Wiring.cabinet3dLight) stage.light = Wiring.cabinet3dLight.attach(stage, container, model);
    if (Wiring.cabinet3dRender) stage.rendered = Wiring.cabinet3dRender.attach(stage, container, model);
    if (Wiring.cabinet3dEnvPanel) stage.envPanel = Wiring.cabinet3dEnvPanel.attach(stage, container, model);
    if (Wiring.cabinet3dWebgpu) stage.webgpu = Wiring.cabinet3dWebgpu.attach(stage, container, model);
    if (Wiring.cabinet3dPanel) stage.panel = Wiring.cabinet3dPanel.attach(container);
    // on narrow screens the view's height follows what stands above it (before the first frame,
    // whose fit takes the view's aspect)
    if (Wiring.cabinet3dFill) stage.fill = Wiring.cabinet3dFill.attach(container);
    if (Wiring.cabinet3dFullscreen) stage.fullscreen = Wiring.cabinet3dFullscreen.attach(container, stage.panel);
    // The first view is framed once the host has a size; the camera aspect enters the fit.
    // stage.initialView: a preset asked for before that (the flow result opens on its plane).
    let framed = false;
    const frame = () => {
      if (framed || !ST().resize(stage)) return;
      framed = true;
      ST().setView(stage, stage.initialView || 'iso');
    };
    const toggles = bindToolbar(stage, container, (name) => {
      frame();
      ST().setView(stage, name);
    });
    let hover = null;
    let finder = null;
    let paths = null;
    if (Wiring.cabinet3dHover) {
      let list = null;
      paths = Wiring.cabinet3dPaths && Wiring.cabinet3dRoute && stage.wireStubs ? Wiring.cabinet3dPaths.attach(stage, model) : null;
      hover = Wiring.cabinet3dHover.attach(stage, {
        onHighlight: (target) => {
          if (list) list.onHighlight(target);
          if (paths) paths.show(target);
        },
        onPin: (target) => { if (list && list.onPinned) list.onPinned(target); },
        // kept by a click, tapped or chosen in the list (null: released)
        onSelect: (target) => { if (stage.hide) stage.hide.select(target); },
        onWireClick: (target) => (paths ? paths.toggle(target) : false),
        onPartClick: (target) => (stage.hide ? stage.hide.click(target) : false),
        onClearAll: () => {
          if (stage.clearWireFind) stage.clearWireFind();
          if (paths) paths.clearKept();
        }
      });
      bindSelection(stage, container, paths, hover, toggles);
      const findBox = container.querySelector('.c3d-find');
      if (paths && Wiring.cabinet3dFind && findBox) {
        finder = Wiring.cabinet3dFind.attach(stage, paths, { input: findBox.querySelector('input'), status: findBox.querySelector('.c3d-find-status') }, toggles);
        stage.clearWireFind = finder.clear;
      } else if (findBox) {
        findBox.hidden = true;
      }
      if (Wiring.cabinet3dList) {
        const q = (sel) => container.querySelector(sel);
        list = Wiring.cabinet3dList.attach(stage, hover, { list: q('.c3d-parts-list'), search: q('#c3d-parts-search'), count: q('.c3d-parts-count'), empty: q('.c3d-parts-empty') });
        if (Wiring.cabinet3dHide) {
          const project = Wiring.projectLoader && Wiring.projectLoader.entry ? Wiring.projectLoader.entry.id : 'default';
          stage.hide = Wiring.cabinet3dHide.attach(stage, container, {
            list,
            project,
            release: () => {
              hover.pin(null);
              list.onPinned(null);
            }
          });
        }
      }
    }
    if (Wiring.cabinet3dFly) stage.fly = Wiring.cabinet3dFly.attach(stage, container, { panel: stage.panel, onMove: () => { if (hover) hover.clear(); } });
    const measure = routed && Wiring.cabinet3dMeasure && Wiring.cabinet3dMeter && Wiring.meterPlan
      ? Wiring.cabinet3dMeasure.attach(stage, { root: container, paths, toggles, frame: model.frame, store: ctx && ctx.meter })
      : null;
    if (!measure) {
      const btn = container.querySelector('[data-measure]');
      if (btn) btn.hidden = true;
    }
    // Double click on a device that has a board (registry boards) opens the board view.
    if (Wiring.sectionBoard && hover) {
      host.addEventListener('dblclick', () => {
        const t = hover.pinned();
        const board = t && t.meta && Wiring.sectionBoard.boardOf(t.meta.ref);
        if (board) Wiring.shell.go('board');
      });
    }
    if (Wiring.cabinet3dStep) {
      Wiring.cabinet3dStep.attach(stage, {
        root: container,
        onChange: () => {
          if (hover) hover.refresh();
          if (stage.site) stage.site.apply(toggles.state);
          if (stage.cut) stage.cut.refresh();
        }
      });
    }
    if (Wiring.cfdOverlay && routed) Wiring.cfdOverlay.bind(stage, container);
    applyTheme(stage);
    frame();
    watchSize(stage, () => {
      if (stage.paused) return;
      if (framed) ST().resize(stage);
      else frame();
    });
    watchTheme(stage);

    let shot = null;
    return {
      stage,
      show: () => {
        if (stage.fill) stage.fill.refresh();
        ST().setPaused(stage, false);
        frame();
      },
      hide: () => {
        if (stage.fullscreen) stage.fullscreen.exit();
        ST().setPaused(stage, true);
      },
      findWire: (text) => {
        if (measure) measure.setActive(false);
        if (finder) finder.set(text);
      },
      refreshMeasure: () => { if (measure) measure.refresh(); },
      setLengths: (links) => {
        applyLengths(stage, links);
        if (paths) paths.relist();
      },
      // A WebGL canvas may print empty; a picture of the last frame is printed instead.
      snapshot: () => {
        if (stage.paused) return;
        ST().render(stage);
        shot = shot || document.createElement('img');
        shot.className = 'c3d-print-shot';
        shot.alt = 'Cabinet 3D view';
        try {
          shot.src = stage.renderer.domElement.toDataURL('image/png');
          host.appendChild(shot);
        } catch (err) {
          shot = null;
        }
      },
      clearSnapshot: () => {
        if (shot && shot.parentNode) shot.parentNode.removeChild(shot);
      }
    };
  }

  return { init };
})();
