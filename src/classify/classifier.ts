import fs from 'fs';
import path from 'path';
import defaultRulesJson from './rules.json';
import { getDb, onDataWipe } from '../db/database';
import { getSettings } from '../db/settings';
import { llmManager } from '../main/llm';
import { petStateMachine } from '../pet/petStateMachine';
import { logger } from '../main/logger';
import { learnStore, resolveUserRuleOverride } from '../main/learn';
import {
  ActivityCategory,
  ActivitySegment,
  CategoryBreakdownItem,
  HourlyFocusPoint
} from '../shared/types';

export interface ClassificationRule {
  category: ActivityCategory;
  apps?: string[];
  titleKeywords?: string[];
  urlPatterns?: string[];
}

interface CompiledRule {
  category: ActivityCategory;
  apps: string[];
  titleKeywords: string[];
  urlPatterns: string[];
}

export interface ClassificationResult {
  category: ActivityCategory;
  label: string;
  confidence: number;
  source: 'user-rule' | 'rule' | 'cache' | 'llm' | 'fallback';
  userVerdict?: 'on-goal' | 'drift';
  userRuleId?: string;
}

const VALID_CATEGORIES: Set<ActivityCategory> = new Set([
  'coding',
  'learning',
  'writing',
  'communication',
  'entertainment',
  'social',
  'browsing-unknown',
  'admin',
  'idle',
  'unknown'
]);

const LLM_ASSIGNABLE_CATEGORIES: Set<ActivityCategory> = new Set([
  'coding',
  'learning',
  'writing',
  'communication',
  'entertainment',
  'social',
  'browsing-unknown',
  'admin',
  'idle'
]);

export class Classifier {
  private rules: ClassificationRule[] = defaultRulesJson as ClassificationRule[];
  private compiledRules: CompiledRule[] = [];
  private rulesFilePath: string | null = null;
  private batchTimer: NodeJS.Timeout | null = null;
  private isProcessingBatch: boolean = false;
  private memCache = new Map<string, ClassificationResult>();
  private readonly maxMemCache = 500;

  constructor() {
    this.compileRules();
    onDataWipe(() => this.memCache.clear());
    learnStore.onChange(() => this.memCache.clear());
  }

  public clearCache(): void {
    this.memCache.clear();
  }

  private compileRules() {
    this.compiledRules = this.rules.map((r) => ({
      category: r.category,
      apps: (r.apps || []).map((a) => a.toLowerCase()),
      titleKeywords: (r.titleKeywords || []).map((k) => k.toLowerCase()),
      urlPatterns: (r.urlPatterns || []).map((u) => u.toLowerCase())
    }));
  }

  public initRules(userDataDir: string): string {
    const targetPath = path.join(userDataDir, 'rules.json');
    if (!fs.existsSync(targetPath)) {
      fs.writeFileSync(targetPath, JSON.stringify(defaultRulesJson, null, 2), 'utf-8');
    } else {
      try {
        const existing = JSON.parse(fs.readFileSync(targetPath, 'utf-8')) as ClassificationRule[];
        if (Array.isArray(existing)) {
          let changed = false;
          for (const def of defaultRulesJson as ClassificationRule[]) {
            const match = existing.find((r) => r.category === def.category);
            if (!match) {
              existing.push(def);
              changed = true;
            } else {
              for (const field of ['apps', 'titleKeywords', 'urlPatterns'] as const) {
                if (def[field]) {
                  match[field] = match[field] || [];
                  for (const val of def[field]!) {
                    if (!match[field]!.includes(val)) {
                      match[field]!.push(val);
                      changed = true;
                    }
                  }
                }
              }
            }
          }
          if (changed) {
            fs.writeFileSync(targetPath, JSON.stringify(existing, null, 2), 'utf-8');
          }
        }
      } catch (err) {
        logger.warn('[Classifier] Failed merging user rules.json; keeping existing:', err);
      }
    }
    this.rulesFilePath = targetPath;
    this.reloadRules();
    return targetPath;
  }

  public getRulesFilePath(): string | null {
    return this.rulesFilePath;
  }

  public getRules(): ClassificationRule[] {
    return this.rules;
  }

