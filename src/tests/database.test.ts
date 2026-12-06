import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  initDatabase,
  getDb,
  closeDatabase,
  cleanOldSnippets,
  wipeAllUserData
} from '../db/database';
import { getSettings, saveSettings, clearSettingsCache } from '../db/settings';

describe('database engine (sql.js unified adapter)', () => {
  let tmpDir: string;
  let dbPath: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-db-test-'));
    dbPath = path.join(tmpDir, 'blip-test.db');
    await initDatabase(dbPath);
  });

  after(async () => {
    await getDb().flush();
    closeDatabase();
    clearSettingsCache();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates schema idempotently and initializes default pet profile', async () => {
    const db = getDb();
    const profile = db.prepare<{ id: string; name: string }>('SELECT id, name FROM pet WHERE id = ?').get('pet_default');
    assert.ok(profile);
    assert.equal(profile.id, 'pet_default');

    // Re-init on same path should succeed cleanly without duplicating rows
    closeDatabase();
    await initDatabase(dbPath);
    const profiles = getDb().prepare<{ cnt: number }>('SELECT COUNT(*) as cnt FROM pet').get();
    assert.equal(profiles?.cnt, 1);
  });

  it('exposes a monotonically increasing revision for read-cache invalidation', () => {
    const db = getDb();
    const r0 = db.getRevision();
    db.prepare(`INSERT INTO goals (date, text, categories_json, apps_json) VALUES (?, ?, ?, ?)`).run(
      '2026-12-03',
      'Revision probe',
      '["coding"]',
      '[]'
    );
    const r1 = db.getRevision();
    assert.ok(r1 > r0);
    assert.equal(db.getRevision(), r1, 'reads do not bump the revision');

    const noop = db.prepare(`UPDATE goals SET done = 1 WHERE id = ?`).run(-999999);
    assert.equal(noop.changes, 0);
    assert.equal(db.getRevision(), r1, 'zero-row writes do not bump revision or dirty disk');
  });

  it('returns lastInsertRowid on INSERT and accurate changes on UPDATE', () => {
    const db = getDb();
    const now = Date.now();
    const insertRes = db
      .prepare(
        `INSERT INTO segments (start_ts, end_ts, app, title, category, ocr_snippet)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(now - 5000, now, 'Code.exe', 'index.ts - Blip', 'coding', '');

    assert.ok(Number(insertRes.lastInsertRowid) > 0);
    assert.equal(insertRes.changes, 1);

    const updateRes = db
      .prepare(`UPDATE segments SET ocr_snippet = ? WHERE id = ?`)
      .run('function hello() {}', insertRes.lastInsertRowid);
    assert.equal(updateRes.changes, 1);

    const noopRes = db
      .prepare(`UPDATE segments SET ocr_snippet = ? WHERE id = ?`)
      .run('noop', -99999);
    assert.equal(noopRes.changes, 0);
  });

  it('flushes state atomically to disk and reloads cleanly', async () => {
    const db = getDb();
    const res = db
      .prepare(`INSERT INTO goals (date, text, categories_json, apps_json) VALUES (?, ?, ?, ?)`)
      .run('2026-12-01', 'Ship Blip performance patch', '["coding"]', '["Code.exe"]');
    assert.ok(Number(res.lastInsertRowid) > 0);

    await db.flush();
    assert.ok(fs.existsSync(dbPath));

    closeDatabase();
    await initDatabase(dbPath);

    const reloaded = getDb()
      .prepare<{ text: string }>(`SELECT text FROM goals WHERE id = ?`)
      .get(res.lastInsertRowid);
    assert.equal(reloaded?.text, 'Ship Blip performance patch');
  });

  it('cleanOldSnippets clears OCR snippets older than N days while preserving recent ones', () => {
    const db = getDb();
    const now = Date.now();
    const oldTs = now - 10 * 86400_000;

    const oldRow = db
      .prepare(
        `INSERT INTO segments (start_ts, end_ts, app, title, ocr_snippet)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(oldTs, oldTs + 5000, 'Code.exe', 'old.ts', 'secret old ocr');

    const recentRow = db
      .prepare(
        `INSERT INTO segments (start_ts, end_ts, app, title, ocr_snippet)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(now - 2000, now, 'Code.exe', 'new.ts', 'fresh ocr text');

    const cleaned = cleanOldSnippets(db, 7);
    assert.ok(cleaned >= 1);

    const oldAfter = db
      .prepare<{ ocr_snippet: string }>(`SELECT ocr_snippet FROM segments WHERE id = ?`)
      .get(oldRow.lastInsertRowid);
    const recentAfter = db
      .prepare<{ ocr_snippet: string }>(`SELECT ocr_snippet FROM segments WHERE id = ?`)
      .get(recentRow.lastInsertRowid);

    assert.equal(oldAfter?.ocr_snippet, '');
    assert.equal(recentAfter?.ocr_snippet, 'fresh ocr text');
  });

  it('caches settings in memory and invalidates cleanly on saveSettings / wipeAllUserData', async () => {
    clearSettingsCache();
    const initial = getSettings();
    assert.equal(typeof initial.driftThresholdMin, 'number');

    const updated = saveSettings({ driftThresholdMin: 22 });
    assert.equal(updated.driftThresholdMin, 22);
    assert.equal(getSettings().driftThresholdMin, 22);

    getDb().prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`).run('api_key_groq', 'gsk_dummy');

    // Direct wipeAllUserData() must synchronously flush durability AND clear registered in-memory caches
    await wipeAllUserData();

    const segmentsCount = getDb().prepare<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM segments`).get();
    assert.equal(segmentsCount?.cnt, 0);

    const keyRow = getDb().prepare<{ value: string }>(`SELECT value FROM settings WHERE key = ?`).get('api_key_groq');
    assert.equal(keyRow, undefined);

    const petRow = getDb().prepare<{ level: number; mood: number; xp: number }>(`SELECT level, mood, xp FROM pet WHERE id = ?`).get('pet_default');
    assert.deepEqual(petRow, { level: 1, mood: 80, xp: 0 });

    // Confirm reload from disk immediately after await wipeAllUserData() reflects the wipe cleanly
    closeDatabase();
    await initDatabase(dbPath);
    const reloadedSegments = getDb().prepare<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM segments`).get();
    assert.equal(reloadedSegments?.cnt, 0);
  });

  it('persists tail mutations synchronously on close even if async flush ran concurrently', async () => {
    const db = getDb();
    db.prepare(`INSERT INTO goals (date, text, categories_json, apps_json) VALUES (?, ?, ?, ?)`).run(
      '2026-12-02',
      'First flush target',
      '["coding"]',
      '["Code"]'
    );
    const pendingFlush = db.flush();

    // Mutate right after starting async flush and close immediately
    db.prepare(`INSERT INTO goals (date, text, categories_json, apps_json) VALUES (?, ?, ?, ?)`).run(
      '2026-12-02',
      'Tail mutation before quit',
      '["coding"]',
      '["Code"]'
    );
    closeDatabase();
    await pendingFlush;

    await initDatabase(dbPath);
    const rows = getDb().prepare<{ text: string }>(`SELECT text FROM goals WHERE date = '2026-12-02'`).all();
    assert.ok(rows.some((r) => r.text === 'Tail mutation before quit'));
  });
});
