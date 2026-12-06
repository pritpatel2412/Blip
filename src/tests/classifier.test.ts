import { test, describe } from 'node:test';
import assert from 'node:assert';
import { Classifier } from '../classify/classifier';
import { initDatabase, getDb, closeDatabase } from '../db/database';
import { getLocalDateString } from '../shared/date';

describe('Classifier Rules, Validation & Cache Keys', () => {
  const classifier = new Classifier();

  test('classifies coding apps, URLs, and tools by rule', () => {
    const res1 = classifier.classifyByRule('Code', 'index.ts - blip');
    assert.ok(res1);
    assert.strictEqual(res1.category, 'coding');

    const res2 = classifier.classifyByRule('chrome', 'Pull Request #42', 'https://github.com/org/repo/pull/42');
    assert.ok(res2);
    assert.strictEqual(res2.category, 'coding');
  });

  test('classifies communication, writing, entertainment, and social tools', () => {
    assert.strictEqual(classifier.classifyByRule('Slack', 'General Channel')?.category, 'communication');
    assert.strictEqual(classifier.classifyByRule('winword', 'Q4 Proposal.docx')?.category, 'writing');
    assert.strictEqual(classifier.classifyByRule('Spotify', 'Daily Mix 1')?.category, 'entertainment');
    assert.strictEqual(classifier.classifyByRule('chrome', 'Reddit - Dive into anything')?.category, 'social');
  });

  test('normalizes cache keys consistently', () => {
    const key1 = classifier.normalizeCacheKey('Code.exe', 'C:\\Users\\dev\\pet\\main.ts');
    const key2 = classifier.normalizeCacheKey('code', 'main.ts');
    assert.strictEqual(key1, key2);
  });

  test('validates strict LLM JSON batch output and rejects malformed entries', () => {
    const valid = Classifier.validateBatchResponse({
      items: [
        { id: 1, category: 'coding', activity_label: 'Editing TypeScript', confidence: 0.9 },
        { id: 2, category: 'invalid-cat', activity_label: 'Nope', confidence: 0.5 }
      ]
    });
    assert.ok(valid);
    assert.strictEqual(valid.length, 1);
    assert.strictEqual(valid[0].id, 1);

    assert.strictEqual(Classifier.validateBatchResponse({ bad: 'shape' }), null);
    assert.strictEqual(Classifier.validateBatchResponse(null), null);
  });

  test('computeTodaySummaryFromDb matches hourly score and breakdown in a single pass', async () => {
    await initDatabase(':memory:');
    try {
      const db = getDb();
      const today = getLocalDateString();
      const t0 = new Date(`${today}T09:00:00`).getTime();
      const ins = db.prepare(
        'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
      );
      const id1 = ins.run(t0, t0 + 1800000, 'Code.exe', 'app.ts', 'coding', 'coding: Code.exe', '').lastInsertRowid;
      ins.run(t0 + 1800000, t0 + 2400000, 'chrome.exe', 'YouTube', 'entertainment', 'YouTube', '');
      const id3 = ins.run(t0 + 2400000, t0 + 3000000, 'Code.exe', 'test.ts', 'coding', 'coding: Code.exe', '').lastInsertRowid;

      const baseline = classifierWithDb().computeTodaySummaryFromDb(today, ['coding'], []);
      const focusLegacy = classifierWithDb().computeHourlyFocusScore(t0, t0 + 3600000, ['coding'], []);
      assert.strictEqual(baseline.focusScore, focusLegacy.focusScore);
      assert.strictEqual(baseline.activeMinutes, focusLegacy.activeMinutes);

      const summary = classifierWithDb().computeTodaySummaryFromDb(today, ['coding'], [], {
        id: id3,
        start_ts: t0 + 2400000,
        end_ts: t0 + 3600000,
        app: 'Code.exe',
        title: 'test.ts',
        category: 'coding',
        label: 'coding: Code.exe',
        ocr_snippet: ''
      });
      assert.strictEqual(summary.segments.length, 3);
      assert.strictEqual(summary.segments[0].id, id3);
      assert.strictEqual(summary.segments[0].end_ts, t0 + 3600000);
      assert.strictEqual(summary.segments[2].id, id1);
      assert.strictEqual(summary.switchCount, focusLegacy.switchCount);
      assert.strictEqual(summary.focusScore, 79);
      assert.strictEqual(summary.activeMinutes, 60);
    } finally {
      closeDatabase();
    }
  });
});

function classifierWithDb() {
  return new Classifier();
}
