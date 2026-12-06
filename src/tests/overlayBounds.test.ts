import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OVERLAY_WIDTH,
  OVERLAY_HEIGHT,
  clampOverlayPosition,
  computeHopSpots,
  getDefaultOverlayPosition,
  getTaskbarDockY,
  pickNextHopSpot,
  RectBounds
} from '../main/overlayBounds';

const STANDARD_WORK_AREA: RectBounds = { x: 0, y: 0, width: 1280, height: 752 };

describe('Overlay bounds & taskbar clamping', () => {
  test('clamps off-screen coordinates strictly inside workArea', () => {
    const dockY = getTaskbarDockY(STANDARD_WORK_AREA);
    assert.strictEqual(dockY, 752 - OVERLAY_HEIGHT);

    // Dragged past bottom-right below taskbar
    const bottomRight = clampOverlayPosition(2000, 950, STANDARD_WORK_AREA);
    assert.deepStrictEqual(bottomRight, {
      x: STANDARD_WORK_AREA.width - OVERLAY_WIDTH,
      y: dockY
    });

    // Dragged past top-left off screen
    const topLeft = clampOverlayPosition(-150, -80, STANDARD_WORK_AREA);
    assert.deepStrictEqual(topLeft, { x: 0, y: 0 });
  });

  test('all double-click hop spots stay inside workArea bounds', () => {
    for (const area of [
      STANDARD_WORK_AREA,
      { x: 1280, y: 0, width: 1920, height: 1032 },
      { x: 0, y: 0, width: 640, height: 480 }
    ]) {
      const spots = computeHopSpots(area);
      const dockY = getTaskbarDockY(area);
      for (const sx of spots) {
        assert.ok(sx >= area.x, `hop spot ${sx} >= ${area.x}`);
        assert.ok(sx + OVERLAY_WIDTH <= area.x + area.width, `hop spot ${sx} + width <= right edge`);
        const next = pickNextHopSpot(sx, area);
        assert.ok(next.x >= area.x && next.x + OVERLAY_WIDTH <= area.x + area.width);
        assert.strictEqual(next.y, dockY);
      }
      const def = getDefaultOverlayPosition(area);
      assert.strictEqual(def.y, dockY);
      assert.ok(def.x >= area.x && def.x + OVERLAY_WIDTH <= area.x + area.width);
    }
  });
});
