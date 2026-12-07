// Draws the app icons into public/. Run with: node scripts/icons.ts
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

// Vertical gradients, top to bottom: the orange of the old logo ball, a soft shade on the white.
const BACKGROUND = { top: [255, 110, 74], bottom: [217, 35, 15] } as const;
const FOREGROUND = { top: [255, 255, 255], bottom: [240, 236, 236] } as const;
// SF Symbols "burst.fill" outline (M, C, L and Z commands only).
const GLYPH_PATH =
  'M23.7043 12.469C24.2666 12.1889 24.5424 11.8095 24.5424 11.4154C24.5424 11.0213 24.2687 10.6645 23.7043 10.4654L19.0825 8.86937L21.061 4.82309C21.1668 4.61357 21.2042 4.41228 21.2042 4.22557C21.2042 3.66774 20.7936 3.26748 20.2461 3.26748C20.0676 3.26748 19.856 3.30486 19.6486 3.41068L15.4591 5.45758L13.2751 0.790368C13.0428 0.26972 12.6571 0 12.2712 0C11.8853 0 11.5079 0.26972 11.2673 0.790368L9.08332 5.45758L4.89384 3.41068C4.68431 3.30486 4.48303 3.26748 4.29631 3.26748C3.74883 3.26748 3.33611 3.66774 3.33611 4.22557C3.33611 4.41228 3.37349 4.61357 3.47931 4.82309L5.45778 8.86937L0.835991 10.4654C0.284091 10.6542-2.22045e-16 11.0316-2.22045e-16 11.4258C-2.22045e-16 11.8095 0.27585 12.1889 0.835991 12.469L5.27278 14.5928L2.88099 19.6484C2.76482 19.8828 2.71498 20.0945 2.71498 20.2936C2.71498 20.787 3.0468 21.1375 3.5174 21.1375C3.70201 21.1375 3.92188 21.0669 4.15211 20.9322L9.81047 17.5845L11.3608 22.3809C11.5433 22.916 11.8999 23.1878 12.2712 23.1878C12.6529 23.1878 12.9991 22.916 13.1816 22.3809L14.7423 17.5845L20.4007 20.9322C20.6205 21.0669 20.8383 21.1271 21.0354 21.1271C21.4853 21.1271 21.8357 20.7974 21.8357 20.304C21.8357 20.1048 21.7755 19.8828 21.6697 19.6484L19.2696 14.5928Z';
const GLYPH_RATIO = 0.56; // glyph's longest side as a share of the icon
const SUPERSAMPLES = 4;
const CURVE_STEPS = 12;
const FAVICON_CORNER_RATIO = 0.22;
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

type Point = readonly [number, number];

// Flattens the glyph path into a closed polygon in glyph units.
function glyphPolygon(): Point[] {
  const tokens = GLYPH_PATH.match(/[MCLZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const points: Point[] = [];
  let i = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    const command = tokens[i++];
    if (command === 'M' || command === 'L') {
      points.push([num(), num()]);
    } else if (command === 'C') {
      const [x0, y0] = points[points.length - 1];
      const [x1, y1, x2, y2, x3, y3] = [num(), num(), num(), num(), num(), num()];
      for (let step = 1; step <= CURVE_STEPS; step++) {
        const t = step / CURVE_STEPS;
        const u = 1 - t;
        points.push([
          u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3,
          u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3,
        ]);
      }
    }
  }
  return points;
}

// Polygon scaled and centered for an image of the given size.
function placedGlyph(width: number, height: number): Point[] {
  const points = glyphPolygon();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const scale = (Math.min(width, height) * GLYPH_RATIO) / Math.max(maxX - minX, maxY - minY);
  const offsetX = (width - (maxX - minX) * scale) / 2 - minX * scale;
  const offsetY = (height - (maxY - minY) * scale) / 2 - minY * scale;
  return points.map(([x, y]) => [x * scale + offsetX, y * scale + offsetY]);
}

// Fraction of each pixel covered by the polygon (nonzero winding, supersampled).
function coverage(width: number, height: number): Float32Array {
  const polygon = placedGlyph(width, height);
  const hits = new Uint16Array(width * height);
  const gridWidth = width * SUPERSAMPLES;
  const gridHeight = height * SUPERSAMPLES;
  for (let sy = 0; sy < gridHeight; sy++) {
    const y = (sy + 0.5) / SUPERSAMPLES;
    const crossings: { x: number; winding: number }[] = [];
    for (let k = 0; k < polygon.length; k++) {
      const [x0, y0] = polygon[k];
      const [x1, y1] = polygon[(k + 1) % polygon.length];
      if (y0 <= y !== y1 <= y) {
        crossings.push({ x: x0 + ((y - y0) / (y1 - y0)) * (x1 - x0), winding: y1 > y0 ? 1 : -1 });
      }
    }
    crossings.sort((a, b) => a.x - b.x);
    let winding = 0;
    for (let k = 0; k < crossings.length - 1; k++) {
      winding += crossings[k].winding;
      if (winding === 0) continue;
      const from = Math.max(0, Math.ceil(crossings[k].x * SUPERSAMPLES - 0.5));
      const to = Math.min(gridWidth, Math.ceil(crossings[k + 1].x * SUPERSAMPLES - 0.5));
      for (let sx = from; sx < to; sx++)
        hits[Math.floor(sy / SUPERSAMPLES) * width + Math.floor(sx / SUPERSAMPLES)]++;
    }
  }
  return Float32Array.from(hits, (count) => count / (SUPERSAMPLES * SUPERSAMPLES));
}

function renderPixels(width: number, height: number): Buffer {
  const covered = coverage(width, height);
  const rowLength = 1 + width * CHANNELS_PER_PIXEL;
  const pixels = Buffer.alloc(rowLength * height);
  for (let y = 0; y < height; y++) {
    pixels[y * rowLength] = 0;
    for (let x = 0; x < width; x++) {
      const alpha = covered[y * width + x];
      const t = (y + 0.5) / height;
      for (let c = 0; c < CHANNELS_PER_PIXEL; c++) {
        const background = BACKGROUND.top[c] + (BACKGROUND.bottom[c] - BACKGROUND.top[c]) * t;
        const foreground = FOREGROUND.top[c] + (FOREGROUND.bottom[c] - FOREGROUND.top[c]) * t;
        pixels[y * rowLength + 1 + x * CHANNELS_PER_PIXEL + c] = Math.round(
          background + (foreground - background) * alpha,
        );
      }
    }
  }
  return pixels;
}

const hex = (rgb: readonly number[]) =>
  `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

function faviconSvg(): string {
  const size = 512;
  const path = placedGlyph(size, size)
    .map(([x, y], k) => `${k === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join('');
  const radius = Math.round(size * FAVICON_CORNER_RATIO);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(BACKGROUND.top)}" />
      <stop offset="1" stop-color="${hex(BACKGROUND.bottom)}" />
    </linearGradient>
    <linearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(FOREGROUND.top)}" />
      <stop offset="1" stop-color="${hex(FOREGROUND.bottom)}" />
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#bg)" />
  <path d="${path}Z" fill="url(#fg)" />
</svg>
`;
}

function encodePng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = BIT_DEPTH;
  header[9] = RGB_COLOR_TYPE;
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(renderPixels(width, height))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const { file, size } of ICONS) {
  writeFileSync(new URL(`../public/${file}`, import.meta.url), encodePng(size, size));
}

writeFileSync(new URL('../public/favicon.svg', import.meta.url), faviconSvg());
