import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type { DailySummaryData } from '../../shared/types';
import { AllowlistedShareCardInput, ActivityHeatmapResponse, HeatmapLevel } from './types';
import { getPetHeatmapPalette } from './levels';

const CARD_WIDTH = 960;
const CARD_HEIGHT = 360;

const ALLOWED_PET_IDS = new Set([
  'cat',
  'capybara',
  'axolotl',
  'boba',
  'dragon',
  'eyeball',
  'raccoon',
  'tardigrade',
  'mushroom',
  'pickle'
]);

const ALLOWED_POSES = new Set(['idle', 'celebrate']);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.allocUnsafe(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.allocUnsafe(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function parseHexRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
      255
    ];
  }
  return [255, 255, 255, 255];
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

interface DecodedImage {
  width: number;
  height: number;
  rgba: Uint8Array;
}

function decodePngRgba(filePath: string): DecodedImage | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath);
    if (raw.length < 24 || raw.readUInt32BE(0) !== 0x89504e47) return null;

    let offset = 8;
    let width = 0;
    let height = 0;
    let bitDepth = 8;
    let colorType = 6;
    const idatChunks: Buffer[] = [];

    while (offset + 8 <= raw.length) {
      const length = raw.readUInt32BE(offset);
      const type = raw.toString('ascii', offset + 4, offset + 8);
      const dataStart = offset + 8;
      const dataEnd = dataStart + length;
      if (dataEnd + 4 > raw.length) break;

      if (type === 'IHDR' && length >= 13) {
        width = raw.readUInt32BE(dataStart);
        height = raw.readUInt32BE(dataStart + 4);
        bitDepth = raw[dataStart + 8];
        colorType = raw[dataStart + 9];
      } else if (type === 'IDAT') {
        idatChunks.push(raw.subarray(dataStart, dataEnd));
      } else if (type === 'IEND') {
        break;
      }
      offset = dataEnd + 4;
    }

    if (width <= 0 || height <= 0 || bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
      return null;
    }

    const bpp = colorType === 6 ? 4 : 3;
    const stride = width * bpp;
    const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
    const recon = new Uint8Array(height * stride);

    for (let y = 0; y < height; y++) {
      const rowOffset = y * (stride + 1);
      const filter = inflated[rowOffset];
      const dstRow = y * stride;
      const prevRow = (y - 1) * stride;

      for (let i = 0; i < stride; i++) {
        const xVal = inflated[rowOffset + 1 + i];
        const a = i >= bpp ? recon[dstRow + i - bpp] : 0;
        const b = y > 0 ? recon[prevRow + i] : 0;
        const c = y > 0 && i >= bpp ? recon[prevRow + i - bpp] : 0;
        let out = xVal;
        if (filter === 1) out = (xVal + a) & 0xff;
        else if (filter === 2) out = (xVal + b) & 0xff;
        else if (filter === 3) out = (xVal + ((a + b) >> 1)) & 0xff;
        else if (filter === 4) out = (xVal + paethPredictor(a, b, c)) & 0xff;
        recon[dstRow + i] = out;
      }
    }

    if (colorType === 6) {
      return { width, height, rgba: recon };
    }

    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i];
      rgba[j + 1] = recon[i + 1];
      rgba[j + 2] = recon[i + 2];
      rgba[j + 3] = 255;
    }
    return { width, height, rgba };
  } catch {
    return null;
  }
}

// 5x7 crisp pixel bitmap font for allowlisted share card labels (alphanumeric + basic punctuation)
const FONT_5X7: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '00100', '00100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
};

