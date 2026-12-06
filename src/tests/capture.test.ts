import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase, getDb, closeDatabase } from '../db/database';
import { CaptureManager } from '../capture/captureManager';
import { runOcr, terminateOcr, setOcrWorkerFactoryForTest, isOcrReady, markOcrRun } from '../capture/ocrWorker';

describe('CaptureManager & OCR Worker hardening (#3, #4, #6, #11)', () => {
  beforeEach(async () => {
    await initDatabase(':memory:');
  });

  afterEach(async () => {
    setOcrWorkerFactoryForTest(null);
    await terminateOcr();
    closeDatabase();
  });

  it('#4 preserves manual pause across system suspend and resume', () => {
    const cm = new CaptureManager();
    const events: boolean[] = [];
    cm.onPauseChange((p) => events.push(p));

    cm.setPaused(true);
    assert.equal(cm.getIsPaused(), true);

    cm.handleSystemSuspend();
    cm.handleSystemResume();
    assert.equal(cm.getIsPaused(), true);
    assert.equal(events[events.length - 1], true);

    cm.setPaused(false);
    assert.equal(cm.getIsPaused(), false);
  });

  it('#11 detects Windows UAC and Lock screen executables by path basename or FileDescription', () => {
    assert.equal(
      CaptureManager.isSystemLockOrUac(
        'Consent UI for administrative applications',
        'C:\\Windows\\System32\\consent.exe'
      ),
      true
    );
    assert.equal(
      CaptureManager.isSystemLockOrUac('Windows Default Lock Screen', 'C:\\Windows\\SystemApps\\LockApp.exe'),
      true
    );
    assert.equal(CaptureManager.isSystemLockOrUac('LogonUI', undefined), true);
    assert.equal(CaptureManager.isSystemLockOrUac('Visual Studio Code', 'C:\\Users\\dev\\Code.exe'), false);
  });

  it('#6 targeted OCR patch updates ocr_snippet without overwriting upgraded category/label', () => {
    const cm = new CaptureManager();
    const db = getDb();
    const res = db
      .prepare(
        `INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1000, 5000, 'chrome', 'Repo', 'browsing-unknown', 'chrome: Repo', '');

    // Simulate 5-min classifier upgrading category/label while OCR was running
    db.prepare(`UPDATE segments SET category = 'coding', label = 'GitHub Repo' WHERE id = ?`).run(res.lastInsertRowid);

    cm.updateDbSegmentOcr(res.lastInsertRowid, 'function main() {}');

    const row = db
      .prepare<{ category: string; label: string; ocr_snippet: string }>(
        'SELECT category, label, ocr_snippet FROM segments WHERE id = ?'
      )
      .get(res.lastInsertRowid);

    assert.equal(row?.category, 'coding');
    assert.equal(row?.label, 'GitHub Repo');
    assert.equal(row?.ocr_snippet, 'function main() {}');
  });

  it('#3 self-heals OCR worker after a recognition failure so later calls recover', async () => {
    let creates = 0;
    let terminated = 0;

    setOcrWorkerFactoryForTest(async () => {
      creates++;
      const idx = creates;
      return {
        recognize: (async () => {
          if (idx === 1) throw new Error('Corrupt JPEG buffer');
          return { data: { text: 'Recovered OCR text' } } as any;
        }) as any,
        terminate: async () => {
          terminated++;
          return { jobId: 'ok', data: null } as any;
        }
      };
    });

    const first = await runOcr(Buffer.from('bad'), 0);
    assert.equal(first, '');
    assert.equal(terminated, 1);

    const second = await runOcr(Buffer.from('good'), 0);
    assert.equal(second, 'Recovered OCR text');
    assert.equal(creates, 2);
  });

  it('enforces OCR cooldown via isOcrReady before triggering captures', () => {
    const t = Date.now() + 60_000;
    markOcrRun(t);
    assert.equal(isOcrReady(30, t + 5_000), false);
    assert.equal(isOcrReady(30, t + 31_000), true);
  });
});
