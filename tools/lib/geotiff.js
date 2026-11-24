'use strict';
// Minimal GeoTIFF reader for single-band elevation rasters (Node): little- or big-endian TIFF,
// strips or tiles, no compression, LZW or Deflate, horizontal or floating-point predictor,
// 32-bit float or 16/32-bit integer samples. Returns { width, height, data: Float32Array,
// origin: [x, y] of the top-left corner, pixel: [dx, dy] (dy > 0, rows run down), nodata, tags }.
const fs = require('fs');
const zlib = require('zlib');

const TYPES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8 };

function lzw(input, expected) {
  const out = new Uint8Array(expected);
  let op = 0;
  let dict = [];
  const reset = () => {
    dict = [];
    for (let i = 0; i < 256; i++) dict.push([i]);
    dict.push(null, null);
  };
  reset();
  let bits = 9;
  let pos = 0;
  let prev = null;
  const read = () => {
    let v = 0;
    for (let i = 0; i < bits; i++) {
      const byte = input[(pos + i) >> 3];
      v = (v << 1) | ((byte >> (7 - ((pos + i) & 7))) & 1);
    }
    pos += bits;
    return v;
  };
  while ((pos + bits) <= input.length * 8) {
    const code = read();
    if (code === 257) break;
    if (code === 256) {
      reset();
      bits = 9;
      prev = null;
      continue;
    }
    let entry;
    if (code < dict.length && dict[code]) entry = dict[code];
    else if (prev) entry = prev.concat([prev[0]]);
    else break;
    for (let i = 0; i < entry.length && op < expected; i++) out[op++] = entry[i];
    if (prev) dict.push(prev.concat([entry[0]]));
    prev = entry;
    if (dict.length + 1 >= (1 << bits) && bits < 12) bits++;
  }
  return out;
}

function read(file) {
  const buf = fs.readFileSync(file);
  const le = buf.toString('latin1', 0, 2) === 'II';
  const u16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const u32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const f64 = (o) => (le ? buf.readDoubleLE(o) : buf.readDoubleBE(o));
  const ifd = u32(4);
  const n = u16(ifd);
  const tags = {};
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    const tag = u16(e);
    const type = u16(e + 2);
    const count = u32(e + 4);
    const size = (TYPES[type] || 1) * count;
    const at = size <= 4 ? e + 8 : u32(e + 8);
    const vals = [];
    for (let k = 0; k < count; k++) {
      const o = at + k * (TYPES[type] || 1);
      if (type === 3) vals.push(u16(o));
      else if (type === 4) vals.push(u32(o));
      else if (type === 12) vals.push(f64(o));
      else if (type === 2) vals.push(buf[o]);
      else vals.push(buf[o]);
    }
    tags[tag] = type === 2 ? Buffer.from(vals).toString('latin1').replace(/\0+$/, '') : vals;
  }
  const width = tags[256][0];
  const height = tags[257][0];
  const bps = (tags[258] || [32])[0];
  const comp = (tags[259] || [1])[0];
  const fmt = (tags[339] || [1])[0];
  const pred = (tags[317] || [1])[0];
  const bytesPer = bps / 8;
  const tiled = !!tags[322];
  const tw = tiled ? tags[322][0] : width;
  const th = tiled ? tags[323][0] : (tags[278] || [height])[0];
  const offsets = tiled ? tags[324] : tags[273];
  const counts = tiled ? tags[325] : tags[279];
  const across = Math.ceil(width / tw);
  const data = new Float32Array(width * height);
  offsets.forEach((off, k) => {
    let raw = buf.subarray(off, off + counts[k]);
    const rows = tiled ? th : Math.min(th, height - k * th);
    const expected = tw * rows * bytesPer;
    if (comp === 8 || comp === 32946) raw = zlib.inflateSync(raw);
    else if (comp === 5) raw = Buffer.from(lzw(raw, expected));
    else if (comp !== 1) throw new Error(`${file}: compression ${comp} not supported`);
    let bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.length);
    if (pred === 3) {
      // floating-point predictor: byte-wise horizontal difference, then bytes de-interleaved
      const out = new Uint8Array(bytes.length);
      const rowBytes = tw * bytesPer;
      for (let r = 0; r < rows; r++) {
        const row = bytes.slice(r * rowBytes, (r + 1) * rowBytes);
        for (let i = 1; i < row.length; i++) row[i] = (row[i] + row[i - 1]) & 255;
        for (let x = 0; x < tw; x++) {
          for (let b = 0; b < bytesPer; b++) out[r * rowBytes + x * bytesPer + b] = row[(le ? bytesPer - 1 - b : b) * tw + x];
        }
      }
      bytes = out;
    }
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const x0 = tiled ? (k % across) * tw : 0;
    const y0 = tiled ? Math.floor(k / across) * th : k * th;
    for (let r = 0; r < rows; r++) {
      const y = y0 + r;
      if (y >= height) break;
      let acc = 0;
      for (let c = 0; c < tw; c++) {
        const x = x0 + c;
        const o = (r * tw + c) * bytesPer;
        let v;
        if (fmt === 3) v = bytesPer === 4 ? dv.getFloat32(o, le || pred === 3) : dv.getFloat64(o, le);
        else if (bytesPer === 2) v = fmt === 2 ? dv.getInt16(o, le) : dv.getUint16(o, le);
        else v = fmt === 2 ? dv.getInt32(o, le) : dv.getUint32(o, le);
        if (pred === 2) {
          acc += v;
          v = acc;
        }
        if (x < width) data[y * width + x] = v;
      }
    }
  });
  const scale = tags[33550] || [1, 1, 0];
  const tie = tags[33922] || [0, 0, 0, 0, 0, 0];
  const nodata = tags[42113] !== undefined ? parseFloat(tags[42113]) : null;
  return { width, height, data, origin: [tie[3] - tie[0] * scale[0], tie[4] + tie[1] * scale[1]], pixel: [scale[0], scale[1]], nodata, tags: { compression: comp, predictor: pred, bits: bps, format: fmt, tiled, area: tags[1025] } };
}

module.exports = { read };
