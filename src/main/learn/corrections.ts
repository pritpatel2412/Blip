import { getDb, onDataWipe } from '../../db/database';
import { getLocalDayBounds, getGoalsSummaryByDate, getTargetsForDate } from '../activity/dayDetail';
import { yearActivityAggregator } from '../activity/aggregator';
import { ActivityCategory, SpeechBubbleContext } from '../../shared/types';
import { getLocalDateString } from '../../shared/date';
import { LEARN_CONFIG } from '../../shared/learn/learnConfig';
import {
  extractDomainFromUrl,
  extractDomainTokensFromTitle,
  normalizeAppKey,
  normalizeMatcher,
  sanitizePlainText
} from '../../shared/learn/normalize';
import {
  ApplyCorrectionRequest,
  ApplyCorrectionResult,
  RecordFeedbackResult,
  UndoCorrectionResult,
  UserRule
} from '../../shared/learn/types';
import strings from '../../strings/blip-learns.en.json';
import { learnStore } from './learnStore';
import { resolveCategoryForUserRule } from './precedence';
import { UserRuleIndex } from './userRuleIndex';

interface TodaySegmentSnapshot {
  id: number;
  category: string;
  label: string;
}

interface UndoEntry {
  expiresAt: number;
  previousRule: UserRule | null;
  insertedRuleId: string | null;
  todaySegmentSnapshots: TodaySegmentSnapshot[];
}

export type CorrectionAppliedHook = (rule: UserRule, nowMs: number) => void;

const BROWSER_SUFFIXES = [
  ' - Google Chrome',
  ' - Microsoft Edge',
  ' - Brave',
  ' - Mozilla Firefox',
  ' - Opera',
  ' - Vivaldi',
  ' - Arc',
  ' — Mozilla Firefox'
];

/**
 * Extracts bounded suggestions (app / domain / short keyword) from a segment without storing titles.
 */
export function buildBubbleContext(
  app: string,
  title: string,
  category: ActivityCategory,
  url?: string
): SpeechBubbleContext {
  const cleanTitle = sanitizePlainText(title);
  const suggestedApp = normalizeAppKey(app) || 'app';
  const suggestedDomain =
    extractDomainFromUrl(url) || extractDomainTokensFromTitle(cleanTitle)[0] || '';

  let kwSource = cleanTitle;
  for (const suffix of BROWSER_SUFFIXES) {
    if (kwSource.endsWith(suffix)) {
      kwSource = kwSource.slice(0, kwSource.length - suffix.length).trim();
      break;
    }
  }
  const suggestedKeyword =
    normalizeMatcher(kwSource || suggestedDomain || suggestedApp, 'keyword') || suggestedApp;

  return {
    app: sanitizePlainText(app).slice(0, 60),
    title: cleanTitle.slice(0, 100),
    category,
    suggestedApp,
    suggestedDomain,
    suggestedKeyword
  };
}

class CorrectionService {
  private undoMap = new Map<string, UndoEntry>();
  private undoCounter = 1;
  private onInvalidateHooks = new Set<() => void>();

  constructor() {
    onDataWipe(() => this.undoMap.clear());
  }

  public onInvalidate(hook: () => void): () => void {
    this.onInvalidateHooks.add(hook);
    return () => this.onInvalidateHooks.delete(hook);
  }

  private notifyInvalidated(): void {
    yearActivityAggregator.invalidateTodayCache();
    for (const h of this.onInvalidateHooks) {
      try {
        h();
      } catch {
        // Ignore UI invalidation listener errors
      }
    }
  }

  private pruneExpiredUndos(nowMs: number): void {
    for (const [token, entry] of this.undoMap.entries()) {
      if (nowMs > entry.expiresAt) {
        this.undoMap.delete(token);
      }
    }
  }

