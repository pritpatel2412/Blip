import {
  PetState,
  PetProfile,
  ActivityCategory,
  ActivitySegment,
  SpeechBubblePayload,
  SpeechBubbleContext
} from '../shared/types';
import { getDb, onDataWipe } from '../db/database';
import { getSettings } from '../db/settings';
import { getRandomNudgeTemplate } from './nudgeTemplates';
import { llmManager } from '../main/llm';
import { logger } from '../main/logger';
import { getLocalDateString } from '../shared/date';
import { learnStore, buildBubbleContext } from '../main/learn';

export interface ActivitySummarySnapshot {
  app: string;
  category: ActivityCategory;
  label: string;
}

export interface PetChangePayload {
  state: PetState;
  profile: PetProfile;
  speechBubble?: {
    text: string;
    durationMs: number;
  };
  currentActivity?: ActivitySummarySnapshot;
}

export type PetChangeListener = (payload: PetChangePayload) => void;

export class PetStateMachine {
  private currentState: PetState = 'idle';
  private prePulseState: PetState = 'idle';
  private speechBubble?: SpeechBubblePayload;
  private bubbleTimeout?: NodeJS.Timeout;
  private thinkingPulseTimeout?: NodeJS.Timeout;
  private listeners: PetChangeListener[] = [];

  private cachedProfile: PetProfile | null = null;
  private focusedSince: number | null = null;
  private offGoalSince: number | null = null;
  private lastMoodUpdateTime: number = 0;
  private lastNudgeTime: number = 0;
  private dailyNudgesDate: string = '';
  private dailyNudgesCount: number = 0;
  private isThinking: boolean = false;
  private currentActivity?: ActivitySummarySnapshot;
  private lastEmitKey: string = '';

  constructor() {
    onDataWipe(() => this.clearCache());
    this.refreshProfile();
  }

  public clearCache() {
    this.cachedProfile = null;
    this.lastEmitKey = '';
  }

  public subscribe(listener: PetChangeListener) {
    this.listeners.push(listener);
    listener({
      state: this.currentState,
      profile: this.getProfile(),
      speechBubble: this.speechBubble,
      currentActivity: this.currentActivity
    });
  }

  public getState(): PetState {
    return this.currentState;
  }

  public getSpeechBubble() {
    return this.speechBubble;
  }

  public getCurrentActivity() {
    return this.currentActivity;
  }

  public getProfile(): PetProfile {
    if (this.cachedProfile) return this.cachedProfile;

    let settingsPetId = 'cat';
    try {
      settingsPetId = getSettings().petId || 'cat';
    } catch (err) {
      logger.debug('[Pet] getSettings unavailable during getProfile:', err);
    }

    try {
      const db = getDb();
      const row = db
        .prepare<{ id: string; pet_id: string; name: string; level: number; mood: number; xp: number }>(
          'SELECT id, pet_id, name, level, mood, xp FROM pet WHERE id = ?'
        )
        .get('pet_default');

      if (!row) {
        this.cachedProfile = { id: 'pet_default', petId: settingsPetId, name: 'Mochi', level: 1, mood: 80, xp: 0 };
        return this.cachedProfile;
      }

      this.cachedProfile = {
        id: row.id,
        petId: row.pet_id || settingsPetId,
        name: row.name,
        level: row.level,
        mood: row.mood,
        xp: row.xp
      };
      return this.cachedProfile;
    } catch (err) {
      logger.debug('[Pet] DB unavailable during getProfile:', err);
      return { id: 'pet_default', petId: settingsPetId, name: 'Mochi', level: 1, mood: 80, xp: 0 };
    }
  }

  public updateProfile(partial: Partial<PetProfile>) {
    const db = getDb();
    const current = this.getProfile();
    const updated: PetProfile = { ...current, ...partial };
    if (
      updated.petId === current.petId &&
      updated.name === current.name &&
      updated.level === current.level &&
      updated.mood === current.mood &&
      updated.xp === current.xp
    ) {
      return;
    }
    db.prepare('UPDATE pet SET pet_id = ?, name = ?, level = ?, mood = ?, xp = ? WHERE id = ?').run(
      updated.petId || current.petId || 'cat',
      updated.name,
      updated.level,
      updated.mood,
      updated.xp,
      'pet_default'
    );
    this.cachedProfile = updated;
    this.emitChange();
  }

