import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../ipc/channels';

const api = {
  // Pet
  getPetState: () => ipcRenderer.invoke(IPC_CHANNELS.PET_GET_STATE),
  updatePetProfile: (partial: any) => ipcRenderer.invoke(IPC_CHANNELS.PET_UPDATE_PROFILE, partial),
  onPetStateChange: (callback: (data: any) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on(IPC_CHANNELS.PET_STATE_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.PET_STATE_CHANGED, listener);
  },
  showPetContextMenu: () => ipcRenderer.send(IPC_CHANNELS.PET_SHOW_CONTEXT_MENU),

  // Capture
  getCaptureStatus: () => ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_GET_STATUS),
  setCapturePaused: (paused: boolean) => ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_SET_PAUSED, paused),
  onSegmentUpdate: (callback: (segment: any) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on(IPC_CHANNELS.CAPTURE_SEGMENT_UPDATED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.CAPTURE_SEGMENT_UPDATED, listener);
  },

  // Goals
  getTodayGoals: () => ipcRenderer.invoke(IPC_CHANNELS.GOALS_GET_TODAY),
  addGoal: (text: string, categories: string[], apps: string[] = []) =>
    ipcRenderer.invoke(IPC_CHANNELS.GOALS_ADD, text, categories, apps),
  toggleGoalDone: (id: number) => ipcRenderer.invoke(IPC_CHANNELS.GOALS_TOGGLE_DONE, id),
  deleteGoal: (id: number) => ipcRenderer.invoke(IPC_CHANNELS.GOALS_DELETE, id),
  startFocusSession: (minutes: number, text?: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.GOALS_START_FOCUS, minutes, text),
  stopFocusSession: () => ipcRenderer.invoke(IPC_CHANNELS.GOALS_STOP_FOCUS),
  getFocusSession: () => ipcRenderer.invoke(IPC_CHANNELS.GOALS_GET_FOCUS_SESSION),

  // Summary & Timeline
  getDailySummary: (date?: string) => ipcRenderer.invoke(IPC_CHANNELS.SUMMARY_GET_DAILY, date),
  generateDailySummary: (date?: string) => ipcRenderer.invoke(IPC_CHANNELS.SUMMARY_GENERATE_DAILY, date),
  getWeeklyReview: () => ipcRenderer.invoke(IPC_CHANNELS.SUMMARY_GET_WEEKLY),
  getTodayTimeline: () => ipcRenderer.invoke(IPC_CHANNELS.TIMELINE_GET_TODAY),

  // Settings & Privacy
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
  saveSettings: (partial: any) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SAVE, partial),
  hasApiKey: (provider: string) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_HAS_KEY, provider),
  setApiKey: (provider: string, key: string) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SET_KEY, provider, key),
  testApiKey: (provider: string, key: string) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_TEST_KEY, provider, key),
  getDailyUsage: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_DAILY_USAGE),
  openRulesFile: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_OPEN_RULES),
  reloadRulesFile: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_RELOAD_RULES),
  getLastPayload: () => ipcRenderer.invoke(IPC_CHANNELS.PRIVACY_GET_LAST_PAYLOAD),
  wipeAllData: () => ipcRenderer.invoke(IPC_CHANNELS.DB_WIPE_ALL_DATA),

  // Navigation / Window Controls
  openExternal: (url: string) => ipcRenderer.send(IPC_CHANNELS.SHELL_OPEN_EXTERNAL, url),
  openDashboard: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_OPEN_DASHBOARD),
  openSettings: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_OPEN_SETTINGS),
  setIgnoreMouseEvents: (ignore: boolean, forward: boolean = true) =>
    ipcRenderer.send(IPC_CHANNELS.WINDOW_SET_IGNORE_MOUSE, ignore, forward),
  onNavigate: (callback: (route: string) => void) => {
    const listener = (_: any, route: string) => callback(route);
    ipcRenderer.on('route:navigate', listener);
    return () => ipcRenderer.removeListener('route:navigate', listener);
  },
  quitApp: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_QUIT)
};

export type ElectronAPI = typeof api;
contextBridge.exposeInMainWorld('electronAPI', api);
