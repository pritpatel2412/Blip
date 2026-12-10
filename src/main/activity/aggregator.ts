import { getDb, onDataWipe } from '../../db/database';
import { getSettings } from '../../db/settings';
import { ActivityCategory } from '../../shared/types';
import { getLocalDateString } from '../../shared/date';
import { learnStore } from '../learn';
import { getLocalDayBounds, getTargetsForDate, getGoalsSummaryByDate, computeSegmentStatsForDay, RawSegmentRow } from './dayDetail';
import {
  addCalendarDays,
  buildHeatmapDaysAndStats,
  formatUtcMsToDateKey,
  getHeatmapDateWindow,
  parseDateKeyToUtcMs,
  pickPetMessage,
  pickUnseenMilestone,
  getPetHeatmapPalette,
  RawDayAggregate
} from './levels';
import {
  ActivityHeatmapMetric,
  ActivityHeatmapResponse
} from './types';

interface CachedDayEntry extends RawDayAggregate {
  hourlyFocusMs: number[];
}

export class YearActivityAggregator {
  private pastDayCache = new Map<string, CachedDayEntry>();
  private lastKnownToday: string | null = null;
  private lastSnapshotSignature: string = '';
  private lastRevision: number = -1;
  private responseCache = new Map<string, ActivityHeatmapResponse>();

  constructor() {
    onDataWipe(() => this.clearCache());
    learnStore.onChange(() => this.invalidateTodayCache());
  }

  public invalidateTodayCache(): void {
    this.pastDayCache.delete(getLocalDateString());
    this.responseCache.clear();
  }

  public clearCache(): void {
    this.pastDayCache.clear();
    this.responseCache.clear();
    this.lastSnapshotSignature = '';
    this.lastRevision = -1;
  }

  private yieldFrame(): Promise<void> {
    return new Promise((resolve) => setImmediate(resolve));
  }

  private getGoalsAndSummarySignature(): string {
    const db = getDb();
    const gCount = db.prepare<{ c: number; s: number }>('SELECT COUNT(*) AS c, COALESCE(SUM(done), 0) AS s FROM goals').get();
    const sCount = db.prepare<{ c: number }>('SELECT COUNT(*) AS c FROM daily_summaries').get();
    return `${gCount?.c || 0}:${gCount?.s || 0}:${sCount?.c || 0}`;
  }