  public refreshProfile() {
    try {
      const db = getDb();
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const rows = db
        .prepare<{ category: string; duration: number }>(`
          SELECT category, (end_ts - start_ts) as duration
          FROM segments
          WHERE start_ts >= ? AND category != 'idle'
        `)
        .all(sevenDaysAgo);

      let total = 0;
      let focused = 0;
      for (const r of rows) {
        const d = Number(r.duration) || 0;
        total += d;
        if (['coding', 'writing', 'learning'].includes(r.category)) {
          focused += d;
        }
      }

      const avgFocus = total > 0 ? (focused / total) * 100 : 0;
      let newLevel = 1;
      if (total > 0) {
        if (avgFocus >= 70) newLevel = 3;
        else if (avgFocus >= 45) newLevel = 2;
      }

      const profile = this.getProfile();
      if (profile.level !== newLevel) {
        this.updateProfile({ level: newLevel });
      }
    } catch (err) {
      logger.debug('[Pet] refreshProfile skipped (DB not initialized yet):', err);
    }
  }

  public setThinking(thinking: boolean) {
    this.isThinking = thinking;
    if (thinking) {
      this.transitionTo('thinking');
    } else if (this.currentState === 'thinking') {
      this.transitionTo('idle');
    }
  }

  public pulseThinking(durationMs: number = 1100) {
    if (this.currentState === 'sleeping' || this.currentState === 'alert' || this.currentState === 'celebrate') {
      return;
    }
    if (this.thinkingPulseTimeout) {
      clearTimeout(this.thinkingPulseTimeout);
    }
    if (this.currentState !== 'thinking') {
      this.prePulseState = this.currentState;
    }
    this.isThinking = true;
    this.transitionTo('thinking');
    this.thinkingPulseTimeout = setTimeout(() => {
      this.isThinking = false;
      this.thinkingPulseTimeout = undefined;
      if (this.currentState === 'thinking') {
        this.transitionTo(this.prePulseState === 'thinking' ? 'idle' : this.prePulseState);
      }
    }, durationMs);
    if (this.thinkingPulseTimeout.unref) this.thinkingPulseTimeout.unref();
  }

  public isMeetingOrFullscreen(appName: string, title: string, isFullscreen: boolean = false): boolean {
    if (isFullscreen) return true;
    const lower = `${appName} ${title}`.toLowerCase();
    const meetingApps = ['zoom', 'teams', 'meet', 'webex', 'huddle', 'slack call', 'discord call'];
    return meetingApps.some((m) => lower.includes(m));
  }

  public evaluateSegment(
    segment: ActivitySegment,
    onGoalCategories: ActivityCategory[],
    continuousOffGoalMinutes: number,
    systemIdleSeconds: number,
    onGoalApps: string[] = [],
    now: number = Date.now(),
    learnOpts?: {
      isOnGoalOverride?: boolean;
      smoothedDrifting?: boolean | null;
      isAwayFrozen?: boolean;
    }
  ) {
    this.currentActivity = {
      app: segment.app,
      category: segment.category,
      label: segment.label
    };

    if (this.isThinking) {
      this.emitChange();
      return;
    }

    const currentHour = new Date(now).getHours();

    // 1. Sleeping: system idle > 10 min
    if (systemIdleSeconds >= 600 || (segment.category === 'idle' && segment.end_ts - segment.start_ts >= 600000)) {
      this.focusedSince = null;
      this.offGoalSince = null;
      this.transitionTo('sleeping');
      return;
    }

    // 2. Sleepy: late night (>= 23:00 or < 05:00) or idle >= 5 min
    if (
      currentHour >= 23 ||
      currentHour < 5 ||
      systemIdleSeconds >= 300 ||
      (segment.category === 'idle' && segment.end_ts - segment.start_ts >= 300000)
    ) {
      this.focusedSince = null;
      this.offGoalSince = null;
      this.transitionTo('sleepy');
      return;
    }

    const lowerApp = (segment.app || '').toLowerCase();
    const isOnGoal =
      learnOpts?.isOnGoalOverride !== undefined
        ? learnOpts.isOnGoalOverride
        : onGoalCategories.includes(segment.category) ||
          onGoalApps.some((a) => lowerApp.includes(a.toLowerCase()));

    if (isOnGoal) {
      this.offGoalSince = null;
      if (learnOpts?.isAwayFrozen) {
        this.emitChange();
        return;
      }
      if (!this.focusedSince) {
        this.focusedSince = segment.start_ts || now;
      }
      const focusedSeconds = (now - this.focusedSince) / 1000;

      if (focusedSeconds >= 10) {
        if (this.currentState !== 'focused' && this.currentState !== 'celebrate' && this.currentState !== 'alert') {
          this.transitionTo('focused');
        } else {
          this.emitChange();
        }
        if (focusedSeconds >= 300 && now - this.lastMoodUpdateTime >= 60000) {
          this.lastMoodUpdateTime = now;
          const prof = this.getProfile();
          this.updateProfile({
            mood: Math.min(100, prof.mood + 1),
            xp: prof.xp + 2
          });
        }
        return;
      }
    } else {
      this.focusedSince = null;
    }

    const isMediaOrSocial = segment.category === 'entertainment' || segment.category === 'social';
    if (segment.category !== 'idle' && !isOnGoal) {
      if (!this.offGoalSince) {
        this.offGoalSince = segment.start_ts || now;
      }
      const offGoalSec = (now - this.offGoalSince) / 1000;
      const shouldDistract =
        learnOpts?.smoothedDrifting !== undefined && learnOpts.smoothedDrifting !== null
          ? learnOpts.smoothedDrifting
          : continuousOffGoalMinutes >= 10 || (isMediaOrSocial && offGoalSec >= 15);
      if (shouldDistract) {
        if (this.currentState !== 'distracted' && this.currentState !== 'celebrate' && this.currentState !== 'alert') {
          this.transitionTo('distracted');
        } else {
          this.emitChange();
        }
        if (continuousOffGoalMinutes >= 10 && now - this.lastMoodUpdateTime >= 60000) {
          this.lastMoodUpdateTime = now;
          const prof = this.getProfile();
          if (prof.mood > 10) {
            this.updateProfile({ mood: Math.max(10, prof.mood - 1) });
          }
        }
        return;
      }
    } else {
      this.offGoalSince = null;
    }

    if (this.currentState !== 'celebrate' && this.currentState !== 'alert') {
      if (this.currentState !== 'idle') {
        this.transitionTo('idle');
      } else {
        this.emitChange();
      }
    }
  }

