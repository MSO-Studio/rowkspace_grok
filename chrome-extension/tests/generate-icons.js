#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePng(filePath, size, paint) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = paint(x, y, size);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function mix(c1, c2, t) {
  return [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t),
    lerp(c1[3], c2[3], t),
  ];
}

function dist(x1, y1, x2, y2) {
  const dx = x1 - x2;
  const dy = y1 - y2;
  return Math.sqrt(dx * dx + dy * dy);
}

function roundedRectAlpha(x, y, size, radius) {
  const px = x + 0.5;
  const py = y + 0.5;
  const min = radius;
  const max = size - radius;
  let cx = px;
  let cy = py;
  if (px < min) cx = min;
  else if (px > max) cx = max;
  if (py < min) cy = min;
  else if (py > max) cy = max;
  const d = dist(px, py, cx, cy);
  if (px >= min && px <= max) return py >= 0 && py <= size ? 1 : 0;
  if (py >= min && py <= max) return px >= 0 && px <= size ? 1 : 0;
  if (d <= radius - 0.6) return 1;
  if (d >= radius + 0.6) return 0;
  return Math.max(0, Math.min(1, radius + 0.6 - d));
}

function paintIcon(x, y, size) {
  const bg = [22, 24, 29, 255];
  const panel = [31, 34, 41, 255];
  const accent = [79, 179, 255, 255];
  const accent2 = [45, 143, 216, 255];
  const line = [54, 59, 71, 255];

  const radius = Math.max(2, size * 0.22);
  const alpha = roundedRectAlpha(x, y, size, radius);
  if (alpha <= 0) return [0, 0, 0, 0];

  const nx = (x + 0.5) / size;
  const ny = (y + 0.5) / size;
  let color = mix(bg, panel, ny * 0.55);

  const inset = size * 0.14;
  const border = Math.max(1, size * 0.045);
  const innerAlpha = roundedRectAlpha(
    x - inset + size * 0.02,
    y - inset + size * 0.02,
    size,
    radius * 0.7
  );
  const onBorder =
    x < inset || y < inset || x >= size - inset || y >= size - inset;
  if (!onBorder && innerAlpha > 0) {
    color = mix(color, line, 0.18);
  }

  const cx = size * 0.5;
  const cy = size * 0.5;
  const stroke = Math.max(1.15, size * 0.09);
  const arm = size * 0.22;

  const d1 = Math.abs((x + 0.5 - cx) - (y + 0.5 - cy)) / Math.SQRT2;
  const d2 = Math.abs((x + 0.5 - cx) + (y + 0.5 - cy)) / Math.SQRT2;
  const inX =
    (d1 <= stroke && Math.abs(x + 0.5 - cx) <= arm && Math.abs(y + 0.5 - cy) <= arm) ||
    (d2 <= stroke && Math.abs(x + 0.5 - cx) <= arm && Math.abs(y + 0.5 - cy) <= arm);

  const ringR = size * 0.34;
  const ringD = Math.abs(dist(x + 0.5, y + 0.5, cx, cy) - ringR);
  const onRing = ringD <= Math.max(0.9, size * 0.035);

  if (onRing) color = mix(color, accent2, 0.95);
  if (inX) color = mix(accent, [255, 255, 255, 255], 0.08);

  const edge = Math.max(1, Math.round(border * 0.35));
  if (x < edge || y < edge || x >= size - edge || y >= size - edge) {
    color = mix(color, accent, 0.22);
  }

  color[3] = Math.round(255 * alpha);
  return color;
}

const outDir = path.join(__dirname, "..", "icons");
fs.mkdirSync(outDir, { recursive: true });
for (const size of [16, 48, 128]) {
  const file = path.join(outDir, `icon${size}.png`);
  writePng(file, size, paintIcon);
  console.log("wrote", file);
}
