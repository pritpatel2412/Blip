import { desktopCapturer, powerMonitor } from 'electron';
import path from 'path';
import {
  getActiveWindow,
  WindowInfo,
  disposeActiveWin,
  warmActiveWin,
  captureAndOcrForegroundWin
} from './activeWin';
import { runOcr, isOcrReady, markOcrRun } from './ocrWorker';
import { getSettings } from '../db/settings';
import { getDb } from '../db/database';
import { classifier, ClassificationResult } from '../classify/classifier';
import { petStateMachine } from '../pet/petStateMachine';
import { logger } from '../main/logger';
import { perfEvent, isPerfEnabled } from '../main/perf/perfInstrument';
import { ActivitySegment } from '../shared/types';
import { normalizeMatchText } from '../shared/blocklist';
import { learnStore, isOcrDenylisted } from '../main/learn';
import { detectActiveCall } from './callAwareness';
import { shouldSkipOcrForClassifiedWindow } from './windowRect';

export interface OcrCaptureDeps {
  captureWinFn: (maxWidth: number) => Promise<{ app: string; processPath?: string; title: string; text: string; skipped?: boolean } | null>;
  captureThumbnailFn: () => Promise<Buffer | null>;
  runOcrFn: (buf: Buffer, minSec: number) => Promise<string | null>;
  markOcrRunFn: () => void;
  isDenylistedFn?: (app: string, title: string, url?: string) => boolean;
  isStoppedFn?: () => boolean;
}

/**
 * Guarded OCR helper that skips screen capture & OCR immediately when titlesOnlyMode
 * or Phase 4 OCR denylist matches, while metadata-only window logging still proceeds.
 */
export async function runGuardedOcrCapture(
  params: {
    appName: string;
    windowTitle: string;
    windowUrl?: string;
    titlesOnlyMode: boolean;
    blocklist: string[];
    ocrMinSec: number;
    platform?: NodeJS.Platform;
    ocrEngineEnv?: string;
  },
  deps: OcrCaptureDeps
): Promise<string | null> {
  if (params.titlesOnlyMode) return null;
  const checkDeny = deps.isDenylistedFn ?? isOcrDenylisted;
  if (checkDeny(params.appName, params.windowTitle, params.windowUrl)) {
    return null;
  }

  const normalizedApp = (params.appName || '').toLowerCase().replace(/\.exe$/, '');
  const isBrowser =
    normalizedApp === 'chrome' ||
    normalizedApp === 'msedge' ||
    normalizedApp === 'brave' ||
    normalizedApp === 'firefox' ||
    normalizedApp === 'opera' ||
    normalizedApp === 'vivaldi' ||
    normalizedApp === 'arc' ||
    normalizedApp === 'chromium';

  const platform = params.platform ?? process.platform;
  const ocrEngineEnv = params.ocrEngineEnv ?? process.env.BLIP_OCR_ENGINE;

  if (platform === 'win32' && ocrEngineEnv !== 'tesseract') {
    const fgOcr = await deps.captureWinFn(960);
    if (fgOcr) {
      if (
        fgOcr.skipped ||
        CaptureManager.isSystemLockOrUac(fgOcr.app, fgOcr.processPath) ||
        CaptureManager.isSelfWindow(fgOcr.app, fgOcr.title) ||
        CaptureManager.isPrivateBrowserTitle(fgOcr.app, fgOcr.title) ||
        CaptureManager.matchesBlocklist(fgOcr.app, fgOcr.title, undefined, params.blocklist)
      ) {
        return null;
      }
      deps.markOcrRunFn();
      return fgOcr.text;
    }
  }

  // Fallback to full screen ONLY on cropped window error (skip if browser might have gone private while minimized/unavailable)
  const imageBuffer = await deps.captureThumbnailFn();
  if (!imageBuffer || (deps.isStoppedFn && deps.isStoppedFn())) return null;
  void isBrowser;
  return await deps.runOcrFn(imageBuffer, params.ocrMinSec);
}