class PixelCanvas {
  public readonly data: Uint8Array;
  constructor(
    public readonly width: number,
    public readonly height: number,
    bgHex: string
  ) {
    this.data = new Uint8Array(width * height * 4);
    const [r, g, b, a] = parseHexRgba(bgHex);
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = r;
      this.data[i + 1] = g;
      this.data[i + 2] = b;
      this.data[i + 3] = a;
    }
  }

  public blendPixel(x: number, y: number, r: number, g: number, b: number, a: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || a <= 0) return;
    const idx = (y * this.width + x) * 4;
    if (a >= 255) {
      this.data[idx] = r;
      this.data[idx + 1] = g;
      this.data[idx + 2] = b;
      this.data[idx + 3] = 255;
      return;
    }
    const alpha = a / 255;
    const inv = 1 - alpha;
    this.data[idx] = Math.round(r * alpha + this.data[idx] * inv);
    this.data[idx + 1] = Math.round(g * alpha + this.data[idx + 1] * inv);
    this.data[idx + 2] = Math.round(b * alpha + this.data[idx + 2] * inv);
    this.data[idx + 3] = 255;
  }

  public fillRoundedRect(x: number, y: number, w: number, h: number, radius: number, hex: string, alpha = 255): void {
    const [r, g, b] = parseHexRgba(hex);
    const rad = Math.min(radius, Math.floor(w / 2), Math.floor(h / 2));
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if (rad > 0) {
          const dx = px < rad ? rad - px - 0.5 : px >= w - rad ? px - (w - rad) + 0.5 : 0;
          const dy = py < rad ? rad - py - 0.5 : py >= h - rad ? py - (h - rad) + 0.5 : 0;
          if (dx > 0 && dy > 0 && dx * dx + dy * dy > rad * rad) continue;
        }
        this.blendPixel(x + px, y + py, r, g, b, alpha);
      }
    }
  }

  public strokeRectDotted(x: number, y: number, w: number, h: number, hex: string, alpha = 110): void {
    const [r, g, b] = parseHexRgba(hex);
    for (let px = 0; px < w; px++) {
      if (px % 2 === 0) {
        this.blendPixel(x + px, y, r, g, b, alpha);
        this.blendPixel(x + px, y + h - 1, r, g, b, alpha);
      }
    }
    for (let py = 0; py < h; py++) {
      if (py % 2 === 0) {
        this.blendPixel(x, y + py, r, g, b, alpha);
        this.blendPixel(x + w - 1, y + py, r, g, b, alpha);
      }
    }
  }

  public strokeRectSolid(x: number, y: number, w: number, h: number, hex: string, alpha = 35): void {
    const [r, g, b] = parseHexRgba(hex);
    for (let px = 0; px < w; px++) {
      this.blendPixel(x + px, y, r, g, b, alpha);
      this.blendPixel(x + px, y + h - 1, r, g, b, alpha);
    }
    for (let py = 0; py < h; py++) {
      this.blendPixel(x, y + py, r, g, b, alpha);
      this.blendPixel(x + w - 1, y + py, r, g, b, alpha);
    }
  }

  public drawText(x: number, y: number, text: string, scale: number, hex: string): void {
    const [r, g, b] = parseHexRgba(hex);
    const upper = text.toUpperCase();
    let cursorX = x;
    for (const ch of upper) {
      const glyph = FONT_5X7[ch] || FONT_5X7[' '];
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] === '1') {
            for (let sy = 0; sy < scale; sy++) {
              for (let sx = 0; sx < scale; sx++) {
                this.blendPixel(cursorX + col * scale + sx, y + row * scale + sy, r, g, b, 255);
              }
            }
          }
        }
      }
      cursorX += 6 * scale;
    }
  }

  public drawScaledImage(img: DecodedImage, dx: number, dy: number, targetW: number, targetH: number): void {
    for (let y = 0; y < targetH; y++) {
      const sy = Math.min(img.height - 1, Math.floor((y * img.height) / targetH));
      for (let x = 0; x < targetW; x++) {
        const sx = Math.min(img.width - 1, Math.floor((x * img.width) / targetW));
        const idx = (sy * img.width + sx) * 4;
        this.blendPixel(dx + x, dy + y, img.rgba[idx], img.rgba[idx + 1], img.rgba[idx + 2], img.rgba[idx + 3]);
      }
    }
  }
}

function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const scanlines = Buffer.allocUnsafe(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const outOff = y * (stride + 1);
    scanlines[outOff] = 0; // filter None
    scanlines.set(rgba.subarray(y * stride, (y + 1) * stride), outOff + 1);
  }

  const compressed = zlib.deflateSync(scanlines, { level: 6 });
  return Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

function resolvePetSpritePath(petId: string, pose: string): string | null {
  const safeId = ALLOWED_PET_IDS.has(petId) ? petId : 'cat';
  const safePose = ALLOWED_POSES.has(pose) ? pose : 'idle';
  const candidates = [
    path.join(__dirname, `../../../assets/pets/${safeId}/${safePose}.png`),
    path.join(process.cwd(), `assets/pets/${safeId}/${safePose}.png`)
  ];
  for (const c of candidates) {
    const unpacked = c.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpacked)) return unpacked;
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function formatMonthRange(startDate: string, endDate: string): string {
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const parse = (d: string) => {
    const [y, m] = d.split('-').map(Number);
    return `${months[(m - 1) % 12] || 'JAN'} ${y}`;
  };
  return `${parse(startDate)} - ${parse(endDate)}`;
}

