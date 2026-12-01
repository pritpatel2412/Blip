import { LLMProvider, ChatOptions } from './provider';
import { getApiKey } from '../../db/settings';
import { getDb } from '../../db/database';
import { payloadTracker } from '../privacy/payloadTracker';
import { logger } from '../logger';

export interface GeminiConfig {
  apiKey?: string;
  model?: string;
  fetchFn?: typeof fetch;
}

export class GeminiProvider implements LLMProvider {
  readonly name = 'gemini';
  private customApiKey?: string;
  private model: string;
  private fetchFn: typeof fetch;

  constructor(config?: GeminiConfig) {
    this.customApiKey = config?.apiKey;
    this.model = config?.model || 'gemini-2.0-flash';
    this.fetchFn = config?.fetchFn || globalThis.fetch;
  }

  private getKey(): string {
    return this.customApiKey || getApiKey('gemini');
  }

  private trackUsage(tokens: number = 0) {
    try {
      const db = getDb();
      const today = new Date().toISOString().slice(0, 10);
      db.prepare(`
        INSERT INTO daily_usage (date, provider, request_count, token_count)
        VALUES (?, 'gemini', 1, ?)
        ON CONFLICT(date, provider) DO UPDATE SET
          request_count = request_count + 1,
          token_count = token_count + excluded.token_count
      `).run(today, tokens);
    } catch (err) {
      logger.debug('[Gemini] trackUsage skipped:', err);
    }
  }

  async listModels(): Promise<string[]> {
    return ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'];
  }

  async chatJSON(
    messages: Array<{ role: string; content: string }>,
    _schema?: any,
    opts?: ChatOptions
  ): Promise<any> {
    const key = this.getKey();
    if (!key) {
      throw new Error('Gemini API key not configured');
    }

    const model = opts?.model && opts.model.startsWith('gemini') ? opts.model : this.model;
    const timeoutMs = opts?.timeoutMs || (opts?.isSummary ? 60000 : 20000);

    const systemMsgs = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
    const payload: any = {
      contents,
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2
      }
    };
    if (systemMsgs) {
      payload.systemInstruction = { parts: [{ text: systemMsgs }] };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if ((timer as any).unref) (timer as any).unref();

    try {
      const response = await this.fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        const err: any = new Error(`Gemini error (${response.status}): ${errText}`);
        err.status = response.status;
        throw err;
      }

      const data: any = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const tokens = data?.usageMetadata?.totalTokenCount || 0;
      this.trackUsage(tokens);

      payloadTracker.record({
        type: opts?.payloadType || (opts?.isSummary ? 'summary' : 'classify'),
        provider: 'gemini',
        model,
        messages,
        responseSnippet: text.slice(0, 300)
      });

      return JSON.parse(text);
    } catch (err: any) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        throw new Error(`Gemini request timed out after ${timeoutMs}ms`);
      }
      throw err;
    }
  }
}
