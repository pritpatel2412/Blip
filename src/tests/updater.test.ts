import { test, describe } from 'node:test';
import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import { AutoUpdaterLike, createUpdaterManager } from '../main/updater';
import { UpdateStatus } from '../shared/types';

class FakeDriver extends EventEmitter implements AutoUpdaterLike {
  public autoDownload = false;
  public autoInstallOnAppQuit = false;
  public logger: unknown = null;
  public checkCalls = 0;
  public installCalls: Array<{ silent?: boolean; forceRunAfter?: boolean }> = [];
  public nextError: Error | null = null;

  async checkForUpdates(): Promise<void> {
    this.checkCalls++;
    this.emit('checking-for-update');
    if (this.nextError) {
      this.emit('error', this.nextError);
      return;
    }
  }

  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void {
    this.installCalls.push({ silent: isSilent, forceRunAfter: isForceRunAfter });
  }
}

describe('AppUpdaterManager', () => {
  test('skips update checks in unpackaged dev builds safely', async () => {
    const fake = new FakeDriver();
    const mgr = createUpdaterManager({
      getCurrentVersion: () => '1.0.5',
      isPackaged: () => false,
      createAutoUpdater: () => fake,
      notifyBubble: () => {}
    });

    const res = await mgr.checkForUpdates(true);
    assert.strictEqual(res.state, 'up-to-date');
    assert.strictEqual(fake.checkCalls, 0);
    assert.strictEqual(mgr.quitAndInstall(), false);
    mgr.dispose();
  });

  test('tracks available -> downloading -> downloaded and installs cleanly', async () => {
    const fake = new FakeDriver();
    const bubbles: string[] = [];
    const seen: UpdateStatus[] = [];

    const mgr = createUpdaterManager({
      getCurrentVersion: () => '1.0.5',
      isPackaged: () => true,
      isPerfRun: () => false,
      isAutoCheckEnabled: () => true,
      createAutoUpdater: () => fake,
      notifyBubble: (text) => bubbles.push(text)
    });

    mgr.subscribe((s) => seen.push(s));
    await mgr.checkForUpdates(true);

    assert.strictEqual(fake.autoDownload, true);
    assert.strictEqual(fake.autoInstallOnAppQuit, true);
    assert.strictEqual(fake.checkCalls, 1);
    assert.strictEqual(mgr.quitAndInstall(), false);

    fake.emit('update-available', { version: '1.0.6' });
    assert.strictEqual(mgr.getStatus().state, 'available');
    assert.strictEqual(mgr.getStatus().availableVersion, '1.0.6');

    fake.emit('download-progress', { percent: 12 });
    fake.emit('download-progress', { percent: 14 }); // throttled same 10% bucket
    fake.emit('download-progress', { percent: 65 });
    assert.strictEqual(mgr.getStatus().progressPercent, 65);
    assert.ok(seen.filter((s) => s.state === 'downloading').length === 2);

    fake.emit('update-downloaded', { version: '1.0.6' });
    const finalStatus = mgr.getStatus();
    assert.strictEqual(finalStatus.state, 'downloaded');
    assert.strictEqual(finalStatus.progressPercent, 100);
    assert.strictEqual(bubbles.length, 2);

    const installed = mgr.quitAndInstall();
    assert.strictEqual(installed, true);
    assert.deepStrictEqual(fake.installCalls, [{ silent: true, forceRunAfter: true }]);
    mgr.dispose();
  });

  test('sanitizes offline/network errors and respects autoCheckUpdates toggle', async () => {
    const fake = new FakeDriver();
    let enabled = false;

    const mgr = createUpdaterManager({
      getCurrentVersion: () => '1.0.5',
      isPackaged: () => true,
      isPerfRun: () => false,
      isAutoCheckEnabled: () => enabled,
      createAutoUpdater: () => fake,
      notifyBubble: () => {}
    });

    mgr.start();
    assert.strictEqual(mgr.getStatus().state, 'disabled');

    enabled = true;
    mgr.setAutoCheckEnabled(true);
    assert.strictEqual(mgr.getStatus().state, 'idle');

    fake.nextError = new Error('net::ERR_INTERNET_DISCONNECTED\nstack details');
    const errRes = await mgr.checkForUpdates(true);
    assert.strictEqual(errRes.state, 'error');
    assert.match(errRes.message || '', /offline or connection timed out/i);
    mgr.dispose();
  });
});
