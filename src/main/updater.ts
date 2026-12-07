import { logger } from './logger';
import { getSettings } from '../db/settings';
import { petStateMachine } from '../pet/petStateMachine';
import { UpdateStatus } from '../shared/types';

const STARTUP_CHECK_DELAY_MS = 15_000;
const PERIODIC_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface AutoUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  logger?: unknown;
  on(event: 'checking-for-update', listener: () => void): this;
  on(event: 'update-available', listener: (info: { version?: string }) => void): this;
  on(event: 'update-not-available', listener: (info: { version?: string }) => void): this;
  on(event: 'download-progress', listener: (progress: { percent?: number }) => void): this;
  on(event: 'update-downloaded', listener: (info: { version?: string }) => void): this;
  on(event: 'error', listener: (err: Error) => void): this;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

export interface UpdaterDeps {
  getCurrentVersion?: () => string;
  isPackaged?: () => boolean;
  isPerfRun?: () => boolean;
  isAutoCheckEnabled?: () => boolean;
  createAutoUpdater?: () => AutoUpdaterLike | null;
  notifyBubble?: (text: string, durationMs: number) => void;
}

function defaultGetCurrentVersion(): string {
  try {
    const { app } = require('electron');
    return app?.getVersion?.() || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function defaultIsPackaged(): boolean {
  try {
    const { app } = require('electron');
    return Boolean(app?.isPackaged);
  } catch {
    return false;
  }
}

function defaultLoadAutoUpdater(): AutoUpdaterLike | null {
  try {
    const mod = require('electron-updater');
    return mod?.autoUpdater || null;
  } catch (err) {
    logger.warn('[Updater] Failed to load electron-updater:', err);
    return null;
  }
}

function sanitizeUpdaterError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Update check failed');
  const firstLine = raw.split(/\r?\n/)[0].trim();
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|net::/i.test(firstLine)) {
    return 'Could not reach GitHub Releases (offline or connection timed out).';
  }
  return firstLine.slice(0, 160) || 'Update check failed.';
}

export type UpdateStatusListener = (status: UpdateStatus) => void;

export class AppUpdaterManager {
  private readonly getCurrentVersion: () => string;
  private readonly isPackaged: () => boolean;
  private readonly isPerfRun: () => boolean;
  private readonly isAutoCheckEnabled: () => boolean;
  private readonly createAutoUpdater: () => AutoUpdaterLike | null;
  private readonly notifyBubble: (text: string, durationMs: number) => void;

  private driver: AutoUpdaterLike | null = null;
  private driverWired = false;
  private startupTimer: NodeJS.Timeout | null = null;
  private periodicTimer: NodeJS.Timeout | null = null;
  private listeners = new Set<UpdateStatusListener>();
  private lastProgressBucket = -1;
  private manualCheckPending = false;
  private status: UpdateStatus;

  constructor(deps: UpdaterDeps = {}) {
    this.getCurrentVersion = deps.getCurrentVersion || defaultGetCurrentVersion;
    this.isPackaged = deps.isPackaged || defaultIsPackaged;
    this.isPerfRun = deps.isPerfRun || (() => Boolean(process.env.BLIP_PERF_DIR || process.env.BLIP_PERF_AUTO_QUIT_MIN));
    this.isAutoCheckEnabled = deps.isAutoCheckEnabled || (() => getSettings().autoCheckUpdates !== false);
    this.createAutoUpdater = deps.createAutoUpdater || defaultLoadAutoUpdater;
    this.notifyBubble = deps.notifyBubble || ((text, ms) => petStateMachine.showSpeechBubble(text, ms));

    this.status = {
      state: 'idle',
      currentVersion: this.getCurrentVersion()
    };
  }

  public getStatus(): UpdateStatus {
    return { ...this.status, currentVersion: this.getCurrentVersion() };
  }

