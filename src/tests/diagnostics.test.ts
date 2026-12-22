import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  OWNER_SUPPORT_EMAIL,
  buildBugReportMailto,
  buildDiagnosticReport,
  readLogTail
} from '../main/diagnostics';

describe('diagnostics bug-report helpers', () => {
  it('returns helpful message when log file does not exist', () => {
    const missing = path.join(os.tmpdir(), `blip-missing-${Date.now()}.log`);
    assert.match(readLogTail(missing), /No log file found/i);
  });

  it('redacts sensitive secrets from log tail and reports redaction count', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-diag-'));
    const logFile = path.join(tmpDir, 'blip-app.log');
    fs.writeFileSync(
      logFile,
      [
        '[2026-12-22T10:00:00Z] [INFO] Starting Blip',
        '[2026-12-22T10:01:00Z] [ERROR] Failed with key gsk_1234567890abcdef1234 for user alice@example.com'
      ].join('\n'),
      'utf8'
    );
    try {
      const report = buildDiagnosticReport({ logPath: logFile, appVersion: '1.0.8' });
      assert.equal(report.ownerEmail, OWNER_SUPPORT_EMAIL);
      assert.equal(report.appVersion, '1.0.8');
      assert.ok(report.redactionCount >= 2, `Expected >=2 redactions, got ${report.redactionCount}`);
      assert.ok(!report.redactedLogTail.includes('gsk_1234567890abcdef1234'));
      assert.ok(!report.redactedLogTail.includes('alice@example.com'));
      assert.match(report.redactedLogTail, /\[KEY_REDACTED\]/);
      assert.match(report.redactedLogTail, /\[EMAIL\]/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('builds a valid, length-bounded mailto URI for the owner', () => {
    const mailto = buildBugReportMailto(
      {
        ownerEmail: OWNER_SUPPORT_EMAIL,
        appVersion: '1.0.8',
        platform: 'Windows_NT 10.0.22631',
        arch: 'x64',
        electronVersion: '33.2.1',
        nodeVersion: '22.0.0',
        redactedLogTail: `${'x'.repeat(120)}\n`.repeat(30)
      },
      'App froze after monitor disconnect'
    );
    assert.ok(mailto.startsWith(`mailto:${OWNER_SUPPORT_EMAIL}?subject=`));
    assert.ok(decodeURIComponent(mailto).includes('App froze after monitor disconnect'));
    assert.ok(decodeURIComponent(mailto).includes('trimmed for email length'));
  });
});
