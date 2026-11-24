#!/usr/bin/env node
'use strict';
// Engineering readout of a project's arrival (scenery.js arrival, engine/arrival-sim.js): the
// aircraft taxiing along its path and the camera head tracking the tyres in turn. Prints the
// path, the speeds, the head angle over time and the peaks against the travel and the planning
// rate. Usage: node tools/arrival-report.js [projects/<id>] [--csv] [--no-photo]
// With an orthophoto (scenery.js ortho) the stands it shows an aircraft on are taken, as in the
// page; --no-photo takes them by the occupancy rule instead.
const fs = require('fs');
const path = require('path');

const project = process.argv.find((a) => a.startsWith('projects/')) || 'projects/lh-mvp';
process.env.CABINET_PROJECT = project;
const modules = require('./lib/modules');
const W = modules.load(['tower-params.js', 'tower-sight.js', 'scenery.js', 'osm-site.js', 'site-terrain.js', 'site-ortho.js', 'building-roof.js', 'osm-build.js', 'scenery-traffic.js', 'arrival-occlusion.js', 'arrival-sim.js']);
const S = W.scenery;
const raw = JSON.parse(fs.readFileSync(path.join(modules.ROOT, S.osm.file), 'utf8'));
const features = W.osmSite.parse(raw, S.location, S.north, S.osm.radius || 2000);
const nl = Math.hypot(S.north[0], S.north[1]);
const n = [S.north[0] / nl, S.north[1] / nl];
const e = [-n[1], n[0]];
const plan = (E, N) => [(E * e[0] + N * n[0]) * 1000, (E * e[1] + N * n[1]) * 1000];
const toEN = (x, z) => [(x * e[0] + z * e[1]) / 1000, (x * n[0] + z * n[1]) / 1000];
let height = () => 0;
if (S.terrain) {
  const tf = path.join(modules.ROOT, S.terrain.file);
  const bin = fs.readFileSync(tf.replace(/\.json$/, '.bin'));
  const T = W.siteTerrain.fromBuffers(JSON.parse(fs.readFileSync(tf, 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), S.location);
  height = T.plan(S.north);
}
// the orthophoto's levels (scenery.js ortho, decoded by Python's PIL): the stands it shows taken
let photo = null;
if (S.ortho && W.siteOrtho && !process.argv.includes('--no-photo')) {
  const hf = path.join(modules.ROOT, S.ortho.file);
  const header = JSON.parse(fs.readFileSync(hf, 'utf8'));
  const decode = 'import sys\nfrom PIL import Image\nsys.stdout.buffer.write(Image.open(sys.argv[1]).convert("RGB").tobytes())';
  const levels = header.levels.map((lv) => ({
    data: require('child_process').execFileSync('python3', ['-I', '-c', decode, path.join(path.dirname(hf), lv.file)], { maxBuffer: 64 << 20 }),
    size: lv.size, half: lv.half, channels: 3
  }));
  // the levels' centre seen from the current location (a placement saved since the last build)
  const k = (Math.PI / 180) * 6378137;
  const shift = header.site ? [(header.site.lon - S.location.lon) * k * Math.cos((S.location.lat * Math.PI) / 180), (header.site.lat - S.location.lat) * k] : [0, 0];
  const sample = W.siteOrtho.sampler(levels, shift);
  photo = (x, z) => sample(...toEN(x, z));
}
// the buildings measured from the surface model (scenery.js terrain.buildings), as in the page
const measured = S.terrain && S.terrain.buildings && fs.existsSync(path.join(modules.ROOT, S.terrain.buildings))
  ? JSON.parse(fs.readFileSync(path.join(modules.ROOT, S.terrain.buildings), 'utf8')).buildings : null;
const P = W.towerParams;
const sight = W.towerSight;
const camera = { lens: W.site.lensHeight, travel: P.travel, over: P.limits.over, rate: 100, halfV: sight.halfV, halfH: sight.halfH, blocked: sight.blocked };
const occluded = W.arrivalOcclusion.create({
  buildings: W.osmBuild.solids(features, S.osm, height, measured),
  stands: W.sceneryTraffic.stands(features, S.osm.traffic, photo),
  height, aircraft: { wheelbase: S.arrival.aircraft.wheelbase, track: 7.59 }
});
const o = W.arrivalSim.configure({ spec: S.arrival, features, plan, height, camera, occluded, location: S.location });
const r = W.arrivalSim.run(o);
const sm = r.summary;
const f1 = (v) => (v === null || v === undefined ? '-' : v.toFixed(1));
const bearing = (x, z) => {
  const [E, N] = toEN(x, z);
  return ((Math.atan2(E, N) * 180) / Math.PI + 360) % 360;
};
if (process.argv.includes('--csv')) {
  console.log('t,s,v_kt,target,head,cmd,rate,accel,dist,elev,fill,in_sector,in_field');
  r.samples.forEach((x, i) => {
    if (i % 4) return;
    console.log([x.t.toFixed(2), x.s.toFixed(1), (x.v / W.arrivalSim.KT).toFixed(1), x.target, x.head.toFixed(2), x.cmd.toFixed(2), x.rate === null ? '' : x.rate.toFixed(2), x.accel === null ? '' : x.accel.toFixed(2), x.dist.toFixed(1), x.elev.toFixed(3), x.fill.toFixed(3), x.inSector ? 1 : 0, x.inField ? 1 : 0].join(','));
  });
  process.exit(0);
}
console.log(`Home bearing ${S.home} deg, sector ${S.home - 90}..${S.home + 90} deg true (head +90 at ${(S.home - 90 + 360) % 360}, -90 at ${(S.home + 90) % 360}); limit switches at +-${P.travel + P.limits.over} deg`);
console.log(`Field ${(2 * sight.halfH).toFixed(2)} x ${(2 * sight.halfV).toFixed(2)} deg, lens ${W.site.lensHeight} mm above the site ground (DGM ${S.terrain ? 'on' : 'off'})`);
console.log(`Path ${sm.length.toFixed(0)} m in ${sm.duration.toFixed(1)} s, ${(sm.speedRange[0] / W.arrivalSim.KT).toFixed(1)}..${(sm.speedRange[1] / W.arrivalSim.KT).toFixed(1)} kt, tightest radius ${sm.minRadius.toFixed(0)} m`);
const first = r.samples[0];
const last = r.samples[r.samples.length - 1];
console.log(`  from E ${toEN(...first.nose).map((v) => v.toFixed(0)).join(' N ')} (bearing ${bearing(...first.nose).toFixed(0)}) to E ${toEN(...last.nose).map((v) => v.toFixed(0)).join(' N ')} (bearing ${bearing(...last.nose).toFixed(0)})`);
console.log(`Head angle ${f1(sm.headRange[0])}..${f1(sm.headRange[1])} deg`);
console.log(`Peak rate ${f1(sm.peakRate)} deg/s (${sm.peakRateAt ? `${sm.peakRateAt.target} at t ${sm.peakRateAt.t.toFixed(1)} s, ${sm.peakRateAt.dist.toFixed(0)} m` : '-'}) against the planning ${camera.rate} deg/s${sm.overRate ? ': OVER' : ''}`);
console.log(`Peak acceleration ${f1(sm.peakAccel)} deg/s2 (${sm.peakAccelAt ? `${sm.peakAccelAt.target} at t ${sm.peakAccelAt.t.toFixed(1)} s` : '-'})`);
Object.entries(sm.perTyre).forEach(([k, v]) => console.log(`  ${k}: tracked ${f1(v.from)}..${f1(v.to)} s, in view ${f1(v.inView)} s (without buildings ${f1(v.inViewNoBuildings)} s), closest ${f1(v.closest)} m, fill at most ${(v.fillAtClosest * 100).toFixed(0)} % of the frame height, centre ${v.elevRange ? `${v.elevRange[0].toFixed(2)}..${v.elevRange[1].toFixed(2)}` : '-'} deg against the +-${sight.halfV.toFixed(2)} deg field${v.lowEdgeOut > 0 ? `; the lower edge is outside the field for ${v.lowEdgeOut.toFixed(1)} s${S.arrival.notes && S.arrival.notes.lowerEdge ? `: ${S.arrival.notes.lowerEdge}` : ''}` : ''}`));
sm.slews.forEach((x) => console.log(`  switch ${x.from} -> ${x.to} at ${x.t.toFixed(1)} s: ${x.jump.toFixed(1)} deg, ${x.time.toFixed(2)} s at ${camera.rate} deg/s`));
sm.edges.forEach((x) => console.log(`  the nose wheel ${x.leaves ? 'leaves' : 'enters'} the sector at t ${x.t.toFixed(1)} s, ${x.s.toFixed(0)} m along, E ${toEN(...x.at).map((v) => v.toFixed(0)).join(' N ')} (head ${x.head.toFixed(1)} deg)`));
console.log(`In view (in sector, in the vertical field, head on target, sight clear): ${f1(sm.inView)} s of ${sm.duration.toFixed(1)} s; without buildings ${f1(sm.inViewNoBuildings)} s; without any occlusion ${f1(sm.inViewGeometric)} s`);
sm.occluded.forEach((x) => {
  const bld = x.kind === 'building' ? ` ${x.id}${x.name ? ` (${x.name})` : ''}, roof ${x.height.toFixed(1)} m where the sight meets it${x.measured ? ' (measured)' : ' (rule)'}` : x.kind === 'aircraft' ? ` ${x.id === 'arriving' ? 'the arriving aircraft itself' : `on stand line ${x.id}`}` : '';
  console.log(`  ${x.target} hidden ${x.from.toFixed(1)}..${x.to.toFixed(1)} s by ${x.kind}${bld}`);
});
