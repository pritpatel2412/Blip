import { ipcMain, BrowserWindow, app, shell, Menu, dialog } from 'electron';
import fs from 'fs';
import path from 'path';
import { IPC_CHANNELS } from './channels';
import { petStateMachine } from '../pet/petStateMachine';
import { captureManager } from '../capture/captureManager';
import { goalManager } from '../goals/goalManager';
import { summaryManager } from '../summary/summaryManager';
import { classifier } from '../classify/classifier';
import { getSettings, saveSettings, setApiKey, hasApiKey } from '../db/settings';
import { llmManager } from '../main/llm';
import { payloadTracker } from '../main/privacy/payloadTracker';
import { wipeAllUserData, getDb, onDataWipe } from '../db/database';
import { perfEvent } from '../main/perf/perfInstrument';
import { getAppVersionSafe } from '../main/migration';
import { updaterManager } from '../main/updater';
import { demoModeManager } from '../main/demo/demoMode';
import { logger } from '../main/logger';
import { buildBugReportMailto, buildDiagnosticReport } from '../main/diagnostics';
import {
  buildAllowlistedRecapShareCardInput,
  renderRecapShareCardPng
} from '../main/activity/shareCard';
import {
  correctionService,
  isValidBlipSender,
  isValidDashboardOnlySender,
  learnStore,
  parseApplyCorrectionRequest,
  parseLearnSettingsPatch,
  parseRecordFeedbackRequest,
  parseRuleId,
  parseSnoozeTeachMeRequest,
  parseUndoToken,
  parseUpdateRuleRequest,
  resetOcrDenylistCache,
  teachMeScheduler
} from '../main/learn';
import {
  handleYearInBlipsRequest,
  isValidDashboardSender,
  parseYearInBlipsRequest
} from '../main/activity';
import { getLocalDateString, getNextLocalDateString } from '../shared/date';
import { sanitizePlainText } from '../shared/learn/normalize';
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
  resetOverlayPosition?: () => void;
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
    resetOverlayPosition,
    onSettingsUpdated
  } = callbacks;

  const sendToWindow = (win: BrowserWindow | null, channel: string, data: unknown) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, data);
    }
  };

  let lastDashboardStateKey = '';
  let lastDashboardPushTime = 0;
  let lastSegmentPushKey = '';

  // Read-side caches for the dashboard's poll: recompute only when DB revision OR live segment changed.
  const WEEKLY_TTL_MS = 60_000;
  let timelineCache: { date: string; revision: number; liveKey: string; goalKey: string; value: unknown } | null = null;
  let weeklyCache: { date: string; revision: number; at: number; value: unknown } | null = null;

  const invalidateReadCaches = () => {
    timelineCache = null;
    weeklyCache = null;
  };
  onDataWipe(invalidateReadCaches);
  learnStore.onChange(invalidateReadCaches);
  correctionService.onInvalidate(() => {
    invalidateReadCaches();
    const curSeg = captureManager.getCurrentSegment();
    if (curSeg && curSeg.category !== 'idle') {
      const updated = classifier.quickClassify(curSeg.app, curSeg.title, undefined, Date.now());
      const resolvedSeg = { ...curSeg, category: updated.category, label: updated.label };
      const targets = goalManager.getActiveOnGoalTargets();
      goalManager.checkSegmentDrift(resolvedSeg);
      petStateMachine.evaluateSegment(
        resolvedSeg,
        targets.categories,
        goalManager.getContinuousOffGoalMinutes(),
        captureManager.getLastIdleSeconds(),
        targets.apps
      );
    }
  });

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

  // Send live segment updates to overlay only when identity/classification changed; dashboard polls getTodayTimeline()
  captureManager.subscribe((ctx) => {
    const segKey = `${ctx.segment.id || 0}|${ctx.segment.app}|${ctx.segment.title}|${ctx.segment.category}|${ctx.segment.label}`;
    if (segKey !== lastSegmentPushKey) {
      lastSegmentPushKey = segKey;
      sendToWindow(getOverlayWindow(), IPC_CHANNELS.CAPTURE_SEGMENT_UPDATED, ctx.segment);
    }

    const nowMs = Date.now();
    const isFullscreen = captureManager.isLastWindowFullscreen();
    const isInCall = Boolean(
      ctx.inCall ||
        ctx.segment.category === 'meeting' ||
        petStateMachine.isMeetingOrFullscreen(ctx.segment.app, ctx.segment.title, isFullscreen)
    );
    const targets = goalManager.getActiveOnGoalTargets();
    goalManager.checkSegmentDrift(ctx.segment, nowMs, {
      idleSeconds: ctx.idleSeconds,
      isFullscreen,
      inCall: isInCall
    });

    const learn = learnStore.getLearnSettings();
    petStateMachine.evaluateSegment(
      ctx.segment,
      targets.categories,
      goalManager.getEffectiveOffGoalMinutes(nowMs),
      ctx.idleSeconds,
      targets.apps,
      nowMs,
      learn.masterEnabled
        ? {
            isOnGoalOverride: learn.toggles.userRules ? goalManager.isSegmentOnGoal(ctx.segment) : undefined,
            smoothedDrifting: goalManager.getSmoothedVisualDrifting(),
            isAwayFrozen: goalManager.isAwayFrozen()
          }
        : undefined
    );

    const suppressedForTeach =
      ctx.idleSeconds >= learn.idleThresholdSec ||
      isFullscreen ||
      isInCall ||
      ctx.segment.category === 'idle' ||
      Boolean(petStateMachine.getSpeechBubble());
    const teachCandidate = teachMeScheduler.recordAndMaybePrompt({
      nowMs,
      dateStr: getLocalDateString(nowMs),
      app: ctx.segment.app,
      title: ctx.segment.title,
      classificationSource: captureManager.getLastClassificationSource(),
      category: ctx.segment.category,
      deltaSec: Math.max(1, getSettings().captureIntervalSec || 5),
      isSuppressed: suppressedForTeach
    });
    if (teachCandidate) {
      petStateMachine.showTeachBubble(
        teachCandidate.question,
        teachCandidate.context,
        teachCandidate.promptId
      );
    }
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

  goalManager.onWelcomeBack((msg) => {
    petStateMachine.showSpeechBubble(msg, 6500);
  });

  updaterManager.subscribe((status) => {
    sendToWindow(getDashboardWindow(), IPC_CHANNELS.UPDATER_STATUS_CHANGED, status);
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
      {
        label: '🏠 Reset Position (Ctrl+Alt+R)',
        click: () => resetOverlayPosition && resetOverlayPosition()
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
      if (typeof text !== 'string' || !text.trim()) {
        throw new Error('Goal text is required.');
      }
      const safeCategories = Array.isArray(categories) && categories.length > 0 ? categories : ['coding'];
      const safeApps = Array.isArray(apps) ? apps.filter((a) => typeof a === 'string') : [];
      const added = goalManager.addGoal(text.slice(0, 160), safeCategories as ActivityCategory[], safeApps);
      timelineCache = null;
      return added;
    }
  );

  ipcMain.handle(IPC_CHANNELS.GOALS_TOGGLE_DONE, (_event, id: number) => {
    const res = goalManager.toggleGoalDone(id);
    timelineCache = null;
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.GOALS_DELETE, (_event, id: number) => {
    goalManager.deleteGoal(id);
    timelineCache = null;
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
    const targetDate =
      typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getLocalDateString();
    return summaryManager.getDailySummary(targetDate);
  });

  ipcMain.handle(IPC_CHANNELS.SUMMARY_GENERATE_DAILY, async (_event, dateStr?: string) => {
    const targetDate =
      typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getLocalDateString();
    const res = await summaryManager.generateDailySummary(targetDate, false);
    invalidateReadCaches();
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.SUMMARY_OPENUI_GENERATE, async (event, rawReq?: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for OpenUI summary.');
    }
    const reqObj = rawReq && typeof rawReq === 'object' ? (rawReq as Record<string, unknown>) : {};
    const targetDate =
      typeof reqObj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reqObj.date)
        ? reqObj.date
        : getLocalDateString();
    const manualRegenerate = Boolean(reqObj.manualRegenerate);
    const requestId =
      typeof reqObj.requestId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(reqObj.requestId)
        ? reqObj.requestId
        : `openui-${targetDate}-${Date.now()}`;

    const res = await summaryManager.generateOpenUiSummary({
      dateStr: targetDate,
      isCatchup: false,
      manualRegenerate,
      requestId,
      onChunk: (chunkEvt) => {
        sendToWindow(getDashboardWindow(), IPC_CHANNELS.SUMMARY_OPENUI_CHUNK, chunkEvt);
      }
    });
    invalidateReadCaches();
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.SUMMARY_OPENUI_CANCEL, (event, rawRequestId?: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for OpenUI cancel.');
    }
    const requestId =
      typeof rawRequestId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(rawRequestId)
        ? rawRequestId
        : undefined;
    return summaryManager.cancelGeneration(requestId);
  });

  ipcMain.handle(IPC_CHANNELS.SUMMARY_SET_TOMORROW_FIRST_STEP, (event, rawReq: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for tomorrow step.');
    }
    const reqObj = rawReq && typeof rawReq === 'object' ? (rawReq as Record<string, unknown>) : {};
    const cleanStep = sanitizePlainText(String(reqObj.stepText || '')).slice(0, 160);
    if (!cleanStep) {
      throw new Error('Step text cannot be empty.');
    }
    if (/https?:\/\/|javascript:|data:text\/html/i.test(cleanStep)) {
      throw new Error('Links are not allowed inside goal steps.');
    }
    const tomorrow = getNextLocalDateString();
    const db = getDb();
    const existing = db
      .prepare<{ id: number; date: string; text: string; categories_json: string; apps_json: string; done: number }>(
        'SELECT id, date, text, categories_json, apps_json, done FROM goals WHERE date = ? AND text = ? LIMIT 1'
      )
      .get(tomorrow, cleanStep);
    if (existing) {
      return {
        ok: true,
        alreadyExists: true,
        date: tomorrow,
        goal: {
          id: existing.id,
          date: existing.date,
          text: existing.text,
          categories: JSON.parse(existing.categories_json || '["coding"]'),
          apps: JSON.parse(existing.apps_json || '[]'),
          done: Boolean(existing.done)
        }
      };
    }
    const targets = goalManager.getActiveOnGoalTargets();
    const cats = targets.categories.length > 0 ? targets.categories : (['coding'] as ActivityCategory[]);
    const goal = goalManager.addGoal(cleanStep, cats, [], tomorrow);
    invalidateReadCaches();
    return { ok: true, alreadyExists: false, date: tomorrow, goal };
  });

  ipcMain.handle(IPC_CHANNELS.SUMMARY_GET_WEEKLY, () => {
    const db = getDb();
    const revision = db.getRevision();
    const today = getLocalDateString();
    const now = Date.now();

    if (
      weeklyCache &&
      weeklyCache.date === today &&
      weeklyCache.revision === revision &&
      now - weeklyCache.at < WEEKLY_TTL_MS
    ) {
      return weeklyCache.value;
    }

    const value = summaryManager.getWeeklyReview();
    weeklyCache = { date: today, revision, at: now, value };
    return value;
  });

  ipcMain.handle(IPC_CHANNELS.TIMELINE_GET_TODAY, () => {
    const db = getDb();
    const today = getLocalDateString();
    const revision = db.getRevision();
    const liveSegment = captureManager.getCurrentSegment();
    const liveKey = liveSegment
      ? `${liveSegment.id || 0}:${Math.floor(liveSegment.end_ts / 5000)}:${liveSegment.category}`
      : '';
    const targets = goalManager.getActiveOnGoalTargets();
    const goalKey = `${targets.categories.join(',')}|${targets.apps.join(',')}`;

    if (
      timelineCache &&
      timelineCache.date === today &&
      timelineCache.revision === revision &&
      timelineCache.liveKey === liveKey &&
      timelineCache.goalKey === goalKey
    ) {
      return timelineCache.value;
    }

    const stats = classifier.computeTodaySummaryFromDb(today, targets.categories, targets.apps, liveSegment);
    const value = {
      date: today,
      ...stats
    };
    timelineCache = { date: today, revision, liveKey, goalKey, value };
    return value;
  });

  ipcMain.handle(IPC_CHANNELS.TIMELINE_GET_REPLAY, (event, dateStr?: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for Day Replay.');
    }
    const targetDate =
      typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getLocalDateString();
    const targets = goalManager.getActiveOnGoalTargets();
    const liveSegment = targetDate === getLocalDateString() ? captureManager.getCurrentSegment() : null;
    const stats = classifier.computeTodaySummaryFromDb(
      targetDate,
      targets.categories,
      targets.apps,
      liveSegment,
      2500
    );
    return {
      date: targetDate,
      goalCategories: targets.categories,
      ...stats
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

  ipcMain.handle(IPC_CHANNELS.DB_WIPE_ALL_DATA, async () => {
    await wipeAllUserData();
    invalidateReadCaches();
    payloadTracker.clear();
    petStateMachine.updateProfile({ level: 1, mood: 80, xp: 0 });
    await getDb().flush();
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

  ipcMain.on(IPC_CHANNELS.PERF_LOG, (_event, kind: string, durationMs: number, note: string) => {
    if (typeof kind === 'string') {
      perfEvent(kind, Number(durationMs) || 0, typeof note === 'string' ? note : '');
    }
  });

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, () => ({
    name: 'Blip',
    version: getAppVersionSafe(app.getVersion(), app.getAppPath()),
    tagline: 'Blip. Your tiny workday buddy.'
  }));

  ipcMain.handle(IPC_CHANNELS.UPDATER_GET_STATUS, () => {
    return updaterManager.getStatus();
  });

  ipcMain.handle(IPC_CHANNELS.UPDATER_CHECK, async () => {
    return await updaterManager.checkForUpdates(true);
  });

  ipcMain.handle(IPC_CHANNELS.UPDATER_INSTALL, () => {
    return updaterManager.quitAndInstall();
  });

  ipcMain.handle(IPC_CHANNELS.ACTIVITY_YEAR_GRAPH, async (event, rawReq: unknown) => {
    if (!isValidDashboardSender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for Year in Blips.');
    }
    const req = parseYearInBlipsRequest(rawReq);
    return await handleYearInBlipsRequest(req, getDashboardWindow);
  });

  // Learn ("Blip learns you") handlers — sender & payload schema validated
  const broadcastLearnSettings = () => {
    const state = learnStore.getLearnSettings();
    sendToWindow(getOverlayWindow(), IPC_CHANNELS.LEARN_SETTINGS_CHANGED, state);
    sendToWindow(getDashboardWindow(), IPC_CHANNELS.LEARN_SETTINGS_CHANGED, state);
  };

  ipcMain.handle(IPC_CHANNELS.LEARN_GET_SETTINGS, (event) => {
    if (!isValidBlipSender(event, getOverlayWindow, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    return learnStore.getLearnSettings();
  });

  ipcMain.handle(IPC_CHANNELS.LEARN_SAVE_SETTINGS, (event, rawPatch: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    const patch = parseLearnSettingsPatch(rawPatch);
    const updated = learnStore.saveLearnSettings(patch);
    resetOcrDenylistCache();
    broadcastLearnSettings();
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.LEARN_GET_RULES, (event) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    return learnStore.getRulesState();
  });

  ipcMain.handle(IPC_CHANNELS.LEARN_APPLY_CORRECTION, (event, rawReq: unknown) => {
    if (!isValidBlipSender(event, getOverlayWindow, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    const req = parseApplyCorrectionRequest(rawReq);
    const res = correctionService.applyCorrection(req);
    if (res.ok && res.message) {
      petStateMachine.showSpeechBubble(res.message, 3200);
    }
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.LEARN_UNDO_CORRECTION, (event, rawToken: unknown) => {
    if (!isValidBlipSender(event, getOverlayWindow, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    const token = parseUndoToken(rawToken);
    const res = correctionService.undoCorrection(token);
    if (res.ok && res.message) {
      petStateMachine.showSpeechBubble(res.message, 3200);
    }
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.LEARN_UPDATE_RULE, (event, rawReq: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    const req = parseUpdateRuleRequest(rawReq);
    const updated = learnStore.updateRuleVerdict(req.id, req.verdict);
    if (updated) invalidateReadCaches();
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.LEARN_DELETE_RULE, (event, rawId: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    const id = parseRuleId(rawId);
    const deleted = learnStore.deleteRule(id);
    if (deleted) invalidateReadCaches();
    return deleted;
  });

  ipcMain.handle(IPC_CHANNELS.LEARN_RECORD_FEEDBACK, (event, rawReq: unknown) => {
    if (!isValidBlipSender(event, getOverlayWindow, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    const req = parseRecordFeedbackRequest(rawReq);
    const res = correctionService.recordNudgeFeedback(req.verdict);
    if (res.ok && res.reaction) {
      petStateMachine.showSpeechBubble(res.reaction, 3200);
    }
    broadcastLearnSettings();
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.LEARN_SNOOZE_TEACH_ME, (event, rawReq: unknown) => {
    if (!isValidBlipSender(event, getOverlayWindow, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    const req = parseSnoozeTeachMeRequest(rawReq);
    const ok = teachMeScheduler.snoozeMatcher(req.scope, req.matcher);
    petStateMachine.dismissSpeechBubble('teach');
    broadcastLearnSettings();
    return ok;
  });

  ipcMain.handle(IPC_CHANNELS.SUMMARY_OPENUI_SHARE_CARD, async (event, rawReq?: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for OpenUI share card.');
    }
    const reqObj = rawReq && typeof rawReq === 'object' ? (rawReq as Record<string, unknown>) : {};
    const targetDate =
      typeof reqObj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reqObj.date)
        ? reqObj.date
        : getLocalDateString();
    const summary = summaryManager.getDailySummary(targetDate);
    if (!summary) {
      throw new Error('Generate today’s nightly recap before exporting a share card.');
    }
    const profile = petStateMachine.getProfile();
    const allowlisted = buildAllowlistedRecapShareCardInput(summary, profile);
    const pngBuffer = renderRecapShareCardPng(allowlisted);

    const parent = getDashboardWindow?.() || undefined;
    const defaultPath = path.join(app.getPath('pictures'), `blip-recap-${allowlisted.date}.png`);
    const res = await dialog.showSaveDialog(parent as BrowserWindow, {
      title: 'Save Nightly Recap Card',
      defaultPath,
      filters: [{ name: 'PNG Image', extensions: ['png'] }]
    });

    if (res.canceled || !res.filePath) {
      return { saved: false, canceled: true };
    }

    fs.writeFileSync(res.filePath, pngBuffer);
    return { saved: true, filePath: res.filePath };
  });

  ipcMain.handle(IPC_CHANNELS.DEMO_GET_STATUS, (event) => {
    if (!isValidBlipSender(event, getOverlayWindow, getDashboardWindow)) {
      throw new Error('Unauthorized sender.');
    }
    return demoModeManager.getStatus();
  });

  ipcMain.handle(IPC_CHANNELS.DEMO_SET_ENABLED, async (event, rawReq: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for Demo Mode.');
    }
    let enabled: boolean;
    if (typeof rawReq === 'boolean') {
      enabled = rawReq;
    } else if (rawReq && typeof rawReq === 'object' && typeof (rawReq as any).enabled === 'boolean') {
      enabled = (rawReq as any).enabled;
    } else {
      throw new Error('Invalid Demo Mode payload.');
    }

    return await demoModeManager.setEnabled(enabled, {
      pauseCapture: () => captureManager.stop(),
      resumeCaptureIfAllowed: () => {
        if (!captureManager.getIsPaused()) {
          captureManager.start();
        }
      },
      onChanged: (nextStatus) => {
        invalidateReadCaches();
        sendToWindow(getOverlayWindow(), IPC_CHANNELS.DEMO_CHANGED, nextStatus);
        sendToWindow(getDashboardWindow(), IPC_CHANNELS.DEMO_CHANGED, nextStatus);
        const petPayload = {
          state: petStateMachine.getState(),
          profile: petStateMachine.getProfile(),
          currentActivity: undefined
        };
        sendToWindow(getOverlayWindow(), IPC_CHANNELS.PET_STATE_CHANGED, petPayload);
        sendToWindow(getDashboardWindow(), IPC_CHANNELS.PET_STATE_CHANGED, petPayload);
      }
    });
  });

  ipcMain.handle(IPC_CHANNELS.APP_GET_DIAGNOSTICS, (event) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for diagnostics.');
    }
    return buildDiagnosticReport({
      logPath: logger.getLogPath(),
      appVersion: getAppVersionSafe(app.getVersion(), app.getAppPath())
    });
  });

  ipcMain.handle(IPC_CHANNELS.APP_OPEN_LOGS_FOLDER, async (event) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for logs folder.');
    }
    const logPath = logger.getLogPath();
    if (!logPath) return false;
    await shell.openPath(path.dirname(logPath));
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.APP_REPORT_BUG_EMAIL, async (event, rawSummary?: unknown) => {
    if (!isValidDashboardOnlySender(event, getDashboardWindow)) {
      throw new Error('Unauthorized sender for bug report.');
    }
    const summary = typeof rawSummary === 'string' ? rawSummary.slice(0, 500) : '';
    const report = buildDiagnosticReport({
      logPath: logger.getLogPath(),
      appVersion: getAppVersionSafe(app.getVersion(), app.getAppPath())
    });
    const mailtoUrl = buildBugReportMailto(report, summary);
    await shell.openExternal(mailtoUrl);
    logger.info('[Diagnostics] Opened bug report email composer for owner.');
    return { ok: true, ownerEmail: report.ownerEmail };
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_SET_IGNORE_MOUSE, (event, ignore: boolean, forward: boolean = true) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      win.setIgnoreMouseEvents(ignore, { forward });
    }
  });
}
