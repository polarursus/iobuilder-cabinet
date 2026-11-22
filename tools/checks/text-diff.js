// Line diff of two texts for the check runner: the changed lines as '-' (golden) and '+' (now)
// entries with their line numbers, from a longest-common-subsequence table. Texts too large for
// the table fall back to a line-by-line comparison.
'use strict';

const MAX_CELLS = 16e6;

function diffLines(a, b, limit = 40) {
  const x = a.split('\n');
  const y = b.split('\n');
  const out = [];
  if ((x.length + 1) * (y.length + 1) > MAX_CELLS) {
    for (let i = 0; i < Math.max(x.length, y.length) && out.length < limit; i++) {
      if (x[i] === y[i]) continue;
      if (i < x.length) out.push(`-${i + 1}: ${x[i]}`);
      if (i < y.length) out.push(`+${i + 1}: ${y[i]}`);
    }
    return out.slice(0, limit);
  }
  const n = x.length;
  const m = y.length;
  const w = m + 1;
  const lcs = new Int32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * w + j] = x[i] === y[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while ((i < n || j < m) && out.length < limit) {
    if (i < n && j < m && x[i] === y[j]) {
      i++;
      j++;
    } else if (i < n && (j === m || lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) {
      out.push(`-${i + 1}: ${x[i]}`);
      i++;
    } else {
      out.push(`+${j + 1}: ${y[j]}`);
      j++;
    }
  }
  return out;
}

module.exports = { diffLines };
