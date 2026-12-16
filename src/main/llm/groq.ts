import { LLMProvider, ChatOptions, StreamTextResult, parseJsonResponse } from './provider';
import { getApiKey, getSettings } from '../../db/settings';
import { getDb } from '../../db/database';
import { payloadTracker } from '../privacy/payloadTracker';
import { logger } from '../logger';
import { getLocalDateString } from '../../shared/date';

export interface GroqConfig {
  apiKey?: string;
  defaultClassifyModel?: string;
  defaultSummaryModel?: string;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Non-chat, safety-classifier, audio, or compound-tool models anchored cleanly (allows allam-2-7b & deepseek-r1-distill-*)
const NON_CHAT_MODEL_RE = /(?:whisper|tts|orpheus|playai|llama-guard|prompt-guard|safeguard|groq\/compound|compound-beta|distil-whisper)/i;
const modelsWithoutJsonMode = new Set<string>();

export function isNonChatGroqModel(modelId: string): boolean {
  return NON_CHAT_MODEL_RE.test(modelId);
}

export class GroqProvider implements LLMProvider {
  readonly name = 'groq';
  private customApiKey?: string;
  private classifyModel: string;
  private summaryModel: string;
  private fetchFn: typeof fetch;
  private sleepFn: (ms: number) => Promise<void>;

  constructor(config?: GroqConfig) {
    this.customApiKey = config?.apiKey;
    this.classifyModel = config?.defaultClassifyModel || 'llama-3.1-8b-instant';
    this.summaryModel = config?.defaultSummaryModel || 'llama-3.3-70b-versatile';
    this.fetchFn = config?.fetchFn || globalThis.fetch;
    this.sleepFn = config?.sleepFn || defaultSleep;
  }

  private getKey(): string {
    return this.customApiKey || getApiKey('groq');
  }

