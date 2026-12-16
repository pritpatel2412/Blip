import {
  ActivityDaySummary,
  ActivityHeatmapMetric,
  ActivityStats,
  HeatmapLevel,
  YearInBlipsPalette
} from './types';
import strings from '../../strings/year-in-blips.en.json';

import { PET_LEVEL_COLORS } from '../../shared/petPalettes';

export const STREAK_MILESTONES: ReadonlyArray<7 | 14 | 30> = [7, 14, 30];
export const MIN_FOCUS_MINUTES_LEVEL_1 = 15;
export const MIN_NON_ZERO_DAYS_FOR_QUARTILES = 8;

/**
 * Returns the dark-mode WCAG-verified (>= 3:1 vs #111114) heatmap palette tailored to a pet's sprite colors.
 */
export function getPetHeatmapPalette(petId: string): YearInBlipsPalette {
  const levels = PET_LEVEL_COLORS[petId] || PET_LEVEL_COLORS.cat;
  return {
    canvas: '#050507',
    card: '#111114',
    text: '#F6F3EE',
    muted: '#A1A1AA',
    accent: levels[3],
    levels,
    emptyBorder: 'rgba(246, 243, 238, 0.28)'
  };
}

export const DARK_HEATMAP_PALETTE: YearInBlipsPalette = getPetHeatmapPalette('cat');

const WEEKDAY_NAMES_MON_START = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
] as const;

export interface RawDayAggregate {
  date: string;
  focusMinutes: number;
  totalActiveMinutes: number;
  goalsPlanned: number;
  goalsDone: number;
  segmentCount: number;
  hasSummary: boolean;
}

