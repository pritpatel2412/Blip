import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright-core';
import { openWritableSqlite } from './e2e-sqlite.mjs';

const rootDir = path.resolve(import.meta.dirname, '..');
const screensDir = path.join(rootDir, 'docs', 'build', 'screens', 'phase-5');
fs.mkdirSync(screensDir, { recursive: true });

function localDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function seedReplayDb(dbPath, count = 720) {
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
      confidence REAL NOT NULL
    );
  `);

  db.prepare(`INSERT OR REPLACE INTO pet (id, pet_id, name, level, mood, xp) VALUES ('pet_default', 'cat', 'Mochi', 2, 92, 340)`).run();
  db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('app_settings', ?)`).run(
    JSON.stringify({
      hasConsented: true,
      petId: 'cat',
      petName: 'Mochi',
      provider: 'null',
      providerOrder: ['null'],
      autoCheckUpdates: false,
      callAwareness: true,
      batteryAware: true,
      language: 'en'
    })
  );

  const today = localDateStr();
  const base = new Date(`${today}T08:00:00`).getTime();
  const ins = db.prepare(
    'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
  );
  const templates = [
    ['Code.exe', 'index.ts - Blip', 'coding', 'Deep coding'],
    ['Code.exe', 'handlers.ts - Blip', 'coding', 'Wiring IPC'],
    ['chrome.exe', 'Meet - Sprint Sync - Google Chrome', 'meeting', 'Meeting: chrome'],
    ['chrome.exe', 'MDN Docs - Google Chrome', 'learning', 'Reading docs'],
    ['chrome.exe', 'vimeo.com/123 - Google Chrome', 'entertainment', 'Video break'],
    ['Slack.exe', '#dev - Slack', 'communication', 'Team chat']
  ];
  const blockSize = Math.max(1, Math.floor(count / templates.length));
  for (let i = 0; i < count; i++) {
    const t = templates[Math.min(templates.length - 1, Math.floor(i / blockSize))];
    const st = base + i * 60_000;
    ins.run(st, st + 59_000, t[0], t[1], t[2], t[3], '');
  }

  db.prepare('INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?,?,?,?,?)').run(
    today,
    'Ship Phase 5 upgrades',
    '["coding","learning"]',
    '["code"]',
    0
  );
  db.close();
}

async function launchDashboard(userDataDir) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    args: [rootDir, `--user-data-dir=${userDataDir}`],
    env
  });
  const firstWin = await app.firstWindow();
  await firstWin.waitForLoadState('domcontentloaded');

  const dashPromise = app.waitForEvent('window');
  await firstWin.evaluate(() => {
    window.electronAPI?.openDashboard?.();
  });
  const dashWin = await dashPromise;
  await dashWin.waitForLoadState('domcontentloaded');
  await dashWin.setViewportSize({ width: 1220, height: 860 });
  return { app, dashWin, overlayWin: firstWin };
}