  public reloadRules(): void {
    if (!this.rulesFilePath || !fs.existsSync(this.rulesFilePath)) return;
    try {
      const raw = fs.readFileSync(this.rulesFilePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.rules = parsed as ClassificationRule[];
        this.compileRules();
      }
    } catch (err) {
      logger.warn('[Classifier] Failed to parse rules.json, keeping previous rules:', err);
    }
  }

  public saveRules(newRules: ClassificationRule[]): void {
    this.rules = newRules;
    this.compileRules();
    if (this.rulesFilePath) {
      fs.writeFileSync(this.rulesFilePath, JSON.stringify(newRules, null, 2), 'utf-8');
    }
  }

  public normalizeCacheKey(app: string, title: string): string {
    const cleanApp = (app || '').trim().toLowerCase().replace(/\.exe$/i, '');
    const cleanTitle = (title || '')
      .trim()
      .toLowerCase()
      .replace(/^[a-z]:\\(?:[^\\/]+\\)+/gi, '')
      .replace(/\s+/g, ' ')
      .slice(0, 80);
    return `${cleanApp}::${cleanTitle}`;
  }

  // 1. Precompiled rule-based classification (app / URL / title)
  public classifyByRule(app: string, title: string, url?: string): ClassificationResult | null {
    const lowerApp = (app || '').toLowerCase();
    const lowerTitle = (title || '').toLowerCase();
    const lowerUrl = (url || '').toLowerCase();

    for (const rule of this.compiledRules) {
      if (rule.apps.some((a) => lowerApp.includes(a))) {
        return {
          category: rule.category,
          label: `${rule.category}: ${app}`,
          confidence: 0.95,
          source: 'rule'
        };
      }
      if (lowerUrl && rule.urlPatterns.some((u) => lowerUrl.includes(u))) {
        return {
          category: rule.category,
          label: `${rule.category}: ${title.slice(0, 40) || url}`,
          confidence: 0.93,
          source: 'rule'
        };
      }
      if (rule.titleKeywords.some((k) => lowerTitle.includes(k))) {
        return {
          category: rule.category,
          label: `${rule.category}: ${title.slice(0, 40)}`,
          confidence: 0.9,
          source: 'rule'
        };
      }
    }
    return null;
  }

  // 2. Cache lookup (bounded in-memory cache in front of SQLite)
  public classifyByCache(app: string, title: string): ClassificationResult | null {
    const key = this.normalizeCacheKey(app, title);
    const memHit = this.memCache.get(key);
    if (memHit) return memHit;

    try {
      const db = getDb();
      const row = db
        .prepare<{ category: string; label: string; confidence: number }>(
          'SELECT category, label, confidence FROM classification_cache WHERE cache_key = ?'
        )
        .get(key);
      if (row && VALID_CATEGORIES.has(row.category as ActivityCategory)) {
        const res: ClassificationResult = {
          category: row.category as ActivityCategory,
          label: row.label,
          confidence: row.confidence,
          source: 'cache'
        };
        if (this.memCache.size >= this.maxMemCache) {
          const oldest = this.memCache.keys().next().value;
          if (oldest !== undefined) this.memCache.delete(oldest);
        }
        this.memCache.set(key, res);
        return res;
      }
    } catch (err) {
      logger.debug('[Classifier] Cache lookup skipped:', err);
    }
    return null;
  }

  public saveToCache(app: string, title: string, category: ActivityCategory, label: string, confidence: number) {
    try {
      const db = getDb();
      const key = this.normalizeCacheKey(app, title);
      db.prepare(`
        INSERT INTO classification_cache (cache_key, category, label, confidence)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
          category = excluded.category,
          label = excluded.label,
          confidence = excluded.confidence
      `).run(key, category, label, confidence);
      this.memCache.set(key, { category, label, confidence, source: 'cache' });
    } catch (err) {
      logger.warn('[Classifier] Failed to save to cache:', err);
    }
  }

