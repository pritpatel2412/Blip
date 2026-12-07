import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import { initDatabase, closeDatabase, getDb } from '../db/database';
import { Classifier } from '../classify/classifier';
import { getLocalDateString } from '../shared/date';

describe('Focus score scaling and offline classification rules', () => {
  const clf = new Classifier();
  before(async () => {
    await initDatabase(':memory:');
  });

  after(() => {
    closeDatabase();
  });

  test('scales daily switch penalty per active hour instead of saturating all day at -25', () => {
    const db = getDb();
    db.prepare('DELETE FROM segments').run();

    const base = new Date();
    base.setHours(9, 0, 0, 0);
    const t0 = base.getTime();
    const today = getLocalDateString(t0);

    // 6 hours active: 24 alternating 15m segments (Code <-> chrome) => 23 switches (~3.8/hr)
    // Goal-aligned (coding): 5h out of 6h = 83.33%.
    // Active-hour penalty: Math.min(25, Math.round((23 / 6) * 2)) = 8 => 83.33 - 8 = 75.
    const insert = db.prepare(`
      INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const sliceMs = 15 * 60 * 1000; // 24 slices * 15m = 6h
    for (let i = 0; i < 24; i++) {
      const s = t0 + i * sliceMs;
      const e = s + sliceMs;
      const isBrowser = i % 2 === 1;
      const isSocial = i % 6 === 5; // 4 of 24 = 1h social, remaining 20 = 5h coding
      insert.run(
        s,
        e,
        isBrowser ? 'chrome' : 'Code',
        isSocial ? 'X - Google Chrome' : isBrowser ? 'GitHub - Google Chrome' : 'index.ts - VS Code',
        isSocial ? 'social' : 'coding',
        isSocial ? 'social' : 'coding',
        ''
      );
    }

    const summary = clf.computeTodaySummaryFromDb(today, ['coding', 'writing', 'learning'], []);
    assert.strictEqual(summary.activeMinutes, 360);
    assert.strictEqual(summary.switchCount, 23);
    assert.strictEqual(summary.focusScore, 75);
  });

  test('offline rules classify common dev and AI workflows without an LLM key', () => {

    const deepseek = clf.quickClassify('chrome', 'DeepSeek - Google Chrome');
    assert.strictEqual(deepseek.category, 'learning');

    const vercel = clf.quickClassify('chrome', 'Deployments - Vercel Dashboard - Google Chrome');
    assert.strictEqual(vercel.category, 'coding');

    const supabase = clf.quickClassify('chrome', 'SQL Editor - Supabase - Google Chrome');
    assert.strictEqual(supabase.category, 'coding');

    const huggingface = clf.quickClassify('chrome', 'HuggingFace Models - Google Chrome');
    assert.strictEqual(huggingface.category, 'learning');

    const cursor = clf.quickClassify('chrome', 'Cursor Editor Docs - Google Chrome');
    assert.strictEqual(cursor.category, 'coding');
  });

  test('ignores brief <10s alt-tab bounces when counting context switches', () => {
    const db = getDb();
    db.prepare('DELETE FROM segments').run();

    const base = new Date();
    base.setHours(11, 0, 0, 0);
    const t0 = base.getTime();
    const today = getLocalDateString(t0);

    const insert = db.prepare(`
      INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    // 25m Code -> 5s Explorer alt-tab -> 25m Code (0 sustained context switches!)
    insert.run(t0, t0 + 1500000, 'Code', 'index.ts - VS Code', 'coding', 'coding', '');
    insert.run(t0 + 1500000, t0 + 1505000, 'explorer', 'File Explorer', 'admin', 'admin', '');
    insert.run(t0 + 1505000, t0 + 3005000, 'Code', 'classifier.ts - VS Code', 'coding', 'coding', '');

    const summary = clf.computeTodaySummaryFromDb(today, ['coding'], []);
    assert.strictEqual(summary.switchCount, 0);
    assert.strictEqual(summary.focusScore, 100);
  });
});
