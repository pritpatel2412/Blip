export type AsciiRenderMode =
  | 'characters'
  | 'dither'
  | 'mosaic'
  | 'pixel'
  | 'dots'
  | 'cross'
  | 'diamond'
  | 'voxel'
  | 'lego'
  | 'mixed'
  | 'lines'
  | 'diagonal'
  | 'braille'
  | 'disco'
  | 'hexdump'
  | 'matrix'
  | 'rings'
  | 'hearts'
  | 'stars'
  | 'hexagons'
  | 'triangles'
  | 'bubbles'
  | 'hatch'
  | 'contour'
  | 'halfblocks';

export type AsciiBgMode = 'none' | 'solid' | 'photo' | 'blurred';
export type AsciiCharSet = 'standard' | 'dense' | 'blocks' | 'minimal' | 'custom';
export type AsciiAnimStyle = 'wave' | 'pulse' | 'shimmer' | 'ripple' | 'flicker';
export type AsciiBlurType = 'off' | 'gaussian' | 'directional' | 'tilt' | 'radial' | 'progressive';

export interface AsciiPfxChannel {
  enabled: boolean;
  intensity: number;
}

export interface AsciiLightPoint {
  x: number;
  y: number;
  radius: number;
  intensity: number;
  color?: string;
}

export interface AsciiConfig {
  renderMode: AsciiRenderMode;
  bgMode: AsciiBgMode;
  bgColor?: string;
  bgBlur: number;
  bgOpacity: number;
  cellSize: number;
  coverage: number;
  invert: boolean;
  styleBlend: GlobalCompositeOperation;
  charSet: AsciiCharSet;
  customChars: string;
  brightness: number;
  contrast: number;
  edgeEmphasis: number;
  density: number;
  toneCurve: Array<{ x: number; y: number }>;
  tint: string;
  tintOpacity: number;
  overlayBlend: GlobalCompositeOperation;
  saturation: number;
  grayscale: number;
  blurType: AsciiBlurType;
  blurAmount: number;
  blurAngle: number;
  directionalBothSides: boolean;
  tiltFocus: number;
  tiltPosition: number;
  tiltFeather: number;
  lensFocus: number;
  blurCenterX: number;
  blurCenterY: number;
  progressivePosition: number;
  progressiveReverse: boolean;
  pfx: {
    vignette: AsciiPfxChannel;
    scanLines: AsciiPfxChannel;
    chromatic: AsciiPfxChannel;
    bloom: AsciiPfxChannel;
    filmGrain: AsciiPfxChannel;
    glitch: AsciiPfxChannel;
    pixelate: AsciiPfxChannel;
    halftone: AsciiPfxChannel;
    filmDust: AsciiPfxChannel;
  };
  animated: boolean;
  animStyle: AsciiAnimStyle;
  animSpeed: AsciiPfxChannel;
  animIntensity: AsciiPfxChannel;
  lights: {
    enabled: boolean;
    points: AsciiLightPoint[];
  };
  mask: {
    enabled: boolean;
    tool: string;
    brushSize: number;
    showOverlay: boolean;
    invert: boolean;
    dataUrl: string | null;
    shapes: unknown[];
  };
}

/** Exact "Base" preset configuration from 21st.dev ASCII specification. */
export const DEFAULT_BASE_ASCII_CONFIG: AsciiConfig = {
  renderMode: 'dither',
  bgMode: 'none',
  bgColor: '#050507',
  bgBlur: 12,
  bgOpacity: 90,
  cellSize: 9,
  coverage: 100,
  invert: false,
  styleBlend: 'source-over',
  charSet: 'standard',
  customChars: '',
  brightness: 0,
  contrast: 158,
  edgeEmphasis: 0,
  density: 20,
  toneCurve: [
    { x: 0, y: 0 },
    { x: 1, y: 1 }
  ],
  tint: '#3ca6ff',
  tintOpacity: 0,
  overlayBlend: 'multiply',
  saturation: 100,
  grayscale: 0,
  blurType: 'off',
  blurAmount: 35,
  blurAngle: 0,
  directionalBothSides: false,
  tiltFocus: 35,
  tiltPosition: 50,
  tiltFeather: 15,
  lensFocus: 40,
  blurCenterX: 50,
  blurCenterY: 50,
  progressivePosition: 55,
  progressiveReverse: false,
  pfx: {
    vignette: { enabled: false, intensity: 38 },
    scanLines: { enabled: false, intensity: 40 },
    chromatic: { enabled: false, intensity: 15 },
    bloom: { enabled: false, intensity: 25 },
    filmGrain: { enabled: false, intensity: 30 },
    glitch: { enabled: false, intensity: 20 },
    pixelate: { enabled: false, intensity: 15 },
    halftone: { enabled: false, intensity: 20 },
    filmDust: { enabled: false, intensity: 20 }
  },
  animated: true,
  animStyle: 'pulse',
  animSpeed: { enabled: true, intensity: 100 },
  animIntensity: { enabled: true, intensity: 60 },
  lights: { enabled: false, points: [] },
  mask: {
    enabled: false,
    tool: 'freehand',
    brushSize: 30,
    showOverlay: false,
    invert: false,
    dataUrl: null,
    shapes: []
  }
};

