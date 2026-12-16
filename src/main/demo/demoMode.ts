import { initDatabase, closeDatabase, getDb, resetAllInMemoryDbCaches } from '../../db/database';
import { saveSettings } from '../../db/settings';
import { getLocalDateString } from '../../shared/date';
import { addCalendarDays } from '../activity/levels';
import { logger } from '../logger';
import { petStateMachine } from '../../pet/petStateMachine';
import { goalManager } from '../../goals/goalManager';
import { aggregateDaySegments, buildTemplateDailySummary } from '../../summary/summaryAggregator';
import type { DailySummaryData, DemoModeState } from '../../shared/types';
import { buildOpenUiHostBindings, computeOpenUiSourceHash } from '../../shared/openui';

export type { DemoModeState };

class DemoModeManager {
  private active: boolean = process.env.BLIP_DEMO === '1';
  private realDbPath: string | null = null;
  private transitionPromise: Promise<DemoModeState> | null = null;

  public isActive(): boolean {
    return this.active;
  }

  public setRealDbPath(dbPath: string): void {
    this.realDbPath = dbPath;
  }

  public getStatus(): DemoModeState {
    return {
      active: this.active,
      reason: this.active ? (process.env.BLIP_DEMO === '1' ? 'env' : 'developer_toggle') : undefined
    };
  }

  /**
   * Seeds a deterministic synthetic day (fake apps, goals, 3 meetings, 2 brief drifts, OpenUI recap)
   * exclusively into the active SQLite handle (always `:memory:` in demo mode).
   */
  public seedSyntheticDay(nowMs: number = Date.now()): void {
    const db = getDb();
    const today = getLocalDateString(nowMs);
    const dayStart = new Date(`${today}T09:00:00`).getTime();

    db.exec(`
      DELETE FROM segments;
      DELETE FROM goals;
      DELETE FROM daily_summaries;
      DELETE FROM daily_usage;
      DELETE FROM classification_cache;
    `);

    saveSettings({
      hasConsented: true,
      petId: 'cat',
      petName: 'Mochi',
      provider: 'null',
      providerOrder: ['null'],
      autoCheckUpdates: false,
      yearInBlips: {
        enabled: true,
        streakThresholdMin: 30,
        shownStreakMilestones: [7]
      }
    });

    db.prepare(`
      INSERT OR REPLACE INTO pet (id, pet_id, name, level, mood, xp)
      VALUES ('pet_default', 'cat', 'Mochi', 3, 94, 480)
    `).run();

    const insSeg = db.prepare(`
      INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet)
      VALUES (?, ?, ?, ?, ?, ?, '')
    `);

    // 10 historical synthetic days for subtle Year in Blips streak continuity
    for (let offset = 9; offset >= 1; offset--) {
      const d = addCalendarDays(today, -offset);
      const t0 = new Date(`${d}T09:30:00`).getTime();
      insSeg.run(t0, t0 + (45 + offset * 4) * 60000, 'VS Code', 'workspace — demo', 'coding', 'Deep coding');
      insSeg.run(t0 + 60 * 60000, t0 + 85 * 60000, 'Figma', 'Product frames — demo', 'writing', 'Design specs');
    }

    // Realistic today schedule: deep work, 3 meetings, 2 brief drift moments
    const m = 60_000;
    const timeline: Array<[number, number, string, string, string, string]> = [
      [0, 55, 'VS Code', 'landing-page.tsx — demo', 'coding', 'Shipping landing page'],
      [55, 75, 'Google Meet', 'Morning Standup (Meeting 1)', 'communication', 'Team standup'],
      [75, 84, 'YouTube', 'Lo-fi playlist detour (Drift 1)', 'entertainment', 'Quick break'],
      [84, 142, 'VS Code', 'openui-recap.tsx — demo', 'coding', 'OpenUI layout engine'],
      [142, 168, 'Google Meet', 'Design Critique (Meeting 2)', 'communication', 'Design review'],
      [168, 210, 'Figma', 'Recap card polish — demo', 'writing', 'Visual polish'],
      [210, 218, 'Reddit', 'Tech thread scroll (Drift 2)', 'social', 'Social feed'],
      [218, 248, 'Google Meet', 'Sprint Sync (Meeting 3)', 'communication', 'Sprint sync'],
      [248, 280, 'VS Code', 'tests/openui.test.ts — demo', 'coding', 'Writing test checks']
    ];
    for (const [startMin, endMin, appName, title, category, label] of timeline) {
      insSeg.run(dayStart + startMin * m, dayStart + endMin * m, appName, title, category, label);
    }

    const insGoal = db.prepare(`
      INSERT INTO goals (date, text, categories_json, apps_json, done)
      VALUES (?, ?, ?, ?, ?)
    `);
    insGoal.run(today, 'Ship the landing page', '["coding","writing"]', '["vs code","figma"]', 1);
    insGoal.run(today, 'Review OpenUI recap polish', '["coding"]', '["vs code"]', 1);
    insGoal.run(today, 'Record 90s product demo', '["writing","communication"]', '[]', 0);

    const aggr = aggregateDaySegments(today);
    const baseTemplate = buildTemplateDailySummary(aggr, false);
    const bindings = buildOpenUiHostBindings({
      aggr,
      focusScore: 84,
      goals: [
        { text: 'Ship the landing page', done: true },
        { text: 'Review OpenUI recap polish', done: true },
        { text: 'Record 90s product demo', done: false }
      ],
      petName: 'Mochi',
      petMoodLabel: 'Thriving'
    });

    const openuiLang = [
      'root = RecapLayout(hdr, [s1, s2, s3, s4], [tl1, bars1, g1, c_win, c_drift, p1, next1])',
      'hdr = RecapHeader($petName, $petMood, $dateLabel)',
      's1 = StatTile("Focus Score", $focusScore, "/100")',
      's2 = StatTile("Focused Time", $focusMinutes, "min")',
      's3 = StatTile("Best Streak", $longestStreakMin, "min")',
      's4 = StatTile("Goal Progress", $goalProgress, "%")',
      'tl1 = FocusTimeline($timelineSegments)',
      'bars1 = CategoryBars($categoryItems)',
      'g1 = GoalChecklist($goals)',
      'c_win = Callout("win", "Shipped two deep coding and Figma stretches with zero lost momentum.")',
      'c_drift = Callout("drift", "Two short break detours surrounded three scheduled meetings.")',
      'p1 = PetSays("Crisp balance today — strong focus blocks alongside calm team syncs.")',
      'next1 = NextStepCard("Keep mornings free before standup for uninterrupted shipping.", "Set as tomorrow\'s first step", @SetFirstStep("Morning uninterrupted shipping sprint"))'
    ].join('\n');

    const demoSummary: DailySummaryData = {
      ...baseTemplate,
      headline: 'Strong Shipping Sprint Around Three Syncs',
      wins: [
        'Shipped two deep coding and Figma stretches cleanly.',
        'Completed 2 of 3 planned sprint goals ahead of standups.'
      ],
      time_sinks: ['Two short break detours around afternoon meetings.'],
      one_experiment_for_tomorrow: 'Keep mornings free before standup for uninterrupted shipping.',
      pet_message: 'Crisp balance today — strong focus blocks alongside calm team syncs.',
      openui: {
        lang: openuiLang,
        hostBindings: bindings,
        sourceHash: computeOpenUiSourceHash(bindings),
        status: 'valid',
        model: 'demo-synthetic',
        regenCountDate: today,
        regenCount: 0,
        generatedAtTs: nowMs
      }
    };

    db.prepare(`
      INSERT OR REPLACE INTO daily_summaries (date, json, created_ts)
      VALUES (?, ?, ?)
    `).run(today, JSON.stringify(demoSummary), nowMs);

    petStateMachine.updateProfile({ petId: 'cat', name: 'Mochi', mood: 94, level: 3, xp: 480 });
    goalManager.clearCache();
    logger.info('[DemoMode] Seeded isolated :memory: demo database.');
  }

