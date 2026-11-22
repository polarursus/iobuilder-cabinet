// Checks that the engine names no designation of the project: every device, cable, rail, duct,
// wall and free item ref of the project (CABINET_PROJECT, default projects/lh-poc) is searched
// as a whole word in engine/*.js, comments included. Usage: node tools/check-engine-names.js
// (exit code 1 when a name is found)
'use strict';

const fs = require('fs');
const path = require('path');
const modules = require('./lib/modules.js');

const W = modules.load(['data.js', 'cabinet.js']);
const names = new Set();
const add = (v) => { if (typeof v === 'string' && /^[A-Z]{1,3}\d+$/.test(v)) names.add(v); };
W.data.devices.forEach((d) => add(d.id));
(W.data.cables || []).forEach((c) => add(c.id));
(W.data.wires || []).forEach((w) => { add(w.from && w.from.split('.')[0]); add(w.to && w.to.split('.')[0]); });
const cab = W.cabinet;
(cab.rails || []).forEach((r) => { add(r.id); (r.items || []).forEach((i) => add(i.ref)); });
(cab.ducts || []).forEach((d) => add(d.id));
['free', 'walls', 'top', 'door', 'outside', 'panels', 'fixings'].forEach((k) => (cab[k] || []).forEach((x) => { add(x.ref); add(x.id); }));

const word = new RegExp(`(?<![A-Za-z0-9])-?(${[...names].sort((a, b) => b.length - a.length).join('|')})(?![A-Za-z0-9])`);
const dir = path.join(modules.ROOT, 'engine');
const hits = [];
fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().forEach((f) => {
  fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((line, i) => {
    const m = line.match(word);
    if (m) hits.push(`engine/${f}:${i + 1}: ${m[1]}: ${line.trim().slice(0, 120)}`);
  });
});
console.log(`project names searched: ${names.size}; found in the engine: ${hits.length ? `\n  ${hits.join('\n  ')}` : 'none'}`);
process.exitCode = hits.length ? 1 : 0;
