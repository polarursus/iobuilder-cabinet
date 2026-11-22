// The headless checks run by tools/run-checks.js: script, arguments, output format and the
// headline figures read from the output. Every script loads the js/ modules in Node.js, reads
// no saved state and writes no files.
'use strict';

const num = (re, text, group = 1) => {
  const m = text.match(re);
  return m ? Number(m[group]) : null;
};

// Lines listed under "<label>:" (indented lines that follow it), or [] for "<label>: none".
function listAfter(text, label) {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => l.startsWith(`${label}:`));
  if (i < 0) return null;
  const rest = lines[i].slice(label.length + 1).trim();
  if (rest === 'none' || rest === 'no overlaps') return [];
  const out = [];
  for (let k = i + 1; k < lines.length && /^\s+\S/.test(lines[k]); k++) out.push(lines[k].trim());
  return out;
}

const count = (list) => (list ? list.length : null);

const CHECKS = [
  {
    name: 'clamps',
    title: 'Clamp mapping of the terminal blocks',
    script: 'tools/validate-clamps.js',
    args: [],
    headline: (out) => ({
      errors: count(listAfter(out, 'errors')),
      ends: num(/^ends on terminal refs: (\d+)/m, out),
      clamps: num(/; clamps (\d+)$/m, out),
      unmapped: count(listAfter(out, 'unmapped ends'))
    })
  },
  {
    name: 'schematic',
    title: 'Schematic set: coverage, self-check, text geometry',
    script: 'tools/schematic-check.js',
    args: [],
    headline: (out) => {
      const cov = out.match(/wires (\S+), cable cores (\S+), bundle cables (\S+)/);
      // Lines from the one starting with `from` up to the one starting with `to`.
      const block = (from, to) => {
        const s = `\n${out}`;
        const a = s.indexOf(`\n${from}`);
        if (a < 0) return [];
        const b = to ? s.indexOf(`\n${to}`, a + 1) : -1;
        return s.slice(a + 1, b < 0 ? undefined : b).split('\n');
      };
      return {
        errors: count(listAfter(out, 'errors')),
        warnings: count(listAfter(out, 'warnings')),
        unplacedEnds: count(listAfter(out, 'unplaced conductor ends')),
        geometryIssues: /^geometry: no overlaps$/m.test(out) ? 0 : block('geometry:').filter((l) => /^ {4}\S/.test(l)).length,
        pages: block('pages:', 'coverage').filter((l) => /^\s+\d+\s+\S/.test(l)).length,
        coverage: cov ? { wires: cov[1], cores: cov[2], bundles: cov[3] } : null
      };
    }
  },
  {
    name: 'map',
    title: 'Overview connection map geometry',
    script: 'tools/check-map.js',
    args: [],
    normalize: (out) => out.replace(/built in \d+ ms/, 'built in N ms'),
    headline: (out) => ({
      errors: /^errors: none$/m.test(out) ? 0 : num(/^errors \((\d+)\)/m, out),
      routes: num(/^routes (\d+) /m, out),
      crossings: num(/crossings (\d+)$/m, out),
      overlaps: num(/^overlaps (\d+)/m, out),
      touches: num(/touches (\d+)/, out),
      through: num(/through blocks or walls (\d+)/, out)
    })
  },
  {
    name: 'routes',
    title: '3D routes: orthogonal, tip to tip, in front of the plate, not through components',
    script: 'tools/audit/routes3d-all.js',
    args: ['.'],
    headline: (out) => ({
      routes: num(/^routes (\d+),/m, out),
      endpointMismatches: num(/endpoint mismatches (\d+)/, out),
      nonOrthogonal: num(/non-orthogonal segments (\d+)/, out),
      behindPlate: num(/behind the plate (\d+)/, out),
      outsideFarEnds: num(/outside far ends (\d+)/, out),
      farEndsWithoutStub: num(/inside far ends without stub (\d+)/, out),
      throughComponents: num(/segments through other components: (\d+)/, out),
      selfTest: /self-test through TB1: true/.test(out)
    })
  },
  {
    name: 'turnbacks',
    title: 'Conductor ends that turn back past their own terminal',
    script: 'tools/audit/uturn.js',
    args: ['.'],
    headline: (out) => ({
      ends: num(/^ends (\d+),/m, out),
      vertical: num(/leaving up or down (\d+)/, out),
      turningBack: num(/turning back (\d+)/, out)
    })
  },
  {
    name: 'stub-turns',
    title: 'Stub direction against the first route move',
    script: 'tools/audit/turns.js',
    args: ['.'],
    headline: (out) => ({
      ends: num(/^ends (\d+):/m, out),
      reversal: num(/reversal (\d+)/, out),
      sideways: num(/sideways (\d+)/, out),
      onward: num(/onward (\d+)/, out)
    })
  },
  {
    name: 'lengths',
    title: 'Route and cut length of every routed conductor and cable (cabinet-lengths.js)',
    script: 'tools/audit/lengths-test.js',
    args: ['.'],
    json: true,
    headline: (out) => {
      const d = JSON.parse(out);
      const c = Object.values(d.conductors);
      const k = Object.values(d.cables);
      const sum = (list, f) => Math.round(list.reduce((a, x) => a + x[f], 0) * 1000) / 1000;
      return {
        conductors: c.length,
        bridges: c.filter((x) => x.bridge).length,
        conductorCutM: sum(c, 'cut'),
        cables: k.length,
        cablesIncomplete: k.filter((x) => !x.complete).length,
        cableCutM: sum(k, 'cut')
      };
    }
  },
  {
    name: 'route-vs-data',
    title: '3D route of every conductor against its data.js length',
    script: 'tools/audit/audit.js',
    args: ['.'],
    json: true,
    headline: (out) => {
      const rows = Object.values(JSON.parse(out));
      return {
        conductors: rows.length,
        outside: rows.filter((r) => r.outside).length,
        unplacedFar: rows.filter((r) => r.unplacedFar).length
      };
    }
  },
  {
    name: 'clamp-optimiser',
    title: 'Shorter clamp orders the optimiser finds (-XD9 and -XD10 kept as assigned)',
    script: 'tools/audit/clampopt.js',
    args: ['.', 'XD9,XD10'],
    json: true,
    headline: (out) => {
      const list = JSON.parse(out);
      return { proposals: list.length, savedMm: list.reduce((a, x) => a + x.saved, 0), blocks: list.map((x) => `${x.ref} '${x.term}'`) };
    }
  }
];

module.exports = { CHECKS };
