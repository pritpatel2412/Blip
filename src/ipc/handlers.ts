import { ipcMain, BrowserWindow, app, shell, Menu } from 'electron';
import { IPC_CHANNELS } from './channels';
import { petStateMachine } from '../pet/petStateMachine';
import { captureManager } from '../capture/captureManager';
import { goalManager } from '../goals/goalManager';
import { summaryManager } from '../summary/summaryManager';
import { classifier } from '../classify/classifier';
import { clearSettingsCache, getSettings, saveSettings, setApiKey, hasApiKey } from '../db/settings';
import { llmManager } from '../main/llm';
import { payloadTracker } from '../main/privacy/payloadTracker';
import { wipeAllUserData, getDb } from '../db/database';
import { getAppVersionSafe } from '../main/migration';
import { ActivityCategory, ActivitySegment, AppSettings, PetProfile } from '../shared/types';

export interface HandlerCallbacks {
  getOverlayWindow: () => BrowserWindow | null;
  getDashboardWindow: () => BrowserWindow | null;
  openDashboard: () => void;
  openSettings: () => void;
  moveOverlayBy?: (dx: number, dy: number) => void;
  endOverlayDrag?: () => void;
  hopOverlayNext?: () => void;
  snapOverlayToTaskbar?: () => void;
  onSettingsUpdated?: (updated: AppSettings, prev: AppSettings) => void;
}

