import { app, BrowserWindow, Tray, Menu, nativeImage, globalShortcut, screen } from 'electron';
import fs from 'fs';
import path from 'path';
import { initDatabase, closeDatabase } from '../db/database';
import { getSettings, saveSettings } from '../db/settings';
import { logger } from './logger';
import { registerIpcHandlers } from '../ipc/handlers';
import { captureManager } from '../capture/captureManager';
import { classifier } from '../classify/classifier';
import { summaryManager } from '../summary/summaryManager';
import { petStateMachine } from '../pet/petStateMachine';
import { goalManager } from '../goals/goalManager';
import { llmManager } from './llm';
import { initOcr, terminateOcr } from '../capture/ocrWorker';
import { warmActiveWin } from '../capture/activeWin';
import { migrateLegacyUserData, cleanupLegacyLoginItems, getAppVersionSafe } from './migration';
import { updaterManager } from './updater';
import { learnStore } from './learn';
import { demoModeManager } from './demo/demoMode';
import { AppSettings } from '../shared/types';
import { initPerfInstrument, perfEvent, flushPerf } from './perf/perfInstrument';
import {
  OVERLAY_WIDTH,
  OVERLAY_HEIGHT,
  DEFAULT_RESET_HOTKEY,
  getTaskbarDockY as computeTaskbarDockY,
  clampOverlayPosition,
  getDefaultOverlayPosition,
  pickNextHopSpot
} from './overlayBounds';

// Perf-harness isolation: redirect userData before ANY module uses it
// (migration at module scope below runs immediately).
if (process.env.BLIP_USER_DATA_DIR) {
  app.setPath('userData', process.env.BLIP_USER_DATA_DIR);
}

// Keep Chromium GPU/V8/renderer memory tightly bounded well below 400 MB across all processes
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('in-process-gpu');
app.commandLine.appendSwitch('renderer-process-limit', '1');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=192');
app.commandLine.appendSwitch(
  'disable-features',
  'SpareRendererForSitePerProcess,BackForwardCache,MediaRouter,DialMediaRouteProvider'
);

let overlayWindow: BrowserWindow | null = null;
let dashboardWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let hopAnimationTimer: NodeJS.Timeout | null = null;
let taskbarProgressTimer: NodeJS.Timeout | null = null;

function syncTaskbarProgress() {
  if (!dashboardWindow || dashboardWindow.isDestroyed()) return;
  const upd = updaterManager.getStatus();
  if (upd.state === 'downloading' && typeof upd.progressPercent === 'number') {
    dashboardWindow.setProgressBar(Math.max(0.02, Math.min(1, upd.progressPercent / 100)), { mode: 'normal' });
    return;
  }
  const session = goalManager.getActiveSession();
  if (session?.isActive && session.durationMinutes > 0) {
    const totalMs = session.durationMinutes * 60_000;
    const elapsedMs = Math.max(0, Date.now() - session.startTime);
    const ratio = Math.max(0.02, Math.min(1, elapsedMs / totalMs));
    dashboardWindow.setProgressBar(ratio, { mode: 'normal' });
    return;
  }
  dashboardWindow.setProgressBar(-1);
}

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

function getDistHtmlPath(): string {
  return path.join(__dirname, '../../dist/index.html');
}

function resolveBrandAssetPath(fileName: string): string {
  const candidate = path.join(__dirname, '../../assets/brand', fileName);
  if (fs.existsSync(candidate)) return candidate;
  const unpacked = candidate.replace('app.asar', 'app.asar.unpacked');
  return fs.existsSync(unpacked) ? unpacked : candidate;
}

function getTaskbarDockY(display = screen.getPrimaryDisplay()): number {
  return computeTaskbarDockY(display.workArea);
}

