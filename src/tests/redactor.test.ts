import { test, describe } from 'node:test';
import assert from 'node:assert';
import { redactText } from '../main/privacy/redactor';

describe('Privacy Redactor', () => {
  test('redacts email addresses', () => {
    const input = 'Contact support at alice.smith@company.org or bob@gmail.com for help.';
    const result = redactText(input);
    assert.strictEqual(result.redactedText, 'Contact support at [EMAIL] or [EMAIL] for help.');
    assert.strictEqual(result.count, 2);
  });

  test('redacts phone numbers', () => {
    const input = 'Call me at (555) 123-4567 or +1-800-555-0199 today.';
    const result = redactText(input);
    assert.ok(result.redactedText.includes('[PHONE]'));
    assert.ok(!result.redactedText.includes('123-4567'));
  });

  test('redacts URLs containing query parameters', () => {
    const input = 'Viewing https://app.dashboard.com/auth?token=eyJhbGciOiJIUzI1NiI&user=10294 in browser.';
    const result = redactText(input);
    assert.ok(result.redactedText.includes('[URL_REDACTED]'));
    assert.ok(!result.redactedText.includes('token='));
  });

  test('redacts API keys, JWTs, hex hashes, and long base64 tokens', () => {
    const input =
      'Keys: gsk_abcdef1234567890abcdef123456 sk-abcdef1234567890abcdef ' +
      'hash 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08 ' +
      'token A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
    const result = redactText(input);
    assert.ok(!result.redactedText.includes('gsk_'));
    assert.ok(!result.redactedText.includes('sk-'));
    assert.ok(!result.redactedText.includes('9f86d081884c'));
    assert.ok(!result.redactedText.includes('A1b2C3d4E5f6'));
    assert.ok(result.count >= 4);
  });

  test('redacts 6+ digit numbers (OTPs, accounts, cards)', () => {
    const input = 'Your one time code is 849201 and account is 48291049281.';
    const result = redactText(input);
    assert.strictEqual(result.redactedText, 'Your one time code is [NUMBER] and account is [NUMBER].');
  });

  test('preserves ordinary safe words and technical terms', () => {
    const input = 'Refactored React component in VS Code using TypeScript 5.';
    const result = redactText(input);
    assert.strictEqual(result.redactedText, input);
    assert.strictEqual(result.count, 0);
  });
});
