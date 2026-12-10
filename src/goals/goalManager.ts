import { getDb, onDataWipe } from '../db/database';
import { getSettings } from '../db/settings';
import { logger } from '../main/logger';
import { Goal, ActivityCategory, ActivitySegment } from '../shared/types';
import { getLocalDateString } from '../shared/date';
import { learnStore } from '../main/learn';

export interface FocusSession {
  isActive: boolean;
  startTime: number;
  durationMinutes: number;
  goalText?: string;
}

export type DriftListener = (reason: string, continuousOffGoalMin: number) => void;
export type CelebrateListener = (message: string) => void;

export class GoalManager {
  private activeSession: FocusSession | null = null;
  private continuousOffGoalStart: number | null = null;
  private driftListeners: DriftListener[] = [];
  private celebrateListeners: CelebrateListener[] = [];
  private lastNudgeTriggerTime: number = 0;

  private todayGoalsCache: { date: string; goals: Goal[] } | null = null;

  constructor() {
    onDataWipe(() => this.clearCache());
  }

  public clearCache(): void {
    this.todayGoalsCache = null;
  }

  public onDrift(listener: DriftListener) {
    this.driftListeners.push(listener);
  }

  public onCelebrate(listener: CelebrateListener) {
    this.celebrateListeners.push(listener);
  }

  public getTodayString(): string {
    return getLocalDateString();
  }

  public getTodayGoals(): Goal[] {
    const today = this.getTodayString();
    if (this.todayGoalsCache && this.todayGoalsCache.date === today) {
      return this.todayGoalsCache.goals;
    }

    const db = getDb();
    const rows = db
      .prepare<{ id: number; date: string; text: string; categories_json: string; apps_json: string; done: number }>(
        'SELECT id, date, text, categories_json, apps_json, done FROM goals WHERE date = ? ORDER BY id ASC'
      )
      .all(today);

    const goals: Goal[] = rows.map((r) => ({
      id: r.id,
      date: r.date,
      text: r.text,
      categories: JSON.parse(r.categories_json || '[]'),
      apps: JSON.parse(r.apps_json || '[]'),
      done: Boolean(r.done)
    }));

    this.todayGoalsCache = { date: today, goals };
    return goals;
  }

  public addGoal(text: string, categories: ActivityCategory[], apps: string[] = []): Goal {
    const cleanText = String(text || '').trim().slice(0, 160);
    if (!cleanText) {
      throw new Error('Goal title cannot be empty.');
    }
    const db = getDb();
    const today = this.getTodayString();
    const cleanCategories: ActivityCategory[] =
      Array.isArray(categories) && categories.length > 0 ? categories : ['coding'];
    const cleanApps = (Array.isArray(apps) ? apps : []).map((a) => a.trim().toLowerCase()).filter(Boolean);
    const res = db
      .prepare(`
        INSERT INTO goals (date, text, categories_json, apps_json, done)
        VALUES (?, ?, ?, ?, 0)
      `)
      .run(today, cleanText, JSON.stringify(cleanCategories), JSON.stringify(cleanApps));

    this.todayGoalsCache = null;
    return {
      id: Number(res.lastInsertRowid),
      date: today,
      text: cleanText,
      categories: cleanCategories,
      apps: cleanApps,
      done: false
    };
  }

  public toggleGoalDone(id: number): boolean {
    const db = getDb();
    const row = db.prepare<{ done: number }>('SELECT done FROM goals WHERE id = ?').get(id);
    if (!row) return false;
    const newDone = row.done ? 0 : 1;
    db.prepare('UPDATE goals SET done = ? WHERE id = ?').run(newDone, id);
    this.todayGoalsCache = null;

    if (newDone) {
      this.notifyCelebrate('Goal completed! Great job staying focused!');
    }
    return Boolean(newDone);
  }

  public deleteGoal(id: number): void {
    const db = getDb();
    db.prepare('DELETE FROM goals WHERE id = ?').run(id);
    this.todayGoalsCache = null;
  }

  public hasActiveGoalOrSession(): boolean {
    const activeGoals = this.getTodayGoals().filter((g) => !g.done);
    return activeGoals.length > 0 || Boolean(this.getActiveSession()?.isActive);
  }

