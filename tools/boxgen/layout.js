// Layout variants of the lh-mvp electrical box for the layout study (tools/boxgen-run.js).
// The 3D cabinet layout of cabinet.js gives the items (enclosure frame: x from the left wall,
// y up from the box bottom, z from the back wall). A variant keeps the mains row at the bottom
// under duct D6 and the climate unit's openings, the gland plate items and the door as drawn;
// it arranges the rest on the plate in two columns between D6 and D1, split by duct V2:
//   wide column    the control board block (-KF2 with -KF1) and the supply row (R2: -TB1,
//                  -TB2, -XD3, -TF1) stacked with duct D4 between them
//   narrow column  -KF5 on R1 (with box fan -GQ2 under it, optional) and the drive -TA1 with
//                  its clearances, stacked
// either column on either side (V1 runs on the side of the wide column's outer edge), the hose
// stub and the conduit stub heights on the tower-side wall, the cold supply path (a duct from
// an open mouth at the unit's cold outlet, a riser when the hose is outside the outlet's height,
// the filter cassette on it, the booster pair at the hose stub; the conduit stub always under the
// hose stub, so the warm return and the cold supply never cross) and the tower return (straight
// into the box, or a duct up the tower-side wall and along the top to the unit's intake) as
// lumped ducts, box fan -GQ3 at the top on the unit side, the baffle, and the heater -EB3 on the
// floor at the front.
//   GENES             gene list (every gene in 0..1)
//   variant(W, x)     -> { items, cold, ret, fans, baffle, heater, filter, boosters, genes,
//                          checks: { overlaps, overlapCm3, ioDuct, heaterNear, cableM, printedKg,
//                          fans, baffle, retDuct } }
//   baseline(W)       the drawn layout as a variant (for the model check)
'use strict';

const encBox = (it) => [it.box.min[0], it.box.max[0], it.box.min[1], it.box.max[1], it.box.min[2], it.box.max[2]];
const union = (list) => [0, 1, 2].flatMap((k) => [Math.min(...list.map((b) => b[2 * k])), Math.max(...list.map((b) => b[2 * k + 1]))]);

function items(W) {
  const model = W.cabinet3d.layout(W.cabinet, W.cabinetCalc.compute(W.cabinet), W.data.devices);
  return model.items.filter((it) => it.box && it.section !== 'site' && it.section !== 'wires');
}
const boxOfRef = (list, ref) => {
  const l = list.filter((it) => it.ref === ref).map(encBox);
  return l.length ? union(l) : null;
};

// Groups of items that move together; unnamed rail parts by their rail, standoffs by their device.
const GROUPS = {
  board: ['KF2', 'KF1', 'BT6'],
  iep: ['R1', 'KF5'],
  fan2: ['GQ2', 'GQ2-mount'],
  supply: ['R2', 'TB1', 'TB2', 'XD3', 'TF1'],
  drive: ['TA1', 'label-TA1'],
  fan3: ['GQ3', 'GQ3-mount'],
  hose: ['GQ1-seat', 'hose-nut', 'GQ1-gasket', 'GQ1', 'GQ4', 'GQ1-transition', 'hose-hole', 'hose-flange', 'hose-bulkhead-flange'],
  conduit: ['conduit-flange', 'braid-bond', 'XE2'],
  heater: ['EB3', 'label-EB3']
};
const RAIL_OF = { 'rail R1': 'iep', 'rail R2': 'supply' };
const DROPPED = ['cold-duct', 'cold-duct-riser', 'cold-baffle', 'ret-duct', 'ret-duct-foot', 'ret-duct-top', 'duct-lining', 'GQ1-cassette', 'GQ1-filter', 'duct-standoff', 'D1', 'V1', 'V2', 'V3', 'D4', 'D6'];
// The cold air baffle when a variant keeps it: 5 mm from the left lining 150 mm into the box,
// between the unit's cold outlet (top 528) and its intake (bottom 578).
const BAFFLE = [20, 170, 540, 545, 80, 326];
function groupOf(it) {
  const m = it.meta || {};
  if (it.kind === 'part' && !it.ref && RAIL_OF[m.where]) return RAIL_OF[m.where];
  const ref = it.ref || m.ref;
  if (it.section === 'walls' && ref === 'BL1') return null;
  return Object.keys(GROUPS).find((g) => GROUPS[g].includes(ref)) || null;
}

