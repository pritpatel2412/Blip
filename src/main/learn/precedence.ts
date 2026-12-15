import { ActivityCategory } from '../../shared/types';
import { UserRule } from '../../shared/learn/types';
import { learnStore } from './learnStore';

export type PrecedenceSource = 'user-rule' | 'rule' | 'cache' | 'llm' | 'fallback';

export interface PrecedenceClassification {
  category: ActivityCategory;
  label: string;
  confidence: number;
  source: PrecedenceSource;
  userVerdict?: 'on-goal' | 'drift' | 'meeting';
  userRuleId?: string;
}

/**
 * Precedence order (highest first):
 *   1. User rule (`settings.userRules`, O(1)/O(k) indexed)
 *   2. Built-in / custom `rules.json`
 *   3. Normalized `classification_cache`
 *   4. LLM batch enrichment or `'browsing-unknown'` fallback
 */
export const CLASSIFICATION_PRECEDENCE: readonly PrecedenceSource[] = [
  'user-rule',
  'rule',
  'cache',
  'llm',
  'fallback'
] as const;

const DISTRACTION_CATEGORIES = new Set<ActivityCategory>([
  'entertainment',
  'social',
  'browsing-unknown',
  'unknown'
]);

const PRODUCTIVE_CATEGORIES = new Set<ActivityCategory>(['coding', 'writing', 'learning']);

/**
 * Derives an ActivityCategory compatible with Blip's segment storage & UI badges
 * for a matched user rule without altering existing rules.json / cache layers.
 */
export function resolveCategoryForUserRule(
  rule: UserRule,
  baseRuleCategory?: ActivityCategory | null
): ActivityCategory {
  if (rule.verdict === 'meeting') {
    return 'meeting';
  }
  if (rule.verdict === 'on-goal') {
    if (baseRuleCategory && PRODUCTIVE_CATEGORIES.has(baseRuleCategory)) {
      return baseRuleCategory;
    }
    return rule.scope === 'domain' ? 'learning' : 'coding';
  }

  // verdict === 'drift'
  if (baseRuleCategory && DISTRACTION_CATEGORIES.has(baseRuleCategory)) {
    return baseRuleCategory;
  }
  return 'entertainment';
}

/**
 * Layer 1 classifier check: resolves user rule first when Learn feature is enabled
 * and buffers hit statistics in memory.
 */
export function resolveUserRuleOverride(
  app: string,
  title: string,
  url: string | undefined,
  baseRuleCategory: ActivityCategory | null,
  nowMs: number = Date.now(),
  recordHit: boolean = true
): PrecedenceClassification | null {
  const matched = learnStore.lookupRule(app, title, url);
  if (!matched) return null;

  if (recordHit) {
    learnStore.recordRuleHit(matched.id, nowMs);
  }

  const category = resolveCategoryForUserRule(matched, baseRuleCategory);
  const verdictPrefix =
    matched.verdict === 'meeting' ? 'Meeting' : matched.verdict === 'on-goal' ? 'On-goal' : 'Drift';
  return {
    category,
    label: `${verdictPrefix}: ${matched.matcher}`,
    confidence: 1,
    source: 'user-rule',
    userVerdict: matched.verdict,
    userRuleId: matched.id
  };
}
