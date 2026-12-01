import { test, describe } from 'node:test';
import assert from 'node:assert';
import { GroqProvider } from '../main/llm/groq';
import { NullProvider } from '../main/llm/null';
import { LLMManager } from '../main/llm';
import { LLMProvider } from '../main/llm/provider';

describe('LLM Groq Provider, 429 Backoff & Fallback Chain', () => {
  test('picks fallback Llama model if preferred is unavailable', () => {
    const available = [
      'meta-llama/llama-prompt-guard-2-22m',
      'whisper-large-v3',
      'groq/compound',
      'playai-tts',
      'gemma-7b-it',
      'llama-3.1-8b-instant',
      'llama-3.3-70b-versatile'
    ];

    assert.strictEqual(GroqProvider.pickFallbackLlamaModel('llama-3.1-8b-instant', available), 'llama-3.1-8b-instant');
    assert.strictEqual(GroqProvider.pickFallbackLlamaModel('missing-model', available, false), 'llama-3.1-8b-instant');
    assert.strictEqual(GroqProvider.pickFallbackLlamaModel('missing-model', available, true), 'llama-3.3-70b-versatile');
    assert.strictEqual(
      GroqProvider.pickFallbackLlamaModel('meta-llama/llama-prompt-guard-2-22m', available, true),
      'llama-3.3-70b-versatile'
    );
  });

  test('falls back to plain prompt JSON when model rejects response_format with HTTP 400', async () => {
    const bodiesSeen: any[] = [];

    const mockFetch: typeof fetch = async (_url, init) => {
      const parsed = JSON.parse(String(init?.body || '{}'));
      bodiesSeen.push(parsed);

      if (parsed.response_format) {
        return new Response(
          JSON.stringify({
            error: {
              message: 'This model does not support JSON output',
              type: 'invalid_request_error',
              param: 'response_format'
            }
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Sure!\n```json\n{"nudge": "Back to code!"}\n```' } }],
          usage: { total_tokens: 28 }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const provider = new GroqProvider({
      apiKey: 'test_key',
      defaultClassifyModel: 'custom/no-json-mode-model',
      fetchFn: mockFetch
    });

    const first = await provider.chatJSON([{ role: 'user', content: 'test' }]);
    assert.deepStrictEqual(first, { nudge: 'Back to code!' });
    assert.strictEqual(bodiesSeen.length, 2);
    assert.ok(bodiesSeen[0].response_format);
    assert.strictEqual(bodiesSeen[1].response_format, undefined);

    // Subsequent call remembers this model does not support response_format
    const second = await provider.chatJSON([{ role: 'user', content: 'test2' }]);
    assert.deepStrictEqual(second, { nudge: 'Back to code!' });
    assert.strictEqual(bodiesSeen.length, 3);
    assert.strictEqual(bodiesSeen[2].response_format, undefined);
  });

  test('handles HTTP 429 rate limit honoring Retry-After header', async () => {
    let callCount = 0;
    const sleepCalls: number[] = [];

    const mockFetch: typeof fetch = async () => {
      callCount++;
      if (callCount === 1) {
        return new Response('Rate limited', {
          status: 429,
          headers: { 'Retry-After': '4' }
        });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"status": "ok"}' } }],
          usage: { total_tokens: 42 }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const provider = new GroqProvider({
      apiKey: 'test_key',
      fetchFn: mockFetch,
      sleepFn: async (ms) => {
        sleepCalls.push(ms);
      }
    });

    const res = await provider.chatJSON([{ role: 'user', content: 'test' }]);
    assert.strictEqual(callCount, 2);
    assert.deepStrictEqual(sleepCalls, [4000]);
    assert.deepStrictEqual(res, { status: 'ok' });
  });

  test('handles 5xx server error with exponential backoff', async () => {
    let callCount = 0;
    const sleepCalls: number[] = [];

    const mockFetch: typeof fetch = async () => {
      callCount++;
      if (callCount <= 2) {
        return new Response('Server Error', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"recovered": true}' } }],
          usage: { total_tokens: 15 }
        }),
        { status: 200 }
      );
    };

    const provider = new GroqProvider({
      apiKey: 'test_key',
      fetchFn: mockFetch,
      sleepFn: async (ms) => {
        sleepCalls.push(ms);
      }
    });

    const res = await provider.chatJSON([{ role: 'user', content: 'test' }]);
    assert.strictEqual(callCount, 3);
    assert.deepStrictEqual(sleepCalls, [1000, 2000]);
    assert.strictEqual(res.recovered, true);
  });

  test('provider fallback chain tries groq -> gemini -> null and redacts outbound messages', async () => {
    let groqCalled = false;
    let geminiObservedContent = '';

    const failingGroq: LLMProvider = {
      name: 'groq',
      async chatJSON() {
        groqCalled = true;
        throw new Error('HTTP 429');
      }
    };

    const workingGemini: LLMProvider = {
      name: 'gemini',
      async chatJSON(messages) {
        geminiObservedContent = messages[0].content;
        return { fallbackUsed: 'gemini' };
      }
    };

    const manager = new LLMManager({
      groq: failingGroq,
      gemini: workingGemini,
      nullProvider: new NullProvider(),
      getOrderFn: () => ['groq', 'gemini', 'null'],
      hasKeyFn: () => true
    });

    const res = await manager.chatJSON([
      { role: 'user', content: 'Secret email user@example.com and key gsk_1234567890abcdef1234' }
    ]);

    assert.strictEqual(groqCalled, true);
    assert.deepStrictEqual(res, { fallbackUsed: 'gemini' });
    assert.ok(geminiObservedContent.includes('[EMAIL]'));
    assert.ok(geminiObservedContent.includes('[KEY_REDACTED]'));
    assert.ok(!geminiObservedContent.includes('user@example.com'));
  });

  test('provider fallback chain returns null when all providers fail', async () => {
    const failingProvider: LLMProvider = {
      name: 'groq',
      async chatJSON() {
        throw new Error('Offline');
      }
    };

    const manager = new LLMManager({
      groq: failingProvider,
      gemini: failingProvider,
      nullProvider: new NullProvider(),
      getOrderFn: () => ['groq', 'gemini', 'null'],
      hasKeyFn: () => true
    });

    const res = await manager.chatJSON([{ role: 'user', content: 'hello' }]);
    assert.strictEqual(res, null);
  });
});
