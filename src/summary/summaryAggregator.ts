import { getDb } from '../db/database';
import { ActivityCategory, DailySummaryData, WeeklyReviewData } from '../shared/types';

export interface DayAggregates {
  date: string;
  total_active_ms: number;
  meeting_count: number;
  category_times: Record<ActivityCategory, number>;
  top_apps: Array<{ app: string; duration_ms: number; category?: ActivityCategory }>;
  longest_focus_streak_min: number;
  context_switches: number;
  goal_progress: number;
  best_hour: number;
  worst_hour: number;
  notable_labels: string[];
}

export function aggregateDaySegments(dateStr: string): DayAggregates {
  const db = getDb();
  // Get start and end of target day in local time
  const startOfDay = new Date(`${dateStr}T00:00:00`).getTime();
  const endOfDay = new Date(`${dateStr}T23:59:59.999`).getTime();

  const segments = db.prepare(`
    SELECT app, title, category, label, start_ts, end_ts
    FROM segments
    WHERE end_ts >= ? AND +start_ts <= ?
    ORDER BY +start_ts ASC
  `).all(startOfDay, endOfDay);

  const category_times: Record<ActivityCategory, number> = {
    coding: 0,
    learning: 0,
    writing: 0,
    communication: 0,
    meeting: 0,
    entertainment: 0,
    social: 0,
    'browsing-unknown': 0,
    admin: 0,
    idle: 0,
    unknown: 0
  };

  const appDurations = new Map<string, number>();
  const appCatDurations = new Map<string, Map<ActivityCategory, number>>();
  const hourlyProductiveMs = new Array(24).fill(0);
  const hourlyDistractedMs = new Array(24).fill(0);
  const labelCounts = new Map<string, number>();

  let total_active_ms = 0;
  let context_switches = 0;
  let lastApp = '';
  let longest_focus_streak_ms = 0;
  let current_focus_streak_ms = 0;
  let meeting_count = 0;
  let lastMeetingEndTs = -1;

  for (const seg of segments) {
    const s = Math.max(seg.start_ts, startOfDay);
    const e = Math.min(seg.end_ts, endOfDay);
    const dur = Math.max(0, e - s);
    if (dur === 0) continue;

    const cat = (seg.category as ActivityCategory) || 'browsing-unknown';
    if (category_times[cat] !== undefined) {
      category_times[cat] += dur;
    }

    if (cat === 'meeting') {
      if (lastMeetingEndTs < 0 || s - lastMeetingEndTs > 2 * 60_000) {
        meeting_count++;
      }
      lastMeetingEndTs = e;
    }

    if (cat !== 'idle') {
      total_active_ms += dur;
      const app = seg.app || 'Unknown';
      appDurations.set(app, (appDurations.get(app) || 0) + dur);
      let catMap = appCatDurations.get(app);
      if (!catMap) {
        catMap = new Map<ActivityCategory, number>();
        appCatDurations.set(app, catMap);
      }
      catMap.set(cat, (catMap.get(cat) || 0) + dur);

      if (cat !== 'meeting') {
        if (lastApp && lastApp !== app) {
          context_switches++;
        }
        lastApp = app;
      }

      const hour = new Date(s).getHours();
      if (['coding', 'writing', 'learning'].includes(cat)) {
        hourlyProductiveMs[hour] += dur;
        current_focus_streak_ms += dur;
        if (current_focus_streak_ms > longest_focus_streak_ms) {
          longest_focus_streak_ms = current_focus_streak_ms;
        }
      } else {
        if (cat !== 'meeting') {
          current_focus_streak_ms = 0;
          if (['entertainment', 'social'].includes(cat)) {
            hourlyDistractedMs[hour] += dur;
          }
        }
      }

      if (seg.label && seg.label.trim()) {
        const clean = seg.label.trim();
        labelCounts.set(clean, (labelCounts.get(clean) || 0) + 1);
      }
    } else {
      current_focus_streak_ms = 0;
    }
  }

  // Top apps
  const top_apps = Array.from(appDurations.entries())
    .map(([app, duration_ms]) => {
      let bestCat: ActivityCategory = 'browsing-unknown';
      let bestDur = -1;
      const catMap = appCatDurations.get(app);
      if (catMap) {
        for (const [c, d] of catMap.entries()) {
          if (d > bestDur) {
            bestDur = d;
            bestCat = c;
          }
        }
      }
      return { app, duration_ms, category: bestCat };
    })
    .sort((a, b) => b.duration_ms - a.duration_ms)
    .slice(0, 5);

  // Best & worst hours
  let best_hour = 10;
  let maxProductive = -1;
  let worst_hour = 15;
  let maxDistracted = -1;

  for (let h = 0; h < 24; h++) {
    if (hourlyProductiveMs[h] > maxProductive) {
      maxProductive = hourlyProductiveMs[h];
      best_hour = h;
    }
    if (hourlyDistractedMs[h] > maxDistracted) {
      maxDistracted = hourlyDistractedMs[h];
      worst_hour = h;
    }
  }

  // 10 Notable activity labels
  const notable_labels = Array.from(labelCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([lbl]) => lbl);

  // Goal progress
  let goal_progress = 100;
  try {
    const goals = db.prepare('SELECT done FROM goals WHERE date = ?').all(dateStr);
    if (goals.length > 0) {
      const doneCount = goals.filter((g: any) => g.done).length;
      goal_progress = Math.round((doneCount / goals.length) * 100);
    }
  } catch {
    goal_progress = 100;
  }

  return {
    date: dateStr,
    total_active_ms,
    meeting_count,
    category_times,
    top_apps,
    longest_focus_streak_min: Math.round(longest_focus_streak_ms / 60000),
    context_switches,
    goal_progress,
    best_hour,
    worst_hour,
    notable_labels
  };
}