  public reactToTap(tapCount: number): PetChangePayload {
    const prof = this.getProfile();
    const act = this.currentActivity;
    const actNote = act && act.category !== 'idle' ? `${act.app} (${act.category})` : 'resting right now';

    if (tapCount >= 5) {
      this.transitionTo('alert');
      this.showSpeechBubble(`Whoa, ticklish! 😂 Catching you in ${actNote}!`, 4500);
    } else if (tapCount >= 3) {
      this.transitionTo('celebrate');
      this.updateProfile({
        mood: Math.min(100, prof.mood + 3),
        xp: prof.xp + 5
      });
      this.showSpeechBubble(`Headpat combo! +5 XP 💖 Watching ${actNote}!`, 5000);
    } else {
      const lines = [
        `Watching you on ${actNote} 👀`,
        `Purr~ Mood is ${prof.mood}%! Keep going ✨`,
        `Hi! I see ${actNote} — doing great!`,
        `Double-click me anytime to move me out of your way! 🐾`
      ];
      const msg = lines[Math.floor(Math.random() * lines.length)];
      this.transitionTo('celebrate');
      if (prof.mood < 100) {
        this.updateProfile({ mood: Math.min(100, prof.mood + 1) });
      }
      this.showSpeechBubble(msg, 4200);
    }

    return {
      state: this.currentState,
      profile: this.getProfile(),
      speechBubble: this.speechBubble,
      currentActivity: this.currentActivity
    };
  }

