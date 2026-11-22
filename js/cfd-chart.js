window.Wiring = window.Wiring || {};

// Convergence chart of a flow simulation run: the rate of temperature change (K/s) and the
// energy imbalance (% of the heat put in) over the simulated time, on a logarithmic scale.
// Colours come from the thermal chart classes, so the chart reads in both themes.
Wiring.cfdChart = (function () {
  'use strict';

  const W = 720;
  const H = 200;
  const LEFT = 52;
  const RIGHT = 16;
  const TOP = 14;
  const BOTTOM = 26;
  const MAX_POINTS = 400;

  const esc = (s) => Wiring.ui.esc(s);

  function thin(records) {
    if (records.length <= MAX_POINTS) return records;
    const step = records.length / MAX_POINTS;
    const out = [];
    for (let i = 0; i < MAX_POINTS; i++) out.push(records[Math.floor(i * step)]);
    out.push(records[records.length - 1]);
    return out;
  }

  // history: solver records { time, resT, imbalance }.
  function render(history, title) {
    const pts = thin(history.filter((r) => Number.isFinite(r.time)));
    if (pts.length < 2) return '';
    const series = [
      { label: 'Temperature change, K/s', cls: 'th-s-air', get: (r) => r.resT },
      { label: 'Energy imbalance, %', cls: 'th-s-dev', get: (r) => (typeof r.imbalance === 'number' ? Math.abs(100 * r.imbalance) : null) }
    ];
    let lo = Infinity;
    let hi = -Infinity;
    series.forEach((s) => pts.forEach((r) => {
      const v = s.get(r);
      if (v > 0 && Number.isFinite(v)) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }));
    if (!Number.isFinite(lo)) return '';
    const d0 = Math.floor(Math.log10(Math.max(lo, 1e-6)));
    const d1 = Math.max(d0 + 1, Math.ceil(Math.log10(hi)));
    const t1 = pts[pts.length - 1].time;
    const sx = (t) => LEFT + ((W - LEFT - RIGHT) * t) / Math.max(t1, 1e-9);
    const sy = (v) => TOP + ((H - TOP - BOTTOM) * (d1 - Math.log10(Math.max(v, Math.pow(10, d0))))) / (d1 - d0);
    let grid = '';
    for (let d = d0; d <= d1; d++) {
      const y = sy(Math.pow(10, d)).toFixed(1);
      grid += `<line class="th-grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${y}" y2="${y}"/><text class="th-tick" x="${LEFT - 6}" y="${y}" text-anchor="end" dominant-baseline="middle">1e${d}</text>`;
    }
    const xticks = 5;
    for (let i = 0; i <= xticks; i++) {
      const t = (t1 * i) / xticks;
      const label = t < 10 ? t.toFixed(1) : String(Math.round(t));
      grid += `<text class="th-tick${i === xticks ? ' th-unit' : ''}" x="${sx(t).toFixed(1)}" y="${H - 8}" text-anchor="${i === xticks ? 'end' : 'middle'}">${i === xticks ? `${label} s simulated` : label}</text>`;
    }
    const lines = series.map((s) => {
      let d = '';
      let pen = false;
      pts.forEach((r) => {
        const v = s.get(r);
        if (!(v > 0) || !Number.isFinite(v)) {
          pen = false;
          return;
        }
        d += `${pen ? 'L' : 'M'}${sx(r.time).toFixed(1)} ${sy(v).toFixed(1)}`;
        pen = true;
      });
      return d ? `<path class="th-line ${s.cls}" d="${d}"/>` : '';
    }).join('');
    const legend = `<ul class="th-legend">${series.map((s) => `<li><span class="th-key ${s.cls}"></span>${esc(s.label)}</li>`).join('')}</ul>`;
    return `<svg class="th-chart cfd-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${grid}${lines}</svg>${legend}`;
  }

  return { render };
})();
