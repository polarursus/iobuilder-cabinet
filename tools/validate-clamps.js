// Checks the clamp mapping of the terminal-block rail items (cabinet.js clamps / jumper)
// against every wire, cable-core and bundle-core end in data.js that lands on those refs.
// Usage: node tools/validate-clamps.js [--json]   (exit code 1 when an error is found)
'use strict';

const path = require('path');

const modules = require('./lib/modules.js');
global.window = global;
['data.js', 'cabinet.js', 'cabinet-calc.js', 'bom-defaults.js'].forEach((f) => require(modules.path(f)));
const W = global.Wiring;

// Clamp count and kind of every terminal type from the parts library (parts/terminals.js):
// through blocks carry one potential on all clamps; fuse and diode blocks have two.
const LIB = W.partsLibrary.terminals;
const typesOf = (test) => Object.keys(LIB).filter((t) => LIB[t].clamps && test(LIB[t]));
const CLAMP_COUNT = Object.fromEntries(typesOf(() => true).map((t) => [t, LIB[t].clamps]));
const THROUGH = new Set(typesOf((t) => t.kind === 'through'));
const FUSES = new Set(typesOf((t) => t.kind === 'fuse'));
const DIODES = new Set(typesOf((t) => t.kind === 'diode'));
const POSITIONS = { 2: ['top', 'bottom'], 4: ['top outer', 'top inner', 'bottom inner', 'bottom outer'] };
// Clamps of a fuse or diode block: the infeed on the top clamp, the output on the bottom one,
// unless the project declares the feed at the bottom (cabinet.js rail item feed: 'bottom').
const feedClamp = (item) => (item.p.feed === 'bottom' ? item.p.clamps.length - 1 : 0);
const outClamp = (item) => (item.p.feed === 'bottom' ? 0 : item.p.clamps.length - 1);
// Clamp a jumper bridges: every clamp of a through block is one potential, a fuse or diode block
// is bridged on its infeed.
const jumperClamp = (item) => (THROUGH.has(item.p.part) ? 0 : feedClamp(item));
// Supply outputs and earth points of the project with the potential they carry.
const POTENTIALS = (W.project && W.project.potentials) || {};

function collectTerminals(calc) {
  const items = [];
  calc.rails.forEach((rail) => rail.placed.forEach((p, index) => {
    if (p.kind === 'part' && CLAMP_COUNT[p.part]) items.push({ rail: rail.id, index, p });
  }));
  return items;
}

function pinMap(data) {
  const pins = new Map();
  data.devices.forEach((d) => d.pins.forEach((p) => pins.set(`${d.id}.${p.id}`, Object.assign({ kind: 'term' }, p, { dev: d.id }))));
  return pins;
}

const devOf = (ref) => ref.slice(0, ref.indexOf('.'));
const pinOf = (ref) => ref.slice(ref.indexOf('.') + 1);

// Every conductor end on a terminal ref: single wires, cores of 'cores' cables, and cores of
// 'bundle' cables that name the terminal they land on (model.js gives those their own clamp).
function collectEnds(data, refs) {
  const ends = [];
  const anchors = [];
  const add = (ref, other, src) => { if (refs.has(devOf(ref))) ends.push(Object.assign({ ref, other }, src)); };
  data.wires.forEach((w) => {
    const src = { tag: `wire ${w.id}`, type: 'wire', mm2: Number(w.mm2), color: w.color, fn: w.fn };
    add(w.from, w.to, src);
    add(w.to, w.from, src);
  });
  data.cables.forEach((c) => {
    if (c.mode === 'cores') {
      c.cores.forEach((k) => {
        const src = { tag: `${c.id}/${k.core}`, type: 'core', mm2: Number(k.mm2), color: k.color, fn: k.fn };
        add(k.from, k.to, src);
        add(k.to, k.from, src);
      });
      return;
    }
    const near = [c.from, c.to].find((r) => r && refs.has(devOf(r)));
    if (near) anchors.push({ ref: near, tag: c.id });
    (c.cores || []).forEach((k) => {
      if (!k.to) return;
      const far = near === c.from ? c.to : c.from;
      add(k.to, far, { tag: `${c.id}/${k.core}`, type: 'bundle core', mm2: Number(k.mm2), color: 'CORE', fn: k.fn });
    });
  });
  return { ends, anchors };
}