  public async triggerNudge(
    appName: string,
    windowTitle: string,
    _reason: string,
    isFullscreen: boolean = false
  ): Promise<boolean> {
    const settings = getSettings();
    const now = Date.now();
    const today = getLocalDateString(now);

    if (this.dailyNudgesDate !== today) {
      this.dailyNudgesDate = today;
      this.dailyNudgesCount = 0;
    }

    if (this.dailyNudgesCount >= (settings.maxNudgesPerDay || 6)) {
      return false;
    }

    const minIntervalMs = (settings.nudgeMinIntervalMin || 20) * 60000;
    if (now - this.lastNudgeTime < minIntervalMs) {
      return false;
    }

    if (this.isMeetingOrFullscreen(appName, windowTitle, isFullscreen)) {
      return false;
    }

    this.lastNudgeTime = now;
    this.dailyNudgesCount++;

    const template = getRandomNudgeTemplate();
    let nudgeMessage = template;

    // Enforce a hard 3s total budget across retries + fallback providers
    const nudgeAbort = new AbortController();
    const deadlineTimer = setTimeout(() => nudgeAbort.abort(), 3000);
    if ((deadlineTimer as any).unref) (deadlineTimer as any).unref();
    try {
      const res: any = await llmManager.chatJSON(
        [
          {
            role: 'system',
            content:
              'You are Blip, a warm, gentle pixel pet companion. Rephrase this nudge to be friendly, concise (under 20 words), and encouraging, never shaming.'
          },
          {
            role: 'user',
            content: `Rephrase as JSON {"nudge": "<rephrased_text>"}: "${template}"`
          }
        ],
        null,
        { model: settings.classifyModel, timeoutMs: 3000, signal: nudgeAbort.signal, payloadType: 'nudge' }
      );
      if (res && typeof res.nudge === 'string' && res.nudge.trim()) {
        nudgeMessage = res.nudge.trim();
      }
    } catch (err) {
      logger.debug('[Pet] Nudge LLM rephrase timed out or skipped; using template:', err);
      nudgeMessage = template;
    } finally {
      clearTimeout(deadlineTimer);
    }

    this.transitionTo('alert');
    const interactiveEnabled =
      learnStore.isFeatureEnabled('userRules') || learnStore.isFeatureEnabled('nudgeFeedback');
    if (interactiveEnabled && appName) {
      const context = buildBubbleContext(
        appName,
        windowTitle,
        this.currentActivity?.category || 'browsing-unknown'
      );
      this.showSpeechBubble(nudgeMessage, 16000, { kind: 'nudge', context });
    } else {
      this.showSpeechBubble(nudgeMessage, 8000);
    }
    return true;
  }

  public triggerCelebrate(message: string = 'Woohoo! Goal accomplished!') {
    this.transitionTo('celebrate');
    const prof = this.getProfile();
    this.updateProfile({
      mood: Math.min(100, prof.mood + 10),
      xp: prof.xp + 50
    });
    this.showSpeechBubble(message, 6000);
  }

  public dismissSpeechBubble(onlyKind?: SpeechBubblePayload['kind']) {
    if (!this.speechBubble) return;
    if (onlyKind && this.speechBubble.kind !== onlyKind) return;
    if (this.bubbleTimeout) {
      clearTimeout(this.bubbleTimeout);
      this.bubbleTimeout = undefined;
    }
    this.speechBubble = undefined;
    this.emitChange();
  }

  public showTeachBubble(text: string, context: SpeechBubbleContext, promptId: string, durationMs = 15000) {
    this.showSpeechBubble(text, durationMs, { kind: 'teach', context, promptId });
  }

  public showSpeechBubble(
    text: string,
    durationMs: number = 6000,
    options?: Omit<SpeechBubblePayload, 'text' | 'durationMs'>
  ) {
    if (this.bubbleTimeout) {
      clearTimeout(this.bubbleTimeout);
    }
    this.speechBubble = options ? { text, durationMs, ...options } : { text, durationMs };
    this.emitChange();

    this.bubbleTimeout = setTimeout(() => {
      this.speechBubble = undefined;
      if (this.currentState === 'alert' || this.currentState === 'celebrate') {
        this.transitionTo('idle');
      } else {
        this.emitChange();
      }
    }, durationMs);
    if (this.bubbleTimeout.unref) this.bubbleTimeout.unref();
  }

  public dispose() {
    if (this.bubbleTimeout) {
      clearTimeout(this.bubbleTimeout);
      this.bubbleTimeout = undefined;
    }
    if (this.thinkingPulseTimeout) {
      clearTimeout(this.thinkingPulseTimeout);
      this.thinkingPulseTimeout = undefined;
    }
  }

  private transitionTo(newState: PetState) {
    if (this.currentState === newState) return;
    this.currentState = newState;
    this.emitChange();
  }

  private emitChange() {
    const profile = this.getProfile();
    const act = this.currentActivity;
    const key = `${this.currentState}|${profile.petId}|${profile.name}|${profile.level}|${profile.mood}|${profile.xp}|${this.speechBubble?.text || ''}|${this.speechBubble?.kind || ''}|${this.speechBubble?.promptId || ''}|${this.speechBubble?.context?.suggestedApp || ''}|${act?.app || ''}|${act?.category || ''}|${act?.label || ''}`;
    if (key === this.lastEmitKey) return;
    this.lastEmitKey = key;

    const payload: PetChangePayload = {
      state: this.currentState,
      profile,
      speechBubble: this.speechBubble,
      currentActivity: act
    };
    for (const listener of this.listeners) {
      try {
        listener(payload);
      } catch (err) {
        logger.error('[Pet] Change listener error:', err);
      }
    }
  }
}

export const petStateMachine = new PetStateMachine();
