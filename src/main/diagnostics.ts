import fs from 'fs';
import os from 'os';
import { redactText } from './privacy/redactor';
import type { DiagnosticReport } from '../shared/types';

export const OWNER_SUPPORT_EMAIL = 'pritptl2412@gmail.com';
const DEFAULT_MAX_LOG_BYTES = 12 * 1024;
const MAX_MAILTO_BODY_CHARS = 1400;

export function readLogTail(logPath: string, maxBytes: number = DEFAULT_MAX_LOG_BYTES): string {
  if (!logPath || !fs.existsSync(logPath)) {
    return '(No log file found yet.)';
  }
  try {
    const stat = fs.statSync(logPath);
    const start = Math.max(0, stat.size - maxBytes);
    const fd = fs.openSync(logPath, 'r');
    try {
      const length = stat.size - start;
      const buf = Buffer.alloc(length);
      fs.readSync(fd, buf, 0, length, start);
      const raw = buf.toString('utf8');
      return start > 0 ? `... (truncated earlier entries)\n${raw}` : raw;
    } finally {
      fs.closeSync(fd);
    }
  } catch (err) {
    return `(Unable to read log file: ${err instanceof Error ? err.message : String(err)})`;
  }
}

export function buildBugReportMailto(
  report: Pick<DiagnosticReport, 'ownerEmail' | 'appVersion' | 'platform' | 'arch' | 'electronVersion' | 'nodeVersion' | 'redactedLogTail'>,
  userSummary: string = ''
): string {
  const subject = `[Blip v${report.appVersion}] Bug Report`;
  const summaryBlock = userSummary.trim() ? `${userSummary.trim()}\n\n` : 'Describe what happened:\n-\n\n';
  const header = [
    summaryBlock + '--- System Diagnostics ---',
    `App Version: v${report.appVersion}`,
    `OS: ${report.platform} (${report.arch})`,
    `Electron: ${report.electronVersion} | Node: ${report.nodeVersion}`,
    '',
    '--- Recent Redacted Log ---',
    ''
  ].join('\n');

  const logLines = report.redactedLogTail.trim().split('\n');
  let tail = logLines.slice(-18).join('\n');
  if (header.length + tail.length > MAX_MAILTO_BODY_CHARS) {
    const allowed = Math.max(120, MAX_MAILTO_BODY_CHARS - header.length);
    tail = `...(trimmed for email length)\n${tail.slice(-allowed)}`;
  }

  const body = `${header}${tail}`;
  return `mailto:${report.ownerEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildDiagnosticReport(opts: {
  logPath: string;
  appVersion: string;
  maxBytes?: number;
}): DiagnosticReport {
  const rawTail = readLogTail(opts.logPath, opts.maxBytes ?? DEFAULT_MAX_LOG_BYTES);
  const { redactedText, count } = redactText(rawTail);
  return {
    generatedAt: new Date().toISOString(),
    ownerEmail: OWNER_SUPPORT_EMAIL,
    appVersion: opts.appVersion,
    platform: `${os.type()} ${os.release()}`,
    arch: process.arch,
    electronVersion: process.versions.electron || 'n/a',
    nodeVersion: process.versions.node,
    uptimeSec: Math.round(process.uptime()),
    logPath: opts.logPath,
    redactionCount: count,
    redactedLogTail: redactedText || '(Log file is empty.)'
  };
}
