import test, { describe } from 'node:test';
import assert from 'node:assert';
import { initDatabase, closeDatabase, getDb } from '../db/database';
import { clearSettingsCache, saveSettings } from '../db/settings';
import {
  CaptureManager,
  runGuardedOcrCapture
} from '../capture/captureManager';
import {
  isOcrDenylisted,
  learnStore,
  parseLearnSettingsPatch,
  parseSnoozeTeachMeRequest,
  resetOcrDenylistCache,
  TeachMeScheduler
} from '../main/learn';
import { createDefaultLearnSettings } from '../shared/learn/learnConfig';
import { LearnSettingsState } from '../shared/learn/types';

describe('Phase 4 — Teach-me Scheduler & Capture/OCR Denylist', () => {
  test('skips screenshot capture & OCR (0 calls) for denylisted apps while still logging window metadata', async () => {
    clearSettingsCache();
    await initDatabase(':memory:');
    learnStore.resetInMemory();
    resetOcrDenylistCache();
    try {
      saveSettings({ hasConsented: true, provider: 'null', providerOrder: ['null'], titlesOnlyMode: false });

      let captureWinCalls = 0;
      let thumbnailCalls = 0;
      let ocrCalls = 0;
      const deps = {
        captureWinFn: async () => {
          captureWinCalls++;
          return { app: 'Code.exe', processPath: 'C:\\VSCode\\Code.exe', title: 'app.ts', text: 'const x = 1;' };
        },
        captureThumbnailFn: async () => {
          thumbnailCalls++;
          return Buffer.from('img');
        },
        runOcrFn: async () => {
          ocrCalls++;
          return 'ocr text';
        },
        markOcrRunFn: () => {}
      };

      // Default denylisted apps across messaging, email, HR/finance
      assert.strictEqual(isOcrDenylisted('slack.exe', '#eng - Slack'), true);
      assert.strictEqual(isOcrDenylisted('outlook.exe', 'Inbox - Work'), true);
      assert.strictEqual(isOcrDenylisted('chrome.exe', 'Inbox - mail.google.com'), true);
      assert.strictEqual(isOcrDenylisted('msedge.exe', 'Workday - payroll.intuit.com'), true);

      // Denylisted apps must NEVER call screenshot capture or OCR
      for (const sample of [
        { app: 'slack.exe', title: '#private-dm - Slack' },
        { app: 'outlook.exe', title: 'Confidential Offer' },
        { app: 'chrome.exe', title: 'Inbox - mail.google.com', url: 'https://mail.google.com/mail/u/0/' }
      ]) {
        const res = await runGuardedOcrCapture(
          {
            appName: sample.app,
            windowTitle: sample.title,
            windowUrl: sample.url,
            titlesOnlyMode: false,
            blocklist: [],
            ocrMinSec: 30,
            platform: 'win32'
          },
          deps
        );
        assert.strictEqual(res, null);
      }
      assert.strictEqual(captureWinCalls, 0, 'captureWinFn must not execute for denylisted apps');
      assert.strictEqual(thumbnailCalls, 0, 'captureThumbnailFn must not execute for denylisted apps');
      assert.strictEqual(ocrCalls, 0, 'runOcrFn must not execute for denylisted apps');

      // Window metadata is still classified and stored locally with empty ocr_snippet
      const cm = new CaptureManager();
      await cm.recordActiveWindowForTest('slack.exe', '#eng - Slack', undefined, 1_700_000_000_000);
      const rows = getDb()
        .prepare<{ app: string; title: string; ocr_snippet: string }>(
          'SELECT app, title, ocr_snippet FROM segments'
        )
        .all();
      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0].app, 'slack.exe');
      assert.strictEqual(rows[0].ocr_snippet, '');

      // Normal coding window whose title contains "signals" must NOT false-match exe "signal"
      assert.strictEqual(isOcrDenylisted('Code.exe', 'React signals guide - VS Code'), false);
      const allowedOcr = await runGuardedOcrCapture(
        {
          appName: 'Code.exe',
          windowTitle: 'React signals guide - VS Code',
          titlesOnlyMode: false,
          blocklist: [],
          ocrMinSec: 30,
          platform: 'win32'
        },
        deps
      );
      assert.strictEqual(allowedOcr, 'const x = 1;');
      assert.strictEqual(captureWinCalls, 1);

      // Custom denylist add & default disable
      learnStore.saveLearnSettings({
        ocrDenylist: { customApps: ['customvault', 'mail.fastmail.com'], disabledDefaults: ['slack'] }
      });
      resetOcrDenylistCache();
      assert.strictEqual(isOcrDenylisted('slack.exe', '#eng - Slack'), false);
      assert.strictEqual(isOcrDenylisted('customvault.exe', 'Secrets'), true);
      assert.strictEqual(isOcrDenylisted('chrome.exe', 'Fastmail - mail.fastmail.com'), true);

      // Turning off toggle bypasses denylist cleanly (v1.0.6 parity)
      learnStore.saveLearnSettings({ toggles: { ocrDenylist: false } });
      assert.strictEqual(isOcrDenylisted('outlook.exe', 'Inbox'), false);
      learnStore.saveLearnSettings({ masterEnabled: false, toggles: { ocrDenylist: true } });
      assert.strictEqual(isOcrDenylisted('outlook.exe', 'Inbox'), false);
    } finally {
      learnStore.resetInMemory();
      resetOcrDenylistCache();
      closeDatabase();
      clearSettingsCache();
    }
  });

  test('TeachMeScheduler enforces 300s threshold, 90m cooldown, 3/day cap, suppression, and 7-day snooze', () => {
    let settingsState: LearnSettingsState = createDefaultLearnSettings();
    const scheduler = new TeachMeScheduler({
      getLearnSettings: () => settingsState,
      saveLearnSettings: (patch) => {
        settingsState = {
          ...settingsState,
          ...(patch.masterEnabled !== undefined ? { masterEnabled: patch.masterEnabled } : {}),
          ...(patch.idleThresholdSec !== undefined ? { idleThresholdSec: patch.idleThresholdSec } : {}),
          toggles: patch.toggles ? { ...settingsState.toggles, ...patch.toggles } : settingsState.toggles,
          nudgeFeedback: patch.nudgeFeedback
            ? { ...settingsState.nudgeFeedback, ...patch.nudgeFeedback }
            : settingsState.nudgeFeedback,
          teachMe: patch.teachMe ? { ...settingsState.teachMe, ...patch.teachMe } : settingsState.teachMe,
          ocrDenylist: patch.ocrDenylist
            ? { ...settingsState.ocrDenylist, ...patch.ocrDenylist }
            : settingsState.ocrDenylist
        };
        return settingsState;
      },
      lookupRule: () => null
    });

    const day1 = '2026-12-10';
    let now = new Date(`${day1}T09:00:00`).getTime();

    // Known rules (not fallback) never trigger prompts
    for (let i = 0; i < 80; i++) {
      now += 5000;
      const res = scheduler.recordAndMaybePrompt({
        nowMs: now,
        dateStr: day1,
        app: 'Code.exe',
        title: 'main.ts',
        classificationSource: 'rule',
        category: 'coding',
        deltaSec: 5,
        isSuppressed: false
      });
      assert.strictEqual(res, null);
    }

    // Suppressed ticks (fullscreen / inCall / away) do not accumulate or ask
    for (let i = 0; i < 80; i++) {
      now += 5000;
      const res = scheduler.recordAndMaybePrompt({
        nowMs: now,
        dateStr: day1,
        app: 'blender.exe',
        title: 'Scene.blend',
        classificationSource: 'fallback',
        category: 'browsing-unknown',
        deltaSec: 5,
        isSuppressed: true
      });
      assert.strictEqual(res, null);
    }
    assert.strictEqual(scheduler.getCumulativeSeconds('app', 'blender'), 0);

    // Accumulate 295s (< 300s) -> null, then at 300s -> Ask #1 fires
    for (let i = 0; i < 59; i++) {
      now += 5000;
      assert.strictEqual(
        scheduler.recordAndMaybePrompt({
          nowMs: now,
          dateStr: day1,
          app: 'chrome.exe',
          title: 'Design Token Matrix - spec.example.org',
          url: 'https://spec.example.org/tokens',
          classificationSource: 'fallback',
          category: 'browsing-unknown',
          deltaSec: 5,
          isSuppressed: false
        }),
        null
      );
    }
    now += 5000;
    const ask1 = scheduler.recordAndMaybePrompt({
      nowMs: now,
      dateStr: day1,
      app: 'chrome.exe',
      title: 'Design Token Matrix - spec.example.org',
      url: 'https://spec.example.org/tokens',
      classificationSource: 'fallback',
      category: 'browsing-unknown',
      deltaSec: 5,
      isSuppressed: false
    });
    assert.ok(ask1);
    assert.strictEqual(ask1!.scope, 'domain');
    assert.strictEqual(ask1!.matcher, 'spec.example.org');
    assert.strictEqual(ask1!.question, 'Is spec.example.org on-goal?');

    // Distinct matcher reaches 300s only 30m later (< 90m cooldown) -> suppressed until >= 90m
    now += 30 * 60_000;
    const beforeCooldown = scheduler.recordAndMaybePrompt({
      nowMs: now,
      dateStr: day1,
      app: 'mysterytool.exe',
      title: 'Board',
      classificationSource: 'fallback',
      category: 'browsing-unknown',
      deltaSec: 310,
      isSuppressed: false
    });
    assert.strictEqual(beforeCooldown, null);

    // Advance past 90m from ask1 -> Ask #2 fires
    now += 65 * 60_000;
    const ask2 = scheduler.recordAndMaybePrompt({
      nowMs: now,
      dateStr: day1,
      app: 'mysterytool.exe',
      title: 'Board',
      classificationSource: 'fallback',
      category: 'browsing-unknown',
      deltaSec: 5,
      isSuppressed: false
    });
    assert.ok(ask2);
    assert.strictEqual(ask2!.matcher, 'mysterytool');

    // Advance 95m -> Ask #3 fires (daily max = 3)
    now += 95 * 60_000;
    const ask3 = scheduler.recordAndMaybePrompt({
      nowMs: now,
      dateStr: day1,
      app: 'cadviewer.exe',
      title: 'Model',
      classificationSource: 'fallback',
      category: 'browsing-unknown',
      deltaSec: 305,
      isSuppressed: false
    });
    assert.ok(ask3);

    // Advance 95m -> 4th matcher today MUST NOT ask (daily limit = 3)
    now += 95 * 60_000;
    const ask4Blocked = scheduler.recordAndMaybePrompt({
      nowMs: now,
      dateStr: day1,
      app: 'sketcher.exe',
      title: 'Draft',
      classificationSource: 'fallback',
      category: 'browsing-unknown',
      deltaSec: 305,
      isSuppressed: false
    });
    assert.strictEqual(ask4Blocked, null);

    // Skip snoozes 'cadviewer' for 7 days; next day resets cap, cadviewer still snoozed on day 2 and day 7-epsilon
    assert.strictEqual(scheduler.snoozeMatcher('app', 'cadviewer', now), true);
    const day2 = '2026-12-11';
    now += 24 * 3600_000;
    assert.strictEqual(
      scheduler.recordAndMaybePrompt({
        nowMs: now,
        dateStr: day2,
        app: 'cadviewer.exe',
        title: 'Model',
        classificationSource: 'fallback',
        category: 'browsing-unknown',
        deltaSec: 305,
        isSuppressed: false
      }),
      null,
      'Skipped matcher stays snoozed for 7 days'
    );

    // Day 2 allows another non-snoozed matcher ('sketcher') once daily counter rolls over
    const day2Ask = scheduler.recordAndMaybePrompt({
      nowMs: now,
      dateStr: day2,
      app: 'sketcher.exe',
      title: 'Draft',
      classificationSource: 'fallback',
      category: 'browsing-unknown',
      deltaSec: 305,
      isSuppressed: false
    });
    assert.ok(day2Ask);
    assert.strictEqual(day2Ask!.matcher, 'sketcher');

    // Past 7 days later: 'cadviewer' snooze expires cleanly
    const day9 = '2026-12-19';
    now += 8 * 24 * 3600_000;
    const afterSnooze = scheduler.recordAndMaybePrompt({
      nowMs: now,
      dateStr: day9,
      app: 'cadviewer.exe',
      title: 'Model',
      classificationSource: 'fallback',
      category: 'browsing-unknown',
      deltaSec: 305,
      isSuppressed: false
    });
    assert.ok(afterSnooze);
    assert.strictEqual(afterSnooze!.matcher, 'cadviewer');
  });

  test('IPC validators sanitize ocrDenylist patch and snoozeTeachMe inputs', () => {
    const patch = parseLearnSettingsPatch({
      ocrDenylist: {
        customApps: ['  HTTPS://Mail.FastMail.com/inbox ', 'Signal.exe', '<b>Bad</b>', 'signal'],
        disabledDefaults: ['SLACK.EXE']
      }
    });
    assert.deepStrictEqual(patch.ocrDenylist?.customApps, ['mail.fastmail.com', 'signal', 'bad']);
    assert.deepStrictEqual(patch.ocrDenylist?.disabledDefaults, ['slack']);

    const snooze = parseSnoozeTeachMeRequest({ scope: 'domain', matcher: '  news.ycombinator.com ' });
    assert.deepStrictEqual(snooze, { scope: 'domain', matcher: 'news.ycombinator.com' });

    assert.throws(() => parseSnoozeTeachMeRequest({ scope: 'keyword', matcher: 'foo' }));
    assert.throws(() => parseSnoozeTeachMeRequest({ scope: 'app', matcher: '   ' }));
  });
});