const GENES = [
  ['mirror', 'narrow column on the unit side'], ['boardTop', 'control board above the supply row'], ['iepTop', '-KF5 above the drive'],
  ['wideA', 'wide column gaps'], ['wideB', ''], ['wideC', ''], ['boardX', 'control board across its column'], ['supplyX', 'supply row across its column'],
  ['narrowA', 'narrow column gaps'], ['narrowB', ''], ['fan2', 'box fan -GQ2 under -KF5'], ['fan3', 'box fan -GQ3 at the unit intake'], ['baffle', 'cold air baffle'],
  ['hoseY', 'hose stub height'], ['hoseZ', 'hose stub towards the door'], ['conduitY', 'conduit stub height'], ['retDuct', 'tower return duct to the unit intake'], ['filterX', 'filter cassette along the duct'], ['heaterX', 'heater along the floor']
].map(([key, title]) => ({ key, title, lo: 0, hi: 1 }));

// Plate band between duct D6 (top 225) and duct D1 (bottom 735); minimum gaps in it.
const BAND = [225, 735];
const DUCT = 40;
const GAP = 15;
const COLD = { d: 110, h: 70, riserW: 70, mouthX: 80, x1: 485, z0: 145, zMax: 205 };
const UNIT_COLD = [368, 528];
const RET = { w: 40, h: 50, d: 60, top: 760, outX: 30, z0: 170 };
const FILTERS = { 'CUK 1919': { a: 194, b: 215, t: 30, dpPa: 28, atM3h: 41 } };
// The warm return stays under the cold supply (user 2026-12-11: the tower's supply opening is
// above its return opening and they cannot be swapped, so the hose and the conduit must not
// cross): the conduit stub's axis at least this far under the hose stub's (the hose seat's half
// width, the conduit stub's radius and a margin, as drawn before the study).
const STUB_GAP = 96;
const OPERATED = ['QB1', 'FA1', 'PG1', 'FB1', 'FC1', 'FC2', 'FC3', 'FC4', 'FC5', 'FC6'];
const SENSITIVE = { KF5: 50, TA1: 55, KF1: 70, TF1: 75, QA1: 70, QB1: 60, FA1: 60, PG1: 55, FB1: 60, FC1: 60, FC2: 60, FC3: 60, FC4: 60, FC5: 60, FC6: 60 };

const stick = (u, n) => {
  const out = [];
  let left = 1;
  for (let i = 0; i < n - 1; i++) { const w = left * u[i]; out.push(w); left -= w; }
  out.push(left);
  return out;
};
const moveBox = (b, dx, dy) => [b[0] + dx, b[1] + dx, b[2] + dy, b[3] + dy, b[4], b[5]];
const moved = (it, dx, dy) => Object.assign({}, it, { box: { min: [it.box.min[0] + dx, it.box.min[1] + dy, it.box.min[2]], max: [it.box.max[0] + dx, it.box.max[1] + dy, it.box.max[2]] } });
const ductItem = (proto, ref, b) => Object.assign({}, proto, { ref, box: { min: [b[0], b[2], b[4]], max: [b[1], b[3], b[5]] } });
const overlap = (a, b) => [0, 1, 2].reduce((v, k) => v * Math.max(0, Math.min(a[2 * k + 1], b[2 * k + 1]) - Math.max(a[2 * k], b[2 * k])), 1);
const touches = (a, b) => overlap(a, b) > 0;