function setOverlayBoundsSafe(x: number, y: number, display?: Electron.Display): { x: number; y: number } {
  const targetDisplay = display || screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) });
  const clamped = clampOverlayPosition(x, y, targetDisplay.workArea);
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    // Pass full bounds so Windows 125%/150% DPI scaling never drifts or bloats window height
    overlayWindow.setBounds(
      { x: clamped.x, y: clamped.y, width: OVERLAY_WIDTH, height: OVERLAY_HEIGHT },
      false
    );
  }
  return clamped;
}

function getSafeOverlayBounds(): { x: number; y: number } {
  const settings = getSettings();
  const saved = settings.overlayPosition;
  const primary = screen.getPrimaryDisplay();
  const defaultPos = getDefaultOverlayPosition(primary.workArea);

  if (!saved || typeof saved.x !== 'number' || typeof saved.y !== 'number') {
    return defaultPos;
  }

  const displays = screen.getAllDisplays();
  const matchDisplay = displays.find((d) => {
    const b = d.workArea;
    return saved.x >= b.x - 50 && saved.x <= b.x + b.width && saved.y >= b.y - 50 && saved.y <= b.y + b.height;
  });

  if (!matchDisplay) return defaultPos;

  // Snap to taskbar line if saved position was close to bottom and clamp strictly inside workArea
  const matchDockY = getTaskbarDockY(matchDisplay);
  const snappedY = Math.abs(saved.y - matchDockY) <= 65 ? matchDockY : saved.y;
  return clampOverlayPosition(saved.x, snappedY, matchDisplay.workArea);
}

function moveOverlayBy(dx: number, dy: number) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (hopAnimationTimer) {
    clearInterval(hopAnimationTimer);
    hopAnimationTimer = null;
  }
  const [x, y] = overlayWindow.getPosition();
  const nextX = x + dx;
  const nextY = y + dy;
  const display = screen.getDisplayNearestPoint({ x: Math.round(nextX), y: Math.round(nextY) });
  setOverlayBoundsSafe(nextX, nextY, display);
}

function endOverlayDrag() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const [x, y] = overlayWindow.getPosition();
  const display = screen.getDisplayNearestPoint({ x, y });
  const dockY = getTaskbarDockY(display);

  // Magnetic snap to Windows taskbar line if released near bottom edge
  const targetY = Math.abs(y - dockY) <= 55 || y >= dockY ? dockY : y;
  const clamped = setOverlayBoundsSafe(x, targetY, display);
  saveSettings({ overlayPosition: clamped });
}

function snapOverlayToTaskbar() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const [x, y] = overlayWindow.getPosition();
  const display = screen.getDisplayNearestPoint({ x, y });
  const dockY = getTaskbarDockY(display);
  const clamped = setOverlayBoundsSafe(x, dockY, display);
  saveSettings({ overlayPosition: clamped });
  petStateMachine.showSpeechBubble('Anchored to taskbar! 📌', 2500);
}

function resetOverlayPosition() {
  if (hopAnimationTimer) {
    clearInterval(hopAnimationTimer);
    hopAnimationTimer = null;
  }
  const primary = screen.getPrimaryDisplay();
  const fallback = getDefaultOverlayPosition(primary.workArea);
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    saveSettings({ overlayPosition: fallback });
    createOverlayWindow();
  } else {
    setOverlayBoundsSafe(fallback.x, fallback.y, primary);
    overlayWindow.showInactive();
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    saveSettings({ overlayPosition: fallback });
  }
  petStateMachine.showSpeechBubble('Back on your taskbar! 🐾', 2800);
}

