// Seed a blip.db with N days of realistic activity for dashboard/perf tests.
// Uses the app's real DB layer (schema-compatible, whichever engine loads).
// Usage: node scripts/perf/seed-data.js <output-dir> [days=30] [segmentsPerDay=480]
'use strict';
const fs = require('fs');
const path = require('path');

const { ROOT } = require('./lib/common');

(async () => {
  const outDir = process.argv[2];
  const days = Number(process.argv[3] || 30);
  const perDay = Number(process.argv[4] || 480);
  if (!outDir) {
    console.error('usage: node scripts/perf/seed-data.js <output-dir> [days] [segmentsPerDay]');
    process.exit(2);
  }
  fs.mkdirSync(outDir, { recursive: true });

  // Use the app's own database layer (falls back to sql.js under plain Node
  // when the Electron-ABI build is present — same on-disk format either way).
  const { initDatabase, closeDatabase } = require(path.join(ROOT, 'dist-electron', 'db', 'database.js'));
  const { saveSettings } = require(path.join(ROOT, 'dist-electron', 'db', 'settings.js'));
  const { classifier } = require(path.join(ROOT, 'dist-electron', 'classify', 'classifier.js'));

  const dbPath = path.join(outDir, 'blip.db');
  const db = await initDatabase(dbPath);

  const CATS = ['coding', 'writing', 'learning', 'communication', 'entertainment', 'social', 'browsing-unknown', 'admin'];
  const APPS = ['Code.exe', 'chrome.exe', 'notion.exe', 'OUTLOOK.EXE', 'WindowsTerminal.exe', 'slack.exe', 'figma.exe', 'excel.exe'];
  const TITLES = [
    'petStateMachine.ts - Visual Studio Code',
    'GitHub PR review - Chrome',
    'Roadmap planning - Notion',
    'Inbox triage - Outlook',
    'npm run build - Terminal',
    'Team channel - Slack',
    'Design review - Figma',
    'Budget sheet - Excel'
  ];
  const SNIPPETS = [
    'function updateProfile(partial) { const current = this.getProfile(); ... }',
    'fix: reduce write amplification in the sql.js persistence path',
    'notes for tomorrow standup: finish the perf harness and run baseline',
    'meeting notes — quarterly planning and roadmap adjustments',
    'SELECT id, start_ts, end_ts FROM segments WHERE end_ts >= ?',
    'chore: bump dependencies and rerun the smoke benchmark',
    ''
  ];

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  console.log(`Seeding ${days} days x ${perDay} segments -> ${dbPath}`);
  const t0 = Date.now();
  let total = 0;
  for (let d = days; d >= 1; d--) {
    const dayStart = new Date(new Date(now - d * dayMs).toDateString()).getTime();
    for (let i = 0; i < perDay; i++) {
      const start = dayStart + 9 * 3600 * 1000 + i * ((14 * 3600 * 1000) / perDay);
      const dur = 20_000 + (i * 7919) % 400_000;
      const end = start + dur;
      const cat = CATS[i % CATS.length];
      const app = APPS[i % APPS.length];
      const title = TITLES[i % TITLES.length];
      // ~40% of segments carry an OCR snippet (150-900 chars)
      const snip = i % 5 < 2 ? SNIPPETS[i % SNIPPETS.length].repeat(1 + (i % 3)) : '';
      db.prepare(
        `INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(start, end, app, title, cat, `${cat}: ${title.slice(0, 40)}`, snip.slice(0, 1500));
      total++;
    }
    if (d % 10 === 0) {
      await db.flush();
      console.log(`  ...${days - d + 1}/${days} days (${total} segments)`);
    }
  }
  await db.flush();

  // Seed goals for today + summaries so the dashboard has content
  saveSettings({ hasConsented: true, captureIntervalSec: 5, ocrMinIntervalSec: 30 });
  closeDatabase();

  const sizeMB = (fs.statSync(dbPath).size / 1024 / 1024).toFixed(2);
  console.log(`Done: ${total} segments in ${((Date.now() - t0) / 1000).toFixed(1)}s, db = ${sizeMB} MB`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