  public async setEnabled(
    enabled: boolean,
    hooks?: { pauseCapture?: () => void; resumeCaptureIfAllowed?: () => void; onChanged?: (s: DemoModeState) => void }
  ): Promise<DemoModeState> {
    if (this.transitionPromise) {
      return await this.transitionPromise;
    }

    this.transitionPromise = (async () => {
      if (enabled === this.active) {
        return this.getStatus();
      }

      if (enabled) {
        hooks?.pauseCapture?.();
        closeDatabase();
        await initDatabase(':memory:');
        resetAllInMemoryDbCaches();
        this.active = true;
        this.seedSyntheticDay();
      } else {
        closeDatabase();
        if (this.realDbPath) {
          await initDatabase(this.realDbPath);
        } else {
          await initDatabase(':memory:');
        }
        resetAllInMemoryDbCaches();
        this.active = false;
        goalManager.clearCache();
        try {
          const row = getDb().prepare<{ pet_id: string; name: string; level: number; mood: number; xp: number }>(
            'SELECT pet_id, name, level, mood, xp FROM pet WHERE id = ?'
          ).get('pet_default');
          if (row) {
            petStateMachine.updateProfile({
              petId: row.pet_id,
              name: row.name,
              level: row.level,
              mood: row.mood,
              xp: row.xp
            });
          }
        } catch {
          // Safe default if fresh DB
        }
        hooks?.resumeCaptureIfAllowed?.();
      }

      const status = this.getStatus();
      hooks?.onChanged?.(status);
      return status;
    })();

    try {
      return await this.transitionPromise;
    } finally {
      this.transitionPromise = null;
    }
  }
}

export const demoModeManager = new DemoModeManager();
