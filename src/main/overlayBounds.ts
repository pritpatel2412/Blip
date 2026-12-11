export const OVERLAY_WIDTH = 236;
export const OVERLAY_HEIGHT = 264;
export const DEFAULT_RESET_HOTKEY = 'Ctrl+Alt+R';

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getTaskbarDockY(workArea: RectBounds): number {
  return Math.max(workArea.y, workArea.y + workArea.height - OVERLAY_HEIGHT);
}

/** Clamp the overlay window strictly inside workArea so neither drags nor hops leave the screen. */
export function clampOverlayPosition(x: number, y: number, workArea: RectBounds): { x: number; y: number } {
  const minX = workArea.x;
  const maxX = Math.max(minX, workArea.x + workArea.width - OVERLAY_WIDTH);
  const minY = workArea.y;
  const maxY = getTaskbarDockY(workArea);

  const safeX = Number.isFinite(x) ? Math.round(x) : maxX - 24;
  const safeY = Number.isFinite(y) ? Math.round(y) : maxY;

  return {
    x: Math.max(minX, Math.min(maxX, safeX)),
    y: Math.max(minY, Math.min(maxY, safeY))
  };
}

export function getDefaultOverlayPosition(workArea: RectBounds): { x: number; y: number } {
  return clampOverlayPosition(workArea.x + workArea.width - OVERLAY_WIDTH - 24, getTaskbarDockY(workArea), workArea);
}

export function computeHopSpots(workArea: RectBounds): number[] {
  const usableWidth = Math.max(0, workArea.width - OVERLAY_WIDTH);
  const rawSpots = [
    workArea.x + usableWidth - 24,
    workArea.x + 24,
    workArea.x + Math.round(usableWidth * 0.65),
    workArea.x + Math.round(usableWidth * 0.25)
  ];
  return rawSpots.map((sx) => clampOverlayPosition(sx, getTaskbarDockY(workArea), workArea).x);
}

export function pickNextHopSpot(curX: number, workArea: RectBounds): { x: number; y: number } {
  const spots = computeHopSpots(workArea);
  let currentIdx = 0;
  let minDist = Infinity;
  spots.forEach((sx, idx) => {
    const d = Math.abs(curX - sx);
    if (d < minDist) {
      minDist = d;
      currentIdx = idx;
    }
  });
  return {
    x: spots[(currentIdx + 1) % spots.length],
    y: getTaskbarDockY(workArea)
  };
}
