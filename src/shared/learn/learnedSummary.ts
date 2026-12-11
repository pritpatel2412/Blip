import { LearnSettingsState, UserRule, UserRuleScope, UserRuleVerdict } from './types';

export interface LearnedSummaryRuleItem {
  id: string;
  scope: UserRuleScope;
  matcher: string;
  verdict: UserRuleVerdict;
  hits: number;
}

export interface LearnedSummaryData {
  correctionsMade: number;
  topRules: LearnedSummaryRuleItem[];
  fairCount: number;
  notFairCount: number;
  totalFeedback: number;
  fairPercent: number | null;
}

/**
 * Pure allowlisted summary projection for "What Blip learned".
 * Never includes raw window titles, OCR snippets, or goal prose.
 */
export function computeLearnedSummary(
  rules: readonly UserRule[],
  settings: Pick<LearnSettingsState, 'nudgeFeedback'>
): LearnedSummaryData {
  const safeRules = Array.isArray(rules) ? rules : [];
  const topRules = [...safeRules]
    .sort((a, b) => {
      if (b.hits !== a.hits) return b.hits - a.hits;
      if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt;
      return a.matcher.localeCompare(b.matcher);
    })
    .slice(0, 3)
    .map((r) => ({
      id: r.id,
      scope: r.scope,
      matcher: r.matcher,
      verdict: r.verdict,
      hits: Math.max(0, Math.round(r.hits || 0))
    }));

  const fairCount = Math.max(0, Math.round(settings?.nudgeFeedback?.fair || 0));
  const notFairCount = Math.max(0, Math.round(settings?.nudgeFeedback?.notFair || 0));
  const totalFeedback = fairCount + notFairCount;
  const fairPercent = totalFeedback > 0 ? Math.round((fairCount / totalFeedback) * 100) : null;

  return {
    correctionsMade: safeRules.length,
    topRules,
    fairCount,
    notFairCount,
    totalFeedback,
    fairPercent
  };
}