export function registerIpcHandlers(callbacks: HandlerCallbacks) {
  const {
    getOverlayWindow,
    getDashboardWindow,
    openDashboard,
    openSettings,
    moveOverlayBy,
    endOverlayDrag,
    hopOverlayNext,
    snapOverlayToTaskbar,
    onSettingsUpdated
  } = callbacks;

  const sendToWindow = (win: BrowserWindow | null, channel: string, data: unknown) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, data);
    }
  };

  let lastDashboardStateKey = '';
  let lastDashboardPushTime = 0;

  // Send pet updates directly to overlay; throttle dashboard updates (dashboard already polls 5s)
  petStateMachine.subscribe((payload) => {
    sendToWindow(getOverlayWindow(), IPC_CHANNELS.PET_STATE_CHANGED, payload);

    const dash = getDashboardWindow();
    if (dash && !dash.isDestroyed()) {
      const now = Date.now();
      const key = `${payload.state}|${payload.profile.mood}|${payload.profile.level}|${payload.profile.xp}`;
      if (key !== lastDashboardStateKey || now - lastDashboardPushTime >= 30000) {
        lastDashboardStateKey = key;
        lastDashboardPushTime = now;
        sendToWindow(dash, IPC_CHANNELS.PET_STATE_CHANGED, payload);
      }
    }
  });

  // Send live segment updates solely to the overlay; dashboard polls getTodayTimeline()
  captureManager.subscribe((ctx) => {
    sendToWindow(getOverlayWindow(), IPC_CHANNELS.CAPTURE_SEGMENT_UPDATED, ctx.segment);

    const targets = goalManager.getActiveOnGoalTargets();
    goalManager.checkSegmentDrift(ctx.segment);

    petStateMachine.evaluateSegment(
      ctx.segment,
      targets.categories,
      goalManager.getContinuousOffGoalMinutes(),
      ctx.idleSeconds,
      targets.apps
    );
  });

  goalManager.onDrift((reason) => {
    const cur = captureManager.getCurrentSegment();
    void petStateMachine.triggerNudge(
      cur?.app || '',
      cur?.title || '',
      reason,
      captureManager.isLastWindowFullscreen()
    );
  });

  goalManager.onCelebrate((msg) => {
    petStateMachine.triggerCelebrate(msg);
  });

  // Pet handlers
  ipcMain.handle(IPC_CHANNELS.PET_GET_STATE, () => {
    return {
      state: petStateMachine.getState(),
      profile: petStateMachine.getProfile(),
      speechBubble: petStateMachine.getSpeechBubble(),
      currentActivity: petStateMachine.getCurrentActivity()
    };
  });

  ipcMain.handle(IPC_CHANNELS.PET_UPDATE_PROFILE, (_event, partial: Partial<PetProfile>) => {
    petStateMachine.updateProfile(partial);
    return petStateMachine.getProfile();
  });

  ipcMain.handle(IPC_CHANNELS.PET_INTERACT, (_event, tapCount: number) => {
    return petStateMachine.reactToTap(tapCount);
  });

  ipcMain.on(IPC_CHANNELS.OVERLAY_MOVE_BY, (_event, dx: number, dy: number) => {
    if (moveOverlayBy && typeof dx === 'number' && typeof dy === 'number') {
      moveOverlayBy(dx, dy);
    }
  });

  ipcMain.on(IPC_CHANNELS.OVERLAY_END_DRAG, () => {
    if (endOverlayDrag) endOverlayDrag();
  });

  ipcMain.on(IPC_CHANNELS.OVERLAY_HOP_NEXT, () => {
    if (hopOverlayNext) hopOverlayNext();
  });

  ipcMain.on(IPC_CHANNELS.PET_SHOW_CONTEXT_MENU, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) || getOverlayWindow();
    const isPaused = captureManager.getIsPaused();
    const act = petStateMachine.getCurrentActivity();
    const actLabel = act ? `Active: ${act.app} (${act.category})` : 'Active: Observing...';
    const menu = Menu.buildFromTemplate([
      { label: actLabel, enabled: false },
      { type: 'separator' },
      {
        label: '↔ Hop Along Taskbar (Double-click)',
        click: () => hopOverlayNext && hopOverlayNext()
      },
      {
        label: '📌 Snap to Taskbar Line',
        click: () => snapOverlayToTaskbar && snapOverlayToTaskbar()
      },
      { type: 'separator' },
      {
        label: isPaused ? '▶ Resume Tracking' : '⏸ Pause Tracking',
        click: () => captureManager.setPaused(!isPaused)
      },
      {
        label: '⏱ Start 25m Focus Session',
        click: () => {
          goalManager.startFocusSession(25, '25m Focus Sprint');
          petStateMachine.showSpeechBubble('25m focus sprint started! You got this!', 4000);
        }
      },
      {
        label: '⏱ Start 50m Focus Session',
        click: () => {
          goalManager.startFocusSession(50, '50m Deep Focus');
          petStateMachine.showSpeechBubble('50m deep sprint started! Quiet mode on.', 4000);
        }
      },
      { type: 'separator' },
      { label: '📊 Open Dashboard', click: () => openDashboard() },
      { label: '⚙ Settings', click: () => openSettings() },
      { type: 'separator' },
      { label: 'Quit Blip', click: () => app.quit() }
    ]);
    menu.popup({ window: win || undefined });
  });

  // Capture handlers
  ipcMain.handle(IPC_CHANNELS.CAPTURE_GET_STATUS, () => {
    return {
      isPaused: captureManager.getIsPaused(),
      currentSegment: captureManager.getCurrentSegment()
    };
  });

  ipcMain.handle(IPC_CHANNELS.CAPTURE_SET_PAUSED, (_event, paused: boolean) => {
    captureManager.setPaused(paused);
    return { isPaused: captureManager.getIsPaused() };
  });

  // Goals handlers
  ipcMain.handle(IPC_CHANNELS.GOALS_GET_TODAY, () => {
    return goalManager.getTodayGoals();
  });

  ipcMain.handle(
    IPC_CHANNELS.GOALS_ADD,
    (_event, text: string, categories: ActivityCategory[], apps: string[] = []) => {
      return goalManager.addGoal(text, categories, apps);
    }
  );

  ipcMain.handle(IPC_CHANNELS.GOALS_TOGGLE_DONE, (_event, id: number) => {
    return goalManager.toggleGoalDone(id);
  });

  ipcMain.handle(IPC_CHANNELS.GOALS_DELETE, (_event, id: number) => {
    goalManager.deleteGoal(id);
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.GOALS_START_FOCUS, (_event, durationMinutes: number, text?: string) => {
    return goalManager.startFocusSession(durationMinutes, text);
  });

  ipcMain.handle(IPC_CHANNELS.GOALS_STOP_FOCUS, () => {
    goalManager.stopFocusSession();
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.GOALS_GET_FOCUS_SESSION, () => {
    return goalManager.getActiveSession();
  });

  // Summary handlers
  ipcMain.handle(IPC_CHANNELS.SUMMARY_GET_DAILY, (_event, dateStr?: string) => {
    const targetDate = dateStr || new Date().toISOString().slice(0, 10);
    return summaryManager.getDailySummary(targetDate);
  });

  ipcMain.handle(IPC_CHANNELS.SUMMARY_GENERATE_DAILY, async (_event, dateStr?: string) => {
    const targetDate = dateStr || new Date().toISOString().slice(0, 10);
    return await summaryManager.generateDailySummary(targetDate, false);
  });

  ipcMain.handle(IPC_CHANNELS.SUMMARY_GET_WEEKLY, () => {
    return summaryManager.getWeeklyReview();
  });

  ipcMain.handle(IPC_CHANNELS.TIMELINE_GET_TODAY, () => {
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const startOfDay = new Date(`${today}T00:00:00`).getTime();
    const endOfDay = new Date(`${today}T23:59:59.999`).getTime();

    const segments = db
      .prepare<ActivitySegment>(`
        SELECT id, start_ts, end_ts, app, title, category, label
        FROM segments
        WHERE end_ts >= ? AND start_ts <= ?
        ORDER BY start_ts DESC
        LIMIT 200
      `)
      .all(startOfDay, endOfDay);

    const targets = goalManager.getActiveOnGoalTargets();
    const focusData = classifier.computeHourlyFocusScore(startOfDay, Date.now(), targets.categories, targets.apps);
    const breakdown = classifier.computeDayBreakdown(today, targets.categories, targets.apps);

    return {
      date: today,
      segments,
      focusScore: focusData.focusScore,
      activeMinutes: focusData.activeMinutes,
      switchCount: focusData.switchCount,
      hourlyFocus: breakdown.hourlyFocus,
      categoryBreakdown: breakdown.categoryBreakdown
    };
  });

  // Settings & Privacy handlers
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => {
    return getSettings();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SAVE, (_event, partial: Partial<AppSettings>) => {
    const prev = getSettings();
    const updated = saveSettings(partial);
    if (onSettingsUpdated) {
      onSettingsUpdated(updated, prev);
    }
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_HAS_KEY, (_event, provider: 'groq' | 'gemini') => {
    return hasApiKey(provider);
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET_KEY, (_event, provider: 'groq' | 'gemini', key: string) => {
    setApiKey(provider, key);
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_TEST_KEY, async (_event, provider: 'groq' | 'gemini', key: string) => {
    return await llmManager.testKey(provider, key);
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_DAILY_USAGE, () => {
    return llmManager.getDailyUsage();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_OPEN_RULES, async () => {
    const rulesPath = classifier.getRulesFilePath();
    if (rulesPath) {
      await shell.openPath(rulesPath);
      return rulesPath;
    }
    return null;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RELOAD_RULES, () => {
    classifier.reloadRules();
    return classifier.getRules().length;
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_GET_LAST_PAYLOAD, () => {
    return payloadTracker.getLast();
  });

  ipcMain.handle(IPC_CHANNELS.DB_WIPE_ALL_DATA, () => {
    wipeAllUserData();
    clearSettingsCache();
    goalManager.clearCache();
    petStateMachine.clearCache();
    payloadTracker.clear();
    petStateMachine.updateProfile({ level: 1, mood: 80, xp: 0 });
    return true;
  });

  ipcMain.on(IPC_CHANNELS.SHELL_OPEN_EXTERNAL, (_event, url: string) => {
    if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
      void shell.openExternal(url);
    }
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_OPEN_DASHBOARD, () => {
    openDashboard();
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_OPEN_SETTINGS, () => {
    openSettings();
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_QUIT, () => {
    app.quit();
  });

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, () => ({
    name: 'Blip',
    version: getAppVersionSafe(app.getVersion(), app.getAppPath()),
    tagline: 'Blip. Your tiny workday buddy.'
  }));

  ipcMain.on(IPC_CHANNELS.WINDOW_SET_IGNORE_MOUSE, (event, ignore: boolean, forward: boolean = true) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      win.setIgnoreMouseEvents(ignore, { forward });
    }
  });
}
