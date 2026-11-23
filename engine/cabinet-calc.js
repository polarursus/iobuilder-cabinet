window.Wiring = window.Wiring || {};

Wiring.cabinetCalc = (function () {
  'use strict';

  // Load limits as a share of the rating: fuse branch current and supply output; 75 % continuous
  // is the design rule, a project may set its own.
  const LIMITS = Wiring.settings.merged('limits', { branchLoad: 0.75, supplyLoad: 0.75 });

  function resolveItem(cab, item) {
    if (item.reserve) {
      return { kind: 'reserve', ref: '', label: item.label, w: item.w, h: item.h, d: item.d };
    }
    if (item.part) {
      const p = cab.parts[item.part];
      return { kind: 'part', part: item.part, ref: item.ref || '', term: item.term || '', label: item.label || '', w: p.w, h: p.h, d: p.d, railAt: p.railAt, clamps: item.clamps || [], jumper: item.jumper || [], ...(item.feed ? { feed: item.feed } : {}) };
    }
    return { kind: 'device', ref: item.ref, label: item.label || item.ref, w: item.w, h: item.h, d: item.d, slices: item.slices, railAt: item.railAt, group: item.group, note: item.note };
  }

  function layoutRails(cab) {
    return cab.rails.map((rail) => {
      let x = rail.x;
      const placed = [];
      // A gap marked free is open rail for later parts, so it counts as free, not as used.
      let open = 0;
      rail.items.forEach((item) => {
        if (item.gap) {
          x += item.gap;
          if (item.free) open += item.gap;
          return;
        }
        const spec = resolveItem(cab, item);
        // railAt: distance from the top of the item to the rail centre line, for clips that
        // are not in the middle; without it the item is centred on the rail.
        const above = typeof spec.railAt === 'number' ? spec.railAt : spec.h / 2;
        placed.push(Object.assign(spec, { x, y: rail.y - above }));
        x += spec.w;
      });
      const used = x - rail.x - open;
      const maxH = Math.max(...placed.map((p) => p.h));
      const top = Math.min(...placed.map((p) => p.y));
      const bottom = Math.max(...placed.map((p) => p.y + p.h));
      const reserve = (rail.length - used) / rail.length;
      return Object.assign({}, rail, {
        placed,
        used,
        reserve,
        maxH,
        top,
        bottom,
        fitsLength: x - rail.x <= rail.length,
        reserveOk: reserve >= cab.reserveTarget,
        fitsZone: top >= rail.zone[0] && bottom <= rail.zone[1]
      });
    });
  }

  // The stacks follow the longest rail: the horizontal ducts that span it divide the plate
  // height into its zones, and the width stack crosses the plate along its centre line.
  function mainRail(cab) {
    return cab.rails.reduce((a, r) => (r.length > a.length ? r : a), cab.rails[0]);
  }

  function heightStack(cab) {
    const rail = mainRail(cab);
    const horizontal = cab.ducts
      .filter((d) => d.w > d.h && d.x < rail.x + rail.length && d.x + d.w > rail.x)
      .sort((a, b) => a.y - b.y);
    const rows = [];
    let y = 0;
    horizontal.forEach((d) => {
      if (d.y > y) rows.push({ label: zoneLabel(cab, y, d.y), mm: d.y - y });
      rows.push({ label: `Duct ${d.id} (${d.size})`, mm: d.h });
      y = d.y + d.h;
    });
    if (y < cab.plate.h) rows.push({ label: zoneLabel(cab, y, cab.plate.h), mm: cab.plate.h - y });
    return rows;
  }

  function zoneLabel(cab, top, bottom) {
    const inZone = cab.rails.filter((r) => r.y > top && r.y < bottom).map((r) => r.id);
    const ducts = cab.ducts.filter((d) => d.w > d.h && d.y > top && d.y + d.h < bottom).map((d) => d.id);
    if (inZone.length) return `${inZone.length > 1 ? 'Rails' : 'Rail'} ${inZone.join(', ')}${ducts.length ? ` and duct ${ducts.join(', ')}` : ''} zone`;
    const free = cab.free.find((f) => f.y >= top && f.y + f.h <= bottom && f.x < cab.rails[0].x + cab.rails[0].length);
    if (free) return `-${free.ref} zone (${free.w} × ${free.h} mm)`;
    return 'Margin';
  }

  // The width check runs along the rail that shares its line with the vertical duct and the
  // devices beside it, the tightest row; the longest rail when no rail does.
  function widthStack(cab) {
    const rail = cab.rails.find((r) => cab.ducts.some((d) => d.h > d.w && d.y <= r.y && d.y + d.h >= r.y)) || mainRail(cab);
    const y = rail.y;
    const items = [{ label: `TS 35 rail ${rail.id}`, x: rail.x, w: rail.length }];
    cab.ducts.filter((d) => d.h > d.w && d.y <= y && d.y + d.h >= y)
      .forEach((d) => items.push({ label: `Duct ${d.id} (${d.size})`, x: d.x, w: d.w }));
    cab.free.filter((f) => !f.raise && f.y <= y && f.y + f.h >= y)
      .forEach((f) => items.push({ label: `-${f.ref}`, x: f.x, w: f.w, clearance: f.clearance }));
    items.sort((a, b) => a.x - b.x);
    const rows = [];
    let cursor = 0;
    let prev = null;
    items.forEach((it) => {
      const gap = it.x - cursor;
      if (gap > 0.01 || (it.clearance && prev)) {
        const min = it.clearance ? it.clearance.l : (prev && prev.clearance ? prev.clearance.r : undefined);
        const label = !prev ? 'Margin' : it.clearance ? `Clearance left of ${it.label}` : prev.clearance ? `Clearance right of ${prev.label}` : 'Gap';
        rows.push({ label, mm: gap, min });
      }
      rows.push({ label: it.label, mm: it.w });
      cursor = it.x + it.w;
      prev = it;
    });
    rows.push({ label: 'Margin to plate edge', mm: cab.plate.w - cursor });
    return rows;
  }

  function obstaclesBelow(cab, f) {
    const below = cab.free.filter((o) => o !== f && o.y >= f.y + f.h && o.x < f.x + f.w && o.x + o.w > f.x);
    const ducts = cab.ducts.filter((d) => d.y >= f.y + f.h && d.x < f.x + f.w && d.x + d.w > f.x);
    const ys = below.map((o) => o.y).concat(ducts.map((d) => d.y));
    return ys.length ? Math.min(...ys) : cab.plate.h;
  }

  function obstaclesAbove(cab, f) {
    const ducts = cab.ducts.filter((d) => d.y + d.h <= f.y && d.x < f.x + f.w && d.x + d.w > f.x);
    const ys = ducts.map((d) => d.y + d.h);
    return ys.length ? Math.max(...ys) : 0;
  }

  function clearanceChecks(cab) {
    const checks = [];
    cab.free.filter((f) => f.clearance).forEach((f) => {
      const top = f.y - obstaclesAbove(cab, f);
      const bottom = obstaclesBelow(cab, f) - (f.y + f.h);
      // Each side to the nearest duct beside the device, or else to the enclosure edge.
      const level = (d) => d.y < f.y + f.h && d.y + d.h > f.y;
      const leftDuct = cab.ducts.filter((d) => level(d) && d.x + d.w <= f.x);
      const rightDuct = cab.ducts.filter((d) => level(d) && d.x >= f.x + f.w);
      const left = leftDuct.length ? f.x - Math.max(...leftDuct.map((d) => d.x + d.w)) : f.x + cab.plate.x;
      const right = rightDuct.length ? Math.min(...rightDuct.map((d) => d.x)) - (f.x + f.w)
        : cab.enclosure.w - cab.plate.x - (f.x + f.w);
      checks.push(
        { label: `-${f.ref} above (air outlet)`, mm: top, min: f.clearance.t },
        { label: `-${f.ref} below (air inlet)`, mm: bottom, min: f.clearance.b },
        { label: `-${f.ref} left side${leftDuct.length ? '' : ' (to enclosure wall)'}`, mm: left, min: f.clearance.l },
        { label: `-${f.ref} right side${rightDuct.length ? '' : ' (to enclosure wall)'}`, mm: right, min: f.clearance.r }
      );
    });
    return checks.map((c) => Object.assign(c, { ok: c.mm >= c.min }));
  }

  function depthCheck(cab, rails) {
    const available = cab.enclosure.d - cab.plate.standoff - cab.doorClearance;
    const rows = [];
    rails.forEach((r) => r.placed.filter((p) => p.kind === 'device' || p.kind === 'reserve').forEach((p) => {
      rows.push({ label: p.kind === 'reserve' ? `${p.label} on rail` : `-${p.ref} on rail`, mm: p.d + cab.railHeight });
    }));
    cab.free.forEach((f) => {
      const label = f.cableBend ? `-${f.ref} + cable bend at front connectors` : f.raise ? `-${f.ref} on ${f.raise} mm standoffs` : `-${f.ref}`;
      rows.push({ label, mm: (f.raise || 0) + f.d + (f.cableBend ? cab.cableBend : 0) });
    });
    rows.sort((a, b) => b.mm - a.mm);
    const required = rows.length ? rows[0].mm : 0;
    return { available, required, ok: required <= available, rows };
  }

  function supplyBudget(sup) {
    const total = sup.loads.reduce((a, l) => a + l.w, 0);
    const branches = [];
    sup.loads.forEach((l) => {
      let b = branches.find((x) => x.branch === l.branch);
      if (!b) {
        b = { branch: l.branch, fuseA: l.fuseA, w: 0 };
        branches.push(b);
      }
      b.w += l.w;
    });
    branches.forEach((b) => {
      b.current = b.w / sup.voltage;
      b.ratio = b.current / b.fuseA;
      b.ok = b.ratio <= LIMITS.branchLoad;
    });
    return {
      ref: sup.ref,
      voltage: sup.voltage,
      ratedW: sup.ratedW,
      loads: sup.loads,
      total,
      reserveW: sup.loads.filter((l) => l.reserve).reduce((a, l) => a + l.w, 0),
      ratio: total / sup.ratedW,
      ok: total <= sup.ratedW * LIMITS.supplyLoad,
      current: total / sup.voltage,
      loss: total * (1 / sup.efficiency - 1),
      branches
    };
  }

  function thermal(cab, supplies) {
    const e = cab.enclosure;
    const H = e.h / 1000;
    const W = e.w / 1000;
    const D = e.d / 1000;
    // IEC/TR 60890 effective cooling surface.
    const area = e.mounting === 'wall'
      ? 1.4 * W * (H + D) + 1.8 * D * H
      : 1.8 * H * (W + D) + 1.4 * W * D;
    const supplyLoss = (ref) => {
      const sup = supplies.find((x) => x.ref === ref);
      return sup ? Math.round(sup.loss * 10) / 10 : 0;
    };
    const losses = cab.losses.map((l) => Object.assign({}, l, l.fromSupply ? { w: supplyLoss(l.fromSupply) } : {}));
    const power = losses.reduce((a, l) => a + l.w, 0);
    const delta = power / (e.k * area);
    const t = cab.thermal;
    const cases = t.ambient.map((ambient) => {
      const internal = ambient + delta;
      return { ambient, internal, ok: internal <= t.insideLimit };
    });
    // Airflow V = f * (P - k*A*dT) / dT, once for the drive limit at the warmest room
    // temperature and once for the stricter dT target.
    const fanFor = (dT) => (dT > 0 ? (t.fanFactor * Math.max(0, power - e.k * area * dT)) / dT : Infinity);
    const maxAmbient = Math.max(...t.ambient);
    const limitDelta = t.insideLimit - maxAmbient;
    const fanPower = Math.max(0, power - e.k * area * t.fanDelta);
    const airflow = fanFor(t.fanDelta);
    const airflowLimit = fanFor(limitDelta);
    const noFanUpTo = t.insideLimit - delta;
    return {
      losses,
      area,
      power,
      delta,
      cases,
      fanPower,
      airflow,
      airflowLimit,
      limitDelta,
      maxAmbient,
      noFanUpTo,
      formula: e.mounting === 'wall' ? 'A = 1.4 · W · (H + D) + 1.8 · D · H' : 'A = 1.8 · H · (W + D) + 1.4 · W · D'
    };
  }

  // Rails and ducts are not joined: each is cut from one stock bar, several from one bar where
  // they fit with a saw cut between them.
  const KERF = 3;
  function barsFor(lengths, stock) {
    const rests = [];
    lengths.slice().sort((a, b) => b - a).forEach((len) => {
      const i = rests.findIndex((rest) => rest >= len + KERF);
      if (i >= 0) rests[i] -= len + KERF;
      else rests.push(stock - len);
    });
    return rests.length;
  }

  function materials(cab, rails) {
    const parts = new Map();
    rails.forEach((r) => r.placed.filter((p) => p.kind === 'part').forEach((p) => {
      parts.set(p.part, (parts.get(p.part) || 0) + 1);
    }));
    const railTotal = cab.rails.reduce((a, r) => a + r.length, 0);
    const ductPieces = new Map();
    cab.ducts.forEach((d) => ductPieces.set(d.size, (ductPieces.get(d.size) || []).concat({ id: d.id, length: Math.max(d.w, d.h) })));
    return {
      parts: [...parts.entries()].map(([key, count]) => Object.assign({ key, count }, cab.parts[key])),
      railTotal,
      railPieces: cab.rails.map((r) => ({ id: r.id, length: r.length })),
      railBars: barsFor(cab.rails.map((r) => r.length), cab.stockLengths.rail),
      ducts: [...ductPieces.entries()].map(([size, pieces]) => ({
        size, pieces,
        total: pieces.reduce((a, q) => a + q.length, 0),
        lengths: barsFor(pieces.map((q) => q.length), cab.stockLengths.duct)
      })),
      kerf: KERF,
      fuses: cab.fuses
    };
  }

  // Calculation of a project without an enclosure layout: nothing placed, no budgets.
  function empty(cab) {
    return {
      rails: [], widths: [], widthTotal: 0, heights: [], heightTotal: 0, clearances: [], depth: null,
      supplies: [], thermal: null,
      materials: { parts: [], railTotal: 0, railPieces: [], railBars: [], ducts: [], kerf: KERF, fuses: (cab && cab.fuses) || [] },
      plateFits: null, noLayout: true
    };
  }

  function compute(cab) {
    if (!cab || !Wiring.settings.hasLayout()) return empty(cab);
    const rails = layoutRails(cab);
    const supplies = cab.supplies.map(supplyBudget);
    const widths = widthStack(cab);
    const heights = heightStack(cab);
    return {
      rails,
      widths,
      widthTotal: widths.reduce((a, r) => a + r.mm, 0),
      heights,
      heightTotal: heights.reduce((a, r) => a + r.mm, 0),
      clearances: clearanceChecks(cab),
      depth: depthCheck(cab, rails),
      supplies,
      thermal: cab.thermal ? thermal(cab, supplies) : null,
      materials: materials(cab, rails),
      plateFits: cab.plate.x + cab.plate.w <= cab.enclosure.w && cab.plate.y + cab.plate.h <= cab.enclosure.h
    };
  }

  return { compute, LIMITS };
})();
