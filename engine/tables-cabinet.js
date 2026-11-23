window.Wiring = window.Wiring || {};

// Cabinet dimensioning: power budgets, fuse branches, rails, plate width and height, drive
// clearances, depth and heat loss as calculation sheets (static tables with totals), and the
// temperature rise card. Built once from the cabinet data.
Wiring.tablesCabinet = (function () {
  'use strict';

  const M = Wiring.model;
  const U = Wiring.ui;
  const f1 = (v) => M.fmtNum(Math.round(v * 10) / 10);

  function table(caption, head, rows, cls) {
    return `<div class="table-wrap">
      <table class="grid compact ${cls || ''}">
        <caption>${caption}</caption>
        <thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    </div>`;
  }

  function status(ok, yes, no) {
    return U.okPill(ok, yes, no);
  }

  function renderCabinet(el, calc, cab) {
    const railRows = calc.rails.map((r) => `<tr>
      <td class="tag">${U.esc(r.id)}</td>
      <td>${U.esc(r.title)}</td>
      <td class="num">${U.esc(M.fmtNum(r.length))} mm</td>
      <td class="num">${U.esc(f1(r.used))} mm</td>
      <td class="num">${Math.round(r.reserve * 100)} %</td>
      <td class="num">${U.esc(f1(r.bottom - r.top))} mm / ${U.esc(M.fmtNum(r.zone[1] - r.zone[0]))} mm</td>
      <td>${status(r.fitsLength && r.reserveOk && r.fitsZone, 'OK', r.fitsLength ? 'low reserve' : 'too long')}</td>
    </tr>`);

    const stackRows = (rows) => rows.map((s) => `<tr>
      <td>${U.esc(s.label)}</td>
      <td class="num">${U.esc(f1(s.mm))} mm</td>
      <td class="num">${s.min !== undefined ? `≥ ${s.min} mm` : ''}</td>
      <td>${s.min !== undefined ? status(s.mm >= s.min) : ''}</td>
    </tr>`);
    const widthRows = stackRows(calc.widths);
    widthRows.push(`<tr class="total"><td>Total</td><td class="num">${U.esc(f1(calc.widthTotal))} mm</td><td class="num">plate ${cab.plate.w} mm</td><td>${status(calc.widthTotal <= cab.plate.w)}</td></tr>`);
    const heightRows = stackRows(calc.heights);
    heightRows.push(`<tr class="total"><td>Total</td><td class="num">${U.esc(f1(calc.heightTotal))} mm</td><td class="num">plate ${cab.plate.h} mm</td><td>${status(calc.heightTotal <= cab.plate.h)}</td></tr>`);

    const clearRows = calc.clearances.map((c) => `<tr>
      <td>${U.esc(c.label)}</td><td class="num">${U.esc(f1(c.mm))} mm</td><td class="num">≥ ${c.min} mm</td><td>${status(c.ok)}</td>
    </tr>`);

    const depthRows = calc.depth.rows.map((r) => `<tr><td>${U.esc(r.label)}</td><td class="num">${U.esc(f1(r.mm))} mm</td></tr>`);
    depthRows.push(`<tr class="total"><td>Usable depth: ${cab.enclosure.d} − ${cab.plate.standoff} plate offset − ${cab.doorClearance} door clearance</td><td class="num">${U.esc(f1(calc.depth.available))} mm ${status(calc.depth.ok)}</td></tr>`);

    const t = calc.thermal;
    const PLACEHOLDER_REFS = ['reserve', 'planned', 'spare'];
    const refCell = (ref) => (PLACEHOLDER_REFS.includes(ref) || ref.includes(',') ? U.esc(ref) : `-${U.esc(ref)}`);
    // A project without a thermal model or power budget yet (placement layout) shows only the
    // space it uses.
    const lossRows = !t ? [] : t.losses.map((l) => `<tr><td class="tag">${refCell(l.ref)}</td><td>${U.esc(l.label)}</td><td class="num">${U.esc(M.fmtNum(l.w))} W</td></tr>`);
    if (t) lossRows.push(`<tr class="total"><td colspan="2">Total heat loss P</td><td class="num">${U.esc(M.fmtNum(t.power))} W</td></tr>`);
    const caseRows = !t ? [] : t.cases.map((c) => `<tr>
      <td class="num">${c.ambient} °C</td><td class="num">${U.esc(f1(c.internal))} °C</td>
      <td>${status(c.ok, 'no derating', 'fan needed')}</td>
    </tr>`);

    const budgetTable = (sup) => {
      const rows = sup.loads.map((l) => `<tr class="${l.reserve ? 'reserve' : ''}">
        <td class="mono">${U.esc(l.branch)}</td>
        <td class="tag">${refCell(l.ref)}</td>
        <td>${U.esc(l.label)}</td>
        <td class="num">${U.esc(M.fmtNum(l.w))} W</td>
      </tr>`);
      const reserve = sup.reserveW ? `, of which ${U.esc(M.fmtNum(sup.reserveW))} W reserve` : '';
      rows.push(`<tr class="total"><td colspan="3">Total${reserve} (${U.esc(f1(sup.current))} A)</td><td class="num">${U.esc(f1(sup.total))} W</td></tr>`);
      rows.push(`<tr class="total"><td colspan="3">-${U.esc(sup.ref)} rated ${sup.ratedW} W, load ${Math.round(sup.ratio * 100)} % (target ≤ ${Math.round(Wiring.cabinetCalc.LIMITS.supplyLoad * 100)} %)</td><td>${status(sup.ok)}</td></tr>`);
      return table(`${sup.voltage} V DC power budget, -${U.esc(sup.ref)} (reserve = capacity for parts not drawn)`, ['Branch', 'Device', 'Load', 'Power'], rows);
    };
    const branchRows = calc.supplies.flatMap((sup) => sup.branches.map((b) => Object.assign({ voltage: sup.voltage }, b))).map((b) => `<tr>
      <td class="mono">${U.esc(b.branch)}</td>
      <td class="num">${b.voltage} V</td>
      <td class="num">${U.esc(f1(b.w))} W</td>
      <td class="num">${U.esc(M.fmtNum(Math.round(b.current * 100) / 100))} A</td>
      <td class="num">${U.esc(M.fmtNum(b.fuseA))} A</td>
      <td class="num">${Math.round(b.ratio * 100)} %</td>
      <td>${status(b.ok)}</td>
    </tr>`);

    const budgets = calc.supplies.length ? `${calc.supplies.map(budgetTable).join('')}
      ${table(`Fuse branches (load ≤ ${Math.round(Wiring.cabinetCalc.LIMITS.branchLoad * 100)} % of fuse rating)`, ['Branch', 'Voltage', 'Power', 'Current', 'Fuse', 'Load', ''], branchRows)}` : '';
    const thermalCard = !t ? '' : `${table('Heat loss inside the enclosure', ['Device', 'Source', 'Loss'], lossRows)}
      <div class="calc-card">
        <h3>Temperature rise (IEC/TR 60890)</h3>
        <p class="formula">${U.esc(t.formula)} = ${U.esc(M.fmtNum(Math.round(t.area * 1000) / 1000))} m²</p>
        <p class="formula">ΔT = P / (k · A) = ${U.esc(M.fmtNum(t.power))} / (${cab.enclosure.k} · ${U.esc(M.fmtNum(Math.round(t.area * 1000) / 1000))}) = ${U.esc(f1(t.delta))} K</p>
        <p class="note">k = ${cab.enclosure.k} W/(m²·K) for ${cab.enclosure.material === 'plastic' ? 'a plastic enclosure (ABS, polycarbonate door)' : 'painted sheet steel'}; wall mounted, back face not counted as cooling surface.</p>
        <table class="grid compact">
          <thead><tr><th scope="col">Room</th><th scope="col">Inside</th><th scope="col">${U.esc(cab.thermal.limitBy)} (≤ ${cab.thermal.insideLimit} °C)</th></tr></thead>
          <tbody>${caseRows.join('')}</tbody>
        </table>
        <p class="formula">Fan, V = ${cab.thermal.fanFactor} · (P − k · A · ΔT) / ΔT:</p>
        <p class="formula">· inside ≤ ${cab.thermal.insideLimit} °C at ${t.maxAmbient} °C room (ΔT = ${U.esc(M.fmtNum(t.limitDelta))} K): ${U.esc(f1(t.airflowLimit))} m³/h</p>
        <p class="formula">· inside only ${cab.thermal.fanDelta} K above room: ${U.esc(f1(t.airflow))} m³/h</p>
        <p class="note">Without fan the inside stays below ${cab.thermal.insideLimit} °C (${U.esc(cab.thermal.limitBy)}) only up to about ${U.esc(f1(t.noFanUpTo))} °C room temperature, so the fan is required; at ${t.maxAmbient} °C room it needs about ${U.esc(f1(t.airflowLimit))} m³/h.</p>
      </div>`;

    el.innerHTML = `<div class="calc-sheets">
      ${budgets}
      ${table('DIN rails (target reserve ≥ 20 %)', ['Rail', 'Purpose', 'Length', 'Used', 'Free', 'Tallest item / zone', 'Status'], railRows)}
      ${table(`Plate width (${cab.plate.w} mm)`, ['Item', 'Width', 'Minimum', ''], widthRows)}
      ${table(`${((Wiring.project || {}).dimensioning || {}).heightTitle || 'Plate height'} (${cab.plate.h} mm)`, ['Item', 'Height', 'Minimum', ''], heightRows)}
      ${table('Drive clearances (A6 manual 2.2)', ['Clearance', 'Actual', 'Required', ''], clearRows)}
      ${table('Depth', ['Item', 'Depth from plate'], depthRows)}
      ${thermalCard}
    </div>`;
  }

  return { renderCabinet };
})();