/** Strict allowlist extractor ensuring zero window titles, URLs, app names, OCR, or goal text can reach the PNG renderer. */
export function buildAllowlistedShareCardInput(heatmap: ActivityHeatmapResponse): AllowlistedShareCardInput {
  const safePetId = ALLOWED_PET_IDS.has(heatmap.pet.petId) ? heatmap.pet.petId : 'cat';
  const safePose = ALLOWED_POSES.has(heatmap.pet.pose) ? heatmap.pet.pose : 'idle';
  const safeName = String(heatmap.pet.name || 'MOCHI')
    .replace(/[^a-zA-Z0-9 _.-]/g, '')
    .trim()
    .slice(0, 18) || 'MOCHI';

  return {
    petId: safePetId,
    petName: safeName,
    petPose: safePose,
    rangeLabel: formatMonthRange(heatmap.rangeStartDate, heatmap.todayDate),
    totalFocusHours: Number(heatmap.stats.totalFocusHours) || 0,
    currentStreak: Math.max(0, Math.round(heatmap.stats.currentStreak)),
    longestStreak: Math.max(0, Math.round(heatmap.stats.longestStreak)),
    days: heatmap.days.map((d) => ({
      date: d.date,
      level: d.level as HeatmapLevel,
      isNoData: Boolean(d.isNoData),
      isBeforeFirstDay: Boolean(d.isBeforeFirstDay),
      isFuture: Boolean(d.isFuture)
    }))
  };
}

export function renderShareCardPng(input: AllowlistedShareCardInput): Buffer {
  const palette = getPetHeatmapPalette(input.petId);
  const canvas = new PixelCanvas(CARD_WIDTH, CARD_HEIGHT, palette.canvas);

  // Outer card surface (#111114)
  canvas.fillRoundedRect(16, 16, CARD_WIDTH - 32, CARD_HEIGHT - 32, 16, palette.card);
  canvas.strokeRectSolid(16, 16, CARD_WIDTH - 32, CARD_HEIGHT - 32, '#FFFFFF', 26);

  // Header labels (off-white #F6F3EE & muted gray)
  canvas.drawText(40, 40, 'YEAR IN BLIPS', 2, palette.text);
  const rangeStr = input.rangeLabel.replace(/[^A-Z0-9 -]/gi, '').slice(0, 22);
  canvas.drawText(CARD_WIDTH - 40 - rangeStr.length * 12, 42, rangeStr, 2, palette.muted);

  // Pet sprite + stats pill row
  const spritePath = resolvePetSpritePath(input.petId, input.petPose);
  const petImg = spritePath ? decodePngRgba(spritePath) : null;
  if (petImg) {
    canvas.drawScaledImage(petImg, 40, 74, 72, 72);
  } else {
    canvas.fillRoundedRect(40, 74, 72, 72, 12, palette.levels[3]);
  }

  canvas.drawText(130, 82, input.petName, 3, palette.text);
  canvas.drawText(
    130,
    118,
    `TOTAL ${input.totalFocusHours.toFixed(1)}H   STREAK ${input.currentStreak}D   BEST ${input.longestStreak}D`,
    2,
    palette.accent
  );

  // 53-week Monday-start grid
  const sq = 13;
  const gap = 3;
  const step = sq + gap;
  const totalCols = Math.ceil(input.days.length / 7);
  const gridW = totalCols * step - gap;
  const gridLeft = Math.max(40, Math.floor((CARD_WIDTH - gridW) / 2));
  const gridTop = 166;

  for (let i = 0; i < input.days.length; i++) {
    const day = input.days[i];
    if (day.isFuture || day.isBeforeFirstDay) continue;
    const col = Math.floor(i / 7);
    const row = i % 7;
    const x = gridLeft + col * step;
    const y = gridTop + row * step;

    if (day.isNoData) {
      canvas.strokeRectDotted(x, y, sq, sq, palette.text, 75);
    } else {
      const lvl = Math.max(0, Math.min(4, day.level)) as HeatmapLevel;
      canvas.fillRoundedRect(x, y, sq, sq, 3, palette.levels[lvl]);
      if (lvl === 0) {
        canvas.strokeRectSolid(x, y, sq, sq, '#FFFFFF', 18);
      }
    }
  }

  // Bottom footer + compact legend
  const footerY = 304;
  canvas.drawText(40, footerY, 'BLIP - LOCAL-FIRST FOCUS', 2, palette.muted);

  const legendStartX = CARD_WIDTH - 40 - 5 * 16 - 60;
  canvas.drawText(legendStartX - 66, footerY, 'LESS', 2, palette.muted);
  for (let l = 0; l < 5; l++) {
    canvas.fillRoundedRect(legendStartX + l * 16, footerY - 1, 12, 12, 3, palette.levels[l]);
  }
  canvas.drawText(legendStartX + 5 * 16 + 8, footerY, 'MORE', 2, palette.muted);

  return encodeRgbaToPng(CARD_WIDTH, CARD_HEIGHT, canvas.data);
}

