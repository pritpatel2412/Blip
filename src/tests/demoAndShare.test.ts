import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { initDatabase, getDb, closeDatabase, resetAllInMemoryDbCaches } from '../db/database';
import { demoModeManager } from '../main/demo/demoMode';
import {
  buildAllowlistedRecapShareCardInput,
  renderRecapShareCardPng
} from '../main/activity/shareCard';
import { getLocalDateString } from '../shared/date';
import { DailySummaryData } from '../shared/types';
import { validateOpenUiProgram } from '../shared/openui/validator';
import { PET_CATALOG } from '../shared/pets';

describe('Phase 4: Demo mode isolation & Nightly Recap share card PNG', () => {
  let tmpDir: string;
  let realDbPath: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-demo-share-test-'));
    realDbPath = path.join(tmpDir, 'blip.db');
    await initDatabase(realDbPath);
    const today = getLocalDateString();
    getDb()
      .prepare('INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?, ?, ?, ?, ?)')
      .run(today, 'REAL_GOAL_UNTOUCHED_CANARY', '["coding"]', '["code"]', 0);
    await getDb().flush();
    // Checkpoint & flush any native SQLite WAL frames into realDbPath cleanly before taking byte snapshots
    closeDatabase();
    await initDatabase(realDbPath);
    demoModeManager.setRealDbPath(realDbPath);
  });

  after(async () => {
    if (demoModeManager.isActive()) {
      await demoModeManager.setEnabled(false);
    }
    try {
      await getDb().flush();
    } catch {}
    closeDatabase();
    resetAllInMemoryDbCaches();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('switches into isolated :memory: demo mode without touching disk blip.db and restores real DB cleanly', async () => {
    const beforeBytes = fs.readFileSync(realDbPath);
    const walPath = `${realDbPath}-wal`;
    const beforeWalLen = fs.existsSync(walPath) ? fs.statSync(walPath).size : 0;
    let capturePaused = false;
    let captureResumed = false;

    const statusOn = await demoModeManager.setEnabled(true, {
      pauseCapture: () => {
        capturePaused = true;
      }
    });
    assert.equal(statusOn.active, true);
    assert.equal(capturePaused, true);

    const today = getLocalDateString();
    const demoGoals = getDb()
      .prepare<{ text: string; done: number }>('SELECT text, done FROM goals WHERE date = ?')
      .all(today);
    assert.ok(demoGoals.some((g) => g.text === 'Ship the landing page'));
    assert.equal(
      demoGoals.some((g) => g.text === 'REAL_GOAL_UNTOUCHED_CANARY'),
      false,
      'Real user goal must not bleed into in-memory demo DB'
    );

    const demoMeetings = getDb()
      .prepare<{ app: string; category: string }>('SELECT app, category FROM segments WHERE app = ?')
      .all('Google Meet');
    assert.equal(demoMeetings.length, 3, 'Synthetic demo workday must seed 3 meetings');

    const summaryRow = getDb()
      .prepare<{ json: string }>('SELECT json FROM daily_summaries WHERE date = ?')
      .get(today);
    assert.ok(summaryRow?.json);
    const summary = JSON.parse(summaryRow.json) as DailySummaryData;
    assert.ok(summary.openui?.lang);
    const validation = validateOpenUiProgram(summary.openui.lang, summary.openui.hostBindings);
    assert.equal(validation.valid, true, `Demo OpenUI program must be valid: ${validation.reason || ''}`);

    // Mutate demo DB in memory and confirm disk file stays byte-for-byte identical
    getDb()
      .prepare('INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?, ?, ?, ?, ?)')
      .run(today, 'EPHEMERAL_DEMO_MUTATION', '["coding"]', '[]', 1);
    await getDb().flush();

    const duringBytes = fs.readFileSync(realDbPath);
    const duringWalLen = fs.existsSync(walPath) ? fs.statSync(walPath).size : 0;
    assert.equal(Buffer.compare(beforeBytes, duringBytes), 0, 'Demo mode must NEVER modify real disk blip.db');
    assert.ok(duringWalLen <= beforeWalLen, 'Demo mode must NEVER grow disk blip.db-wal');

    const statusOff = await demoModeManager.setEnabled(false, {
      resumeCaptureIfAllowed: () => {
        captureResumed = true;
      }
    });
    assert.equal(statusOff.active, false);
    assert.equal(captureResumed, true);

    const restoredGoals = getDb()
      .prepare<{ text: string }>('SELECT text FROM goals WHERE date = ?')
      .all(today);
    assert.ok(restoredGoals.some((g) => g.text === 'REAL_GOAL_UNTOUCHED_CANARY'));
    assert.equal(
      restoredGoals.some((g) => g.text === 'Ship the landing page'),
      false
    );
    assert.equal(
      restoredGoals.some((g) => g.text === 'EPHEMERAL_DEMO_MUTATION'),
      false
    );
  });

  it('renders a valid allowlisted Nightly Recap PNG share card with zero PII leakage across all 10 pets', () => {
    const today = getLocalDateString();
    const syntheticCanarySummary: DailySummaryData = {
      date: today,
      headline: 'CANARY_WINDOW_TITLE Secret Repo Refactor',
      wins: ['Completed CANARY_GOAL_TEXT in https://canary.secret.invalid'],
      time_sinks: ['Distracted on CANARY_URL_TEXT and CANARY_OCR_SNIPPET'],
      one_experiment_for_tomorrow: 'CANARY_GOAL_TEXT tomorrow sprint',
      pet_message: 'CANARY_WINDOW_TITLE encouragement',
      openui: {
        lang: 'root = RecapLayout(hdr, [], [])',
        status: 'valid',
        sourceHash: 'canarytest123',
        generatedAtTs: Date.now(),
        hostBindings: {
          $petName: 'Mochi',
          $petMood: 'Thriving',
          $dateLabel: today,
          $focusMinutes: 175,
          $activeMinutes: 210,
          $activeHours: 3.5,
          $focusScore: 88,
          $longestStreakMin: 65,
          $contextSwitches: 4,
          $goalProgress: 67,
          $goalsDone: 2,
          $goalsTotal: 3,
          $bestHourLabel: '09:00',
          $worstHourLabel: '14:00',
          $timelineSegments: [
            { label: 'CANARY_APP_SECRET', category: 'coding', minutes: 120 }
          ],
          $categoryItems: [
            { category: 'coding', minutes: 120, pct: 68 },
            { category: 'writing', minutes: 55, pct: 32 },
            { category: 'CANARY_EVIL_CAT', minutes: 10, pct: 5 }
          ],
          $goals: [{ text: 'CANARY_GOAL_TEXT', done: true }]
        }
      }
    };

    const allowlisted = buildAllowlistedRecapShareCardInput(syntheticCanarySummary, {
      petId: 'dragon',
      name: 'Minty'
    });
    const allowlistedJson = JSON.stringify(allowlisted);

    const canaries = [
      'CANARY_WINDOW_TITLE',
      'CANARY_GOAL_TEXT',
      'CANARY_OCR_SNIPPET',
      'CANARY_URL_TEXT',
      'CANARY_APP_SECRET',
      'CANARY_EVIL_CAT',
      'https://canary.secret.invalid'
    ];

    for (const c of canaries) {
      assert.equal(allowlistedJson.includes(c), false, `Allowlisted share card input leaked canary: ${c}`);
    }
    assert.equal(allowlisted.categories.length, 2);
    assert.equal(allowlisted.focusScore, 88);
    assert.equal(allowlisted.goalsDone, 2);
    assert.equal(allowlisted.goalsTotal, 3);

    for (const pet of PET_CATALOG) {
      const petAllowlisted = buildAllowlistedRecapShareCardInput(syntheticCanarySummary, {
        petId: pet.id,
        name: pet.defaultName
      });
      const png = renderRecapShareCardPng(petAllowlisted);
      assert.equal(png.readUInt32BE(0), 0x89504e47, `PNG signature valid for pet ${pet.id}`);
      assert.ok(png.length > 1500, `PNG output non-trivial for pet ${pet.id}`);
      const pngLatin = png.toString('latin1');
      for (const c of canaries) {
        assert.equal(pngLatin.includes(c), false, `Rendered PNG leaked canary (${c}) for pet ${pet.id}`);
      }
    }
  });
});
