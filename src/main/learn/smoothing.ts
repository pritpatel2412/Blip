import { LEARN_CONFIG } from '../../shared/learn/learnConfig';

export interface SmoothingSample {
  ts: number;
  isOnGoal: boolean;
  isSupportApp: boolean;
  isExplicitDrift: boolean;
  isIdle: boolean;
  initialSpanMs?: number;
}

export interface SmoothingOptions {
  windowSec?: number;
  tickSec?: number;
  enterDriftRatio?: number;
  supportAppGraceSec?: number;
  recoverOnGoalSec?: number;
  recoverRatio?: number;
  unknownDriftWeight?: number;
  nudgeCooldownMin?: number;
}

export interface SmoothingState {
  status: 'on-goal' | 'drifting';
  offGoalRatio: number;
  sustainedDriftMs: number;
  recentSupportOrGoalActive: boolean;
  canFireNudge: boolean;
}

/**
 * Fixed-capacity circular ring buffer providing hysteresis and support-app grace
 * so short alt-tabs do not flip pet status or reset sustained real drift.
 */
export class FocusSmoothingBuffer {
  private readonly capacity: number;
  private readonly windowMs: number;
  private readonly tickSec: number;
  private readonly enterDriftRatio: number;
  private readonly supportAppGraceMs: number;
  private readonly recoverOnGoalMs: number;
  private readonly recoverRatio: number;
  private readonly unknownDriftWeight: number;
  private readonly nudgeCooldownMs: number;

  private readonly ring: Array<SmoothingSample | undefined>;
  private head = 0;
  private size = 0;

  private status: 'on-goal' | 'drifting' = 'on-goal';
  private sustainedDriftMs = 0;
  private lastSampleTs: number | null = null;
  private lastNudgeTs: number | null = null;

  constructor(options: SmoothingOptions = {}) {
    const windowSec = Math.max(15, options.windowSec ?? LEARN_CONFIG.smoothingWindowSec);
    const tickSec = Math.max(1, options.tickSec ?? LEARN_CONFIG.defaultTickSec);
    this.tickSec = tickSec;
    this.windowMs = windowSec * 1000;
    this.capacity = Math.max(4, Math.ceil(windowSec / tickSec));
    this.enterDriftRatio = options.enterDriftRatio ?? LEARN_CONFIG.smoothingEnterDriftRatio;
    this.supportAppGraceMs = (options.supportAppGraceSec ?? LEARN_CONFIG.smoothingSupportAppGraceSec) * 1000;
    this.recoverOnGoalMs = (options.recoverOnGoalSec ?? LEARN_CONFIG.smoothingRecoverOnGoalSec) * 1000;
    this.recoverRatio = options.recoverRatio ?? LEARN_CONFIG.smoothingRecoverRatio;
    this.unknownDriftWeight = options.unknownDriftWeight ?? LEARN_CONFIG.unknownDriftWeight;
    this.nudgeCooldownMs = (options.nudgeCooldownMin ?? LEARN_CONFIG.smoothingNudgeCooldownMin) * 60_000;
    this.ring = new Array<SmoothingSample | undefined>(this.capacity);
  }

  public getCapacity(): number {
    return this.capacity;
  }

  public getStatus(): 'on-goal' | 'drifting' {
    return this.status;
  }

  public getSustainedDriftMinutes(): number {
    return Math.max(0, Math.floor(this.sustainedDriftMs / 60_000));
  }

  public getLastNudgeTs(): number | null {
    return this.lastNudgeTs;
  }

  public markNudgeFired(ts: number): void {
    this.lastNudgeTs = ts;
  }

  public reset(): void {
    this.ring.fill(undefined);
    this.head = 0;
    this.size = 0;
    this.status = 'on-goal';
    this.sustainedDriftMs = 0;
    this.lastSampleTs = null;
  }

