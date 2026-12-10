import { LearnSettingsState, LEARN_SETTINGS_VERSION } from './types';

/**
 * Centralized tunable thresholds for "Blip learns you" features (no magic numbers in logic).
 */
export const LEARN_CONFIG = {
  // Phase 1: Rule store & hit batching
  userRulesCap: 300,
  matcherMaxLen: 60,
  hitsFlushIntervalMs: 30_000,

  // Phase 2: Quick-correction undo toast window
  undoWindowMs: 10_000,

  // Phase 3: Idle guard & welcome-back grace
  defaultIdleFreezeSec: 180,
  welcomeBackAwaySec: 600,
  welcomeBackGraceSec: 60,

  // Phase 3: Live smoothing & hysteresis
  smoothingWindowSec: 105,
  smoothingEnterDriftRatio: 0.7,
  smoothingSupportAppGraceSec: 30,
  smoothingRecoverOnGoalSec: 40,
  smoothingRecoverRatio: 0.75,
  smoothingNudgeCooldownMin: 20,
  unknownDriftWeight: 0.65,
  defaultTickSec: 5,

  // Phase 4: Teach-me prompt bounds
  teachMeMinCumulativeSec: 300,
  teachMeMaxAsksPerDay: 3,
  teachMeMinIntervalMin: 90,
  teachMeSkipSnoozeDays: 7,
  teachMeMaxSnoozedEntries: 150
} as const;

export function createDefaultLearnSettings(): LearnSettingsState {
  return {
    version: LEARN_SETTINGS_VERSION,
    masterEnabled: true,
    toggles: {
      userRules: true,
      nudgeFeedback: true,
      idleGuard: true,
      smoothing: true,
      teachMe: true,
      ocrDenylist: true
    },
    idleThresholdSec: LEARN_CONFIG.defaultIdleFreezeSec,
    nudgeFeedback: {
      fair: 0,
      notFair: 0
    },
    teachMe: {
      asksTodayDate: '',
      asksTodayCount: 0,
      lastAskAt: null,
      snoozed: []
    },
    ocrDenylist: {
      customApps: [],
      disabledDefaults: []
    }
  };
}