  public async getHeatmap(
    metric: ActivityHeatmapMetric = 'focus_minutes',
    localToday: string = getLocalDateString()
  ): Promise<ActivityHeatmapResponse> {
    const db = getDb();
    const revision = db.getRevision();
    const settings = getSettings();
    const yb = settings.yearInBlips;
    const streakThresholdMin = Math.max(1, Math.round(yb?.streakThresholdMin ?? 30));
    const shownMilestones = Array.isArray(yb?.shownStreakMilestones) ? yb!.shownStreakMilestones : [];
    const goalSig = this.getGoalsAndSummarySignature();

    if (this.lastKnownToday && this.lastKnownToday !== localToday) {
      // Calendar day rolled over: recompute old "today" and new today cleanly
      this.pastDayCache.delete(this.lastKnownToday);
      this.responseCache.clear();
    }
    this.lastKnownToday = localToday;

    // If database shrank/rewound or goals/summaries changed externally, clear cached past days cleanly
    if (revision < this.lastRevision || (this.lastSnapshotSignature && this.lastSnapshotSignature !== goalSig)) {
      this.pastDayCache.clear();
      this.responseCache.clear();
    }
    this.lastSnapshotSignature = goalSig;

    const cacheKey = `${metric}|${localToday}|${revision}|${streakThresholdMin}|${shownMilestones.join(',')}|${settings.petId}|${settings.petName}`;
    const hit = this.responseCache.get(cacheKey);
    if (hit) {
      return hit;
    }

    this.lastRevision = revision;

    const minMaxRow = db
      .prepare<{ minStart: number | null; maxEnd: number | null }>(
        "SELECT MIN(start_ts) AS minStart, MAX(end_ts) AS maxEnd FROM segments WHERE category != 'idle'"
      )
      .get();

    const summaryMinMax = db
      .prepare<{ minDate: string | null; maxDate: string | null }>(
        'SELECT MIN(date) AS minDate, MAX(date) AS maxDate FROM daily_summaries'
      )
      .get();

    const goalsMinMax = db
      .prepare<{ minDate: string | null; maxDate: string | null }>(
        'SELECT MIN(date) AS minDate, MAX(date) AS maxDate FROM goals'
      )
      .get();

    const candidates: string[] = [];
    if (minMaxRow?.minStart) candidates.push(getLocalDateString(minMaxRow.minStart));
    if (summaryMinMax?.minDate) candidates.push(summaryMinMax.minDate);
    if (goalsMinMax?.minDate) candidates.push(goalsMinMax.minDate);
    candidates.sort();

    const firstRecordedDate = candidates[0] || null;

    const { rangeStartDate, rangeEndDate } = getHeatmapDateWindow(localToday);
    const windowLast365Start = addCalendarDays(localToday, -364);

    // Determine full span to inspect (from earliest recorded day up to localToday for accurate all-time longest streak)
    const scanStartDate = firstRecordedDate && firstRecordedDate < rangeStartDate ? firstRecordedDate : rangeStartDate;

    const goalsByDate = getGoalsSummaryByDate(db, scanStartDate, localToday);
    const summaryDates = new Set<string>(
      db
        .prepare<{ date: string }>('SELECT date FROM daily_summaries WHERE date >= ? AND date <= ?')
        .all(scanStartDate, localToday)
        .map((r) => r.date)
    );

    const aggregatesByDate = new Map<string, RawDayAggregate>();
    const allHistoricalDayMinutes = new Map<string, number>();
    const globalHourlyFocusMs = new Array<number>(24).fill(0);

    if (firstRecordedDate && scanStartDate <= localToday) {
      // Collect dates needing computation (uncached past dates + always todayDate)
      const uncachedDates: string[] = [];
      let cursorMs = parseDateKeyToUtcMs(scanStartDate);
      const todayMs = parseDateKeyToUtcMs(localToday);

      while (cursorMs <= todayMs) {
        const dStr = formatUtcMsToDateKey(cursorMs);
        const cached = dStr !== localToday ? this.pastDayCache.get(dStr) : undefined;
        if (cached) {
          aggregatesByDate.set(dStr, cached);
          allHistoricalDayMinutes.set(dStr, cached.focusMinutes);
          if (dStr >= windowLast365Start && dStr <= localToday) {
            for (let h = 0; h < 24; h++) {
              globalHourlyFocusMs[h] += cached.hourlyFocusMs[h] || 0;
            }
          }
        } else {
          uncachedDates.push(dStr);
        }
        cursorMs += 86_400_000;
      }

      // Compute missing dates in month-sized (~30 day) chunks, yielding between chunks so no task blocks >50ms
      const CHUNK_DAYS = 30;
      for (let i = 0; i < uncachedDates.length; i += CHUNK_DAYS) {
        const chunk = uncachedDates.slice(i, i + CHUNK_DAYS);
        const chunkFirstDate = chunk[0];
        const chunkLastDate = chunk[chunk.length - 1];
        const chunkStartMs = getLocalDayBounds(chunkFirstDate).startOfDay;
        const chunkEndMs = getLocalDayBounds(chunkLastDate).endOfDay;

        const rows = db
          .prepare<RawSegmentRow>(`
            SELECT start_ts, end_ts, app, category
            FROM segments
            WHERE end_ts >= ? AND +start_ts <= ? AND category != 'idle'
            ORDER BY +start_ts ASC
          `)
          .all(chunkStartMs, chunkEndMs);

        // Also check whether idle-only segments exist on dates in chunk (so idle-only days count as recorded Level 0 vs hollow)
        const anySegDates = new Set<string>();
        const allSegTimestamps = db
          .prepare<{ start_ts: number; end_ts: number }>(`
            SELECT start_ts, end_ts
            FROM segments
            WHERE end_ts >= ? AND +start_ts <= ?
          `)
          .all(chunkStartMs, chunkEndMs);
        for (const r of allSegTimestamps) {
          const s = Math.max(r.start_ts, chunkStartMs);
          const e = Math.min(r.end_ts, chunkEndMs);
          let cur = getLocalDateString(s);
          const endKey = getLocalDateString(Math.max(s, e));
          while (cur <= endKey && cur <= chunkLastDate) {
            anySegDates.add(cur);
            cur = addCalendarDays(cur, 1);
          }
        }

        // Partition non-idle segments into per-day buckets in O(rows)
        const rowsByDay = new Map<string, RawSegmentRow[]>();
        for (const dStr of chunk) {
          rowsByDay.set(dStr, []);
        }
        for (const seg of rows) {
          const clampedStart = Math.max(seg.start_ts, chunkStartMs);
          const clampedEnd = Math.min(seg.end_ts, chunkEndMs);
          if (clampedEnd <= clampedStart) continue;
          let cur = getLocalDateString(clampedStart);
          const endKey = getLocalDateString(clampedEnd);
          while (cur <= endKey && cur <= chunkLastDate) {
            rowsByDay.get(cur)?.push(seg);
            cur = addCalendarDays(cur, 1);
          }
        }

        for (const dStr of chunk) {
          const goalInfo = goalsByDate.get(dStr);
          const targets = getTargetsForDate(goalInfo?.rawGoals || []);
          const dayRows = rowsByDay.get(dStr) || [];
          const hasAnyRow = dayRows.length > 0 || anySegDates.has(dStr);
          const dayStats = computeSegmentStatsForDay(dStr, dayRows, targets.categories, targets.apps);
          const hasSummary = summaryDates.has(dStr);

          const entry: CachedDayEntry = {
            date: dStr,
            focusMinutes: dayStats.focusMinutes,
            totalActiveMinutes: dayStats.totalActiveMinutes,
            goalsPlanned: goalInfo?.planned || 0,
            goalsDone: goalInfo?.done || 0,
            segmentCount: dayRows.length > 0 ? dayRows.length : hasAnyRow ? 1 : 0,
            hasSummary,
            hourlyFocusMs: dayStats.hourlyFocusMs
          };

          aggregatesByDate.set(dStr, entry);
          allHistoricalDayMinutes.set(dStr, entry.focusMinutes);
          if (dStr >= windowLast365Start && dStr <= localToday) {
            for (let h = 0; h < 24; h++) {
              globalHourlyFocusMs[h] += entry.hourlyFocusMs[h] || 0;
            }
          }
          if (dStr !== localToday) {
            this.pastDayCache.set(dStr, entry);
          }
        }

        if (i + CHUNK_DAYS < uncachedDates.length) {
          await this.yieldFrame();
        }
      }
    }

    let busiestHour: number | null = null;
    let busiestMs = 0;
    for (let h = 0; h < 24; h++) {
      if (globalHourlyFocusMs[h] > busiestMs) {
        busiestMs = globalHourlyFocusMs[h];
        busiestHour = h;
      }
    }

    const { days, stats } = buildHeatmapDaysAndStats({
      todayDate: localToday,
      metric,
      firstRecordedDate,
      aggregatesByDate,
      allHistoricalDayMinutes,
      busiestHour,
      streakThresholdMin
    });

    const milestoneReached = pickUnseenMilestone(stats.currentStreak, shownMilestones);
    const petName = settings.petName || 'Mochi';
    const petId = settings.petId || 'cat';
    const message = pickPetMessage(petName, milestoneReached, stats.bestWeekday, stats.bestDayMinutes);

    const response: ActivityHeatmapResponse = {
      metric,
      todayDate: localToday,
      firstRecordedDate,
      rangeStartDate,
      rangeEndDate,
      streakThresholdMin,
      days,
      stats,
      pet: {
        petId,
        name: petName,
        pose: milestoneReached ? 'celebrate' : 'idle',
        message,
        milestoneReached
      },
      palette: getPetHeatmapPalette(petId),
      hasAnyData: Boolean(firstRecordedDate) && days.some((d) => !d.isFuture && !d.isBeforeFirstDay && !d.isNoData)
    };

    // Keep response cache small (at most 4 metric/date entries)
    if (this.responseCache.size >= 4) {
      this.responseCache.clear();
    }
    this.responseCache.set(cacheKey, response);
    return response;
  }
}

export const yearActivityAggregator = new YearActivityAggregator();
