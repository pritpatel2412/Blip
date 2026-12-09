import { IDatabase, getDb } from '../../db/database';
import { classifier } from '../../classify/classifier';
import { ActivityCategory } from '../../shared/types';
import { getLocalDateString } from '../../shared/date';
import { ActivityDayDetail, HourlyFocusBar } from './types';

export interface RawSegmentRow {
  start_ts: number;
  end_ts: number;
  app: string;
  category: string;
}

export interface GoalRowForDate {
  date: string;
  categories_json: string;
  apps_json: string;
  done: number;
}

export interface DateGoalsInfo {
  planned: number;
  done: number;
  rawGoals: GoalRowForDate[];
}

export function getLocalDayBounds(dateStr: string): { startOfDay: number; endOfDay: number } {
  return {
    startOfDay: new Date(`${dateStr}T00:00:00`).getTime(),
    endOfDay: new Date(`${dateStr}T23:59:59.999`).getTime()
  };
}

export function getGoalsSummaryByDate(db: IDatabase, startDate: string, endDate: string): Map<string, DateGoalsInfo> {
  const rows = db
    .prepare<GoalRowForDate>(
      'SELECT date, categories_json, apps_json, done FROM goals WHERE date >= ? AND date <= ? ORDER BY id ASC'
    )
    .all(startDate, endDate);

  const map = new Map<string, DateGoalsInfo>();
  for (const r of rows) {
    let entry = map.get(r.date);
    if (!entry) {
      entry = { planned: 0, done: 0, rawGoals: [] };
      map.set(r.date, entry);
    }
    entry.planned += 1;
    if (r.done) entry.done += 1;
    entry.rawGoals.push(r);
  }
  return map;
}

export function getTargetsForDate(goals: GoalRowForDate[]): { categories: ActivityCategory[]; apps: string[] } {
  const catSet = new Set<ActivityCategory>();
  const appSet = new Set<string>();

  for (const g of goals) {
    try {
      const cats = JSON.parse(g.categories_json || '[]');
      if (Array.isArray(cats)) {
        for (const c of cats) catSet.add(c as ActivityCategory);
      }
    } catch {
      // Ignore malformed JSON
    }
    try {
      const apps = JSON.parse(g.apps_json || '[]');
      if (Array.isArray(apps)) {
        for (const a of apps) {
          const clean = String(a || '').trim().toLowerCase();
          if (clean) appSet.add(clean);
        }
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  if (catSet.size === 0 && appSet.size === 0) {
    return { categories: ['coding', 'writing', 'learning'], apps: [] };
  }
  return { categories: Array.from(catSet), apps: Array.from(appSet) };
}

/** Computes day focusMinutes & hourlyFocusMs identically to computeTodaySummaryFromDb and aggregateDaySegments. */
export function computeSegmentStatsForDay(
  dateStr: string,
  segments: RawSegmentRow[],
  goalCategories: ActivityCategory[],
  goalApps: string[]
): { focusMinutes: number; totalActiveMinutes: number; hourlyFocusMs: number[] } {
  const { startOfDay, endOfDay } = getLocalDayBounds(dateStr);
  const goalCatSet = new Set<string>(goalCategories);
  const lowerApps = goalApps.map((a) => a.toLowerCase());
  const hasAppFilter = lowerApps.length > 0;

  let totalActiveMs = 0;
  let totalGoalAlignedMs = 0;
  const hourlyFocusMs = new Array<number>(24).fill(0);

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const s = Math.max(seg.start_ts, startOfDay);
    const e = Math.min(seg.end_ts, endOfDay);
    const dur = Math.max(0, e - s);
    if (dur === 0) continue;

    const cat = seg.category || 'browsing-unknown';
    if (cat === 'idle') continue;

    totalActiveMs += dur;
    let isGoalAligned = goalCatSet.has(cat);
    if (!isGoalAligned && hasAppFilter) {
      const lowerSegApp = (seg.app || '').toLowerCase();
      for (let j = 0; j < lowerApps.length; j++) {
        if (lowerSegApp.includes(lowerApps[j])) {
          isGoalAligned = true;
          break;
        }
      }
    }

    if (isGoalAligned) {
      totalGoalAlignedMs += dur;
      const h = new Date(s).getHours();
      if (h >= 0 && h < 24) {
        hourlyFocusMs[h] += dur;
      }
    }
  }

  return {
    focusMinutes: Math.round(totalGoalAlignedMs / 60000),
    totalActiveMinutes: Math.round(totalActiveMs / 60000),
    hourlyFocusMs
  };
}

export function getActivityDayDetail(dateStr: string): ActivityDayDetail {
  const db = getDb();
  const { startOfDay, endOfDay } = getLocalDayBounds(dateStr);

  const goalsRows = db
    .prepare<GoalRowForDate>('SELECT date, categories_json, apps_json, done FROM goals WHERE date = ? ORDER BY id ASC')
    .all(dateStr);

  const goalsPlanned = goalsRows.length;
  const goalsDone = goalsRows.filter((g) => Boolean(g.done)).length;
  const targets = getTargetsForDate(goalsRows);

  // Use the existing computeTodaySummaryFromDb so Focus Score is 100% identical to the Today dashboard.
  const scoreSummary = classifier.computeTodaySummaryFromDb(dateStr, targets.categories, targets.apps);

  const rows = db
    .prepare<RawSegmentRow>(`
      SELECT start_ts, end_ts, app, category
      FROM segments
      WHERE end_ts >= ? AND +start_ts <= ? AND category != 'idle'
      ORDER BY +start_ts ASC
    `)
    .all(startOfDay, endOfDay);

  const anyRow = db
    .prepare<{ id: number }>('SELECT id FROM segments WHERE end_ts >= ? AND +start_ts <= ? LIMIT 1')
    .get(startOfDay, endOfDay);

  const stats = computeSegmentStatsForDay(dateStr, rows, targets.categories, targets.apps);

  const hourlyFocusMinutes: HourlyFocusBar[] = stats.hourlyFocusMs.map((ms, hour) => ({
    hour,
    focusMinutes: Math.round(ms / 60000)
  }));

  const recapRow = db
    .prepare<{ json: string }>('SELECT json FROM daily_summaries WHERE date = ?')
    .get(dateStr);

  let nightlyRecap: ActivityDayDetail['nightlyRecap'] = null;
  if (recapRow?.json) {
    try {
      const parsed = JSON.parse(recapRow.json);
      nightlyRecap = {
        headline: String(parsed?.headline || '').slice(0, 200),
        wins: Array.isArray(parsed?.wins)
          ? parsed.wins.slice(0, 5).map((w: unknown) => String(w || '').slice(0, 200))
          : [],
        petMessage: String(parsed?.pet_message || '').slice(0, 200)
      };
    } catch {
      nightlyRecap = null;
    }
  }

  const isNoData = !anyRow && !recapRow;

  return {
    date: dateStr || getLocalDateString(),
    focusMinutes: stats.focusMinutes,
    totalActiveMinutes: stats.totalActiveMinutes,
    focusScore: scoreSummary.focusScore,
    goalsPlanned,
    goalsDone,
    isNoData,
    hourlyFocusMinutes,
    nightlyRecap
  };
}
