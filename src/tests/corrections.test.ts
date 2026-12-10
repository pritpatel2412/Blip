import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { initDatabase, closeDatabase, getDb, wipeAllUserData } from '../db/database';
import { clearSettingsCache } from '../db/settings';
import { Classifier } from '../classify/classifier';
import { formatRulePreview } from '../shared/learn/normalize';
import {
  buildBubbleContext,
  correctionService,
  isValidBlipSender,
  isValidDashboardOnlySender,
  learnStore,
  parseApplyCorrectionRequest,
  parseLearnSettingsPatch,
  parseRecordFeedbackRequest,
  parseRuleId,
  parseUndoToken,
  parseUpdateRuleRequest
} from '../main/learn';

describe('Phase 2 — Corrections, Today-Only Recalculation, 10s Undo, Nudge Feedback & IPC Validation', () => {
  let tmpDir: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-p2-corr-'));
    clearSettingsCache();
    learnStore.resetInMemory();
    await initDatabase(path.join(tmpDir, 'blip.db'));
  });

  after(() => {
    learnStore.flushHitsNow();
    closeDatabase();
    clearSettingsCache();
    learnStore.resetInMemory();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await wipeAllUserData();
    clearSettingsCache();
    learnStore.resetInMemory();
  });

  it('builds storage preview, extracts site/app/keyword bubble context, and rewrites ONLY today on alsoFixToday with 10s Undo', () => {
    assert.equal(formatRulePreview('github.com', 'on-goal'), "I'll remember: github.com = on-goal");
    const ctx = buildBubbleContext(
      'chrome.exe',
      'MIT 6.824 Lecture - youtube.com - Google Chrome',
      'entertainment'
    );
    assert.equal(ctx.suggestedApp, 'chrome');
    assert.equal(ctx.suggestedDomain, 'youtube.com');
    assert.equal(ctx.suggestedKeyword, 'mit 6.824 lecture - youtube.com');

    const db = getDb();
    const todayTs = new Date('2026-12-10T10:15:00').getTime();
    const yesterdayTs = new Date('2026-12-09T14:00:00').getTime();

    db.prepare(
      'INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?, ?, ?, ?, 0)'
    ).run('2026-12-10', 'Study Distributed Systems', '["coding","learning"]', '[]');

    // Past day segment matching youtube.com MUST stay untouched forever
    const pastIns = db
      .prepare(
        'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        yesterdayTs,
        yesterdayTs + 1200_000,
        'chrome.exe',
        'Lecture 1 - youtube.com',
        'entertainment',
        'entertainment: youtube',
        ''
      );

    // Today's segments matching youtube.com
    const todayIns = db
      .prepare(
        'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        todayTs,
        todayTs + 1800_000,
        'chrome.exe',
        'Lecture 2 - youtube.com',
        'entertainment',
        'entertainment: youtube',
        ''
      );

    const classifier = new Classifier();
    const beforeScore = classifier.computeTodaySummaryFromDb('2026-12-10', ['coding', 'learning'], []);
    assert.equal(beforeScore.focusScore, 0);

    const res = correctionService.applyCorrection(
      { scope: 'domain', matcher: 'youtube.com', verdict: 'on-goal', alsoFixToday: true },
      todayTs + 2000_000
    );
    assert.equal(res.ok, true);
    assert.ok(res.undoToken);
    assert.equal(res.updatedTodayCount, 1);

    // Today segment updated cleanly; past segment byte-identical
    const todayRow = db
      .prepare<{ category: string; label: string }>('SELECT category, label FROM segments WHERE id = ?')
      .get(todayIns.lastInsertRowid);
    const pastRow = db
      .prepare<{ category: string; label: string }>('SELECT category, label FROM segments WHERE id = ?')
      .get(pastIns.lastInsertRowid);
    assert.equal(todayRow?.category, 'coding');
    assert.equal(pastRow?.category, 'entertainment');
    assert.equal(pastRow?.label, 'entertainment: youtube');

    const afterScore = classifier.computeTodaySummaryFromDb('2026-12-10', ['coding', 'learning'], []);
    assert.equal(afterScore.focusScore, 100);

    // Undo after 11s -> expired cleanly
    const expiredUndo = correctionService.undoCorrection(res.undoToken!, todayTs + 2000_000 + 11_000);
    assert.equal(expiredUndo.ok, false);

    // Re-apply and undo inside 10s -> restores both rule list and today's segment
    const res2 = correctionService.applyCorrection(
      { scope: 'domain', matcher: 'youtube.com', verdict: 'drift', alsoFixToday: true },
      todayTs + 2020_000
    );
    assert.equal(res2.ok, true);
    const afterDrift = db
      .prepare<{ category: string }>('SELECT category FROM segments WHERE id = ?')
      .get(todayIns.lastInsertRowid);
    assert.equal(afterDrift?.category, 'entertainment');

    const undone = correctionService.undoCorrection(res2.undoToken!, todayTs + 2025_000);
    assert.equal(undone.ok, true);
    assert.equal(undone.restoredCount, 1);

    const restoredRow = db
      .prepare<{ category: string }>('SELECT category FROM segments WHERE id = ?')
      .get(todayIns.lastInsertRowid);
    assert.equal(restoredRow?.category, 'coding');
    assert.equal(learnStore.getRulesState().rules[0].verdict, 'on-goal');
  });

  it('records [Fair] and [Not fair] nudge feedback locally and honors off switches', () => {
    const f1 = correctionService.recordNudgeFeedback('fair');
    const f2 = correctionService.recordNudgeFeedback('fair');
    const f3 = correctionService.recordNudgeFeedback('not-fair');
    assert.equal(f1.ok, true);
    assert.equal(f2.ok, true);
    assert.equal(f3.ok, true);
    assert.deepEqual(f3.counters, { fair: 2, notFair: 1 });

    // Disabled nudgeFeedback toggle stops incrementing
    learnStore.saveLearnSettings({
      toggles: { ...learnStore.getLearnSettings().toggles, nudgeFeedback: false }
    });
    const ignored = correctionService.recordNudgeFeedback('not-fair');
    assert.equal(ignored.ok, false);
    assert.deepEqual(ignored.counters, { fair: 2, notFair: 1 });

    // Disabled master switch prevents rule corrections
    learnStore.saveLearnSettings({ masterEnabled: false });
    const blockedCorr = correctionService.applyCorrection({
      scope: 'app',
      matcher: 'chrome',
      verdict: 'on-goal'
    });
    assert.equal(blockedCorr.ok, false);
  });

  it('rejects malformed IPC payloads and unauthorized window senders', () => {
    const fakeDash: any = { isDestroyed: () => false, webContents: { id: 10 } };
    const fakeOverlay: any = { isDestroyed: () => false, webContents: { id: 20 } };

    assert.equal(isValidBlipSender({ sender: { id: 10 } } as any, () => fakeOverlay, () => fakeDash), true);
    assert.equal(isValidBlipSender({ sender: { id: 20 } } as any, () => fakeOverlay, () => fakeDash), true);
    assert.equal(isValidBlipSender({ sender: { id: 99 } } as any, () => fakeOverlay, () => fakeDash), false);

    assert.equal(isValidDashboardOnlySender({ sender: { id: 10 } } as any, () => fakeDash), true);
    assert.equal(isValidDashboardOnlySender({ sender: { id: 20 } } as any, () => fakeDash), false);

    assert.throws(() => parseApplyCorrectionRequest({ scope: 'regex', matcher: 'foo', verdict: 'drift' }));
    assert.throws(() => parseApplyCorrectionRequest({ scope: 'app', matcher: '', verdict: 'on-goal' }));
    assert.throws(() => parseApplyCorrectionRequest({ scope: 'app', matcher: 'x'.repeat(600), verdict: 'on-goal' }));
    assert.throws(() => parseApplyCorrectionRequest({ scope: 'app', matcher: 'code', verdict: 'neutral' }));

    assert.throws(() => parseUndoToken(123));
    assert.throws(() => parseUndoToken(''));
    assert.throws(() => parseUpdateRuleRequest({ id: 'abc', verdict: 'invalid' }));
    assert.throws(() => parseRuleId({}));
    assert.throws(() => parseRecordFeedbackRequest({ verdict: 'neutral' }));

    const validPatch = parseLearnSettingsPatch({
      masterEnabled: false,
      idleThresholdSec: 99999,
      toggles: { userRules: false, unknownToggle: true }
    });
    assert.equal(validPatch.masterEnabled, false);
    assert.equal(validPatch.idleThresholdSec, 3600);
    assert.equal((validPatch.toggles as any).unknownToggle, undefined);
  });
});
