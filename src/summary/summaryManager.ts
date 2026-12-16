import { getDb } from '../db/database';
import { getSettings } from '../db/settings';
import { llmManager, type LLMManager } from '../main/llm';
import { classifier } from '../classify/classifier';
import { goalManager } from '../goals/goalManager';
import { petStateMachine } from '../pet/petStateMachine';
import { logger } from '../main/logger';
import {
  DailySummaryData,
  Goal,
  OpenUiHostBindings,
  OpenUiStreamEvent,
  WeeklyReviewData
} from '../shared/types';
import { getLocalDateString, getPreviousLocalDateString } from '../shared/date';
import { aggregateDaySegments, buildTemplateDailySummary, type DayAggregates } from './summaryAggregator';
type OpenUiModule = typeof import('../shared/openui');
let cachedOpenUi: OpenUiModule | null = null;
function loadOpenUi(): OpenUiModule {
  if (!cachedOpenUi) {
    cachedOpenUi = require('../shared/openui') as OpenUiModule;
  }
  return cachedOpenUi;
}

export interface GenerateOpenUiOptions {
  dateStr?: string;
  isCatchup?: boolean;
  manualRegenerate?: boolean;
  requestId?: string;
  signal?: AbortSignal;
  onChunk?: (event: OpenUiStreamEvent) => void;
  llm?: Pick<LLMManager, 'streamOpenUiText'>;
  nowMs?: number;
}

const REGEN_QUOTA_KEY = 'openui_regen_quota';

export class SummaryManager {
  private schedulerTimer: NodeJS.Timeout | null = null;
  private activeRequests = new Map<string, AbortController>();

  public cancelGeneration(requestId?: string): boolean {
    if (requestId && this.activeRequests.has(requestId)) {
      this.activeRequests.get(requestId)!.abort();
      this.activeRequests.delete(requestId);
      return true;
    }
    if (!requestId && this.activeRequests.size > 0) {
      for (const ctrl of this.activeRequests.values()) {
        ctrl.abort();
      }
      this.activeRequests.clear();
      return true;
    }
    return false;
  }

  public getDailyRegenCount(todayDate: string = getLocalDateString()): number {
    try {
      const db = getDb();
      const row = db
        .prepare<{ value: string }>('SELECT value FROM settings WHERE key = ?')
        .get(REGEN_QUOTA_KEY);
      if (!row?.value) return 0;
      const parsed = JSON.parse(row.value);
      return parsed?.date === todayDate ? Math.max(0, Number(parsed.count) || 0) : 0;
    } catch {
      return 0;
    }
  }