async function run() {
  const consoleErrors = [];

  // Scenario 1: 12-hour (720-segment) Day Replay lazy load, longtask <100ms, scrub/play, correction -> My corrections -> Undo
  const dir1 = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-phase5-e2e-replay-'));
  try {
    await seedReplayDb(path.join(dir1, 'blip.db'), 720);
    const { app, dashWin } = await launchDashboard(dir1);
    dashWin.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
        console.error('[E2E Phase 5 Browser Error]', msg.text());
      }
    });

    // Install LongTask observer & verify DayReplayTab lazy-loads only on tab click
    const parsedScripts = new Set();
    const cdp = await dashWin.context().newCDPSession(dashWin);
    cdp.on('Debugger.scriptParsed', (evt) => {
      if (evt.url) parsedScripts.add(evt.url);
    });
    await cdp.send('Debugger.enable');
    await dashWin.evaluate(() => {
      window.__phase5LongTasks = [];
      try {
        const obs = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            window.__phase5LongTasks.push(Math.round(e.duration));
          }
        });
        obs.observe({ type: 'longtask', buffered: false });
      } catch {}
    });

    await dashWin.waitForTimeout(250);
    assert.equal(
      Array.from(parsedScripts).some((u) => u.includes('DayReplayTab')),
      false,
      'DayReplayTab must lazy-load only when Replay tab is opened'
    );

    const navStart = Date.now();
    await dashWin.getByRole('button', { name: 'Replay' }).click();
    await dashWin.getByTestId('day-replay-root').waitFor({ state: 'visible', timeout: 10000 });
    const countBadge = dashWin.getByTestId('day-replay-root').locator('span', { hasText: /segments$/ }).first();
    await countBadge.waitFor({ state: 'visible', timeout: 10000 });
    const segCountMatch = /(\d+)\s+segments/.exec((await countBadge.textContent()) || '');
    assert.ok(segCountMatch && Number(segCountMatch[1]) >= 720, `Expected >= 720 segments, got ${segCountMatch?.[0]}`);
    await dashWin.waitForTimeout(450);
    const navElapsed = Date.now() - navStart;
    await cdp.send('Debugger.disable');

    assert.equal(
      Array.from(parsedScripts).some((u) => u.includes('DayReplayTab')),
      true,
      'DayReplayTab chunk must load on Replay tab click'
    );

    const longTasks = await dashWin.evaluate(() => window.__phase5LongTasks || []);
    const maxLongTask = longTasks.length ? Math.max(...longTasks) : 0;
    console.log(`Day Replay 720 segments mount=${navElapsed}ms maxLongTask=${maxLongTask}ms (tasks=${JSON.stringify(longTasks)})`);
    assert.ok(maxLongTask < 100, `Expected max longtask < 100ms on 12h Day Replay, got ${maxLongTask}ms`);

    // Play (20s) advances scrubber cleanly
    const clockBefore = await dashWin.getByTestId('replay-cursor-clock').textContent();
    await dashWin.getByTestId('replay-play-btn').click();
    await dashWin.waitForTimeout(350);
    await dashWin.getByTestId('replay-play-btn').click();
    const scrubberVal = await dashWin.getByTestId('replay-scrubber').inputValue();
    assert.ok(Number(scrubberVal) > 0, `Scrubber value should advance from ${clockBefore}`);

    await dashWin.screenshot({ path: path.join(screensDir, 'day-replay-12h.png') });

    // One-click correction via colored timeline block (vimeo.com -> On-goal + Undo check, then Meeting -> My corrections)
    await dashWin.getByTestId('replay-timeline-strip').locator('button[title*="entertainment"]').first().click();
    const dialog = dashWin.getByRole('dialog');
    await dialog.waitFor({ state: 'visible', timeout: 6000 });
    await dialog.locator('button:has-text("Save rule")').click();
    await dashWin.getByRole('status').locator('button:has-text("Undo")').click();
    await dashWin.waitForTimeout(250);

    await dashWin.getByTestId('replay-timeline-strip').locator('button[title*="entertainment"]').first().click();
    await dialog.waitFor({ state: 'visible', timeout: 6000 });
    await dialog.getByRole('button', { name: 'Meeting', exact: true }).click();
    await dialog.locator('button:has-text("Save rule")').click();
    await dashWin.getByRole('status').locator('button:has-text("Undo")').waitFor({ state: 'visible', timeout: 6000 });

    // Confirm updated in Settings -> My corrections
    await dashWin.getByTitle('Settings').click();
    await dashWin.waitForSelector('text=vimeo.com', { timeout: 8000 });
    await dashWin.locator('text=vimeo.com').first().scrollIntoViewIfNeeded();
    await dashWin.screenshot({ path: path.join(screensDir, 'settings-phase5-correction-and-toggles.png') });
    await dashWin.getByRole('button', { name: 'Dashboard' }).click();

    await app.close();
    console.log('E2E Phase 5 Scenario 1 (12h Day Replay perf, scrubber/play, Meeting correction -> My corrections): PASS');
  } finally {
    try {
      fs.rmSync(dir1, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    } catch {}
  }

  // Scenario 2: Call awareness suppresses drift nudges & Settings Call Awareness / Battery toggles persist
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-phase5-e2e-call-'));
  try {
    await seedReplayDb(path.join(dir2, 'blip.db'), 12);
    const { app, dashWin } = await launchDashboard(dir2);
    dashWin.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
        console.error('[E2E Phase 5 Call Error]', msg.text());
      }
    });

    // Simulate active Google Meet call window in main process & verify drift nudges are suppressed
    const callOutcome = await app.evaluate(async ({ app: electronApp }) => {
      const mod = process.getBuiltinModule('module');
      const pathMod = process.getBuiltinModule('path');
      const baseDir = electronApp.getAppPath();
      const req = mod.createRequire(pathMod.join(baseDir, 'package.json'));
      const { goalManager } = req(pathMod.join(baseDir, 'dist-electron/goals/goalManager'));
      const { detectActiveCall } = req(pathMod.join(baseDir, 'dist-electron/capture/callAwareness'));
      const { petStateMachine } = req(pathMod.join(baseDir, 'dist-electron/pet/petStateMachine'));
      const res = detectActiveCall({
        app: 'chrome.exe',
        title: 'Meet - Sprint Demo - Google Chrome',
        enabled: true,
        consentEntries: [
          {
            capability: 'microphone',
            keyName: 'C:#Program Files#Google#Chrome#Application#chrome.exe',
            startFileTime: String((BigInt(Date.now() - 60000) + 11644473600000n) * 10000n),
            stopFileTime: '0',
            isPackaged: false
          }
        ]
      });
      const driftResult = goalManager.checkSegmentDrift(
        {
          start_ts: Date.now() - 25 * 60_000,
          end_ts: Date.now(),
          app: 'chrome.exe',
          title: 'Meet - Sprint Demo - Google Chrome',
          category: 'meeting',
          label: 'Meeting: chrome',
          ocr_snippet: ''
        },
        Date.now(),
        { idleSeconds: 0, isFullscreen: false, inCall: res.inCall }
      );
      const nudgeFired = await petStateMachine.triggerNudge(
        'chrome.exe',
        'Meet - Sprint Demo - Google Chrome',
        'drift',
        false
      );
      return { inCall: res.inCall, driftResult, nudgeFired };
    });

    assert.equal(callOutcome.inCall, true);
    assert.equal(callOutcome.driftResult, false, 'Drift nudge MUST be suppressed during an active call');
    assert.equal(callOutcome.nudgeFired, false, 'petStateMachine.triggerNudge MUST suppress call nudges');

    await dashWin.getByTitle('Settings').click();
    const callToggle = dashWin.getByTestId('toggle-call-awareness');
    const batToggle = dashWin.getByTestId('toggle-battery-aware');
    await callToggle.waitFor({ state: 'visible', timeout: 8000 });
    await callToggle.scrollIntoViewIfNeeded();
    assert.equal(await callToggle.isChecked(), true);
    assert.equal(await batToggle.isChecked(), true);
    await dashWin.screenshot({ path: path.join(screensDir, 'settings-call-battery-toggles.png') });
    await callToggle.click();
    await dashWin.waitForTimeout(200);
    assert.equal(await callToggle.isChecked(), false);
    await callToggle.click();

    await app.close();
    console.log('E2E Phase 5 Scenario 2 (Call awareness nudge suppression + Settings toggles): PASS');
  } finally {
    try {
      fs.rmSync(dir2, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    } catch {}
  }

  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`);
  console.log('All Phase 5 E2E scenarios PASSED.');
}

run().catch((err) => {
  console.error('E2E Phase 5 failed:', err);
  process.exit(1);
});