  async listModels(): Promise<string[]> {
    const key = this.getKey();
    if (!key) throw new Error('Groq API key not set');

    // Hard timeout so an offline machine never hangs the startup model check
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    if ((timer as any).unref) (timer as any).unref();

    try {
      const res = await this.fetchFn('https://api.groq.com/openai/v1/models', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Failed to list Groq models (${res.status}): ${errText}`);
      }

      const data: any = await res.json();
      if (data && Array.isArray(data.data)) {
        return data.data.map((m: any) => m.id);
      }
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  static pickFallbackLlamaModel(preferred: string, available: string[], preferLarge: boolean = false): string {
    const chatModels = available.filter((m) => !isNonChatGroqModel(m));
    const pool = chatModels.length > 0 ? chatModels : available;

    if (preferred && !isNonChatGroqModel(preferred) && pool.includes(preferred)) {
      return preferred;
    }
    if (preferLarge) {
      const large = pool.find((m) => /llama.*70b|llama-3\.3/i.test(m));
      if (large) return large;
    } else {
      const fast = pool.find((m) => /llama.*8b|llama-3\.1.*instant/i.test(m));
      if (fast) return fast;
    }
    const llama3 = pool.find((m) => m.toLowerCase().includes('llama-3'));
    if (llama3) return llama3;
    const anyLlama = pool.find((m) => m.toLowerCase().includes('llama'));
    if (anyLlama) return anyLlama;
    return pool[0] || (preferLarge ? 'llama-3.3-70b-versatile' : 'llama-3.1-8b-instant');
  }

  private checkLocalDailyLimit(): void {
    try {
      const db = getDb();
      const settings = getSettings();
      const today = getLocalDateString();
      const row = db
        .prepare("SELECT request_count FROM daily_usage WHERE date = ? AND provider = 'groq'")
        .get(today);
      if (row && row.request_count >= (settings.dailyRequestLimit || 1000)) {
        const err: any = new Error('Local daily Groq request limit reached.');
        err.status = 429;
        err.isRateLimited = true;
        throw err;
      }
    } catch (err: any) {
      if (err?.isRateLimited) throw err;
      // Ignore if DB isn't initialized in isolated unit tests
    }
  }

  private trackUsage(tokens: number = 0) {
    try {
      const db = getDb();
      const today = getLocalDateString();
      db.prepare(`
        INSERT INTO daily_usage (date, provider, request_count, token_count)
        VALUES (?, 'groq', 1, ?)
        ON CONFLICT(date, provider) DO UPDATE SET
          request_count = request_count + 1,
          token_count = token_count + excluded.token_count
      `).run(today, tokens);
    } catch (err) {
      logger.debug('[Groq] trackUsage skipped:', err);
    }
  }

  async chatJSON(
    messages: Array<{ role: string; content: string }>,
    _schema?: any,
    opts?: ChatOptions
  ): Promise<any> {
    const key = this.getKey();
    if (!key) {
      throw new Error('Groq API key missing. Please configure your key in settings.');
    }

    this.checkLocalDailyLimit();

    const isSummary = opts?.isSummary ?? false;
    const timeoutMs = opts?.timeoutMs || (isSummary ? 60000 : 20000);
    const externalSignal = opts?.signal;
    const defaultModel = isSummary ? this.summaryModel : this.classifyModel;
    const requestedModel = opts?.model || defaultModel;
    const model = isNonChatGroqModel(requestedModel) ? defaultModel : requestedModel;

    let useJsonMode = !modelsWithoutJsonMode.has(model);
    let retriedWithoutJsonMode = false;

    const sleepAbortable = async (ms: number) => {
      if (externalSignal?.aborted) {
        throw new Error(`Groq request aborted after ${timeoutMs}ms deadline`);
      }
      if (!externalSignal) {
        await this.sleepFn(ms);
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => reject(new Error(`Groq request aborted after ${timeoutMs}ms deadline`));
        externalSignal.addEventListener('abort', onAbort, { once: true });
        this.sleepFn(ms)
          .then(() => {
            externalSignal.removeEventListener('abort', onAbort);
            resolve();
          })
          .catch((e) => {
            externalSignal.removeEventListener('abort', onAbort);
            reject(e);
          });
      });
    };

    let attempt = 0;
    const maxAttempts = 3;
    let baseDelayMs = 1000;

    while (attempt < maxAttempts) {
      if (externalSignal?.aborted) {
        throw new Error(`Groq request aborted after ${timeoutMs}ms deadline`);
      }
      attempt++;
      const payload: Record<string, any> = {
        model,
        messages,
        temperature: 0.2
      };
      if (useJsonMode) {
        payload.response_format = { type: 'json_object' };
      }

      const controller = new AbortController();
      const onParentAbort = () => controller.abort();
      if (externalSignal) {
        externalSignal.addEventListener('abort', onParentAbort, { once: true });
      }
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      if ((timer as any).unref) (timer as any).unref();

      try {
        const response = await this.fetchFn('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload),
          signal: controller.signal
        });

        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onParentAbort);

        if (response.status === 429 || (response.status >= 500 && response.status < 600)) {
          const isRateLimit = response.status === 429;
          if (attempt >= maxAttempts || externalSignal?.aborted) {
            const errBody = await response.text().catch(() => '');
            const err: any = new Error(
              `Groq HTTP ${response.status} (${isRateLimit ? 'Rate Limited' : 'Server Error'}): ${errBody}`
            );
            err.status = response.status;
            err.isRateLimited = isRateLimit;
            throw err;
          }

          let waitMs = baseDelayMs;
          const retryAfter = response.headers.get('retry-after');
          if (retryAfter) {
            const parsedSeconds = Number(retryAfter);
            if (!isNaN(parsedSeconds) && parsedSeconds > 0) {
              waitMs = Math.min(parsedSeconds * 1000, 30000);
            }
          }

          await sleepAbortable(waitMs);
          baseDelayMs *= 2;
          continue;
        }

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          if (
            response.status === 400 &&
            useJsonMode &&
            !retriedWithoutJsonMode &&
            /response_format|does not support json/i.test(errBody)
          ) {
            modelsWithoutJsonMode.add(model);
            useJsonMode = false;
            retriedWithoutJsonMode = true;
            attempt--; // Do not consume a reliability retry for JSON-mode downgrade
            logger.warn(`[Groq] Model "${model}" rejected response_format; falling back to plain JSON prompt.`);
            continue;
          }
          const err: any = new Error(`Groq API request failed with status ${response.status}: ${errBody}`);
          err.status = response.status;
          throw err;
        }

        const data: any = await response.json();
        const contentStr = typeof data?.choices?.[0]?.message?.content === 'string'
          ? data.choices[0].message.content
          : '';
        const totalTokens = data?.usage?.total_tokens || 0;
        this.trackUsage(totalTokens);

        payloadTracker.record({
          type: opts?.payloadType || (isSummary ? 'summary' : 'classify'),
          provider: 'groq',
          model,
          messages,
          responseSnippet: contentStr.slice(0, 300)
        });

        return parseJsonResponse(contentStr);
      } catch (err: any) {
        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onParentAbort);
        if (err.name === 'AbortError' || externalSignal?.aborted) {
          throw new Error(`Groq request timed out after ${timeoutMs}ms`);
        }
        if (attempt >= maxAttempts || err.status === 400 || err.status === 401 || err.status === 403 || err.status === 404) {
          throw err;
        }
        await sleepAbortable(baseDelayMs);
        baseDelayMs *= 2;
      }
    }

    throw new Error('Groq request failed after retries');
  }

  /**
   * Streams OpenUI Lang / text tokens over Groq SSE with a strict overall deadline (headers + body).
   */
  async streamText(
    messages: Array<{ role: string; content: string }>,
    opts?: ChatOptions,
    onChunk?: (delta: string, fullText: string) => void
  ): Promise<StreamTextResult> {
    const key = this.getKey();
    if (!key) {
      throw new Error('Groq API key missing. Please configure your key in settings.');
    }

    this.checkLocalDailyLimit();

    const timeoutMs = opts?.timeoutMs || 20000;
    const externalSignal = opts?.signal;
    const requestedModel = opts?.model || this.summaryModel;
    const model = isNonChatGroqModel(requestedModel) ? this.summaryModel : requestedModel;

    if (externalSignal?.aborted) {
      throw new Error('Groq stream aborted before start');
    }

    const controller = new AbortController();
    let timedOut = false;
    const onParentAbort = () => controller.abort();
    if (externalSignal) {
      externalSignal.addEventListener('abort', onParentAbort, { once: true });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    if ((timer as any).unref) (timer as any).unref();

    let fullText = '';
    try {
      const response = await this.fetchFn('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.2,
          stream: true,
          stream_options: { include_usage: true }
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        const err: any = new Error(
          `Groq HTTP ${response.status} (${response.status === 429 ? 'Rate Limited' : 'Error'}): ${errBody}`
        );
        err.status = response.status;
        err.isRateLimited = response.status === 429;
        throw err;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!response.body || contentType.includes('application/json')) {
        const data: any = await response.json();
        fullText = typeof data?.choices?.[0]?.message?.content === 'string' ? data.choices[0].message.content : '';
        if (fullText && onChunk) onChunk(fullText, fullText);
        this.trackUsage(data?.usage?.total_tokens || 0);
        payloadTracker.record({
          type: opts?.payloadType || 'summary',
          provider: 'groq',
          model,
          messages,
          responseSnippet: fullText.slice(0, 300)
        });
        return { text: fullText, model };
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let usageTokens = 0;

      const onStreamAbort = () => {
        void reader.cancel().catch(() => {});
      };
      controller.signal.addEventListener('abort', onStreamAbort, { once: true });

      const readNextChunk = () =>
        new Promise<ReadableStreamReadResult<Uint8Array>>((resolve, reject) => {
          if (controller.signal.aborted) {
            const err: any = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
            return;
          }
          const onRaceAbort = () => {
            const err: any = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          };
          controller.signal.addEventListener('abort', onRaceAbort, { once: true });
          reader
            .read()
            .then((res) => {
              controller.signal.removeEventListener('abort', onRaceAbort);
              resolve(res);
            })
            .catch((e) => {
              controller.signal.removeEventListener('abort', onRaceAbort);
              reject(e);
            });
        });

      const handleSseLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line || line.startsWith(':') || !line.startsWith('data:')) return;
        const dataStr = line.slice(5).trim();
        if (dataStr === '[DONE]') return;
        try {
          const evt: any = JSON.parse(dataStr);
          if (typeof evt?.usage?.total_tokens === 'number') {
            usageTokens = evt.usage.total_tokens;
          }
          const delta = evt?.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            fullText += delta;
            if (onChunk) onChunk(delta, fullText);
          }
        } catch {
          // Ignore malformed SSE keepalive frames
        }
      };

      while (true) {
        const { value, done } = await readNextChunk();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true });

        let nlIdx = buffer.indexOf('\n');
        while (nlIdx !== -1) {
          handleSseLine(buffer.slice(0, nlIdx));
          buffer = buffer.slice(nlIdx + 1);
          nlIdx = buffer.indexOf('\n');
        }
      }

      if (buffer.trim()) {
        handleSseLine(buffer);
      }

      this.trackUsage(usageTokens);
      payloadTracker.record({
        type: opts?.payloadType || 'summary',
        provider: 'groq',
        model,
        messages,
        responseSnippet: fullText.slice(0, 300)
      });
      return { text: fullText, model };
    } catch (err: any) {
      if (timedOut) {
        throw new Error(`Groq stream timed out after ${timeoutMs}ms`);
      }
      if (externalSignal?.aborted || err?.name === 'AbortError') {
        throw new Error('Groq stream aborted');
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onParentAbort);
      }
    }
  }
}
