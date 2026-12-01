import { contextBridge, ipcRenderer } from 'electron';

// Keep channel literals inline so preload works reliably regardless of Electron sandbox mode
const api = {
  // Pet
  getPetState: () => ipcRenderer.invoke('pet:getState'),
  updatePetProfile: (partial: any) => ipcRenderer.invoke('pet:updateProfile', partial),
  onPetStateChange: (callback: (data: any) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on('pet:stateChanged', listener);
    return () => ipcRenderer.removeListener('pet:stateChanged', listener);
  },
  showPetContextMenu: () => ipcRenderer.send('pet:showContextMenu'),
  interactWithPet: (tapCount: number) => ipcRenderer.invoke('pet:interact', tapCount),
  moveOverlayBy: (dx: number, dy: number) => ipcRenderer.send('overlay:moveBy', dx, dy),
  endOverlayDrag: () => ipcRenderer.send('overlay:endDrag'),
  hopOverlayNext: () => ipcRenderer.send('overlay:hopNext'),

  // Capture
  getCaptureStatus: () => ipcRenderer.invoke('capture:getStatus'),
  setCapturePaused: (paused: boolean) => ipcRenderer.invoke('capture:setPaused', paused),
  onSegmentUpdate: (callback: (segment: any) => void) => {
    const listener = (_: any, data: any) => callback(data);
    ipcRenderer.on('capture:segmentUpdated', listener);
    return () => ipcRenderer.removeListener('capture:segmentUpdated', listener);
  },

  // Goals
  getTodayGoals: () => ipcRenderer.invoke('goals:getToday'),
  addGoal: (text: string, categories: string[], apps: string[] = []) =>
    ipcRenderer.invoke('goals:add', text, categories, apps),
  toggleGoalDone: (id: number) => ipcRenderer.invoke('goals:toggleDone', id),
  deleteGoal: (id: number) => ipcRenderer.invoke('goals:delete', id),
  startFocusSession: (minutes: number, text?: string) =>
    ipcRenderer.invoke('goals:startFocus', minutes, text),
  stopFocusSession: () => ipcRenderer.invoke('goals:stopFocus'),
  getFocusSession: () => ipcRenderer.invoke('goals:getFocusSession'),

  // Summary & Timeline
  getDailySummary: (date?: string) => ipcRenderer.invoke('summary:getDaily', date),
  generateDailySummary: (date?: string) => ipcRenderer.invoke('summary:generateDaily', date),
  getWeeklyReview: () => ipcRenderer.invoke('summary:getWeekly'),
  getTodayTimeline: () => ipcRenderer.invoke('timeline:getToday'),

  // Settings & Privacy
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial: any) => ipcRenderer.invoke('settings:save', partial),
  hasApiKey: (provider: string) => ipcRenderer.invoke('settings:hasKey', provider),
  setApiKey: (provider: string, key: string) => ipcRenderer.invoke('settings:setKey', provider, key),
  testApiKey: (provider: string, key: string) => ipcRenderer.invoke('settings:testKey', provider, key),
  getDailyUsage: () => ipcRenderer.invoke('settings:getDailyUsage'),
  openRulesFile: () => ipcRenderer.invoke('settings:openRules'),
  reloadRulesFile: () => ipcRenderer.invoke('settings:reloadRules'),
  getLastPayload: () => ipcRenderer.invoke('privacy:getLastPayload'),
  wipeAllData: () => ipcRenderer.invoke('db:wipeAllData'),

  // Navigation / Window Controls
  openExternal: (url: string) => ipcRenderer.send('shell:openExternal', url),
  openDashboard: () => ipcRenderer.send('window:openDashboard'),
  openSettings: () => ipcRenderer.send('window:openSettings'),
  setIgnoreMouseEvents: (ignore: boolean, forward: boolean = true) =>
    ipcRenderer.send('window:setIgnoreMouse', ignore, forward),
  onNavigate: (callback: (route: string) => void) => {
    const listener = (_: any, route: string) => callback(route);
    ipcRenderer.on('route:navigate', listener);
    return () => ipcRenderer.removeListener('route:navigate', listener);
  },
  quitApp: () => ipcRenderer.send('window:quit')
};

export type ElectronAPI = typeof api;
contextBridge.exposeInMainWorld('electronAPI', api);