function checkFormat(items, pins, extras, errors) {
  const tokens = new Map();
  items.forEach(({ rail, index, p }) => {
    const where = `${rail} #${index} -${p.ref} ${p.part} '${p.term}'`;
    if (!Array.isArray(p.clamps) || !p.clamps.length) {
      errors.push(`${where}: no clamps`);
      return;
    }
    if (p.clamps.length !== CLAMP_COUNT[p.part]) errors.push(`${where}: ${p.clamps.length} clamps, the part has ${CLAMP_COUNT[p.part]}`);
    p.clamps.forEach((entry, k) => {
      if (entry === '') return;
      if (entry.startsWith('extra:')) {
        const id = entry.slice(6);
        if (!extras.has(id)) errors.push(`${where} clamp ${k}: '${entry}' is not a bomDefaults extra`);
        tokens.set(entry, (tokens.get(entry) || 0) + 1);
        return;
      }
      const pin = pins.get(`${p.ref}.${entry}`);
      if (!pin) errors.push(`${where} clamp ${k}: unknown pin ${p.ref}.${entry}`);
      else if (pin.kind !== 'term') errors.push(`${where} clamp ${k}: ${p.ref}.${entry} is a ${pin.kind} pin, not a terminal clamp`);
    });
  });
  tokens.forEach((n, token) => { if (n !== 2) errors.push(`'${token}' is listed on ${n} clamps; a bridge wire has two ends`); });
}

function assignEnds(items, ends) {
  const slots = [];
  items.forEach((item) => item.p.clamps.forEach((entry, k) => slots.push({ item, k, entry, ends: [] })));
  const unmapped = [];
  const overflow = [];
  const twins = [];
  ends.forEach((end) => {
    const dev = devOf(end.ref);
    const pin = pinOf(end.ref);
    const candidates = slots.filter((s) => s.item.p.ref === dev && s.entry === pin);
    if (!candidates.length) {
      unmapped.push(end);
      return;
    }
    const free = candidates.find((s) => s.ends.length === 0);
    if (free) {
      free.ends.push(end);
      return;
    }
    // One clamp takes one ferrule; a twin ferrule holds two conductors of the same size.
    const twin = candidates.find((s) => s.ends.length === 1 && s.ends[0].mm2 === end.mm2 && end.type !== 'bundle core' && s.ends[0].type !== 'bundle core');
    if (twin) {
      twin.ends.push(end);
      twins.push(twin);
      return;
    }
    candidates[0].ends.push(end);
    if (!overflow.includes(candidates[0])) overflow.push(candidates[0]);
  });
  slots.filter((s) => s.entry.startsWith('extra:')).forEach((s) => {
    const mate = slots.find((o) => o !== s && o.entry === s.entry);
    s.ends.push({ tag: s.entry, type: 'extra', mm2: null, other: mate ? `${mate.item.p.ref} ${mate.item.p.term} clamp ${mate.k}` : '?' });
  });
  return { slots, unmapped, overflow, twins };
}