const ALLOWED_RECAP_MOODS = new Set(['THRIVING', 'STEADY', 'TIRED', 'COZY', 'FOCUSED', 'CALM']);
const ALLOWED_RECAP_CATEGORIES: Record<string, { label: string; color: string }> = {
  coding: { label: 'CODING', color: '#A855F7' },
  learning: { label: 'LEARN', color: '#0099FF' },
  writing: { label: 'WRITING', color: '#22C55E' },
  communication: { label: 'COMMS', color: '#E2E8F0' },
  meeting: { label: 'MEET', color: '#38BDF8' },
  admin: { label: 'ADMIN', color: '#737373' },
  entertainment: { label: 'BREAK', color: '#FB923C' },
  social: { label: 'SOCIAL', color: '#F43F5E' },
  'browsing-unknown': { label: 'WEB', color: '#64748B' }
};

/** Strictly allowlisted Nightly Recap share card data — ZERO window titles, URLs, app names, OCR, or goal text. */
export interface AllowlistedRecapShareCardInput {
  date: string;
  petId: string;
  petName: string;
  petMood: string;
  focusScore: number;
  focusMinutes: number;
  activeMinutes: number;
  longestStreakMin: number;
  goalsDone: number;
  goalsTotal: number;
  goalProgress: number;
  categories: Array<{ key: string; label: string; color: string; pct: number }>;
}

export function buildAllowlistedRecapShareCardInput(
  summary: DailySummaryData,
  petProfile?: { petId?: string; name?: string }
): AllowlistedRecapShareCardInput {
  const b = (summary?.openui?.hostBindings || {}) as Record<string, unknown>;
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(summary?.date || ''))
    ? String(summary.date)
    : /^\d{4}-\d{2}-\d{2}$/.test(String(b.$dateLabel || ''))
    ? String(b.$dateLabel)
    : 'TODAY';

  const safePetId = ALLOWED_PET_IDS.has(String(petProfile?.petId || '')) ? String(petProfile?.petId) : 'cat';
  const safePetName =
    String(petProfile?.name || b.$petName || 'MOCHI')
      .replace(/[^a-zA-Z0-9 _.-]/g, '')
      .trim()
      .slice(0, 14) || 'MOCHI';

  const rawMood = String(b.$petMood || 'STEADY').toUpperCase().trim();
  const safeMood = ALLOWED_RECAP_MOODS.has(rawMood) ? rawMood : 'STEADY';

  const clampInt = (val: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(val) || 0)));
  const agg = summary?.aggregates;
  const aggActiveMin = agg?.total_active_ms ? Math.round(agg.total_active_ms / 60_000) : 0;
  const focusMinutes = clampInt(b.$focusMinutes ?? aggActiveMin, 1440);
  const activeMinutes = clampInt(b.$activeMinutes ?? aggActiveMin, 1440);
  const longestStreakMin = clampInt(b.$longestStreakMin ?? agg?.longest_focus_streak_min, 1440);
  const goalsDone = clampInt(b.$goalsDone ?? 0, 99);
  const goalsTotal = clampInt(b.$goalsTotal ?? 0, 99);
  const goalProgress =
    b.$goalProgress !== undefined
      ? clampInt(b.$goalProgress, 100)
      : goalsTotal > 0
      ? clampInt((goalsDone / goalsTotal) * 100, 100)
      : clampInt(agg?.goal_progress ?? 0, 100);
  const focusScore = clampInt(b.$focusScore ?? goalProgress, 100);

  const rawCats = Array.isArray(b.$categoryItems) ? b.$categoryItems : [];
  const categories = rawCats
    .map((item: any) => {
      const key = String(item?.category || '').toLowerCase().trim();
      const meta = ALLOWED_RECAP_CATEGORIES[key];
      if (!meta) return null;
      return {
        key,
        label: meta.label,
        color: meta.color,
        pct: clampInt(item?.pct, 100)
      };
    })
    .filter((x): x is { key: string; label: string; color: string; pct: number } => Boolean(x && x.pct > 0))
    .slice(0, 4);

  return {
    date: safeDate,
    petId: safePetId,
    petName: safePetName,
    petMood: safeMood,
    focusScore,
    focusMinutes,
    activeMinutes,
    longestStreakMin,
    goalsDone,
    goalsTotal,
    goalProgress,
    categories
  };
}

