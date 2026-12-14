import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { _electron as electron } from 'playwright-core';
import { openWritableSqlite } from './e2e-sqlite.mjs';

const require = createRequire(import.meta.url);

const rootDir = path.resolve(import.meta.dirname, '..');
const screensDir = path.join(rootDir, 'docs', 'build', 'logs', 'screens', 'v1.0.6');
fs.mkdirSync(screensDir, { recursive: true });

function localDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addLocalDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return localDateStr(dt);
}

async function createPreseededDb(dbPath, { seed120Days }) {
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
  db.prepare(`INSERT INTO pet (id, pet_id, name, level, mood, xp) VALUES ('pet_default', 'cat', 'Mochi', 2, 92, 240)`).run();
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
      titlesOnlyMode: false,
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

  let targetClickDate = '';
  const today = localDateStr(new Date());

  if (seed120Days) {
    const insSeg = db.prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
    );
    const insGoal = db.prepare(
      'INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?,?,?,?,?)'
    );
    const insSum = db.prepare('INSERT INTO daily_summaries (date, json, created_ts) VALUES (?,?,?)');

    db.exec('BEGIN TRANSACTION;');
    try {
      for (let offset = 119; offset >= 0; offset--) {
        const dStr = addLocalDays(today, -offset);

        // Leave a few historical gaps (hollow zero-segment days) and one <15m filled L0 day
        if (offset === 30 || offset === 31 || offset === 75) {
          continue;
        }
        if (offset === 40) {
          const tsL0 = new Date(`${dStr}T11:00:00`).getTime();
          insSeg.run(tsL0, tsL0 + 10 * 60000, 'explorer', 'Folder', 'admin', 'admin', '');
          continue;
        }

        // Guarantee recent 10-day streak >= 30m so milestone 7 triggers & celebrate pose renders
        const focusBlocks =
          offset <= 9
            ? offset === 2
              ? 6 // peak best day (6 * 40m = 240m)
              : 2
            : 1 + ((119 - offset) % 4);

        const baseMorning = new Date(`${dStr}T09:30:00`).getTime();
        for (let b = 0; b < focusBlocks; b++) {
          const s = baseMorning + b * 55 * 60000;
          insSeg.run(s, s + 40 * 60000, 'Code', 'E2E_PRIVATE_TITLE_DO_NOT_LEAK.ts', 'coding', 'coding', '');
        }
        // Small break / off-goal block
        insSeg.run(
          baseMorning + 10 * 60000,
          baseMorning + 20 * 60000,
          'chrome',
          'News - Chrome',
          'entertainment',
          'entertainment',
          ''
        );

        insGoal.run(dStr, 'E2E_PRIVATE_GOAL_DO_NOT_LEAK', JSON.stringify(['coding']), '[]', bToInt(offset % 2 === 0));

        if (offset === 2) {
          targetClickDate = dStr;
          insSum.run(
            dStr,
            JSON.stringify({
              date: dStr,
              headline: 'Deep morning flow across four focused coding blocks.',
              wins: ['Completed daily coding target', '240 minutes deep focus with zero drift'],
              time_sinks: ['Short mid-day browser check'],
              one_experiment_for_tomorrow: 'Silence chat notifications during morning sprint.',
              pet_message: 'Mochi is proud of your focus!'
            }),
            Date.now()
          );
        }
      }
      db.exec('COMMIT;');
    } catch (e) {
      db.exec('ROLLBACK;');
      throw e;
    }
  }

  db.close();
  return { today, targetClickDate };
}

function bToInt(v) {
  return v ? 1 : 0;
}

async function launchWithUserData(userDataDir) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    args: [rootDir, `--user-data-dir=${userDataDir}`],
    env
  });

  // Wait for initial overlay window, then open Dashboard using real IPC path
  const firstWin = await app.firstWindow();
  await firstWin.waitForLoadState('domcontentloaded');

  const dashPromise = app.waitForEvent('window');
  await firstWin.evaluate(() => {
    window.electronAPI?.openDashboard?.();
  });
  const dashWin = await dashPromise;
  await dashWin.waitForLoadState('domcontentloaded');
  await dashWin.setViewportSize({ width: 1220, height: 840 });
  return { app, dashWin };
}

