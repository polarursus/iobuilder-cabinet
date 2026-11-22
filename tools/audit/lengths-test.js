// Prints the cabinet-lengths table of a root. Usage: node lengths-test.js <root>
const root = require('path').resolve(process.argv[2]);
global.window = global;
const modules = require(root + '/tools/lib/modules.js');
['data.js', 'cabinet.js', 'cabinet-calc.js', 'model.js', 'bom-defaults.js', 'cabinet3d.js', 'cabinet3d-terminals.js', 'cabinet-ends.js', 'cabinet3d-entries.js', 'cabinet3d-wires.js', 'cabinet3d-route.js', 'cabinet-lengths.js'].forEach((f) => require(modules.path(f)));
const t = global.Wiring.cabinetLengths.lengths();
const W = global.Wiring;
const out = { conductors: {}, cables: {} };
t.conductors.forEach((v, k) => { out.conductors[k] = v; });
t.cables.forEach((v, k) => { out.cables[k] = v; });
console.log(JSON.stringify(out));
