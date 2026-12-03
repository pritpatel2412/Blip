// Engine head-to-head: better-sqlite3 (new primary) vs sql.js (old engine).
// Workload mirrors a real capture day: segment inserts, per-tick updates,
// timeline queries, and (for sql.js) the periodic full-DB export.
const fs = require('fs');
const os = require('os');
const path = require('path');

const DAY_MS = 24 * 60 * 60 * 1000;
const dayStart = new Date(new Date().toDateString()).getTime();
const now = Date.now();
const N = 20000;

function time(label, fn) {
  const t0 = process.hrtime.bigint();
  const r = fn();
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log(`  ${label.padEnd(52)} ${ms.toFixed(1)} ms`);
  return r;
}

function makeRows(n) {
  const rows = [];
  const cats = ['coding', 'writing', 'learning', 'communication', 'entertainment', 'social', 'browsing-unknown', 'admin'];
  for (let i = 0; i < n; i++) {
    rows.push([
      dayStart + i * 2000,
      dayStart + i * 2000 + 1500,
      `App${i % 12}.exe`,
      `Window title ${i}`,
      cats[i % 8],
      `snippet ${i}`
    ]);
  }
  return rows;
}

function benchBetter(rows) {
  console.log('\n=== better-sqlite3 (native, WAL) ===');
  const B = require('better-sqlite3');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-b-'));
  const p = path.join(dir, 'bench.db');
  const db = new B(p);
  db.pragma('journal_mode = WAL');
  db.exec(`CREATE TABLE segments (id INTEGER PRIMARY KEY AUTOINCREMENT, start_ts INTEGER NOT NULL, end_ts INTEGER NOT NULL, app TEXT NOT NULL, title TEXT, category TEXT, label TEXT, ocr_snippet TEXT);
CREATE INDEX idx_segments_times ON segments (start_ts, end_ts);`);
  const ins = db.prepare(`INSERT INTO segments (start_ts, end_ts, app, title, category, ocr_snippet) VALUES (?,?,?,?,?,?)`);
  const insertAll = db.transaction(() => { for (const r of rows) ins.run(...r); });
  time('insert 20k segments (single transaction)', () => insertAll());
  const upd = db.prepare(`UPDATE segments SET end_ts = ?, category = ?, label = ?, ocr_snippet = ? WHERE id = ?`);
  time('100 per-tick segment updates', () => { for (let i = 1; i <= 100; i++) upd.run(now + i, 'coding', 'x', '', i); });
  time('timeline query (LIMIT 200, day range)', () =>
    db.prepare(`SELECT id, start_ts, end_ts, app, title, category, label FROM segments WHERE end_ts >= ? AND start_ts <= ? ORDER BY start_ts DESC LIMIT 200`)
      .all(dayStart, dayStart + DAY_MS)
  );
  const focusRows = time('full-day focus scan (all rows)', () =>
    db.prepare(`SELECT category, app, start_ts, end_ts FROM segments WHERE end_ts >= ? AND start_ts <= ? AND category != 'idle' ORDER BY start_ts ASC`)
      .all(dayStart, dayStart + DAY_MS)
  );
  time('JS aggregation over 20k rows (focus + breakdown)', () => {
    let total = 0; for (const r of focusRows) total += (r.end_ts - r.start_ts);
    return total;
  });
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

async function benchSqlJs(rows) {
  console.log('\n=== sql.js (WASM, full-export persistence) ===');
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs({
    locateFile: (f) => path.join(path.dirname(require.resolve('sql.js')), f)
  });
  const db = new SQL.Database();
  db.run(`CREATE TABLE segments (id INTEGER PRIMARY KEY AUTOINCREMENT, start_ts INTEGER NOT NULL, end_ts INTEGER NOT NULL, app TEXT NOT NULL, title TEXT, category TEXT, label TEXT, ocr_snippet TEXT);
CREATE INDEX idx_segments_times ON segments (start_ts, end_ts);`);
  const ins = db.prepare(`INSERT INTO segments (start_ts, end_ts, app, title, category, ocr_snippet) VALUES (?,?,?,?,?,?)`);
  time('insert 20k segments (per-statement)', () => { for (const r of rows) ins.run([...r]); });
  const upd = db.prepare(`UPDATE segments SET end_ts = ?, category = ?, label = ?, ocr_snippet = ? WHERE id = ?`);
  time('100 per-tick segment updates', () => { for (let i = 1; i <= 100; i++) upd.run([now + i, 'coding', 'x', '', i]); });
  time('timeline query (LIMIT 200, day range)', () => {
    const stmt = db.prepare(`SELECT id, start_ts, end_ts, app, title, category, label FROM segments WHERE end_ts >= ? AND start_ts <= ? ORDER BY start_ts DESC LIMIT 200`);
    stmt.bind([dayStart, dayStart + DAY_MS]);
    const out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    stmt.free();
    return out;
  });
  const focusRows = time('full-day focus scan (all rows)', () => {
    const stmt = db.prepare(`SELECT category, app, start_ts, end_ts FROM segments WHERE end_ts >= ? AND start_ts <= ? AND category != 'idle' ORDER BY start_ts ASC`);
    stmt.bind([dayStart, dayStart + DAY_MS]);
    const out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    stmt.free();
    return out;
  });
  time('JS aggregation over 20k rows (focus + breakdown)', () => {
    let total = 0; for (const r of focusRows) total += (r.end_ts - r.start_ts);
    return total;
  });
  const exported = time('full DB export (the 45s persistence pause)', () => db.export());
  console.log(`  export size: ${(exported.length / 1024 / 1024).toFixed(1)} MB`);
  db.close();
}

(async () => {
  const rows = makeRows(N);
  console.log(`Workload: 1 simulated day, ${N} segments (5s ticks => ~3h of activity)`);
  benchBetter(rows);
  await benchSqlJs(rows);
  console.log('\nDone.');
})();