async function run() {
  // 1. New empty user state
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-e2e-empty-'));
  try {
    await createPreseededDb(path.join(emptyDir, 'blip.db'), { seed120Days: false });
    const { app, dashWin } = await launchWithUserData(emptyDir);
    await dashWin.getByRole('button', { name: 'Year in Blips' }).click();
    await dashWin.getByTestId('year-in-blips-empty').waitFor({ state: 'visible', timeout: 10000 });
    await dashWin.screenshot({ path: path.join(screensDir, 'year-empty-state.png') });
    await app.close();
    await new Promise((r) => setTimeout(r, 400));
    console.log('E2E Scenario 1 (Empty state): PASS');
  } finally {
    try {
      fs.rmSync(emptyDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    } catch {}
  }

  // 2. 120-day seeded history, dark screenshot, day panel, keyboard nav, share image, off switch
  const seededDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-e2e-120d-'));
  try {
    const { today, targetClickDate } = await createPreseededDb(path.join(seededDir, 'blip.db'), { seed120Days: true });
    const { app, dashWin } = await launchWithUserData(seededDir);

    await dashWin.getByRole('button', { name: 'Year in Blips' }).click();
    await dashWin.getByTestId('year-in-blips-tab').waitFor({ state: 'visible', timeout: 10000 });

    const gridCells = await dashWin.locator('[role="gridcell"]').count();
    assert.ok(gridCells >= 365, `Expected full grid cells, got ${gridCells}`);

    const celebratePose = await dashWin.getByTestId('yb-pet-sprite').getAttribute('data-pose');
    assert.strictEqual(celebratePose, 'celebrate', 'Expected celebrate pose on 7-day milestone');

    // Screenshot main dark view (100% scale) and scaled/compact (840px ~150% scale)
    await dashWin.screenshot({ path: path.join(screensDir, 'year-dark-100.png') });
    await dashWin.setViewportSize({ width: 840, height: 640 });
    await dashWin.screenshot({ path: path.join(screensDir, 'year-dark-scaled.png') });
    await dashWin.setViewportSize({ width: 1220, height: 840 });

    // Click target day -> Day detail side panel appears with nightly recap & Focus Score
    await dashWin.locator(`[data-date="${targetClickDate}"]`).click();
    await dashWin.getByTestId('yb-day-panel').waitFor({ state: 'visible', timeout: 8000 });
    const panelText = await dashWin.getByTestId('yb-day-panel').textContent();
    assert.ok(panelText && panelText.includes('Deep morning flow across four focused coding blocks.'));
    assert.ok(panelText.includes('/ 100'));
    await dashWin.screenshot({ path: path.join(screensDir, 'year-day-panel.png') });

    // Keyboard navigation: focus square -> ArrowLeft (previous week) -> Enter opens that date
    const startBtn = dashWin.locator(`[data-date="${targetClickDate}"]`);
    await startBtn.focus();
    await dashWin.keyboard.press('ArrowLeft');
    const expectedPrevWeekDate = addLocalDays(targetClickDate, -7);
    const activeDate = await dashWin.evaluate(() => document.activeElement?.getAttribute('data-date'));
    assert.strictEqual(activeDate, expectedPrevWeekDate, 'ArrowLeft should move 1 column (7 days) left');
    await dashWin.keyboard.press('Enter');
    await dashWin.waitForTimeout(300);

    // Toggle metric segmented control
    await dashWin.getByRole('tab', { name: 'Goals done' }).click();
    assert.strictEqual(await dashWin.getByRole('tab', { name: 'Goals done' }).getAttribute('aria-selected'), 'true');
    await dashWin.getByRole('tab', { name: 'Focus minutes' }).click();

    // Save Share Image (mock Electron dialog destination strictly inside E2E runner)
    const shareTarget = path.join(seededDir, 'exported-share-card.png');
    await app.evaluate(({ dialog }, outPath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: outPath });
    }, shareTarget);

    await dashWin.getByTestId('yb-save-share').click();
    await dashWin.getByTestId('yb-share-status').waitFor({ state: 'visible', timeout: 8000 });
    assert.ok(fs.existsSync(shareTarget), 'Share PNG should exist on disk');
    const pngBytes = fs.readFileSync(shareTarget);
    assert.strictEqual(pngBytes.readUInt32BE(0), 0x89504e47);
    assert.ok(!pngBytes.toString('utf8').includes('E2E_PRIVATE_'));
    fs.copyFileSync(shareTarget, path.join(screensDir, 'year-share-card.png'));

    // Capture all 10 pet theme previews cleanly
    const petGalleryDir = path.join(screensDir, 'pet-themes');
    fs.mkdirSync(petGalleryDir, { recursive: true });
    const pets = [
      { id: 'cat', name: 'Mochi' },
      { id: 'capybara', name: 'Yuzu' },
      { id: 'axolotl', name: 'Pip' },
      { id: 'boba', name: 'Boba' },
      { id: 'dragon', name: 'Minty' },
      { id: 'eyeball', name: 'Blinky' },
      { id: 'raccoon', name: 'Bandit' },
      { id: 'tardigrade', name: 'Cosmo' },
      { id: 'mushroom', name: 'Spore' },
      { id: 'pickle', name: 'Sir Pickle' }
    ];
    for (const pet of pets) {
      await dashWin.evaluate(async (p) => {
        await window.electronAPI.saveSettings({ petId: p.id, petName: p.name });
      }, pet);
      await dashWin.reload({ waitUntil: 'domcontentloaded' });
      await dashWin.getByRole('button', { name: 'Year in Blips' }).click();
      await dashWin.locator(`[data-testid="year-in-blips-tab"][data-pet-id="${pet.id}"]`).waitFor({ state: 'visible', timeout: 8000 });
      await dashWin.screenshot({ path: path.join(petGalleryDir, `${pet.id}.png`) });
    }
    // Restore Mochi before off-switch check
    await dashWin.evaluate(async () => {
      await window.electronAPI.saveSettings({ petId: 'cat', petName: 'Mochi' });
    });

    // Settings off switch hides Year in Blips tab cleanly
    await dashWin.getByTitle('Settings').click();
    const toggle = dashWin.getByLabel('Show "Year in Blips" tab in Dashboard');
    await toggle.waitFor({ state: 'visible', timeout: 8000 });
    await toggle.uncheck();
    await dashWin.getByRole('button', { name: 'Dashboard' }).click();
    await dashWin.waitForTimeout(300);
    const yearTabCount = await dashWin.getByRole('button', { name: 'Year in Blips' }).count();
    assert.strictEqual(yearTabCount, 0, 'Year in Blips tab should be hidden when turned off in Settings');

    await app.close();
    await new Promise((r) => setTimeout(r, 400));
    console.log('E2E Scenario 2 (120d heatmap, day panel, keyboard, share PNG, Settings off-switch): PASS');
  } finally {
    try {
      fs.rmSync(seededDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    } catch {}
  }
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