  /**
   * Classifies a window synchronously by precedence:
   * 1. User rule (`settings.userRules`, O(1)/O(k))
   * 2. Built-in / user-edited `rules.json`
   * 3. Normalized `classification_cache`
   * 4. Fallback `'browsing-unknown'`
   */
  public quickClassify(app: string, title: string, url?: string, nowMs: number = Date.now()): ClassificationResult {
    const fromUserRule = resolveUserRuleOverride(app, title, url, null, nowMs, true);
    if (fromUserRule) return fromUserRule;

    const fromRule = this.classifyByRule(app, title, url);
    if (fromRule) return fromRule;

    const fromCache = this.classifyByCache(app, title);
    if (fromCache) return fromCache;

    return {
      category: 'browsing-unknown',
      label: `${app}: ${title}`.slice(0, 60),
      confidence: 0.3,
      source: 'fallback'
    };
  }

  public start() {
    if (this.batchTimer) return;
    this.batchTimer = setInterval(() => {
      this.processUnknownBatch().catch((err) => {
        logger.error('[Classifier] Batch error:', err);
      });
    }, 5 * 60 * 1000);
    if (this.batchTimer.unref) this.batchTimer.unref();
  }

  public stop() {
    if (this.batchTimer) {
      clearInterval(this.batchTimer);
      this.batchTimer = null;
    }
  }

  public static validateBatchResponse(raw: any): Array<{
    id: number;
    category: ActivityCategory;
    activity_label: string;
    confidence: number;
  }> | null {
    if (!raw || typeof raw !== 'object') return null;

    let candidate: any = null;
    if (Array.isArray(raw)) {
      candidate = raw;
    } else if (Array.isArray(raw.items)) {
      candidate = raw.items;
    } else if (Array.isArray(raw.classifications)) {
      candidate = raw.classifications;
    } else if (Array.isArray(raw.results)) {
      candidate = raw.results;
    }

    if (!Array.isArray(candidate) || candidate.length === 0) {
      return null;
    }

    const validated: Array<{
      id: number;
      category: ActivityCategory;
      activity_label: string;
      confidence: number;
    }> = [];

    for (const item of candidate) {
      if (
        !item ||
        typeof item.id !== 'number' ||
        typeof item.category !== 'string' ||
        !LLM_ASSIGNABLE_CATEGORIES.has(item.category as ActivityCategory)
      ) {
        continue;
      }
      validated.push({
        id: item.id,
        category: item.category as ActivityCategory,
        activity_label:
          typeof item.activity_label === 'string' && item.activity_label.trim()
            ? item.activity_label.trim().slice(0, 80)
            : item.category,
        confidence: typeof item.confidence === 'number' ? Math.max(0, Math.min(1, item.confidence)) : 0.7
      });
    }

    return validated.length > 0 ? validated : null;
  }