function variant(W, x) {
  const g = Object.fromEntries(GENES.map((gn, i) => [gn.key, Math.min(1, Math.max(0, x[i]))]));
  const base = items(W);
  const ductProto = base.find((it) => it.kind === 'duct');
  const groups = {};
  const keep = [];
  base.forEach((it) => {
    if (DROPPED.includes(it.ref)) return;
    const k = groupOf(it);
    if (k) (groups[k] = groups[k] || []).push(it);
    else keep.push(it);
  });
  const extent = (k) => union(groups[k].filter((it) => it.kind !== 'clearance').map(encBox).concat(groups[k].filter((it) => it.kind === 'clearance').map(encBox)));
  const mirror = g.mirror >= 0.5;
  // Box fans only where the drawn layout still has them.
  const fan2 = g.fan2 >= 0.5 && !!groups.fan2;
  const fan3 = g.fan3 >= 0.5 && !!groups.fan3;
  // Columns across the plate (x 25..575): V1 40, wide 350, V2 40, narrow 120.
  const cols = mirror ? { narrow: [25, 145], v2: [145, 185], wide: [185, 535], v1: [535, 575] } : { v1: [25, 65], wide: [65, 415], v2: [415, 455], narrow: [455, 575] };
  const out = keep.slice();
  const place = (k, x0, y0) => {
    const e = extent(k);
    groups[k].forEach((it) => out.push(moved(it, x0 - e[0], y0 - e[2])));
    return moveBox(e, x0 - e[0], y0 - e[2]);
  };
  // Wide column: lower block, D4, upper block.
  const lower = g.boardTop >= 0.5 ? 'supply' : 'board';
  const upper = lower === 'board' ? 'supply' : 'board';
  const hL = extent(lower)[3] - extent(lower)[2];
  const hU = extent(upper)[3] - extent(upper)[2];
  const slackW = BAND[1] - BAND[0] - hL - hU - DUCT - 4 * GAP;
  const gw = stick([g.wideA, g.wideB, g.wideC], 4).map((s) => GAP + s * slackW);
  const yL = BAND[0] + gw[0];
  const yD4 = yL + hL + gw[1];
  const yU = yD4 + DUCT + gw[2];
  const xIn = (k, u) => {
    const w = extent(k)[1] - extent(k)[0];
    return cols.wide[0] + 5 + u * Math.max(0, cols.wide[1] - cols.wide[0] - 10 - w);
  };
  const boxes = {};
  boxes[lower] = place(lower, xIn(lower, lower === 'board' ? g.boardX : g.supplyX), yL);
  boxes[upper] = place(upper, xIn(upper, upper === 'board' ? g.boardX : g.supplyX), yU);
  // Narrow column: -KF5 (with -GQ2 under it) and the drive with its clearances.
  const iepH = extent('iep')[3] - extent('iep')[2];
  const fanH = fan2 ? extent('iep')[2] - extent('fan2')[2] : 0;
  const driveH = extent('drive')[3] - extent('drive')[2];
  const slackN = BAND[1] - BAND[0] - iepH - fanH - driveH;
  const gn = stick([g.narrowA, g.narrowB], 3).map((s) => Math.max(0, s * slackN));
  const iepTop = g.iepTop >= 0.5;
  const yFirst = BAND[0] + gn[0];
  const ySecond = yFirst + (iepTop ? driveH : iepH + fanH) + gn[1];
  const yIep = (iepTop ? ySecond : yFirst) + fanH;
  const yDrive = iepTop ? yFirst : ySecond;
  const cx = (k) => (cols.narrow[0] + cols.narrow[1]) / 2 - (extent(k)[1] - extent(k)[0]) / 2;
  boxes.iep = place('iep', cx('iep'), yIep);
  if (fan2) {
    const e = extent('fan2');
    const dx = boxes.iep[0] - extent('iep')[0];
    const dy = boxes.iep[2] - extent('iep')[2];
    groups.fan2.forEach((it) => out.push(moved(it, dx, dy)));
    boxes.fan2 = moveBox(e, dx, dy);
  }
  boxes.drive = place('drive', cx('drive'), yDrive);
  if (fan3) {
    groups.fan3.forEach((it) => out.push(it));
    boxes.fan3 = extent('fan3');
  }
  // Wire ducts: D1 at the top, D6 over the mains row, V1 (its fixed foot beside the mains row
  // and its run up the wide column's outer edge), V2 between the columns, D4 across the wide column.
  const ducts = {
    D1: [25, 575, 735, 775, 15, 75],
    D6: [65, 575, 185, 225, 15, 75],
    V1: [25, 65, 25, 185, 15, 75],
    V1up: [cols.v1[0], cols.v1[1], 225, 735, 15, 75],
    V2: [cols.v2[0], cols.v2[1], 225, 735, 15, 75],
    D4: [cols.wide[0], cols.wide[1], yD4, yD4 + DUCT, 15, 75]
  };
  Object.entries(ducts).forEach(([ref, b]) => out.push(ductItem(ductProto, ref, b)));
  // Hose and conduit stubs on the tower-side wall, moved from where the drawing has them (the
  // hose axis at the centre of its wall hole, the conduit axis at its flange's centre).
  const hoseY = 120 + g.hoseY * (700 - 120);
  const conduitY = 60 + g.conduitY * (720 - 60);
  const hole = boxOfRef(base, 'hose-hole');
  const flange = boxOfRef(base, 'conduit-flange');
  const dyHose = hoseY - (hole[2] + hole[3]) / 2;
  // The hose stub's axis from the box mid depth (z 200) up to 90 mm towards the door: the booster
  // stack then stands in front of the narrow column's devices.
  const dzHose = g.hoseZ * 90;
  const dzMove = 200 + dzHose - (hole[4] + hole[5]) / 2;
  const dyCond = conduitY - (flange[2] + flange[3]) / 2;
  groups.hose.forEach((it) => {
    const m = moved(it, 0, dyHose);
    m.box.min[2] += dzMove;
    m.box.max[2] += dzMove;
    out.push(m);
  });
  groups.conduit.forEach((it) => out.push(moved(it, 0, dyCond)));
  const stack = moveBox(extent('hose'), 0, dyHose);
  stack[4] += dzMove;
  stack[5] += dzMove;
  const condParts = groups.conduit.map((it) => moveBox(encBox(it), 0, dyCond));
  // Solids on the plate and the walls, for the clearance of the lumped ducts.
  // (the booster stack, the conduit stub and the heater are placed against them, not in front of them)
  const own = GROUPS.hose.concat(GROUPS.conduit, GROUPS.heater);
  const solids = out.filter((it) => it.kind !== 'clearance' && it.kind !== 'plate' && it.ref !== 'lining' && it.section !== 'door' && it.section !== 'outside' && !own.includes(it.ref));
  const front = (fp) => solids.reduce((z, it) => {
    const b = encBox(it);
    return fp[0] < b[1] && b[0] < fp[1] && fp[2] < b[3] && b[2] < fp[3] && b[4] < 150 ? Math.max(z, b[5]) : z;
  }, 0);
  // Cold supply path.
  const filter = Object.assign({ id: 'CUK 1919' }, FILTERS['CUK 1919']);
  const y0 = hoseY - COLD.h / 2;
  const y1 = hoseY + COLD.h / 2;
  const riser = y0 < UNIT_COLD[0] || y1 > UNIT_COLD[1];
  const fpDuct = [COLD.mouthX, COLD.x1, y0, y1];
  const fpRiser = riser ? [COLD.mouthX, COLD.mouthX + COLD.riserW, Math.min(y0, UNIT_COLD[0]), Math.max(y1, UNIT_COLD[1])] : null;
  const zc = Math.max(COLD.z0 + dzHose, front(fpDuct) + 5, fpRiser ? front(fpRiser) + 5 : 0);
  const duct = [COLD.mouthX, COLD.x1, y0, y1, zc, zc + COLD.d];
  const cassW = filter.t + 8;
  const fx0 = COLD.mouthX + (riser ? COLD.riserW : 0) + 20 + g.filterX * (COLD.x1 - 40 - cassW - COLD.mouthX - (riser ? COLD.riserW : 0) - 20);
  // The cassette holds the duct's section and reaches towards the door (the filter slides out
  // there), set back as far as the door lining needs.
  const cassD = filter.b + 8;
  const cz0 = Math.max(zc + COLD.d + 5 - cassD, Math.min(zc - 7, 377 - cassD));
  const cassette = [fx0, fx0 + cassW, hoseY - (filter.a + 8) / 2, hoseY + (filter.a + 8) / 2, cz0, cz0 + cassD];
  const coldBody = [duct, stack, cassette].concat(fpRiser ? [[fpRiser[0], fpRiser[1], fpRiser[2], fpRiser[3], zc + 10, zc + COLD.d]] : []);
  const mouth = riser ? { box: [COLD.mouthX, COLD.mouthX + COLD.riserW, UNIT_COLD[0], UNIT_COLD[1], zc + 10, zc + COLD.d], side: '-x' } : { box: duct, side: '-x' };
  // Tower return: up the tower-side wall and along the top to the unit intake.
  const retDuct = g.retDuct >= 0.5;
  let ret = null;
  if (retDuct) {
    const fpUp = [580 - RET.w, 580, conduitY - 31, RET.top];
    const fpTop = [RET.outX, 580, RET.top - RET.h, RET.top];
    const zr = Math.max(RET.z0, front(fpUp) + 5, front(fpTop) + 5);
    const up = [fpUp[0], fpUp[1], fpUp[2], fpUp[3], zr, zr + RET.d];
    const top = [fpTop[0], fpTop[1], fpTop[2], fpTop[3], zr, zr + RET.d];
    ret = { body: [up, top], outlet: { box: top, side: '-x' } };
  }
  // Heater on the floor at the front.
  const hx = 84 + g.heaterX * (516 - 84);
  const dxHeat = hx - (extent('heater')[0] + extent('heater')[1]) / 2;
  groups.heater.forEach((it) => out.push(moved(it, dxHeat, 0)));
  const heatBody = moveBox(boxOfRef(groups.heater, 'EB3'), dxHeat, 0);
  heatBody[2] = 60;
  const baffle = g.baffle >= 0.5;
  if (baffle) out.push({ section: 'walls', kind: 'entry', ref: 'cold-baffle', box: { min: [BAFFLE[0], BAFFLE[2], BAFFLE[4]], max: [BAFFLE[1], BAFFLE[3], BAFFLE[5]] } });
  // Checks: overlaps of the moved and new solids with everything else, clearances kept free.
  const named = [];
  Object.entries(boxes).forEach(([k, b]) => named.push([k, b]));
  Object.entries(ducts).forEach(([k, b]) => named.push([`duct ${k}`, b]));
  coldBody.forEach((b, i) => named.push([`cold path ${i}`, b]));
  if (ret) ret.body.forEach((b, i) => named.push([`return duct ${i}`, b]));
  named.push(['heater', heatBody], ...condParts.map((b) => ['conduit stub', b]));
  if (baffle) named.push(['baffle', BAFFLE]);
  const mains = keep.filter((it) => it.section === 'plate' && it.kind !== 'entry' && it.kind !== 'plate').map(encBox);
  named.push(['mains row', union(mains)]);
  // The emergency stop's contact blocks reach 35 mm into the box from the door lining.
  named.push(['door -SF1', [440, 500, 570, 630, 345, 380]]);
  ['RF1', 'BL1', 'BG3'].forEach((ref) => {
    const it = out.find((i) => i.ref === ref && i.section === 'walls');
    if (it) named.push([`wall ${ref}`, encBox(it)]);
  });
  const clear = out.filter((it) => it.kind === 'clearance').map(encBox);
  const overlaps = [];
  let overlapCm3 = 0;
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i];
      const b = named[j];
      if ((a[0].startsWith('cold path') && b[0].startsWith('cold path')) || (a[0].startsWith('return duct') && b[0].startsWith('return duct'))) continue;
      if ((a[0] === 'conduit stub' && b[0].startsWith('return duct')) || (b[0] === 'conduit stub' && a[0].startsWith('return duct'))) continue;
      if (a[0].startsWith('duct') && b[0].startsWith('duct')) continue;
      // -GQ3's cradle posts stand in the duct channel under a cut lid.
      if ((a[0] === 'fan3' && b[0].startsWith('duct')) || (b[0] === 'fan3' && a[0].startsWith('duct'))) continue;
      if ((a[0] === 'iep' && b[0] === 'fan2') || (a[0] === 'fan2' && b[0] === 'iep')) continue;
      const v = overlap(a[1], b[1]);
      if (v > 0) { overlaps.push(`${a[0]} / ${b[0]}`); overlapCm3 += v / 1000; }
    }
    if (named[i][0] !== 'drive') clear.forEach((c) => { const v = overlap(named[i][1], c); if (v > 0 && !named[i][0].startsWith('duct')) { overlaps.push(`${named[i][0]} / drive clearance`); overlapCm3 += v / 1000; } });
    const b = named[i][1];
    if (b[0] < 20 || b[1] > 580 || b[2] < 0 || b[3] > 780 || b[5] > 377) {
      if (!named[i][0].startsWith('wall') && !named[i][0].startsWith('door') && named[i][0] !== 'conduit stub' && !named[i][0].startsWith('cold path 1')) { overlaps.push(`${named[i][0]} outside the free volume`); overlapCm3 += 50; }
    }
  }
  // The conduit stub under the hose stub.
  if (hoseY - conduitY < STUB_GAP) { overlaps.push('conduit stub not under the hose stub'); overlapCm3 += (STUB_GAP - (hoseY - conduitY)) * 10; }
  // The main switch, the SPD, the meter, the RCCB and the MCBs stay free to reach and see: the
  // heater never stands in front of them.
  out.filter((it) => OPERATED.includes(it.ref) && it.kind === 'device').forEach((it) => {
    const b = encBox(it);
    const w = Math.min(b[1], heatBody[1]) - Math.max(b[0], heatBody[0]);
    if (w > 0) { overlaps.push(`heater in front of -${it.ref}`); overlapCm3 += w * 10; }
  });
  // The duct reaches the booster transition only up to COLD.zMax (the transition takes the offset).
  if (zc > COLD.zMax + dzHose) { overlaps.push('cold duct pushed in front of the booster transition'); overlapCm3 += (zc - COLD.zMax - dzHose) * 10; }
  // The control board's I/O edge (its left side) faces a vertical duct within 50 mm.
  const bl = boxes.board[0];
  const vEdges = [cols.v1, cols.v2].map((c) => (c[1] <= bl ? bl - c[1] : Infinity));
  const ioDuct = Math.max(0, Math.min(...vEdges) - 50);
  // Heater protective distance: sensitive devices within 50 mm of its body or in its plume
  // (up to 300 mm over its outlet, 30 mm round its sides).
  const plume = [heatBody[0] - 30, heatBody[1] + 30, heatBody[3], heatBody[3] + 300, heatBody[4] - 50, 380];
  const near = [heatBody[0] - 50, heatBody[1] + 50, heatBody[2] - 50, heatBody[3] + 50, heatBody[4] - 50, 380];
  const heaterNear = out.filter((it) => SENSITIVE[it.ref] && it.kind === 'device' && (touches(encBox(it), plume) || touches(encBox(it), near))).map((it) => it.ref);
  // Cable runs between the blocks (Manhattan, m), weighted by the conductors between them.
  const c = (b) => [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2];
  const mainsC = [300, 105];
  const pts = { board: c(boxes.board), supply: c(boxes.supply), iep: c(boxes.iep), drive: c(boxes.drive), conduit: [600, conduitY], antenna: [86, 0], mains: mainsC };
  const d = (a, b) => (Math.abs(pts[a][0] - pts[b][0]) + Math.abs(pts[a][1] - pts[b][1])) / 1000;
  const cableM = d('mains', 'supply') + 1.5 * d('supply', 'board') + d('board', 'iep') + d('mains', 'drive') + 2 * d('drive', 'conduit') + 3 * d('board', 'conduit') + 0.5 * d('supply', 'antenna') + d('board', 'drive');
  // Printed parts (ASA, 2 mm walls; the baffle 5 mm; the cradles): kg.
  const shell = (b, along) => {
    const s = [b[1] - b[0], b[3] - b[2], b[5] - b[4]];
    const L = s[along];
    const p = 2 * (s[(along + 1) % 3] + s[(along + 2) % 3]);
    return L * p * 2e-3 * 1.07e-3;
  };
  const printedKg = shell(duct, 0) + (fpRiser ? shell(coldBody[3], 1) : 0) + (ret ? shell(ret.body[0], 1) + shell(ret.body[1], 0) : 0) + (baffle ? 150 * 246 * 5 * 1.07e-6 : 0) + (fan3 ? 0.05 : 0) + (fan2 ? 0.04 : 0);
  return {
    items: out, genes: g,
    cold: { body: coldBody, mouth },
    ret,
    fans: Object.assign({}, fan2 ? { GQ2: { from: '-y', to: '+y' } } : {}, fan3 ? { GQ3: { from: '+x', to: '-x' } } : {}),
    baffle, heater: true, heaterBody: heatBody, filter, boosters: 1,
    stubs: { hoseY, hoseZ: 200 + dzHose, conduitY },
    checks: { overlaps, overlapCm3, ioDuct, heaterNear, cableM, printedKg, fans: (fan2 ? 1 : 0) + (fan3 ? 1 : 0), baffle, retDuct }
  };
}