export function buildTemplateDailySummary(aggr: DayAggregates, isCatchup: boolean = false): DailySummaryData {
  const activeHours = (aggr.total_active_ms / 3600000).toFixed(1);
  const topApp = aggr.top_apps[0]?.app || 'Work';

  const wins: string[] = [];
  if (aggr.longest_focus_streak_min >= 25) {
    wins.push(`Maintained an unbroken focus streak of ${aggr.longest_focus_streak_min} minutes.`);
  } else {
    wins.push(`Logged ${activeHours} hours of productive engagement.`);
  }
  if (aggr.goal_progress >= 50) {
    wins.push(`Achieved ${aggr.goal_progress}% completion on planned goals.`);
  } else {
    wins.push(`Built foundational progress in ${topApp}.`);
  }
  wins.push(`Peak productivity hit around ${aggr.best_hour}:00.`);

  const timeSinks: string[] = [];
  const entMin = Math.round((aggr.category_times.entertainment || 0) / 60000);
  const socialMin = Math.round((aggr.category_times.social || 0) / 60000);

  if (entMin + socialMin > 30) {
    timeSinks.push(`${entMin + socialMin} minutes spent across media & social apps.`);
  }
  if (aggr.context_switches > 30) {
    timeSinks.push(`Switched context ${aggr.context_switches} times between windows.`);
  }
  if (timeSinks.length === 0) {
    timeSinks.push('Minor context switches during transitions.');
    timeSinks.push('Mid-day lull around ' + aggr.worst_hour + ':00.');
  }

  return {
    date: aggr.date,
    headline: `Productive Day with ${activeHours}h Active Time`,
    wins: wins.slice(0, 3),
    time_sinks: timeSinks.slice(0, 2),
    one_experiment_for_tomorrow: 'Try starting tomorrow with a 25-minute Pomodoro on your single highest-priority task.',
    pet_message: isCatchup
      ? "Welcome back! Here's your catch-up summary from yesterday. Let's make today even brighter!"
      : "You put in solid effort today! Rest up and recharge for tomorrow.",
    is_catchup: isCatchup,
    aggregates: {
      total_active_ms: aggr.total_active_ms,
      category_times: aggr.category_times,
      top_apps: aggr.top_apps,
      longest_focus_streak_min: aggr.longest_focus_streak_min,
      context_switches: aggr.context_switches,
      goal_progress: aggr.goal_progress,
      best_hour: aggr.best_hour,
      worst_hour: aggr.worst_hour
    }
  };
}