  public async processUnknownBatch(): Promise<number> {
    if (this.isProcessingBatch) return 0;
    this.isProcessingBatch = true;
    petStateMachine.setThinking(true);

    try {
      const db = getDb();
      const settings = getSettings();

      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      const rows = db
        .prepare<{ id: number; app: string; title: string; ocr_snippet: string }>(`
          SELECT id, app, title, ocr_snippet
          FROM segments
          WHERE category = 'browsing-unknown' AND start_ts >= ?
          ORDER BY id ASC
        `)
        .all(cutoff);

      if (!rows || rows.length === 0) {
        return 0;
      }

      const stillUnknown: typeof rows = [];
      for (const r of rows) {
        const hit =
          resolveUserRuleOverride(r.app, r.title, undefined, null, Date.now(), false) ||
          this.classifyByRule(r.app, r.title) ||
          this.classifyByCache(r.app, r.title);
        if (hit) {
          db.prepare('UPDATE segments SET category = ?, label = ? WHERE id = ?').run(hit.category, hit.label, r.id);
        } else {
          stillUnknown.push(r);
        }
      }

      if (stillUnknown.length === 0) return 0;

      const groups = new Map<string, { rep: (typeof rows)[0]; ids: number[] }>();
      for (const r of stillUnknown) {
        const key = this.normalizeCacheKey(r.app, r.title);
        const existing = groups.get(key);
        if (existing) {
          existing.ids.push(r.id);
          if (!existing.rep.ocr_snippet && r.ocr_snippet) {
            existing.rep.ocr_snippet = r.ocr_snippet;
          }
        } else {
          groups.set(key, { rep: { ...r }, ids: [r.id] });
        }
      }

      const items = Array.from(groups.values()).map(({ rep }) => ({
        id: rep.id,
        app: rep.app,
        title: rep.title,
        ...(settings.titlesOnlyMode ? {} : { ocr_snippet: (rep.ocr_snippet || '').slice(0, 300) })
      }));

      const prompt = `Classify each computer activity segment into exactly one allowed category:
Allowed categories: coding, learning, writing, communication, entertainment, social, browsing-unknown, admin, idle.

Respond ONLY with a strict JSON object containing an "items" array:
{
  "items": [
    { "id": <number>, "category": "<one_of_allowed>", "activity_label": "<concise label, max 8 words>", "confidence": <0.0 to 1.0> }
  ]
}

Items:
${JSON.stringify(items, null, 2)}`;

      const messages = [
        {
          role: 'system',
          content: 'You are an activity classifier. Output a strict JSON object with key "items" only.'
        },
        {
          role: 'user',
          content: prompt
        }
      ];

      let validatedItems: ReturnType<typeof Classifier.validateBatchResponse> = null;
      let providerReturnedResponse = false;

      for (let attempt = 1; attempt <= 2; attempt++) {
        const raw = await llmManager.chatJSON(messages, null, {
          model: settings.classifyModel,
          timeoutMs: 20000,
          payloadType: 'classify'
        });

        if (raw === null) {
          return 0;
        }

        providerReturnedResponse = true;
        validatedItems = Classifier.validateBatchResponse(raw);
        if (validatedItems) {
          break;
        }
      }

      if (!validatedItems) {
        if (providerReturnedResponse) {
          for (const r of stillUnknown) {
            db.prepare("UPDATE segments SET category = 'unknown' WHERE id = ?").run(r.id);
          }
        }
        return 0;
      }

      let updatedCount = 0;
      const byRepId = new Map<number, { rep: (typeof rows)[0]; ids: number[] }>();
      for (const group of groups.values()) {
        byRepId.set(group.rep.id, group);
      }

      for (const res of validatedItems) {
        const group = byRepId.get(res.id);
        if (!group) continue;

        for (const segId of group.ids) {
          db.prepare('UPDATE segments SET category = ?, label = ? WHERE id = ?').run(
            res.category,
            res.activity_label,
            segId
          );
          updatedCount++;
        }

        this.saveToCache(group.rep.app, group.rep.title, res.category, res.activity_label, res.confidence);
      }

      return updatedCount;
    } finally {
      this.isProcessingBatch = false;
      petStateMachine.setThinking(false);
    }
  }

  public computeHourlyFocusScore(
    startTs: number,
    endTs: number,
    goalCategories: ActivityCategory[],
    goalApps: string[] = []
  ): { focusScore: number; activeMinutes: number; switchCount: number } {
    const db = getDb();
    const rows = db
      .prepare<{ category: string; app: string; start_ts: number; end_ts: number }>(`
        SELECT category, app, start_ts, end_ts
        FROM segments
        WHERE end_ts >= ? AND +start_ts <= ? AND category != 'idle'
        ORDER BY +start_ts ASC
      `)
      .all(startTs, endTs);

    if (!rows || rows.length === 0) {
      return { focusScore: 0, activeMinutes: 0, switchCount: 0 };
    }

    let totalActiveMs = 0;
    let goalAlignedMs = 0;
    let switchCount = 0;
    let lastApp = '';
    const lowerApps = goalApps.map((a) => a.toLowerCase());

    for (const seg of rows) {
      const segStart = Math.max(seg.start_ts, startTs);
      const segEnd = Math.min(seg.end_ts, endTs);
      const dur = Math.max(0, segEnd - segStart);
      totalActiveMs += dur;

      const appMatch = lowerApps.some((a) => (seg.app || '').toLowerCase().includes(a));
      if (goalCategories.includes(seg.category as ActivityCategory) || appMatch) {
        goalAlignedMs += dur;
      }

      if (dur >= 10000) {
        if (lastApp && lastApp !== seg.app) {
          switchCount++;
        }
        lastApp = seg.app;
      }
    }

    if (totalActiveMs === 0) {
      return { focusScore: 0, activeMinutes: 0, switchCount: 0 };
    }

    const share = goalAlignedMs / totalActiveMs;
    const switchPenalty = Math.min(25, switchCount * 2);
    const rawScore = Math.round(share * 100 - switchPenalty);
    const focusScore = Math.max(0, Math.min(100, rawScore));

    return {
      focusScore,
      activeMinutes: Math.round(totalActiveMs / 60000),
      switchCount
    };
  }

