import { LLMProvider, ChatOptions } from './provider';

export class NullProvider implements LLMProvider {
  readonly name = 'null';

  async listModels(): Promise<string[]> {
    return ['offline-rules-only'];
  }

  async chatJSON(
    messages: Array<{ role: string; content: string }>,
    schema?: any,
    opts?: ChatOptions
  ): Promise<any> {
    // Null provider signals offline rules & templates fallback
    return null;
  }
}
