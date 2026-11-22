window.Wiring = window.Wiring || {};

// Persistence. Served by serve.py the page saves its project's state file through
// /api/state?project=<id> (data/state.json for lh-poc, data/projects/<id>/state.json for the
// others); opened as a plain file it saves to one browser-storage record of the project.
//
// Server mode: the file is the single source of truth. The server gives each state file
// a random fileId when it creates it; PUTs carry it, so a page that loaded another
// incarnation of the file can never write into a new one. Each page load is a session
// with a change counter (seq) sent on every PUT; the server remembers the last seq per
// session, so a save whose response was never read (keepalive on close) is still known
// to have landed. Unsaved edits are kept in a per-session browser record until they
// reach the file. Records of earlier sessions that did not land are never merged
// silently: the page offers them (apply / download / discard). A conflict with another
// open window is three-way merged; a file that went missing, was replaced or went back
// in history pauses saving and offers to write this window's data back.
//
// Local mode: one shared record; a write first merges what another tab stored since
// this tab last read or wrote it, and unchanged states are not written.
Wiring.storage = (function () {
  'use strict';

  // Keys of this project's page in the browser storage, from its storage prefix; v3 and v2 are
  // the keys of earlier page versions, read once so their drafts are not lost.
  const NS = ((Wiring.project || {}).storage || {}).prefix || `iobuilder-cabinet-${(Wiring.project || {}).id || 'project'}`;
  const PREFIX = `${NS}-v4:`;
  const LOCAL_KEY = `${NS}-v4-local`;
  const OLD_PREFIX = `${NS}-v3:`;
  const LEGACY_KEYS = [`${NS}-v3`, `${NS}-v2`];
  const DISCARDED_KEY = `${NS}-discarded`;
  const PREFS_KEY = `${NS}-prefs`;
  // Every state call names the project, in the URL and in the body of a PUT; the server refuses a
  // project it does not know and a body that names another project than the URL.
  const PROJECT = (Wiring.projectLoader && Wiring.projectLoader.id) || (Wiring.project || {}).id || '';
  const API = PROJECT ? `api/state?project=${encodeURIComponent(PROJECT)}` : 'api/state';
  const FILE = (Wiring.projectLoader && Wiring.projectLoader.stateFile) || 'data/state.json';
  const SAVE_DELAY_MS = 600;
  const RETRY_DELAY_MS = 3000;

  let mode = 'local';
  let session = null;
  let ownKey = null;
  let seq = 0;
  let rev = 0;
  let fileId = null;
  let base = null;
  let current = null;
  let dirty = false;
  let blocked = false;
  let inFlight = false;
  let timer = null;
  let nextReason = null;
  let recovery = null;
  let localRaw = null;
  let localBase = null;
  let onStatus = () => {};
  let onState = () => {};
  let onOffer = () => {};

  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  function emptyState() {
    return Object.assign(Wiring.model.emptyState(), { bom: Wiring.bom.emptyBom() });
  }

  // Every bucket of the state is an object again (a hand-edited or foreign file may carry null
  // or a list), so the page never has to guard its reads.
  function normalize(raw) {
    const base = emptyState();
    const state = Object.assign(base, isObject(raw) ? clone(raw) : {});
    const fresh = emptyState();
    Object.keys(fresh).forEach((k) => { if (isObject(fresh[k]) && !isObject(state[k])) state[k] = fresh[k]; });
    const bom = Object.assign(Wiring.bom.emptyBom(), state.bom);
    if (!isObject(bom.edits)) bom.edits = {};
    bom.custom = Array.isArray(bom.custom) ? bom.custom.filter((c) => isObject(c) && c.id !== undefined && c.id !== null) : [];
    state.bom = bom;
    delete state.activeSheet;
    return state;
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
    }
    if (isObject(a) && isObject(b)) {
      const ka = Object.keys(a);
      const kb = Object.keys(b);
      return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
    }
    return false;
  }

  function isEmpty(state) {
    return deepEqual(normalize(state), emptyState());
  }

  // Lists of {id} objects: additions from both sides are kept, an item removed on one
  // side stays removed unless the other side changed it.
  function mergeIdLists(b, mine, theirs) {
    const byId = (list) => new Map(list.map((x) => [String(x.id), x]));
    const B = byId(b);
    const MI = byId(mine);
    const TH = byId(theirs);
    const out = [];
    const seen = new Set();
    [...theirs, ...mine].forEach((x) => {
      const id = String(x.id);
      if (seen.has(id)) return;
      seen.add(id);
      const inBase = B.has(id);
      const m = MI.get(id);
      const t = TH.get(id);
      if (inBase && !m && (!t || deepEqual(t, B.get(id)))) return;
      if (inBase && !t && (!m || deepEqual(m, B.get(id)))) return;
      out.push(clone(m && t ? merge3(B.get(id), m, t) : (m || t)));
    });
    return out;
  }

  // Three-way merge: keys changed only on one side take that side; a value changed on
  // both sides keeps "mine".
  function merge3(b, mine, theirs, key) {
    if (deepEqual(mine, b)) return clone(theirs);
    if (deepEqual(theirs, b) || deepEqual(mine, theirs)) return clone(mine);
    if (key === 'nextId' && typeof mine === 'number' && typeof theirs === 'number') return Math.max(mine, theirs);
    const idList = (v) => Array.isArray(v) && v.every((x) => isObject(x) && 'id' in x);
    if (idList(mine) && idList(theirs)) return mergeIdLists(idList(b) ? b : [], mine, theirs);
    if (isObject(mine) && isObject(theirs)) {
      const bb = isObject(b) ? b : {};
      const out = {};
      new Set([...Object.keys(bb), ...Object.keys(mine), ...Object.keys(theirs)]).forEach((k) => {
        const v = merge3(bb[k], mine[k], theirs[k], k);
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    return clone(mine);
  }

  function readRaw(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function readJson(key) {
    try {
      const raw = readRaw(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeRaw(key, text) {
    try {
      localStorage.setItem(key, text);
      return true;
    } catch (e) {
      return false;
    }
  }

  function writeJson(key, value) {
    return writeRaw(key, JSON.stringify(value));
  }

  function removeKey(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      // Storage unavailable: nothing to remove.
    }
  }

  function storageKeys() {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      return keys;
    } catch (e) {
      return [];
    }
  }

  function newSessionId() {
    return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  function parseRecord(key, rawText) {
    let raw = null;
    try {
      raw = rawText ? JSON.parse(rawText) : null;
    } catch (e) {
      return null;
    }
    if (!isObject(raw)) return null;
    if (isObject(raw.state)) {
      return {
        key,
        rawText,
        session: raw.session || null,
        seq: Number(raw.seq) || 0,
        fileId: raw.fileId || null,
        state: normalize(raw.state),
        base: raw.base ? normalize(raw.base) : null,
        baseRev: Number(raw.baseRev) || 0,
        dirty: !!raw.dirty,
        savedAt: Number(raw.savedAt) || 0
      };
    }
    return { key, rawText, session: null, seq: 0, fileId: null, state: normalize(raw), base: null, baseRev: 0, dirty: true, savedAt: 0 };
  }

  function loadRecords() {
    return storageKeys()
      .filter((k) => k && (k.startsWith(PREFIX) || k.startsWith(OLD_PREFIX) || LEGACY_KEYS.includes(k)))
      .map((k) => parseRecord(k, readRaw(k)))
      .filter(Boolean);
  }

  function writeOwnRecord() {
    if (!dirty) {
      removeKey(ownKey);
      return true;
    }
    return writeJson(ownKey, { session, seq, fileId, state: current, base, baseRev: rev, dirty, savedAt: Date.now() });
  }

  function persistOwn() {
    if (!writeOwnRecord()) {
      onStatus({ kind: 'error', text: 'Browser storage is full or blocked: unsaved edits are not backed up in this browser.' });
    }
  }

  // Removes records only if they still hold exactly what was read, so a record another
  // open tab rewrote in the meantime is kept.
  function removeIfUnchanged(records) {
    records.forEach((r) => {
      if (r.rawText && readRaw(r.key) === r.rawText) removeKey(r.key);
    });
  }

  function landed(doc, r) {
    const c = doc.clients && r.session ? doc.clients[r.session] : null;
    return !!c && Number(c.seq) >= r.seq;
  }

  // A record can be re-applied when its changes are relative to a known base of the
  // same state file.
  function applicable(r, doc) {
    return !!r.base && (!r.fileId || !doc.fileId || r.fileId === doc.fileId);
  }

  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  }

  function newestFirst(a, b) {
    return b.baseRev - a.baseRev || b.savedAt - a.savedAt;
  }

  function offerRecovery(list, kind, doc) {
    recovery = list.length ? { kind, records: list } : null;
    if (!recovery) {
      onOffer(null);
      return;
    }
    const usable = kind === 'unsynced' ? list.filter((r) => applicable(r, doc || {})) : list;
    onOffer({
      kind,
      count: list.length,
      usable: usable.length,
      newest: Math.max(...list.map((r) => r.savedAt)) || null,
      canApply: usable.length > 0
    });
  }

  async function getDoc() {
    const res = await fetch(API, { cache: 'no-store' });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const doc = await res.json();
    // A project other than the registry default saves only to a server that confirms the project:
    // an older serve.py ignores the parameter and would answer with the default project's file.
    const confirm = PROJECT && (doc && doc.project ? doc.project !== PROJECT : PROJECT !== (Wiring.projectRegistry || {}).default);
    if (confirm) {
      const err = new Error(`the server did not answer for project ${PROJECT}`);
      err.wrongProject = true;
      throw err;
    }
    return doc;
  }

  function initLocal(records) {
    mode = 'local';
    localRaw = readRaw(LOCAL_KEY);
    let parsed = null;
    try {
      parsed = localRaw ? JSON.parse(localRaw) : null;
    } catch (e) {
      parsed = null;
    }
    const fallback = records.slice().sort(newestFirst)[0];
    current = parsed && isObject(parsed.state) ? normalize(parsed.state) : (fallback ? fallback.state : emptyState());
    localBase = clone(current);
    onStatus({ kind: 'local', text: `Saving in this browser only. To keep the data in a shared file, start ./wiring.sh, use Save JSON here, then Load JSON on http://127.0.0.1:8765/wiring.html${PROJECT && PROJECT !== (Wiring.projectRegistry || {}).default ? `?project=${PROJECT}` : ''}.` });
    return clone(current);
  }

  async function init(callbacks) {
    onStatus = (callbacks && callbacks.onStatus) || onStatus;
    onState = (callbacks && callbacks.onState) || onState;
    onOffer = (callbacks && callbacks.onOffer) || onOffer;
    session = newSessionId();
    ownKey = PREFIX + session;
    const records = loadRecords();

    if (!/^https?:$/.test(location.protocol)) return initLocal(records);

    mode = 'server';
    let doc = null;
    let status = 0;
    let wrongProject = false;
    try {
      doc = await getDoc();
    } catch (e) {
      status = e.status || 0;
      wrongProject = !!e.wrongProject;
    }

    if (doc) {
      const server = normalize(doc.state);
      rev = Number(doc.rev) || 0;
      fileId = doc.fileId || null;
      current = clone(server);
      base = clone(server);
      dirty = false;
      const settled = records.filter((r) => !r.dirty || landed(doc, r) || deepEqual(r.state, server));
      removeIfUnchanged(settled);
      const pending = records.filter((r) => !settled.includes(r)).sort(newestFirst);
      if (rev === 0 && isEmpty(server)) {
        const copies = records.filter((r) => !isEmpty(r.state)).sort(newestFirst);
        offerRecovery(copies.slice(0, 1), 'restore', doc);
        onStatus({
          kind: copies.length ? 'error' : 'info',
          text: copies.length
            ? `${FILE} is empty, but this browser holds a copy of earlier data. Restore it below, or keep the empty file.`
            : `${FILE} is empty. To bring over work done in the page opened as a file, use Save JSON there and Load JSON here.`
        });
      } else {
        offerRecovery(pending, 'unsynced', doc);
        onStatus({ kind: 'ok', text: `Saving to ${FILE} (rev ${rev}).` });
      }
      return clone(current);
    }

    // Unreadable file (500) or server not reachable: continue from the most advanced
    // browser copy with its real base (or from nothing, with an empty base), take that
    // record over, and keep retrying.
    blocked = status === 500 || status === 400 || wrongProject;
    const start = records.slice().sort(newestFirst)[0] || null;
    current = start ? start.state : emptyState();
    base = start && start.base ? start.base : emptyState();
    rev = start ? start.baseRev : 0;
    fileId = start ? start.fileId : null;
    dirty = !!(start && start.dirty);
    if (dirty) {
      persistOwn();
      removeIfUnchanged([start]);
    }
    if (wrongProject || status === 400) {
      onStatus({ kind: 'error', text: `The server does not keep a separate state for project ${PROJECT} (restart ./wiring.sh to load the current serve.py); edits stay in this browser and nothing is saved to the server until then.` });
    } else if (blocked) {
      onStatus({ kind: 'error', text: `${FILE} exists but cannot be read. Fix the file and reload; nothing is saved to it until then.` });
    } else {
      onStatus({ kind: 'error', text: 'Server not reachable; edits stay in this browser and are saved when it is back.' });
      if (dirty) schedule(RETRY_DELAY_MS);
    }
    return clone(current);
  }

  function putBody(reason, state, sentSeq) {
    return JSON.stringify({ baseRev: rev, fileId, savedAt: new Date().toISOString(), reason, session, seq: sentSeq, project: PROJECT || undefined, state });
  }

  function pauseForReset() {
    blocked = true;
    persistOwn();
    offerRecovery([{ key: ownKey, rawText: null, session, seq, fileId, state: clone(current), base: null, baseRev: rev, dirty: true, savedAt: Date.now() }], 'reset');
    onStatus({ kind: 'error', text: `${FILE} was deleted, replaced or restored from an older copy while this window was open. Saving is paused: write this window's data back, or reload from the file.` });
  }

  async function flush() {
    if (mode !== 'server' || blocked || inFlight || !dirty) return;
    inFlight = true;
    const sentText = JSON.stringify(current);
    const sentSeq = seq;
    const reason = nextReason;
    nextReason = null;
    let retry = false;
    try {
      const res = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: putBody(reason, JSON.parse(sentText), sentSeq) });
      if (res.status === 409) {
        nextReason = nextReason || reason;
        const doc = await getDoc();
        const server = normalize(doc.state);
        const serverRev = Number(doc.rev) || 0;
        const serverFile = doc.fileId || null;
        const otherFile = !!fileId && serverFile !== fileId;
        if (otherFile || serverRev < rev || (serverRev === 0 && isEmpty(server) && rev > 0)) {
          pauseForReset();
          return;
        }
        rev = serverRev;
        fileId = serverFile;
        if (deepEqual(server, current)) {
          base = server;
          dirty = seq !== sentSeq;
          persistOwn();
          onStatus({ kind: 'ok', text: `Saved to ${FILE} (rev ${rev}).` });
          retry = dirty;
        } else {
          const preMerge = clone(current);
          current = merge3(base || emptyState(), current, server);
          base = server;
          dirty = !deepEqual(current, server);
          persistOwn();
          onState(clone(current), preMerge);
          onStatus({ kind: 'info', text: 'Merged with changes saved from another window.' });
          retry = dirty;
        }
      } else if (res.status === 500) {
        nextReason = nextReason || reason;
        blocked = true;
        onStatus({ kind: 'error', text: `${FILE} cannot be read by the server. Fix the file and reload; edits stay in this browser.` });
      } else if (res.ok) {
        const doc = await res.json();
        rev = Number(doc.rev) || rev;
        fileId = doc.fileId || fileId;
        base = JSON.parse(sentText);
        dirty = seq !== sentSeq || JSON.stringify(current) !== sentText;
        persistOwn();
        onStatus({ kind: 'ok', text: `Saved to ${FILE} (rev ${rev}).` });
        retry = dirty;
      } else {
        nextReason = nextReason || reason;
        onStatus({ kind: 'error', text: `Saving to the server failed (HTTP ${res.status}); edits stay in this browser and are retried.` });
        retry = true;
      }
    } catch (e) {
      nextReason = nextReason || reason;
      onStatus({ kind: 'error', text: 'Server not reachable; edits stay in this browser and are saved when it is back.' });
      retry = true;
    } finally {
      inFlight = false;
      if (retry && !blocked) schedule(RETRY_DELAY_MS);
    }
  }

  function saveLocal(next) {
    if (deepEqual(next, current)) return;
    let toWrite = next;
    const stored = readRaw(LOCAL_KEY);
    if (stored !== localRaw && stored) {
      let other = null;
      try {
        other = normalize(JSON.parse(stored).state);
      } catch (e) {
        other = null;
      }
      if (other) {
        toWrite = merge3(localBase || emptyState(), next, other);
        onState(clone(toWrite), clone(next));
      }
    }
    const text = JSON.stringify({ state: toWrite, savedAt: Date.now() });
    if (writeRaw(LOCAL_KEY, text)) {
      localRaw = text;
      localBase = clone(toWrite);
      current = clone(toWrite);
    } else {
      onStatus({ kind: 'error', text: 'Browser storage is full or blocked: edits are not saved.' });
    }
  }

  function save(state, opts) {
    const next = normalize(state);
    if (mode === 'local') {
      saveLocal(next);
      return;
    }
    if (deepEqual(next, current) && !(opts && opts.reason)) return;
    current = next;
    if (opts && opts.reason) nextReason = opts.reason;
    seq += 1;
    dirty = !deepEqual(current, base) || !!(opts && opts.reason);
    persistOwn();
    if (dirty && !blocked) schedule(SAVE_DELAY_MS);
  }

  // Page is going away: send pending state with keepalive; the server records the
  // session seq so the next load knows whether it landed.
  function flushNow() {
    if (current === null || mode !== 'server') return;
    persistOwn();
    if (blocked || !dirty || inFlight) return;
    clearTimeout(timer);
    try {
      fetch(API, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: putBody(nextReason, current, seq) }).catch(() => {});
    } catch (e) {
      // The browser copy is already written.
    }
  }

  function flushSoon() {
    if (mode === 'server' && dirty && !blocked) schedule(0);
  }

  // Applies the current offer. The records and the file are re-read first: records that
  // changed, disappeared or landed meanwhile are dropped, and a restore is withdrawn if
  // the file is no longer empty. Records that cannot be applied stay offered.
  async function acceptOffer(state) {
    if (!recovery) return clone(normalize(state));
    const offer = recovery;
    let doc;
    try {
      doc = await getDoc();
    } catch (e) {
      onStatus({ kind: 'error', text: 'The server could not be reached; nothing was applied.' });
      return clone(normalize(state));
    }
    const live = normalize(state);

    if (offer.kind === 'reset' || offer.kind === 'restore') {
      if (offer.kind === 'restore' && !(Number(doc.rev) === 0 && isEmpty(doc.state))) {
        offerRecovery([], null);
        onStatus({ kind: 'info', text: `${FILE} is no longer empty, so the restore was withdrawn.` });
        return clone(live);
      }
      const data = offer.kind === 'reset' ? live : clone(offer.records[0].state);
      rev = Number(doc.rev) || 0;
      fileId = doc.fileId || null;
      base = emptyState();
      blocked = false;
      offerRecovery([], null);
      save(data, { reason: 'restore' });
      if (offer.kind === 'restore') removeIfUnchanged(offer.records);
      return clone(current);
    }

    const fresh = offer.records.filter((r) => readRaw(r.key) === r.rawText && !landed(doc, r));
    const usable = fresh.filter((r) => applicable(r, doc));
    let next = live;
    usable.slice().reverse().forEach((r) => {
      next = merge3(r.base, r.state, next);
    });
    const remaining = fresh.filter((r) => !usable.includes(r));
    offerRecovery(remaining, 'unsynced', doc);
    if (usable.length) {
      save(next, { reason: 'recover' });
      removeIfUnchanged(usable);
    }
    if (remaining.length) {
      onStatus({ kind: 'info', text: `${remaining.length} older record(s) could not be applied automatically; download or discard them.` });
    }
    return clone(mode === 'server' ? current : next);
  }

  function discardOffer(state) {
    if (!recovery) return null;
    const records = recovery.kind === 'reset'
      ? [{ state: normalize(state) }]
      : recovery.records;
    writeJson(DISCARDED_KEY, { savedAt: new Date().toISOString(), records: records.map((r) => r.state) });
    if (recovery.kind === 'reset') {
      dirty = false;
      removeKey(ownKey);
      offerRecovery([], null);
      return 'reload';
    }
    removeIfUnchanged(recovery.records);
    offerRecovery([], null);
    return null;
  }

  // States offered for download: for a paused window, its current state.
  function offerStates(state) {
    if (!recovery) return [];
    if (recovery.kind === 'reset') return [{ savedAt: new Date().toISOString(), state: normalize(state) }];
    return recovery.records.map((r) => ({ savedAt: r.savedAt ? new Date(r.savedAt).toISOString() : null, state: r.state }));
  }

  function hasUnsaved() {
    return mode === 'server' && (dirty || inFlight);
  }

  function getPref(name, fallback) {
    const prefs = readJson(PREFS_KEY) || {};
    return prefs[name] !== undefined ? prefs[name] : fallback;
  }

  function setPref(name, value) {
    const prefs = readJson(PREFS_KEY) || {};
    prefs[name] = value;
    writeJson(PREFS_KEY, prefs);
  }

  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function readFile(file) {
    return file.text();
  }

  return {
    FILE, init, save, flushNow, flushSoon, hasUnsaved, getPref, setPref, download, readFile,
    acceptOffer, discardOffer, offerStates, emptyState, normalize, merge3, getMode: () => mode
  };
})();
