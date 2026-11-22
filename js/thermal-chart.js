window.Wiring = window.Wiring || {};

// SVG line charts of the 24 h run: temperatures over the hour of the day, and a slim panel for
// the sunshine on the enclosure. Colours come from the page tokens through CSS classes.
Wiring.thermalChart = (function () {
  'use strict';

  const W = 720;
  const LEFT = 46;
  const RIGHT = 22;
  const TOP = 22;
  const BOTTOM = 26;

  const esc = (s) => Wiring.ui.esc(s);
  const fmt = (v) => (Math.round(v * 10) / 10).toString();

  function niceStep(span, count) {
    const raw = span / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const unit = [1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) || 10;
    return unit * mag;
  }

  function range(series, extra) {
    let lo = Infinity;
    let hi = -Infinity;
    series.forEach((s) => s.values.forEach((v) => {
      if (v === null || !Number.isFinite(v)) return;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }));
    (extra || []).forEach((v) => {
      if (Number.isFinite(v)) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    });
    if (!Number.isFinite(lo)) return { lo: 0, hi: 1 };
    if (hi - lo < 4) {
      const mid = (hi + lo) / 2;
      lo = mid - 2;
      hi = mid + 2;
    }
    return { lo, hi };
  }

  function path(hours, values, sx, sy) {
    let d = '';
    let pen = false;
    values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${sx(hours[i]).toFixed(1)} ${sy(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  }

  function xAxis(sx, y0, y1, height) {
    let out = '';
    for (let h = 0; h <= 24; h += 3) {
      const x = sx(h).toFixed(1);
      out += `<line class="th-grid" x1="${x}" x2="${x}" y1="${y0}" y2="${y1}"/>`;
      out += `<text class="th-tick" x="${x}" y="${height - 8}" text-anchor="${h === 24 ? 'end' : h === 0 ? 'start' : 'middle'}">${String(h).padStart(2, '0')}:00</text>`;
    }
    return out;
  }

  // series: [{ label, values, cls, dash }], hours: 0..24; limits: [{ value, label, cls }].
  function temperatures(opts) {
    const height = 270;
    const { hours, series } = opts;
    const limits = opts.limits || [];
    const r = range(series, limits.map((l) => l.value));
    const step = niceStep(r.hi - r.lo, 5);
    const lo = Math.floor(r.lo / step) * step;
    const hi = Math.ceil(r.hi / step) * step;
    const sx = (h) => LEFT + (h / 24) * (W - LEFT - RIGHT);
    const sy = (v) => TOP + (1 - (v - lo) / (hi - lo)) * (height - TOP - BOTTOM);
    let out = `<svg class="th-chart" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(opts.title)}">`;
    for (let v = lo; v <= hi + 1e-9; v += step) {
      const y = sy(v).toFixed(1);
      out += `<line class="th-grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${y}" y2="${y}"/>`;
      out += `<text class="th-tick" x="${LEFT - 6}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`;
    }
    out += xAxis(sx, TOP, height - BOTTOM, height);
    out += `<text class="th-tick th-unit" x="${LEFT - 6}" y="${TOP - 10}" text-anchor="end">°C</text>`;
    limits.forEach((l) => {
      const y = sy(l.value).toFixed(1);
      out += `<line class="th-limit ${l.cls || ''}" x1="${LEFT}" x2="${W - RIGHT}" y1="${y}" y2="${y}"/>`;
      out += `<text class="th-limit-label" x="${W - RIGHT - 4}" y="${(sy(l.value) - 4).toFixed(1)}" text-anchor="end">${esc(l.label)}</text>`;
    });
    series.forEach((s) => {
      out += `<path class="th-line ${s.cls}" d="${path(hours, s.values, sx, sy)}"${s.dash ? ' stroke-dasharray="5 4"' : ''}/>`;
      const i = s.values.reduce((best, v, k) => (v !== null && (best < 0 || v > s.values[best]) ? k : best), -1);
      if (i >= 0) out += `<circle class="th-dot ${s.cls}" cx="${sx(hours[i]).toFixed(1)}" cy="${sy(s.values[i]).toFixed(1)}" r="3"/>`;
    });
    out += '</svg>';
    return out;
  }

  // Sunshine on the enclosure (absorbed on the faces and through the door), W.
  function sun(opts) {
    const height = 108;
    const { hours, values } = opts;
    const max = Math.max(1, ...values);
    const step = niceStep(max, 2);
    const hi = Math.ceil(max / step) * step;
    const sx = (h) => LEFT + (h / 24) * (W - LEFT - RIGHT);
    const sy = (v) => TOP + (1 - v / hi) * (height - TOP - BOTTOM);
    let out = `<svg class="th-chart th-chart-sun" viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(opts.title)}">`;
    for (let v = 0; v <= hi + 1e-9; v += step) {
      const y = sy(v).toFixed(1);
      out += `<line class="th-grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${y}" y2="${y}"/>`;
      out += `<text class="th-tick" x="${LEFT - 6}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`;
    }
    out += xAxis(sx, TOP, height - BOTTOM, height);
    out += `<text class="th-tick th-unit" x="${LEFT - 6}" y="${TOP - 10}" text-anchor="end">W</text>`;
    const line = path(hours, values, sx, sy);
    if (line) {
      out += `<path class="th-area" d="${line}L${sx(hours[hours.length - 1]).toFixed(1)} ${sy(0).toFixed(1)}L${sx(hours[0]).toFixed(1)} ${sy(0).toFixed(1)}Z"/>`;
      out += `<path class="th-line th-s-sun" d="${line}"/>`;
    }
    out += '</svg>';
    return out;
  }

  function legend(series) {
    return `<ul class="th-legend">${series.map((s) => `<li><span class="th-key ${s.cls}${s.dash ? ' is-dashed' : ''}" aria-hidden="true"></span>${esc(s.label)}</li>`).join('')}</ul>`;
  }

  return { temperatures, sun, legend };
})();
