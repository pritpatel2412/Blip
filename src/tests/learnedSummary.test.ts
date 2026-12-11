import test, { describe } from 'node:test';
import assert from 'node:assert';
import { computeLearnedSummary } from '../shared/learn/learnedSummary';
import { UserRule } from '../shared/learn/types';

describe('Phase 5 — What Blip Learned Summary Projection', () => {
  test('returns honest empty states when 0 rules and 0 feedback ratings exist', () => {
    const empty = computeLearnedSummary([], { nudgeFeedback: { fair: 0, notFair: 0 } });
    assert.strictEqual(empty.correctionsMade, 0);
    assert.deepStrictEqual(empty.topRules, []);
    assert.strictEqual(empty.totalFeedback, 0);
    assert.strictEqual(empty.fairPercent, null);
  });

  test('ranks top 3 rules by hit count and computes exact fair percentage with allowlisted fields only', () => {
    const rules: UserRule[] = [
      { id: '1', scope: 'app', matcher: 'slack', verdict: 'drift', createdAt: 10, hits: 4, lastHitAt: 100 },
      { id: '2', scope: 'domain', matcher: 'youtube.com', verdict: 'on-goal', createdAt: 20, hits: 18, lastHitAt: 200 },
      { id: '3', scope: 'keyword', matcher: 'rfc-notes', verdict: 'on-goal', createdAt: 30, hits: 12, lastHitAt: 300 },
      { id: '4', scope: 'app', matcher: 'discord', verdict: 'drift', createdAt: 40, hits: 9, lastHitAt: 400 }
    ];

    const summary = computeLearnedSummary(rules, { nudgeFeedback: { fair: 3, notFair: 1 } });
    assert.strictEqual(summary.correctionsMade, 4);
    assert.strictEqual(summary.topRules.length, 3);
    assert.deepStrictEqual(
      summary.topRules.map((r) => ({ matcher: r.matcher, verdict: r.verdict, hits: r.hits })),
      [
        { matcher: 'youtube.com', verdict: 'on-goal', hits: 18 },
        { matcher: 'rfc-notes', verdict: 'on-goal', hits: 12 },
        { matcher: 'discord', verdict: 'drift', hits: 9 }
      ]
    );
    assert.strictEqual(summary.fairCount, 3);
    assert.strictEqual(summary.notFairCount, 1);
    assert.strictEqual(summary.totalFeedback, 4);
    assert.strictEqual(summary.fairPercent, 75);

    const serialized = JSON.stringify(summary);
    assert.ok(!serialized.includes('lastHitAt') && !serialized.includes('ocr_snippet'));
  });
});
