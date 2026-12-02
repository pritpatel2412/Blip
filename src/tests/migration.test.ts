import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  migrateLegacyUserData,
  readProductEnv,
  resetEnvDeprecationWarningsForTest,
  cleanupLegacyLoginItems
} from '../main/migration';
import { initDatabase, getDb, closeDatabase } from '../db/database';

describe('Phase 2 data safety & migration', () => {
  const tempRoots: string[] = [];

  function makeTempRoot() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-mig-test-'));
    tempRoots.push(dir);
    return dir;
  }

  afterEach(() => {
    closeDatabase();
    resetEnvDeprecationWarningsForTest();
    delete process.env.BLIP_DEBUG;
    delete process.env.PET_DEBUG;
    while (tempRoots.length > 0) {
      const dir = tempRoots.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('copies legacy pet-desktop userData to blip, verifies files, preserves backup, and migrates DB schema to v2', async () => {
    const appDataRoot = makeTempRoot();
    const legacyDir = path.join(appDataRoot, 'pet-desktop');
    const newDir = path.join(appDataRoot, 'blip');

    // Simulate legacy PET installation with DB data, rules.json, and logs
    fs.mkdirSync(path.join(legacyDir, 'logs'), { recursive: true });
    const legacyDbPath = path.join(legacyDir, 'pet.db');
    await initDatabase(legacyDbPath);
    getDb()
      .prepare(`INSERT INTO goals (date, text, categories_json, apps_json) VALUES (?, ?, ?, ?)`)
      .run('2026-12-01', 'Preserve old goal across rename', '["coding"]', '["Code"]');
    await getDb().flush();
    closeDatabase();

    fs.writeFileSync(path.join(legacyDir, 'rules.json'), JSON.stringify([{ category: 'coding', apps: ['vim'] }]), 'utf-8');
    fs.writeFileSync(path.join(legacyDir, 'Local State'), '{"os_crypt":{"encrypted_key":"v10test"}}', 'utf-8');
    fs.writeFileSync(path.join(legacyDir, 'logs', 'pet-app.log'), '[INFO] Legacy log line\n', 'utf-8');

    // Run migration
    const res1 = migrateLegacyUserData(newDir, legacyDir);
    assert.equal(res1.status, 'migrated');
    assert.ok(res1.copiedFiles.includes('blip.db'));
    assert.ok(res1.copiedFiles.includes('rules.json'));
    assert.ok(res1.copiedFiles.includes('Local State'));
    assert.ok(fs.existsSync(path.join(newDir, '.migration-v1-done')));

    // Legacy folder MUST stay intact as backup
    assert.ok(fs.existsSync(legacyDbPath));

    // Re-running migration is a safe no-op
    const res2 = migrateLegacyUserData(newDir, legacyDir);
    assert.equal(res2.status, 'skipped');
    assert.equal(res2.reason, 'already-migrated');

    // Opening migrated blip.db retains rows and bumps schema_meta v2
    await initDatabase(path.join(newDir, 'blip.db'));
    const goal = getDb().prepare<{ text: string }>(`SELECT text FROM goals LIMIT 1`).get();
    assert.equal(goal?.text, 'Preserve old goal across rename');

    const schemaRow = getDb()
      .prepare<{ value: string }>(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
      .get();
    assert.equal(schemaRow?.value, '2');
  });

  it('skips migration if target blip.db already exists', () => {
    const appDataRoot = makeTempRoot();
    const legacyDir = path.join(appDataRoot, 'pet-desktop');
    const newDir = path.join(appDataRoot, 'blip');

    fs.mkdirSync(legacyDir, { recursive: true });
    fs.mkdirSync(newDir, { recursive: true });
    fs.writeFileSync(path.join(legacyDir, 'pet.db'), 'legacy-bytes');
    fs.writeFileSync(path.join(newDir, 'blip.db'), 'existing-new-db');

    const res = migrateLegacyUserData(newDir, legacyDir);
    assert.equal(res.status, 'skipped');
    assert.equal(res.reason, 'target-db-exists');
    assert.equal(fs.readFileSync(path.join(newDir, 'blip.db'), 'utf-8'), 'existing-new-db');
  });

  it('prefers BLIP_DEBUG over PET_DEBUG and warns once on deprecated fallback', () => {
    const warnings: string[] = [];
    process.env.PET_DEBUG = '1';
    assert.equal(readProductEnv('DEBUG', (m) => warnings.push(m)), '1');
    assert.equal(readProductEnv('DEBUG', (m) => warnings.push(m)), '1');
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes('PET_DEBUG'));
    assert.ok(warnings[0].includes('BLIP_DEBUG'));

    process.env.BLIP_DEBUG = '0';
    assert.equal(readProductEnv('DEBUG', (m) => warnings.push(m)), '0');
  });

  it('clears legacy login items safely', () => {
    const calls: any[] = [];
    cleanupLegacyLoginItems({
      setLoginItemSettings: (opts) => calls.push(opts)
    });
    assert.deepEqual(calls, [
      { openAtLogin: false, name: 'PET' },
      { openAtLogin: false, name: 'pet-desktop' }
    ]);
  });
});