  public record(
    sample: SmoothingSample,
    isSuppressed: boolean,
    driftThresholdMin: number
  ): SmoothingState {
    const wasEmpty = this.size === 0;
    const stepMs =
      this.lastSampleTs !== null
        ? Math.max(0, Math.min(sample.ts - this.lastSampleTs, this.tickSec * 3000))
        : this.tickSec * 1000;
    this.lastSampleTs = sample.ts;

    // Push into fixed ring buffer without shifting
    this.ring[this.head] = sample;
    this.head = (this.head + 1) % this.capacity;
    if (this.size < this.capacity) {
      this.size++;
    }

    // Gather non-idle samples inside the sliding window and inside the recovery span
    const windowCutoff = sample.ts - this.windowMs;
    const graceCutoff = sample.ts - this.supportAppGraceMs;
    const recoverCutoff = sample.ts - this.recoverOnGoalMs;

    let activeCount = 0;
    let offGoalCount = 0;
    let explicitDriftCount = 0;
    let recentSupportOrGoalActive = false;
    let recoverSamples = 0;
    let recoverOnGoalSamples = 0;

    for (let i = 0; i < this.size; i++) {
      const idx = (this.head - 1 - i + this.capacity) % this.capacity;
      const entry = this.ring[idx];
      if (!entry || entry.ts < windowCutoff) continue;
      if (entry.isIdle) continue;

      activeCount++;
      if (!entry.isOnGoal) {
        offGoalCount++;
        if (entry.isExplicitDrift) {
          explicitDriftCount++;
        }
      }

      if (entry.ts >= graceCutoff && (entry.isOnGoal || entry.isSupportApp)) {
        recentSupportOrGoalActive = true;
      }

      if (entry.ts >= recoverCutoff) {
        recoverSamples++;
        if (entry.isOnGoal || entry.isSupportApp) {
          recoverOnGoalSamples++;
        }
      }
    }

    const offGoalRatio = activeCount > 0 ? offGoalCount / activeCount : 0;
    const explicitDriftRatio = activeCount > 0 ? explicitDriftCount / activeCount : 0;
    const minEnterSamples = Math.min(this.capacity, Math.max(4, Math.ceil(this.capacity * 0.35)));
    const thresholdMs = Math.max(1, driftThresholdMin) * 60_000;

    // Freeze sustained drift & state updates while away / suppressed on idle/lock
    if (!sample.isIdle && !isSuppressed) {
      if (
        wasEmpty &&
        !sample.isOnGoal &&
        !sample.isSupportApp &&
        (sample.initialSpanMs ?? 0) >= this.windowMs
      ) {
        const weight = sample.isExplicitDrift ? 1 : this.unknownDriftWeight;
        this.sustainedDriftMs = (sample.initialSpanMs || 0) * weight;
        this.status = 'drifting';
      } else if (!sample.isOnGoal && !sample.isSupportApp) {
        const weight = sample.isExplicitDrift ? 1 : this.unknownDriftWeight;
        this.sustainedDriftMs += stepMs * weight;
      }
    }

    const minRecoverSamples = Math.max(
      2,
      Math.floor((this.recoverOnGoalMs / 1000) / this.tickSec)
    );
    const recoverRatio = recoverSamples > 0 ? recoverOnGoalSamples / recoverSamples : 0;
    const recoveredByWindow =
      (sample.isOnGoal || sample.isSupportApp) &&
      recoverSamples >= minRecoverSamples &&
      recoverRatio >= this.recoverRatio;

    if (recoveredByWindow) {
      this.status = 'on-goal';
      this.sustainedDriftMs = 0;
    } else if (
      this.status === 'on-goal' &&
      !isSuppressed &&
      !sample.isIdle &&
      activeCount >= minEnterSamples &&
      !recentSupportOrGoalActive &&
      (explicitDriftRatio >= this.enterDriftRatio || this.sustainedDriftMs >= thresholdMs * 0.85)
    ) {
      this.status = 'drifting';
    }

    const cooldownElapsed =
      this.lastNudgeTs === null || sample.ts - this.lastNudgeTs >= this.nudgeCooldownMs;

    const canFireNudge =
      !isSuppressed &&
      !sample.isIdle &&
      !sample.isOnGoal &&
      !recentSupportOrGoalActive &&
      offGoalRatio >= this.enterDriftRatio &&
      this.sustainedDriftMs >= thresholdMs &&
      cooldownElapsed;

    return {
      status: this.status,
      offGoalRatio,
      sustainedDriftMs: this.sustainedDriftMs,
      recentSupportOrGoalActive,
      canFireNudge
    };
  }
}
