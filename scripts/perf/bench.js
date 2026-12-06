// Micro-benchmark smoke suite with regression thresholds (CI-friendly, <60s).
// Usage: node scripts/perf/bench.js [--full]   (--full adds the offline OCR run)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const { ROOT } = require('./lib/common');

const full = process.argv.includes('--full');
const results = [];
let failed = false;

function bench(label, thresholdMs, fn) {
  const t0 = process.hrtime.bigint();
  const out = fn();
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const pass = ms <= thresholdMs;
  results.push({ label, ms: Number(ms.toFixed(1)), thresholdMs, pass });
  if (!pass) failed = true;
  console.log(`  ${pass ? 'PASS' : 'FAIL'} ${label.padEnd(52)} ${ms.toFixed(1)} ms (limit ${thresholdMs})`);
  return out;
}

function assertDbOps(db, engineLabel) {
  db.exec(`CREATE TABLE segments (id INTEGER PRIMARY KEY AUTOINCREMENT, start_ts INTEGER, end_ts INTEGER, app TEXT, title TEXT, category TEXT, label TEXT, ocr_snippet TEXT);
CREATE INDEX idx_segments_times ON segments (start_ts, end_ts);
CREATE INDEX idx_segments_end_start ON segments (end_ts, start_ts);`);
  const now = Date.now();
  const dayStart = new Date(new Date().toDateString()).getTime();
  const ins = db.prepare(`INSERT INTO segments (start_ts, end_ts, app, title, category, ocr_snippet) VALUES (?,?,?,?,?,?)`);
  const insertAll = () => {
    for (let i = 0; i < 5000; i++) {
      ins.run([dayStart + i * 2000, dayStart + i * 2000 + 1500, `App${i % 12}.exe`, `Title ${i}`, 'coding', '']);
    }
  };
  bench(`[${engineLabel}] insert 5k segments`, 2500, insertAll);
  const upd = db.prepare(`UPDATE segments SET end_ts = ?, category = ?, label = ?, ocr_snippet = ? WHERE id = ?`);
  bench(`[${engineLabel}] 100 per-tick updates`, 1500, () => {
    for (let i = 1; i <= 100; i++) upd.run([now + i, 'coding', 'x', '', i]);
  });
  bench(`[${engineLabel}] timeline query (LIMIT 200)`, 250, () =>
    db.prepare(`SELECT id, start_ts, end_ts, app, title, category, label FROM segments WHERE end_ts >= ? AND start_ts <= ? ORDER BY start_ts DESC LIMIT 200`)
      .all([dayStart, dayStart + 86400000])
  );
  bench(`[${engineLabel}] full-day focus scan`, 1500, () =>
    db.prepare(`SELECT category, app, start_ts, end_ts FROM segments WHERE end_ts >= ? AND start_ts <= ? AND category != 'idle' ORDER BY start_ts ASC`)
      .all([dayStart, dayStart + 86400000])
  );
}

(async () => {
  console.log('Blip perf smoke bench\n');

  // DB: whichever engine the app layer selects under this runtime
  const { initDatabase, closeDatabase } = require(path.join(ROOT, 'dist-electron', 'db', 'database.js'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-smoke-'));
  const db = await initDatabase(path.join(tmp, 'smoke.db'));
  bench('DB: app-layer insert 5k segments', 3000, () => {
    const now = Date.now();
    for (let i = 0; i < 5000; i++) {
      db.prepare(`INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(now + i, now + i + 1000, `App${i}`, `T${i}`, 'coding', 'l', '');
    }
  });
  closeDatabase();
  fs.rmSync(tmp, { recursive: true, force: true });

  // Raw engine comparison (native if loadable, sql.js always)
  try {
    const B = require('better-sqlite3');
    if (!fs.existsSync(path.join(require.resolve('better-sqlite3/package.json'), '..', 'build', 'Release', 'abi.txt'))) {
      const d = new B(':memory:');
      assertDbOps(d, 'better-sqlite3');
      d.close();
    } else {
      console.log('  (skipping raw better-sqlite3 bench: Electron-ABI build present)');
    }
  } catch (e) {
    console.log('  (better-sqlite3 not loadable:', String(e.message).split('\n')[0], ')');
  }
  {
    const initSqlJs = require('sql.js');
    const SQL = await initSqlJs({ locateFile: (f) => path.join(path.dirname(require.resolve('sql.js')), f) });
    const d = new SQL.Database();
    const run = d.run.bind(d);
    const wrap = {
      exec: (s) => d.run(s),
      prepare: (sql) => ({
        run: (params) => run(sql, params),
        all: (params) => {
          const st = d.prepare(sql);
          st.bind(params);
          const out = [];
          while (st.step()) out.push(st.getAsObject());
          st.free();
          return out;
        }
      })
    };
    assertDbOps(wrap, 'sql.js');
    d.close();
  }

  // Classifier hot path
  const { classifier } = require(path.join(ROOT, 'dist-electron', 'classify', 'classifier.js'));
  bench('classifier quickClassify 10k calls', 1000, () => {
    for (let i = 0; i < 10000; i++) {
      classifier.quickClassify(`app${i % 8}.exe`, `title ${i}`, undefined);
    }
  });

  // Timeline computation over a seeded day (single-pass SQLite + JS aggregation)
  {
    const { initDatabase, closeDatabase } = require(path.join(ROOT, 'dist-electron', 'db', 'database.js'));
    const { getLocalDateString } = require(path.join(ROOT, 'dist-electron', 'shared', 'date.js'));
    await initDatabase(':memory:');
    const today = getLocalDateString();
    const dayStart = new Date(`${today}T09:00:00`).getTime();
    const appDb = require(path.join(ROOT, 'dist-electron', 'db', 'database.js')).getDb();
    const ins = appDb.prepare(`INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)`);
    for (let i = 0; i < 480; i++) {
      const s = dayStart + i * 30000;
      ins.run(s, s + 25000, `App${i % 8}.exe`, `Task ${i}`, i % 3 === 0 ? 'coding' : 'writing', 'Work', '');
    }
    bench('timeline computeTodaySummaryFromDb (1-pass 480 segs)', 50, () =>
      classifier.computeTodaySummaryFromDb(today, ['coding', 'writing'], ['App0.exe'])
    );
    closeDatabase();
  }

  // Offline OCR (full mode only — ~2-5s)
  if (full) {
    const fixture = path.join(__dirname, 'ocr-fixture.png');
    if (fs.existsSync(fixture)) {
      const { initOcr, runOcr, terminateOcr } = require(path.join(ROOT, 'dist-electron', 'capture', 'ocrWorker.js'));
      const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-ocr-'));
      initOcr(cache);
      const buf = fs.readFileSync(fixture);
      const t0 = Date.now();
      const text = await runOcr(buf, 0);
      const ms = Date.now() - t0;
      const pass = ms <= 4000 && /BLIP|OFFLINE|HELLO/i.test(text);
      results.push({ label: 'offline OCR (bundled tessdata)', ms, thresholdMs: 4000, pass });
      if (!pass) failed = true;
      console.log(`  ${pass ? 'PASS' : 'FAIL'} offline OCR (bundled tessdata)                  ${ms} ms (limit 4000) text=${JSON.stringify(text).slice(0, 40)}`);
      await terminateOcr();
      fs.rmSync(cache, { recursive: true, force: true });
    } else {
      console.log('  (skip OCR: ocr-fixture.png missing — regenerate with scripts/perf/make-ocr-fixture.ps1)');
    }
  }

  console.log(`\n${failed ? 'SOME BENCHES FAILED' : 'ALL BENCHES PASSED'} (${results.length} checks)`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
