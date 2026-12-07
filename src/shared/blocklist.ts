/** Parse comma, semicolon, or newline-separated privacy blocklist keywords cleanly. */
export function parseBlocklistText(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(raw || '').split(/[,\r\n;]+/)) {
    const clean = part.replace(/[\u2013\u2014]/g, '-').trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

/** Normalize Unicode dashes and collapse whitespace for resilient keyword matching. */
export function normalizeMatchText(text: string): string {
  return String(text || '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
