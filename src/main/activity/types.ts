export type ActivityHeatmapMetric = 'focus_minutes' | 'goals_done';

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface YearInBlipsSettings {
  enabled: boolean;
  streakThresholdMin: number;
  shownStreakMilestones: number[];
}

export interface ActivityDaySummary {
  date: string; // YYYY-MM-DD local calendar day
  focusMinutes: number;
  totalActiveMinutes: number;
  goalsPlanned: number;
  goalsDone: number;
  segmentCount: number;
  hasSummary: boolean;
  isNoData: boolean; // true only when >= firstRecordedDate && <= today && segmentCount === 0 && !hasSummary
  isToday: boolean;
  isFuture: boolean;
  isBeforeFirstDay: boolean;
  level: HeatmapLevel;
  levelName: string;
  weekdayIndex: number; // 0 = Monday .. 6 = Sunday
}

export interface ActivityStats {
  currentStreak: number;
  longestStreak: number;
  bestDayDate: string | null;
  bestDayMinutes: number;
  totalFocusHours: number;
  totalFocusMinutes: number;
  bestWeekday: string | null;
  busiestHour: number | null;
  activeDaysCount: number;
  usedFixedThresholds: boolean;
}

export interface YearInBlipsPalette {
  canvas: string;
  card: string;
  text: string;
  muted: string;
  accent: string;
  levels: [string, string, string, string, string];
  emptyBorder: string;
}

export interface ActivityHeatmapResponse {
  metric: ActivityHeatmapMetric;
  todayDate: string;
  firstRecordedDate: string | null;
  rangeStartDate: string;
  rangeEndDate: string;
  streakThresholdMin: number;
  days: ActivityDaySummary[];
  stats: ActivityStats;
  pet: {
    petId: string;
    name: string;
    pose: 'idle' | 'celebrate';
    message: string;
    milestoneReached: 7 | 14 | 30 | null;
  };
  palette: YearInBlipsPalette;
  hasAnyData: boolean;
}

export interface HourlyFocusBar {
  hour: number;
  focusMinutes: number;
}

export interface ActivityDayDetail {
  date: string;
  focusMinutes: number;
  totalActiveMinutes: number;
  focusScore: number;
  goalsPlanned: number;
  goalsDone: number;
  isNoData: boolean;
  hourlyFocusMinutes: HourlyFocusBar[];
  nightlyRecap: {
    headline: string;
    wins: string[];
    petMessage: string;
  } | null;
}

/** Strict allowlist for share card rendering — zero window titles, URLs, app names, OCR, or goal text. */
export interface AllowlistedShareCardInput {
  petId: string;
  petName: string;
  petPose: 'idle' | 'celebrate';
  rangeLabel: string;
  totalFocusHours: number;
  currentStreak: number;
  longestStreak: number;
  days: Array<{
    date: string;
    level: HeatmapLevel;
    isNoData: boolean;
    isBeforeFirstDay: boolean;
    isFuture: boolean;
  }>;
}

export interface ShareCardSaveResult {
  saved: boolean;
  filePath?: string;
  canceled?: boolean;
}

export type YearInBlipsIpcRequest =
  | { action: 'summary'; metric?: ActivityHeatmapMetric; localToday?: string }
  | { action: 'dayDetail'; dateStr: string }
  | { action: 'dismissMilestone'; milestone: 7 | 14 | 30 }
  | { action: 'saveShareImage'; metric?: ActivityHeatmapMetric; localToday?: string };