// The drawn layout: the cold path from the duct's open end (or its riser's face) at the unit
// outlet through the duct, the filter cassette and the booster pair to the hose stub; the return
// through the drawn return duct to the unit intake, or straight into the box; the box fans and
// the baffle it has, the heater; the cabin filter.
function baseline(W) {
  const list = items(W);
  const riser = boxOfRef(list, 'cold-duct-riser');
  const cold = boxOfRef(list, 'EC1-cold');
  const duct = boxOfRef(list, 'cold-duct');
  const body = ['cold-duct', 'cold-duct-riser', 'GQ1-cassette', 'GQ1-transition', 'GQ1-gasket', 'GQ1', 'GQ4', 'GQ1-seat', 'hose-nut']
    .map((ref) => boxOfRef(list, ref)).filter(Boolean);
  const retTop = boxOfRef(list, 'ret-duct-top');
  return {
    items: list,
    cold: { body, mouth: riser ? { box: [riser[0], riser[1], cold[2], cold[3], riser[4], riser[5]], side: '-x' } : { box: duct, side: '-x' } },
    ret: retTop ? { body: ['ret-duct-foot', 'ret-duct', 'ret-duct-top'].map((ref) => boxOfRef(list, ref)), outlet: { box: retTop, side: '-x' } } : null,
    fans: Object.assign({}, boxOfRef(list, 'GQ2') ? { GQ2: { from: '-y', to: '+y' } } : {}, boxOfRef(list, 'GQ3') ? { GQ3: { from: '+x', to: '-x' } } : {}),
    baffle: !!boxOfRef(list, 'cold-baffle'),
    heater: true,
    filter: { id: 'CU 1919', dpPa: 15, atM3h: 41 },
    stubs: { hoseY: (boxOfRef(list, 'hose-hole')[2] + boxOfRef(list, 'hose-hole')[3]) / 2, conduitY: (boxOfRef(list, 'conduit-flange')[2] + boxOfRef(list, 'conduit-flange')[3]) / 2 },
    boosters: 1
  };
}

module.exports = { GENES, items, variant, baseline, encBox, union, boxOfRef };
