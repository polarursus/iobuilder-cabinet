window.Wiring = window.Wiring || {};

// Boards section: the printed circuit boards of the project (registry "boards"), each from the
// files tools/pcb-view-export.py writes into its view folder: layer view with the BOM beside it,
// the connectors and functions, the 3D board and the schematic pages. Built on the first visit; a board whose files are
// missing shows how to generate them.
Wiring.sectionBoard = (function () {
  'use strict';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const boards = () => ((Wiring.projectLoader && Wiring.projectLoader.entry.boards) || []);

  let root = null;
  let current = null;
  let built = null;
  let tab = 'layers';

  const q = (sel) => root.querySelector(sel);
  const status = (text) => { q('.bv-status').textContent = text; };

  function setTab(name) {
    tab = name;
    root.querySelectorAll('[data-bv-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bvTab === name)));
    root.querySelectorAll('[data-bv-pane]').forEach((p) => { p.hidden = p.dataset.bvPane !== name || !built; });
    if (built && name === '3d' && !built.three && built.manifest.glb) {
      // The manifest's export time names the file version: .glb files are not marked no-cache
      // by the server, so a browser would otherwise keep showing an earlier export.
      const url = `${built.base}/${built.manifest.glb}?v=${encodeURIComponent(built.manifest.generated || '')}`;
      const attachments = built.board.attachments || [];
      const tools = q('.bv-3d-tools');
      tools.innerHTML = attachments.map((a) => `<button type="button" data-bv-attach="${esc(a.id)}" aria-pressed="${a.on === false ? 'false' : 'true'}">${esc(a.title || a.id)}</button>`).join('');
      tools.hidden = !attachments.length;
      Wiring.section3d.loadThree().then(() => {
        built.three = Wiring.board3d.create(q('.bv-3d'), url, status, { outline: built.manifest.outline, attachments });
      }, (err) => status(`three.js did not load: ${err.message}`));
    }
    if (built && name === 'schematic' && !built.sch) {
      built.sch = true;
      q('.bv-sch').innerHTML = built.manifest.schematic.map((p) => `<figure class="bv-sheet">
          <figcaption><a href="${esc(`${built.base}/${encodeURI(p.file)}`)}" target="_blank" rel="noopener">${esc(p.title)}</a></figcaption>
          <img src="${esc(`${built.base}/${encodeURI(p.file)}`)}" alt="Schematic page ${esc(p.title)}" loading="lazy">
        </figure>`).join('') || '<p>No schematic pages were exported.</p>';
    }
  }

  function meta(m) {
    const d = m.drc || {};
    const drc = d.violations === undefined ? 'DRC not run' : `DRC ${d.violations} violations, ${d.unconnected} unconnected`;
    const size = m.size ? `${m.size.w} x ${m.size.h} mm` : '';
    return [m.title, m.revision && `rev ${m.revision}`, size, `${m.counts.footprints} footprints`, drc, `exported ${m.generated}`].filter(Boolean).join(' \u00b7 ');
  }

  function showEmpty(board, why) {
    const box = q('.bv-empty');
    box.hidden = false;
    box.innerHTML = `<p><strong>Not generated yet</strong> (${esc(why)}). Generate the board view with</p>
      <pre>python3 tools/pcb-view-export.py --project ${esc(Wiring.projectLoader.id)} --board ${esc(board.id)}</pre>
      <p>It reads ${esc(board.kicad)} (read only) and writes ${esc(board.view)}/.</p>`;
    root.querySelectorAll('[data-bv-pane]').forEach((p) => { p.hidden = true; });
    q('.bv-meta').textContent = board.title || board.id;
  }

  async function load(board) {
    current = board;
    built = null;
    q('.bv-empty').hidden = true;
    status('Loading the board');
    const base = board.view;
    try {
      const res = await fetch(`${base}/manifest.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`no manifest (${res.status})`);
      const manifest = await res.json();
      const [bom, positions, connectors] = await Promise.all([
        fetch(`${base}/${manifest.bom}`).then((r) => (r.ok ? r.json() : [])),
        fetch(`${base}/${manifest.positions}`).then((r) => (r.ok ? r.json() : [])),
        manifest.connectors ? fetch(`${base}/${manifest.connectors}`).then((r) => (r.ok ? r.json() : null)) : null
      ]);
      if (current !== board) return;
      built = { board, base, manifest, bom, positions, three: null, sch: false };
      q('.bv-meta').textContent = meta(manifest);
      // The panes show first: the table and the layer view size themselves on a visible box.
      setTab(tab);
      let table = null;
      const layers = Wiring.boardLayers.create(q('.bv-view'), q('.bv-layer-list'), base, manifest, positions, (ref) => {
        layers.highlight([ref]);
        if (table) table.select(ref);
        status(`-${ref}`);
      });
      table = Wiring.boardBom.create(q('.bv-bom'), bom, (refs) => {
        const n = layers.highlight(refs);
        status(n ? `${refs.join(', ')}: ${n} placed` : `${refs.join(', ') || 'row'}: not placed on the board`);
      });
      const sum = Wiring.boardBom.summary(bom);
      q('.bv-bom-sum').textContent = `${bom.length} BOM rows; known prices ${sum.total.toFixed(2)} ${sum.currency} per board, ${sum.unpriced} rows without a price`;
      built.layers = layers;
      Wiring.boardConnectors.render(q('.bv-con'), connectors, (refs) => {
        setTab('layers');
        const n = layers.highlight(refs);
        if (refs.length === 1) table.select(refs[0]);
        status(n ? refs.join(', ') : `${refs.join(', ')}: not placed on the board`);
        q('.bv-view').scrollIntoView({ block: 'nearest' });
      });
      status((manifest.warnings || []).join('; '));
    } catch (err) {
      status('');
      showEmpty(board, err.message);
    }
  }

  function attach() {
    root = document.getElementById('section-board');
    if (!root || !boards().length) return;
    const pick = q('.bv-pick');
    pick.innerHTML = boards().map((b, i) => `<option value="${i}">${esc(b.title || b.id)}</option>`).join('');
    pick.hidden = boards().length < 2;
    pick.addEventListener('change', () => load(boards()[Number(pick.value)]));
    root.querySelectorAll('[data-bv-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.bvTab)));
    q('.bv-3d-tools').addEventListener('click', (e) => {
      const b = e.target.closest('[data-bv-attach]');
      if (!b || !built || !built.three) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      built.three.setVisible(b.dataset.bvAttach, on);
    });
    let started = false;
    Wiring.shell.register('board', {
      show: () => {
        if (!started) {
          started = true;
          load(boards()[0]);
        } else if (built && built.three) {
          built.three.resize();
        }
      },
      hide: () => {}
    });
  }

  // The board whose ref is a device of the cabinet (the 3D view links to it), or null.
  const boardOf = (ref) => boards().find((b) => b.ref === ref || (b.refs || []).includes(ref)) || null;

  return { attach, boardOf };
})();
