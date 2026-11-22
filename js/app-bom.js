window.Wiring = window.Wiring || {};

// Purchasing list actions of the page: the item dialog for own items, a common status for the
// selected rows, the per-row and global reset of overrides, deleting own rows and the BOM CSV.
// app.js passes the page hooks in attach(): state(), bom() (the list as last built), view()
// (the filter view), setBom(next) (stores, saves and redraws), commit() (applies the field
// being typed and any pending render), confirm(button, action, label) and status(text).
Wiring.appBom = (function () {
  'use strict';

  const B = Wiring.bom;
  const $ = (id) => document.getElementById(id);

  let app = null;

  function suppliers() {
    const rows = app.bom() ? app.bom().rows : [];
    return [...new Set(rows.map((r) => String(r.supplier || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'hu'));
  }

  const plural = (n) => `${n} row${n === 1 ? '' : 's'}`;
  const RATE_NAMES = { rate: 'EUR', usdRate: 'USD' };

  // What "Reset all overrides" drops, in words: "3 rows and the EUR rate".
  function resetScope(bom) {
    const parts = [];
    if (bom.totals.overrides) parts.push(plural(bom.totals.overrides));
    const rates = (bom.rateChanges || []).map((c) => RATE_NAMES[c.field] || c.field);
    if (rates.length) parts.push(`the ${rates.join(' and ')} rate${rates.length > 1 ? 's' : ''}`);
    return parts.join(' and ');
  }

  // Saves the item dialog: all fields of a new or an existing own row in one state change.
  function saveCustom(fields, key) {
    let next = app.state().bom;
    let k = key;
    try {
      if (k) Object.entries(fields).forEach(([f, v]) => { next = B.applyEdit(next, k, f, v); });
      else ({ state: next, key: k } = B.addCustom(next, fields));
    } catch (err) {
      console.error('Item not saved', err);
      return false;
    }
    app.setBom(next);
    Wiring.tablesBom.reveal(k);
    app.status(key ? 'Item saved.' : 'Item added to the bill of materials.');
    return true;
  }

  function markSelected(status) {
    const keys = Wiring.tablesBom.selected();
    if (!keys.length) return;
    app.setBom(B.setStatus(app.state().bom, keys, status));
    Wiring.tablesBom.clearSelection();
    app.status(`${plural(keys.length)} marked "${status}".`);
  }

  function exportCsv() {
    app.commit();
    const bom = app.bom();
    if (!bom) return;
    const out = Wiring.tablesBom.csv(bom);
    Wiring.storage.download(`${Wiring.data.meta.drawingNo}_bom.csv`, `\ufeff${out.text}`, 'text/csv;charset=utf-8');
    app.status(Wiring.bomView.isFiltered(app.view()) ? `BOM CSV of the ${out.count} shown rows downloaded.` : 'BOM CSV downloaded.');
  }

  // Handles a purchasing list button; returns false for any other button.
  function onAction(button) {
    const id = button.dataset.id;
    switch (button.dataset.action) {
      case 'bom-add':
        Wiring.bomForm.open(null, suppliers());
        return true;
      case 'bom-edit': {
        const row = app.bom() && app.bom().rows.find((r) => r.key === id);
        if (row) Wiring.bomForm.open(row, suppliers());
        return true;
      }
      case 'bom-mark':
        markSelected(button.dataset.status);
        return true;
      case 'bom-unselect':
        Wiring.tablesBom.clearSelection();
        return true;
      case 'bom-reset-all': {
        const bom = app.bom();
        if (Wiring.tablesBom.resetCount(bom)) {
          const scope = resetScope(bom);
          app.confirm(button, () => {
            app.setBom(B.resetAllEdits(app.state().bom));
            app.status(`${scope.charAt(0).toUpperCase()}${scope.slice(1)} back to the defaults; status, quantities and own items kept.`);
          }, `Sure? Reset ${scope}`);
        }
        return true;
      }
      case 'bom-delete':
        app.confirm(button, () => app.setBom(B.removeCustom(app.state().bom, id)), 'Sure?');
        return true;
      case 'bom-reset':
        app.confirm(button, () => app.setBom(B.resetEdits(app.state().bom, id)), 'Sure?');
        return true;
      case 'bom-csv':
        exportCsv();
        return true;
      default:
        return false;
    }
  }

  function attach(hooks) {
    app = hooks;
    Wiring.bomForm.attach($('bom-item-dialog'), saveCustom);
  }

  return { attach, onAction };
})();
