window.Wiring = window.Wiring || {};

// Drawing data files of the page: wire list CSV and JSON export, JSON import behind a confirm
// bar, and the recovery bar for edits that never reached the state file. app.js passes the
// page hooks in attach(): state(), model(), commit() (applies the field being typed and any
// pending render), replace(state, persistOpts) and status(text).
Wiring.appFiles = (function () {
  'use strict';

  const M = Wiring.model;
  const U = Wiring.ui;
  const S = () => Wiring.storage;
  const data = Wiring.data;
  const $ = (id) => document.getElementById(id);

  let app = null;
  let pendingImport = null;

  function csvCell(v) {
    const s = String(v ?? '');
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function exportCsv() {
    app.commit();
    const header = ['Wire', 'Sheet', 'Zone', 'Function', 'From', 'To', 'Type', 'Cross-section', 'Colour', 'Length (m)', 'Length source', 'Ferrule from', 'Ferrule to', 'Cable', 'Note'];
    const rows = app.model().links.map((l) => [
      l.tag,
      l.sheet ? `/${l.sheet}` : '',
      l.zone || '',
      l.fn || '',
      l.fromName,
      l.toName,
      l.type === 'bundle' ? l.cable.spec : (l.wireType || (l.cable ? `${l.cable.id} core` : '')),
      l.section,
      M.COLOR_NAMES[l.color] || l.color,
      U.csvNum(l.length),
      l.status || '',
      l.type === 'bundle' ? '' : M.ferruleText(l.ferrules.from),
      l.type === 'bundle' ? '' : M.ferruleText(l.ferrules.to),
      l.cable ? l.cable.id : '',
      l.note || (l.type === 'bundle' ? l.cable.note || '' : '')
    ]);
    const text = [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
    S().download(`${data.meta.drawingNo}_wire-list.csv`, `\ufeff${text}`, 'text/csv;charset=utf-8');
    app.status('Wire list CSV downloaded.');
  }

  function exportDoc(state) {
    return Object.assign(M.exportDocument(data, Wiring.sheets, state), { bom: state.bom }, state.thermal ? { thermal: state.thermal } : {}, state.thermalCfd ? { thermalCfd: state.thermalCfd } : {});
  }

  function exportJson() {
    S().download(`${data.meta.drawingNo}_${data.meta.revision}.json`, JSON.stringify(exportDoc(app.state()), null, 2), 'application/json');
    app.status('Drawing data downloaded as JSON.');
  }

  // The file is read, normalised and built once (model, materials, purchasing list) before the
  // confirm bar offers it, so a file the page cannot show is refused instead of stored.
  async function chooseImport(file) {
    try {
      const doc = JSON.parse(await S().readFile(file));
      const imported = S().normalize(M.stateFromDocument(doc, data));
      if (doc.bom) imported.bom = S().normalize({ bom: doc.bom }).bom;
      if (doc.thermal) imported.thermal = Wiring.thermalParams.normalize(doc.thermal);
      if (doc.thermalCfd) imported.thermalCfd = Wiring.cfdParams.normalize(doc.thermalCfd);
      const model = M.build(data, Wiring.sheets, imported);
      Wiring.bom.build(model, Wiring.materials.compute(model, app.calc, app.cab, imported), imported.bom);
      pendingImport = { imported, hasBom: !!doc.bom, hasThermal: !!doc.thermal, hasCfd: !!doc.thermalCfd, name: file.name };
      $('import-confirm-text').textContent = `Replace layout, edits, ticks${doc.bom ? ' and BOM' : ''} with "${file.name}"?${doc.bom ? '' : ' The file has no BOM; the current BOM is kept.'}`;
      $('import-confirm').hidden = false;
    } catch (e) {
      pendingImport = null;
      $('import-confirm').hidden = true;
      app.status('This file is not a JSON export of this wiring drawing.');
    }
  }

  function applyImport() {
    if (!pendingImport) return;
    const { imported, hasBom, hasThermal, hasCfd, name } = pendingImport;
    if (!hasBom) imported.bom = app.state().bom;
    if (!hasThermal && app.state().thermal) imported.thermal = app.state().thermal;
    if (!hasCfd && app.state().thermalCfd) imported.thermalCfd = app.state().thermalCfd;
    pendingImport = null;
    $('import-confirm').hidden = true;
    app.replace(imported, { reason: 'import' });
    app.status(`Loaded: ${name}`);
  }

  function cancelImport() {
    pendingImport = null;
    $('import-confirm').hidden = true;
  }

  function showOffer(offer) {
    const bar = $('recovery-bar');
    if (!offer) {
      bar.hidden = true;
      return;
    }
    const when = offer.newest ? ` (last change ${new Date(offer.newest).toLocaleString('en-GB')})` : '';
    const text = {
      unsynced: `${offer.count} earlier session${offer.count > 1 ? 's' : ''} left edits that never reached ${Wiring.storage.FILE}${when}.${offer.usable < offer.count ? ` ${offer.count - offer.usable} of them can only be downloaded or discarded.` : ''}`,
      restore: `${Wiring.storage.FILE} is empty, but this browser holds a copy of earlier data${when}.`,
      reset: `${Wiring.storage.FILE} was replaced by an older or empty file while this window was open. Saving is paused.`
    }[offer.kind];
    $('recovery-text').textContent = text;
    $('recovery-apply').textContent = { unsynced: 'Apply these edits', restore: 'Restore this data', reset: 'Write this window\'s data to the file' }[offer.kind];
    $('recovery-apply').hidden = !offer.canApply;
    $('recovery-discard').textContent = offer.kind === 'reset' ? 'Reload from the file' : 'Discard';
    bar.hidden = false;
  }

  async function acceptOffer() {
    app.replace(S().normalize(await S().acceptOffer(app.state())), null);
    app.status('Data applied; saving to the file.');
  }

  // Each offered state is downloaded as a regular export, so Load JSON can read it back.
  function downloadOffer() {
    S().offerStates(app.state()).forEach((o, i) => {
      const stamp = (o.savedAt || '').replace(/[:.]/g, '-').slice(0, 19) || `copy-${i + 1}`;
      S().download(`${data.meta.drawingNo}_unsaved_${stamp}.json`, JSON.stringify(exportDoc(o.state), null, 2), 'application/json');
    });
  }

  function discardOffer() {
    if (S().discardOffer(app.state()) === 'reload') location.reload();
    else app.status('Earlier edits discarded (a copy stays in this browser under "discarded").');
  }

  function attach(hooks) {
    app = hooks;
    $('export-json').addEventListener('click', exportJson);
    $('export-csv').addEventListener('click', exportCsv);
    $('import-json').addEventListener('click', () => $('import-file').click());
    $('import-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) chooseImport(file);
      e.target.value = '';
    });
  }

  return { attach, showOffer, applyImport, cancelImport, acceptOffer, downloadOffer, discardOffer };
})();