  private incrementDailyRegenCount(todayDate: string): number {
    const next = this.getDailyRegenCount(todayDate) + 1;
    try {
      const db = getDb();
      db.prepare(`
        INSERT INTO settings (key, value)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run(REGEN_QUOTA_KEY, JSON.stringify({ date: todayDate, count: next }));
    } catch (err) {
      logger.debug('[Summary] Could not persist regen quota:', err);
    }
    return next;
  }

  private getGoalsForDate(dateStr: string): Array<Pick<Goal, 'text' | 'done'>> {
    try {
      const db = getDb();
      const rows = db
        .prepare<{ text: string; done: number }>('SELECT text, done FROM goals WHERE date = ? ORDER BY id ASC')
        .all(dateStr);
      return rows.map((r) => ({ text: r.text, done: Boolean(r.done) }));
    } catch {
      return [];
    }
  }

  public buildOpenUiBindingsForDate(dateStr: string, existingAggr?: DayAggregates): OpenUiHostBindings {
    const aggr = existingAggr || aggregateDaySegments(dateStr);
    const targets = goalManager.getActiveOnGoalTargets();
    let focusScore = 0;
    try {
      focusScore = classifier.computeTodaySummaryFromDb(dateStr, targets.categories, targets.apps, null).focusScore;
    } catch {
      const prod =
        (aggr.category_times.coding || 0) +
        (aggr.category_times.learning || 0) +
        (aggr.category_times.writing || 0);
      focusScore = aggr.total_active_ms > 0 ? Math.round((prod / aggr.total_active_ms) * 100) : 0;
    }
    const profile = petStateMachine.getProfile();
    const goals = this.getGoalsForDate(dateStr);
    const moodVal = typeof profile.mood === 'number' ? profile.mood : 100;
    const petMoodLabel = moodVal >= 80 ? 'Thriving' : moodVal >= 50 ? 'Steady' : 'Cozy';

    return loadOpenUi().buildOpenUiHostBindings({
      aggr,
      focusScore,
      goals,
      petName: profile.name || 'Mochi',
      petMoodLabel
    });
  }

  private ensureOpenUiAttached(summary: DailySummaryData): DailySummaryData {
    if (summary.openui?.lang && summary.openui?.hostBindings) {
      return {
        ...summary,
        openui: {
          ...summary.openui,
          regenCountDate: getLocalDateString(),
          regenCount: this.getDailyRegenCount(getLocalDateString())
        }
      };
    }

    const aggrFromSummary: DayAggregates = {
      date: summary.date,
      total_active_ms: summary.aggregates?.total_active_ms || 0,
      meeting_count: summary.openui?.hostBindings?.$meetingCount || 0,
      category_times: (summary.aggregates?.category_times as any) || {},
      top_apps: summary.aggregates?.top_apps || [],
      longest_focus_streak_min: summary.aggregates?.longest_focus_streak_min || 0,
      context_switches: summary.aggregates?.context_switches || 0,
      goal_progress: summary.aggregates?.goal_progress ?? 100,
      best_hour: summary.aggregates?.best_hour ?? 10,
      worst_hour: summary.aggregates?.worst_hour ?? 15,
      notable_labels: []
    };
    const { buildDeterministicOpenUiRecap, computeOpenUiSourceHash } = loadOpenUi();
    const bindings = this.buildOpenUiBindingsForDate(summary.date, aggrFromSummary);
    const lang = buildDeterministicOpenUiRecap(bindings, summary);
    const sourceHash = computeOpenUiSourceHash(bindings);
    const today = getLocalDateString();

    return {
      ...summary,
      openui: {
        lang,
        hostBindings: bindings,
        sourceHash,
        status: 'fallback',
        fallbackReason: 'legacy_v107_synthesized',
        regenCountDate: today,
        regenCount: this.getDailyRegenCount(today),
        generatedAtTs: Date.now()
      }
    };
  }

  public start() {
    if (this.schedulerTimer) return;
    this.schedulerTimer = setInterval(() => {
      this.checkNightlyTrigger();
    }, 60 * 1000);
    if (this.schedulerTimer.unref) this.schedulerTimer.unref();
  }

  public stop() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.cancelGeneration();
  }

  public async checkCatchupOnLaunch(nowMs: number = Date.now()): Promise<DailySummaryData | null> {
    const yesterday = getPreviousLocalDateString(nowMs);
    const db = getDb();
    const existing = db.prepare('SELECT date FROM daily_summaries WHERE date = ?').get(yesterday);
    if (!existing) {
      const startOfDay = new Date(`${yesterday}T00:00:00`).getTime();
      const endOfDay = new Date(`${yesterday}T23:59:59.999`).getTime();
      const seg = db
        .prepare('SELECT id FROM segments WHERE start_ts >= ? AND start_ts <= ? LIMIT 1')
        .get(startOfDay, endOfDay);
      if (seg) {
        logger.info(`[Summary] Generating catch-up summary for yesterday (${yesterday})...`);
        return await this.generateDailySummary(yesterday, true);
      }
    }
    return null;
  }

  private async checkNightlyTrigger() {
    const settings = getSettings();
    const targetTime = settings.summaryTime || '22:00';
    const [targetH, targetM] = targetTime.split(':').map(Number);
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const targetMins = (targetH || 22) * 60 + (targetM || 0);

    // Trigger at or after summaryTime if today hasn't been summarized yet
    if (nowMins >= targetMins) {
      const today = getLocalDateString(now);
      const db = getDb();
      const existing = db.prepare('SELECT date FROM daily_summaries WHERE date = ?').get(today);
      if (!existing) {
        logger.info(`[Summary] Scheduled nightly summary triggering for ${today} (configured ${targetTime})`);
        await this.generateDailySummary(today, false);
      }
    }
  }

  public getDailySummary(dateStr: string): DailySummaryData | null {
    const db = getDb();
    const row = db.prepare<{ json: string }>('SELECT json FROM daily_summaries WHERE date = ?').get(dateStr);
    if (!row) return null;
    try {
      const parsed = JSON.parse(row.json) as DailySummaryData;
      return this.ensureOpenUiAttached(parsed);
    } catch {
      return null;
    }
  }

  public async generateDailySummary(dateStr: string, isCatchup: boolean = false): Promise<DailySummaryData> {
    return await this.generateOpenUiSummary({ dateStr, isCatchup, manualRegenerate: false });
  }

  private extractSummaryFieldsFromOpenUi(lang: string, base: DailySummaryData): DailySummaryData {
    try {
      const parsed = loadOpenUi().getHeadlessOpenUiParser().parse(lang);
      if (!parsed.root) return base;
      const wins: string[] = [];
      const time_sinks: string[] = [];
      let petMsg = base.pet_message;
      let nextStep = base.one_experiment_for_tomorrow;

      const walk = (node: any) => {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'element') {
          if (node.typeName === 'Callout' && typeof node.props?.text === 'string') {
            if (node.props.tone === 'win') wins.push(node.props.text);
            else if (node.props.tone === 'drift') time_sinks.push(node.props.text);
          } else if (node.typeName === 'PetSays' && typeof node.props?.text === 'string') {
            petMsg = node.props.text;
          } else if (node.typeName === 'NextStepCard' && typeof node.props?.text === 'string') {
            nextStep = node.props.text;
          }
          for (const val of Object.values(node.props || {})) {
            if (Array.isArray(val)) val.forEach(walk);
            else walk(val);
          }
        }
      };
      walk(parsed.root);

      return {
        ...base,
        wins: wins.length > 0 ? wins.slice(0, 3) : base.wins,
        time_sinks: time_sinks.length > 0 ? time_sinks.slice(0, 2) : base.time_sinks,
        one_experiment_for_tomorrow: nextStep,
        pet_message: petMsg
      };
    } catch {
      return base;
    }
  }

  public async generateOpenUiSummary(opts: GenerateOpenUiOptions = {}): Promise<DailySummaryData> {
    const nowMs = opts.nowMs ?? Date.now();
    const today = getLocalDateString(nowMs);
    const dateStr = opts.dateStr || today;
    const isCatchup = Boolean(opts.isCatchup);
    const requestId = opts.requestId || `openui-${dateStr}-${nowMs}`;
    const llm = opts.llm || llmManager;

    const openui = loadOpenUi();
    if (opts.manualRegenerate) {
      const used = this.getDailyRegenCount(today);
      if (used >= openui.OPENUI_CAPS.MAX_DAILY_MANUAL_REGENS) {
        const existing = this.getDailySummary(dateStr);
        if (existing) {
          throw new Error(
            `Daily regenerate limit (${openui.OPENUI_CAPS.MAX_DAILY_MANUAL_REGENS}/day) reached to protect your Groq quota.`
          );
        }
        throw new Error(
          `Daily regenerate limit (${openui.OPENUI_CAPS.MAX_DAILY_MANUAL_REGENS}/day) reached.`
        );
      }
    }

    const controller = new AbortController();
    const onParentAbort = () => controller.abort();
    if (opts.signal) {
      if (opts.signal.aborted) controller.abort();
      else opts.signal.addEventListener('abort', onParentAbort, { once: true });
    }
    this.activeRequests.set(requestId, controller);

    petStateMachine.setThinking(true);
    try {
      const aggr = aggregateDaySegments(dateStr);
      const templateFallback = buildTemplateDailySummary(aggr, isCatchup);
      const bindings = this.buildOpenUiBindingsForDate(dateStr, aggr);
      const sourceHash = openui.computeOpenUiSourceHash(bindings);
      const deterministicLang = openui.buildDeterministicOpenUiRecap(bindings, templateFallback);

      let finalLang = deterministicLang;
      let status: 'valid' | 'fallback' = 'fallback';
      let fallbackReason: string | undefined = 'deterministic_template';
      let modelUsed: string | undefined;

      if (aggr.total_active_ms < 60000) {
        fallbackReason = 'minimal_activity';
      } else {
        const settings = getSettings();
        const messages = [
          { role: 'system', content: openui.buildOpenUiSystemPrompt() },
          { role: 'user', content: openui.buildOpenUiUserPrompt(bindings, aggr.notable_labels) }
        ];

        try {
          const streamed = await llm.streamOpenUiText(
            messages,
            {
              model: settings.summaryModel,
              timeoutMs: openui.OPENUI_CAPS.LLM_TIMEOUT_MS,
              signal: controller.signal,
              isSummary: true,
              payloadType: 'summary'
            },
            (delta, fullText) => {
              opts.onChunk?.({
                requestId,
                date: dateStr,
                delta,
                lang: openui.stripOpenUiCodeFences(fullText),
                hostBindings: bindings,
                done: false
              });
            }
          );

          if (!streamed) {
            fallbackReason = 'offline_or_no_key';
          } else {
            modelUsed = streamed.model;
            const validation = openui.validateOpenUiProgram(streamed.text, bindings);
            if (validation.valid) {
              finalLang = validation.lang;
              status = 'valid';
              fallbackReason = undefined;
            } else {
              fallbackReason = validation.reason || 'validation_failed';
              logger.warn(`[Summary] OpenUI rejected LLM output (${fallbackReason}); using deterministic template.`);
            }
          }
        } catch (err: any) {
          if (controller.signal.aborted) {
            throw err;
          }
          const msg = String(err?.message || 'stream_error');
          if (err?.isRateLimited || err?.status === 429) {
            fallbackReason = 'rate_limited_429';
          } else if (/timed out/i.test(msg)) {
            fallbackReason = 'timeout_20s';
          } else {
            fallbackReason = 'stream_error';
          }
          logger.warn(`[Summary] OpenUI stream failed (${fallbackReason}):`, msg);
        }
      }

      if (controller.signal.aborted) {
        throw new Error('OpenUI generation cancelled.');
      }

      const regenCount = opts.manualRegenerate
        ? this.incrementDailyRegenCount(today)
        : this.getDailyRegenCount(today);

      const enrichedBase =
        status === 'valid' ? this.extractSummaryFieldsFromOpenUi(finalLang, templateFallback) : templateFallback;

      const result: DailySummaryData = {
        ...enrichedBase,
        openui: {
          lang: finalLang,
          hostBindings: bindings,
          sourceHash,
          status,
          fallbackReason,
          model: modelUsed,
          regenCountDate: today,
          regenCount,
          generatedAtTs: nowMs
        }
      };

      this.saveDailySummary(dateStr, result, nowMs);
      petStateMachine.showSpeechBubble(result.pet_message, 8000);
      opts.onChunk?.({
        requestId,
        date: dateStr,
        lang: finalLang,
        hostBindings: bindings,
        done: true,
        status,
        fallbackReason,
        summary: result
      });
      return result;
    } finally {
      this.activeRequests.delete(requestId);
      if (opts.signal) {
        opts.signal.removeEventListener('abort', onParentAbort);
      }
      petStateMachine.setThinking(false);
    }
  }

  private saveDailySummary(dateStr: string, summary: DailySummaryData, createdTs: number = Date.now()) {
    const db = getDb();
    db.prepare(`
      INSERT INTO daily_summaries (date, json, created_ts)
      VALUES (?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        json = excluded.json,
        created_ts = excluded.created_ts
    `).run(dateStr, JSON.stringify(summary), createdTs);
  }

  public getWeeklyReview(): WeeklyReviewData {
    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;
    const thisWeekStart = now - 7 * oneDay;
    const lastWeekStart = now - 14 * oneDay;

    const db = getDb();

    const thisWeekRows = db
      .prepare(`
        SELECT start_ts, category, (end_ts - start_ts) as dur
        FROM segments
        WHERE start_ts >= ? AND start_ts < ? AND category != 'idle'
      `)
      .all(thisWeekStart, now);

    const lastWeekRows = db
      .prepare(`
        SELECT start_ts, category, (end_ts - start_ts) as dur
        FROM segments
        WHERE start_ts >= ? AND start_ts < ? AND category != 'idle'
      `)
      .all(lastWeekStart, thisWeekStart);

    const calcWeek = (rows: any[]) => {
      let totalMs = 0;
      let focusedMs = 0;
      let morningCodingMs = 0;
      const cats = new Map<string, number>();

      for (const r of rows) {
        const d = Number(r.dur) || 0;
        totalMs += d;
        cats.set(r.category, (cats.get(r.category) || 0) + d);
        if (['coding', 'writing', 'learning'].includes(r.category)) {
          focusedMs += d;
          const h = new Date(r.start_ts).getHours();
          if (h >= 6 && h < 12) morningCodingMs += d;
        }
      }

      let topCat = 'None';
      let maxCatDur = -1;
      for (const [c, d] of cats.entries()) {
        if (d > maxCatDur) {
          maxCatDur = d;
          topCat = c;
        }
      }

      return {
        total_active_hours: Number((totalMs / 3600000).toFixed(1)),
        avg_focus_score: totalMs > 0 ? Math.round((focusedMs / totalMs) * 100) : 0,
        top_category: topCat,
        morning_coding_hours: Number((morningCodingMs / 3600000).toFixed(1))
      };
    };

    const this_week = calcWeek(thisWeekRows);
    const last_week = calcWeek(lastWeekRows);

    const insights: string[] = [];
    if (this_week.total_active_hours >= last_week.total_active_hours) {
      insights.push(
        `Active hours grew by ${(this_week.total_active_hours - last_week.total_active_hours).toFixed(1)}h compared to last week.`
      );
    } else {
      insights.push(
        `Logged ${(last_week.total_active_hours - this_week.total_active_hours).toFixed(1)}h fewer active hours — good rest balance.`
      );
    }

    if (this_week.avg_focus_score >= last_week.avg_focus_score) {
      insights.push(`Focus depth improved: ${this_week.avg_focus_score}% vs ${last_week.avg_focus_score}% last week.`);
    } else {
      insights.push(`Context-switching rose slightly this week; try protecting a morning deep-work block.`);
    }

    if (this_week.morning_coding_hours > 0) {
      insights.push(`Morning deep-work contributed ${this_week.morning_coding_hours}h of focused output before noon.`);
    } else {
      insights.push(`Top time investment was ${this_week.top_category}.`);
    }

    return {
      this_week: {
        total_active_hours: this_week.total_active_hours,
        avg_focus_score: this_week.avg_focus_score,
        top_category: this_week.top_category
      },
      last_week: {
        total_active_hours: last_week.total_active_hours,
        avg_focus_score: last_week.avg_focus_score,
        top_category: last_week.top_category
      },
      insights
    };
  }
}

export const summaryManager = new SummaryManager();
