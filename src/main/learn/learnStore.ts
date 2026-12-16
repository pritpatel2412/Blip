import { getDb, onDataWipe } from '../../db/database';
import { logger } from '../logger';
import strings from '../../strings/blip-learns.en.json';
import { LEARN_CONFIG, createDefaultLearnSettings } from '../../shared/learn/learnConfig';
import { normalizeMatcher, sanitizePlainText } from '../../shared/learn/normalize';
import {
  LearnSettingsPatch,
  LearnSettingsState,
  LearnToggles,
  UpsertUserRuleInput,
  UpsertUserRuleResult,
  USER_RULES_CAP,
  USER_RULES_VERSION,
  LEARN_SETTINGS_VERSION,
  UserRule,
  UserRulesStoreState,
  UserRuleVerdict
} from '../../shared/learn/types';
import { UserRuleIndex } from './userRuleIndex';

const USER_RULES_KV_KEY = 'userRules';
const LEARN_KV_KEY = 'learn';

export type RulesChangeListener = (cacheVersion: number) => void;

function createEmptyUserRulesState(): UserRulesStoreState {
  return {
    version: USER_RULES_VERSION,
    cacheVersion: 1,
    rules: []
  };
}

function generateRuleId(nowMs: number, counter: number): string {
  return `ur_${nowMs.toString(36)}_${counter.toString(36)}`;
}

/**
 * Manages persisted `userRules` and `learn` KV entries in SQLite `settings`,
 * an O(1)/O(k) in-memory UserRuleIndex, and 30s-batched hit counters.
 */
export class LearnStore {
  private rulesState: UserRulesStoreState | null = null;
  private learnState: LearnSettingsState | null = null;
  private index = new UserRuleIndex();
  private pendingHits = new Map<string, { count: number; lastHitAt: number }>();
  private lastHitsFlushAt: number = 0;
  private nextIdCounter: number = 1;
  private listeners = new Set<RulesChangeListener>();

  constructor() {
    onDataWipe(() => this.resetInMemory());
  }

  public resetInMemory(): void {
    this.rulesState = null;
    this.learnState = null;
    this.pendingHits.clear();
    this.lastHitsFlushAt = 0;
    this.index.rebuild([]);
  }

