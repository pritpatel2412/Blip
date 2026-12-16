import { getDb, onDataWipe } from '../db/database';
import { getSettings } from '../db/settings';
import { logger } from '../main/logger';
import { Goal, ActivityCategory, ActivitySegment } from '../shared/types';
import { getLocalDateString } from '../shared/date';
import {
  learnStore,
  IdleGuard,
  IdleGuardTickResult,
  FocusSmoothingBuffer,
  SmoothingState,
  isSegmentAlignedWithTargets
} from '../main/learn';

export interface DriftTickContext {
  idleSeconds?: number;
  isLocked?: boolean;
  isFullscreen?: boolean;
  inCall?: boolean;
}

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
  private welcomeBackListeners: CelebrateListener[] = [];
  private lastNudgeTriggerTime: number = 0;
  private idleGuard = new IdleGuard();
  private smoothing = new FocusSmoothingBuffer();
  private latestIdleResult: IdleGuardTickResult | null = null;
  private latestSmoothingState: SmoothingState | null = null;

  private todayGoalsCache: { date: string; goals: Goal[] } | null = null;

  constructor() {
    onDataWipe(() => {
      this.clearCache();
      this.idleGuard.reset();
      this.smoothing.reset();
      this.latestIdleResult = null;
      this.latestSmoothingState = null;
    });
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

  public addGoal(
    text: string,
    categories: ActivityCategory[],
    apps: string[] = [],
    targetDate?: string
  ): Goal {
    const cleanText = String(text || '').trim().slice(0, 160);
    if (!cleanText) {
      throw new Error('Goal title cannot be empty.');
    }
    const db = getDb();
    const goalDate = targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate) ? targetDate : this.getTodayString();
    const cleanCategories: ActivityCategory[] =
      Array.isArray(categories) && categories.length > 0 ? categories : ['coding'];
    const cleanApps = (Array.isArray(apps) ? apps : []).map((a) => a.trim().toLowerCase()).filter(Boolean);
    const res = db
      .prepare(`
        INSERT INTO goals (date, text, categories_json, apps_json, done)
        VALUES (?, ?, ?, ?, 0)
      `)
      .run(goalDate, cleanText, JSON.stringify(cleanCategories), JSON.stringify(cleanApps));

    if (goalDate === this.getTodayString()) {
      this.todayGoalsCache = null;
    }
    return {
      id: Number(res.lastInsertRowid),
      date: goalDate,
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
    return isSegmentAlignedWithTargets(segment, categories, apps);
  }

  public startFocusSession(durationMinutes: number = 25, goalText?: string): FocusSession {
    this.activeSession = {
      isActive: true,
      startTime: Date.now(),
      durationMinutes,
      goalText
    };
    this.continuousOffGoalStart = null;
    this.smoothing.reset();
    this.latestSmoothingState = null;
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
    this.smoothing.reset();
    this.latestSmoothingState = null;
  }

  public onWelcomeBack(listener: CelebrateListener): () => void {
    this.welcomeBackListeners.push(listener);
    return () => {
      this.welcomeBackListeners = this.welcomeBackListeners.filter((l) => l !== listener);
    };
  }

  public getEffectiveOffGoalMinutes(now: number = Date.now()): number {
    const learn = learnStore.getLearnSettings();
    if (learn.masterEnabled && learn.toggles.smoothing && this.latestSmoothingState) {
      return this.smoothing.getSustainedDriftMinutes();
    }
    return this.getContinuousOffGoalMinutes(now);
  }

  public getSmoothedVisualDrifting(): boolean | null {
    const learn = learnStore.getLearnSettings();
    if (!learn.masterEnabled || !learn.toggles.smoothing || !this.latestSmoothingState) {
      return null;
    }
    return this.latestSmoothingState.status === 'drifting';
  }

  public isAwayFrozen(): boolean {
    const learn = learnStore.getLearnSettings();
    if (!learn.masterEnabled || !learn.toggles.idleGuard || !this.latestIdleResult) {
      return false;
    }
    return this.latestIdleResult.isAway;
  }

  public getContinuousOffGoalMinutes(now: number = Date.now()): number {
    if (!this.continuousOffGoalStart) return 0;
    return Math.max(0, Math.floor((now - this.continuousOffGoalStart) / 60000));
  }

  public checkSegmentDrift(
    segment: ActivitySegment,
    now: number = Date.now(),
    tickCtx?: DriftTickContext
  ): boolean {
    this.getActiveSession();

    const learn = learnStore.getLearnSettings();
    const useIdleGuard = Boolean(learn.masterEnabled && learn.toggles.idleGuard);
    const useSmoothing = Boolean(learn.masterEnabled && learn.toggles.smoothing);
    const settings = getSettings();

    if (!useIdleGuard && !useSmoothing) {
      this.latestIdleResult = null;
      this.latestSmoothingState = null;

      if (segment.category === 'idle' || segment.category === 'meeting' || tickCtx?.inCall) {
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

    const idleSeconds =
      typeof tickCtx?.idleSeconds === 'number'
        ? tickCtx.idleSeconds
        : segment.category === 'idle'
          ? Math.max(settings.idleThresholdSec || 60, Math.round((now - (segment.start_ts || now)) / 1000))
          : 0;

    const inCallNow = Boolean(tickCtx?.inCall || segment.category === 'meeting');
    let isSuppressed = inCallNow;
    let isAway = false;
    if (useIdleGuard) {
      const idleRes = this.idleGuard.step({
        nowMs: now,
        idleSeconds,
        isLocked: Boolean(tickCtx?.isLocked),
        isFullscreen: Boolean(tickCtx?.isFullscreen),
        inCall: inCallNow,
        idleFreezeThresholdSec: learn.idleThresholdSec
      });
      this.latestIdleResult = idleRes;
      isSuppressed = isSuppressed || idleRes.isSuppressed;
      isAway = idleRes.isAway;
      if (idleRes.frozenMsThisStep > 0 && this.continuousOffGoalStart !== null) {
        this.continuousOffGoalStart = Math.min(now, this.continuousOffGoalStart + idleRes.frozenMsThisStep);
      }
      if (idleRes.welcomeBackMessage) {
        this.notifyWelcomeBack(idleRes.welcomeBackMessage);
      }
    } else {
      this.latestIdleResult = null;
    }

    if (useSmoothing) {
      const isNeutralOrIdle = segment.category === 'idle' || segment.category === 'meeting' || inCallNow || isAway;
      const isIdle = isNeutralOrIdle;
      const onGoal = !isIdle && this.isSegmentOnGoal(segment);
      const ruleOverride = !isIdle ? learnStore.lookupRule(segment.app, segment.title) : null;
      const isExplicitDrift =
        !isIdle &&
        !onGoal &&
        (segment.category === 'entertainment' ||
          segment.category === 'social' ||
          ruleOverride?.verdict === 'drift');
      const { categories } = this.getActiveOnGoalTargets();
      const lowerApp = (segment.app || '').toLowerCase();
      const isSupportApp =
        !isIdle &&
        !onGoal &&
        !isExplicitDrift &&
        categories.includes('coding') &&
        (lowerApp.includes('terminal') ||
          lowerApp.includes('powershell') ||
          lowerApp.includes('cmd') ||
          lowerApp.includes('postman') ||
          lowerApp.includes('docker'));

      const smoothState = this.smoothing.record(
        {
          ts: now,
          isOnGoal: onGoal,
          isSupportApp,
          isExplicitDrift,
          isIdle,
          initialSpanMs: segment.start_ts ? Math.max(0, now - segment.start_ts) : 0
        },
        isSuppressed,
        settings.driftThresholdMin || 10
      );
      this.latestSmoothingState = smoothState;

      if (smoothState.status === 'on-goal' && smoothState.sustainedDriftMs === 0) {
        this.continuousOffGoalStart = null;
      } else if (!isIdle && !onGoal && !this.continuousOffGoalStart) {
        this.continuousOffGoalStart = segment.start_ts || now;
      }

      if (smoothState.canFireNudge && this.hasActiveGoalOrSession()) {
        this.smoothing.markNudgeFired(now);
        this.lastNudgeTriggerTime = now;
        const offGoalMinutes = this.smoothing.getSustainedDriftMinutes();
        const reason = `Off-goal in ${segment.category} (${segment.app})`;
        this.notifyDrift(reason, offGoalMinutes);
        return true;
      }

      return false;
    }

    this.latestSmoothingState = null;
    if (segment.category === 'idle' || segment.category === 'meeting' || inCallNow || isAway) {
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
    const driftThreshold = settings.driftThresholdMin || 10;

    if (!isSuppressed && offGoalMinutes >= driftThreshold && this.hasActiveGoalOrSession()) {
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

  private notifyWelcomeBack(msg: string) {
    for (const listener of this.welcomeBackListeners) {
      try {
        listener(msg);
      } catch (err) {
        logger.error('[Goals] Welcome-back listener error:', err);
      }
    }
  }
}

export const goalManager = new GoalManager();
