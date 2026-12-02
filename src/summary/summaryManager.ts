import { getDb } from '../db/database';
import { getSettings } from '../db/settings';
import { llmManager } from '../main/llm';
import { petStateMachine } from '../pet/petStateMachine';
import { logger } from '../main/logger';
import { DailySummaryData, WeeklyReviewData } from '../shared/types';
import { getLocalDateString, getPreviousLocalDateString } from '../shared/date';
import { aggregateDaySegments, buildTemplateDailySummary } from './summaryAggregator';

export class SummaryManager {
  private schedulerTimer: NodeJS.Timeout | null = null;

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
    const row = db.prepare('SELECT json FROM daily_summaries WHERE date = ?').get(dateStr);
    if (!row) return null;
    try {
      return JSON.parse(row.json);
    } catch {
      return null;
    }
  }

  public async generateDailySummary(dateStr: string, isCatchup: boolean = false): Promise<DailySummaryData> {
    petStateMachine.setThinking(true);
    try {
      const aggr = aggregateDaySegments(dateStr);
      const templateFallback = buildTemplateDailySummary(aggr, isCatchup);

      if (aggr.total_active_ms < 60000) {
        this.saveDailySummary(dateStr, templateFallback);
        return templateFallback;
      }

      const settings = getSettings();
      const promptData = {
        date: dateStr,
        total_active_hours: (aggr.total_active_ms / 3600000).toFixed(1),
        top_apps: aggr.top_apps,
        longest_focus_streak_min: aggr.longest_focus_streak_min,
        context_switches: aggr.context_switches,
        goal_progress_percent: aggr.goal_progress,
        best_hour: `${aggr.best_hour}:00`,
        worst_hour: `${aggr.worst_hour}:00`,
        category_minutes: Object.fromEntries(
          Object.entries(aggr.category_times).map(([k, ms]) => [k, Math.round(ms / 60000)])
        ),
        notable_activity_labels: aggr.notable_labels
      };

      const prompt = `You are Blip ("Blip. Your tiny workday buddy."), an encouraging privacy-first AI companion.
Analyze the user's daily activity aggregates and return a constructive summary.

Rules:
- Respond ONLY with valid JSON matching this schema:
{
  "headline": "<punchy title under 8 words>",
  "wins": ["<win 1>", "<win 2>", "<win 3>"],
  "time_sinks": ["<sink 1>", "<sink 2>"],
  "one_experiment_for_tomorrow": "<one actionable behavioral tweak>",
  "pet_message": "<warm, sweet closing message from the pet under 25 words>"
}

Aggregates:
${JSON.stringify(promptData, null, 2)}`;

      const messages = [
        {
          role: 'system',
          content: 'You are Blip, a tiny workday buddy companion. Provide encouraging, analytical daily review in strict JSON format.'
        },
        {
          role: 'user',
          content: prompt
        }
      ];

      let result = templateFallback;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const raw = await llmManager.chatJSON(messages, null, {
            model: settings.summaryModel,
            timeoutMs: 60000,
            isSummary: true,
            payloadType: 'summary'
          });

          if (!raw) break; // Offline or NullProvider -> immediately use code template

          if (
            typeof raw.headline === 'string' &&
            Array.isArray(raw.wins) &&
            Array.isArray(raw.time_sinks) &&
            typeof raw.one_experiment_for_tomorrow === 'string' &&
            typeof raw.pet_message === 'string'
          ) {
            result = {
              date: dateStr,
              headline: raw.headline,
              wins: raw.wins.slice(0, 3),
              time_sinks: raw.time_sinks.slice(0, 2),
              one_experiment_for_tomorrow: raw.one_experiment_for_tomorrow,
              pet_message: raw.pet_message,
              is_catchup: isCatchup,
              aggregates: templateFallback.aggregates
            };
            break;
          }
        } catch (err: any) {
          logger.warn(`[Summary] LLM summary attempt ${attempt} failed:`, err.message);
        }
      }

      this.saveDailySummary(dateStr, result);
      petStateMachine.showSpeechBubble(result.pet_message, 8000);
      return result;
    } finally {
      petStateMachine.setThinking(false);
    }
  }

  private saveDailySummary(dateStr: string, summary: DailySummaryData) {
    const db = getDb();
    db.prepare(`
      INSERT INTO daily_summaries (date, json, created_ts)
      VALUES (?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        json = excluded.json,
        created_ts = excluded.created_ts
    `).run(dateStr, JSON.stringify(summary), Date.now());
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
