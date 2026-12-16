export interface ChatOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  model?: string;
  isSummary?: boolean;
  payloadType?: 'classify' | 'summary' | 'nudge';
}

export interface StreamTextResult {
  text: string;
  model: string;
}

export interface LLMProvider {
  readonly name: string;
  chatJSON(
    messages: Array<{ role: string; content: string }>,
    schema?: any,
    opts?: ChatOptions
  ): Promise<any>;
  streamText?(
    messages: Array<{ role: string; content: string }>,
    opts?: ChatOptions,
    onChunk?: (delta: string, fullText: string) => void
  ): Promise<StreamTextResult>;
  listModels?(): Promise<string[]>;
}

/**
 * Finds the first balanced `{...}` or `[...]` JSON payload, ignoring trailing prose like `(see [1])`.
 */
function extractBalancedJsonCandidate(text: string): string | null {
  let start = -1;
  let opener = '';
  let closer = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{' || ch === '[') {
      start = i;
      opener = ch;
      closer = ch === '{' ? '}' : ']';
      break;
    }
  }
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === opener) {
      depth++;
    } else if (ch === closer) {
      depth--;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

export function parseJsonResponse(raw: string): any {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    throw new Error('Empty LLM response');
  }

  const assertJsonContainer = (val: unknown) => {
    if (val === null || typeof val !== 'object') {
      throw new Error('Parsed JSON is not an object or array');
    }
    return val;
  };

  try {
    return assertJsonContainer(JSON.parse(trimmed));
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      const inner = fenced[1].trim();
      if (inner) {
        try {
          return assertJsonContainer(JSON.parse(inner));
        } catch {
          const fromFence = extractBalancedJsonCandidate(inner);
          if (fromFence) return assertJsonContainer(JSON.parse(fromFence));
        }
      }
    }

    const balanced = extractBalancedJsonCandidate(trimmed);
    if (balanced) {
      return assertJsonContainer(JSON.parse(balanced));
    }

    throw new Error(`Invalid JSON response from LLM: ${trimmed.slice(0, 120)}`);
  }
}
