import type { DayAggregates } from '../../summary/summaryAggregator';
import type {
  Goal,
  OpenUiCategoryItem,
  OpenUiHostBindings,
  OpenUiTimelineSegment
} from '../types';

const PRODUCTIVE_CATEGORIES = new Set(['coding', 'learning', 'writing']);

function formatHourHH00(hour: number): string {
  const safe = Number.isFinite(hour) ? Math.max(0, Math.min(23, Math.floor(hour))) : 10;
  return `${String(safe).padStart(2, '0')}:00`;
}

export interface HostBindingsInput {
  aggr: DayAggregates;
  focusScore: number;
  goals: Array<Pick<Goal, 'text' | 'done'>>;
  petName: string;
  petMoodLabel: string;
}

/**
 * Derives deterministic host $variables strictly from real SQLite aggregates.
 */
export function buildOpenUiHostBindings(input: HostBindingsInput): OpenUiHostBindings {
  const { aggr, focusScore, goals, petName, petMoodLabel } = input;
  const activeMinutes = Math.max(0, Math.round(aggr.total_active_ms / 60000));
  const activeHours = Number((aggr.total_active_ms / 3600000).toFixed(1));

  let focusMs = 0;
  const categoryItems: OpenUiCategoryItem[] = [];
  for (const [category, rawMs] of Object.entries(aggr.category_times || {})) {
    if (category === 'idle') continue;
    const ms = Number(rawMs) || 0;
    if (PRODUCTIVE_CATEGORIES.has(category)) {
      focusMs += ms;
    }
    const minutes = Math.round(ms / 60000);
    if (minutes > 0) {
      const pct =
        aggr.total_active_ms > 0 ? Math.min(100, Math.round((ms / aggr.total_active_ms) * 100)) : 0;
      categoryItems.push({ category, minutes, pct });
    }
  }
  categoryItems.sort((a, b) => b.minutes - a.minutes);

  const topCat = categoryItems[0]?.category || 'coding';
  const timelineSegments: OpenUiTimelineSegment[] = (aggr.top_apps || [])
    .slice(0, 8)
    .map((appEntry) => ({
      label: String(appEntry.app || 'App').slice(0, 40),
      category: appEntry.category || topCat,
      minutes: Math.max(1, Math.round((appEntry.duration_ms || 0) / 60000))
    }));

  const safeGoals = (goals || []).slice(0, 12).map((g) => ({
    text: String(g.text || '').trim().slice(0, 160),
    done: Boolean(g.done)
  }));
  const goalsDone = safeGoals.filter((g) => g.done).length;
  const goalsTotal = safeGoals.length;
  const meetingMinutes = Math.max(0, Math.round((aggr.category_times?.meeting || 0) / 60000));
  const meetingCount = Math.max(0, Math.round(aggr.meeting_count || (meetingMinutes > 0 ? 1 : 0)));

  return {
    $petName: String(petName || 'Mochi').slice(0, 32),
    $petMood: String(petMoodLabel || 'Steady').slice(0, 32),
    $dateLabel: aggr.date,
    $focusMinutes: Math.max(0, Math.round(focusMs / 60000)),
    $activeMinutes: activeMinutes,
    $activeHours: activeHours,
    $focusScore: Math.max(0, Math.min(100, Math.round(focusScore))),
    $longestStreakMin: Math.max(0, Math.round(aggr.longest_focus_streak_min || 0)),
    $contextSwitches: Math.max(0, Math.round(aggr.context_switches || 0)),
    $goalProgress: Math.max(0, Math.min(100, Math.round(aggr.goal_progress ?? 100))),
    $goalsDone: goalsDone,
    $goalsTotal: goalsTotal,
    $bestHourLabel: formatHourHH00(aggr.best_hour),
    $worstHourLabel: formatHourHH00(aggr.worst_hour),
    $timelineSegments: timelineSegments,
    $categoryItems: categoryItems.slice(0, 8),
    $goals: safeGoals,
    $meetingMinutes: meetingMinutes,
    $meetingCount: meetingCount
  };
}

function fnv1aHex(str: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Pure-TS deterministic 64-bit fingerprint over summary metrics so reopening past days
 * or validating cached OpenUI recaps needs zero Node builtins or LLM calls.
 */
export function computeOpenUiSourceHash(bindings: OpenUiHostBindings): string {
  const payload = JSON.stringify({
    date: bindings.$dateLabel,
    focusScore: bindings.$focusScore,
    focusMinutes: bindings.$focusMinutes,
    activeMinutes: bindings.$activeMinutes,
    longestStreakMin: bindings.$longestStreakMin,
    contextSwitches: bindings.$contextSwitches,
    goalsDone: bindings.$goalsDone,
    goalsTotal: bindings.$goalsTotal,
    categoryItems: bindings.$categoryItems,
    timelineSegments: bindings.$timelineSegments
  });
  return `${fnv1aHex(payload, 0x811c9dc5)}${fnv1aHex(payload, 0x9e3779b1)}`;
}
