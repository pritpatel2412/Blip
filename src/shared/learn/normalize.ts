import { MATCHER_MAX_LEN, UserRuleScope, UserRuleVerdict } from './types';

// Non-whitespace ASCII/Unicode C0 & C1 control characters; keep \t \n \r to collapse cleanly as spaces.
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

/**
 * Strips control characters and collapses runs of whitespace to single spaces.
 */
export function sanitizePlainText(input: string): string {
  return String(input || '')
    .replace(CONTROL_CHARS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a Windows process/app name for O(1) exact Map lookups.
 */
export function normalizeAppKey(rawApp: string): string {
  let clean = sanitizePlainText(rawApp).toLowerCase();
  if (clean.startsWith('www.')) clean = clean.slice(4);
  clean = clean.replace(/\.exe$/i, '').trim();
  return clean.slice(0, MATCHER_MAX_LEN).trim();
}

/**
 * Extracts a lowercase normalized hostname from a URL string (or domain-like string),
 * stripping scheme, credentials, port, path, and leading "www.".
 */
export function extractDomainFromUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let text = sanitizePlainText(rawUrl).toLowerCase();
  if (!text) return '';

  // Try structured URL parsing when scheme or host path looks URL-like
  try {
    const withScheme = text.includes('://') ? text : `https://${text}`;
    const u = new URL(withScheme);
    if (u.hostname) {
      let host = u.hostname.replace(/^www\./, '').trim();
      host = host.replace(/\.+$/, '');
      if (host.includes('.') && !/\s/.test(host)) {
        return host.slice(0, MATCHER_MAX_LEN);
      }
    }
  } catch {
    // Fall through to safe literal string cleanup below
  }

  // Literal fallback without regex backtracking
  const schemeIdx = text.indexOf('://');
  if (schemeIdx >= 0) text = text.slice(schemeIdx + 3);
  const slashIdx = text.indexOf('/');
  if (slashIdx >= 0) text = text.slice(0, slashIdx);
  const queryIdx = text.indexOf('?');
  if (queryIdx >= 0) text = text.slice(0, queryIdx);
  const hashIdx = text.indexOf('#');
  if (hashIdx >= 0) text = text.slice(0, hashIdx);
  const atIdx = text.lastIndexOf('@');
  if (atIdx >= 0) text = text.slice(atIdx + 1);
  const colonIdx = text.indexOf(':');
  if (colonIdx >= 0) text = text.slice(0, colonIdx);

  text = text.replace(/^www\./, '').replace(/\.+$/, '').trim();
  if (!text.includes('.') || /\s/.test(text)) return '';
  return text.slice(0, MATCHER_MAX_LEN);
}

function isHostChar(code: number): boolean {
  return (
    (code >= 97 && code <= 122) || // a-z
    (code >= 48 && code <= 57) ||  // 0-9
    code === 45 ||                 // -
    code === 46                    // .
  );
}

/**
 * Scans lowercased text linearly in O(N) without backtracking to pull domain-like tokens
 * (e.g. "github.com", "docs.rs") from window titles.
 */
export function extractDomainTokensFromTitle(rawTitle: string): string[] {
  const clean = sanitizePlainText(rawTitle).toLowerCase();
  if (!clean) return [];

  const tokens: string[] = [];
  const seen = new Set<string>();
  let start = -1;

  const pushCandidate = (candidate: string) => {
    let s = candidate.replace(/^www\./, '').replace(/^[.-]+|[.-]+$/g, '');
    if (s.length < 4 || s.length > MATCHER_MAX_LEN) return;
    const dot = s.indexOf('.');
    if (dot <= 0 || dot >= s.length - 2) return;
    if (s.includes('..')) return;
    const lastSeg = s.slice(s.lastIndexOf('.') + 1);
    if (lastSeg.length < 2) return;
    // Reject pure numeric dot sequences like version numbers (e.g. 1.0.7) unless multi-label host
    if (/^\d+(?:\.\d+)+$/.test(s)) return;
    if (!seen.has(s)) {
      seen.add(s);
      tokens.push(s);
    }
  };

  for (let i = 0; i <= clean.length; i++) {
    const code = i < clean.length ? clean.charCodeAt(i) : 32;
    if (isHostChar(code)) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      pushCandidate(clean.slice(start, i));
      start = -1;
    }
  }

  return tokens;
}

/**
 * Normalizes any user rule matcher deterministically:
 * control chars stripped, lowercase, trim, collapsed spaces, leading "www." removed, max 60 chars.
 */
export function normalizeMatcher(raw: string, scope: UserRuleScope): string {
  const cleaned = sanitizePlainText(raw).toLowerCase();
  if (!cleaned) return '';

  if (scope === 'app') {
    return normalizeAppKey(cleaned);
  }

  if (scope === 'domain') {
    const parsed = extractDomainFromUrl(cleaned);
    if (parsed) return parsed;
    const noWww = cleaned.startsWith('www.') ? cleaned.slice(4) : cleaned;
    return noWww.slice(0, MATCHER_MAX_LEN).trim();
  }

  // scope === 'keyword'
  const stripped = cleaned.startsWith('www.') ? cleaned.slice(4) : cleaned;
  return stripped.slice(0, MATCHER_MAX_LEN).trim();
}

/**
 * Normalizes combined text used for plain literal substring keyword matching.
 */
export function normalizeSearchHaystack(app: string, title: string, url?: string): string {
  const raw = `${app || ''} ${title || ''} ${url || ''}`;
  return sanitizePlainText(raw).toLowerCase();
}

/**
 * Formats plain-text storage confirmation preview for UI controls.
 */
export function formatRulePreview(matcher: string, verdict: UserRuleVerdict): string {
  return `I'll remember: ${matcher} = ${verdict}`;
}
