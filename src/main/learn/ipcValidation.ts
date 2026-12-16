import { BrowserWindow, IpcMainInvokeEvent } from 'electron';
import {
  ApplyCorrectionRequest,
  LearnSettingsPatch,
  LearnToggles,
  RecordFeedbackRequest,
  UpdateRuleRequest,
  UserRuleScope,
  UserRuleVerdict
} from '../../shared/learn/types';
import { sanitizePlainText } from '../../shared/learn/normalize';
import { normalizeDenylistEntry } from './ocrDenylist';

const VALID_SCOPES = new Set<UserRuleScope>(['app', 'domain', 'keyword']);
const VALID_VERDICTS = new Set<UserRuleVerdict>(['on-goal', 'drift', 'meeting']);

export function isValidBlipSender(
  event: IpcMainInvokeEvent,
  getOverlayWindow: () => BrowserWindow | null,
  getDashboardWindow: () => BrowserWindow | null
): boolean {
  const dash = getDashboardWindow();
  const overlay = getOverlayWindow();
  const senderId = event?.sender?.id;
  if (typeof senderId !== 'number') return false;
  if (dash && !dash.isDestroyed() && dash.webContents.id === senderId) return true;
  if (overlay && !overlay.isDestroyed() && overlay.webContents.id === senderId) return true;
  return false;
}

export function isValidDashboardOnlySender(
  event: IpcMainInvokeEvent,
  getDashboardWindow: () => BrowserWindow | null
): boolean {
  const dash = getDashboardWindow();
  const senderId = event?.sender?.id;
  return Boolean(dash && !dash.isDestroyed() && typeof senderId === 'number' && dash.webContents.id === senderId);
}

export function parseApplyCorrectionRequest(raw: unknown): ApplyCorrectionRequest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid correction payload.');
  }
  const obj = raw as Record<string, unknown>;
  if (!VALID_SCOPES.has(obj.scope as UserRuleScope)) {
    throw new Error('Invalid correction scope.');
  }
  if (!VALID_VERDICTS.has(obj.verdict as UserRuleVerdict)) {
    throw new Error('Invalid correction verdict.');
  }
  if (typeof obj.matcher !== 'string' || obj.matcher.length === 0 || obj.matcher.length > 512) {
    throw new Error('Invalid correction matcher.');
  }
  return {
    scope: obj.scope as UserRuleScope,
    matcher: obj.matcher,
    verdict: obj.verdict as UserRuleVerdict,
    alsoFixToday: Boolean(obj.alsoFixToday)
  };
}

export function parseUndoToken(raw: unknown): string {
  if (typeof raw !== 'string') throw new Error('Invalid undo token.');
  const clean = sanitizePlainText(raw);
  if (!clean || clean.length > 64) throw new Error('Invalid undo token.');
  return clean;
}

export function parseUpdateRuleRequest(raw: unknown): UpdateRuleRequest {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid rule update payload.');
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim() || obj.id.length > 64) {
    throw new Error('Invalid rule id.');
  }
  if (!VALID_VERDICTS.has(obj.verdict as UserRuleVerdict)) {
    throw new Error('Invalid rule verdict.');
  }
  return {
    id: sanitizePlainText(obj.id),
    verdict: obj.verdict as UserRuleVerdict
  };
}

export function parseRuleId(raw: unknown): string {
  if (typeof raw !== 'string') throw new Error('Invalid rule id.');
  const clean = sanitizePlainText(raw);
  if (!clean || clean.length > 64) throw new Error('Invalid rule id.');
  return clean;
}

export function parseRecordFeedbackRequest(raw: unknown): RecordFeedbackRequest {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid feedback payload.');
  const v = (raw as Record<string, unknown>).verdict;
  if (v !== 'fair' && v !== 'not-fair') {
    throw new Error('Invalid feedback verdict.');
  }
  return { verdict: v };
}

export function parseSnoozeTeachMeRequest(raw: unknown): { scope: 'app' | 'domain'; matcher: string } {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid teach-me snooze payload.');
  }
  const obj = raw as Record<string, unknown>;
  const scope = obj.scope === 'domain' ? 'domain' : obj.scope === 'app' ? 'app' : null;
  if (!scope) {
    throw new Error('Invalid teach-me snooze scope.');
  }
  if (typeof obj.matcher !== 'string' || !obj.matcher.trim() || obj.matcher.length > 512) {
    throw new Error('Invalid teach-me snooze matcher.');
  }
  return {
    scope,
    matcher: sanitizePlainText(obj.matcher)
  };
}

export function parseLearnSettingsPatch(raw: unknown): LearnSettingsPatch {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid learn settings payload.');
  }
  const obj = raw as Record<string, unknown>;
  const patch: LearnSettingsPatch = {};

  if (typeof obj.masterEnabled === 'boolean') {
    patch.masterEnabled = obj.masterEnabled;
  }
  if (typeof obj.idleThresholdSec === 'number' && Number.isFinite(obj.idleThresholdSec)) {
    patch.idleThresholdSec = Math.max(30, Math.min(3600, Math.round(obj.idleThresholdSec)));
  }
  if (obj.toggles && typeof obj.toggles === 'object') {
    const t = obj.toggles as Record<string, unknown>;
    const togglePatch: Partial<LearnToggles> = {};
    for (const k of ['userRules', 'nudgeFeedback', 'idleGuard', 'smoothing', 'teachMe', 'ocrDenylist'] as const) {
      if (typeof t[k] === 'boolean') togglePatch[k] = t[k] as boolean;
    }
    if (Object.keys(togglePatch).length > 0) {
      patch.toggles = togglePatch;
    }
  }
  if (obj.ocrDenylist && typeof obj.ocrDenylist === 'object') {
    const dl = obj.ocrDenylist as Record<string, unknown>;
    const sanitizeList = (arr: unknown): string[] | undefined => {
      if (!Array.isArray(arr)) return undefined;
      const out: string[] = [];
      const seen = new Set<string>();
      for (const item of arr) {
        if (typeof item !== 'string') continue;
        const norm = normalizeDenylistEntry(item);
        if (norm && !seen.has(norm)) {
          seen.add(norm);
          out.push(norm);
          if (out.length >= 200) break;
        }
      }
      return out;
    };
    const customApps = sanitizeList(dl.customApps);
    const disabledDefaults = sanitizeList(dl.disabledDefaults);
    if (customApps !== undefined || disabledDefaults !== undefined) {
      patch.ocrDenylist = {
        ...(customApps !== undefined ? { customApps } : {}),
        ...(disabledDefaults !== undefined ? { disabledDefaults } : {})
      };
    }
  }
  return patch;
}