function formatDurationShort(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  if (m >= 60) {
    return `${Math.floor(m / 60)}H ${m % 60}M`;
  }
  return `${m}M`;
}

export function renderRecapShareCardPng(input: AllowlistedRecapShareCardInput): Buffer {
  const width = 880;
  const height = 360;
  const palette = getPetHeatmapPalette(input.petId);
  const canvas = new PixelCanvas(width, height, palette.canvas);

  // Outer card frame matching Framer dark UI
  canvas.fillRoundedRect(16, 16, width - 32, height - 32, 18, palette.card);
  canvas.strokeRectSolid(16, 16, width - 32, height - 32, '#FFFFFF', 26);

  // Header
  canvas.drawText(40, 38, 'NIGHTLY RECAP', 2, palette.text);
  const dateText = input.date.replace(/[^A-Z0-9 -]/gi, '').slice(0, 14);
  canvas.drawText(width - 40 - dateText.length * 12, 38, dateText, 2, palette.muted);

  // Pet sprite + identity block
  canvas.fillRoundedRect(40, 74, 84, 84, 14, '#1A1A22');
  canvas.strokeRectSolid(40, 74, 84, 84, palette.accent, 90);
  const spritePath = resolvePetSpritePath(input.petId, 'celebrate') || resolvePetSpritePath(input.petId, 'idle');
  const petImg = spritePath ? decodePngRgba(spritePath) : null;
  if (petImg) {
    canvas.drawScaledImage(petImg, 48, 82, 68, 68);
  } else {
    canvas.fillRoundedRect(52, 86, 60, 60, 10, palette.accent);
  }

  canvas.drawText(142, 86, input.petName, 3, palette.text);
  canvas.drawText(142, 124, `MOOD: ${input.petMood}`, 2, palette.accent);

  // 4 Allowlisted Stat Tiles
  const tiles: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'FOCUS SCORE', value: `${input.focusScore}/100`, accent: true },
    { label: 'FOCUSED TIME', value: formatDurationShort(input.focusMinutes) },
    { label: 'BEST STREAK', value: formatDurationShort(input.longestStreakMin) },
    { label: 'GOALS DONE', value: `${input.goalsDone}/${input.goalsTotal}` }
  ];

  const tileW = 190;
  const tileH = 74;
  const tileGap = 14;
  const rowTop = 180;
  tiles.forEach((tile, idx) => {
    const tx = 40 + idx * (tileW + tileGap);
    canvas.fillRoundedRect(tx, rowTop, tileW, tileH, 12, '#1A1A22');
    canvas.strokeRectSolid(tx, rowTop, tileW, tileH, tile.accent ? palette.accent : '#FFFFFF', tile.accent ? 75 : 22);
    canvas.drawText(tx + 14, rowTop + 14, tile.label, 1, palette.muted);
    canvas.drawText(tx + 14, rowTop + 36, tile.value, 2, tile.accent ? palette.accent : palette.text);
  });

  // Category Mix Bar + Chips
  const barX = 40;
  const barY = 272;
  const barW = width - 80;
  canvas.fillRoundedRect(barX, barY, barW, 8, 4, '#1A1A22');
  if (input.categories.length > 0) {
    const totalPct = input.categories.reduce((acc, c) => acc + c.pct, 0) || 100;
    let curX = barX;
    input.categories.forEach((cat, idx) => {
      const segW = idx === input.categories.length - 1 ? barX + barW - curX : Math.max(12, Math.floor((cat.pct / totalPct) * barW));
      canvas.fillRoundedRect(curX, barY, Math.max(4, segW - 2), 8, 4, cat.color);
      curX += segW;
    });
  }

  // Footer + compact category legend
  const footerY = 302;
  canvas.drawText(40, footerY, 'BLIP - LOCAL-FIRST FOCUS', 2, palette.muted);
  let chipX = width - 40;
  for (let i = input.categories.length - 1; i >= 0; i--) {
    const cat = input.categories[i];
    const txt = `${cat.label} ${cat.pct}%`;
    const txtW = txt.length * 6;
    chipX -= txtW;
    if (chipX < 380) break;
    canvas.drawText(chipX, footerY + 3, txt, 1, cat.color);
    chipX -= 18;
  }

  return encodeRgbaToPng(width, height, canvas.data);
}
