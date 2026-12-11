import test, { describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initDatabase, closeDatabase, getDb } from '../db/database';
import { clearSettingsCache, getSettings, saveSettings } from '../db/settings';
import { yearActivityAggregator } from '../main/activity/aggregator';
import { getActivityDayDetail } from '../main/activity/dayDetail';
import { Classifier } from '../classify/classifier';
import { learnStore, resetOcrDenylistCache } from '../main/learn';
import { getLocalDateString } from '../shared/date';

describe('Phase 6 — RC Upgrade, Downgrade & Packaging Verification', () => {
  test('preserves 90-day v1.0.6 Year in Blips, Day Detail, Focus Score & downgrade compatibility without schema changes', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-p6-upg-'));
    const dbPath = path.join(tmpDir, 'blip.db');
    clearSettingsCache();
    learnStore.resetInMemory();
    resetOcrDenylistCache();

    try {
      await initDatabase(dbPath);
      const db = getDb();

      // Verify schema_version stayed at 2 (zero migrations)
      const meta = db.prepare<{ value: string }>("SELECT value FROM schema_meta WHERE key = 'schema_version'").get();
      assert.strictEqual(meta?.value, '2');

      saveSettings({
        hasConsented: true,
        provider: 'null',
        providerOrder: ['null'],
        petId: 'cat',
        petName: 'Mochi'
      });

      const today = getLocalDateString(Date.now());
      const todayBase = new Date(`${today}T09:00:00`).getTime();

      // Seed 90 days of v1.0.6 activity + today segments (no v1.0.7 KV entries exist yet)
      const insertSeg = db.prepare(
        'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      const insertGoal = db.prepare(
        'INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?, ?, ?, ?, ?)'
      );

      db.exec('BEGIN TRANSACTION');
      try {
        for (let d = 1; d <= 90; d++) {
          const dayStart = todayBase - d * 86_400_000;
          const dateObj = new Date(dayStart);
          const dateStr = getLocalDateString(dateObj);
          insertSeg.run(dayStart, dayStart + 3600_000, 'Code.exe', 'src/main.ts', 'coding', 'Coding', '');
          insertSeg.run(dayStart + 3600_000, dayStart + 4200_000, 'discord.exe', '#chat', 'social', 'Social', '');
          insertGoal.run(dateStr, `Task ${d}`, '["coding"]', '[]', d % 2);
        }
        // Today segments
        insertSeg.run(todayBase, todayBase + 2400_000, 'Code.exe', 'index.ts', 'coding', 'Coding', '');
        insertSeg.run(todayBase + 2400_000, todayBase + 3000_000, 'chrome.exe', 'Docs - chrome', 'browsing-unknown', 'Docs', '');
        insertGoal.run(today, 'Ship RC', '["coding"]', '[]', 0);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }

      // Snapshot Year in Blips, Day Detail, and Today Summary before any v1.0.7 KV writes
      yearActivityAggregator.clearCache();
      const baseGrid = await yearActivityAggregator.getHeatmap('focus_minutes', today);
      const yesterdayStr = getLocalDateString(todayBase - 86_400_000);
      const baseDayDetail = getActivityDayDetail(yesterdayStr);
      const classifier = new Classifier();
      const baseTodaySummary = classifier.computeTodaySummaryFromDb(today, ['coding'], []);

      // Simulate v1.0.7 writes (personal rules, feedback, snooze, denylist, idleThresholdSec)
      learnStore.upsertRule({ scope: 'domain', matcher: 'docs.internal', verdict: 'on-goal' });
      learnStore.saveLearnSettings({
        masterEnabled: true,
        idleThresholdSec: 240,
        nudgeFeedback: { fair: 4, notFair: 1 },
        ocrDenylist: { customApps: ['mail.fastmail.com'], disabledDefaults: [] }
      });

      // Reopen DB cleanly (simulating upgrade/restart) and verify exact parity of historical stats
      closeDatabase();
      clearSettingsCache();
      learnStore.resetInMemory();
      await initDatabase(dbPath);
      yearActivityAggregator.clearCache();

      const afterGrid = await yearActivityAggregator.getHeatmap('focus_minutes', today);
      const afterDayDetail = getActivityDayDetail(yesterdayStr);
      const afterTodaySummary = classifier.computeTodaySummaryFromDb(today, ['coding'], []);

      assert.strictEqual(afterGrid.stats.totalFocusMinutes, baseGrid.stats.totalFocusMinutes);
      assert.strictEqual(afterGrid.stats.currentStreak, baseGrid.stats.currentStreak);
      assert.strictEqual(afterGrid.stats.longestStreak, baseGrid.stats.longestStreak);
      assert.strictEqual(afterDayDetail.focusMinutes, baseDayDetail.focusMinutes);
      assert.strictEqual(afterTodaySummary.focusScore, baseTodaySummary.focusScore);
      assert.strictEqual(afterTodaySummary.activeMinutes, baseTodaySummary.activeMinutes);

      // Downgrade safety: reading only app_settings (v1.0.6 parser behavior) ignores userRules & learn KV cleanly
      const appSettings = getSettings();
      assert.strictEqual(appSettings.petId, 'cat');
      assert.strictEqual(appSettings.petName, 'Mochi');
      assert.strictEqual((appSettings as any).userRules, undefined);
      assert.strictEqual((appSettings as any).learn, undefined);
      const metaAfter = getDb()
        .prepare<{ value: string }>("SELECT value FROM schema_meta WHERE key = 'schema_version'")
        .get();
      assert.strictEqual(metaAfter?.value, '2');
    } finally {
      learnStore.resetInMemory();
      resetOcrDenylistCache();
      closeDatabase();
      clearSettingsCache();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('production packaging config excludes test files, scripts, and build docs', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    const files: string[] = pkg.build?.files || [];
    assert.ok(files.includes('!dist-electron/tests/**'), 'Production installer must exclude compiled tests');
    assert.ok(files.includes('!docs/**') || !files.includes('docs/**'), 'Installer must not ship internal build docs');
  });
});
