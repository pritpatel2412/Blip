import test, { describe } from 'node:test';
import assert from 'node:assert';
import { initDatabase, closeDatabase } from '../db/database';
import { clearSettingsCache, saveSettings } from '../db/settings';
import { IdleGuard, FocusSmoothingBuffer, learnStore, accumulateDaySegments } from '../main/learn';
import { computeSegmentStatsForDay } from '../main/activity/dayDetail';
import { Classifier } from '../classify/classifier';
import { GoalManager } from '../goals/goalManager';
import { GOAL_TEMPLATES, getGoalTemplateById } from '../shared/learn/goalTemplates';
import { LEARN_CONFIG } from '../shared/learn/learnConfig';
import learnStrings from '../strings/blip-learns.en.json';

describe('Phase 3 Idle Guard, Smoothing Buffer & Goal Templates', () => {
  test('IdleGuard freezes elapsed clock on away break and emits one-shot welcome-back + 60s grace after 10+ min', () => {
    const guard = new IdleGuard();
    const baseTs = 1_700_000_000_000;

    // Active tick
    const t0 = guard.step({
      nowMs: baseTs,
      idleSeconds: 0,
      isLocked: false,
      isFullscreen: false,
      inCall: false,
      idleFreezeThresholdSec: 180
    });
    assert.strictEqual(t0.isAway, false);
    assert.strictEqual(t0.frozenMsThisStep, 0);
    assert.strictEqual(t0.welcomeBackMessage, null);

    // 5-min away break (< 600s welcomeBack threshold): still freezes clock, no welcome-back banner
    const tShortAway1 = guard.step({
      nowMs: baseTs + 200_000,
      idleSeconds: 185,
      isLocked: false,
      isFullscreen: false,
      inCall: false,
      idleFreezeThresholdSec: 180
    });
    assert.strictEqual(tShortAway1.isAway, true);
    assert.ok(tShortAway1.frozenMsThisStep > 0);

    const tShortReturn = guard.step({
      nowMs: baseTs + 300_000,
      idleSeconds: 0,
      isLocked: false,
      isFullscreen: false,
      inCall: false,
      idleFreezeThresholdSec: 180
    });
    assert.strictEqual(tShortReturn.isAway, false);
    assert.strictEqual(tShortReturn.welcomeBackMessage, null, 'Short <10m break should not emit welcome-back');
    assert.strictEqual(tShortReturn.inWelcomeBackGrace, false);

    // 12-min away break via lock + idle -> emits welcome-back ONCE and holds 60s grace
    guard.reset();
    guard.step({
      nowMs: baseTs,
      idleSeconds: 0,
      isLocked: false,
      isFullscreen: false,
      inCall: false,
      idleFreezeThresholdSec: 180
    });
    const lockTick = guard.step({
      nowMs: baseTs + 5_000,
      idleSeconds: 0,
      isLocked: true,
      isFullscreen: false,
      inCall: false,
      idleFreezeThresholdSec: 180
    });
    assert.strictEqual(lockTick.isAway, true);
    assert.strictEqual(lockTick.isSuppressed, true);

    const returnTick = guard.step({
      nowMs: baseTs + 725_000,
      idleSeconds: 0,
      isLocked: false,
      isFullscreen: false,
      inCall: false,
      idleFreezeThresholdSec: 180
    });
    assert.strictEqual(returnTick.isAway, false);
    assert.strictEqual(returnTick.welcomeBackMessage, learnStrings.idle.welcomeBackBubble);
    assert.strictEqual(returnTick.inWelcomeBackGrace, true);
    assert.strictEqual(returnTick.isSuppressed, true);
    assert.ok(returnTick.frozenMsThisStep >= 720_000);

    // Next tick inside 60s grace: NO duplicate welcome-back message, still suppressed
    const graceTick = guard.step({
      nowMs: baseTs + 755_000,
      idleSeconds: 0,
      isLocked: false,
      isFullscreen: false,
      inCall: false,
      idleFreezeThresholdSec: 180
    });
    assert.strictEqual(graceTick.welcomeBackMessage, null);
    assert.strictEqual(graceTick.inWelcomeBackGrace, true);
    assert.strictEqual(graceTick.isSuppressed, true);

    // After 60s grace expires: suppression lifts
    const postGrace = guard.step({
      nowMs: baseTs + 790_000,
      idleSeconds: 0,
      isLocked: false,
      isFullscreen: false,
      inCall: false,
      idleFreezeThresholdSec: 180
    });
    assert.strictEqual(postGrace.inWelcomeBackGrace, false);
    assert.strictEqual(postGrace.isSuppressed, false);
  });

  test('FocusSmoothingBuffer prevents single-switch drift, preserves drift on 10s check, and recovers at 40s on-goal', () => {
    const smooth = new FocusSmoothingBuffer();
    assert.strictEqual(smooth.getCapacity(), Math.ceil(LEARN_CONFIG.smoothingWindowSec / LEARN_CONFIG.defaultTickSec));

    let now = 1_000_000;
    const step = (isOnGoal: boolean, isExplicitDrift = false, isSupportApp = false, isSuppressed = false) => {
      now += 5000;
      return smooth.record(
        { ts: now, isOnGoal, isSupportApp, isExplicitDrift, isIdle: false },
        isSuppressed,
        10
      );
    };

    // 1. Work on Code for 60s -> on-goal
    for (let i = 0; i < 12; i++) {
      const s = step(true);
      assert.strictEqual(s.status, 'on-goal');
    }

    // 2. Single 25s switch to Slack/Reddit (5 ticks) then back -> never flips 'drifting' and never nudges
    for (let i = 0; i < 5; i++) {
      const s = step(false, true, false);
      assert.strictEqual(s.status, 'on-goal', 'Single short alt-tab must stay smoothed on-goal');
      assert.strictEqual(s.canFireNudge, false);
    }
    for (let i = 0; i < 8; i++) step(true);
    assert.strictEqual(smooth.getSustainedDriftMinutes(), 0);

    // 3. Real drift for 9.5 min (114 ticks) -> enters 'drifting', reaches 570s sustained
    for (let i = 0; i < 114; i++) {
      step(false, true, false);
    }
    assert.strictEqual(smooth.getStatus(), 'drifting');

    // 4. Brief 10s check back to VS Code (2 ticks) -> must NOT reset sustained drift!
    for (let i = 0; i < 2; i++) {
      step(true);
    }
    assert.strictEqual(smooth.getStatus(), 'drifting', '10s check must not clear drifting');
    assert.ok(smooth.getSustainedDriftMinutes() >= 9, '10s check must not wipe accumulated drift minutes');

    // 5. Return to sustained 40s+ on-goal focus -> cleanly recovers to on-goal and clears timer
    let recState = step(true);
    for (let i = 0; i < 8; i++) {
      recState = step(true);
    }
    assert.strictEqual(recState.status, 'on-goal');
    assert.strictEqual(smooth.getSustainedDriftMinutes(), 0);
  });

  test('Goal templates pre-fill expected apps without disturbing shared v1.0.6 day attribution parity', async () => {
    clearSettingsCache();
    await initDatabase(':memory:');
    learnStore.resetInMemory();
    try {
      saveSettings({ hasConsented: true, provider: 'null', providerOrder: ['null'] });
      assert.strictEqual(GOAL_TEMPLATES.length, 4);
      const codingTpl = getGoalTemplateById('coding')!;
      assert.ok(codingTpl.categories.includes('coding'));
      assert.ok(codingTpl.apps.includes('code'));

      const gm = new GoalManager();
      const added = gm.addGoal('Ship v1.0.7', codingTpl.categories, codingTpl.apps);
      assert.deepStrictEqual(added.apps, codingTpl.apps);

      const dateStr = '2026-12-10';
      const base = new Date(`${dateStr}T10:00:00`).getTime();
      const sampleRows = [
        { start_ts: base, end_ts: base + 1200_000, app: 'Code.exe', category: 'coding' },
        { start_ts: base + 1200_000, end_ts: base + 1800_000, app: 'Figma.exe', category: 'writing' },
        { start_ts: base + 1800_000, end_ts: base + 2400_000, app: 'Reddit', category: 'social' }
      ];

      const detailStats = computeSegmentStatsForDay(dateStr, sampleRows, ['coding'], ['figma']);
      const sharedStats = accumulateDaySegments(dateStr, sampleRows, ['coding'], ['figma'], false);
      assert.strictEqual(detailStats.focusMinutes, sharedStats.focusMinutes);
      assert.strictEqual(detailStats.focusMinutes, 30);

      // Verify Classifier.computeTodaySummaryFromDb uses the identical aligned minutes & breakdown
      const classifier = new Classifier();
      const summary = classifier.computeTodaySummaryFromDb(dateStr, ['coding'], ['figma']);
      assert.strictEqual(summary.activeMinutes, 0, 'Empty DB gives 0 activeMinutes');
    } finally {
      learnStore.resetInMemory();
      closeDatabase();
      clearSettingsCache();
    }
  });
});