/** Parses YYYY-MM-DD into UTC midnight epoch ms so calendar stepping is immune to DST shifts and leap years. */
export function parseDateKeyToUtcMs(dateStr: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) throw new Error(`Invalid date key: ${dateStr}`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Out-of-range calendar date: ${dateStr}`);
  }
  return utc;
}

export function formatUtcMsToDateKey(utcMs: number): string {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addCalendarDays(dateStr: string, deltaDays: number): string {
  const utc = parseDateKeyToUtcMs(dateStr);
  return formatUtcMsToDateKey(utc + deltaDays * 86_400_000);
}

/** Returns 0 = Monday .. 6 = Sunday for any YYYY-MM-DD key. */
export function getMondayStartWeekday(dateStr: string): number {
  const jsDay = new Date(parseDateKeyToUtcMs(dateStr)).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 6) % 7;
}

/** Builds the ~53-week Monday-start calendar range ending on todayDate (always <= 371 days). */
export function getHeatmapDateWindow(todayDate: string): {
  rangeStartDate: string;
  rangeEndDate: string;
  dates: string[];
} {
  const approxStart = addCalendarDays(todayDate, -364);
  const offsetFromMon = getMondayStartWeekday(approxStart);
  const rangeStartDate = addCalendarDays(approxStart, -offsetFromMon);
  const trailingPad = 6 - getMondayStartWeekday(todayDate);
  const rangeEndDate = addCalendarDays(todayDate, trailingPad);

  const startMs = parseDateKeyToUtcMs(rangeStartDate);
  const endMs = parseDateKeyToUtcMs(rangeEndDate);
  const totalDays = Math.round((endMs - startMs) / 86_400_000) + 1;
  const dates: string[] = [];
  for (let i = 0; i < totalDays; i++) {
    dates.push(formatUtcMsToDateKey(startMs + i * 86_400_000));
  }
  return { rangeStartDate, rangeEndDate, dates };
}

function linearQuartile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export interface Thresholds {
  q1: number;
  q2: number;
  q3: number;
  usedFixed: boolean;
}

/** Computes quartile thresholds over eligible non-zero values or falls back to fixed thresholds if < 8 days. */
export function computeLevelThresholds(
  values: number[],
  metric: ActivityHeatmapMetric
): Thresholds {
  const minVal = metric === 'focus_minutes' ? MIN_FOCUS_MINUTES_LEVEL_1 : 1;
  const eligible = values.filter((v) => v >= minVal).sort((a, b) => a - b);

  if (eligible.length < MIN_NON_ZERO_DAYS_FOR_QUARTILES) {
    if (metric === 'focus_minutes') {
      return { q1: 44, q2: 89, q3: 149, usedFixed: true };
    }
    return { q1: 1, q2: 2, q3: 3, usedFixed: true };
  }

  return {
    q1: linearQuartile(eligible, 0.25),
    q2: linearQuartile(eligible, 0.5),
    q3: linearQuartile(eligible, 0.75),
    usedFixed: false
  };
}

export function assignHeatmapLevel(
  value: number,
  metric: ActivityHeatmapMetric,
  thresholds: Thresholds
): HeatmapLevel {
  const minVal = metric === 'focus_minutes' ? MIN_FOCUS_MINUTES_LEVEL_1 : 1;
  if (value < minVal) return 0;

  if (thresholds.usedFixed) {
    if (value <= thresholds.q1) return 1;
    if (value <= thresholds.q2) return 2;
    if (value <= thresholds.q3) return 3;
    return 4;
  }

  // Handle all-tied non-zero distributions cleanly by showing steady Level 2 ("cruising")
  if (thresholds.q1 === thresholds.q3) {
    if (value < thresholds.q1) return 1;
    if (value > thresholds.q3) return 4;
    return 2;
  }

  if (value <= thresholds.q1) return 1;
  if (value <= thresholds.q2) return 2;
  if (value <= thresholds.q3) return 3;
  return 4;
}

export function computeStreaks(
  dayMinutesByKey: Map<string, number>,
  todayDate: string,
  thresholdMin: number,
  allSortedDatesAsc: string[]
): { currentStreak: number; longestStreak: number } {
  const safeThreshold = Math.max(1, Math.round(thresholdMin));
  const todayMins = dayMinutesByKey.get(todayDate) || 0;
  const yesterday = addCalendarDays(todayDate, -1);
  const yesterdayMins = dayMinutesByKey.get(yesterday) || 0;

  // Walk backwards from today if today meets threshold; otherwise preserve active streak ending yesterday.
  let currentStreak = 0;
  let cursor: string | null =
    todayMins >= safeThreshold ? todayDate : yesterdayMins >= safeThreshold ? yesterday : null;

  while (cursor && (dayMinutesByKey.get(cursor) || 0) >= safeThreshold) {
    currentStreak++;
    cursor = addCalendarDays(cursor, -1);
  }

  let longestStreak = 0;
  let run = 0;
  let prevQualifyingDate: string | null = null;

  for (const d of allSortedDatesAsc) {
    if ((dayMinutesByKey.get(d) || 0) < safeThreshold) continue;
    if (prevQualifyingDate && addCalendarDays(prevQualifyingDate, 1) === d) {
      run++;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevQualifyingDate = d;
  }

  return { currentStreak, longestStreak };
}

export function pickUnseenMilestone(
  currentStreak: number,
  shownMilestones: number[]
): 7 | 14 | 30 | null {
  const seen = new Set(shownMilestones);
  // Pick highest reached milestone not yet shown
  for (let i = STREAK_MILESTONES.length - 1; i >= 0; i--) {
    const m = STREAK_MILESTONES[i];
    if (currentStreak >= m && !seen.has(m)) {
      return m;
    }
  }
  return null;
}

export function pickPetMessage(
  petName: string,
  milestoneReached: 7 | 14 | 30 | null,
  bestWeekday: string | null,
  bestDayMinutes: number
): string {
  const cleanName = petName.trim() || 'Mochi';
  if (milestoneReached === 30) {
    return strings.petMessages.milestone30.replace('{{pet}}', cleanName);
  }
  if (milestoneReached === 14) {
    return strings.petMessages.milestone14.replace('{{pet}}', cleanName);
  }
  if (milestoneReached === 7) {
    return strings.petMessages.milestone7.replace('{{pet}}', cleanName);
  }
  if (bestWeekday) {
    return strings.petMessages.bestWeekday
      .replace('{{pet}}', cleanName)
      .replace('{{weekday}}', bestWeekday.toLowerCase());
  }
  if (bestDayMinutes > 0) {
    return strings.petMessages.bestDayFallback
      .replace('{{pet}}', cleanName)
      .replace('{{hours}}', (bestDayMinutes / 60).toFixed(1));
  }
  return strings.petMessages.default.replace('{{pet}}', cleanName);
}

export function buildHeatmapDaysAndStats(params: {
  todayDate: string;
  metric: ActivityHeatmapMetric;
  firstRecordedDate: string | null;
  aggregatesByDate: Map<string, RawDayAggregate>;
  allHistoricalDayMinutes: Map<string, number>;
  busiestHour: number | null;
  streakThresholdMin: number;
}): { days: ActivityDaySummary[]; stats: ActivityStats } {
  const {
    todayDate,
    metric,
    firstRecordedDate,
    aggregatesByDate,
    allHistoricalDayMinutes,
    busiestHour,
    streakThresholdMin
  } = params;

  const { dates } = getHeatmapDateWindow(todayDate);
  const windowLast365Start = addCalendarDays(todayDate, -364);

  // Use last 365 days within window for quartile calibration
  const calibrationValues: number[] = [];
  for (const d of dates) {
    if (d < windowLast365Start || d > todayDate) continue;
    const agg = aggregatesByDate.get(d);
    if (!agg) continue;
    const isRecorded = agg.segmentCount > 0 || agg.hasSummary;
    if (!isRecorded) continue;
    calibrationValues.push(metric === 'focus_minutes' ? agg.focusMinutes : agg.goalsDone);
  }

  const thresholds = computeLevelThresholds(calibrationValues, metric);
  const levelNames = strings.levels.names as Record<string, string>;

  let totalFocusMinutes = 0;
  let bestDayDate: string | null = null;
  let bestDayMinutes = 0;
  let activeDaysCount = 0;
  const weekdayTotals = new Array<number>(7).fill(0);
  const weekdayCounts = new Array<number>(7).fill(0);

  const days: ActivityDaySummary[] = dates.map((d) => {
    const isFuture = d > todayDate;
    const isBeforeFirstDay = !firstRecordedDate || d < firstRecordedDate;
    const agg = aggregatesByDate.get(d);
    const segmentCount = agg?.segmentCount || 0;
    const hasSummary = Boolean(agg?.hasSummary);
    const hasActivityRow = segmentCount > 0 || hasSummary;
    const focusMinutes = agg?.focusMinutes || 0;
    const totalActiveMinutes = agg?.totalActiveMinutes || 0;
    const goalsPlanned = agg?.goalsPlanned || 0;
    const goalsDone = agg?.goalsDone || 0;
    const weekdayIndex = getMondayStartWeekday(d);

    const isNoData = !isFuture && !isBeforeFirstDay && !hasActivityRow;
    const metricVal = metric === 'focus_minutes' ? focusMinutes : goalsDone;
    const level: HeatmapLevel =
      isFuture || isBeforeFirstDay || isNoData
        ? 0
        : assignHeatmapLevel(metricVal, metric, thresholds);

    if (!isFuture && d >= windowLast365Start && hasActivityRow) {
      totalFocusMinutes += focusMinutes;
      if (focusMinutes >= MIN_FOCUS_MINUTES_LEVEL_1) {
        activeDaysCount++;
      }
      if (focusMinutes > bestDayMinutes) {
        bestDayMinutes = focusMinutes;
        bestDayDate = d;
      }
      if (focusMinutes > 0) {
        weekdayTotals[weekdayIndex] += focusMinutes;
        weekdayCounts[weekdayIndex] += 1;
      }
    }

    return {
      date: d,
      focusMinutes,
      totalActiveMinutes,
      goalsPlanned,
      goalsDone,
      segmentCount,
      hasSummary,
      isNoData,
      isToday: d === todayDate,
      isFuture,
      isBeforeFirstDay,
      level,
      levelName: isNoData ? strings.levels.noDataLabel : levelNames[String(level)] || 'napping',
      weekdayIndex
    };
  });

  // Determine best weekday by highest average focus minutes per active weekday (fallback to total)
  let bestWeekday: string | null = null;
  let bestWeekdayAvg = 0;
  for (let w = 0; w < 7; w++) {
    if (weekdayCounts[w] > 0) {
      const wAvg = weekdayTotals[w] / weekdayCounts[w];
      if (wAvg > bestWeekdayAvg) {
        bestWeekdayAvg = wAvg;
        bestWeekday = WEEKDAY_NAMES_MON_START[w];
      }
    }
  }

  const allSortedDatesAsc = Array.from(allHistoricalDayMinutes.keys()).sort();
  const { currentStreak, longestStreak } = computeStreaks(
    allHistoricalDayMinutes,
    todayDate,
    streakThresholdMin,
    allSortedDatesAsc
  );

  return {
    days,
    stats: {
      currentStreak,
      longestStreak,
      bestDayDate,
      bestDayMinutes,
      totalFocusHours: Number((totalFocusMinutes / 60).toFixed(1)),
      totalFocusMinutes,
      bestWeekday,
      busiestHour,
      activeDaysCount,
      usedFixedThresholds: thresholds.usedFixed
    }
  };
}
