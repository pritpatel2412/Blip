export interface RectBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface VirtualScreenBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CaptureRectResult {
  mode: 'window' | 'fullscreen-fallback' | 'skip-minimized';
  x: number;
  y: number;
  w: number;
  h: number;
  reason: string;
}

const MIN_WINDOW_DIM_PX = 40;
const MINIMIZED_SENTINEL = -28000;

/**
 * Computes DPI-consistent capture bounds clamped cleanly to the virtual multi-monitor desktop.
 * Guards against minimized sentinel coords (-32000), multi-monitor negative offsets, and off-screen windows.
 */
export function computeSafeWindowCaptureRect(
  winRect: RectBox | null | undefined,
  virtualScreen: VirtualScreenBounds | null | undefined,
  isMinimized: boolean,
  minSizePx: number = MIN_WINDOW_DIM_PX
): CaptureRectResult {
  if (isMinimized) {
    return { mode: 'skip-minimized', x: 0, y: 0, w: 0, h: 0, reason: 'window-minimized' };
  }

  if (
    !virtualScreen ||
    !Number.isFinite(virtualScreen.width) ||
    !Number.isFinite(virtualScreen.height) ||
    virtualScreen.width < minSizePx ||
    virtualScreen.height < minSizePx
  ) {
    return { mode: 'fullscreen-fallback', x: 0, y: 0, w: 0, h: 0, reason: 'invalid-virtual-screen' };
  }

  const vsLeft = Math.trunc(virtualScreen.x);
  const vsTop = Math.trunc(virtualScreen.y);
  const vsRight = vsLeft + Math.trunc(virtualScreen.width);
  const vsBottom = vsTop + Math.trunc(virtualScreen.height);

  if (
    !winRect ||
    !Number.isFinite(winRect.left) ||
    !Number.isFinite(winRect.top) ||
    !Number.isFinite(winRect.right) ||
    !Number.isFinite(winRect.bottom)
  ) {
    return {
      mode: 'fullscreen-fallback',
      x: vsLeft,
      y: vsTop,
      w: vsRight - vsLeft,
      h: vsBottom - vsTop,
      reason: 'missing-window-rect'
    };
  }

  if (winRect.left <= MINIMIZED_SENTINEL && winRect.top <= MINIMIZED_SENTINEL) {
    return { mode: 'skip-minimized', x: 0, y: 0, w: 0, h: 0, reason: 'minimized-sentinel-coords' };
  }

  const clampedLeft = Math.max(vsLeft, Math.trunc(winRect.left));
  const clampedTop = Math.max(vsTop, Math.trunc(winRect.top));
  const clampedRight = Math.min(vsRight, Math.trunc(winRect.right));
  const clampedBottom = Math.min(vsBottom, Math.trunc(winRect.bottom));
  const w = clampedRight - clampedLeft;
  const h = clampedBottom - clampedTop;

  if (w < minSizePx || h < minSizePx) {
    return {
      mode: 'fullscreen-fallback',
      x: vsLeft,
      y: vsTop,
      w: vsRight - vsLeft,
      h: vsBottom - vsTop,
      reason: 'rect-too-small-after-clamp'
    };
  }

  return {
    mode: 'window',
    x: clampedLeft,
    y: clampedTop,
    w,
    h,
    reason: 'clamped-window-rect'
  };
}

const BROWSER_APP_NAMES = new Set([
  'chrome',
  'msedge',
  'brave',
  'firefox',
  'opera',
  'vivaldi',
  'waterfox',
  'arc',
  'chromium',
  'floorp',
  'librewolf'
]);

export function isBrowserProcessName(appName: string): boolean {
  const clean = String(appName || '')
    .trim()
    .toLowerCase()
    .replace(/\.exe$/i, '')
    .trim();
  return BROWSER_APP_NAMES.has(clean);
}

/**
 * Narrow OCR skip rule (Phase 5.3 #5):
 * Skip screenshot + OCR ONLY when:
 *   1) Foreground window is NOT a browser (browsers MUST still undergo post-OCR privacy/incognito scrub), AND
 *   2) A deterministic rule or user rule already classified the window (`source === 'rule' || source === 'user-rule'`).
 */
export function shouldSkipOcrForClassifiedWindow(
  appName: string,
  classifySource: string
): boolean {
  if (isBrowserProcessName(appName)) {
    return false;
  }
  return classifySource === 'user-rule' || classifySource === 'rule';
}
