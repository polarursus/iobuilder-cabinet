window.Wiring = window.Wiring || {};

// Dialog for the purchasing list's own items, the ones not on the drawing: add one, or edit
// all fields of one. The page saves it through onSave(fields, key) and the dialog closes only
// once that succeeded; nothing is saved while a field is invalid.
Wiring.bomForm = (function () {
  'use strict';

  const U = Wiring.ui;
  const B = Wiring.bom;
  const TEXT = ['item', 'spec', 'group', 'unit', 'mfrPart', 'supplier', 'url', 'currency', 'status', 'note'];
  const NUMERIC = { qty: 'Quantity', price: 'Net unit price', pack: 'Pack' };

  let els = null;
  let onSave = null;
  let editKey = null;
  let opener = null;

  function field(name) {
    return els.form.elements.namedItem(name);
  }

  function fillSelect(select, values) {
    select.innerHTML = values.map((v) => `<option value="${U.esc(v)}">${U.esc(v)}</option>`).join('');
  }

  function setError(text, input) {
    els.error.hidden = !text;
    els.error.textContent = text || '';
    [...els.form.elements].forEach((el) => el.removeAttribute && el.removeAttribute('aria-invalid'));
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    }
  }

  // row: a row of Wiring.bom.build() to edit, or null for a new item; suppliers: known names.
  function open(row, suppliers) {
    editKey = row ? row.key : null;
    opener = document.activeElement;
    els.title.textContent = row ? 'Edit own item' : 'Add an own item';
    els.submit.textContent = row ? 'Save item' : 'Add item';
    const value = (v) => (v === null || v === undefined ? '' : String(v));
    const src = row || { group: 'Custom', unit: 'pcs', currency: 'HUF', status: 'to order' };
    TEXT.forEach((f) => { field(f).value = value(src[f]); });
    field('qty').value = value(row ? row.qtyOverride : '');
    field('price').value = value(src.price);
    field('pack').value = value(src.pack);
    if (!field('group').value) field('group').value = 'Custom';
    if (!field('currency').value) field('currency').value = 'HUF';
    if (!field('status').value) field('status').value = 'to order';
    els.suppliers.innerHTML = (suppliers || []).map((s) => `<option value="${U.esc(s)}"></option>`).join('');
    setError('');
    if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
    else els.dialog.setAttribute('open', '');
    field('item').focus();
    field('item').select();
  }

  function close() {
    if (typeof els.dialog.close === 'function') els.dialog.close();
    else els.dialog.removeAttribute('open');
    if (opener && opener.isConnected) opener.focus();
    opener = null;
  }

  // Fields as the purchasing list stores them, or null after showing what is wrong.
  function read() {
    const out = {};
    const item = field('item').value.trim();
    if (!item) {
      setError('Give the item a name.', field('item'));
      return null;
    }
    TEXT.forEach((f) => { out[f] = field(f).value.trim(); });
    out.item = item;
    for (const [name, label] of Object.entries(NUMERIC)) {
      const v = U.parseDecimal(field(name).value);
      if (Number.isNaN(v) || (v !== '' && v < 0)) {
        setError(`${label}: "${field(name).value}" is not a number.`, field(name));
        return null;
      }
      out[name] = v;
    }
    if (out.url && !/^https?:\/\/\S+$/i.test(out.url)) {
      setError('The link must start with http:// or https://.', field('url'));
      return null;
    }
    return out;
  }

  function attach(dialog, save) {
    onSave = save;
    els = {
      dialog,
      form: dialog.querySelector('form'),
      title: dialog.querySelector('[data-cell="title"]'),
      submit: dialog.querySelector('button[type="submit"]'),
      error: dialog.querySelector('.bom-form-error'),
      suppliers: dialog.querySelector('datalist')
    };
    fillSelect(field('group'), B.GROUPS);
    fillSelect(field('currency'), B.CURRENCIES);
    fillSelect(field('status'), B.STATUSES);
    els.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fields = read();
      if (!fields) return;
      if (onSave(fields, editKey)) close();
      else setError('The item could not be saved.');
    });
    dialog.querySelector('[data-bom-form="cancel"]').addEventListener('click', close);
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });
  }

  return { attach, open, close, isOpen: () => !!els && els.dialog.hasAttribute('open') };
})();
