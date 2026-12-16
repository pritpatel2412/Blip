export const USER_RULES_VERSION = 1;
export const LEARN_SETTINGS_VERSION = 1;
export const USER_RULES_CAP = 300;
export const MATCHER_MAX_LEN = 60;

export type UserRuleScope = 'app' | 'domain' | 'keyword';
export type UserRuleVerdict = 'on-goal' | 'drift' | 'meeting';

export interface UserRule {
  id: string;
  scope: UserRuleScope;
  matcher: string;
  verdict: UserRuleVerdict;
  createdAt: number;
  hits: number;
  lastHitAt: number | null;
}

export interface UserRulesStoreState {
  version: number;
  cacheVersion: number;
  rules: UserRule[];
}

export interface LearnToggles {
  userRules: boolean;
  nudgeFeedback: boolean;
  idleGuard: boolean;
  smoothing: boolean;
  teachMe: boolean;
  ocrDenylist: boolean;
}

export interface NudgeFeedbackCounters {
  fair: number;
  notFair: number;
}

export interface TeachMeSnoozeEntry {
  matcher: string;
  scope: UserRuleScope;
  untilTs: number;
}

export interface TeachMeState {
  asksTodayDate: string;
  asksTodayCount: number;
  lastAskAt: number | null;
  snoozed: TeachMeSnoozeEntry[];
}

export interface OcrDenylistConfig {
  customApps: string[];
  disabledDefaults: string[];
}

export interface LearnSettingsState {
  version: number;
  masterEnabled: boolean;
  toggles: LearnToggles;
  idleThresholdSec: number;
  nudgeFeedback: NudgeFeedbackCounters;
  teachMe: TeachMeState;
  ocrDenylist: OcrDenylistConfig;
}

export interface UpsertUserRuleInput {
  scope: UserRuleScope;
  matcher: string;
  verdict: UserRuleVerdict;
}

export interface UpsertUserRuleResult {
  ok: boolean;
  rule?: UserRule;
  replaced?: boolean;
  error?: string;
}

export interface ApplyCorrectionRequest {
  scope: UserRuleScope;
  matcher: string;
  verdict: UserRuleVerdict;
  alsoFixToday?: boolean;
}

export interface ApplyCorrectionResult {
  ok: boolean;
  error?: string;
  rule?: UserRule;
  undoToken?: string;
  undoExpiresAt?: number;
  updatedTodayCount?: number;
  message?: string;
}

export interface UndoCorrectionResult {
  ok: boolean;
  error?: string;
  restoredCount?: number;
  message?: string;
}

export interface UpdateRuleRequest {
  id: string;
  verdict: UserRuleVerdict;
}

export interface RecordFeedbackRequest {
  verdict: 'fair' | 'not-fair';
}

export interface RecordFeedbackResult {
  ok: boolean;
  counters: NudgeFeedbackCounters;
  reaction?: string;
}

export interface LearnSettingsPatch {
  version?: number;
  masterEnabled?: boolean;
  toggles?: Partial<LearnToggles>;
  idleThresholdSec?: number;
  nudgeFeedback?: Partial<NudgeFeedbackCounters>;
  teachMe?: Partial<TeachMeState>;
  ocrDenylist?: Partial<OcrDenylistConfig>;
}

export type GoalTemplateId = 'coding' | 'writing' | 'studying' | 'design';