const CHAR_SETS: Record<Exclude<AsciiCharSet, 'custom'>, string> = {
  standard: ' .:-=+*#%@',
  dense: ' .`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  blocks: ' ░▒▓█',
  minimal: ' ·+#'
};

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

const HEX_CHARS = '0123456789ABCDEF';
const MATRIX_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$+-*/=%"\'#&_(),.;:?!\\|{}<>[]^~';

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

function hashCell(col: number, row: number): number {
  const x = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function evalToneCurve(norm: number, curve: Array<{ x: number; y: number }>): number {
  if (!curve || curve.length < 2) return norm;
  const x = Math.min(1, Math.max(0, norm));
  for (let i = 0; i < curve.length - 1; i++) {
    const a = curve[i];
    const b = curve[i + 1];
    if (x >= a.x && x <= b.x) {
      const span = Math.max(0.0001, b.x - a.x);
      const t = (x - a.x) / span;
      return Math.min(1, Math.max(0, a.y + (b.y - a.y) * t));
    }
  }
  return x;
}

function adjustPixelColor(
  r: number,
  g: number,
  b: number,
  cfg: AsciiConfig,
  curveLut: Uint8Array
): [number, number, number] {
  // 1. Brightness & Contrast
  const bOff = (cfg.brightness / 100) * 128;
  const cFactor = Math.max(0, cfg.contrast / 100);
  let nr = (r + bOff - 128) * cFactor + 128;
  let ng = (g + bOff - 128) * cFactor + 128;
  let nb = (b + bOff - 128) * cFactor + 128;

  nr = curveLut[clampByte(nr)];
  ng = curveLut[clampByte(ng)];
  nb = curveLut[clampByte(nb)];

  // 2. Saturation & Grayscale
  const luma = 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
  const sat = Math.max(0, cfg.saturation / 100);
  nr = luma + (nr - luma) * sat;
  ng = luma + (ng - luma) * sat;
  nb = luma + (nb - luma) * sat;

  const grayAmt = Math.min(1, Math.max(0, cfg.grayscale / 100));
  if (grayAmt > 0) {
    nr = nr + (luma - nr) * grayAmt;
    ng = ng + (luma - ng) * grayAmt;
    nb = nb + (luma - nb) * grayAmt;
  }

  return [clampByte(nr), clampByte(ng), clampByte(nb)];
}

function buildCurveLut(curve: Array<{ x: number; y: number }>): Uint8Array {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = clampByte(evalToneCurve(i / 255, curve) * 255);
  }
  return lut;
}

