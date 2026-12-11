import { initDatabase, closeDatabase, getDb } from '../../db/database';
import { clearSettingsCache, saveSettings, getSettings } from '../../db/settings';
import { Classifier } from '../../classify/classifier';
import { GoalManager } from '../../goals/goalManager';
import { PetStateMachine } from '../../pet/petStateMachine';
import { learnStore } from '../../main/learn';
import { ActivitySegment, PetState } from '../../shared/types';
import { REPLAY_PERSONAS, ReplayPersona } from './personas';

export const REPLAY_FIXED_DATE = '2026-12-10';
export const REPLAY_TICK_SEC = 5;

export interface NudgeEventRecord {
  offsetSec: number;
  app: string;
  category: string;
  reason: string;
  message: string;
}

export interface PetStateTransition {
  offsetSec: number;
  state: PetState;
}

export interface PersonaReplayResult {
  personaId: string;
  name: string;
  expectRealDrift: boolean;
  totalDurationSec: number;
  nudgesFired: number;
  nudgeEvents: NudgeEventRecord[];
  firstDriftDetectSec: number | null;
  distractedTicks: number;
  focusedTicks: number;
  sleepyOrSleepingTicks: number;
  idleTicks: number;
  finalMood: number;
  focusMinutes: number;
  activeMinutes: number;
  focusScore: number;
  segmentsRecorded: number;
  transitions: PetStateTransition[];
}

export type ReplayEngineMode = 'v1.0.6-baseline' | 'toggles-off' | 'v1.0.7-learn';

