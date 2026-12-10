'use strict';

// The lh-mvp ports against the built free-space map (node tools/fitgen-space.js first).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const dir = path.join(ROOT, 'projects', 'lh-mvp', 'fittings', 'out', 'space');
const D2R = Math.PI / 180;

test('every lh-mvp port opens into free space of its frame', { skip: !fs.existsSync(path.join(dir, 'space.json')) && 'no space map' }, () => {
  const { Space } = require('../space.js');
  const sp = Space.load(dir);
  const ports = require(path.join(ROOT, 'projects', 'lh-mvp', 'fittings', 'ports.js'));
  for (const p of ports) {
    const s = p.shape;
    const pts = [];
    if (s.kind === 'circle' || s.kind === 'rect') {
      // 30 mm on the duct's side of the port (past the 19 mm lining at a wall stub): along
      // +normal for an inlet, -normal for an outlet.
      const k = p.role === 'inlet' ? 30 : -30;
      pts.push(p.centre.map((v, i) => v + k * p.normal[i]));
    } else if (s.kind === 'arcs') {
      const dy = p.role === 'inlet' ? 6 : -6;
      s.arcs.forEach(([a, b]) => { const ph = (a + b) / 2 * D2R; const r = (s.r0 + s.r1) / 2; pts.push([r * Math.sin(ph), p.y + dy, r * Math.cos(ph)]); });
    } else if (s.kind === 'zone') {
      let found = null;
      for (let y = s.y[0]; y <= s.y[1] && !found; y += 2) for (let r = s.r[0]; r <= s.r[1] && !found; r += 2) for (let ph = 0; ph < 360 && !found; ph += 5) {
        const q = [r * Math.sin(ph * D2R), y, r * Math.cos(ph * D2R)];
        if (sp.free(p.frame, ...q)) found = q;
      }
      assert.ok(found, `${p.id}: no free cell in its zone`);
      continue;
    }
    pts.forEach((q) => assert.ok(sp.free(p.frame, ...q), `${p.id}: ${q.map((v) => v.toFixed(1)).join(',')} not free (${JSON.stringify(sp.dist(p.frame, ...q))})`));
  }
});