function jumperGroups(calc, items, bomExtras, errors) {
  const groups = new Map();
  items.forEach((item) => (item.p.jumper || []).forEach((key) => {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }));
  const result = [];
  groups.forEach((members, key) => {
    const refs = new Set(members.map((m) => m.p.ref));
    const pitches = new Set(members.map((m) => String(m.p.w)));
    const rails = new Set(members.map((m) => m.rail));
    if (members.length < 2) errors.push(`jumper ${key}: on ${members.length} item`);
    if (refs.size > 1) errors.push(`jumper ${key}: mixes refs ${[...refs].join(', ')}`);
    if (pitches.size > 1) errors.push(`jumper ${key}: mixes pitches ${[...pitches].join(', ')}`);
    if (rails.size > 1) errors.push(`jumper ${key}: spans rails ${[...rails].join(', ')}`);
    const sorted = members.slice().sort((a, b) => a.index - b.index);
    const rail = calc.rails.find((r) => r.id === sorted[0].rail);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1];
      const b = sorted[i];
      const touching = Math.abs(a.p.x + a.p.w - b.p.x) < 0.01;
      if (b.index !== a.index + 1 || !touching) {
        const between = rail.placed.slice(a.index + 1, b.index).map((x) => x.part || x.ref || x.kind).join(', ') || 'a gap';
        errors.push(`jumper ${key}: -${a.p.ref} '${a.p.term}' and '${b.p.term}' are not neighbours (${between} between)`);
      }
    }
    const pitch = [...pitches][0];
    const series = LIB[sorted[0].p.part] ? LIB[sorted[0].p.part].jumper : null;
    if (!series) errors.push(`jumper ${key}: no push-in jumper known for pitch ${pitch} mm`);
    const part = series ? `${series}${String(members.length).padStart(2, '0')}` : '?';
    result.push({ key, part, pitch: Number(pitch), ref: sorted[0].p.ref, rail: sorted[0].rail, items: sorted.map((m) => ({ index: m.index, term: m.p.term, part: m.p.part, x: m.p.x, bridges: THROUGH.has(m.p.part) ? 'all clamps' : `clamp ${jumperClamp(m)} (${POSITIONS[CLAMP_COUNT[m.p.part]][jumperClamp(m)]})` })) });
  });
  const counts = {};
  result.forEach((g) => { counts[g.part] = (counts[g.part] || 0) + 1; });
  const bom = {};
  Object.keys(counts).forEach((part) => {
    const extra = bomExtras.find((x) => x.id === `jumper-${part}`);
    bom[part] = { groups: counts[part], bomQty: extra ? extra.qty : null };
    if (!extra) errors.push(`jumper part ${part}: no bomDefaults extra 'jumper-${part}'`);
    else if (extra.qty !== counts[part]) errors.push(`jumper part ${part}: ${counts[part]} on the rails, BOM extra qty ${extra.qty}`);
  });
  bomExtras.filter((x) => /^jumper-/.test(x.id) && !counts[x.id.slice(7)]).forEach((x) => errors.push(`BOM extra ${x.id} (qty ${x.qty}) has no jumper on the rails`));
  const shared = items.filter((i) => (i.p.jumper || []).length > 1).map((i) => `${i.rail} #${i.index} -${i.p.ref} '${i.p.term}': ${i.p.jumper.join(' + ')}`);
  return { groups: result, bom, shared };
}