function hopOverlayToNextSpot() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (hopAnimationTimer) {
    clearInterval(hopAnimationTimer);
    hopAnimationTimer = null;
  }

  const [curX, curY] = overlayWindow.getPosition();
  const display = screen.getDisplayNearestPoint({ x: curX, y: curY });
  const { x: targetX, y: targetY } = pickNextHopSpot(curX, display.workArea);

  const totalSteps = 14;
  let step = 0;
  const startClamped = clampOverlayPosition(curX, curY, display.workArea);
  const startX = startClamped.x;
  const startY = startClamped.y;

  petStateMachine.showSpeechBubble('Hopping over so you can see! 🐾', 2800);

  hopAnimationTimer = setInterval(() => {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
      if (hopAnimationTimer) clearInterval(hopAnimationTimer);
      hopAnimationTimer = null;
      return;
    }
    step++;
    const t = step / totalSteps;
    // Ease out cubic + gentle parabolic hop arc above the taskbar line
    const ease = 1 - Math.pow(1 - t, 3);
    const arcLift = Math.round(Math.sin(t * Math.PI) * 32);
    const nextX = startX + (targetX - startX) * ease;
    const nextY = startY + (targetY - startY) * ease - arcLift;

    setOverlayBoundsSafe(nextX, nextY, display);

    if (step >= totalSteps) {
      if (hopAnimationTimer) clearInterval(hopAnimationTimer);
      hopAnimationTimer = null;
      const finalPos = setOverlayBoundsSafe(targetX, targetY, display);
      saveSettings({ overlayPosition: finalPos });
    }
  }, 16);
}

function createOverlayWindow() {
  const pos = getSafeOverlayBounds();

  overlayWindow = new BrowserWindow({
    width: OVERLAY_WIDTH,
    height: OVERLAY_HEIGHT,
    minWidth: OVERLAY_WIDTH,
    maxWidth: OVERLAY_WIDTH,
    minHeight: OVERLAY_HEIGHT,
    maxHeight: OVERLAY_HEIGHT,
    x: pos.x,
    y: pos.y,
    show: false,
    focusable: false,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false
    }
  });

  overlayWindow.setAlwaysOnTop(true, 'screen-saver');

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    overlayWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}#overlay`);
  } else {
    overlayWindow.loadFile(getDistHtmlPath(), { hash: 'overlay' });
  }

  overlayWindow.once('ready-to-show', () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.showInactive();
      overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    }
    perfEvent('overlay-ready', 0, 'overlay window ready');
  });

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });
}

function createDashboardWindow(targetRoute: string = 'dashboard') {
  if (dashboardWindow && !dashboardWindow.isDestroyed()) {
    dashboardWindow.show();
    dashboardWindow.focus();
    dashboardWindow.webContents.send('route:navigate', targetRoute);
    return;
  }

  dashboardWindow = new BrowserWindow({
    width: 1020,
    height: 760,
    minWidth: 840,
    minHeight: 620,
    show: false,
    autoHideMenuBar: true,
    title: 'Blip',
    icon: resolveBrandAssetPath('icon.ico'),
    backgroundColor: '#050507',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    dashboardWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}#${targetRoute}`);
  } else {
    dashboardWindow.loadFile(getDistHtmlPath(), { hash: targetRoute });
  }

  dashboardWindow.once('ready-to-show', () => {
    dashboardWindow?.show();
    syncTaskbarProgress();
  });

  dashboardWindow.on('closed', () => {
    dashboardWindow = null;
  });
}

let lastTrayKey = '';

