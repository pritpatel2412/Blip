import { LEARN_CONFIG } from '../../shared/learn/learnConfig';
import learnStrings from '../../strings/blip-learns.en.json';

export interface IdleGuardTickInput {
  nowMs: number;
  idleSeconds: number;
  isLocked: boolean;
  isFullscreen: boolean;
  inCall: boolean;
  idleFreezeThresholdSec: number;
  welcomeBackAwaySec?: number;
  welcomeBackGraceSec?: number;
}

export interface IdleGuardTickResult {
  isAway: boolean;
  isSuppressed: boolean;
  inWelcomeBackGrace: boolean;
  welcomeBackMessage: string | null;
  awayStartedAtMs: number | null;
  lastAwayDurationSec: number;
  graceUntilMs: number | null;
  frozenMsThisStep: number;
}

/**
 * Deterministic away-time freeze and welcome-back grace state machine.
 * Uses only injected timestamps (no Date.now(), Math.random(), or audio probes).
 */
export class IdleGuard {
  private wasAway = false;
  private awayStartedAtMs: number | null = null;
  private maxIdleSecDuringAway = 0;
  private lastFreezeSyncMs: number | null = null;
  private lastActiveMs: number | null = null;
  private lastTickMs: number | null = null;
  private graceUntilMs: number | null = null;

  public reset(): void {
    this.wasAway = false;
    this.awayStartedAtMs = null;
    this.maxIdleSecDuringAway = 0;
    this.lastFreezeSyncMs = null;
    this.lastActiveMs = null;
    this.lastTickMs = null;
    this.graceUntilMs = null;
  }

  public getGraceUntilMs(): number | null {
    return this.graceUntilMs;
  }

  public step(input: IdleGuardTickInput): IdleGuardTickResult {
    const thresholdSec = Math.max(5, Math.round(input.idleFreezeThresholdSec || LEARN_CONFIG.defaultIdleFreezeSec));
    const awayThresholdSec = Math.max(60, input.welcomeBackAwaySec ?? LEARN_CONFIG.welcomeBackAwaySec);
    const graceSec = Math.max(0, input.welcomeBackGraceSec ?? LEARN_CONFIG.welcomeBackGraceSec);
    const nowMs = input.nowMs;

    const currentlyAway = Boolean(input.isLocked) || input.idleSeconds >= thresholdSec;
    let frozenMsThisStep = 0;
    let welcomeBackMessage: string | null = null;
    let lastAwayDurationSec = 0;

    // Detect OS suspend/lock gaps where no ticks fired between active checks
    if (!this.wasAway && !currentlyAway && this.lastTickMs !== null) {
      const gapMs = nowMs - this.lastTickMs;
      if (gapMs >= thresholdSec * 1000) {
        frozenMsThisStep += gapMs;
        lastAwayDurationSec = Math.round(gapMs / 1000);
        if (lastAwayDurationSec >= awayThresholdSec) {
          welcomeBackMessage = learnStrings.idle.welcomeBackBubble;
          if (graceSec > 0) {
            this.graceUntilMs = nowMs + graceSec * 1000;
          }
        }
      }
    }

    if (currentlyAway) {
      if (!this.wasAway) {
        // Compute estimated moment user stopped interacting, anchored to last observed active tick
        const estimatedStart =
          input.idleSeconds >= thresholdSec
            ? nowMs - input.idleSeconds * 1000
            : nowMs;
        const clampedStart =
          this.lastActiveMs !== null ? Math.max(this.lastActiveMs, estimatedStart) : nowMs;
        this.awayStartedAtMs = clampedStart;
        this.lastFreezeSyncMs = clampedStart;
        this.maxIdleSecDuringAway = Math.max(0, input.idleSeconds);
      } else {
        this.maxIdleSecDuringAway = Math.max(this.maxIdleSecDuringAway, input.idleSeconds);
      }

      const syncAnchor = this.lastFreezeSyncMs ?? nowMs;
      if (nowMs > syncAnchor) {
        frozenMsThisStep += nowMs - syncAnchor;
        this.lastFreezeSyncMs = nowMs;
      }
      this.wasAway = true;
    } else {
      if (this.wasAway) {
        const activeReturnAnchor =
          input.idleSeconds > 0 ? Math.max(0, nowMs - input.idleSeconds * 1000) : nowMs;
        const syncAnchor = this.lastFreezeSyncMs ?? activeReturnAnchor;
        if (activeReturnAnchor > syncAnchor) {
          frozenMsThisStep += activeReturnAnchor - syncAnchor;
        }
        const elapsedAwaySec =
          this.awayStartedAtMs !== null
            ? Math.max(0, Math.round((nowMs - this.awayStartedAtMs) / 1000))
            : 0;
        lastAwayDurationSec = Math.max(elapsedAwaySec, Math.round(this.maxIdleSecDuringAway));
        if (lastAwayDurationSec >= awayThresholdSec) {
          welcomeBackMessage = learnStrings.idle.welcomeBackBubble;
          if (graceSec > 0) {
            this.graceUntilMs = nowMs + graceSec * 1000;
          }
        }
        this.wasAway = false;
        this.awayStartedAtMs = null;
        this.maxIdleSecDuringAway = 0;
        this.lastFreezeSyncMs = null;
      }
      this.lastActiveMs = nowMs;
    }

    this.lastTickMs = nowMs;

    if (this.graceUntilMs !== null && nowMs >= this.graceUntilMs) {
      this.graceUntilMs = null;
    }

    const inWelcomeBackGrace = this.graceUntilMs !== null && nowMs < this.graceUntilMs;
    const isSuppressed =
      currentlyAway || Boolean(input.isFullscreen) || Boolean(input.inCall) || inWelcomeBackGrace;

    return {
      isAway: currentlyAway,
      isSuppressed,
      inWelcomeBackGrace,
      welcomeBackMessage,
      awayStartedAtMs: this.awayStartedAtMs,
      lastAwayDurationSec,
      graceUntilMs: this.graceUntilMs,
      frozenMsThisStep
    };
  }
}
