import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase, getDb, closeDatabase } from '../db/database';
import { CaptureManager } from '../capture/captureManager';
import { getActiveWindow, disposeActiveWin } from '../capture/activeWin';
import { runOcr, terminateOcr, setOcrWorkerFactoryForTest, isOcrReady, markOcrRun } from '../capture/ocrWorker';
import { parseBlocklistText } from '../shared/blocklist';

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

  it('skips Blip self-windows regardless of hyphen or em-dash or PID', () => {
    assert.equal(CaptureManager.isSelfWindow('Blip', 'Blip - Your tiny workday buddy'), true);
    assert.equal(CaptureManager.isSelfWindow('electron', 'Blip — Your tiny workday buddy'), true);
    assert.equal(CaptureManager.isSelfWindow('electron', 'Settings', 4242, 4242), true);
    assert.equal(CaptureManager.isSelfWindow('Code', 'Visual Studio Code', 9999, 4242), false);
  });

  it('detects private/incognito browsers robustly without false-positiving normal pages with "private"', () => {
    const cm = new CaptureManager();
    const blocklist = ['incognito', 'inprivate', 'private browsing'];

    // Chrome Incognito flagged via Windows UIA even though Win32 title hides "(Incognito)"
    assert.equal(
      cm.shouldSkipWindow(
        {
          app: 'chrome',
          title: 'jailbreaks/DeepSeek/deepseek-4-1.md at main - GitHub - Google Chrome',
          isPrivateBrowser: true
        },
        blocklist,
        99999
      ),
      true
    );

    // Explicit private browser markers
    assert.equal(CaptureManager.isPrivateBrowserTitle('msedge', 'Search - InPrivate - Microsoft Edge'), true);
    assert.equal(CaptureManager.isPrivateBrowserTitle('firefox', 'Mozilla Firefox Private Browsing'), true);
    assert.equal(CaptureManager.isPrivateBrowserTitle('brave', 'DeepSeek Chat - Brave (Private)'), true);

    // Normal browser window whose webpage merely contains the word "Private" must NOT be false-positived
    assert.equal(
      CaptureManager.isPrivateBrowserTitle('chrome', 'My Private Notes - Google Docs - Google Chrome'),
      false
    );
    assert.equal(
      cm.shouldSkipWindow(
        {
          app: 'chrome',
          title: 'My Private Notes - Google Docs - Google Chrome',
          isPrivateBrowser: false
        },
        blocklist,
        99999
      ),
      false
    );
  });

  it('parses comma, newline, and semicolon custom blocklist words and matches searches/chats', () => {
    const parsed = parseBlocklistText('incognito, deepseek\nchatgpt; Private Banking\nIncognito');
    assert.deepEqual(parsed, ['incognito', 'deepseek', 'chatgpt', 'private banking']);

    const cm = new CaptureManager();
    assert.equal(
      cm.isBlocklisted('chrome', 'deepseek-4-1.md - GitHub - Google Chrome', undefined, parsed),
      true
    );
    assert.equal(
      cm.isBlocklisted('msedge', 'How to bake bread - ChatGPT - Microsoft Edge', undefined, parsed),
      true
    );
    assert.equal(
      cm.isBlocklisted('chrome', 'TypeScript Docs - Google Chrome', undefined, parsed),
      false
    );
    assert.equal(CaptureManager.isPrivateBrowserOcr('chrome', "You've gone incognito Pages you view in this tab..."), true);
  });

  it('spawns Windows PowerShell active-window helper cleanly without ENAMETOOLONG', async () => {
    if (process.platform !== 'win32') return;
    const t0 = Date.now();
    // Should respond cleanly from PowerShell stdin daemon (non-null when foreground exists, or fast completion without throw)
    await getActiveWindow();
    const elapsed = Date.now() - t0;
    disposeActiveWin();
    assert.ok(elapsed < 8000, `activeWin helper should initialize promptly, took ${elapsed}ms`);
  });
});