function computeAnimMod(
  col: number,
  row: number,
  cols: number,
  rows: number,
  timeSec: number,
  cfg: AsciiConfig,
  pointer?: { x: number; y: number; active: boolean }
): number {
  if (!cfg.animated) return 1;
  const speed = cfg.animSpeed.enabled ? cfg.animSpeed.intensity / 100 : 0;
  const amp = cfg.animIntensity.enabled ? cfg.animIntensity.intensity / 100 : 0;
  if (speed <= 0 || amp <= 0) return 1;

  const t = timeSec * speed * 2.4;
  const nx = col / Math.max(1, cols - 1);
  const ny = row / Math.max(1, rows - 1);

  let wave = 0;
  if (cfg.animStyle === 'wave') {
    wave = Math.sin(nx * 6.5 - t * 1.4 + ny * 3.2);
  } else if (cfg.animStyle === 'shimmer') {
    wave = Math.sin(t * 2.1 + hashCell(col, row) * Math.PI * 2);
  } else if (cfg.animStyle === 'ripple') {
    const cx = pointer?.active ? pointer.x : 0.5;
    const cy = pointer?.active ? pointer.y : 0.5;
    const dist = Math.hypot(nx - cx, ny - cy);
    wave = Math.sin(dist * 18 - t * 2.4);
  } else if (cfg.animStyle === 'flicker') {
    const bucket = Math.floor(t * 3.5);
    wave = hashCell(col + bucket * 7, row - bucket * 3) * 2 - 1;
  } else {
    // 'pulse' (Base preset default) + subtle cursor proximity boost when hovering
    const basePulse = Math.sin(t * 1.35 + (nx + ny) * 2.4) * 0.65 + Math.cos(t * 0.9 - nx * 3.1) * 0.35;
    wave = basePulse;
    if (pointer?.active) {
      const dist = Math.hypot(nx - pointer.x, ny - pointer.y);
      wave += Math.max(0, 1 - dist * 2.6) * Math.sin(dist * 14 - t * 3.0) * 0.85;
    }
  }

  return Math.max(0.15, Math.min(1.65, 1 + wave * 0.42 * amp));
}

function drawPolygon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, sides: number, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number) {
  const inner = outer * 0.46;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.72);
  ctx.bezierCurveTo(cx - s * 1.1, cy + s * 0.1, cx - s * 0.9, cy - s * 0.85, cx, cy - s * 0.28);
  ctx.bezierCurveTo(cx + s * 0.9, cy - s * 0.85, cx + s * 1.1, cy + s * 0.1, cx, cy + s * 0.72);
  ctx.closePath();
}

function resolveCharRamp(cfg: AsciiConfig): string {
  if (cfg.charSet === 'custom' && cfg.customChars.length > 0) return cfg.customChars;
  if (cfg.charSet === 'custom') return CHAR_SETS.standard;
  return CHAR_SETS[cfg.charSet] || CHAR_SETS.standard;
}

export interface AsciiScratchBuffers {
  srcCanvas: HTMLCanvasElement;
  effectCanvas: HTMLCanvasElement;
  workCanvas: HTMLCanvasElement;
  maskImg: HTMLImageElement | null;
  maskSrcUrl: string | null;
}

export function createAsciiScratch(): AsciiScratchBuffers {
  return {
    srcCanvas: document.createElement('canvas'),
    effectCanvas: document.createElement('canvas'),
    workCanvas: document.createElement('canvas'),
    maskImg: null,
    maskSrcUrl: null
  };
}

/**
 * Full 8-step Canvas2D rasterizer implementing the 21st.dev "Base" ASCII/dither pipeline.
 */
