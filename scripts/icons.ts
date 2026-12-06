// Draws the app icons into public/. Run with: node scripts/icons.ts
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const BACKGROUND = [17, 17, 17] as const;
const FOREGROUND = [255, 255, 255] as const;
const CIRCLE_RADIUS_RATIO = 0.28;
const CHANNELS_PER_PIXEL = 3;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RGB_COLOR_TYPE = 2;
const BIT_DEPTH = 8;

const ICONS = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'apple-touch-icon.png', size: 180 },
] as const;

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function renderPixels(size: number): Buffer {
  const center = size / 2;
  const radius = size * CIRCLE_RADIUS_RATIO;
  const rowLength = 1 + size * CHANNELS_PER_PIXEL;
  const pixels = Buffer.alloc(rowLength * size);
  for (let y = 0; y < size; y++) {
    pixels[y * rowLength] = 0;
    for (let x = 0; x < size; x++) {
      const inside = Math.hypot(x + 0.5 - center, y + 0.5 - center) <= radius;
      const color = inside ? FOREGROUND : BACKGROUND;
      pixels.set(color, y * rowLength + 1 + x * CHANNELS_PER_PIXEL);
    }
  }
  return pixels;
}

function encodePng(size: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = BIT_DEPTH;
  header[9] = RGB_COLOR_TYPE;
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(renderPixels(size))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const { file, size } of ICONS) {
  writeFileSync(new URL(`../public/${file}`, import.meta.url), encodePng(size));
}
