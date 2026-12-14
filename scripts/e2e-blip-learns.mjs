import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { _electron as electron } from 'playwright-core';
import { openWritableSqlite } from './e2e-sqlite.mjs';

const require = createRequire(import.meta.url);

const rootDir = path.resolve(import.meta.dirname, '..');
const screensDir = path.join(rootDir, 'docs', 'build', 'logs', 'screens', 'v1.0.7', 'phase-2');
const screensPhase3Dir = path.join(rootDir, 'docs', 'build', 'logs', 'screens', 'v1.0.7', 'phase-3');
const screensPhase4Dir = path.join(rootDir, 'docs', 'build', 'logs', 'screens', 'v1.0.7', 'phase-4');
const screensPhase5Dir = path.join(rootDir, 'docs', 'build', 'logs', 'screens', 'v1.0.7', 'phase-5');
fs.mkdirSync(screensDir, { recursive: true });
fs.mkdirSync(screensPhase3Dir, { recursive: true });
fs.mkdirSync(screensPhase4Dir, { recursive: true });
fs.mkdirSync(screensPhase5Dir, { recursive: true });

function localDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addLocalDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return localDateStr(new Date(y, m - 1, d + delta));
}

async function createSeededDb(dbPath) {
  const db = await openWritableSqlite(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS segments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start_ts INTEGER NOT NULL,
      end_ts INTEGER NOT NULL,
      app TEXT NOT NULL,
      title TEXT,
      category TEXT,
      label TEXT,
      ocr_snippet TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_segments_times ON segments (start_ts, end_ts);
    CREATE INDEX IF NOT EXISTS idx_segments_end_start ON segments (end_ts, start_ts);
    CREATE INDEX IF NOT EXISTS idx_segments_cat_start ON segments (category, start_ts);
    CREATE INDEX IF NOT EXISTS idx_segments_app ON segments (app);

    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      text TEXT NOT NULL,
      categories_json TEXT NOT NULL,
      apps_json TEXT DEFAULT '[]',
      done INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_goals_date ON goals (date);

    CREATE TABLE IF NOT EXISTS daily_summaries (
      date TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      created_ts INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pet (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL DEFAULT 'cat',
      name TEXT NOT NULL,
      level INTEGER NOT NULL,
      mood INTEGER NOT NULL,
      xp INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_usage (
      date TEXT,
      provider TEXT,
      request_count INTEGER DEFAULT 0,
      token_count INTEGER DEFAULT 0,
      PRIMARY KEY (date, provider)
    );

    CREATE TABLE IF NOT EXISTS classification_cache (
      cache_key TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      label TEXT NOT NULL,
      confidence REAL
    );

    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  db.prepare(`INSERT INTO schema_meta (key, value) VALUES ('schema_version', '2')`).run();
  db.prepare(`INSERT INTO pet (id, pet_id, name, level, mood, xp) VALUES ('pet_default', 'cat', 'Mochi', 1, 80, 50)`).run();
  db.prepare(`INSERT INTO settings (key, value) VALUES ('app_settings', ?)`).run(
    JSON.stringify({
      captureIntervalSec: 5,
      idleThresholdSec: 60,
      ocrMinIntervalSec: 30,
      driftThresholdMin: 10,
      nudgeMinIntervalMin: 20,
      maxNudgesPerDay: 6,
      summaryTime: '22:00',
      blocklist: ['incognito', 'inprivate', 'bank'],
      titlesOnlyMode: true,
      classifyModel: 'llama-3.1-8b-instant',
      summaryModel: 'llama-3.3-70b-versatile',
      provider: 'null',
      providerOrder: ['null'],
      dailyRequestLimit: 1000,
      hasConsented: true,
      petId: 'cat',
      petName: 'Mochi',
      pauseHotkey: 'Ctrl+Alt+P',
      launchAtLogin: false,
      autoCheckUpdates: false,
      language: 'en',
      yearInBlips: {
        enabled: true,
        streakThresholdMin: 30,
        shownStreakMilestones: []
      }
    })
  );

  const today = localDateStr(new Date());
  const yesterday = addLocalDays(today, -1);

  db.prepare('INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?,?,?,?,0)').run(
    today,
    'Ship v1.0.7 module',
    '["coding"]',
    '[]'
  );

  const yStart = new Date(`${yesterday}T11:00:00`).getTime();
  const pastRes = db
    .prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
    )
    .run(
      yStart,
      yStart + 900_000,
      'chrome.exe',
      'Architecture Video - youtube.com - Google Chrome',
      'entertainment',
      'entertainment: youtube',
      ''
    );

  const tStart = new Date(`${today}T09:00:00`).getTime();
  db.prepare(
    'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
  ).run(tStart, tStart + 600_000, 'Code.exe', 'index.ts - Blip', 'coding', 'coding: Code.exe', '');

  db.prepare(
    'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
  ).run(
    tStart + 600_000,
    tStart + 1_200_000,
    'chrome.exe',
    'Lecture 7 - youtube.com - Google Chrome',
    'entertainment',
    'entertainment: youtube',
    ''
  );

  db.prepare(
    'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
  ).run(
    tStart + 1_200_000,
    tStart + 1_500_000,
    'slack.exe',
    '#general - Workspace - Slack',
    'communication',
    'communication: slack.exe',
    ''
  );

  db.close();
  return { today, yesterday, pastSegmentId: Number(pastRes.lastInsertRowid) };
}

async function launchApp(userDataDir) {
  const electronPath = require('electron');
  const env = { ...process.env, BLIP_USER_DATA_DIR: userDataDir };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: electronPath,
    args: [rootDir, `--user-data-dir=${userDataDir}`],
    env
  });

  // Trigger second-instance handler so Dashboard window opens cleanly alongside Overlay
  await app.evaluate(({ app: eApp }) => {
    eApp.emit('second-instance');
  });

  const findWindows = async () => {
    const wins = app.windows();
    let overlayPage = null;
    let dashPage = null;
    for (const w of wins) {
      const url = w.url();
      if (url.includes('#overlay')) overlayPage = w;
      else if (url.includes('#dashboard') || !url.includes('#')) dashPage = w;
    }
    return { overlayPage, dashPage };
  };

  let overlayPage = null;
  let dashPage = null;
  for (let i = 0; i < 40; i++) {
    const found = await findWindows();
    overlayPage = found.overlayPage;
    dashPage = found.dashPage;
    if (overlayPage && dashPage) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(overlayPage, 'Overlay window should launch');
  assert.ok(dashPage, 'Dashboard window should open');

  await overlayPage.waitForLoadState('domcontentloaded');
  await dashPage.waitForLoadState('domcontentloaded');
  await dashPage.waitForSelector('text=Live Activity Stream', { timeout: 10000 });
  return { app, overlayPage, dashPage };
}

async function main() {
  // Verify lazy bundle separation before launching Electron
  const assetsDir = path.join(rootDir, 'dist', 'assets');
  const assetFiles = fs.readdirSync(assetsDir);
  const indexChunks = assetFiles.filter((f) => f.startsWith('index-') && f.endsWith('.js'));
  assert.ok(indexChunks.length >= 1, 'Expected built entry chunk');
  for (const chunk of indexChunks) {
    const code = fs.readFileSync(path.join(assetsDir, chunk), 'utf8');
    assert.ok(!code.includes('No personal rules yet'), 'MyCorrectionsPanel must stay lazy-loaded out of entry chunk');
    assert.ok(!code.includes('Nudges you called fair'), 'LearnedSummaryCard must stay lazy-loaded out of entry chunk');
  }
  assert.ok(
    assetFiles.some((f) => f.includes('LearnedSummaryCard')),
    'Expected dedicated lazy chunk for LearnedSummaryCard'
  );
  assert.ok(
    assetFiles.some((f) => f.includes('MyCorrectionsPanel') || f.includes('BlipLearnsSettingsCard')),
    'Expected dedicated lazy chunk for BlipLearnsSettingsCard'
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-e2e-p2-'));
  const dbPath = path.join(tmpDir, 'blip.db');
  const { pastSegmentId } = await createSeededDb(dbPath);

  const { app, overlayPage, dashPage } = await launchApp(tmpDir);

  try {
    // Phase 5 Empty state check on Today tab before adding rules/feedback
    await dashPage.waitForSelector('[data-testid="learned-summary-card"]', { timeout: 8000 });
    await dashPage.waitForSelector('text=Corrections made: 0', { timeout: 6000 });
    await dashPage.waitForSelector('text=No nudge ratings yet', { timeout: 6000 });

    // 1. Focus Dashboard and verify interactive Overlay buttons do NOT steal keyboard focus
    await dashPage.bringToFront();
    await dashPage.locator('button:has-text("Goals & Focus")').focus();

    // Pause CaptureManager polling briefly so real foreground window changes don't race E2E
    await app.evaluate(({ app: eApp }) => {
      const mod = process.getBuiltinModule('module');
      const pathMod = process.getBuiltinModule('path');
      const req = mod.createRequire(pathMod.join(eApp.getAppPath(), 'package.json'));
      const { captureManager } = req('./dist-electron/capture/captureManager.js');
      captureManager.setPaused(true);
      return true;
    });

    const triggerTestNudge = async () => {
      await app.evaluate(async ({ app: eApp }) => {
        const mod = process.getBuiltinModule('module');
        const pathMod = process.getBuiltinModule('path');
        const req = mod.createRequire(pathMod.join(eApp.getAppPath(), 'package.json'));
        const { petStateMachine } = req('./dist-electron/pet/petStateMachine.js');
        petStateMachine.lastNudgeTime = 0;
        petStateMachine.dailyNudgesCount = 0;
        await petStateMachine.triggerNudge(
          'chrome.exe',
          'Lecture 7 - youtube.com - Google Chrome',
          'Drift',
          false
        );
      });
    };

    await triggerTestNudge();
    await overlayPage.waitForSelector('button:has-text("On-goal")', { timeout: 6000 });
    await overlayPage.waitForSelector("text=I'll remember: youtube.com = on-goal/drift", { timeout: 6000 });
    await overlayPage.screenshot({ path: path.join(screensDir, 'overlay-nudge-bubble.png') });

    // Click [Fair] on Overlay and assert Overlay window remains non-focused
    await overlayPage.locator('button:has-text("Fair")').first().click();
    const focusAfterFair = await app.evaluate(({ BrowserWindow }) => {
      const wins = BrowserWindow.getAllWindows();
      const ov = wins.find((w) => w.webContents.getURL().includes('#overlay'));
      const ds = wins.find((w) => !w.webContents.getURL().includes('#overlay'));
      return { overlayFocused: ov?.isFocused() ?? true, dashFocused: ds?.isFocused() ?? false };
    });
    assert.equal(focusAfterFair.overlayFocused, false, 'Overlay must NEVER steal focus when Fair is clicked');

    // Phase 4 Teach-me bubble: [On-goal] [Drift] [Skip] + non-focus-stealing + 7-day Skip snooze
    await app.evaluate(async ({ app: eApp }) => {
      const mod = process.getBuiltinModule('module');
      const pathMod = process.getBuiltinModule('path');
      const req = mod.createRequire(pathMod.join(eApp.getAppPath(), 'package.json'));
      const { petStateMachine } = req('./dist-electron/pet/petStateMachine.js');
      petStateMachine.showTeachBubble(
        'Is news.ycombinator.com on-goal?',
        {
          app: 'chrome.exe',
          title: 'Hacker News - news.ycombinator.com',
          category: 'browsing-unknown',
          suggestedApp: 'chrome',
          suggestedDomain: 'news.ycombinator.com',
          suggestedKeyword: 'Hacker News'
        },
        'tm_e2e_1'
      );
    });
    await overlayPage.waitForSelector('text=Is news.ycombinator.com on-goal?', { timeout: 6000 });
    await overlayPage.waitForSelector('button:has-text("Skip")', { timeout: 6000 });
    await overlayPage.screenshot({ path: path.join(screensPhase4Dir, 'overlay-teach-me-bubble.png') });
    await overlayPage.locator('button:has-text("Skip")').first().click();
    await new Promise((r) => setTimeout(r, 250));
    const focusAfterSkip = await app.evaluate(({ BrowserWindow }) => {
      const wins = BrowserWindow.getAllWindows();
      const ov = wins.find((w) => w.webContents.getURL().includes('#overlay'));
      return { overlayFocused: ov?.isFocused() ?? true };
    });
    assert.equal(focusAfterSkip.overlayFocused, false, 'Overlay must NEVER steal focus when Skip is clicked');

    // Trigger nudge again and click [On-goal] on Overlay -> undo pill appears -> rule applied on next capture tick!
    await triggerTestNudge();
    await overlayPage.waitForSelector('button:has-text("On-goal")', { timeout: 6000 });
    await overlayPage.locator('button:has-text("On-goal")').first().click();
    await overlayPage.waitForSelector('button:has-text("Undo")', { timeout: 6000 });

    const nextTickResult = await app.evaluate(({ app: eApp }) => {
      const mod = process.getBuiltinModule('module');
      const pathMod = process.getBuiltinModule('path');
      const req = mod.createRequire(pathMod.join(eApp.getAppPath(), 'package.json'));
      const { captureManager } = req('./dist-electron/capture/captureManager.js');
      const { classifier } = req('./dist-electron/classify/classifier.js');
      captureManager.recordActiveSegment(
        'chrome.exe',
        'Lecture 7 - youtube.com - Google Chrome',
        'https://youtube.com/watch?v=7',
        '',
        Date.now(),
        0,
        false
      );
      const cur = captureManager.getCurrentSegment();
      const quick = classifier.quickClassify('chrome.exe', 'Lecture 7 - youtube.com - Google Chrome', 'https://youtube.com/watch?v=7');
      return { curCategory: cur?.category, quickSource: quick.source, quickVerdict: quick.userVerdict };
    });
    assert.equal(nextTickResult.quickSource, 'user-rule');
    assert.equal(nextTickResult.quickVerdict, 'on-goal');
    assert.notEqual(nextTickResult.curCategory, 'entertainment', 'Next tick should apply user rule immediately');

    // Click Undo on Overlay -> rule removed
    await overlayPage.locator('button:has-text("Undo")').first().click();
    await new Promise((r) => setTimeout(r, 400));

    // 2. Dashboard timeline row [On-goal] -> Modal preview -> Save with Also Fix Today -> Score increases & Past unchanged
    await dashPage.bringToFront();
    const scoreBeforeText = await dashPage.locator('.display-xl.tnum').first().innerText();
    const scoreBefore = Number(scoreBeforeText.trim());

    const row = dashPage.locator('.activity-segment-row', { hasText: 'Lecture 7 - youtube.com' }).first();
    await row.locator('button:has-text("On-goal")').click();

    await dashPage.waitForSelector("text=I'll remember: youtube.com = on-goal", { timeout: 6000 });
    await dashPage.waitForSelector('text=Only today is recalculated; past days stay untouched.', { timeout: 6000 });
    await dashPage.screenshot({ path: path.join(screensDir, 'correction-modal.png') });

    await dashPage.locator('button:has-text("Save rule")').click();
    await dashPage.waitForSelector('[role="status"] >> button:has-text("Undo")', { timeout: 6000 });
    await dashPage.screenshot({ path: path.join(screensDir, 'timeline-undo-toast.png') });

    const scoreAfter = Number((await dashPage.locator('.display-xl.tnum').first().innerText()).trim());
    assert.ok(scoreAfter > scoreBefore, `Expected Focus Score to improve (${scoreBefore} -> ${scoreAfter})`);

    // Undo in Dashboard -> reverts today's score cleanly
    await dashPage.locator('[role="status"] >> button:has-text("Undo")').click();
    await new Promise((r) => setTimeout(r, 500));
    const scoreReverted = Number((await dashPage.locator('.display-xl.tnum').first().innerText()).trim());
    assert.equal(scoreReverted, scoreBefore, 'Undo should restore Today Focus Score cleanly');

    // Save two rules cleanly for My corrections test (youtube.com = on-goal, slack = drift)
    await row.locator('button:has-text("On-goal")').click();
    await dashPage.locator('button:has-text("Save rule")').click();
    await new Promise((r) => setTimeout(r, 300));

    // Phase 5 Populated LearnedSummaryCard check (corrections, top rule, fair ratio 100%)
    await dashPage.waitForSelector('text=Corrections made: 1', { timeout: 6000 });
    await dashPage.waitForSelector('[data-learned-rule="youtube.com"]', { timeout: 6000 });
    await dashPage.waitForSelector('text=Nudges you called fair: 100%', { timeout: 6000 });
    const learnedCardEl = dashPage.locator('[data-testid="learned-summary-card"]');
    await learnedCardEl.scrollIntoViewIfNeeded();
    await dashPage.screenshot({ path: path.join(screensPhase5Dir, 'dashboard-learned-card.png') });

    const slackRow = dashPage.locator('.activity-segment-row', { hasText: '#general - Workspace' }).first();
    await slackRow.locator('button:has-text("Drift")').click();
    await dashPage.locator('button:has-text("This app")').click();
    await dashPage.locator('button:has-text("Save rule")').click();
    await new Promise((r) => setTimeout(r, 300));

    // 3. Settings > My corrections: list, search, edit verdict, delete, off-switch
    await dashPage.locator('button[title="Settings"]').click();
    await dashPage.waitForSelector('text=My corrections', { timeout: 8000 });
    await dashPage.waitForSelector('text=youtube.com', { timeout: 6000 });
    await dashPage.waitForSelector('text=slack', { timeout: 6000 });

    const searchInput = dashPage.locator('input[placeholder*="Filter rules"]');
    await searchInput.fill('slack');
    assert.equal(await dashPage.locator('[data-rule-id] >> text=youtube.com').count(), 0);
    await searchInput.fill('');

    // Delete slack, verify youtube.com remains
    await dashPage.locator('button[aria-label="Delete rule slack"]').click();
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(await dashPage.locator('[data-rule-id] >> text=slack').count(), 0);
    assert.equal(await dashPage.locator('[data-rule-id] >> text=youtube.com').count(), 1);
    await dashPage.screenshot({ path: path.join(screensDir, 'settings-my-corrections.png') });

    // Phase 3 Settings: Idle & break guard + Focus loop smoothing + idleThresholdSec persistence
    await dashPage.waitForSelector('text=Idle & break guard', { timeout: 6000 });
    await dashPage.waitForSelector('text=Focus loop smoothing', { timeout: 6000 });
    const thresholdInput = dashPage.locator('#learn-idle-threshold-input');
    assert.equal(await thresholdInput.inputValue(), '180');
    await thresholdInput.fill('240');
    await thresholdInput.blur();
    await new Promise((r) => setTimeout(r, 250));
    await dashPage.screenshot({ path: path.join(screensPhase3Dir, 'settings-idle-smoothing.png') });

    // Phase 4 Settings: Capture & OCR denylist custom entry add
    await dashPage.waitForSelector('text=Apps Blip never reads screen text from', { timeout: 6000 });
    await dashPage.locator('#learn-denylist-add-input').fill('mail.fastmail.com');
    await dashPage.locator('#learn-denylist-add-input').locator('..').locator('button:has-text("Add")').click();
    await dashPage.waitForSelector('[data-denylist-custom="mail.fastmail.com"]', { timeout: 6000 });
    await dashPage.screenshot({ path: path.join(screensPhase4Dir, 'settings-ocr-denylist.png') });

    // Close Settings, open Goals & Focus -> test Phase 3 Goal template pills
    await dashPage.locator('button:has-text("Dashboard")').first().click();
    await dashPage.locator('button:has-text("Goals & Focus")').first().click();
    await dashPage.waitForSelector('[data-testid="goal-template-coding"]', { timeout: 6000 });
    await dashPage.locator('[data-testid="goal-template-coding"]').click();
    const appsInput = dashPage.locator('#goal-apps-input');
    assert.ok((await appsInput.inputValue()).includes('windowsterminal'), 'Coding template should pre-fill apps');
    await dashPage.locator('#goal-title-input').fill('Ship templated sprint');
    await dashPage.locator('button[type="submit"]:has-text("Add Goal")').click();
    await dashPage.waitForSelector('text=Ship templated sprint', { timeout: 6000 });
    await dashPage.screenshot({ path: path.join(screensPhase3Dir, 'goals-templates.png') });

    // Close app, verify past segment stayed unchanged on disk
    await app.close();

    const checkDb = await openWritableSqlite(dbPath, { readonly: true });
    const pastRow = checkDb.prepare('SELECT category, label FROM segments WHERE id = ?').get(pastSegmentId);
    checkDb.close();
    assert.equal(pastRow.category, 'entertainment', 'Past days must NEVER be rewritten');

    // 4. Restart Electron with same userDataDir -> verify youtube.com + idleThresholdSec=240 persisted
    const restarted = await launchApp(tmpDir);
    try {
      await restarted.dashPage.locator('button[title="Settings"]').click();
      await restarted.dashPage.waitForSelector('text=My corrections', { timeout: 8000 });
      await restarted.dashPage.waitForSelector('text=youtube.com', { timeout: 6000 });
      assert.equal(await restarted.dashPage.locator('[data-rule-id] >> text=slack').count(), 0);
      assert.equal(await restarted.dashPage.locator('#learn-idle-threshold-input').inputValue(), '240');
      await restarted.dashPage.waitForSelector('[data-denylist-custom="mail.fastmail.com"]', { timeout: 6000 });
      const snoozedPersisted = await restarted.app.evaluate(({ app: eApp }) => {
        const mod = process.getBuiltinModule('module');
        const pathMod = process.getBuiltinModule('path');
        const req = mod.createRequire(pathMod.join(eApp.getAppPath(), 'package.json'));
        const { learnStore } = req('./dist-electron/main/learn/index.js');
        return learnStore.getLearnSettings().teachMe.snoozed.some((s) => s.matcher === 'news.ycombinator.com');
      });
      assert.equal(snoozedPersisted, true, 'Teach-me Skip 7-day snooze should persist across restart');
    } finally {
      await restarted.app.close();
    }

    console.log('E2E Phase 2 + 3 + 4 + 5 (Overlay, Corrections, Undo, Goal Templates, Idle/Smoothing, Teach-me, OCR Denylist, LearnedSummaryCard, Restart persistence): PASS');
  } finally {
    try {
      await app.close();
    } catch {}
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