function updateTrayMenu() {
  if (!tray) return;
  const isPaused = captureManager.getIsPaused();
  const profile = petStateMachine.getProfile();
  const state = petStateMachine.getState();
  const upd = updaterManager.getStatus();
  const key = `${isPaused}|${profile.name}|${profile.mood}|${profile.level}|${state}|${upd.state}|${upd.availableVersion || ''}`;
  if (key === lastTrayKey) return;
  lastTrayKey = key;

  const updateReadyItem: Electron.MenuItemConstructorOptions[] =
    upd.state === 'downloaded'
      ? [
          {
            label: `⬆ Restart & Install v${upd.availableVersion || 'Update'}`,
            click: () => updaterManager.quitAndInstall()
          },
          { type: 'separator' }
        ]
      : [];

  const contextMenu = Menu.buildFromTemplate([
    { label: `Blip: ${profile.name} (${state}${isPaused ? ' • paused' : ''})`, enabled: false },
    { label: `Mood: ${profile.mood}% | Level: ${profile.level}`, enabled: false },
    { type: 'separator' },
    ...updateReadyItem,
    {
      label: isPaused ? '▶ Resume Tracking' : '⏸ Pause Tracking',
      accelerator: 'CommandOrControl+Alt+P',
      click: () => captureManager.setPaused(!isPaused)
    },
    {
      label: '↔ Hop Pet Along Taskbar',
      click: () => hopOverlayToNextSpot()
    },
    {
      label: '📌 Reset Pet Position',
      accelerator: 'CommandOrControl+Alt+R',
      click: () => resetOverlayPosition()
    },
    {
      label: '⏱ Start 25m Focus Session',
      click: () => {
        goalManager.startFocusSession(25, 'Focus Session');
        syncTaskbarProgress();
        petStateMachine.showSpeechBubble('25m focus sprint started!', 4000);
      }
    },
    { type: 'separator' },
    {
      label: '📊 Open Dashboard',
      click: () => createDashboardWindow('dashboard')
    },
    {
      label: '⚙ Settings',
      accelerator: 'CommandOrControl+,',
      click: () => createDashboardWindow('settings')
    },
    {
      label: '🐞 Report a Bug',
      click: () => createDashboardWindow('settings:diagnostics')
    },
    {
      label: '🔄 Check for Updates',
      click: () => {
        void updaterManager.checkForUpdates(true).then((res) => {
          if (res.state === 'up-to-date') {
            petStateMachine.showSpeechBubble(`Already up to date (v${res.currentVersion}) ✓`, 3500);
          } else if (res.state === 'error' && res.message) {
            petStateMachine.showSpeechBubble(res.message, 4500);
          }
        });
      }
    },
    { type: 'separator' },
    {
      label: 'Quit Blip',
      click: () => app.quit()
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray() {
  const trayPath = resolveBrandAssetPath('tray.png');
  let icon = nativeImage.createFromPath(trayPath);
  if (icon.isEmpty()) {
    icon = nativeImage.createFromBuffer(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAAXNSR0IArs4c6QAAAExJREFUOE9jZKAQMOLQ/x9NP1Uwx2iYgXgVDEwM////Z2BkZESWpEExkAcM7OzsGBbC5PHJAukm5iUGBgYmPBpGwwyECy4ZfHkMhTcAAL58G9V1V12YAAAAAElFTkSuQmCC',
        'base64'
      )
    );
  } else {
    icon = icon.resize({ width: 16, height: 16 });
  }

  tray = new Tray(icon);
  tray.setToolTip('Blip — Your tiny workday buddy');
  updateTrayMenu();

  tray.on('right-click', () => updateTrayMenu());
  tray.on('double-click', () => createDashboardWindow('dashboard'));

  captureManager.onPauseChange(() => updateTrayMenu());
  petStateMachine.subscribe(() => updateTrayMenu());
  updaterManager.subscribe(() => {
    updateTrayMenu();
    syncTaskbarProgress();
  });
  if (!taskbarProgressTimer) {
    taskbarProgressTimer = setInterval(syncTaskbarProgress, 5000);
    if (taskbarProgressTimer.unref) taskbarProgressTimer.unref();
  }
}

function registerGlobalShortcuts(pauseHotkey?: string) {
  try {
    globalShortcut.unregisterAll();
    const targetPauseHotkey = pauseHotkey || 'Ctrl+Alt+P';
    globalShortcut.register(targetPauseHotkey, () => {
      const nowPaused = !captureManager.getIsPaused();
      captureManager.setPaused(nowPaused);
      petStateMachine.showSpeechBubble(nowPaused ? 'Paused tracking ⏸' : 'Resumed tracking ▶', 3000);
      logger.info(`Hotkey (${targetPauseHotkey}) triggered pause toggle: isPaused=${nowPaused}`);
    });
    globalShortcut.register(DEFAULT_RESET_HOTKEY, () => {
      resetOverlayPosition();
      logger.info(`Hotkey (${DEFAULT_RESET_HOTKEY}) reset pet position to taskbar.`);
    });
  } catch (err) {
    logger.warn('Failed to register global hotkey:', err);
  }
}

function applySettingsSideEffects(updated: AppSettings, prev: AppSettings) {
  if (
    updated.captureIntervalSec !== prev.captureIntervalSec ||
    (updated.batteryAware !== false) !== (prev.batteryAware !== false)
  ) {
    captureManager.restart();
  }
  if (JSON.stringify(updated.blocklist) !== JSON.stringify(prev.blocklist)) {
    captureManager.handleBlocklistUpdated(updated.blocklist);
  }
  if (updated.pauseHotkey !== prev.pauseHotkey) {
    registerGlobalShortcuts(updated.pauseHotkey);
  }
  if (updated.launchAtLogin !== prev.launchAtLogin) {
    try {
      cleanupLegacyLoginItems(app);
      app.setLoginItemSettings({ openAtLogin: updated.launchAtLogin });
    } catch (err) {
      logger.warn('Failed to update launch-at-login:', err);
    }
  }
  if (updated.petId !== prev.petId || updated.petName !== prev.petName) {
    petStateMachine.updateProfile({
      petId: updated.petId,
      name: updated.petName
    });
  }
  if ((updated.autoCheckUpdates !== false) !== (prev.autoCheckUpdates !== false)) {
    updaterManager.setAutoCheckEnabled(updated.autoCheckUpdates !== false);
  }
}

let earlyMigrationResult: ReturnType<typeof migrateLegacyUserData> | null = null;

async function bootstrap() {
  initPerfInstrument();
  app.setAppUserModelId('com.blip.app');
  app.setAboutPanelOptions({
    applicationName: 'Blip',
    applicationVersion: getAppVersionSafe(app.getVersion(), app.getAppPath()),
    credits: 'Blip. Your tiny workday buddy.'
  });
  const userDataDir = app.getPath('userData');
  const migration = earlyMigrationResult || migrateLegacyUserData(userDataDir);
  logger.init(path.join(userDataDir, 'logs'));
  process.on('uncaughtException', (err) => {
    logger.error('[Crash] Uncaught exception:', err);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('[Crash] Unhandled promise rejection:', reason);
  });
  initOcr(userDataDir);
  logger.info('Starting Blip application...');
  if (migration.status === 'migrated') {
    logger.info('[Migration] Copied legacy user data to new folder (backup kept):', {
      copiedFiles: migration.copiedFiles
    });
  } else if (migration.status === 'failed') {
    logger.warn('[Migration] Failed copying legacy user data:', migration.reason);
  }

  const dbPath = path.join(userDataDir, 'blip.db');
  demoModeManager.setRealDbPath(dbPath);
  if (demoModeManager.isActive()) {
    await initDatabase(':memory:');
    demoModeManager.seedSyntheticDay();
    perfEvent('db-ready', 0, 'demo in-memory database initialized');
  } else {
    await initDatabase(dbPath);
    perfEvent('db-ready', 0, 'database initialized');
    if (process.env.BLIP_PERF_FAKE_ACTIVITY !== '1') {
      warmActiveWin();
    }
  }
  classifier.initRules(userDataDir);

  const settings = getSettings();
  const curProfile = petStateMachine.getProfile();
  if (curProfile.petId !== settings.petId || curProfile.name !== settings.petName) {
    petStateMachine.updateProfile({ petId: settings.petId, name: settings.petName });
  }

  try {
    cleanupLegacyLoginItems(app);
    app.setLoginItemSettings({ openAtLogin: Boolean(settings.launchAtLogin) });
  } catch {
    // Ignore
  }

  llmManager.verifyStartupModels().catch((e) => logger.warn('Startup model check notice:', e));

  registerIpcHandlers({
    getOverlayWindow: () => overlayWindow,
    getDashboardWindow: () => dashboardWindow,
    openDashboard: () => createDashboardWindow('dashboard'),
    openSettings: () => createDashboardWindow('settings'),
    moveOverlayBy,
    endOverlayDrag,
    hopOverlayNext: hopOverlayToNextSpot,
    snapOverlayToTaskbar,
    resetOverlayPosition,
    onSettingsUpdated: applySettingsSideEffects
  });

  registerGlobalShortcuts(settings.pauseHotkey || 'Ctrl+Alt+P');

  const keepOverlayInsideDisplay = () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    const [x, y] = overlayWindow.getPosition();
    const display = screen.getDisplayNearestPoint({ x, y });
    const clamped = setOverlayBoundsSafe(x, y, display);
    saveSettings({ overlayPosition: clamped });
  };
  screen.on('display-metrics-changed', keepOverlayInsideDisplay);
  screen.on('display-removed', keepOverlayInsideDisplay);

  createOverlayWindow();
  createTray();

  if (!settings.hasConsented) {
    createDashboardWindow('onboarding');
  } else {
    const goals = goalManager.getTodayGoals();
    if (goals.length === 0) {
      setTimeout(() => {
        petStateMachine.showSpeechBubble(
          "Hi! Right-click me for Dashboard, tap to pet, double-click to hop! 🐾",
          7000
        );
      }, 2000);
    }
  }

  if (!demoModeManager.isActive()) {
    captureManager.start();
  }
  classifier.start();
  summaryManager.start();
  updaterManager.start();

  // Perf-harness hooks (no-ops in production)
  if (process.env.BLIP_PERF_OPEN_DASHBOARD === '1') {
    setTimeout(() => createDashboardWindow('dashboard'), 2500);
  }
  const autoQuitMin = Number(process.env.BLIP_PERF_AUTO_QUIT_MIN || 0);
  if (autoQuitMin > 0) {
    const quitTimer = setTimeout(() => {
      logger.info(`[Perf] Auto-quit after ${autoQuitMin} min.`);
      app.quit();
    }, autoQuitMin * 60_000);
    if (quitTimer.unref) quitTimer.unref();
  }

  summaryManager.checkCatchupOnLaunch().catch((e) => logger.warn('Catchup summary notice:', e));

  const traceSecs = Number(process.env.BLIP_PERF_TRACE_SECS || 0);
  if (traceSecs > 0 && process.env.BLIP_PERF_DIR) {
    try {
      const { contentTracing } = require('electron');
      contentTracing.startRecording({
        categoryFilter: 'devtools.timeline,blink,benchmark',
        traceOptions: 'record-until-full'
      });
      setTimeout(() => {
        contentTracing.stopRecording(path.join(process.env.BLIP_PERF_DIR!, 'trace.json')).catch(
          (err: unknown) => logger.warn('[Perf] Trace stop failed:', err)
        );
        logger.info(`[Perf] contentTracing captured ${traceSecs}s of activity.`);
      }, traceSecs * 1000);
    } catch (err) {
      logger.warn('[Perf] contentTracing unavailable:', err);
    }
  }
}

const gotTheLock = app.requestSingleInstanceLock({ app: 'blip' });
if (!gotTheLock) {
  app.quit();
} else {
  // Run userData + Local State copy before Chromium OSCrypt/whenReady initializes
  earlyMigrationResult = migrateLegacyUserData(app.getPath('userData'));

  app.on('second-instance', () => {
    createDashboardWindow('dashboard');
  });

  app.whenReady().then(bootstrap);

  app.on('window-all-closed', () => {
    // Keep app alive in tray even if dashboard is closed
  });

  app.on('will-quit', () => {
    if (hopAnimationTimer) clearInterval(hopAnimationTimer);
    if (taskbarProgressTimer) clearInterval(taskbarProgressTimer);
    globalShortcut.unregisterAll();
    captureManager.stop();
    classifier.stop();
    summaryManager.stop();
    petStateMachine.dispose();
    updaterManager.dispose();
    terminateOcr();
    learnStore.flushHitsNow();
    closeDatabase();
    flushPerf();
  });
}