  public subscribe(listener: UpdateStatusListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private updateStatus(next: Partial<UpdateStatus>): void {
    this.status = {
      ...this.status,
      ...next,
      currentVersion: this.getCurrentVersion()
    };
    const snapshot = this.getStatus();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Ignore listener failure
      }
    }
  }

  private ensureDriver(): AutoUpdaterLike | null {
    if (!this.isPackaged()) return null;
    if (this.driver) return this.driver;

    const drv = this.createAutoUpdater();
    if (!drv) return null;

    drv.autoDownload = true;
    drv.autoInstallOnAppQuit = true;
    drv.logger = null;

    if (!this.driverWired) {
      this.driverWired = true;

      drv.on('checking-for-update', () => {
        this.lastProgressBucket = -1;
        this.updateStatus({
          state: 'checking',
          progressPercent: undefined,
          message: 'Checking GitHub Releases...'
        });
      });

      drv.on('update-available', (info) => {
        const nextVer = info?.version || '';
        this.lastProgressBucket = 0;
        logger.info(`[Updater] Update v${nextVer} available; downloading in background.`);
        this.updateStatus({
          state: 'available',
          availableVersion: nextVer || undefined,
          progressPercent: 0,
          message: nextVer ? `Downloading v${nextVer}...` : 'Downloading update...'
        });
        if (nextVer) {
          this.notifyBubble(`Blip v${nextVer} is out — downloading update! ✨`, 4500);
        }
      });

      drv.on('download-progress', (progress) => {
        const pct = Math.max(0, Math.min(100, Math.round(Number(progress?.percent) || 0)));
        const bucket = Math.floor(pct / 10);
        if (bucket === this.lastProgressBucket && pct < 100) return;
        this.lastProgressBucket = bucket;
        this.updateStatus({
          state: 'downloading',
          progressPercent: pct,
          message: `Downloading update (${pct}%)...`
        });
      });

      drv.on('update-downloaded', (info) => {
        this.manualCheckPending = false;
        const nextVer = info?.version || this.status.availableVersion || '';
        logger.info(`[Updater] Update v${nextVer} downloaded and ready to install.`);
        this.updateStatus({
          state: 'downloaded',
          availableVersion: nextVer || undefined,
          progressPercent: 100,
          lastCheckedAt: Date.now(),
          message: nextVer ? `v${nextVer} is ready — restart to update.` : 'Update ready — restart to apply.'
        });
        this.notifyBubble(
          nextVer
            ? `v${nextVer} ready! Click Restart & Update in Dashboard or Tray.`
            : 'Update ready! Restart Blip to apply.',
          7000
        );
      });

      drv.on('update-not-available', () => {
        this.manualCheckPending = false;
        this.updateStatus({
          state: 'up-to-date',
          availableVersion: undefined,
          progressPercent: undefined,
          lastCheckedAt: Date.now(),
          message: `You're on the latest version (v${this.getCurrentVersion()}).`
        });
      });

      drv.on('error', (err) => {
        const msg = sanitizeUpdaterError(err);
        logger.warn('[Updater] Update error:', msg);
        const wasManual = this.manualCheckPending;
        this.manualCheckPending = false;
        if (this.status.state === 'downloaded') return;
        this.updateStatus({
          state: wasManual ? 'error' : 'idle',
          progressPercent: undefined,
          message: wasManual ? msg : undefined
        });
      });
    }

    this.driver = drv;
    return drv;
  }

  public start(): void {
    this.stopTimers();
    if (this.isPerfRun()) return;
    if (!this.isAutoCheckEnabled()) {
      if (this.status.state !== 'downloaded') {
        this.updateStatus({ state: 'disabled', message: 'Automatic update checks are off.' });
      }
      return;
    }
    if (!this.isPackaged()) return;

    this.startupTimer = setTimeout(() => {
      void this.checkForUpdates(false);
    }, STARTUP_CHECK_DELAY_MS);
    if (this.startupTimer.unref) this.startupTimer.unref();

    this.periodicTimer = setInterval(() => {
      if (this.isAutoCheckEnabled()) {
        void this.checkForUpdates(false);
      }
    }, PERIODIC_CHECK_INTERVAL_MS);
    if (this.periodicTimer.unref) this.periodicTimer.unref();
  }

  public setAutoCheckEnabled(enabled: boolean): void {
    if (enabled) {
      if (this.status.state === 'disabled') {
        this.updateStatus({ state: 'idle', message: undefined });
      }
      this.start();
    } else {
      this.stopTimers();
      if (this.status.state !== 'downloaded') {
        this.updateStatus({ state: 'disabled', message: 'Automatic update checks are off.' });
      }
    }
  }

  public async checkForUpdates(manual: boolean = true): Promise<UpdateStatus> {
    if (this.status.state === 'checking' || this.status.state === 'downloading' || this.status.state === 'downloaded') {
      return this.getStatus();
    }

    if (!this.isPackaged()) {
      if (manual) {
        this.updateStatus({
          state: 'up-to-date',
          lastCheckedAt: Date.now(),
          message: 'Auto-updates run in installed Windows builds.'
        });
      }
      return this.getStatus();
    }

    const drv = this.ensureDriver();
    if (!drv) {
      this.updateStatus({
        state: 'error',
        message: 'Updater unavailable in this build.'
      });
      return this.getStatus();
    }

    this.manualCheckPending = manual;
    try {
      await drv.checkForUpdates();
    } catch (err) {
      const msg = sanitizeUpdaterError(err);
      logger.warn('[Updater] checkForUpdates failed:', msg);
      if (this.getStatus().state !== 'downloaded') {
        this.updateStatus({
          state: manual ? 'error' : 'idle',
          progressPercent: undefined,
          message: manual ? msg : undefined
        });
      }
      this.manualCheckPending = false;
    }

    return this.getStatus();
  }

  public quitAndInstall(): boolean {
    if (this.status.state !== 'downloaded' || !this.driver) {
      return false;
    }
    logger.info('[Updater] Installing downloaded update and relaunching Blip...');
    this.driver.quitAndInstall(true, true);
    return true;
  }

  private stopTimers(): void {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.periodicTimer) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
  }

  public dispose(): void {
    this.stopTimers();
    this.listeners.clear();
  }
}

export function createUpdaterManager(deps?: UpdaterDeps): AppUpdaterManager {
  return new AppUpdaterManager(deps);
}

export const updaterManager = new AppUpdaterManager();
