import { desktopCapturer, powerMonitor } from 'electron';
import { getActiveWindow, WindowInfo, disposeActiveWin } from './activeWin';
import { runOcr } from './ocrWorker';
import { getSettings } from '../db/settings';
import { getDb } from '../db/database';
import { classifier } from '../classify/classifier';
import { petStateMachine } from '../pet/petStateMachine';
import { ActivitySegment } from '../shared/types';

export interface CaptureContext {
  segment: ActivitySegment;
  idleSeconds: number;
  isFullscreen: boolean;
}

export type SegmentListener = (ctx: CaptureContext) => void;
export type PauseListener = (isPaused: boolean) => void;

export class CaptureManager {
  private timer: NodeJS.Timeout | null = null;
  private isPaused: boolean = false;
  private isScreenLocked: boolean = false;
  private lastCapturedWindow: WindowInfo | null = null;
  private lastScreenshotTime: number = 0;
  private lastIdleSeconds: number = 0;
  private lastIsFullscreen: boolean = false;
  private currentSegment: ActivitySegment | null = null;
  private listeners: SegmentListener[] = [];
  private pauseListeners: PauseListener[] = [];
  private intervalMs: number = 5000;

  constructor() {
    this.setupPowerMonitor();
  }

  private setupPowerMonitor() {
    try {
      powerMonitor.on('lock-screen', () => {
        this.isScreenLocked = true;
        this.finalizeCurrentSegment();
      });

      powerMonitor.on('unlock-screen', () => {
        this.isScreenLocked = false;
      });

      powerMonitor.on('suspend', () => {
        this.isPaused = true;
        this.finalizeCurrentSegment();
      });

      powerMonitor.on('resume', () => {
        this.isPaused = false;
      });
    } catch {
      // Headless/test environment
    }
  }

  public subscribe(listener: SegmentListener) {
    this.listeners.push(listener);
  }

  public onPauseChange(listener: PauseListener) {
    this.pauseListeners.push(listener);
  }

  public setPaused(paused: boolean) {
    this.isPaused = paused;
    if (paused) {
      this.finalizeCurrentSegment();
    }
    for (const listener of this.pauseListeners) {
      try {
        listener(paused);
      } catch {
        // Ignore
      }
    }
  }

  public getIsPaused(): boolean {
    return this.isPaused;
  }

  public getLastIdleSeconds(): number {
    return this.lastIdleSeconds;
  }

  public isLastWindowFullscreen(): boolean {
    return this.lastIsFullscreen;
  }

  public start() {
    const settings = getSettings();
    const targetMs = Math.max(2, settings.captureIntervalSec || 5) * 1000;
    if (this.timer && this.intervalMs === targetMs) return;
    if (this.timer) clearInterval(this.timer);
    this.intervalMs = targetMs;
    // Run an immediate first tick so the pet knows what you're doing right away
    setTimeout(() => this.tick(), 800);
    this.timer = setInterval(() => this.tick(), targetMs);
    if (this.timer.unref) this.timer.unref();
    console.log(`[Capture] Started capture loop every ${targetMs}ms`);
  }

