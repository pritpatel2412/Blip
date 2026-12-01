import { app, BrowserWindow, Tray, Menu, nativeImage, globalShortcut, screen } from 'electron';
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
import { AppSettings } from '../shared/types';

// Keep V8 heap bounded so total app RAM stays well below 400 MB
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=192');

let overlayWindow: BrowserWindow | null = null;
let dashboardWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

function getDistHtmlPath(): string {
  // Compiled main lives in dist-electron/main/index.js -> ../../dist/index.html
  return path.join(__dirname, '../../dist/index.html');
}

function getSafeOverlayBounds(): { x: number; y: number } {
  const settings = getSettings();
  const saved = settings.overlayPosition;
  const primary = screen.getPrimaryDisplay();
  const defaultPos = {
    x: primary.workArea.x + primary.workArea.width - 230,
    y: primary.workArea.y + primary.workArea.height - 250
  };

  if (!saved || typeof saved.x !== 'number' || typeof saved.y !== 'number') {
    return defaultPos;
  }

  // Ensure saved position is visible on at least one current monitor
  const displays = screen.getAllDisplays();
  const visible = displays.some((d) => {
    const b = d.workArea;
    return saved.x >= b.x - 50 && saved.x <= b.x + b.width - 50 && saved.y >= b.y - 50 && saved.y <= b.y + b.height - 50;
  });

  return visible ? saved : defaultPos;
}

function createOverlayWindow() {
  const pos = getSafeOverlayBounds();

  overlayWindow = new BrowserWindow({
    width: 200,
    height: 220,
    x: pos.x,
    y: pos.y,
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
      sandbox: false
    }
  });

  overlayWindow.setAlwaysOnTop(true, 'screen-saver');

  let moveTimer: NodeJS.Timeout | null = null;
  overlayWindow.on('moved', () => {
    if (moveTimer) clearTimeout(moveTimer);
    moveTimer = setTimeout(() => {
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        const [x, y] = overlayWindow.getPosition();
        saveSettings({ overlayPosition: { x, y } });
      }
    }, 300);
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    overlayWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}#overlay`);
  } else {
    overlayWindow.loadFile(getDistHtmlPath(), { hash: 'overlay' });
  }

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
    title: 'PET - Privacy Companion',
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false
    }
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    dashboardWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}#${targetRoute}`);
  } else {
    dashboardWindow.loadFile(getDistHtmlPath(), { hash: targetRoute });
  }

  dashboardWindow.once('ready-to-show', () => {
    dashboardWindow?.show();
  });

  dashboardWindow.on('closed', () => {
    dashboardWindow = null;
  });
}

function updateTrayMenu() {
  if (!tray) return;
  const isPaused = captureManager.getIsPaused();
  const profile = petStateMachine.getProfile();
  const state = petStateMachine.getState();

  const contextMenu = Menu.buildFromTemplate([
    { label: `PET: ${profile.name} (${state}${isPaused ? ' • paused' : ''})`, enabled: false },
    { label: `Mood: ${profile.mood}% | Level: ${profile.level}`, enabled: false },
    { type: 'separator' },
    {
      label: isPaused ? '▶ Resume Tracking' : '⏸ Pause Tracking',
      click: () => captureManager.setPaused(!isPaused)
    },
    {
      label: '⏱ Start 25m Focus Session',
      click: () => {
        goalManager.startFocusSession(25, 'Focus Session');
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
      click: () => createDashboardWindow('settings')
    },
    { type: 'separator' },
    {
      label: 'Quit PET',
      click: () => app.quit()
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray() {
  const icon = nativeImage.createFromBuffer(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAAXNSR0IArs4c6QAAAExJREFUOE9jZKAQMOLQ/x9NP1Uwx2iYgXgVDEwM////Z2BkZESWpEExkAcM7OzsGBbC5PHJAukm5iUGBgYmPBpGwwyECy4ZfHkMhTcAAL58G9V1V12YAAAAAElFTkSuQmCC',
      'base64'
    )
  );

  tray = new Tray(icon);
  tray.setToolTip('PET - Privacy AI Desktop Companion');
  updateTrayMenu();

  tray.on('right-click', () => updateTrayMenu());
  tray.on('double-click', () => createDashboardWindow('dashboard'));

  captureManager.onPauseChange(() => updateTrayMenu());
  petStateMachine.subscribe(() => updateTrayMenu());
}

function registerPauseShortcut(hotkey: string) {
  try {
    globalShortcut.unregisterAll();
    const target = hotkey || 'Ctrl+Alt+P';
    globalShortcut.register(target, () => {
      const nowPaused = !captureManager.getIsPaused();
      captureManager.setPaused(nowPaused);
      petStateMachine.showSpeechBubble(nowPaused ? 'Paused tracking ⏸' : 'Resumed tracking ▶', 3000);
      logger.info(`Hotkey (${target}) triggered pause toggle: isPaused=${nowPaused}`);
    });
  } catch (err) {
    logger.warn('Failed to register global hotkey:', err);
  }
}

function applySettingsSideEffects(updated: AppSettings, prev: AppSettings) {
  if (updated.captureIntervalSec !== prev.captureIntervalSec) {
    captureManager.restart();
  }
  if (updated.pauseHotkey !== prev.pauseHotkey) {
    registerPauseShortcut(updated.pauseHotkey);
  }
  if (updated.launchAtLogin !== prev.launchAtLogin) {
    try {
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
}

async function bootstrap() {
  const userDataDir = app.getPath('userData');
  logger.init(path.join(userDataDir, 'logs'));
  initOcr(userDataDir);
  logger.info('Starting PET application...');

  const dbPath = path.join(userDataDir, 'pet.db');
  await initDatabase(dbPath);
  classifier.initRules(userDataDir);

  const settings = getSettings();
  petStateMachine.updateProfile({ petId: settings.petId, name: settings.petName });

  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(settings.launchAtLogin) });
  } catch {
    // Ignore in dev/unpackaged scenarios where unsupported
  }

  llmManager.verifyStartupModels().catch((e) => logger.warn('Startup model check notice:', e));

  registerIpcHandlers({
    getOverlayWindow: () => overlayWindow,
    getDashboardWindow: () => dashboardWindow,
    openDashboard: () => createDashboardWindow('dashboard'),
    openSettings: () => createDashboardWindow('settings'),
    onSettingsUpdated: applySettingsSideEffects
  });

  registerPauseShortcut(settings.pauseHotkey || 'Ctrl+Alt+P');

  createOverlayWindow();
  createTray();

  if (!settings.hasConsented) {
    createDashboardWindow('onboarding');
  } else {
    // Morning ritual prompt if no goals set today
    const goals = goalManager.getTodayGoals();
    if (goals.length === 0) {
      setTimeout(() => {
        petStateMachine.showSpeechBubble("Good morning! What are your top 1-3 goals today? Double-click me or open Dashboard!", 9000);
      }, 2000);
    }
  }

  captureManager.start();
  classifier.start();
  summaryManager.start();

  summaryManager.checkCatchupOnLaunch().catch((e) => logger.warn('Catchup summary notice:', e));
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    createDashboardWindow('dashboard');
  });

  app.whenReady().then(bootstrap);

  app.on('window-all-closed', () => {
    // Keep app alive in tray even if dashboard is closed
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    captureManager.stop();
    classifier.stop();
    summaryManager.stop();
    petStateMachine.dispose();
    terminateOcr();
    closeDatabase();
  });
}
