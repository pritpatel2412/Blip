import { LLMProvider, ChatOptions, StreamTextResult } from './provider';
import { GroqProvider, isNonChatGroqModel } from './groq';
import { GeminiProvider } from './gemini';
import { NullProvider } from './null';
import { getSettings, saveSettings, hasApiKey } from '../../db/settings';
import { getDb } from '../../db/database';
import { redactText } from '../privacy/redactor';
import { logger } from '../logger';
import { DailyUsageStat, LLMProviderName } from '../../shared/types';
import { getLocalDateString } from '../../shared/date';

export interface LLMManagerConfig {
  groq?: LLMProvider;
  gemini?: LLMProvider;
  nullProvider?: LLMProvider;
  getOrderFn?: () => LLMProviderName[];
  hasKeyFn?: (provider: 'groq' | 'gemini') => boolean;
}

export class LLMManager {
  private groq: LLMProvider;
  private gemini: LLMProvider;
  private nullProvider: LLMProvider;
  private getOrderFn?: () => LLMProviderName[];
  private hasKeyFn?: (provider: 'groq' | 'gemini') => boolean;

  constructor(config?: LLMManagerConfig) {
    this.groq = config?.groq || new GroqProvider();
    this.gemini = config?.gemini || new GeminiProvider();
    this.nullProvider = config?.nullProvider || new NullProvider();
    this.getOrderFn = config?.getOrderFn;
    this.hasKeyFn = config?.hasKeyFn;
  }

  async verifyStartupModels(): Promise<void> {
    const settings = getSettings();
    const hasKey = this.hasKeyFn ? this.hasKeyFn('groq') : hasApiKey('groq');
    if (settings.providerOrder.includes('groq') && hasKey && this.groq.listModels) {
      try {
        logger.info('[LLM] Verifying Groq models at startup...');
        const models = await this.groq.listModels();
        if (models.length > 0) {
          const verifiedClassify = GroqProvider.pickFallbackLlamaModel(settings.classifyModel, models, false);
          const verifiedSummary = GroqProvider.pickFallbackLlamaModel(settings.summaryModel, models, true);
          if (verifiedClassify !== settings.classifyModel || verifiedSummary !== settings.summaryModel) {
            logger.info(`[LLM] Updated models: classify=${verifiedClassify}, summary=${verifiedSummary}`);
            saveSettings({
              classifyModel: verifiedClassify,
              summaryModel: verifiedSummary
            });
          }
        }
      } catch (err) {
        logger.warn('[LLM] Startup model verification failed (offline or invalid key):', err);
      }
    }
  }

  async testKey(provider: 'groq' | 'gemini', testKeyStr: string): Promise<{ success: boolean; message: string; models?: string[] }> {
    try {
      if (provider === 'groq') {
        const testGroq = new GroqProvider({ apiKey: testKeyStr });
        const models = await testGroq.listModels();
        const chatModels = models.filter((m) => !isNonChatGroqModel(m));
        return {
          success: true,
          message: `Connected to Groq! Found ${chatModels.length} chat models.`,
          models: chatModels.slice(0, 15)
        };
      } else if (provider === 'gemini') {
        const testGemini = new GeminiProvider({ apiKey: testKeyStr });
        await testGemini.chatJSON(
          [{ role: 'user', content: 'Reply with JSON: {"status": "ok"}' }],
          null,
          { timeoutMs: 10000 }
        );
        return {
          success: true,
          message: 'Gemini API key verified!',
          models: ['gemini-2.0-flash', 'gemini-1.5-flash']
        };
      }
      return { success: false, message: 'Unknown provider' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Key test failed' };
    }
  }

  getProvider(name: LLMProviderName): LLMProvider {
    switch (name) {
      case 'groq':
        return this.groq;
      case 'gemini':
        return this.gemini;
      case 'null':
      default:
        return this.nullProvider;
    }
  }

  getDailyUsage(dateStr?: string): DailyUsageStat[] {
    try {
      const db = getDb();
      const targetDate = dateStr || getLocalDateString();
      return db
        .prepare('SELECT date, provider, request_count, token_count FROM daily_usage WHERE date = ?')
        .all(targetDate) as DailyUsageStat[];
    } catch (err) {
      logger.debug('[LLM] getDailyUsage unavailable:', err);
      return [];
    }
  }

  async chatJSON(
    messages: Array<{ role: string; content: string }>,
    schema?: any,
    opts?: ChatOptions
  ): Promise<any> {
    // Redact all outbound message text before touching any provider
    const sanitizedMessages = messages.map((m) => ({
      role: m.role,
      content: redactText(m.content).redactedText
    }));

    const order: LLMProviderName[] = this.getOrderFn
      ? this.getOrderFn()
      : getSettings().providerOrder;

    const checkHasKey = (name: 'groq' | 'gemini') =>
      this.hasKeyFn ? this.hasKeyFn(name) : hasApiKey(name);

    for (const name of order) {
      if (opts?.signal?.aborted) {
        break;
      }
      if (name === 'null') {
        return null;
      }
      if (!checkHasKey(name)) {
        continue;
      }

      const provider = this.getProvider(name);
      try {
        const result = await provider.chatJSON(sanitizedMessages, schema, opts);
        if (result !== null && typeof result === 'object') {
          return result;
        }
      } catch (err: any) {
        logger.warn(`[LLM] Provider ${name} failed, trying next provider:`, err.message);
      }
    }

    return null;
  }

  /**
   * Streams OpenUI Lang from Groq when configured and enabled in providerOrder.
   * Returns null immediately if offline / null-only / missing key so callers can render the deterministic fallback.
   */
  async streamOpenUiText(
    messages: Array<{ role: string; content: string }>,
    opts?: ChatOptions,
    onChunk?: (delta: string, fullText: string) => void
  ): Promise<StreamTextResult | null> {
    const sanitizedMessages = messages.map((m) => ({
      role: m.role,
      content: redactText(m.content).redactedText
    }));

    const order: LLMProviderName[] = this.getOrderFn
      ? this.getOrderFn()
      : getSettings().providerOrder;
    const checkHasKey = (name: 'groq' | 'gemini') =>
      this.hasKeyFn ? this.hasKeyFn(name) : hasApiKey(name);

    for (const name of order) {
      if (opts?.signal?.aborted) {
        return null;
      }
      if (name === 'null') {
        return null;
      }
      if (name === 'groq' && checkHasKey('groq') && this.groq.streamText) {
        return await this.groq.streamText(sanitizedMessages, opts, onChunk);
      }
    }

    return null;
  }
}

export const llmManager = new LLMManager();
