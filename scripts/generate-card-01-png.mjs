import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import { CHOICES, detectMarkersInImageData } from '../src/lib/domain/aruco.js';

const INPUT_PNG =
  'C:/Users/saurav/.gemini/antigravity/brain/5e1a4c95-6652-4011-a9d5-6ec29097d4fb/.user_uploaded/media_1798228160466_cf88ffd5.png';
const OUTPUT_PNG = path.resolve(process.cwd(), 'public', 'cards', 'card-01-bikash.png');
const QUIET_PAD = 80;

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePngToRgba(buffer) {
  const sig = buffer.subarray(0, 8);
  assert.deepEqual(
    sig,
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    'Invalid PNG signature'
  );

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];
  let palette = null;

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
      assert.equal(bitDepth, 8, `Unsupported bitDepth: ${bitDepth}`);
      assert.equal(interlace, 0, 'Interlaced PNGs are not supported');
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const bytesPerPixel =
    colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 0 || colorType === 3 ? 1 : 0;
  assert.ok(bytesPerPixel > 0, `Unsupported PNG colorType: ${colorType}`);

  const stride = width * bytesPerPixel;
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const raw = new Uint8Array(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[inPos++];
    const rowStart = y * stride;
    const prevRowStart = (y - 1) * stride;
    for (let x = 0; x < stride; x += 1) {
      const byte = inflated[inPos++];
      const left = x >= bytesPerPixel ? raw[rowStart + x - bytesPerPixel] : 0;
      const up = y > 0 ? raw[prevRowStart + x] : 0;
      const upLeft = y > 0 && x >= bytesPerPixel ? raw[prevRowStart + x - bytesPerPixel] : 0;
      let val = byte;
      if (filter === 1) val = (byte + left) & 0xff;
      else if (filter === 2) val = (byte + up) & 0xff;
      else if (filter === 3) val = (byte + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(left, up, upLeft)) & 0xff;
      raw[rowStart + x] = val;
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    if (colorType === 6) {
      rgba[i * 4] = raw[i * 4];
      rgba[i * 4 + 1] = raw[i * 4 + 1];
      rgba[i * 4 + 2] = raw[i * 4 + 2];
      rgba[i * 4 + 3] = raw[i * 4 + 3];
    } else if (colorType === 2) {
      rgba[i * 4] = raw[i * 3];
      rgba[i * 4 + 1] = raw[i * 3 + 1];
      rgba[i * 4 + 2] = raw[i * 3 + 2];
      rgba[i * 4 + 3] = 255;
    } else if (colorType === 4) {
      const g = raw[i * 2];
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = raw[i * 2 + 1];
    } else if (colorType === 0) {
      const g = raw[i];
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = 255;
    } else if (colorType === 3) {
      const idx = raw[i] * 3;
      rgba[i * 4] = palette[idx];
      rgba[i * 4 + 1] = palette[idx + 1];
      rgba[i * 4 + 2] = palette[idx + 2];
      rgba[i * 4 + 3] = 255;
    }
  }

  return { data: rgba, width, height };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(data, width, height) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter None
    Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function rotateRgbaCCW(image, steps90) {
  let cur = { data: new Uint8ClampedArray(image.data), width: image.width, height: image.height };
  for (let s = 0; s < steps90; s += 1) {
    const { width, height, data } = cur;
    const nextW = height;
    const nextH = width;
    const out = new Uint8ClampedArray(nextW * nextH * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const nx = y;
        const ny = width - 1 - x;
        const src = (y * width + x) * 4;
        const dst = (ny * nextW + nx) * 4;
        out[dst] = data[src];
        out[dst + 1] = data[src + 1];
        out[dst + 2] = data[src + 2];
        out[dst + 3] = data[src + 3];
      }
    }
    cur = { data: out, width: nextW, height: nextH };
  }
  return cur;
}

import { fileURLToPath } from 'node:url';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const src = decodePngToRgba(fs.readFileSync(INPUT_PNG));
  const outW = src.width + QUIET_PAD * 2;
  const outH = src.height + QUIET_PAD * 2;
  const outData = new Uint8ClampedArray(outW * outH * 4);
  outData.fill(255); // solid white background + quiet margin

  // Composite source RGBA over pure white background
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      const sIdx = (y * src.width + x) * 4;
      const dIdx = ((y + QUIET_PAD) * outW + (x + QUIET_PAD)) * 4;
      const a = src.data[sIdx + 3] / 255;
      outData[dIdx] = Math.round(src.data[sIdx] * a + 255 * (1 - a));
      outData[dIdx + 1] = Math.round(src.data[sIdx + 1] * a + 255 * (1 - a));
      outData[dIdx + 2] = Math.round(src.data[sIdx + 2] * a + 255 * (1 - a));
      outData[dIdx + 3] = 255;
    }
  }

  fs.mkdirSync(path.dirname(OUTPUT_PNG), { recursive: true });
  fs.writeFileSync(OUTPUT_PNG, encodeRgbaToPng(outData, outW, outH));

  // Verify round-trip PNG decoding + detection across all 4 CCW rotations
  const verifyImg = decodePngToRgba(fs.readFileSync(OUTPUT_PNG));
  for (let step = 0; step < 4; step += 1) {
    const rotated = rotateRgbaCCW(verifyImg, step);
    const detections = detectMarkersInImageData(rotated, { maxHamming: 0 });
    assert.equal(detections.length, 1, `Expected 1 detection at ${step * 90}° CCW, got ${detections.length}`);
    assert.equal(detections[0].id, 0, 'Expected marker ID 0 (CARD 01)');
    assert.equal(detections[0].cardNumber, 1, 'Expected CARD 01');
    assert.equal(detections[0].choice, CHOICES[step], `Expected ${CHOICES[step]} at ${step * 90}° CCW`);
    assert.equal(detections[0].hammingDistance, 0, 'Expected exact hammingDistance 0');
    console.log(`[PASS] ${step * 90}° CCW -> CARD 01 (ID 00) choice=${detections[0].choice} hamming=0`);
  }
  console.log(`[DONE] Saved ${OUTPUT_PNG} (${outW}x${outH} RGBA) — 4/4 rotations verified!`);
}