  public getActiveOnGoalTargets(): { categories: ActivityCategory[]; apps: string[] } {
    const goals = this.getTodayGoals();
    const activeGoals = goals.filter((g) => !g.done);
    const catSet = new Set<ActivityCategory>();
    const appSet = new Set<string>();

    for (const g of activeGoals) {
      for (const c of g.categories) {
        catSet.add(c);
      }
      for (const a of g.apps || []) {
        appSet.add(a.toLowerCase());
      }
    }

    if (catSet.size === 0 && appSet.size === 0) {
      return { categories: ['coding', 'writing', 'learning'], apps: [] };
    }

    return { categories: Array.from(catSet), apps: Array.from(appSet) };
  }

  public getActiveOnGoalCategories(): ActivityCategory[] {
    return this.getActiveOnGoalTargets().categories;
  }

  public isSegmentOnGoal(segment: ActivitySegment): boolean {
    const userOverride = learnStore.lookupRule(segment.app, segment.title);
    if (userOverride) {
      return userOverride.verdict === 'on-goal';
    }
    const { categories, apps } = this.getActiveOnGoalTargets();
    if (categories.includes(segment.category)) return true;
    const lowerApp = (segment.app || '').toLowerCase();
    return apps.some((a) => lowerApp.includes(a));
  }

  public startFocusSession(durationMinutes: number = 25, goalText?: string): FocusSession {
    this.activeSession = {
      isActive: true,
      startTime: Date.now(),
      durationMinutes,
      goalText
    };
    this.continuousOffGoalStart = null;
    return { ...this.activeSession };
  }

  public getActiveSession(): FocusSession | null {
    if (!this.activeSession) return null;
    const now = Date.now();
    const endTime = this.activeSession.startTime + this.activeSession.durationMinutes * 60000;
    if (now >= endTime) {
      this.activeSession.isActive = false;
      this.notifyCelebrate(
        `Focus session finished! You crushed your ${this.activeSession.durationMinutes}-minute sprint!`
      );
      const finished = { ...this.activeSession };
      this.activeSession = null;
      return finished;
    }
    return { ...this.activeSession };
  }

  public stopFocusSession(): void {
    this.activeSession = null;
    this.continuousOffGoalStart = null;
  }

  public getContinuousOffGoalMinutes(now: number = Date.now()): number {
    if (!this.continuousOffGoalStart) return 0;
    return Math.max(0, Math.floor((now - this.continuousOffGoalStart) / 60000));
  }

  public checkSegmentDrift(segment: ActivitySegment, now: number = Date.now()): boolean {
    this.getActiveSession();

    if (segment.category === 'idle') {
      return false;
    }

    if (this.isSegmentOnGoal(segment)) {
      this.continuousOffGoalStart = null;
      return false;
    }

    if (!this.continuousOffGoalStart) {
      this.continuousOffGoalStart = segment.start_ts || now;
    }

    const offGoalMinutes = this.getContinuousOffGoalMinutes(now);
    const settings = getSettings();
    const driftThreshold = settings.driftThresholdMin || 10;

    if (offGoalMinutes >= driftThreshold && this.hasActiveGoalOrSession()) {
      const minIntervalMs = (settings.nudgeMinIntervalMin || 20) * 60000;
      if (now - this.lastNudgeTriggerTime >= minIntervalMs) {
        this.lastNudgeTriggerTime = now;
        const reason = `Off-goal in ${segment.category} (${segment.app})`;
        this.notifyDrift(reason, offGoalMinutes);
        return true;
      }
    }

    return false;
  }

  private notifyDrift(reason: string, minutes: number) {
    for (const listener of this.driftListeners) {
      try {
        listener(reason, minutes);
      } catch (err) {
        logger.error('[Goals] Drift listener error:', err);
      }
    }
  }

  private notifyCelebrate(msg: string) {
    for (const listener of this.celebrateListeners) {
      try {
        listener(msg);
      } catch (err) {
        logger.error('[Goals] Celebrate listener error:', err);
      }
    }
  }
}

export const goalManager = new GoalManager();
