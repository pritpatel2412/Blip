import { RedactionResult } from '../../shared/types';

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
// Requires separators, parentheses, or + prefix so plain 11-digit account numbers match [NUMBER] instead
const PHONE_REGEX = /(?:\+\d{1,3}[-.\s]|\(\d{3}\)[-.\s]?|\b\d{3}[-.\s])\d{3}[-.\s]?\d{4}\b/g;
const URL_WITH_QUERY_REGEX = /https?:\/\/[^\s"'<>]+\?[^\s"'<>]+/gi;
const API_KEY_PREFIX_REGEX = /\b(?:gsk_|sk-|AIza|ghp_|gho_|ghu_|xox[baprs]-)[A-Za-z0-9_-]{12,}\b/g;
const JWT_REGEX = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]{4,})?\b/g;
const HEX_TOKEN_REGEX = /\b[0-9a-fA-F]{32,}\b/g;
const LONG_TOKEN_REGEX = /\b(?=[A-Za-z0-9+/=_-]{30,}\b)(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9+/=_-]{30,}\b/g;
const SIX_PLUS_DIGITS_REGEX = /\b\d{6,}\b/g;

export function redactText(text: string): RedactionResult {
  if (!text) return { redactedText: '', count: 0 };

  let count = 0;
  let current = text;

  // 1. Specific API keys (gsk_, sk-, AIza, ghp_, etc.)
  current = current.replace(API_KEY_PREFIX_REGEX, () => {
    count++;
    return '[KEY_REDACTED]';
  });

  // 2. JWT tokens
  current = current.replace(JWT_REGEX, () => {
    count++;
    return '[TOKEN_REDACTED]';
  });

  // 3. URLs with query strings
  current = current.replace(URL_WITH_QUERY_REGEX, () => {
    count++;
    return '[URL_REDACTED]';
  });

  // 4. Email addresses
  current = current.replace(EMAIL_REGEX, () => {
    count++;
    return '[EMAIL]';
  });

  // 5. Phone numbers (formatted or +country prefix)
  current = current.replace(PHONE_REGEX, () => {
    count++;
    return '[PHONE]';
  });

  // 6. Long hex tokens (SHA/MD5/API secrets >= 32 hex chars)
  current = current.replace(HEX_TOKEN_REGEX, () => {
    count++;
    return '[TOKEN_REDACTED]';
  });

  // 7. Long mixed-alphanumeric base64/token-like strings (>= 30 chars)
  current = current.replace(LONG_TOKEN_REGEX, () => {
    count++;
    return '[TOKEN_REDACTED]';
  });

  // 8. 6+ digit numbers (OTPs, credit card fragments, bank account numbers)
  current = current.replace(SIX_PLUS_DIGITS_REGEX, () => {
    count++;
    return '[NUMBER]';
  });

  return {
    redactedText: current,
    count
  };
}