  public applyCorrection(
    input: ApplyCorrectionRequest,
    nowMs: number = Date.now()
  ): ApplyCorrectionResult {
    this.pruneExpiredUndos(nowMs);
    if (!learnStore.isFeatureEnabled('userRules')) {
      return { ok: false, error: strings.masterToggleHint };
    }

    const norm = normalizeMatcher(input.matcher, input.scope);
    if (!norm) {
      return { ok: false, error: strings.rules.emptyMatcher };
    }

    const prevRule =
      learnStore
        .getRulesState()
        .rules.find((r) => r.scope === input.scope && r.matcher === norm) || null;

    const upsert = learnStore.upsertRule(
      { scope: input.scope, matcher: norm, verdict: input.verdict },
      nowMs
    );
    if (!upsert.ok || !upsert.rule) {
      return { ok: false, error: upsert.error || strings.rules.capReached };
    }

    const savedRule = upsert.rule;
    const todaySegmentSnapshots: TodaySegmentSnapshot[] = [];
    let updatedTodayCount = 0;

    if (input.alsoFixToday) {
      const db = getDb();
      const todayDate = getLocalDateString(nowMs);
      const { startOfDay, endOfDay } = getLocalDayBounds(todayDate);

      // Strictly touch ONLY segments belonging to today (start_ts >= today midnight); past days never change.
      const todayRows = db
        .prepare<{ id: number; app: string; title: string; category: string; label: string }>(`
          SELECT id, app, title, category, label
          FROM segments
          WHERE +start_ts >= ? AND +start_ts <= ? AND category != 'idle'
        `)
        .all(startOfDay, endOfDay);

      const singleRuleIndex = new UserRuleIndex([savedRule]);
      const goalsByDate = getGoalsSummaryByDate(db, todayDate, todayDate);
      const targets = getTargetsForDate(goalsByDate.get(todayDate)?.rawGoals || []);
      const defaultOnGoalCategory: ActivityCategory = targets.categories[0] || 'coding';

      const verdictPrefix =
        savedRule.verdict === 'meeting'
          ? 'Meeting'
          : savedRule.verdict === 'on-goal'
          ? 'On-goal'
          : 'Drift';
      const newLabel = `${verdictPrefix}: ${savedRule.matcher}`.slice(0, 80);
      const updateStmt = db.prepare('UPDATE segments SET category = ?, label = ? WHERE id = ?');

      for (const row of todayRows) {
        if (!singleRuleIndex.lookup(row.app, row.title)) continue;
        todaySegmentSnapshots.push({
          id: row.id,
          category: row.category,
          label: row.label || ''
        });
        const nextCategory =
          savedRule.verdict === 'meeting'
            ? 'meeting'
            : savedRule.verdict === 'on-goal'
            ? targets.categories.includes(row.category as ActivityCategory)
              ? (row.category as ActivityCategory)
              : defaultOnGoalCategory
            : resolveCategoryForUserRule(savedRule, row.category as ActivityCategory);
        updateStmt.run(nextCategory, newLabel, row.id);
        updatedTodayCount++;
      }
    }

    const undoToken = `undo_${nowMs.toString(36)}_${(this.undoCounter++).toString(36)}`;
    this.undoMap.set(undoToken, {
      expiresAt: nowMs + LEARN_CONFIG.undoWindowMs,
      previousRule: prevRule ? { ...prevRule } : null,
      insertedRuleId: prevRule ? null : savedRule.id,
      todaySegmentSnapshots
    });

    this.notifyInvalidated();
    return {
      ok: true,
      rule: savedRule,
      undoToken,
      undoExpiresAt: nowMs + LEARN_CONFIG.undoWindowMs,
      updatedTodayCount,
      message: strings.rules.savedReaction
    };
  }

  public undoCorrection(undoToken: string, nowMs: number = Date.now()): UndoCorrectionResult {
    this.pruneExpiredUndos(nowMs);
    const entry = this.undoMap.get(undoToken);
    if (!entry) {
      return { ok: false, error: 'Undo window expired.' };
    }
    this.undoMap.delete(undoToken);

    if (entry.insertedRuleId) {
      learnStore.deleteRule(entry.insertedRuleId);
    } else if (entry.previousRule) {
      learnStore.upsertRule(
        {
          scope: entry.previousRule.scope,
          matcher: entry.previousRule.matcher,
          verdict: entry.previousRule.verdict
        },
        nowMs
      );
    }

    let restoredCount = 0;
    if (entry.todaySegmentSnapshots.length > 0) {
      const db = getDb();
      const restoreStmt = db.prepare('UPDATE segments SET category = ?, label = ? WHERE id = ?');
      for (const snap of entry.todaySegmentSnapshots) {
        restoreStmt.run(snap.category, snap.label, snap.id);
        restoredCount++;
      }
    }

    this.notifyInvalidated();
    return {
      ok: true,
      restoredCount,
      message: strings.rules.undoneReaction
    };
  }

  public recordNudgeFeedback(verdict: 'fair' | 'not-fair'): RecordFeedbackResult {
    const cur = learnStore.getLearnSettings();
    if (!learnStore.isFeatureEnabled('nudgeFeedback')) {
      return { ok: false, counters: { ...cur.nudgeFeedback } };
    }
    const next = {
      fair: cur.nudgeFeedback.fair + (verdict === 'fair' ? 1 : 0),
      notFair: cur.nudgeFeedback.notFair + (verdict === 'not-fair' ? 1 : 0)
    };
    const updated = learnStore.saveLearnSettings({ nudgeFeedback: next });
    return {
      ok: true,
      counters: { ...updated.nudgeFeedback },
      reaction: verdict === 'fair' ? strings.feedback.fairReaction : strings.feedback.notFairReaction
    };
  }
}

export const correctionService = new CorrectionService();
