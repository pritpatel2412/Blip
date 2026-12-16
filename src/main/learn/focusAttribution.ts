import { ActivityCategory, ActivitySegment } from '../../shared/types';

export interface AttributableSegmentRow {
  start_ts: number;
  end_ts: number;
  app: string;
  category: string | null;
}

export interface HourAttributionBucket {
  hour: number;
  totalMs: number;
  eligibleMs: number;
  goalMs: number;
  switchCount: number;
  lastApp: string;
}

export interface DayAttributionResult {
  totalActiveMs: number;
  scoreEligibleMs: number;
  totalGoalAlignedMs: number;
  focusMinutes: number;
  totalActiveMinutes: number;
  totalSwitchCount: number;
  hourlyFocusMs: number[];
  hourBuckets: HourAttributionBucket[];
  catMs: Map<ActivityCategory, number>;
}

/**
 * Single shared predicate checking whether an activity aligns with the active goals.
 * Preserves exact v1.0.6 alignment behavior (category match or case-insensitive app keyword substring).
 */
export function isActivityAligned(
  category: string,
  app: string,
  goalCatSet: ReadonlySet<string>,
  lowerGoalApps: readonly string[]
): boolean {
  if (goalCatSet.has(category)) return true;
  if (lowerGoalApps.length === 0) return false;
  const lowerSegApp = (app || '').toLowerCase();
  for (let j = 0; j < lowerGoalApps.length; j++) {
    if (lowerSegApp.includes(lowerGoalApps[j])) {
      return true;
    }
  }
  return false;
}

/**
 * Computes day active minutes, goal-aligned focus minutes, hourly breakdown, category totals,
 * and context-switch counts in one pass so Dashboard Today and Year in Blips always stay identical.
 */
export function accumulateDaySegments(
  dateStr: string,
  segments: readonly AttributableSegmentRow[],
  goalCategories: readonly ActivityCategory[],
  goalApps: readonly string[],
  includeDetails = false
): DayAttributionResult {
  const startOfDay = new Date(`${dateStr}T00:00:00`).getTime();
  const endOfDay = new Date(`${dateStr}T23:59:59.999`).getTime();
  const goalCatSet = new Set<string>(goalCategories);
  const lowerApps = goalApps.map((a) => a.toLowerCase());

  let totalActiveMs = 0;
  let scoreEligibleMs = 0;
  let totalGoalAlignedMs = 0;
  let totalSwitchCount = 0;
  let lastActiveApp = '';

  const hourlyFocusMs = new Array<number>(24).fill(0);
  const catMs = new Map<ActivityCategory, number>();
  const hourBuckets: HourAttributionBucket[] = includeDetails
    ? Array.from({ length: 24 }, (_, hour) => ({
        hour,
        totalMs: 0,
        eligibleMs: 0,
        goalMs: 0,
        switchCount: 0,
        lastApp: ''
      }))
    : [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const cat = ((seg.category as ActivityCategory) || 'browsing-unknown') as ActivityCategory;
    if (cat === 'idle') continue;

    const s = Math.max(seg.start_ts, startOfDay);
    const e = Math.min(seg.end_ts, endOfDay);
    const dur = Math.max(0, e - s);
    if (dur === 0) continue;

    totalActiveMs += dur;
    const isNeutralMeeting = cat === 'meeting';
    if (!isNeutralMeeting) {
      scoreEligibleMs += dur;
    }
    const aligned = isNeutralMeeting ? false : isActivityAligned(cat, seg.app, goalCatSet, lowerApps);
    const h = new Date(s).getHours();

    if (aligned) {
      totalGoalAlignedMs += dur;
      if (h >= 0 && h < 24) {
        hourlyFocusMs[h] += dur;
      }
    }

    if (includeDetails) {
      catMs.set(cat, (catMs.get(cat) || 0) + dur);
      if (dur >= 10000 && !isNeutralMeeting) {
        if (lastActiveApp && lastActiveApp !== seg.app) {
          totalSwitchCount++;
        }
        lastActiveApp = seg.app;
      }
      const bucket = hourBuckets[h];
      if (bucket) {
        bucket.totalMs += dur;
        if (!isNeutralMeeting) bucket.eligibleMs += dur;
        if (aligned) bucket.goalMs += dur;
        if (dur >= 10000 && !isNeutralMeeting) {
          if (bucket.lastApp && bucket.lastApp !== seg.app) {
            bucket.switchCount++;
          }
          bucket.lastApp = seg.app;
        }
      }
    }
  }

  return {
    totalActiveMs,
    scoreEligibleMs,
    totalGoalAlignedMs,
    focusMinutes: Math.round(totalGoalAlignedMs / 60000),
    totalActiveMinutes: Math.round(totalActiveMs / 60000),
    totalSwitchCount,
    hourlyFocusMs,
    hourBuckets,
    catMs
  };
}

export function isSegmentAlignedWithTargets(
  segment: Pick<ActivitySegment, 'category' | 'app'>,
  categories: readonly ActivityCategory[],
  apps: readonly string[]
): boolean {
  return isActivityAligned(
    segment.category,
    segment.app,
    new Set<string>(categories),
    apps.map((a) => a.toLowerCase())
  );
}
