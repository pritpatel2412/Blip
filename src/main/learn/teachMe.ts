import { ActivityCategory, SpeechBubbleContext } from '../../shared/types';
import type { ClassificationResult } from '../../classify/classifier';
import { LEARN_CONFIG } from '../../shared/learn/learnConfig';
import { normalizeMatcher } from '../../shared/learn/normalize';
import { LearnSettingsPatch, LearnSettingsState, TeachMeSnoozeEntry, UserRule, UserRuleScope } from '../../shared/learn/types';
import strings from '../../strings/blip-learns.en.json';
import { onDataWipe } from '../../db/database';
import { buildBubbleContext } from './corrections';
import { resetOcrDenylistCache } from './ocrDenylist';
import { learnStore } from './learnStore';

const IGNORED_SYSTEM_APPS = new Set([
  'system',
  'explorer',
  'lockapp',
  'logonui',
  'consent',
  'blip',
  'searchhost',
  'shellexperiencehost',
  'applicationframehost',
  'dwm'
]);

export interface TeachMeTickInput {
  nowMs: number;
  dateStr: string;
  app: string;
  title: string;
  url?: string;
  classificationSource: ClassificationResult['source'];
  category: ActivityCategory;
  deltaSec: number;
  isSuppressed: boolean;
}

export interface TeachMePromptCandidate {
  promptId: string;
  scope: UserRuleScope;
  matcher: string;
  question: string;
  context: SpeechBubbleContext;
}

export interface TeachMeStoreAdapter {
  getLearnSettings: () => LearnSettingsState;
  saveLearnSettings: (patch: LearnSettingsPatch) => LearnSettingsState;
  lookupRule: (app: string, title: string, url?: string) => UserRule | null;
}

const defaultAdapter: TeachMeStoreAdapter = {
  getLearnSettings: () => learnStore.getLearnSettings(),
  saveLearnSettings: (patch) => learnStore.saveLearnSettings(patch),
  lookupRule: (app, title, url) => learnStore.lookupRule(app, title, url)
};

/**
 * Deterministic daily unknown-activity prompt scheduler:
 * asks at most 3x/day with >= 90m cooldown once an unruled fallback matcher
 * accumulates >= 300s today and user is not away/fullscreen/in-call/snoozed.
 */
export class TeachMeScheduler {
  private readonly store: TeachMeStoreAdapter;
  private trackedDate = '';
  private dailyMatcherSec = new Map<string, number>();
  private promptCounter = 1;

  constructor(store: TeachMeStoreAdapter = defaultAdapter) {
    this.store = store;
  }

  public resetInMemory(): void {
    this.trackedDate = '';
    this.dailyMatcherSec.clear();
  }

  public getCumulativeSeconds(scope: UserRuleScope, matcher: string): number {
    return this.dailyMatcherSec.get(`${scope}:${matcher}`) || 0;
  }

  public snoozeMatcher(scope: UserRuleScope, rawMatcher: string, nowMs: number = Date.now()): boolean {
    const matcher = normalizeMatcher(rawMatcher, scope);
    if (!matcher) return false;

    const learn = this.store.getLearnSettings();
    const untilTs = nowMs + LEARN_CONFIG.teachMeSkipSnoozeDays * 86_400_000;
    const activeSnoozes = (learn.teachMe.snoozed || []).filter(
      (entry) => entry.untilTs > nowMs && !(entry.scope === scope && entry.matcher === matcher)
    );
    activeSnoozes.push({ scope, matcher, untilTs });
    const capped: TeachMeSnoozeEntry[] = activeSnoozes.slice(-LEARN_CONFIG.teachMeMaxSnoozedEntries);

    this.store.saveLearnSettings({
      teachMe: {
        ...learn.teachMe,
        snoozed: capped
      }
    });
    return true;
  }

  public recordAndMaybePrompt(input: TeachMeTickInput): TeachMePromptCandidate | null {
    const learn = this.store.getLearnSettings();
    if (!learn.masterEnabled || !learn.toggles.teachMe) {
      return null;
    }

    if (input.dateStr !== this.trackedDate) {
      this.trackedDate = input.dateStr;
      this.dailyMatcherSec.clear();
    }

    if (input.category === 'idle' || !input.app || input.isSuppressed) {
      return null;
    }

    // Only track matchers with NO user rule, rules.json rule, or classification cache hit
    if (input.classificationSource !== 'fallback') {
      return null;
    }
    if (this.store.lookupRule(input.app, input.title, input.url)) {
      return null;
    }

    const suggestions = buildBubbleContext(input.app, input.title, input.category, input.url);
    const scope: UserRuleScope = suggestions.suggestedDomain ? 'domain' : 'app';
    const matcher = suggestions.suggestedDomain || suggestions.suggestedApp;
    if (!matcher || IGNORED_SYSTEM_APPS.has(matcher)) {
      return null;
    }

    const key = `${scope}:${matcher}`;
    const totalSec = (this.dailyMatcherSec.get(key) || 0) + Math.max(0, input.deltaSec);
    this.dailyMatcherSec.set(key, totalSec);

    if (totalSec < LEARN_CONFIG.teachMeMinCumulativeSec) {
      return null;
    }

    const teachState = learn.teachMe;
    const activeSnoozed = (teachState.snoozed || []).filter((s) => s.untilTs > input.nowMs);
    if (activeSnoozed.some((s) => s.scope === scope && s.matcher === matcher)) {
      return null;
    }

    const asksToday = teachState.asksTodayDate === input.dateStr ? teachState.asksTodayCount : 0;
    if (asksToday >= LEARN_CONFIG.teachMeMaxAsksPerDay) {
      return null;
    }

    if (
      teachState.lastAskAt !== null &&
      input.nowMs - teachState.lastAskAt < LEARN_CONFIG.teachMeMinIntervalMin * 60_000
    ) {
      return null;
    }

    // Persist quota consumption and pruned snoozes immediately so back-to-back ticks cannot double-ask
    this.store.saveLearnSettings({
      teachMe: {
        asksTodayDate: input.dateStr,
        asksTodayCount: asksToday + 1,
        lastAskAt: input.nowMs,
        snoozed: activeSnoozed
      }
    });

    return {
      promptId: `tm_${input.nowMs.toString(36)}_${this.promptCounter++}`,
      scope,
      matcher,
      question: strings.teachMe.questionTemplate.replace('{matcher}', matcher),
      context: {
        app: input.app,
        title: input.title,
        category: input.category,
        suggestedApp: suggestions.suggestedApp,
        suggestedDomain: suggestions.suggestedDomain,
        suggestedKeyword: suggestions.suggestedKeyword
      }
    };
  }
}

export const teachMeScheduler = new TeachMeScheduler();

onDataWipe(() => {
  teachMeScheduler.resetInMemory();
  resetOcrDenylistCache();
});
