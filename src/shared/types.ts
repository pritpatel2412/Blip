export type ActivityCategory =
  | 'coding'
  | 'learning'
  | 'writing'
  | 'communication'
  | 'meeting'
  | 'entertainment'
  | 'social'
  | 'browsing-unknown'
  | 'admin'
  | 'idle'
  | 'unknown';

export interface ActivitySegment {
  id?: number;
  start_ts: number;
  end_ts: number;
  app: string;
  title: string;
  category: ActivityCategory;
  label: string;
  ocr_snippet: string;
}

export type PetState =
  | 'idle'
  | 'focused'
  | 'distracted'
  | 'sleepy'
  | 'celebrate'
  | 'alert'
  | 'sleeping'
  | 'thinking';

export interface PetProfile {
  id: string;
  petId: string; // 'cat' | 'dog'
  name: string;
  level: number; // 1, 2, or 3
  mood: number;  // 0 - 100
  xp: number;
}

export interface Goal {
  id?: number;
  date: string; // YYYY-MM-DD
  text: string;
  categories: ActivityCategory[];
  apps?: string[];
  done: boolean;
}

export interface OpenUiTimelineSegment {
  label: string;
  category: string;
  minutes: number;
}

export interface OpenUiCategoryItem {
  category: string;
  minutes: number;
  pct: number;
}

export interface OpenUiGoalItem {
  text: string;
  done: boolean;
}

export interface OpenUiHostBindings {
  $petName: string;
  $petMood: string;
  $dateLabel: string;
  $focusMinutes: number;
  $activeMinutes: number;
  $activeHours: number;
  $focusScore: number;
  $longestStreakMin: number;
  $contextSwitches: number;
  $goalProgress: number;
  $goalsDone: number;
  $goalsTotal: number;
  $bestHourLabel: string;
  $worstHourLabel: string;
  $timelineSegments: OpenUiTimelineSegment[];
  $categoryItems: OpenUiCategoryItem[];
  $goals: OpenUiGoalItem[];
  $meetingMinutes?: number;
  $meetingCount?: number;
}

export interface OpenUiRecapMeta {
  lang: string;
  hostBindings: OpenUiHostBindings;
  sourceHash: string;
  status: 'valid' | 'fallback';
  fallbackReason?: string;
  model?: string;
  regenCountDate?: string;
  regenCount?: number;
  generatedAtTs: number;
}

export interface OpenUiStreamEvent {
  requestId: string;
  date: string;
  delta?: string;
  lang?: string;
  hostBindings?: OpenUiHostBindings;
  done?: boolean;
  status?: 'valid' | 'fallback';
  fallbackReason?: string;
  summary?: DailySummaryData;
}

export interface DailySummaryData {
  date: string;
  headline: string;
  wins: string[];
  time_sinks: string[];
  one_experiment_for_tomorrow: string;
  pet_message: string;
  is_catchup?: boolean;
  openui?: OpenUiRecapMeta;
  aggregates?: {
    total_active_ms: number;
    category_times: Record<string, number>;
    top_apps: Array<{ app: string; duration_ms: number; category?: ActivityCategory }>;
    longest_focus_streak_min: number;
    context_switches: number;
    goal_progress: number; // 0 - 100
    best_hour: number;
    worst_hour: number;
  };
}

export interface WeeklyReviewData {
  this_week: {
    total_active_hours: number;
    avg_focus_score: number;
    top_category: string;
  };
  last_week: {
    total_active_hours: number;
    avg_focus_score: number;
    top_category: string;
  };
  insights: string[];
}

export type LLMProviderName = 'groq' | 'gemini' | 'null';

export interface AppSettings {
  captureIntervalSec: number;     // default: 5
  idleThresholdSec: number;        // default: 60
  ocrMinIntervalSec: number;       // default: 30
  driftThresholdMin: number;       // default: 10
  nudgeMinIntervalMin: number;     // default: 20
  maxNudgesPerDay: number;         // default: 6
  summaryTime: string;             // default "22:00"
  blocklist: string[];             // apps / titles
  titlesOnlyMode: boolean;         // default false: don't send OCR snippet
  classifyModel: string;           // default "llama-3.1-8b-instant"
  summaryModel: string;            // default "llama-3.3-70b-versatile"
  provider: LLMProviderName;       // primary provider (legacy compat)
  providerOrder: LLMProviderName[]; // ordered fallback chain
  dailyRequestLimit: number;       // local soft limit, default 1000
  hasConsented: boolean;           // first-run privacy consent
  petId: string;                   // default "cat"
  petName: string;                 // default "Mochi"
  pauseHotkey: string;             // default "Ctrl+Alt+P"
  launchAtLogin: boolean;          // default false
  autoCheckUpdates?: boolean;      // default true (opt-out in Onboarding/Settings)
  callAwareness?: boolean;         // default true: local mic/cam status -> meeting neutrality & no nudges
  batteryAware?: boolean;          // default true: slow capture/OCR intervals when on battery power
  language: string;                // default "en"
  overlayPosition?: { x: number; y: number };
  yearInBlips?: {
    enabled: boolean;
    streakThresholdMin: number;
    shownStreakMilestones: number[];
  };
}

export interface RedactionResult {
  redactedText: string;
  count: number;
}

export interface LastPayloadInspection {
  timestamp: number;
  type: 'classify' | 'summary' | 'nudge';
  provider: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  responseSnippet?: string;
}

export interface HourlyFocusPoint {
  hour: number;
  focusScore: number;
  activeMinutes: number;
  switchCount: number;
}

export interface CategoryBreakdownItem {
  category: ActivityCategory;
  durationMs: number;
  percentage: number;
}

export interface DailyUsageStat {
  date: string;
  provider: string;
  request_count: number;
  token_count: number;
}

export interface ActivitySummarySnapshot {
  app: string;
  category: ActivityCategory;
  label: string;
}

export interface SpeechBubbleContext {
  app: string;
  title: string;
  category: ActivityCategory;
  suggestedApp: string;
  suggestedDomain: string;
  suggestedKeyword: string;
}

export interface SpeechBubblePayload {
  text: string;
  durationMs: number;
  kind?: 'info' | 'nudge' | 'teach';
  context?: SpeechBubbleContext;
  promptId?: string;
}

export interface PetStatePayload {
  state: PetState;
  profile: PetProfile;
  speechBubble?: SpeechBubblePayload;
  currentActivity?: ActivitySummarySnapshot;
}

export interface FocusSessionInfo {
  isActive: boolean;
  startTime: number;
  durationMinutes: number;
  goalText?: string;
}

export interface TimelineResponse {
  date: string;
  segments: ActivitySegment[];
  focusScore: number;
  activeMinutes: number;
  switchCount: number;
  hourlyFocus: HourlyFocusPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
}

export interface KeyTestResult {
  success: boolean;
  message: string;
  models?: string[];
}

export interface AppInfo {
  name: string;
  version: string;
  tagline: string;
}

export type UpdateState =
  | 'idle'
  | 'disabled'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error';

export interface UpdateStatus {
  state: UpdateState;
  currentVersion: string;
  availableVersion?: string;
  progressPercent?: number;
  lastCheckedAt?: number;
  message?: string;
}

export interface DemoModeState {
  active: boolean;
  reason?: string;
}

export interface DiagnosticReport {
  generatedAt: string;
  ownerEmail: string;
  appVersion: string;
  platform: string;
  arch: string;
  electronVersion: string;
  nodeVersion: string;
  uptimeSec: number;
  logPath: string;
  redactionCount: number;
  redactedLogTail: string;
}
