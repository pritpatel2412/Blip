import { contextBridge, ipcRenderer } from 'electron';
import type {
  ActivityCategory,
  ActivitySegment,
  AppInfo,
  AppSettings,
  DailySummaryData,
  DailyUsageStat,
  DemoModeState,
  DiagnosticReport,
  FocusSessionInfo,
  Goal,
  KeyTestResult,
  LastPayloadInspection,
  OpenUiStreamEvent,
  PetProfile,
  PetStatePayload,
  TimelineResponse,
  UpdateStatus,
  WeeklyReviewData
} from '../shared/types';
import type { ShareCardSaveResult, YearInBlipsIpcRequest } from '../main/activity/types';
import type {
  ApplyCorrectionRequest,
  ApplyCorrectionResult,
  LearnSettingsPatch,
  LearnSettingsState,
  RecordFeedbackRequest,
  RecordFeedbackResult,
  UndoCorrectionResult,
  UpdateRuleRequest,
  UserRule,
  UserRulesStoreState
} from '../shared/learn/types';

// Keep channel literals inline and types via `import type` so preload works under Chromium sandbox: true
const api = {
  // Pet
  getPetState: (): Promise<PetStatePayload> => ipcRenderer.invoke('pet:getState'),
  updatePetProfile: (partial: Partial<PetProfile>): Promise<PetProfile> =>
    ipcRenderer.invoke('pet:updateProfile', partial),
  onPetStateChange: (callback: (data: PetStatePayload) => void) => {
    const listener = (_: Electron.IpcRendererEvent, data: PetStatePayload) => callback(data);
    ipcRenderer.on('pet:stateChanged', listener);
    return () => ipcRenderer.removeListener('pet:stateChanged', listener);
  },
  showPetContextMenu: () => ipcRenderer.send('pet:showContextMenu'),
  interactWithPet: (tapCount: number): Promise<PetStatePayload> => ipcRenderer.invoke('pet:interact', tapCount),
  moveOverlayBy: (dx: number, dy: number) => ipcRenderer.send('overlay:moveBy', dx, dy),
  endOverlayDrag: () => ipcRenderer.send('overlay:endDrag'),
  hopOverlayNext: () => ipcRenderer.send('overlay:hopNext'),

  // Capture
  getCaptureStatus: (): Promise<{ isPaused: boolean; currentSegment: ActivitySegment | null }> =>
    ipcRenderer.invoke('capture:getStatus'),
  setCapturePaused: (paused: boolean): Promise<{ isPaused: boolean }> =>
    ipcRenderer.invoke('capture:setPaused', paused),
  onSegmentUpdate: (callback: (segment: ActivitySegment) => void) => {
    const listener = (_: Electron.IpcRendererEvent, data: ActivitySegment) => callback(data);
    ipcRenderer.on('capture:segmentUpdated', listener);
    return () => ipcRenderer.removeListener('capture:segmentUpdated', listener);
  },

  // Goals
  getTodayGoals: (): Promise<Goal[]> => ipcRenderer.invoke('goals:getToday'),
  addGoal: (text: string, categories: ActivityCategory[], apps: string[] = []): Promise<Goal> =>
    ipcRenderer.invoke('goals:add', text, categories, apps),
  toggleGoalDone: (id: number): Promise<boolean> => ipcRenderer.invoke('goals:toggleDone', id),
  deleteGoal: (id: number): Promise<boolean> => ipcRenderer.invoke('goals:delete', id),
  startFocusSession: (minutes: number, text?: string): Promise<FocusSessionInfo> =>
    ipcRenderer.invoke('goals:startFocus', minutes, text),
  stopFocusSession: (): Promise<boolean> => ipcRenderer.invoke('goals:stopFocus'),
  getFocusSession: (): Promise<FocusSessionInfo | null> => ipcRenderer.invoke('goals:getFocusSession'),

  // Summary & Timeline
  getDailySummary: (date?: string): Promise<DailySummaryData | null> =>
    ipcRenderer.invoke('summary:getDaily', date),
  generateDailySummary: (date?: string): Promise<DailySummaryData> =>
    ipcRenderer.invoke('summary:generateDaily', date),
  generateOpenUiSummary: (opts?: {
    date?: string;
    manualRegenerate?: boolean;
    requestId?: string;
  }): Promise<DailySummaryData> => ipcRenderer.invoke('summary:openuiGenerate', opts),
  cancelOpenUiSummary: (requestId?: string): Promise<boolean> =>
    ipcRenderer.invoke('summary:openuiCancel', requestId),
  onOpenUiStreamChunk: (callback: (evt: OpenUiStreamEvent) => void) => {
    const listener = (_: Electron.IpcRendererEvent, data: OpenUiStreamEvent) => callback(data);
    ipcRenderer.on('summary:openuiChunk', listener);
    return () => ipcRenderer.removeListener('summary:openuiChunk', listener);
  },
  setTomorrowFirstStep: (
    stepText: string
  ): Promise<{ ok: boolean; alreadyExists: boolean; date: string; goal: Goal }> =>
    ipcRenderer.invoke('summary:setTomorrowFirstStep', { stepText }),
  exportRecapShareCard: (date?: string): Promise<ShareCardSaveResult> =>
    ipcRenderer.invoke('summary:openuiShareCard', date ? { date } : {}),
  getDemoStatus: (): Promise<DemoModeState> => ipcRenderer.invoke('demo:getStatus'),
  setDemoMode: (enabled: boolean): Promise<DemoModeState> =>
    ipcRenderer.invoke('demo:setEnabled', { enabled }),
  onDemoModeChange: (callback: (state: DemoModeState) => void) => {
    const listener = (_: Electron.IpcRendererEvent, state: DemoModeState) => callback(state);
    ipcRenderer.on('demo:changed', listener);
    return () => ipcRenderer.removeListener('demo:changed', listener);
  },
  getWeeklyReview: (): Promise<WeeklyReviewData> => ipcRenderer.invoke('summary:getWeekly'),
  getTodayTimeline: (): Promise<TimelineResponse> => ipcRenderer.invoke('timeline:getToday'),
  getTodayReplaySegments: (date?: string): Promise<TimelineResponse & { goalCategories?: ActivityCategory[] }> =>
    ipcRenderer.invoke('timeline:getReplay', date),
  yearInBlips: (req: YearInBlipsIpcRequest): Promise<any> => ipcRenderer.invoke('activity:yearGraph', req),

  // Learn ("Blip learns you")
  getLearnSettings: (): Promise<LearnSettingsState> => ipcRenderer.invoke('learn:getSettings'),
  saveLearnSettings: (partial: LearnSettingsPatch): Promise<LearnSettingsState> =>
    ipcRenderer.invoke('learn:saveSettings', partial),
  onLearnSettingsChange: (callback: (state: LearnSettingsState) => void) => {
    const listener = (_: Electron.IpcRendererEvent, state: LearnSettingsState) => callback(state);
    ipcRenderer.on('learn:settingsChanged', listener);
    return () => ipcRenderer.removeListener('learn:settingsChanged', listener);
  },
  getUserRules: (): Promise<UserRulesStoreState> => ipcRenderer.invoke('learn:getRules'),
  applyCorrection: (req: ApplyCorrectionRequest): Promise<ApplyCorrectionResult> =>
    ipcRenderer.invoke('learn:applyCorrection', req),
  undoCorrection: (undoToken: string): Promise<UndoCorrectionResult> =>
    ipcRenderer.invoke('learn:undoCorrection', undoToken),
  updateUserRule: (req: UpdateRuleRequest): Promise<UserRule | null> =>
    ipcRenderer.invoke('learn:updateRule', req),
  deleteUserRule: (id: string): Promise<boolean> => ipcRenderer.invoke('learn:deleteRule', id),
  recordNudgeFeedback: (req: RecordFeedbackRequest): Promise<RecordFeedbackResult> =>
    ipcRenderer.invoke('learn:recordFeedback', req),
  snoozeTeachMe: (req: { scope: 'app' | 'domain'; matcher: string }): Promise<boolean> =>
    ipcRenderer.invoke('learn:snoozeTeachMe', req),

  // Settings & Privacy
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', partial),
  hasApiKey: (provider: 'groq' | 'gemini'): Promise<boolean> => ipcRenderer.invoke('settings:hasKey', provider),
  setApiKey: (provider: 'groq' | 'gemini', key: string): Promise<boolean> =>
    ipcRenderer.invoke('settings:setKey', provider, key),
  testApiKey: (provider: 'groq' | 'gemini', key: string): Promise<KeyTestResult> =>
    ipcRenderer.invoke('settings:testKey', provider, key),
  getDailyUsage: (): Promise<DailyUsageStat[]> => ipcRenderer.invoke('settings:getDailyUsage'),
  openRulesFile: (): Promise<string | null> => ipcRenderer.invoke('settings:openRules'),
  reloadRulesFile: (): Promise<number> => ipcRenderer.invoke('settings:reloadRules'),
  getLastPayload: (): Promise<LastPayloadInspection | null> => ipcRenderer.invoke('privacy:getLastPayload'),
  wipeAllData: (): Promise<boolean> => ipcRenderer.invoke('db:wipeAllData'),

  // Navigation / Window Controls
  openExternal: (url: string) => ipcRenderer.send('shell:openExternal', url),
  openDashboard: () => ipcRenderer.send('window:openDashboard'),
  openSettings: () => ipcRenderer.send('window:openSettings'),
  setIgnoreMouseEvents: (ignore: boolean, forward: boolean = true) =>
    ipcRenderer.send('window:setIgnoreMouse', ignore, forward),
  onNavigate: (callback: (route: string) => void) => {
    const listener = (_: Electron.IpcRendererEvent, route: string) => callback(route);
    ipcRenderer.on('route:navigate', listener);
    return () => ipcRenderer.removeListener('route:navigate', listener);
  },
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:getInfo'),
  getDiagnostics: (): Promise<DiagnosticReport> => ipcRenderer.invoke('app:getDiagnostics'),
  openLogsFolder: (): Promise<boolean> => ipcRenderer.invoke('app:openLogsFolder'),
  openBugReportEmail: (summary?: string): Promise<{ ok: boolean; ownerEmail: string }> =>
    ipcRenderer.invoke('app:reportBugEmail', summary),
  getUpdateStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke('updater:getStatus'),
  checkForUpdates: (): Promise<UpdateStatus> => ipcRenderer.invoke('updater:check'),
  installUpdate: (): Promise<boolean> => ipcRenderer.invoke('updater:install'),
  onUpdateStatusChange: (callback: (status: UpdateStatus) => void) => {
    const listener = (_: Electron.IpcRendererEvent, status: UpdateStatus) => callback(status);
    ipcRenderer.on('updater:statusChanged', listener);
    return () => ipcRenderer.removeListener('updater:statusChanged', listener);
  },
  quitApp: () => ipcRenderer.send('window:quit'),

  // Performance instrumentation (no-op unless BLIP_PERF_DIR is set in main)
  perfLog: (kind: string, durationMs: number, note: string = '') =>
    ipcRenderer.send('perf:log', kind, durationMs, note)
};

export type ElectronAPI = typeof api;
contextBridge.exposeInMainWorld('electronAPI', api);