export function renderAsciiFrame(
  targetCtx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  cfg: AsciiConfig,
  scratch: AsciiScratchBuffers,
  timeSec: number,
  pointer?: { x: number; y: number; active: boolean }
): void {
  if (width <= 0 || height <= 0) return;

  const { srcCanvas, effectCanvas, workCanvas } = scratch;
  if (srcCanvas.width !== width || srcCanvas.height !== height) {
    srcCanvas.width = width;
    srcCanvas.height = height;
    effectCanvas.width = width;
    effectCanvas.height = height;
    workCanvas.width = width;
    workCanvas.height = height;
  }

  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const ectx = effectCanvas.getContext('2d', { willReadFrequently: true });
  const wctx = workCanvas.getContext('2d');
  if (!sctx || !ectx || !wctx) return;

  // Step 1: Draw source photo centered/contained or cover-fitted into offscreen source buffer
  sctx.clearRect(0, 0, width, height);
  sctx.drawImage(source, 0, 0, width, height);

  targetCtx.clearRect(0, 0, width, height);

  // Step 1b: Render optional backdrop behind the ASCII grid
  if (cfg.bgMode !== 'none') {
    targetCtx.save();
    targetCtx.globalAlpha = Math.min(1, Math.max(0, cfg.bgOpacity / 100));
    if (cfg.bgMode === 'solid') {
      targetCtx.fillStyle = cfg.bgColor || '#050507';
      targetCtx.fillRect(0, 0, width, height);
    } else if (cfg.bgMode === 'photo') {
      targetCtx.drawImage(srcCanvas, 0, 0);
    } else if (cfg.bgMode === 'blurred') {
      targetCtx.filter = `blur(${Math.max(0, cfg.bgBlur)}px)`;
      targetCtx.drawImage(srcCanvas, 0, 0);
    }
    targetCtx.restore();
  }

  // Step 2: Sample pixel grid into cellSize blocks
  const cell = Math.max(4, Math.round(cfg.cellSize));
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const srcData = sctx.getImageData(0, 0, width, height).data;
  const curveLut = buildCurveLut(cfg.toneCurve);
  const ramp = resolveCharRamp(cfg);
  const densityFloor = (100 - Math.min(100, Math.max(0, cfg.density))) / 100;

  ectx.clearRect(0, 0, width, height);
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';

  const mode = cfg.renderMode;
  const needsFont =
    mode === 'characters' || mode === 'hexdump' || mode === 'matrix' || mode === 'braille' || mode === 'mixed';
  if (needsFont) {
    ectx.font = `700 ${Math.max(6, Math.round(cell * 1.02))}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  }

  // Precompute cell averages first so edgeEmphasis & contour can compare neighbors cleanly
  const cellR = new Float32Array(cols * rows);
  const cellG = new Float32Array(cols * rows);
  const cellB = new Float32Array(cols * rows);
  const cellA = new Float32Array(cols * rows);
  const cellL = new Float32Array(cols * rows);

  for (let row = 0; row < rows; row++) {
    const y0 = row * cell;
    const y1 = Math.min(height, y0 + cell);
    for (let col = 0; col < cols; col++) {
      const x0 = col * cell;
      const x1 = Math.min(width, x0 + cell);
      let sr = 0, sg = 0, sb = 0, sa = 0, count = 0;
      // Sample every 2nd pixel inside large cells to keep mobile/desktop 60fps
      const step = cell >= 10 ? 2 : 1;
      for (let py = y0; py < y1; py += step) {
        const rowOff = py * width * 4;
        for (let px = x0; px < x1; px += step) {
          const i = rowOff + px * 4;
          const a = srcData[i + 3];
          sr += srcData[i];
          sg += srcData[i + 1];
          sb += srcData[i + 2];
          sa += a;
          count++;
        }
      }
      const idx = row * cols + col;
      if (count > 0 && sa > 0) {
        const [ar, ag, ab] = adjustPixelColor(sr / count, sg / count, sb / count, cfg, curveLut);
        const alphaNorm = sa / (count * 255);
        cellR[idx] = ar;
        cellG[idx] = ag;
        cellB[idx] = ab;
        cellA[idx] = alphaNorm;
        let luma = (0.2126 * ar + 0.7152 * ag + 0.0722 * ab) / 255;
        if (cfg.invert) luma = 1 - luma;
        cellL[idx] = luma;
      }
    }
  }

  const edgeGain = Math.max(0, cfg.edgeEmphasis / 100);

  // Step 3: Render primitive per cell according to renderMode
  for (let row = 0; row < rows; row++) {
    const cy = row * cell + cell * 0.5;
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const alpha = cellA[idx];
      if (alpha < 0.06) continue;
      if (cfg.coverage < 100 && hashCell(col, row) * 100 > cfg.coverage) continue;

      let luma = cellL[idx];
      if (edgeGain > 0) {
        const rL = col + 1 < cols ? cellL[idx + 1] : luma;
        const bL = row + 1 < rows ? cellL[idx + cols] : luma;
        const grad = Math.min(1, Math.abs(luma - rL) + Math.abs(luma - bL));
        luma = Math.min(1, luma + grad * edgeGain * 1.6);
      }

      const animMod = computeAnimMod(col, row, cols, rows, timeSec, cfg, pointer);
      const modulatedLuma = Math.min(1, Math.max(0, luma * animMod));
      const r = cellR[idx];
      const g = cellG[idx];
      const b = cellB[idx];

      // Density gate controls low-luma cutoff smoothly
      if (modulatedLuma < densityFloor * 0.32 && alpha < 0.5) continue;

      const x0 = col * cell;
      const y0 = row * cell;
      const cx = x0 + cell * 0.5;

      ectx.globalAlpha = alpha;
      ectx.fillStyle = `rgb(${r},${g},${b})`;
      ectx.strokeStyle = ectx.fillStyle;

      if (mode === 'dither') {
        // Ordered 2x2 / Bayer 4x4 sub-dot matrix tuned cleanly for "Base" look
        const subCount = cell >= 8 ? 2 : 1;
        const subSize = cell / subCount;
        const dotGain = Math.max(0.18, Math.min(1, modulatedLuma * (0.65 + (cfg.density / 100) * 0.85)));
        for (let sy = 0; sy < subCount; sy++) {
          for (let sx = 0; sx < subCount; sx++) {
            const threshold = (BAYER_4X4[(row * subCount + sy) % 4][(col * subCount + sx) % 4] + 0.5) / 16;
            if (dotGain > threshold * 0.92) {
              const rad = Math.max(0.8, subSize * (0.28 + dotGain * 0.24));
              ectx.fillRect(
                x0 + sx * subSize + (subSize - rad * 2) * 0.5,
                y0 + sy * subSize + (subSize - rad * 2) * 0.5,
                rad * 2,
                rad * 2
              );
            }
          }
        }
      } else if (mode === 'characters' || (mode === 'mixed' && idx % 3 === 0)) {
        const ci = Math.min(ramp.length - 1, Math.max(0, Math.floor(modulatedLuma * (ramp.length - 1))));
        const ch = ramp[ci];
        if (ch !== ' ') ectx.fillText(ch, cx, cy);
      } else if (mode === 'braille') {
        const code = 0x2800 + Math.min(255, Math.max(1, Math.round(modulatedLuma * 255)));
        ectx.fillText(String.fromCharCode(code), cx, cy);
      } else if (mode === 'hexdump') {
        const hi = Math.min(15, Math.max(0, Math.floor(modulatedLuma * 15)));
        ectx.fillText(HEX_CHARS[hi], cx, cy);
      } else if (mode === 'matrix') {
        const speed = cfg.animSpeed.enabled ? cfg.animSpeed.intensity / 100 : 1;
        const drop = (timeSec * speed * 7 + hashCell(col, 0) * rows) % rows;
        const dist = (row - drop + rows) % rows;
        const tailFade = Math.max(0.12, 1 - dist / (rows * 0.55));
        const ch = MATRIX_CHARS[Math.floor((hashCell(col, Math.floor(row + timeSec * 4)) * MATRIX_CHARS.length)) % MATRIX_CHARS.length];
        ectx.fillStyle = dist < 1.3 ? '#d9ffe6' : `rgb(${Math.round(r * 0.2)},${clampByte(g * 0.6 + 130)},${Math.round(b * 0.35 + 45)})`;
        ectx.globalAlpha = alpha * tailFade;
        ectx.fillText(ch, cx, cy);
      } else if (mode === 'pixel' || mode === 'mosaic') {
        const gap = mode === 'mosaic' ? Math.max(1, Math.floor(cell * 0.14)) : 0;
        ectx.fillRect(x0 + gap * 0.5, y0 + gap * 0.5, cell - gap, cell - gap);
      } else if (mode === 'halfblocks') {
        const halfH = cell * 0.5;
        const topIdx = Math.min(width * height * 4 - 4, (Math.min(height - 1, Math.floor(y0 + cell * 0.25)) * width + Math.floor(cx)) * 4);
        const botIdx = Math.min(width * height * 4 - 4, (Math.min(height - 1, Math.floor(y0 + cell * 0.75)) * width + Math.floor(cx)) * 4);
        const [tr, tg, tb] = adjustPixelColor(srcData[topIdx], srcData[topIdx + 1], srcData[topIdx + 2], cfg, curveLut);
        const [br, bg, bb] = adjustPixelColor(srcData[botIdx], srcData[botIdx + 1], srcData[botIdx + 2], cfg, curveLut);
        ectx.fillStyle = `rgb(${tr},${tg},${tb})`;
        ectx.fillRect(x0, y0, cell, halfH);
        ectx.fillStyle = `rgb(${br},${bg},${bb})`;
        ectx.fillRect(x0, y0 + halfH, cell, halfH + 0.5);
      } else if (mode === 'dots' || mode === 'bubbles' || (mode === 'mixed' && idx % 3 === 1)) {
        const rad = Math.max(1, (cell * 0.48) * (0.28 + modulatedLuma * 0.72));
        ectx.beginPath();
        ectx.arc(cx, cy, rad, 0, Math.PI * 2);
        if (mode === 'bubbles') {
          ectx.lineWidth = Math.max(1, cell * 0.14);
          ectx.stroke();
        } else {
          ectx.fill();
        }
      } else if (mode === 'rings') {
        const rad = Math.max(1.2, (cell * 0.44) * (0.3 + modulatedLuma * 0.7));
        ectx.lineWidth = Math.max(1.1, cell * 0.16);
        ectx.beginPath();
        ectx.arc(cx, cy, rad, 0, Math.PI * 2);
        ectx.stroke();
      } else if (mode === 'cross') {
        const arm = (cell * 0.42) * (0.3 + modulatedLuma * 0.7);
        ectx.lineWidth = Math.max(1.2, cell * 0.18);
        ectx.beginPath();
        ectx.moveTo(cx - arm, cy);
        ectx.lineTo(cx + arm, cy);
        ectx.moveTo(cx, cy - arm);
        ectx.lineTo(cx, cy + arm);
        ectx.stroke();
      } else if (mode === 'lines' || mode === 'diagonal' || mode === 'hatch' || mode === 'contour') {
        const len = cell * (0.4 + modulatedLuma * 0.65);
        ectx.lineWidth = Math.max(1, cell * (0.14 + modulatedLuma * 0.18));
        ectx.beginPath();
        if (mode === 'lines') {
          ectx.moveTo(x0 + 1, cy);
          ectx.lineTo(x0 + cell - 1, cy);
        } else if (mode === 'diagonal') {
          ectx.moveTo(cx - len * 0.4, cy + len * 0.4);
          ectx.lineTo(cx + len * 0.4, cy - len * 0.4);
        } else if (mode === 'contour') {
          const band = Math.floor(modulatedLuma * 5) * 0.25;
          ectx.arc(cx, cy, cell * (0.22 + band * 0.3), 0, Math.PI * 1.4);
        } else {
          ectx.moveTo(x0 + 1, y0 + cell - 1);
          ectx.lineTo(x0 + cell - 1, y0 + 1);
          if (modulatedLuma > 0.52) {
            ectx.moveTo(x0 + 1, y0 + 1);
            ectx.lineTo(x0 + cell - 1, y0 + cell - 1);
          }
        }
        ectx.stroke();
      } else if (mode === 'diamond') {
        drawPolygon(ectx, cx, cy, cell * 0.46 * (0.35 + modulatedLuma * 0.65), 4, 0);
        ectx.fill();
      } else if (mode === 'hexagons') {
        drawPolygon(ectx, cx, cy, cell * 0.48 * (0.35 + modulatedLuma * 0.65), 6, Math.PI / 6);
        ectx.fill();
      } else if (mode === 'triangles') {
        drawPolygon(ectx, cx, cy, cell * 0.52 * (0.35 + modulatedLuma * 0.65), 3, (col + row) % 2 === 0 ? -Math.PI / 2 : Math.PI / 2);
        ectx.fill();
      } else if (mode === 'stars') {
        drawStar(ectx, cx, cy, cell * 0.5 * (0.3 + modulatedLuma * 0.7));
        ectx.fill();
      } else if (mode === 'hearts') {
        drawHeart(ectx, cx, cy, cell * 0.42 * (0.3 + modulatedLuma * 0.7));
        ectx.fill();
      } else if (mode === 'voxel') {
        const s = cell - 1;
        ectx.fillRect(x0, y0, s, s);
        ectx.fillStyle = `rgb(${clampByte(r + 36)},${clampByte(g + 36)},${clampByte(b + 36)})`;
        ectx.fillRect(x0, y0, s, Math.max(2, s * 0.28));
      } else if (mode === 'lego') {
        const s = cell - 1;
        ectx.fillRect(x0, y0, s, s);
        ectx.fillStyle = `rgb(${clampByte(r + 34)},${clampByte(g + 34)},${clampByte(b + 34)})`;
        ectx.beginPath();
        ectx.arc(cx, cy, s * 0.26, 0, Math.PI * 2);
        ectx.fill();
      } else if (mode === 'disco') {
        const tilt = ((hashCell(col, row) - 0.5) * 0.5) + Math.sin(timeSec * 2 + col) * 0.08;
        ectx.save();
        ectx.translate(cx, cy);
        ectx.rotate(tilt);
        const s = cell * 0.84;
        ectx.fillRect(-s * 0.5, -s * 0.5, s, s);
        ectx.restore();
      }
    }
  }

  ectx.globalAlpha = 1;

  // Step 4: Color tint + optional blur on the rasterized effect layer
  if (cfg.tintOpacity > 0) {
    ectx.save();
    ectx.globalCompositeOperation = cfg.overlayBlend || 'multiply';
    ectx.globalAlpha = Math.min(1, Math.max(0, cfg.tintOpacity / 100));
    ectx.fillStyle = cfg.tint;
    ectx.fillRect(0, 0, width, height);
    ectx.restore();
  }

  targetCtx.save();
  targetCtx.globalCompositeOperation = cfg.styleBlend || 'source-over';
  if (cfg.blurType !== 'off' && cfg.blurAmount > 0) {
    targetCtx.filter = `blur(${Math.min(18, Math.round(cfg.blurAmount * 0.14))}px)`;
  }
  targetCtx.drawImage(effectCanvas, 0, 0);
  targetCtx.restore();

  // Step 5: Post-effects (pfx) for every enabled key
  const { pfx } = cfg;
  if (pfx.chromatic.enabled && pfx.chromatic.intensity > 0) {
    const shift = Math.max(1, Math.round((pfx.chromatic.intensity / 100) * 6));
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'lighter';
    targetCtx.globalAlpha = 0.28;
    targetCtx.drawImage(effectCanvas, -shift, 0);
    targetCtx.drawImage(effectCanvas, shift, 0);
    targetCtx.restore();
  }

  if (pfx.bloom.enabled && pfx.bloom.intensity > 0) {
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'screen';
    targetCtx.globalAlpha = Math.min(0.65, pfx.bloom.intensity / 140);
    targetCtx.filter = `blur(${Math.max(2, Math.round((pfx.bloom.intensity / 100) * 10))}px)`;
    targetCtx.drawImage(effectCanvas, 0, 0);
    targetCtx.restore();
  }

  if (pfx.scanLines.enabled && pfx.scanLines.intensity > 0) {
    targetCtx.save();
    targetCtx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.7, (pfx.scanLines.intensity / 100) * 0.58)})`;
    for (let y = 0; y < height; y += 3) {
      targetCtx.fillRect(0, y, width, 1);
    }
    targetCtx.restore();
  }

  if (pfx.glitch.enabled && pfx.glitch.intensity > 0) {
    const slices = Math.max(1, Math.floor((pfx.glitch.intensity / 100) * 5));
    for (let i = 0; i < slices; i++) {
      const sy = Math.floor(hashCell(i, Math.floor(timeSec * 8)) * (height - 16));
      const sh = 4 + Math.floor(hashCell(sy, i) * 12);
      const dx = Math.round((hashCell(i * 3, Math.floor(timeSec * 11)) - 0.5) * 18);
      targetCtx.drawImage(effectCanvas, 0, sy, width, sh, dx, sy, width, sh);
    }
  }

  if (pfx.vignette.enabled && pfx.vignette.intensity > 0) {
    // Solid flat edge framing (no CSS/Canvas gradient required — crisp layered frame vignette)
    const borderPx = Math.max(8, Math.round((pfx.vignette.intensity / 100) * (Math.min(width, height) * 0.12)));
    targetCtx.save();
    targetCtx.strokeStyle = `rgba(5, 5, 7, ${Math.min(0.68, (pfx.vignette.intensity / 100) * 0.8)})`;
    targetCtx.lineWidth = borderPx;
    targetCtx.strokeRect(0, 0, width, height);
    targetCtx.restore();
  }

  if (pfx.filmGrain.enabled && pfx.filmGrain.intensity > 0) {
    const count = Math.round((pfx.filmGrain.intensity / 100) * 180);
    const frameKey = Math.floor(timeSec * 24);
    targetCtx.save();
    targetCtx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < count; i++) {
      const gx = hashCell(i, frameKey) * width;
      const gy = hashCell(frameKey, i + 7) * height;
      targetCtx.fillRect(gx, gy, 1.5, 1.5);
    }
    targetCtx.restore();
  }

  if (pfx.pixelate.enabled && pfx.pixelate.intensity > 0) {
    const scale = Math.max(0.12, 1 - (pfx.pixelate.intensity / 100) * 0.78);
    const pw = Math.max(16, Math.floor(width * scale));
    const ph = Math.max(12, Math.floor(height * scale));
    wctx.clearRect(0, 0, width, height);
    wctx.imageSmoothingEnabled = false;
    wctx.drawImage(targetCtx.canvas, 0, 0, pw, ph);
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.clearRect(0, 0, width, height);
    targetCtx.drawImage(workCanvas, 0, 0, pw, ph, 0, 0, width, height);
    targetCtx.restore();
  }

  if (pfx.halftone.enabled && pfx.halftone.intensity > 0) {
    const step = 12;
    const rad = Math.max(1, (pfx.halftone.intensity / 100) * 3.2);
    targetCtx.save();
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let y = step / 2; y < height; y += step) {
      for (let x = step / 2; x < width; x += step) {
        targetCtx.beginPath();
        targetCtx.arc(x, y, rad, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }
    targetCtx.restore();
  }

  if (pfx.filmDust.enabled && pfx.filmDust.intensity > 0) {
    const specks = Math.max(2, Math.round((pfx.filmDust.intensity / 100) * 14));
    const frameKey = Math.floor(timeSec * 6);
    targetCtx.save();
    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    targetCtx.lineWidth = 1;
    for (let i = 0; i < specks; i++) {
      const dx = hashCell(frameKey, i * 11) * width;
      const dy = hashCell(i * 17, frameKey) * height;
      const len = 4 + hashCell(i, frameKey) * 14;
      targetCtx.beginPath();
      targetCtx.moveTo(dx, dy);
      targetCtx.lineTo(dx + len, dy + (i % 2 === 0 ? 3 : -3));
      targetCtx.stroke();
    }
    targetCtx.restore();
  }

  // Step 6: Optional point lights
  if (cfg.lights.enabled && cfg.lights.points.length > 0) {
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'lighter';
    for (const pt of cfg.lights.points) {
      targetCtx.fillStyle = pt.color || 'rgba(60, 166, 255, 0.16)';
      targetCtx.globalAlpha = Math.min(0.5, pt.intensity / 100);
      targetCtx.beginPath();
      targetCtx.arc(pt.x * width, pt.y * height, pt.radius, 0, Math.PI * 2);
      targetCtx.fill();
    }
    targetCtx.restore();
  }

  // Step 7: Optional mask reveal back to plain source photo
  if (cfg.mask.enabled && cfg.mask.dataUrl) {
    if (scratch.maskSrcUrl !== cfg.mask.dataUrl) {
      scratch.maskSrcUrl = cfg.mask.dataUrl;
      const img = new Image();
      img.src = cfg.mask.dataUrl;
      scratch.maskImg = img;
    }
    if (scratch.maskImg && scratch.maskImg.complete && scratch.maskImg.naturalWidth > 0) {
      wctx.clearRect(0, 0, width, height);
      wctx.drawImage(srcCanvas, 0, 0, width, height);
      wctx.globalCompositeOperation = cfg.mask.invert ? 'destination-out' : 'destination-in';
      wctx.drawImage(scratch.maskImg, 0, 0, width, height);
      wctx.globalCompositeOperation = 'source-over';
      targetCtx.drawImage(workCanvas, 0, 0);
    }
  }
}