export interface ReplaySuiteOutput {
  engineMode: ReplayEngineMode;
  date: string;
  tickSec: number;
  personas: PersonaReplayResult[];
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Replays one persona tick-by-tick (5s intervals) through the current v1.0.6
 * Classifier, GoalManager, and PetStateMachine with deterministic fake clock & RNG.
 */
export async function runPersonaBaseline(
  persona: ReplayPersona,
  mode: ReplayEngineMode = 'v1.0.6-baseline'
): Promise<PersonaReplayResult> {
  clearSettingsCache();
  await initDatabase(':memory:');
  learnStore.resetInMemory();

  const startMs = new Date(`${REPLAY_FIXED_DATE}T09:00:00`).getTime();
  let simNow = startMs;

  const origDateNow = Date.now;
  const origMathRandom = Math.random;
  Date.now = () => simNow;
  Math.random = createMulberry32(0x107a55);

  try {
    saveSettings({
      hasConsented: true,
      provider: 'null',
      providerOrder: ['null'],
      captureIntervalSec: REPLAY_TICK_SEC,
      idleThresholdSec: 60,
      driftThresholdMin: 10,
      nudgeMinIntervalMin: 20,
      maxNudgesPerDay: 6,
      titlesOnlyMode: true
    });

    if (mode === 'v1.0.6-baseline') {
      learnStore.saveLearnSettings({ masterEnabled: false });
    } else if (mode === 'toggles-off') {
      learnStore.saveLearnSettings({
        masterEnabled: true,
        toggles: {
          userRules: false,
          nudgeFeedback: false,
          idleGuard: false,
          smoothing: false,
          teachMe: false,
          ocrDenylist: false
        }
      });
    } else {
      learnStore.saveLearnSettings({ masterEnabled: true });
    }

    const classifier = new Classifier();
    const goalManager = new GoalManager();
    const petStateMachine = new PetStateMachine();
    const settings = getSettings();

    goalManager.onWelcomeBack((msg) => {
      petStateMachine.showSpeechBubble(msg, 6500);
    });

    goalManager.addGoal(persona.goal.text, persona.goal.categories, persona.goal.apps || []);

    const db = getDb();
    let currentSeg: ActivitySegment | null = null;
    const nudgeEvents: NudgeEventRecord[] = [];
    const transitions: PetStateTransition[] = [{ offsetSec: 0, state: petStateMachine.getState() }];
    let lastTransitionState: PetState = petStateMachine.getState();

    let lastCtxApp = '';
    let lastCtxCat = 'unknown';
    goalManager.onDrift((reason) => {
      const fired = petStateMachine.triggerNudge(
        lastCtxApp,
        currentSeg?.title || '',
        reason,
        false
      );
      void fired;
      nudgeEvents.push({
        offsetSec: Math.round((simNow - startMs) / 1000),
        app: lastCtxApp,
        category: lastCtxCat,
        reason,
        message: petStateMachine.getSpeechBubble()?.text || ''
      });
    });

    let distractedTicks = 0;
    let focusedTicks = 0;
    let sleepyOrSleepingTicks = 0;
    let idleTicks = 0;
    let segmentsRecorded = 0;

    let elapsedSec = 0;
    for (const block of persona.blocks) {
      let blockIdleSec = 0;
      const steps = Math.max(1, Math.round(block.durationSec / REPLAY_TICK_SEC));
      for (let s = 0; s < steps; s++) {
        simNow = startMs + elapsedSec * 1000;
        const idleThreshold = settings.idleThresholdSec || 60;
        if (block.isIdle) {
          blockIdleSec += REPLAY_TICK_SEC;
        } else {
          blockIdleSec = 0;
        }

        const effectiveIdle = block.isIdle && blockIdleSec >= idleThreshold ? blockIdleSec : 0;

        if (effectiveIdle > 0) {
          if (currentSeg && currentSeg.category === 'idle') {
            currentSeg.end_ts = simNow;
            db.prepare('UPDATE segments SET end_ts = ? WHERE id = ?').run(currentSeg.end_ts, currentSeg.id);
          } else {
            if (currentSeg && currentSeg.id) {
              db.prepare('UPDATE segments SET end_ts = ? WHERE id = ?').run(currentSeg.end_ts, currentSeg.id);
            }
            const ins = db
              .prepare(
                "INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?, ?, 'System', 'Idle', 'idle', 'User idle', '')"
              )
              .run(simNow, simNow);
            currentSeg = {
              id: Number(ins.lastInsertRowid),
              start_ts: simNow,
              end_ts: simNow,
              app: 'System',
              title: 'Idle',
              category: 'idle',
              label: 'User idle',
              ocr_snippet: ''
            };
            segmentsRecorded++;
          }
        } else {
          if (
            currentSeg &&
            currentSeg.app === block.app &&
            currentSeg.title === block.title &&
            currentSeg.category !== 'idle' &&
            simNow - currentSeg.end_ts <= 15000
          ) {
            currentSeg.end_ts = simNow;
            db.prepare('UPDATE segments SET end_ts = ? WHERE id = ?').run(currentSeg.end_ts, currentSeg.id);
          } else {
            if (currentSeg && currentSeg.id) {
              db.prepare('UPDATE segments SET end_ts = ? WHERE id = ?').run(currentSeg.end_ts, currentSeg.id);
            }
            const quick = classifier.quickClassify(block.app, block.title, block.url);
            const ins = db
              .prepare(
                'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?, ?, ?, ?, ?, ?, ?)'
              )
              .run(simNow, simNow, block.app, block.title, quick.category, quick.label, '');
            currentSeg = {
              id: Number(ins.lastInsertRowid),
              start_ts: simNow,
              end_ts: simNow,
              app: block.app,
              title: block.title,
              category: quick.category,
              label: quick.label,
              ocr_snippet: ''
            };
            segmentsRecorded++;
          }
        }

        if (currentSeg) {
          lastCtxApp = currentSeg.app;
          lastCtxCat = currentSeg.category;

          const targets = goalManager.getActiveOnGoalTargets();
          const isFullscreen = Boolean(block.isFullscreen);
          const inCall = petStateMachine.isMeetingOrFullscreen(currentSeg.app, currentSeg.title, isFullscreen);
          const ls = learnStore.getLearnSettings();
          goalManager.checkSegmentDrift(
            { ...currentSeg },
            simNow,
            mode === 'v1.0.7-learn'
              ? {
                  idleSeconds: effectiveIdle,
                  isFullscreen,
                  inCall
                }
              : undefined
          );
          petStateMachine.evaluateSegment(
            { ...currentSeg },
            targets.categories,
            mode === 'v1.0.7-learn'
              ? goalManager.getEffectiveOffGoalMinutes(simNow)
              : goalManager.getContinuousOffGoalMinutes(simNow),
            effectiveIdle,
            targets.apps,
            simNow,
            ls.masterEnabled && mode === 'v1.0.7-learn'
              ? {
                  isOnGoalOverride: ls.toggles.userRules ? goalManager.isSegmentOnGoal(currentSeg) : undefined,
                  smoothedDrifting: goalManager.getSmoothedVisualDrifting(),
                  isAwayFrozen: goalManager.isAwayFrozen()
                }
              : undefined
          );

          const st = petStateMachine.getState();
          if (st !== lastTransitionState) {
            lastTransitionState = st;
            transitions.push({ offsetSec: elapsedSec, state: st });
          }

          if (st === 'distracted') distractedTicks++;
          else if (st === 'focused') focusedTicks++;
          else if (st === 'sleepy' || st === 'sleeping') sleepyOrSleepingTicks++;
          else if (st === 'idle') idleTicks++;

          // Expire simulated speech bubble after its durationMs without real timers
          if (petStateMachine.getState() === 'alert') {
            // Leave alert active until evaluateSegment next transition or bubble expiration; mirror timeout
          }
        }

        elapsedSec += REPLAY_TICK_SEC;
      }
    }

    if (currentSeg && currentSeg.id) {
      db.prepare('UPDATE segments SET end_ts = ? WHERE id = ?').run(currentSeg.end_ts, currentSeg.id);
    }

    const targets = goalManager.getActiveOnGoalTargets();
    const summary = classifier.computeTodaySummaryFromDb(
      REPLAY_FIXED_DATE,
      targets.categories,
      targets.apps,
      currentSeg
    );

    const goalCatSet = new Set(targets.categories);
    const goalAppsLower = targets.apps.map((a) => a.toLowerCase());
    const allSegs = db
      .prepare<{ start_ts: number; end_ts: number; app: string; category: string }>(
        "SELECT start_ts, end_ts, app, category FROM segments WHERE category != 'idle'"
      )
      .all();
    let focusMs = 0;
    for (const r of allSegs) {
      const cat = r.category as ActivitySegment['category'];
      const matched =
        goalCatSet.has(cat) || goalAppsLower.some((a) => (r.app || '').toLowerCase().includes(a));
      if (matched) focusMs += Math.max(0, r.end_ts - r.start_ts);
    }

    const firstDriftDetectSec =
      persona.expectRealDrift && nudgeEvents.length > 0 && persona.realDriftStartSec !== null
        ? nudgeEvents[0].offsetSec - persona.realDriftStartSec
        : null;

    petStateMachine.dispose();

    return {
      personaId: persona.id,
      name: persona.name,
      expectRealDrift: persona.expectRealDrift,
      totalDurationSec: elapsedSec,
      nudgesFired: nudgeEvents.length,
      nudgeEvents,
      firstDriftDetectSec,
      distractedTicks,
      focusedTicks,
      sleepyOrSleepingTicks,
      idleTicks,
      finalMood: petStateMachine.getProfile().mood,
      focusMinutes: Math.round(focusMs / 60000),
      activeMinutes: summary.activeMinutes,
      focusScore: summary.focusScore,
      segmentsRecorded,
      transitions
    };
  } finally {
    Date.now = origDateNow;
    Math.random = origMathRandom;
    learnStore.resetInMemory();
    closeDatabase();
    clearSettingsCache();
  }
}

/** Runs all 5 reference personas sequentially under the requested engine mode. */
export async function runAllBaselinePersonas(
  mode: ReplayEngineMode = 'v1.0.6-baseline'
): Promise<ReplaySuiteOutput> {
  const results: PersonaReplayResult[] = [];
  for (const p of REPLAY_PERSONAS) {
    results.push(await runPersonaBaseline(p, mode));
  }
  return {
    engineMode: mode,
    date: REPLAY_FIXED_DATE,
    tickSec: REPLAY_TICK_SEC,
    personas: results
  };
}