  public restart() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.start();
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.finalizeCurrentSegment();
    disposeActiveWin();
    console.log('[Capture] Stopped capture loop');
  }

  public isBlocklisted(app: string, title: string, url: string | undefined, blocklist: string[]): boolean {
    const combined = `${app.toLowerCase()} ${title.toLowerCase()} ${(url || '').toLowerCase()}`;
    for (const pattern of blocklist) {
      const lower = pattern.toLowerCase().trim();
      if (lower && combined.includes(lower)) {
        return true;
      }
    }
    return false;
  }

  private async takeScreenshotThumbnail(): Promise<Buffer | null> {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 1280, height: 1280 },
        fetchWindowIcons: false
      });

      if (!sources || sources.length === 0) return null;
      const primary = sources[0];
      const nativeImg = primary.thumbnail;
      if (nativeImg.isEmpty()) return null;

      // In-memory JPEG buffer only, downscaled to <=1280px width; never written to disk
      return nativeImg.toJPEG(75);
    } catch (err) {
      console.warn('[Capture] Screenshot capture failed:', err);
      return null;
    }
  }

  private async tick() {
    if (this.isPaused || this.isScreenLocked) {
      return;
    }

    const settings = getSettings();
    const now = Date.now();

    // 1. Check system idle time
    let idleSeconds = 0;
    try {
      idleSeconds = powerMonitor.getSystemIdleTime();
    } catch {
      idleSeconds = 0;
    }
    this.lastIdleSeconds = idleSeconds;

    if (idleSeconds >= (settings.idleThresholdSec || 60)) {
      this.lastIsFullscreen = false;
      this.handleIdleTick(now, idleSeconds);
      return;
    }

    // 2. Fetch active window
    const windowInfo = await getActiveWindow();
    if (!windowInfo || (!windowInfo.app && !windowInfo.title)) {
      return;
    }

    const appName = windowInfo.app || 'unknown';
    const windowTitle = windowInfo.title || '';
    const windowUrl = windowInfo.url;
    this.lastIsFullscreen = Boolean(windowInfo.isFullscreen);

    // 3. Skip PET's own windows and blocklist check: log nothing
    if (
      windowTitle.toLowerCase().includes('pet - privacy companion') ||
      this.isBlocklisted(appName, windowTitle, windowUrl, settings.blocklist)
    ) {
      this.finalizeCurrentSegment();
      return;
    }

    // 4. Determine if screenshot is needed:
    // (a) app or title changed since last tick, OR (b) 60s passed since last capture
    const windowChanged =
      !this.lastCapturedWindow ||
      this.lastCapturedWindow.app !== appName ||
      this.lastCapturedWindow.title !== windowTitle;

    const timeSinceLastScreenshot = now - this.lastScreenshotTime;
    const shouldScreenshot = windowChanged || timeSinceLastScreenshot >= 60000;

    let ocrSnippet = '';
    if (shouldScreenshot && !settings.titlesOnlyMode) {
      let imageBuffer: Buffer | null = null;
      try {
        imageBuffer = await this.takeScreenshotThumbnail();
        if (imageBuffer) {
          this.lastScreenshotTime = now;
          if (windowChanged) {
            petStateMachine.pulseThinking(1400);
          }
          // Run OCR in worker, at most once per 30s
          ocrSnippet = await runOcr(imageBuffer, settings.ocrMinIntervalSec || 30);
        }
      } finally {
        // Dereference immediately so buffer is GC'd; never written to disk
        imageBuffer = null;
      }
    } else if (windowChanged) {
      petStateMachine.pulseThinking(900);
    }

    this.lastCapturedWindow = { app: appName, title: windowTitle, url: windowUrl };

    // 5. Merge consecutive identical ticks or start new segment
    this.recordActiveSegment(appName, windowTitle, windowUrl, ocrSnippet, now, idleSeconds, this.lastIsFullscreen);
  }

  private handleIdleTick(now: number, idleSeconds: number) {
    if (this.currentSegment && this.currentSegment.category === 'idle') {
      this.currentSegment.end_ts = now;
      this.updateDbSegment(this.currentSegment);
      this.notifyListeners(this.currentSegment, idleSeconds, false);
    } else {
      this.finalizeCurrentSegment();
      this.currentSegment = {
        start_ts: now,
        end_ts: now,
        app: 'System',
        title: 'Idle',
        category: 'idle',
        label: 'User idle',
        ocr_snippet: ''
      };
      this.insertDbSegment(this.currentSegment);
      this.notifyListeners(this.currentSegment, idleSeconds, false);
    }
  }

  private recordActiveSegment(
    app: string,
    title: string,
    url: string | undefined,
    ocrSnippet: string,
    now: number,
    idleSeconds: number,
    isFullscreen: boolean
  ) {
    // Merge consecutive identical ticks (within 15s)
    if (
      this.currentSegment &&
      this.currentSegment.app === app &&
      this.currentSegment.title === title &&
      this.currentSegment.category !== 'idle' &&
      now - this.currentSegment.end_ts <= 15000
    ) {
      this.currentSegment.end_ts = now;
      if (ocrSnippet && !this.currentSegment.ocr_snippet) {
        this.currentSegment.ocr_snippet = ocrSnippet;
      }
      this.updateDbSegment(this.currentSegment);
      this.notifyListeners(this.currentSegment, idleSeconds, isFullscreen);
    } else {
      this.finalizeCurrentSegment();
      // Immediately classify via rule table or cache before falling back to 'browsing-unknown'
      const quick = classifier.quickClassify(app, title, url);
      this.currentSegment = {
        start_ts: now,
        end_ts: now,
        app,
        title,
        category: quick.category,
        label: quick.label,
        ocr_snippet: ocrSnippet
      };
      this.insertDbSegment(this.currentSegment);
      this.notifyListeners(this.currentSegment, idleSeconds, isFullscreen);
    }
  }

  private insertDbSegment(segment: ActivitySegment) {
    try {
      const db = getDb();
      const res = db.prepare(`
        INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        segment.start_ts,
        segment.end_ts,
        segment.app,
        segment.title,
        segment.category,
        segment.label,
        segment.ocr_snippet
      );
      segment.id = Number(res.lastInsertRowid);
    } catch (err) {
      console.error('[Capture] Failed to insert segment:', err);
    }
  }

  private updateDbSegment(segment: ActivitySegment) {
    if (!segment.id) return;
    try {
      const db = getDb();
      db.prepare(`
        UPDATE segments
        SET end_ts = ?, category = ?, label = ?, ocr_snippet = ?
        WHERE id = ?
      `).run(segment.end_ts, segment.category, segment.label, segment.ocr_snippet, segment.id);
    } catch (err) {
      console.error('[Capture] Failed to update segment:', err);
    }
  }

  public finalizeCurrentSegment() {
    if (this.currentSegment) {
      this.updateDbSegment(this.currentSegment);
      this.currentSegment = null;
    }
  }

  private notifyListeners(segment: ActivitySegment, idleSeconds: number, isFullscreen: boolean) {
    const ctx: CaptureContext = {
      segment: { ...segment },
      idleSeconds,
      isFullscreen
    };
    for (const listener of this.listeners) {
      try {
        listener(ctx);
      } catch (err) {
        console.error('[Capture] Listener error:', err);
      }
    }
  }

  public getCurrentSegment(): ActivitySegment | null {
    return this.currentSegment ? { ...this.currentSegment } : null;
  }
}

export const captureManager = new CaptureManager();