export function computeEffectiveCaptureIntervalMs(
  baseIntervalSec: number,
  batteryAware: boolean,
  onBattery: boolean
): number {
  const safeBaseMs = Math.max(2, baseIntervalSec || 5) * 1000;
  return batteryAware && onBattery ? Math.round(safeBaseMs * 1.5) : safeBaseMs;
}

export function computeEffectiveOcrIntervalSec(
  baseOcrSec: number,
  batteryAware: boolean,
  onBattery: boolean
): number {
  const safeBase = Math.max(5, baseOcrSec || 30);
  return batteryAware && onBattery ? safeBase * 2 : safeBase;
}

export interface CaptureContext {
  segment: ActivitySegment;
  idleSeconds: number;
  isFullscreen: boolean;
  inCall?: boolean;
}

export type SegmentListener = (ctx: CaptureContext) => void;
export type PauseListener = (isPaused: boolean) => void;

export class CaptureManager {
  private timer: NodeJS.Timeout | null = null;
  private userPaused: boolean = false;
  private suspendedBySystem: boolean = false;
  private isScreenLocked: boolean = false;
  private isStopped: boolean = false;
  private lastCapturedWindow: WindowInfo | null = null;
  private lastScreenshotTime: number = 0;
  private ocrInFlight: boolean = false;
  private captureBackoffUntil: number = 0;
  private consecutiveCaptureFailures: number = 0;
  private lastIdleSeconds: number = 0;
  private lastIsFullscreen: boolean = false;
  private currentSegment: ActivitySegment | null = null;
  private lastSegmentDbSyncTime: number = 0;
  private listeners: SegmentListener[] = [];
  private pauseListeners: PauseListener[] = [];
  private intervalMs: number = 5000;
  private lastSeenRuleCacheVersion: number = -1;
  private lastClassificationSource: ClassificationResult['source'] = 'fallback';
  private browserUiaStats = { total: 0, failClosed: 0, privateDetected: 0, ok: 0 };
  private isOnBattery: boolean = false;