// Union-find over clamps, pins and conductors: shows which potential each block carries and
// catches a mapping that would short two supplies or bypass a fuse or the diode.
function electrical(data, pins, items, slots, jumpers, errors) {
  const parent = new Map();
  const find = (a) => {
    if (!parent.has(a)) parent.set(a, a);
    let r = a;
    while (parent.get(r) !== r) r = parent.get(r);
    parent.set(a, r);
    return r;
  };
  const union = (a, b) => { parent.set(find(a), find(b)); };
  const slotNode = (item, k) => `${item.rail}#${item.index}/${k}`;
  // Factory connectors (one pin, several cores) must not join their cores.
  const endNode = (ref, tag) => {
    const pin = pins.get(ref);
    return pin && pin.kind === 'conn' ? `${ref}#${tag}` : ref;
  };
  slots.forEach((s) => {
    if (s.entry === '') return;
    union(slotNode(s.item, s.k), s.entry.startsWith('extra:') ? s.entry : `${s.item.p.ref}.${s.entry}`);
  });
  items.forEach((item) => {
    if (THROUGH.has(item.p.part)) item.p.clamps.forEach((_, k) => union(slotNode(item, 0), slotNode(item, k)));
  });
  jumpers.groups.forEach((g) => {
    const members = items.filter((i) => (i.p.jumper || []).includes(g.key));
    members.forEach((m) => union(slotNode(members[0], jumperClamp(members[0])), slotNode(m, jumperClamp(m))));
  });
  data.wires.forEach((w) => union(endNode(w.from, `wire ${w.id}`), endNode(w.to, `wire ${w.id}`)));
  data.cables.filter((c) => c.mode === 'cores').forEach((c) => c.cores.forEach((k) => {
    const tag = `${c.id}/${k.core}`;
    union(endNode(k.from, tag), endNode(k.to, tag));
  }));

  const labels = new Map();
  const label = (node, text) => {
    const r = find(node);
    if (!labels.has(r)) labels.set(r, new Set());
    labels.get(r).add(text);
  };
  Object.entries(POTENTIALS).forEach(([ref, text]) => label(ref, text));
  items.filter((i) => FUSES.has(i.p.part)).forEach((i) => label(slotNode(i, outClamp(i)), `${i.p.ref} ${i.p.term.split(' ')[0]} out`));
  labels.forEach((set) => { if (set.size > 1) errors.push(`short: one potential carries ${[...set].join(' + ')}`); });
  items.filter((i) => !THROUGH.has(i.p.part)).forEach((i) => {
    if (find(slotNode(i, 0)) === find(slotNode(i, 1))) errors.push(`-${i.p.ref} '${i.p.term}' (${i.p.part}): both clamps on one potential, the component is bypassed`);
    if (DIODES.has(i.p.part) && i.p.clamps.some((e) => e === '')) errors.push(`-${i.p.ref} '${i.p.term}': diode with an empty clamp`);
  });
  // A fuse terminal is fed on its infeed clamp from a supply, directly or through its jumper,
  // and something must leave its output; otherwise the load side is fed unfused.
  items.filter((i) => FUSES.has(i.p.part)).forEach((i) => {
    const input = labels.get(find(slotNode(i, feedClamp(i))));
    if (!input || ![...input].some((t) => t.startsWith('L+'))) errors.push(`-${i.p.ref} '${i.p.term}': fuse input is not fed from an L+ supply`);
    if (i.p.clamps[outClamp(i)] === '') errors.push(`-${i.p.ref} '${i.p.term}': nothing leaves the fuse output`);
  });
  const netOf = (item, k) => {
    const set = labels.get(find(slotNode(item, k)));
    return set ? [...set].join(' + ') : 'unlabelled';
  };
  return { netOf };
}

function describeEnd(e) {
  if (e.type === 'extra') return `${e.tag} (bridge wire, other end: ${e.other})`;
  const size = Number.isFinite(e.mm2) ? `${e.mm2} mm²` : '';
  return `${e.tag} [${e.type}] ${size} ${e.color || ''} -> ${e.other} (${e.fn})`.replace(/\s+/g, ' ');
}