/**
 * Renders the selected companion sprite (or uploaded user image) over a flat,
 * high-contrast Windows studio composition so Bayer 4x4 dither and glyph modes
 * have rich tonal separation across the entire canvas without gradients.
 */
export function paintSourceIntoCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  img: HTMLImageElement | null,
  accentColor: string,
  coverPhoto: boolean,
  timeSec: number,
  hopOffsetPx: number
): void {
  ctx.clearRect(0, 0, width, height);

  if (coverPhoto && img && img.complete && img.naturalWidth > 0) {
    ctx.fillStyle = '#07080c';
    ctx.fillRect(0, 0, width, height);
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
    return;
  }

  // Dark studio stage backdrop with flat architectural geometric blocks (no gradients)
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient halo blocks behind companion to catch ordered dither highlights
  const cx = width * 0.5;
  const cy = height * 0.48 + hopOffsetPx;

  ctx.fillStyle = '#141925';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(width, height) * 0.37, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(width, height) * (0.41 + Math.sin(timeSec * 1.4) * 0.01), 0, Math.PI * 2);
  ctx.stroke();

  // Crisp isometric floor grid lines for spatial depth under dither
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#3b4a68';
  ctx.lineWidth = 1;
  const horizonY = Math.round(height * 0.72);
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 28, horizonY);
    ctx.lineTo(cx + i * 74, height);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width, horizonY);
  ctx.stroke();

  ctx.globalAlpha = 1;

  if (img && img.complete && img.naturalWidth > 0) {
    const spriteSize = Math.round(Math.min(width * 0.56, height * 0.66));
    const sx = Math.round((width - spriteSize) * 0.5);
    const sy = Math.round(height * 0.5 - spriteSize * 0.56 + hopOffsetPx);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, spriteSize, spriteSize);
    ctx.imageSmoothingEnabled = true;
  }
}
