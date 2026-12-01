import { PetState, PetProfile, ActivityCategory, ActivitySegment } from '../shared/types';
import { getDb } from '../db/database';
import { getSettings } from '../db/settings';
import { getRandomNudgeTemplate } from './nudgeTemplates';
import { llmManager } from '../main/llm';

export interface PetChangePayload {
  state: PetState;
  profile: PetProfile;
  speechBubble?: {
    text: string;
    durationMs: number;
  };
}

export type PetChangeListener = (payload: PetChangePayload) => void;

export class PetStateMachine {
  private currentState: PetState = 'idle';
  private speechBubble?: { text: string; durationMs: number };
  private bubbleTimeout?: NodeJS.Timeout;
  private listeners: PetChangeListener[] = [];

  private focusedSince: number | null = null;
  private lastMoodUpdateTime: number = 0;
  private lastNudgeTime: number = 0;
  private dailyNudgesDate: string = '';
  private dailyNudgesCount: number = 0;
  private isThinking: boolean = false;

  constructor() {
    this.refreshProfile();
  }

  public subscribe(listener: PetChangeListener) {
    this.listeners.push(listener);
    this.emitChange();
  }

  public getState(): PetState {
    return this.currentState;
  }

  public getSpeechBubble() {
    return this.speechBubble;
  }

  public getProfile(): PetProfile {
    const db = getDb();
    let settingsPetId = 'cat';
    try {
      settingsPetId = getSettings().petId || 'cat';
    } catch {
      settingsPetId = 'cat';
    }
    const row = db.prepare('SELECT id, pet_id, name, level, mood, xp FROM pet WHERE id = ?').get('pet_default');
    if (!row) {
      return { id: 'pet_default', petId: settingsPetId, name: 'Mochi', level: 1, mood: 80, xp: 0 };
    }
    return {
      id: row.id,
      petId: row.pet_id || settingsPetId,
      name: row.name,
      level: row.level,
      mood: row.mood,
      xp: row.xp
    };
  }

  public updateProfile(partial: Partial<PetProfile>) {
    const db = getDb();
    const current = this.getProfile();
    const updated = { ...current, ...partial };
    db.prepare('UPDATE pet SET pet_id = ?, name = ?, level = ?, mood = ?, xp = ? WHERE id = ?').run(
      updated.petId || current.petId || 'cat',
      updated.name,
      updated.level,
      updated.mood,
      updated.xp,
      'pet_default'
    );
    this.emitChange();
  }

  public refreshProfile() {
    // Recompute level (1..3) based on 7-day average focus
    try {
      const db = getDb();
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const rows = db
        .prepare(`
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
    } catch {
      // Ignore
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
    now: number = Date.now()
  ) {
    if (this.isThinking) return;

    const currentHour = new Date(now).getHours();

    // 1. Sleeping: system idle > 10 min
    if (systemIdleSeconds >= 600 || (segment.category === 'idle' && segment.end_ts - segment.start_ts >= 600000)) {
      this.focusedSince = null;
      this.transitionTo('sleeping');
      return;
    }

    // 2. Sleepy: late night (>= 23:00 or < 05:00) or idle >= 5 min
    if (currentHour >= 23 || currentHour < 5 || systemIdleSeconds >= 300 || (segment.category === 'idle' && segment.end_ts - segment.start_ts >= 300000)) {
      this.focusedSince = null;
      this.transitionTo('sleepy');
      return;
    }

    const lowerApp = (segment.app || '').toLowerCase();
    const isOnGoal =
      onGoalCategories.includes(segment.category) ||
      onGoalApps.some((a) => lowerApp.includes(a.toLowerCase()));

    if (isOnGoal) {
      if (!this.focusedSince) {
        this.focusedSince = segment.start_ts || now;
      }
      const focusedMinutes = (now - this.focusedSince) / 60000;

      // 3. Focused: on-goal for 5+ min
      if (focusedMinutes >= 5) {
        this.transitionTo('focused');
        if (now - this.lastMoodUpdateTime >= 60000) {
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

    // 4. Distracted: off-goal exceeds threshold (default 10+ min)
    let driftLimit = 10;
    try {
      driftLimit = getSettings().driftThresholdMin || 10;
    } catch {
      driftLimit = 10;
    }

    if (continuousOffGoalMinutes >= driftLimit && segment.category !== 'idle') {
      this.transitionTo('distracted');
      if (now - this.lastMoodUpdateTime >= 60000) {
        this.lastMoodUpdateTime = now;
        const prof = this.getProfile();
        if (prof.mood > 10) {
          this.updateProfile({ mood: Math.max(10, prof.mood - 1) });
        }
      }
      return;
    }

    // Default: idle (unless temporarily celebrating or alerting)
    if (this.currentState !== 'celebrate' && this.currentState !== 'alert') {
      this.transitionTo('idle');
    }
  }

  public async triggerNudge(
    appName: string,
    windowTitle: string,
    _reason: string,
    isFullscreen: boolean = false
  ): Promise<boolean> {
    const settings = getSettings();
    const now = Date.now();
    const today = new Date().toISOString().slice(0, 10);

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

    // Optional LLM rephrase with 3s timeout fallback
    try {
      const rephrasePromise = llmManager.chatJSON(
        [
          {
            role: 'system',
            content:
              'You are a warm, gentle pixel pet companion. Rephrase this nudge to be friendly, concise (under 20 words), and encouraging, never shaming.'
          },
          {
            role: 'user',
            content: `Rephrase as JSON {"nudge": "<rephrased_text>"}: "${template}"`
          }
        ],
        null,
        { timeoutMs: 3000, payloadType: 'nudge' }
      );

      let raceTimer: NodeJS.Timeout;
      const timeoutPromise = new Promise((_, reject) => {
        raceTimer = setTimeout(() => reject(new Error('Rephrase timeout')), 3000);
        if (raceTimer.unref) raceTimer.unref();
      });

      const res: any = await Promise.race([rephrasePromise, timeoutPromise]);
      clearTimeout(raceTimer!);
      if (res && typeof res.nudge === 'string' && res.nudge.trim()) {
        nudgeMessage = res.nudge.trim();
      }
    } catch {
      nudgeMessage = template;
    }

    this.transitionTo('alert');
    this.showSpeechBubble(nudgeMessage, 8000);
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

  public showSpeechBubble(text: string, durationMs: number = 6000) {
    if (this.bubbleTimeout) {
      clearTimeout(this.bubbleTimeout);
    }
    this.speechBubble = { text, durationMs };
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
  }

  private transitionTo(newState: PetState) {
    if (this.currentState === newState) return;
    this.currentState = newState;
    this.emitChange();
  }

  private emitChange() {
    const payload: PetChangePayload = {
      state: this.currentState,
      profile: this.getProfile(),
      speechBubble: this.speechBubble
    };
    for (const listener of this.listeners) {
      try {
        listener(payload);
      } catch (err) {
        console.error('[Pet] Change listener error:', err);
      }
    }
  }
}

export const petStateMachine = new PetStateMachine();