  public computeDayBreakdown(
    dateStr: string,
    goalCategories: ActivityCategory[],
    goalApps: string[] = []
  ): { hourlyFocus: HourlyFocusPoint[]; categoryBreakdown: CategoryBreakdownItem[] } {
    const db = getDb();
    const startOfDay = new Date(`${dateStr}T00:00:00`).getTime();
    const endOfDay = new Date(`${dateStr}T23:59:59.999`).getTime();

    const rows = db
      .prepare<{ category: string; app: string; start_ts: number; end_ts: number }>(`
        SELECT category, app, start_ts, end_ts
        FROM segments
        WHERE end_ts >= ? AND +start_ts <= ? AND category != 'idle'
        ORDER BY +start_ts ASC
      `)
      .all(startOfDay, endOfDay);

    const catMs = new Map<ActivityCategory, number>();
    let totalActiveMs = 0;
    const lowerApps = goalApps.map((a) => a.toLowerCase());

    const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      totalMs: 0,
      goalMs: 0,
      switchCount: 0,
      lastApp: ''
    }));

    for (const seg of rows) {
      const s = Math.max(seg.start_ts, startOfDay);
      const e = Math.min(seg.end_ts, endOfDay);
      const dur = Math.max(0, e - s);
      if (dur === 0) continue;

      const cat = (seg.category as ActivityCategory) || 'browsing-unknown';
      catMs.set(cat, (catMs.get(cat) || 0) + dur);
      totalActiveMs += dur;

      const isGoalAligned =
        goalCategories.includes(cat) ||
        lowerApps.some((a) => (seg.app || '').toLowerCase().includes(a));

      const h = new Date(s).getHours();
      const bucket = hourBuckets[h];
      if (bucket) {
        bucket.totalMs += dur;
        if (isGoalAligned) bucket.goalMs += dur;
        if (bucket.lastApp && bucket.lastApp !== seg.app) {
          bucket.switchCount++;
        }
        bucket.lastApp = seg.app;
      }
    }

    const hourlyFocus: HourlyFocusPoint[] = hourBuckets
      .filter((b) => b.totalMs > 0)
      .map((b) => {
        const share = b.goalMs / b.totalMs;
        const penalty = Math.min(25, b.switchCount * 2);
        return {
          hour: b.hour,
          focusScore: Math.max(0, Math.min(100, Math.round(share * 100 - penalty))),
          activeMinutes: Math.max(1, Math.round(b.totalMs / 60000)),
          switchCount: b.switchCount
        };
      });

    const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catMs.entries())
      .map(([category, durationMs]) => ({
        category,
        durationMs,
        percentage: totalActiveMs > 0 ? Math.round((durationMs / totalActiveMs) * 100) : 0
      }))
      .sort((a, b) => b.durationMs - a.durationMs);

    return { hourlyFocus, categoryBreakdown };
  }

  /**
   * Computes today's recent segments (DESC, limit 200), overall focus score,
   * active minutes, switch count, hourly focus bars, and category breakdown
   * in a single SQLite pass and a single JS loop.
   */
  public computeTodaySummaryFromDb(
    dateStr: string,
    goalCategories: ActivityCategory[],
    goalApps: string[] = [],
    liveSegment?: ActivitySegment | null
  ): {
    segments: ActivitySegment[];
    focusScore: number;
    activeMinutes: number;
    switchCount: number;
    hourlyFocus: HourlyFocusPoint[];
    categoryBreakdown: CategoryBreakdownItem[];
  } {
    const db = getDb();
    const startOfDay = new Date(`${dateStr}T00:00:00`).getTime();
    const endOfDay = new Date(`${dateStr}T23:59:59.999`).getTime();
    const rows = db
      .prepare<ActivitySegment>(`
        SELECT id, start_ts, end_ts, app, title, category, label
        FROM segments
        WHERE end_ts >= ? AND +start_ts <= ?
        ORDER BY +start_ts ASC
      `)
      .all(startOfDay, endOfDay);

    if (liveSegment && liveSegment.id && rows.length > 0) {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].id === liveSegment.id) {
          rows[i] = { ...rows[i], end_ts: Math.max(rows[i].end_ts, liveSegment.end_ts) };
          break;
        }
      }
    }

    const goalCatSet = new Set<ActivityCategory>(goalCategories);
    const lowerApps = goalApps.map((a) => a.toLowerCase());
    const hasAppFilter = lowerApps.length > 0;
    const catMs = new Map<ActivityCategory, number>();
    let totalActiveMs = 0;
    let totalGoalAlignedMs = 0;
    let totalSwitchCount = 0;
    let lastActiveApp = '';

    const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      totalMs: 0,
      goalMs: 0,
      switchCount: 0,
      lastApp: ''
    }));

    for (let i = 0; i < rows.length; i++) {
      const seg = rows[i];
      if (seg.category === 'idle') continue;
      const s = Math.max(seg.start_ts, startOfDay);
      const e = Math.min(seg.end_ts, endOfDay);
      const dur = Math.max(0, e - s);
      if (dur === 0) continue;

      const cat = (seg.category as ActivityCategory) || 'browsing-unknown';
      catMs.set(cat, (catMs.get(cat) || 0) + dur);
      totalActiveMs += dur;

      let isGoalAligned = goalCatSet.has(cat);
      if (!isGoalAligned && hasAppFilter) {
        const lowerSegApp = (seg.app || '').toLowerCase();
        for (let j = 0; j < lowerApps.length; j++) {
          if (lowerSegApp.includes(lowerApps[j])) {
            isGoalAligned = true;
            break;
          }
        }
      }
      if (isGoalAligned) totalGoalAlignedMs += dur;

      if (dur >= 10000) {
        if (lastActiveApp && lastActiveApp !== seg.app) {
          totalSwitchCount++;
        }
        lastActiveApp = seg.app;
      }

      const h = new Date(s).getHours();
      const bucket = hourBuckets[h];
      if (bucket) {
        bucket.totalMs += dur;
        if (isGoalAligned) bucket.goalMs += dur;
        if (dur >= 10000) {
          if (bucket.lastApp && bucket.lastApp !== seg.app) {
            bucket.switchCount++;
          }
          bucket.lastApp = seg.app;
        }
      }
    }

    const activeHours = Math.max(1, totalActiveMs / 3600000);
    const dailySwitchPenalty = Math.min(25, Math.round((totalSwitchCount / activeHours) * 2));
    const focusScore =
      totalActiveMs > 0
        ? Math.max(0, Math.min(100, Math.round((totalGoalAlignedMs / totalActiveMs) * 100 - dailySwitchPenalty)))
        : 0;

    const hourlyFocus: HourlyFocusPoint[] = [];
    for (let h = 0; h < 24; h++) {
      const b = hourBuckets[h];
      if (b.totalMs > 0) {
        const share = b.goalMs / b.totalMs;
        const penalty = Math.min(25, b.switchCount * 2);
        hourlyFocus.push({
          hour: b.hour,
          focusScore: Math.max(0, Math.min(100, Math.round(share * 100 - penalty))),
          activeMinutes: Math.max(1, Math.round(b.totalMs / 60000)),
          switchCount: b.switchCount
        });
      }
    }

    const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catMs.entries())
      .map(([category, durationMs]) => ({
        category,
        durationMs,
        percentage: totalActiveMs > 0 ? Math.round((durationMs / totalActiveMs) * 100) : 0
      }))
      .sort((a, b) => b.durationMs - a.durationMs);

    const recentSegments: ActivitySegment[] = [];
    const limitStart = Math.max(0, rows.length - 200);
    for (let i = rows.length - 1; i >= limitStart; i--) {
      recentSegments.push(rows[i]);
    }

    return {
      segments: recentSegments,
      focusScore,
      activeMinutes: Math.round(totalActiveMs / 60000),
      switchCount: totalSwitchCount,
      hourlyFocus,
      categoryBreakdown
    };
  }
}

export const classifier = new Classifier();