  // Precomputed lowercased blocklist cache
  private blocklistSourceRef: string[] | null = null;
  private normalizedBlocklist: string[] = [];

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
        this.consecutiveCaptureFailures = 0;
        // Brief grace period so Windows DWM/DXGI desktop duplication rebinds cleanly
        this.captureBackoffUntil = Date.now() + 2000;
      });

      powerMonitor.on('suspend', () => {
        this.handleSystemSuspend();
      });

      powerMonitor.on('resume', () => {
        this.handleSystemResume();
      });

      this.isOnBattery = Boolean(powerMonitor.isOnBatteryPower?.());
      powerMonitor.on('on-battery', () => {
        this.handleBatteryStateChange(true);
      });
      powerMonitor.on('on-ac', () => {
        this.handleBatteryStateChange(false);
      });
    } catch (err) {
      logger.debug('[Capture] powerMonitor unavailable (headless/test):', err);
    }
  }

  public isRunningOnBattery(): boolean {
    return this.isOnBattery;
  }

  public handleBatteryStateChange(onBattery: boolean): void {
    if (this.isOnBattery === onBattery) return;
    this.isOnBattery = onBattery;
    logger.info(`[Capture] Power source changed: ${onBattery ? 'battery (saver pacing)' : 'AC power'}`);
    if (!this.isStopped && this.timer) {
      this.restart();
    }
  }

  public handleSystemSuspend(): void {
    this.suspendedBySystem = true;
    this.finalizeCurrentSegment();
  }

  public handleSystemResume(): void {
    this.suspendedBySystem = false;
    this.consecutiveCaptureFailures = 0;
    this.captureBackoffUntil = Date.now() + 2500;
    // Re-emit user pause state so tray/overlay remain accurate after wake
    this.notifyPauseListeners(this.userPaused);
  }

  public subscribe(listener: SegmentListener) {
    this.listeners.push(listener);
  }

  public onPauseChange(listener: PauseListener) {
    this.pauseListeners.push(listener);
  }

  private notifyPauseListeners(paused: boolean) {
    for (const listener of this.pauseListeners) {
      try {
        listener(paused);
      } catch (err) {
        logger.debug('[Capture] Pause listener error:', err);
      }
    }
  }

  public setPaused(paused: boolean) {
    this.userPaused = paused;
    if (paused) {
      this.finalizeCurrentSegment();
    }
    this.notifyPauseListeners(paused);
  }

  public getIsPaused(): boolean {
    return this.userPaused;
  }

  public getLastIdleSeconds(): number {
    return this.lastIdleSeconds;
  }

  public getLastClassificationSource(): ClassificationResult['source'] {
    return this.lastClassificationSource;
  }

  public static matchesBlocklist(
    appName: string,
    title: string,
    url: string | undefined,
    blocklist: string[]
  ): boolean {
    const haystack = normalizeMatchText(`${appName} ${title} ${url || ''}`);
    for (const raw of blocklist) {
      const k = normalizeMatchText(raw).trim();
      if (k && haystack.includes(k)) return true;
    }
    return false;
  }

  public async recordActiveWindowForTest(appName: string, windowTitle: string, url?: string, now: number = Date.now()): Promise<void> {
    this.recordActiveSegment(appName, windowTitle, url, '', now, 0, false);
  }

  public isLastWindowFullscreen(): boolean {
    return this.lastIsFullscreen;
  }

  public start() {
    this.isStopped = false;
    const settings = getSettings();
    const targetMs = computeEffectiveCaptureIntervalMs(
      settings.captureIntervalSec || 5,
      settings.batteryAware !== false,
      this.isOnBattery
    );
    if (this.timer && this.intervalMs === targetMs) return;
    if (this.timer) clearInterval(this.timer);
    this.intervalMs = targetMs;
    if (process.env.BLIP_PERF_FAKE_ACTIVITY !== '1') {
      warmActiveWin();
    }
    const initTimeout = setTimeout(() => void this.tick(), 800);
    if (initTimeout.unref) initTimeout.unref();
    this.timer = setInterval(() => void this.tick(), targetMs);
    if (this.timer.unref) this.timer.unref();
    logger.info(`[Capture] Started capture loop every ${targetMs}ms`);
  }

  public restart() {
    this.ocrInFlight = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.start();
  }

  public stop() {
    this.isStopped = true;
    this.ocrInFlight = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.finalizeCurrentSegment();
    disposeActiveWin();
    if (this.browserUiaStats.total > 0) {
      const pct = ((this.browserUiaStats.failClosed / this.browserUiaStats.total) * 100).toFixed(2);
      logger.info(
        `[Capture] Browser UIA summary: total=${this.browserUiaStats.total} failClosed=${this.browserUiaStats.failClosed} (${pct}%) private=${this.browserUiaStats.privateDetected} ok=${this.browserUiaStats.ok}`
      );
    }
    logger.info('[Capture] Stopped capture loop');
  }

  private getNormalizedBlocklist(blocklist: string[]): string[] {
    if (this.blocklistSourceRef !== blocklist) {
      this.blocklistSourceRef = blocklist;
      this.normalizedBlocklist = blocklist.map((p) => normalizeMatchText(p).trim()).filter(Boolean);
    }
    return this.normalizedBlocklist;
  }

  public isBlocklisted(app: string, title: string, url: string | undefined, blocklist: string[]): boolean {
    const combined = normalizeMatchText(`${app} ${title} ${url || ''}`);
    const patterns = this.getNormalizedBlocklist(blocklist);
    for (let i = 0; i < patterns.length; i++) {
      if (combined.includes(patterns[i])) {
        return true;
      }
    }
    return false;
  }

  public static isSelfWindow(appName: string, windowTitle: string, pid?: number, ownPid?: number): boolean {
    if (pid && ownPid && pid === ownPid) return true;
    const cleanApp = (appName || '').toLowerCase().replace(/\.exe$/, '').trim();
    if (cleanApp === 'blip') return true;
    const lowerTitle = normalizeMatchText(windowTitle).trim();
    return (
      lowerTitle === 'blip' ||
      lowerTitle.startsWith('blip - your tiny workday buddy') ||
      lowerTitle.includes('pet - privacy companion')
    );
  }

  public static isPrivateBrowserTitle(appName: string, windowTitle: string): boolean {
    const cleanApp = (appName || '').toLowerCase().replace(/\.exe$/, '').trim();
    if (
      cleanApp !== 'chrome' &&
      cleanApp !== 'msedge' &&
      cleanApp !== 'brave' &&
      cleanApp !== 'firefox' &&
      cleanApp !== 'opera' &&
      cleanApp !== 'vivaldi' &&
      cleanApp !== 'waterfox' &&
      cleanApp !== 'arc' &&
      cleanApp !== 'chromium' &&
      cleanApp !== 'floorp' &&
      cleanApp !== 'librewolf'
    ) {
      return false;
    }
    const lower = normalizeMatchText(windowTitle).trim();
    if (
      lower.includes('incognito') ||
      lower.includes('inprivate') ||
      lower.includes('private browsing') ||
      lower.includes('private window')
    ) {
      return true;
    }
    return lower.endsWith('(private)') || lower.endsWith('[private]') || lower.endsWith('- private');
  }

  public static isPrivateBrowserOcr(appName: string, ocrText: string): boolean {
    if (!ocrText) return false;
    const cleanApp = (appName || '').toLowerCase().replace(/\.exe$/, '').trim();
    if (
      cleanApp !== 'chrome' &&
      cleanApp !== 'msedge' &&
      cleanApp !== 'brave' &&
      cleanApp !== 'firefox' &&
      cleanApp !== 'opera' &&
      cleanApp !== 'vivaldi' &&
      cleanApp !== 'waterfox' &&
      cleanApp !== 'arc' &&
      cleanApp !== 'chromium'
    ) {
      return false;
    }
    const lower = normalizeMatchText(ocrText);
    return (
      lower.includes("you've gone incognito") ||
      lower.includes('youve gone incognito') ||
      lower.includes('inprivate browsing') ||
      lower.includes('private browsing')
    );
  }

  public shouldSkipWindow(windowInfo: WindowInfo, blocklist: string[], ownPid: number = process.pid): boolean {
    const appName = windowInfo.app || 'unknown';
    const windowTitle = windowInfo.title || '';
    return (
      CaptureManager.isSystemLockOrUac(appName, windowInfo.processPath) ||
      CaptureManager.isSelfWindow(appName, windowTitle, windowInfo.pid, ownPid) ||
      Boolean(windowInfo.isPrivateBrowser) ||
      CaptureManager.isPrivateBrowserTitle(appName, windowTitle) ||
      this.isBlocklisted(appName, windowTitle, windowInfo.url, blocklist)
    );
  }

  private scrubSegment(segmentId?: number): void {
    if (this.currentSegment && (!segmentId || this.currentSegment.id === segmentId)) {
      this.currentSegment = null;
      this.lastSegmentDbSyncTime = 0;
    }
    this.lastCapturedWindow = null;
    if (!segmentId) return;
    try {
      getDb().prepare('DELETE FROM segments WHERE id = ?').run(segmentId);
    } catch (err) {
      logger.debug('[Capture] Segment scrub failed:', err);
    }
  }

  public handleBlocklistUpdated(blocklist: string[]): void {
    if (
      this.currentSegment &&
      this.isBlocklisted(this.currentSegment.app, this.currentSegment.title || '', undefined, blocklist)
    ) {
      this.scrubSegment(this.currentSegment.id);
    }
  }

  private recordCaptureFailure(reason: unknown): void {
    this.consecutiveCaptureFailures++;
    const cooldownMs = Math.min(120000, 15000 * Math.pow(2, this.consecutiveCaptureFailures - 1));
    this.captureBackoffUntil = Date.now() + cooldownMs;
    logger.debug(
      `[Capture] Screen source unavailable (cooldown ${Math.round(cooldownMs / 1000)}s):`,
      reason
    );
  }

  private async takeScreenshotThumbnail(): Promise<Buffer | null> {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 900, height: 900 },
        fetchWindowIcons: false
      });

      if (!sources || sources.length === 0) {
        this.recordCaptureFailure('No screen sources returned');
        return null;
      }
      const nativeImg = sources[0].thumbnail;
      if (nativeImg.isEmpty()) {
        this.recordCaptureFailure('Empty thumbnail buffer');
        return null;
      }

      this.consecutiveCaptureFailures = 0;
      this.captureBackoffUntil = 0;
      // In-memory JPEG buffer only, downscaled to <=900px width; never written to disk
      return nativeImg.toJPEG(75);
    } catch (err) {
      this.recordCaptureFailure(err);
      return null;
    }
  }

  public static isSystemLockOrUac(appName: string, processPath?: string): boolean {
    const lowerApp = (appName || '').toLowerCase();
    const exeBase = processPath
      ? path.win32.basename(processPath, '.exe').toLowerCase()
      : lowerApp;
    return (
      exeBase === 'lockapp' ||
      exeBase === 'logonui' ||
      exeBase === 'consent' ||
      lowerApp === 'lockapp' ||
      lowerApp === 'logonui' ||
      lowerApp === 'consent' ||
      lowerApp.includes('consent ui') ||
      lowerApp.includes('windows default lock')
    );
  }

  private async tick() {
    if (this.isStopped || this.userPaused || this.suspendedBySystem || this.isScreenLocked) {
      return;
    }

    const settings = getSettings();
    const now = Date.now();

    let idleSeconds = 0;
    if (process.env.BLIP_PERF_FAKE_ACTIVITY !== '1') {
      try {
        idleSeconds = powerMonitor.getSystemIdleTime();
      } catch (err) {
        logger.debug('[Capture] powerMonitor.getSystemIdleTime error:', err);
      }
    }
    this.lastIdleSeconds = idleSeconds;

    if (idleSeconds >= (settings.idleThresholdSec || 60)) {
      this.lastIsFullscreen = false;
      this.handleIdleTick(now, idleSeconds);
      return;
    }

    const tickStart = isPerfEnabled() ? Date.now() : 0;
    const windowReadStart = isPerfEnabled() ? Date.now() : 0;
    const callAwarenessOn = settings.callAwareness !== false;
    const windowInfo = await getActiveWindow(callAwarenessOn);
    if (isPerfEnabled()) {
      perfEvent('tick-window-read', Date.now() - windowReadStart, '');
    }
    if (!windowInfo || (!windowInfo.app && !windowInfo.title)) {
      return;
    }

    if (windowInfo.uiaOutcome && windowInfo.uiaOutcome !== 'none' && windowInfo.uiaOutcome !== 'non-browser') {
      this.browserUiaStats.total++;
      if (windowInfo.uiaOutcome.includes('fail-closed')) {
        this.browserUiaStats.failClosed++;
      } else if (windowInfo.uiaOutcome.includes('private')) {
        this.browserUiaStats.privateDetected++;
      } else {
        this.browserUiaStats.ok++;
      }
      if (isPerfEnabled()) {
        perfEvent('chrome-uia', 0, `${windowInfo.app}:${windowInfo.uiaOutcome}`);
      }
    }

    const appName = windowInfo.app || 'unknown';
    const windowTitle = windowInfo.title || '';
    const windowUrl = windowInfo.url;
    this.lastIsFullscreen = Boolean(windowInfo.isFullscreen);

    // Skip Blip's own window, private/incognito browsers, Windows lock/UAC prompts, & blocklisted windows completely
    if (this.shouldSkipWindow(windowInfo, settings.blocklist, process.pid)) {
      this.finalizeCurrentSegment();
      this.lastCapturedWindow = null;
      return;
    }

    const windowChanged =
      !this.lastCapturedWindow ||
      this.lastCapturedWindow.app !== appName ||
      this.lastCapturedWindow.title !== windowTitle;

    this.lastCapturedWindow = { app: appName, title: windowTitle, url: windowUrl };

    const callCheck = detectActiveCall({
      app: appName,
      title: windowTitle,
      enabled: callAwarenessOn,
      consentEntries: windowInfo.consentEntries,
      consentReadFailed: windowInfo.consentReadFailed,
      nowMs: now
    });

    // 1. Record / classify segment immediately without blocking on OCR
    this.recordActiveSegment(
      appName,
      windowTitle,
      windowUrl,
      '',
      now,
      idleSeconds,
      this.lastIsFullscreen,
      callCheck.inCall
    );
    const targetSegment = this.currentSegment;

    const ocrMinSec = computeEffectiveOcrIntervalSec(
      settings.ocrMinIntervalSec || 30,
      settings.batteryAware !== false,
      this.isOnBattery
    );
    const timeSinceLastScreenshot = now - this.lastScreenshotTime;
    const shouldScreenshot =
      isOcrReady(ocrMinSec, now) && (windowChanged || timeSinceLastScreenshot >= 60000);

    if (windowChanged && !callCheck.inCall) {
      petStateMachine.pulseThinking(1000);
    }

    // 2. Run screenshot + OCR asynchronously off-tick so capture tick latency stays minimal.
    // Skip OCR carefully for confident non-browser rules (Phase 5.3 #5) and during active calls,
    // while ALWAYS running OCR on browsers so post-OCR privacy & incognito scrubs still work.
    const isDenylistedForOcr = isOcrDenylisted(appName, windowTitle, windowUrl);
    const skipByNarrowRule = !callCheck.inCall && shouldSkipOcrForClassifiedWindow(appName, this.lastClassificationSource);
    if (
      shouldScreenshot &&
      !callCheck.inCall &&
      !windowInfo.isMinimized &&
      !skipByNarrowRule &&
      !settings.titlesOnlyMode &&
      !isDenylistedForOcr &&
      !this.ocrInFlight &&
      now >= this.captureBackoffUntil &&
      targetSegment
    ) {
      this.ocrInFlight = true;
      this.lastScreenshotTime = now;
      setImmediate(() => {
        void (async () => {
          let ocrTimer: NodeJS.Timeout | undefined;
          try {
            const timeoutPromise = new Promise<null>((resolve) => {
              ocrTimer = setTimeout(() => {
                logger.warn('[Capture] Async OCR job timed out after 35s; releasing latch.');
                resolve(null);
              }, 35000);
              if (ocrTimer.unref) ocrTimer.unref();
            });

            const job = () =>
              runGuardedOcrCapture(
                {
                  appName,
                  windowTitle,
                  windowUrl,
                  titlesOnlyMode: settings.titlesOnlyMode,
                  blocklist: settings.blocklist,
                  ocrMinSec
                },
                {
                  captureWinFn: captureAndOcrForegroundWin,
                  captureThumbnailFn: () => this.takeScreenshotThumbnail(),
                  runOcrFn: runOcr,
                  markOcrRunFn: markOcrRun,
                  isStoppedFn: () => this.isStopped
                }
              );

            const snippet = await Promise.race([job(), timeoutPromise]);
            if (snippet && !this.isStopped) {
              if (
                this.isBlocklisted(appName, snippet, undefined, settings.blocklist) ||
                CaptureManager.isPrivateBrowserOcr(appName, snippet)
              ) {
                this.scrubSegment(targetSegment.id);
              } else if (!targetSegment.ocr_snippet && targetSegment.id) {
                targetSegment.ocr_snippet = snippet;
                this.updateDbSegmentOcr(targetSegment.id, snippet);
              }
            }
          } catch (err) {
            logger.debug('[Capture] Async OCR failed:', err);
          } finally {
            if (ocrTimer) clearTimeout(ocrTimer);
            this.ocrInFlight = false;
          }
        })();
      });
    }

    if (isPerfEnabled()) {
      perfEvent('tick-total', Date.now() - tickStart, appName);
    }
    learnStore.maybeFlushHits(now);
  }

  private handleIdleTick(now: number, idleSeconds: number) {
    if (this.currentSegment && this.currentSegment.category === 'idle') {
      this.currentSegment.end_ts = now;
      if (now - this.lastSegmentDbSyncTime >= 60000) {
        this.updateDbSegment(this.currentSegment);
        this.lastSegmentDbSyncTime = now;
      }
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
      this.lastSegmentDbSyncTime = now;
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
    isFullscreen: boolean,
    inCall: boolean = false
  ) {
    const curRuleVer = learnStore.getCacheVersion();
    const ruleChanged = curRuleVer !== this.lastSeenRuleCacheVersion;
    const prevWasMeeting = this.currentSegment?.category === 'meeting';
    if (
      this.currentSegment &&
      this.currentSegment.app === app &&
      this.currentSegment.title === title &&
      this.currentSegment.category !== 'idle' &&
      prevWasMeeting === inCall &&
      now - this.currentSegment.end_ts <= 15000
    ) {
      this.currentSegment.end_ts = now;
      if (inCall) {
        this.lastClassificationSource = 'rule';
        this.currentSegment.category = 'meeting';
        this.currentSegment.label = `Meeting: ${app}`.slice(0, 80);
      } else if (ruleChanged) {
        this.lastSeenRuleCacheVersion = curRuleVer;
        const quick = classifier.quickClassify(app, title, url, now);
        this.lastClassificationSource = quick.source;
        this.currentSegment.category = quick.category;
        this.currentSegment.label = quick.label;
      }
      if (ocrSnippet && !this.currentSegment.ocr_snippet) {
        this.currentSegment.ocr_snippet = ocrSnippet;
      }
      if (ruleChanged || ocrSnippet || now - this.lastSegmentDbSyncTime >= 30000) {
        this.updateDbSegment(this.currentSegment);
        this.lastSegmentDbSyncTime = now;
      }
      this.notifyListeners(this.currentSegment, idleSeconds, isFullscreen, inCall);
    } else {
      this.lastSeenRuleCacheVersion = curRuleVer;
      this.finalizeCurrentSegment();
      let resolvedCategory: ActivitySegment['category'];
      let resolvedLabel: string;
      if (inCall) {
        this.lastClassificationSource = 'rule';
        resolvedCategory = 'meeting';
        resolvedLabel = `Meeting: ${app}`.slice(0, 80);
      } else {
        const quick = classifier.quickClassify(app, title, url, now);
        this.lastClassificationSource = quick.source;
        resolvedCategory = quick.category;
        resolvedLabel = quick.label;
      }
      this.currentSegment = {
        start_ts: now,
        end_ts: now,
        app,
        title,
        category: resolvedCategory,
        label: resolvedLabel,
        ocr_snippet: ocrSnippet
      };
      this.insertDbSegment(this.currentSegment);
      this.lastSegmentDbSyncTime = now;
      this.notifyListeners(this.currentSegment, idleSeconds, isFullscreen, inCall);
    }
  }

  private insertDbSegment(segment: ActivitySegment) {
    try {
      const db = getDb();
      const res = db
        .prepare(`
          INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          segment.start_ts,
          segment.end_ts,
          segment.app,
          segment.title,
          segment.category,
          segment.label,
          segment.ocr_snippet
        );
      segment.id = res.lastInsertRowid;
    } catch (err) {
      logger.error('[Capture] Failed to insert segment:', err);
    }
  }

  public updateDbSegmentOcr(segmentId: number, snippet: string) {
    if (!segmentId) return;
    try {
      const db = getDb();
      db.prepare('UPDATE segments SET ocr_snippet = ? WHERE id = ?').run(snippet, segmentId);
    } catch (err) {
      logger.error('[Capture] Failed to patch segment OCR:', err);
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
      logger.error('[Capture] Failed to update segment:', err);
    }
  }

  public flushCurrentSegment() {
    if (this.currentSegment && this.currentSegment.id) {
      this.updateDbSegment(this.currentSegment);
      this.lastSegmentDbSyncTime = Date.now();
    }
  }

  public finalizeCurrentSegment() {
    if (this.currentSegment) {
      this.updateDbSegment(this.currentSegment);
      this.currentSegment = null;
      this.lastSegmentDbSyncTime = 0;
    }
  }

  private notifyListeners(
    segment: ActivitySegment,
    idleSeconds: number,
    isFullscreen: boolean,
    inCall: boolean = false
  ) {
    const ctx: CaptureContext = {
      segment: { ...segment },
      idleSeconds,
      isFullscreen,
      inCall
    };
    for (const listener of this.listeners) {
      try {
        listener(ctx);
      } catch (err) {
        logger.error('[Capture] Listener error:', err);
      }
    }
  }

  public getCurrentSegment(): ActivitySegment | null {
    return this.currentSegment ? { ...this.currentSegment } : null;
  }
}

export const captureManager = new CaptureManager();
