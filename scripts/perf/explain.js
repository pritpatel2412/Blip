// EXPLAIN QUERY PLAN for every hot query in the app, against a seeded DB.
// Usage: node scripts/perf/explain.js <blip.db>
'use strict';
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const QUERIES = {
  'timeline (today, LIMIT 200)': `
    SELECT id, start_ts, end_ts, app, title, category, label
    FROM segments WHERE end_ts >= ? AND start_ts <= ? ORDER BY start_ts DESC LIMIT 200`,
  'focus scan (day range)': `
    SELECT category, app, start_ts, end_ts
    FROM segments WHERE end_ts >= ? AND start_ts <= ? AND category != 'idle' ORDER BY start_ts ASC`,
  'weekly scan (14 days)': `
    SELECT start_ts, category, (end_ts - start_ts) as dur
    FROM segments WHERE start_ts >= ? AND start_ts < ? AND category != 'idle'`,
  'refreshProfile (7 days)': `
    SELECT category, (end_ts - start_ts) as duration
    FROM segments WHERE start_ts >= ? AND category != 'idle'`,
  'classification cache lookup': `
    SELECT category, label, confidence FROM classification_cache WHERE cache_key = ?`,
  'unknown batch (24h)': `
    SELECT id, app, title, ocr_snippet FROM segments
    WHERE category = 'browsing-unknown' AND start_ts >= ? ORDER BY id ASC`,
  'old snippet cleanup (7 days)': `
    UPDATE segments SET ocr_snippet = '' WHERE end_ts < ? AND ocr_snippet != ''`,
  'goals today': `SELECT id, date, text, categories_json, apps_json, done FROM goals WHERE date = ? ORDER BY id ASC`
};

(async () => {
  const dbFile = process.argv[2];
  if (!dbFile || !fs.existsSync(dbFile)) {
    console.error('usage: node scripts/perf/explain.js <path-to-blip.db>');
    process.exit(2);
  }
  const SQL = await initSqlJs({ locateFile: (f) => path.join(path.dirname(require.resolve('sql.js')), f) });
  const db = new SQL.Database(fs.readFileSync(dbFile));

  const row = db.exec('SELECT COUNT(*) c FROM segments');
  console.log(`DB: ${dbFile} (${(fs.statSync(dbFile).size / 1024 / 1024).toFixed(1)} MB, ${row[0].values[0][0]} segments)\n`);

  const now = Date.now();
  const dayStart = new Date(new Date().toDateString()).getTime();
  const params = {
    'timeline (today, LIMIT 200)': [dayStart, dayStart + 86400000],
    'focus scan (day range)': [dayStart, dayStart + 86400000],
    'weekly scan (14 days)': [now - 14 * 86400000, now],
    'refreshProfile (7 days)': [now - 7 * 86400000],
    'classification cache lookup': ['code.exe::title'],
    'unknown batch (24h)': [now - 86400000],
    'old snippet cleanup (7 days)': [now - 7 * 86400000],
    'goals today': [new Date().toISOString().slice(0, 10)]
  };

  for (const [name, sql] of Object.entries(QUERIES)) {
    console.log(`-- ${name}`);
    const plan = db.exec(`EXPLAIN QUERY PLAN ${sql}`.replace(/\n/g, ' '));
    if (plan[0] && plan[0].values) {
      for (const v of plan[0].values) {
        console.log(`   ${v[1] || v[0]}  ${v[3] || v[2] || ''}`);
      }
    }
    console.log('');
  }
  db.close();
})();
