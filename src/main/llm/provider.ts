export interface ChatOptions {
  timeoutMs?: number;
  model?: string;
  isSummary?: boolean;
  payloadType?: 'classify' | 'summary' | 'nudge';
}

export interface LLMProvider {
  readonly name: string;
  chatJSON(
    messages: Array<{ role: string; content: string }>,
    schema?: any,
    opts?: ChatOptions
  ): Promise<any>;
  listModels?(): Promise<string[]>;
}
