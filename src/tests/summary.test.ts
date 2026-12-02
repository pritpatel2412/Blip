import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import { initDatabase, closeDatabase, getDb } from '../db/database';
import { aggregateDaySegments, buildTemplateDailySummary } from '../summary/summaryAggregator';
import { getLocalDateString, getPreviousLocalDateString } from '../shared/date';

describe('Summary Aggregation & Template Generation', () => {
  before(async () => {
    const db = await initDatabase(':memory:');
    const today = getLocalDateString();
    const start = new Date(`${today}T09:00:00`).getTime();

    // Insert mock activity segments
    db.prepare(`
      INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet)
      VALUES
        (?, ?, 'Code', 'editor.tsx', 'coding', 'Frontend code', ''),
        (?, ?, 'Slack', 'Standup', 'communication', 'Daily standup', ''),
        (?, ?, 'Spotify', 'Music', 'entertainment', 'Music playback', '')
    `).run(
      start,
      start + 60 * 60 * 1000, // 1 hour coding
      start + 65 * 60 * 1000,
      start + 85 * 60 * 1000, // 20 min communication
      start + 90 * 60 * 1000,
      start + 110 * 60 * 1000 // 20 min entertainment
    );
  });

  after(() => {
    closeDatabase();
  });

  test('aggregates segments for the day', () => {
    const today = getLocalDateString();
    const aggr = aggregateDaySegments(today);

    assert.strictEqual(aggr.date, today);
    assert.ok(aggr.total_active_ms > 0);
    assert.strictEqual(aggr.top_apps[0].app, 'Code');
    assert.ok(aggr.category_times.coding > 0);
    assert.ok(aggr.category_times.communication > 0);
    assert.ok(aggr.category_times.entertainment > 0);
  });

  test('builds valid template summary fallback', () => {
    const today = getLocalDateString();
    const aggr = aggregateDaySegments(today);
    const summary = buildTemplateDailySummary(aggr, false);

    assert.ok(summary.headline);
    assert.strictEqual(summary.wins.length, 3);
    assert.strictEqual(summary.time_sinks.length, 2);
    assert.ok(summary.one_experiment_for_tomorrow);
    assert.ok(summary.pet_message);
  });

  test('#5 getLocalDateString and getPreviousLocalDateString format local calendar days', () => {
    const localLateNight = new Date(2026, 11, 1, 23, 55, 0);
    assert.strictEqual(getLocalDateString(localLateNight), '2026-12-01');
    assert.strictEqual(getPreviousLocalDateString(localLateNight.getTime()), '2026-11-30');
  });
});
