import { test, describe } from 'node:test';
import assert from 'node:assert';
import { Classifier } from '../classify/classifier';

describe('Classifier Rules, Validation & Cache Keys', () => {
  const classifier = new Classifier();

  test('classifies coding apps, URLs, and tools by rule', () => {
    const res1 = classifier.classifyByRule('Code', 'index.ts - pet-desktop');
    assert.ok(res1);
    assert.strictEqual(res1.category, 'coding');

    const res2 = classifier.classifyByRule('chrome', 'Pull Request #42', 'https://github.com/org/repo/pull/42');
    assert.ok(res2);
    assert.strictEqual(res2.category, 'coding');
  });

  test('classifies communication, writing, entertainment, and social tools', () => {
    assert.strictEqual(classifier.classifyByRule('Slack', 'General Channel')?.category, 'communication');
    assert.strictEqual(classifier.classifyByRule('winword', 'Q4 Proposal.docx')?.category, 'writing');
    assert.strictEqual(classifier.classifyByRule('Spotify', 'Daily Mix 1')?.category, 'entertainment');
    assert.strictEqual(classifier.classifyByRule('chrome', 'Reddit - Dive into anything')?.category, 'social');
  });

  test('normalizes cache keys consistently', () => {
    const key1 = classifier.normalizeCacheKey('Code.exe', 'C:\\Users\\dev\\pet\\main.ts');
    const key2 = classifier.normalizeCacheKey('code', 'main.ts');
    assert.strictEqual(key1, key2);
  });

  test('validates strict LLM JSON batch output and rejects malformed entries', () => {
    const valid = Classifier.validateBatchResponse({
      items: [
        { id: 1, category: 'coding', activity_label: 'Editing TypeScript', confidence: 0.9 },
        { id: 2, category: 'invalid-cat', activity_label: 'Nope', confidence: 0.5 }
      ]
    });
    assert.ok(valid);
    assert.strictEqual(valid.length, 1);
    assert.strictEqual(valid[0].id, 1);

    assert.strictEqual(Classifier.validateBatchResponse({ bad: 'shape' }), null);
    assert.strictEqual(Classifier.validateBatchResponse(null), null);
  });
});