  public onChange(listener: RulesChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(cacheVersion: number): void {
    for (const listener of this.listeners) {
      try {
        listener(cacheVersion);
      } catch (err) {
        logger.debug('[Learn] Change listener notice:', err);
      }
    }
  }

  private ensureUserRulesLoaded(): UserRulesStoreState {
    if (this.rulesState) return this.rulesState;
    try {
      const db = getDb();
      const row = db
        .prepare<{ value: string }>('SELECT value FROM settings WHERE key = ?')
        .get(USER_RULES_KV_KEY);
      if (row?.value) {
        const parsed = JSON.parse(row.value);
        const rules: UserRule[] = Array.isArray(parsed?.rules)
          ? parsed.rules
              .filter(
                (r: any) =>
                  r &&
                  typeof r.id === 'string' &&
                  (r.scope === 'app' || r.scope === 'domain' || r.scope === 'keyword') &&
                  typeof r.matcher === 'string' &&
                  (r.verdict === 'on-goal' || r.verdict === 'drift')
              )
              .map((r: any) => ({
                id: sanitizePlainText(r.id).slice(0, 64),
                scope: r.scope,
                matcher: normalizeMatcher(r.matcher, r.scope),
                verdict: r.verdict,
                createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : 0,
                hits: typeof r.hits === 'number' && Number.isFinite(r.hits) && r.hits >= 0 ? Math.floor(r.hits) : 0,
                lastHitAt:
                  typeof r.lastHitAt === 'number' && Number.isFinite(r.lastHitAt) ? r.lastHitAt : null
              }))
              .filter((r: UserRule) => Boolean(r.matcher))
              .slice(0, USER_RULES_CAP)
          : [];
        this.rulesState = {
          version: typeof parsed?.version === 'number' ? parsed.version : USER_RULES_VERSION,
          cacheVersion: typeof parsed?.cacheVersion === 'number' ? parsed.cacheVersion : 1,
          rules
        };
      } else {
        this.rulesState = createEmptyUserRulesState();
      }
    } catch (err) {
      logger.debug('[Learn] userRules load unavailable; using empty store:', err);
      this.rulesState = createEmptyUserRulesState();
    }
    this.index.rebuild(this.rulesState.rules);
    return this.rulesState;
  }

  private persistUserRulesState(): void {
    const state = this.ensureUserRulesLoaded();
    try {
      const db = getDb();
      db.prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(USER_RULES_KV_KEY, JSON.stringify(state));
    } catch (err) {
      logger.warn('[Learn] Failed to persist userRules:', err);
    }
  }

  public getLearnSettings(): LearnSettingsState {
    if (this.learnState) return this.learnState;
    const defaults = createDefaultLearnSettings();
    try {
      const db = getDb();
      const row = db
        .prepare<{ value: string }>('SELECT value FROM settings WHERE key = ?')
        .get(LEARN_KV_KEY);
      if (row?.value) {
        const parsed = JSON.parse(row.value);
        const merged: LearnSettingsState = {
          version: typeof parsed?.version === 'number' ? parsed.version : LEARN_SETTINGS_VERSION,
          masterEnabled: parsed?.masterEnabled !== false,
          toggles: {
            userRules: parsed?.toggles?.userRules !== false,
            nudgeFeedback: parsed?.toggles?.nudgeFeedback !== false,
            idleGuard: parsed?.toggles?.idleGuard !== false,
            smoothing: parsed?.toggles?.smoothing !== false,
            teachMe: parsed?.toggles?.teachMe !== false,
            ocrDenylist: parsed?.toggles?.ocrDenylist !== false
          },
          idleThresholdSec: Math.max(
            30,
            Math.min(3600, Math.round(Number(parsed?.idleThresholdSec ?? defaults.idleThresholdSec)))
          ),
          nudgeFeedback: {
            fair: Math.max(0, Math.floor(Number(parsed?.nudgeFeedback?.fair || 0))),
            notFair: Math.max(0, Math.floor(Number(parsed?.nudgeFeedback?.notFair || 0)))
          },
          teachMe: {
            asksTodayDate: typeof parsed?.teachMe?.asksTodayDate === 'string' ? parsed.teachMe.asksTodayDate : '',
            asksTodayCount: Math.max(0, Math.floor(Number(parsed?.teachMe?.asksTodayCount || 0))),
            lastAskAt: typeof parsed?.teachMe?.lastAskAt === 'number' ? parsed.teachMe.lastAskAt : null,
            snoozed: Array.isArray(parsed?.teachMe?.snoozed)
              ? parsed.teachMe.snoozed.slice(0, LEARN_CONFIG.teachMeMaxSnoozedEntries)
              : []
          },
          ocrDenylist: {
            customApps: Array.isArray(parsed?.ocrDenylist?.customApps)
              ? parsed.ocrDenylist.customApps.map((s: any) => sanitizePlainText(s).toLowerCase()).filter(Boolean).slice(0, 200)
              : [],
            disabledDefaults: Array.isArray(parsed?.ocrDenylist?.disabledDefaults)
              ? parsed.ocrDenylist.disabledDefaults.map((s: any) => sanitizePlainText(s).toLowerCase()).filter(Boolean).slice(0, 200)
              : []
          }
        };
        this.learnState = merged;
        return merged;
      }
    } catch (err) {
      logger.debug('[Learn] learn settings load unavailable; using defaults:', err);
    }
    this.learnState = defaults;
    return defaults;
  }

  public saveLearnSettings(partial: LearnSettingsPatch): LearnSettingsState {
    const cur = this.getLearnSettings();
    const updated: LearnSettingsState = {
      ...cur,
      ...partial,
      toggles: partial.toggles ? { ...cur.toggles, ...partial.toggles } : cur.toggles,
      nudgeFeedback: partial.nudgeFeedback
        ? { ...cur.nudgeFeedback, ...partial.nudgeFeedback }
        : cur.nudgeFeedback,
      teachMe: partial.teachMe ? { ...cur.teachMe, ...partial.teachMe } : cur.teachMe,
      ocrDenylist: partial.ocrDenylist
        ? { ...cur.ocrDenylist, ...partial.ocrDenylist }
        : cur.ocrDenylist
    };
    updated.idleThresholdSec = Math.max(30, Math.min(3600, Math.round(Number(updated.idleThresholdSec || 180))));
    this.learnState = updated;
    try {
      const db = getDb();
      db.prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(LEARN_KV_KEY, JSON.stringify(updated));
    } catch (err) {
      logger.warn('[Learn] Failed to save learn settings:', err);
    }
    this.emitChange(this.getCacheVersion());
    return updated;
  }

  public isFeatureEnabled(feature: keyof LearnToggles): boolean {
    const s = this.getLearnSettings();
    return Boolean(s.masterEnabled && s.toggles[feature]);
  }

  public getRulesState(): UserRulesStoreState {
    const state = this.ensureUserRulesLoaded();
    return {
      version: state.version,
      cacheVersion: state.cacheVersion,
      rules: state.rules.map((r) => {
        const pending = this.pendingHits.get(r.id);
        return pending
          ? { ...r, hits: r.hits + pending.count, lastHitAt: pending.lastHitAt }
          : { ...r };
      })
    };
  }

  public getCacheVersion(): number {
    return this.ensureUserRulesLoaded().cacheVersion;
  }

  public upsertRule(input: UpsertUserRuleInput, nowMs: number = Date.now()): UpsertUserRuleResult {
    const state = this.ensureUserRulesLoaded();
    const normalized = normalizeMatcher(input.matcher, input.scope);
    if (!normalized) {
      return { ok: false, error: strings.rules.emptyMatcher };
    }

    const existingIdx = state.rules.findIndex(
      (r) => r.scope === input.scope && r.matcher === normalized
    );

    if (existingIdx >= 0) {
      const updatedRule: UserRule = {
        ...state.rules[existingIdx],
        verdict: input.verdict
      };
      state.rules[existingIdx] = updatedRule;
      state.cacheVersion++;
      this.index.rebuild(state.rules);
      this.persistUserRulesState();
      this.emitChange(state.cacheVersion);
      return { ok: true, rule: { ...updatedRule }, replaced: true };
    }

    if (state.rules.length >= USER_RULES_CAP) {
      return { ok: false, error: strings.rules.capReached };
    }

    const created: UserRule = {
      id: generateRuleId(nowMs, this.nextIdCounter++),
      scope: input.scope,
      matcher: normalized,
      verdict: input.verdict,
      createdAt: nowMs,
      hits: 0,
      lastHitAt: null
    };

    state.rules.push(created);
    state.cacheVersion++;
    this.index.rebuild(state.rules);
    this.persistUserRulesState();
    this.emitChange(state.cacheVersion);
    return { ok: true, rule: { ...created }, replaced: false };
  }

  public updateRuleVerdict(id: string, verdict: UserRuleVerdict): UserRule | null {
    const state = this.ensureUserRulesLoaded();
    const rule = state.rules.find((r) => r.id === id);
    if (!rule) return null;
    if (rule.verdict === verdict) return { ...rule };
    rule.verdict = verdict;
    state.cacheVersion++;
    this.index.rebuild(state.rules);
    this.persistUserRulesState();
    this.emitChange(state.cacheVersion);
    return { ...rule };
  }

  public deleteRule(id: string): boolean {
    const state = this.ensureUserRulesLoaded();
    const idx = state.rules.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    state.rules.splice(idx, 1);
    this.pendingHits.delete(id);
    state.cacheVersion++;
    this.index.rebuild(state.rules);
    this.persistUserRulesState();
    this.emitChange(state.cacheVersion);
    return true;
  }

  public lookupRule(app: string, title: string, url?: string): UserRule | null {
    if (!this.isFeatureEnabled('userRules')) return null;
    this.ensureUserRulesLoaded();
    return this.index.lookup(app, title, url);
  }

  /**
   * Buffers a rule hit in RAM only (zero per-tick DB writes). Flushed at >= 30s intervals or on quit.
   */
  public recordRuleHit(ruleId: string, nowMs: number = Date.now()): void {
    if (this.lastHitsFlushAt === 0) {
      this.lastHitsFlushAt = nowMs;
    }
    const existing = this.pendingHits.get(ruleId);
    if (existing) {
      existing.count += 1;
      existing.lastHitAt = Math.max(existing.lastHitAt, nowMs);
    } else {
      this.pendingHits.set(ruleId, { count: 1, lastHitAt: nowMs });
    }
  }

  public getPendingHitsCount(): number {
    let sum = 0;
    for (const v of this.pendingHits.values()) sum += v.count;
    return sum;
  }

  /**
   * Flushes batched hit counts if at least 30 seconds elapsed since last flush.
   */
  public maybeFlushHits(nowMs: number = Date.now()): boolean {
    if (this.pendingHits.size === 0) return false;
    if (this.lastHitsFlushAt === 0) {
      this.lastHitsFlushAt = nowMs;
      return false;
    }
    if (nowMs - this.lastHitsFlushAt < LEARN_CONFIG.hitsFlushIntervalMs) {
      return false;
    }
    this.flushHitsNow(nowMs);
    return true;
  }

  /**
   * Synchronously flushes any buffered hit counts to SQLite settings KV (e.g. on app quit).
   */
  public flushHitsNow(nowMs: number = Date.now()): void {
    if (this.pendingHits.size === 0) {
      this.lastHitsFlushAt = nowMs;
      return;
    }
    const state = this.ensureUserRulesLoaded();
    let changed = false;
    for (const rule of state.rules) {
      const pending = this.pendingHits.get(rule.id);
      if (pending) {
        rule.hits += pending.count;
        rule.lastHitAt = Math.max(rule.lastHitAt || 0, pending.lastHitAt);
        changed = true;
      }
    }
    this.pendingHits.clear();
    this.lastHitsFlushAt = nowMs;
    if (changed) {
      this.index.rebuild(state.rules);
      this.persistUserRulesState();
    }
  }
}

export const learnStore = new LearnStore();
