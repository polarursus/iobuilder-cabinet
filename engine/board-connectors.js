window.Wiring = window.Wiring || {};

// Connectors and functions of a board (section-board.js): connectors.json of the board view
// (tools/pcbview/functions.py) as one table by group, the functions on the board, the spec's own
// tables (such as how each device is restarted) and the open
// points. A connector's button and a part's button hand their references to onShow (the layer
// view outlines them).
Wiring.boardConnectors = (function () {
  'use strict';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STATUS = { spare: 'Spare', optional: 'Optional', service: 'Service' };
  const amps = (v) => `${Number(v.toFixed(2))} A`;
  const lines = (list) => list.map((t) => `<div>${esc(t)}</div>`).join('');

  function pins(c) {
    if (!c.pins.length) return c.poles ? `${esc(c.poles)} pins` : '';
    return `<ol class="bv-pins">${c.pins.map((p) => `<li title="${esc([p.net, p.note].filter(Boolean).join(': '))}"><b>${esc(p.pin)}</b> ${esc(p.signal)}</li>`).join('')}</ol>`;
  }

  // How the branch is supplied, and what it does while the controller is in reset or dead.
  function control(b) {
    if (!b.switch) return b.default === 'on' ? 'Always on' : `Always on; without firmware ${b.default.replace(/^on,\s*/, '')}`;
    return `Switched; without firmware ${b.default}`;
  }

  function row(c) {
    const badge = STATUS[c.status] ? ` <span class="bv-badge bv-badge-${esc(c.status)}">${STATUS[c.status]}</span>` : '';
    const loads = c.branches.filter((b) => typeof b.max_a === 'number');
    const rated = c.contact_a && loads.length ? `<div class="bv-dim">contact ${amps(c.contact_a)}</div>` : '';
    return `<tr>
      <th scope="row"><button type="button" class="bv-ref" data-bv-refs="${esc(c.id)}" title="Show on the board">${esc(c.id)}</button><div class="bv-dim">${esc(c.label)}</div></th>
      <td data-label="Function">${esc(c.use)}${badge}</td>
      <td data-label="Pins">${pins(c)}</td>
      <td data-label="Fuse">${lines(c.branches.map((b) => (b.shared ? `${b.fuse}, shared` : b.fuse)))}</td>
      <td data-label="Largest load">${lines(loads.map((b) => amps(b.max_a)))}${rated}</td>
      <td data-label="Supply">${lines(c.branches.map(control))}</td>
    </tr>`;
  }

  // A table of the spec: the first column names the row.
  function table(t) {
    const cells = (row) => row.map((v, i) => (i ? `<td data-label="${esc(t.columns[i])}">${esc(v)}</td>` : `<th scope="row">${esc(v)}</th>`)).join('');
    return `<h3>${esc(t.title)}</h3>
      <div class="bv-scroll"><table class="bv-table bv-table-text">
        <thead><tr>${t.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${t.rows.map((r) => `<tr>${cells(r)}</tr>`).join('')}</tbody>
      </table></div>${t.note ? `<p class="bv-dim">${esc(t.note)}</p>` : ''}`;
  }

  function render(el, doc, onShow) {
    if (!doc) {
      el.innerHTML = '<p>The board spec lists no connectors.</p>';
      return;
    }
    const groups = [...new Set(doc.connectors.map((c) => c.group))];
    const count = (s) => doc.connectors.filter((c) => c.status === s).length;
    const sum = [`${doc.connectors.length} connectors`, `${count('used')} in use`]
      .concat(Object.keys(STATUS).filter(count).map((s) => `${count(s)} ${STATUS[s].toLowerCase()}`)).join(' \u00b7 ');
    el.innerHTML = `<p class="bv-bom-sum">${esc(sum)}</p>
      <div class="bv-scroll"><table class="bv-table">
        <thead><tr><th scope="col">Connector</th><th scope="col">Function</th><th scope="col">Pins</th><th scope="col">Fuse</th><th scope="col">Largest load</th><th scope="col">Supply</th></tr></thead>
        ${groups.map((g) => `<tbody><tr class="bv-group"><th colspan="6" scope="rowgroup">${esc(g)}</th></tr>${doc.connectors.filter((c) => c.group === g).map(row).join('')}</tbody>`).join('')}
      </table></div>
      ${doc.functions.length ? `<h3>Functions on the board</h3><dl class="bv-functions">${doc.functions.map((f) => `<div><dt>${esc(f.title)}</dt><dd>${esc(f.text)}${f.refs.length ? ` <button type="button" class="bv-ref" data-bv-refs="${esc(f.refs.join(' '))}" title="Show on the board">${esc(f.refs.join(', '))}</button>` : ''}</dd></div>`).join('')}</dl>` : ''}
      ${(doc.tables || []).map(table).join('')}
      ${doc.open.length ? `<h3>Open points</h3><ol class="bv-open">${doc.open.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>` : ''}`;
    el.onclick = (e) => {
      const b = e.target.closest('[data-bv-refs]');
      if (b) onShow(b.dataset.bvRefs.split(' '));
    };
  }

  return { render };
})();