function main() {
  const asJson = process.argv.includes('--json');
  const calc = W.cabinetCalc.compute(W.cabinet);
  const items = collectTerminals(calc);
  const pins = pinMap(W.data);
  const extras = new Set(W.bomDefaults.extras.map((x) => x.id));
  const refs = new Set(items.map((i) => i.p.ref));
  const errors = [];

  checkFormat(items, pins, extras, errors);
  const { ends, anchors } = collectEnds(W.data, refs);
  const { slots, unmapped, overflow, twins } = assignEnds(items, ends);
  unmapped.forEach((e) => errors.push(`unmapped end: ${e.ref} ${describeEnd(e)}`));
  overflow.forEach((s) => errors.push(`over capacity: -${s.item.p.ref} '${s.item.p.term}' clamp ${s.k} (${s.entry}): ${s.ends.map((e) => e.tag).join(', ')}`));
  const jumpers = jumperGroups(calc, items, W.bomDefaults.extras, errors);
  const { netOf } = electrical(W.data, pins, items, slots, jumpers, errors);

  const unusedPins = slots.filter((s) => s.entry && !s.entry.startsWith('extra:') && !s.ends.length).map((s) => `${s.item.p.ref}.${s.entry}`);
  const listed = new Set(slots.filter((s) => s.entry).map((s) => `${s.item.p.ref}.${s.entry}`));
  const notInClamps = [...pins.entries()].filter(([ref, p]) => refs.has(p.dev) && !listed.has(ref)).map(([ref, p]) => `${ref} (${p.kind}${anchors.some((a) => a.ref === ref) ? `, anchor of bundle ${anchors.filter((a) => a.ref === ref).map((a) => a.tag).join(', ')}` : ''})`);
  const splitPins = [...new Set(ends.map((e) => e.ref))].filter((ref) => new Set(slots.filter((s) => s.ends.some((e) => e.ref === ref)).map((s) => `${s.item.index}/${s.k}`)).size > 1);

  const table = items.map((item) => ({
    rail: item.rail,
    index: item.index,
    ref: item.p.ref,
    part: item.p.part,
    term: item.p.term,
    x: Math.round(item.p.x * 10) / 10,
    w: item.p.w,
    jumper: item.p.jumper || [],
    potential: THROUGH.has(item.p.part) ? netOf(item, 0) : item.p.clamps.map((_, k) => netOf(item, k)).join(' | '),
    clamps: item.p.clamps.map((entry, k) => {
      const slot = slots.find((s) => s.item === item && s.k === k);
      return { k, position: POSITIONS[item.p.clamps.length] ? POSITIONS[item.p.clamps.length][k] : String(k), entry, ends: slot.ends.map((e) => ({ tag: e.tag, type: e.type, mm2: e.mm2, color: e.color || null, other: e.other, fn: e.fn || null })) };
    })
  }));

  const summary = {
    terminalItems: items.length,
    clamps: slots.length,
    ends: ends.length,
    unmapped: unmapped.length,
    overCapacity: overflow.length,
    twinFerrules: twins.length,
    errors
  };

  if (asJson) {
    console.log(JSON.stringify({ summary, items: table, jumpers: jumpers.groups, jumperBom: jumpers.bom, unusedPins, notInClamps, bundleAnchors: anchors }, null, 1));
  } else {
    table.forEach((t) => {
      console.log(`${t.rail} #${t.index} -${t.ref} ${t.part} '${t.term}' x ${t.x}${t.jumper.length ? `  jumper ${t.jumper.join(' + ')}` : ''}  [${t.potential}]`);
      t.clamps.forEach((c) => {
        const what = c.entry === '' ? '(empty)' : c.entry;
        const load = c.ends.length ? c.ends.map(describeEnd).join(' ; ') : (c.entry ? 'no conductor' : '');
        console.log(`    ${c.position.padEnd(12)} ${what.padEnd(18)} ${load}`);
      });
    });
    console.log('');
    console.log(`ends on terminal refs: ${ends.length} (${ends.filter((e) => e.type === 'wire').length} wire, ${ends.filter((e) => e.type === 'core').length} core, ${ends.filter((e) => e.type === 'bundle core').length} bundle core); clamps ${slots.length}`);
    console.log(`unmapped ends: ${unmapped.length ? unmapped.map((e) => `${e.ref} ${e.tag}`).join(', ') : 'none'}`);
    console.log(`clamps over capacity: ${overflow.length ? overflow.map((s) => `-${s.item.p.ref} '${s.item.p.term}' ${s.k}`).join(', ') : 'none'}`);
    console.log(`twin ferrules: ${twins.length ? twins.map((s) => `-${s.item.p.ref} '${s.item.p.term}' ${s.k}`).join(', ') : 'none'}`);
    console.log(`pins on several clamps that carry conductors: ${splitPins.length ? splitPins.join(', ') : 'none'}`);
    console.log(`pins in clamps without a conductor: ${unusedPins.length ? unusedPins.join(', ') : 'none'}`);
    console.log(`pins of the terminal refs in no clamp: ${notInClamps.length ? notInClamps.join(', ') : 'none'}`);
    console.log('jumpers:');
    jumpers.groups.forEach((g) => console.log(`    ${g.key.padEnd(9)} ${g.part}  pitch ${g.pitch}  ${g.rail} -${g.ref}: ${g.items.map((i) => `#${i.index} '${i.term}' (${i.bridges})`).join(' + ')}`));
    console.log(`    items in two jumpers (one jumper per slot): ${jumpers.shared.length ? jumpers.shared.join('; ') : 'none'}`);
    console.log(`    BOM: ${Object.entries(jumpers.bom).map(([part, b]) => `${part} ${b.groups} on the rails / BOM qty ${b.bomQty}`).join(', ')}`);
    console.log(`errors: ${errors.length ? '\n    ' + errors.join('\n    ') : 'none'}`);
  }
  process.exitCode = errors.length ? 1 : 0;
}

main();
