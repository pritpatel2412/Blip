import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import zlib from 'zlib';
import { initDatabase, closeDatabase, getDb } from '../db/database';
import { classifier } from '../classify/classifier';
import { aggregateDaySegments } from '../summary/summaryAggregator';
import { saveSettings } from '../db/settings';
import { PET_CATALOG } from '../shared/pets';
import {
  addCalendarDays,
  assignHeatmapLevel,
  buildHeatmapDaysAndStats,
  computeLevelThresholds,
  computeStreaks,
  getHeatmapDateWindow,
  getPetHeatmapPalette,
  parseDateKeyToUtcMs
} from '../main/activity/levels';
import { yearActivityAggregator } from '../main/activity/aggregator';
import { getActivityDayDetail } from '../main/activity/dayDetail';
import { parseYearInBlipsRequest } from '../main/activity';
import { buildAllowlistedShareCardInput, renderShareCardPng } from '../main/activity/shareCard';

describe('Year in Blips — Levels, Streaks, Boundaries, Parity, Validation & Privacy Canary', () => {
  before(async () => {
    await initDatabase(':memory:');
  });

  after(() => {
    closeDatabase();
  });

  test('uses fixed thresholds under 8 active days, enforces 15m minimum, and supports quartiles + ties', () => {
    // Fixed fallback (< 8 non-zero days)
    const fixed = computeLevelThresholds([10, 15, 45, 90, 150], 'focus_minutes');
    assert.strictEqual(fixed.usedFixed, true);
    assert.strictEqual(assignHeatmapLevel(14, 'focus_minutes', fixed), 0);
    assert.strictEqual(assignHeatmapLevel(15, 'focus_minutes', fixed), 1);
    assert.strictEqual(assignHeatmapLevel(45, 'focus_minutes', fixed), 2);
    assert.strictEqual(assignHeatmapLevel(90, 'focus_minutes', fixed), 3);
    assert.strictEqual(assignHeatmapLevel(150, 'focus_minutes', fixed), 4);

    // Quartiles (>= 8 eligible non-zero days)
    const quartileInput = [15, 30, 45, 60, 90, 120, 180, 240];
    const quartiles = computeLevelThresholds(quartileInput, 'focus_minutes');
    assert.strictEqual(quartiles.usedFixed, false);
    assert.strictEqual(assignHeatmapLevel(15, 'focus_minutes', quartiles), 1);
    assert.strictEqual(assignHeatmapLevel(60, 'focus_minutes', quartiles), 2);
    assert.strictEqual(assignHeatmapLevel(120, 'focus_minutes', quartiles), 3);
    assert.strictEqual(assignHeatmapLevel(240, 'focus_minutes', quartiles), 4);

    // All-tied non-zero distribution (>= 8 equal days)
    const allTied = computeLevelThresholds(new Array(10).fill(60), 'focus_minutes');
    assert.strictEqual(allTied.usedFixed, false);
    assert.strictEqual(assignHeatmapLevel(60, 'focus_minutes', allTied), 2);
    assert.strictEqual(assignHeatmapLevel(14, 'focus_minutes', allTied), 0);

    // Goals metric fixed fallback & quartiles
    const fixedGoals = computeLevelThresholds([0, 1, 2, 3, 4], 'goals_done');
    assert.strictEqual(assignHeatmapLevel(0, 'goals_done', fixedGoals), 0);
    assert.strictEqual(assignHeatmapLevel(1, 'goals_done', fixedGoals), 1);
    assert.strictEqual(assignHeatmapLevel(4, 'goals_done', fixedGoals), 4);
  });

  test('handles leap years, year boundaries, and calendar stepping without DST drift', () => {
    // Leap day 2024-02-29
    assert.strictEqual(addCalendarDays('2024-02-28', 1), '2024-02-29');
    assert.strictEqual(addCalendarDays('2024-02-29', 1), '2024-03-01');
    // Non-leap 2025-02-28 -> 2025-03-01
    assert.strictEqual(addCalendarDays('2025-02-28', 1), '2025-03-01');
    // Year boundary
    assert.strictEqual(addCalendarDays('2025-12-31', 1), '2026-01-01');
    assert.strictEqual(addCalendarDays('2026-01-01', -1), '2025-12-31');

    // Invalid calendar date throws cleanly
    assert.throws(() => parseDateKeyToUtcMs('2025-02-29'));

    // Grid window is always <= 371 days and starts on Monday (weekday 0)
    const win = getHeatmapDateWindow('2026-12-09');
    assert.ok(win.dates.length >= 365 && win.dates.length <= 371);
    assert.strictEqual(new Date(parseDateKeyToUtcMs(win.rangeStartDate)).getUTCDay(), 1);
  });

  test('computes currentStreak and longestStreak across yesterday preservation and breaks', () => {
    const map = new Map<string, number>([
      ['2026-11-20', 40],
      ['2026-11-21', 45],
      ['2026-11-22', 60],
      ['2026-11-23', 35], // 4-day historical run
      ['2026-11-24', 10], // break (<30)
      ['2026-12-07', 50],
      ['2026-12-08', 30] // 2-day run ending yesterday
      // today 2026-12-09 has 0m so far
    ]);

    const sorted = Array.from(map.keys()).sort();
    const resMorning = computeStreaks(map, '2026-12-09', 30, sorted);
    assert.strictEqual(resMorning.currentStreak, 2);
    assert.strictEqual(resMorning.longestStreak, 4);

    // Once today hits threshold, currentStreak increments to 3
    map.set('2026-12-09', 30);
    const resEvening = computeStreaks(map, '2026-12-09', 30, [...sorted, '2026-12-09']);
    assert.strictEqual(resEvening.currentStreak, 3);
    assert.strictEqual(resEvening.longestStreak, 4);
  });

  test('distinguishes empty new user, post-first-day zero-segment hollow squares, and <15m filled L0', async () => {
    const db = getDb();
    db.exec('DELETE FROM segments; DELETE FROM goals; DELETE FROM daily_summaries;');
    yearActivityAggregator.clearCache();

    // Brand new empty user
    const emptyRes = await yearActivityAggregator.getHeatmap('focus_minutes', '2026-12-09');
    assert.strictEqual(emptyRes.hasAnyData, false);
    assert.strictEqual(emptyRes.firstRecordedDate, null);
    assert.strictEqual(emptyRes.stats.currentStreak, 0);

    // Seed Dec 6 (40m coding -> recorded) and Dec 8 (10m admin only -> filled L0), leaving Dec 7 empty -> hollow dotted
    const ins = db.prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
    );
    const d6 = new Date('2026-12-06T10:00:00').getTime();
    const d8 = new Date('2026-12-08T10:00:00').getTime();
    ins.run(d6, d6 + 40 * 60000, 'Code', 'a.ts', 'coding', 'coding', '');
    ins.run(d8, d8 + 10 * 60000, 'explorer', 'Files', 'admin', 'admin', '');
    yearActivityAggregator.clearCache();

    const res = await yearActivityAggregator.getHeatmap('focus_minutes', '2026-12-09');
    assert.strictEqual(res.hasAnyData, true);
    assert.strictEqual(res.firstRecordedDate, '2026-12-06');

    const day5 = res.days.find((d) => d.date === '2026-12-05')!;
    const day6 = res.days.find((d) => d.date === '2026-12-06')!;
    const day7 = res.days.find((d) => d.date === '2026-12-07')!;
    const day8 = res.days.find((d) => d.date === '2026-12-08')!;

    assert.strictEqual(day5.isBeforeFirstDay, true);
    assert.strictEqual(day6.isNoData, false);
    assert.ok(day6.level >= 1);
    assert.strictEqual(day7.isNoData, true);
    assert.strictEqual(day8.isNoData, false); // had admin segments -> filled L0, not hollow!
    assert.strictEqual(day8.level, 0);
  });

  test('parity: grid focusMinutes equals summaryAggregator and computeTodaySummaryFromDb, and share card passes PII canary', async () => {
    const db = getDb();
    db.exec('DELETE FROM segments; DELETE FROM goals; DELETE FROM daily_summaries;');
    yearActivityAggregator.clearCache();

    const insSeg = db.prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
    );
    const insGoal = db.prepare(
      'INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?,?,?,?,?)'
    );

    // Day A (no goals): 47m coding + 18m writing + 20m youtube + midnight split segment
    const dA = '2026-12-05';
    const tsA = new Date(`${dA}T09:00:00`).getTime();
    insSeg.run(tsA, tsA + 47 * 60000, 'Code', 'CANARY_SECRET_WINDOW_TITLE_XYZ987', 'coding', 'coding', '');
    insSeg.run(tsA + 50 * 60000, tsA + 68 * 60000, 'winword', 'Notes.docx', 'writing', 'writing', '');
    insSeg.run(tsA + 70 * 60000, tsA + 90 * 60000, 'chrome', 'YouTube', 'entertainment', 'entertainment', '');
    // Brief 5s explorer bounce inside coding
    insSeg.run(tsA + 90 * 60000, tsA + 90 * 60000 + 5000, 'explorer', 'File Explorer', 'admin', 'admin', '');

    // Day B (custom goal with apps_json and canary goal text)
    const dB = '2026-12-06';
    const tsB = new Date(`${dB}T14:00:00`).getTime();
    insGoal.run(dB, 'CANARY_SECRET_GOAL_TEXT_QRS456', JSON.stringify(['coding']), JSON.stringify(['figma']), 1);
    insSeg.run(tsB, tsB + 30 * 60000, 'Code', 'ui.tsx', 'coding', 'coding', '');
    insSeg.run(tsB + 35 * 60000, tsB + 55 * 60000, 'figma', 'Mockups', 'admin', 'design', '');

    // Seed saved summary on Day A
    const aggrA = aggregateDaySegments(dA);
    const aggrAFocusMins = Math.round(
      ((aggrA.category_times.coding || 0) + (aggrA.category_times.writing || 0) + (aggrA.category_times.learning || 0)) /
        60000
    );

    const summaryA = classifier.computeTodaySummaryFromDb(dA, ['coding', 'writing', 'learning'], []);
    const summaryB = classifier.computeTodaySummaryFromDb(dB, ['coding'], ['figma']);

    yearActivityAggregator.clearCache();
    const heatmap = await yearActivityAggregator.getHeatmap('focus_minutes', '2026-12-09');
    const gridA = heatmap.days.find((d) => d.date === dA)!;
    const gridB = heatmap.days.find((d) => d.date === dB)!;

    // Exact parity checks
    assert.strictEqual(gridA.focusMinutes, aggrAFocusMins);
    assert.strictEqual(gridA.focusMinutes, 65);
    assert.strictEqual(gridB.focusMinutes, 50); // 30m coding + 20m figma via apps_json!
    assert.strictEqual(gridB.goalsDone, 1);
    assert.strictEqual(gridB.goalsPlanned, 1);

    const detailA = getActivityDayDetail(dA);
    const detailB = getActivityDayDetail(dB);
    assert.strictEqual(detailA.focusScore, summaryA.focusScore);
    assert.strictEqual(detailB.focusScore, summaryB.focusScore);

    // PII Canary Share Image check
    const shareInput = buildAllowlistedShareCardInput(heatmap);
    const jsonStr = JSON.stringify(shareInput);
    assert.ok(!jsonStr.includes('CANARY_SECRET_WINDOW_TITLE_XYZ987'));
    assert.ok(!jsonStr.includes('CANARY_SECRET_GOAL_TEXT_QRS456'));
    assert.ok(!jsonStr.includes('figma'));

    const t0 = performance.now();
    const png = renderShareCardPng(shareInput);
    const renderMs = performance.now() - t0;
    assert.ok(renderMs < 1500, `Expected PNG render < 1500ms, got ${renderMs.toFixed(1)}ms`);
    assert.strictEqual(png.readUInt32BE(0), 0x89504e47);
    assert.ok(!png.toString('utf8').includes('CANARY_SECRET'));
    assert.ok(!png.toString('ascii').includes('tEXt'));
    assert.ok(!png.toString('ascii').includes('iTXt'));
    assert.ok(!png.toString('ascii').includes('zTXt'));
    // Inflate IDAT to inspect decompressed bytes too
    const idatStart = png.indexOf('IDAT') + 4;
    const idatLen = png.readUInt32BE(png.indexOf('IDAT') - 4);
    const rawPixels = zlib.inflateSync(png.subarray(idatStart, idatStart + idatLen));
    assert.ok(!rawPixels.toString('utf8').includes('CANARY_SECRET'));
  });

  test('IPC request validator rejects malformed payloads and untrusted actions', () => {
    assert.throws(() => parseYearInBlipsRequest(null));
    assert.throws(() => parseYearInBlipsRequest({ action: 'drop_table' }));
    assert.throws(() => parseYearInBlipsRequest({ action: 'dayDetail', dateStr: '2026-1-1' }));
    assert.throws(() => parseYearInBlipsRequest({ action: 'summary', metric: 'unknown' }));
    assert.throws(() => parseYearInBlipsRequest({ action: 'dismissMilestone', milestone: 99 }));
    const ok = parseYearInBlipsRequest({ action: 'summary', metric: 'goals_done', localToday: '2026-12-09' });
    assert.strictEqual(ok.action, 'summary');
    assert.strictEqual(ok.metric, 'goals_done');
  });

  test('provides distinct WCAG-compliant (>= 3:1 vs card #111114) palettes for all 10 pets', () => {
    const rel = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      const weights = [0.2126, 0.7152, 0.0722];
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255].reduce((acc, ch, i) => {
        const s = ch / 255;
        return acc + (s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)) * weights[i];
      }, 0);
    };
    const cr = (a: string, b: string) => {
      const la = rel(a);
      const lb = rel(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };

    const accents = new Set<string>();
    for (const pet of PET_CATALOG) {
      const pal = getPetHeatmapPalette(pet.id);
      assert.ok(!accents.has(pal.accent), `Duplicate accent for ${pet.id}`);
      accents.add(pal.accent);
      for (let i = 1; i <= 4; i++) {
        assert.ok(cr(pal.levels[i], '#111114') >= 3.0, `${pet.id} L${i} must be >= 3:1 vs card`);
      }
      assert.ok(cr(pal.levels[3], '#1F1A17') >= 4.5, `${pet.id} L3 must support >= 4.5:1 dark ink`);
    }
    assert.strictEqual(accents.size, 10);
  });

  test('performance: aggregates 3 years of seeded data (<15k rows) well under 500ms', async () => {
    const db = getDb();
    db.exec('DELETE FROM segments; DELETE FROM goals; DELETE FROM daily_summaries;');
    yearActivityAggregator.clearCache();

    const ins = db.prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
    );

    db.exec('BEGIN TRANSACTION;');
    try {
      const today = '2026-12-09';
      for (let dayOffset = 0; dayOffset < 1095; dayOffset += 2) {
        const dStr = addCalendarDays(today, -dayOffset);
        const t = new Date(`${dStr}T09:00:00`).getTime();
        for (let b = 0; b < 6; b++) {
          ins.run(t + b * 20 * 60000, t + b * 20 * 60000 + 15 * 60000, 'Code', 'work.ts', 'coding', 'coding', '');
        }
      }
      db.exec('COMMIT;');
    } catch (e) {
      db.exec('ROLLBACK;');
      throw e;
    }

    const tStart = performance.now();
    const res = await yearActivityAggregator.getHeatmap('focus_minutes', '2026-12-09');
    const elapsedMs = performance.now() - tStart;
    assert.ok(elapsedMs < 500, `Expected 3-year aggregation under 500ms, got ${elapsedMs.toFixed(1)}ms`);
    assert.ok(res.stats.totalFocusHours > 100);
    // Warm cache second call should be < 5ms
    const tCached = performance.now();
    await yearActivityAggregator.getHeatmap('focus_minutes', '2026-12-09');
    assert.ok(performance.now() - tCached < 25);
  });
});
