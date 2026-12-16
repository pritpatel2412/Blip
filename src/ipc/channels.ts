export const IPC_CHANNELS = {
  PET_GET_STATE: 'pet:getState',
  PET_UPDATE_PROFILE: 'pet:updateProfile',
  PET_STATE_CHANGED: 'pet:stateChanged',
  PET_SHOW_CONTEXT_MENU: 'pet:showContextMenu',
  PET_INTERACT: 'pet:interact',
  OVERLAY_MOVE_BY: 'overlay:moveBy',
  OVERLAY_END_DRAG: 'overlay:endDrag',
  OVERLAY_HOP_NEXT: 'overlay:hopNext',

  CAPTURE_GET_STATUS: 'capture:getStatus',
  CAPTURE_SET_PAUSED: 'capture:setPaused',
  CAPTURE_SEGMENT_UPDATED: 'capture:segmentUpdated',

  GOALS_GET_TODAY: 'goals:getToday',
  GOALS_ADD: 'goals:add',
  GOALS_TOGGLE_DONE: 'goals:toggleDone',
  GOALS_DELETE: 'goals:delete',
  GOALS_START_FOCUS: 'goals:startFocus',
  GOALS_STOP_FOCUS: 'goals:stopFocus',
  GOALS_GET_FOCUS_SESSION: 'goals:getFocusSession',

  SUMMARY_GET_DAILY: 'summary:getDaily',
  SUMMARY_GENERATE_DAILY: 'summary:generateDaily',
  SUMMARY_OPENUI_GENERATE: 'summary:openuiGenerate',
  SUMMARY_OPENUI_CANCEL: 'summary:openuiCancel',
  SUMMARY_OPENUI_CHUNK: 'summary:openuiChunk',
  SUMMARY_OPENUI_SHARE_CARD: 'summary:openuiShareCard',
  SUMMARY_SET_TOMORROW_FIRST_STEP: 'summary:setTomorrowFirstStep',
  SUMMARY_GET_WEEKLY: 'summary:getWeekly',

  DEMO_GET_STATUS: 'demo:getStatus',
  DEMO_SET_ENABLED: 'demo:setEnabled',
  DEMO_CHANGED: 'demo:changed',

  TIMELINE_GET_TODAY: 'timeline:getToday',
  TIMELINE_GET_REPLAY: 'timeline:getReplay',

  SETTINGS_GET: 'settings:get',
  SETTINGS_SAVE: 'settings:save',
  SETTINGS_TEST_KEY: 'settings:testKey',
  SETTINGS_HAS_KEY: 'settings:hasKey',
  SETTINGS_SET_KEY: 'settings:setKey',
  SETTINGS_GET_DAILY_USAGE: 'settings:getDailyUsage',
  SETTINGS_OPEN_RULES: 'settings:openRules',
  SETTINGS_RELOAD_RULES: 'settings:reloadRules',

  PRIVACY_GET_LAST_PAYLOAD: 'privacy:getLastPayload',
  DB_WIPE_ALL_DATA: 'db:wipeAllData',

  SHELL_OPEN_EXTERNAL: 'shell:openExternal',
  WINDOW_OPEN_DASHBOARD: 'window:openDashboard',
  WINDOW_OPEN_SETTINGS: 'window:openSettings',
  WINDOW_SET_IGNORE_MOUSE: 'window:setIgnoreMouse',
  WINDOW_QUIT: 'window:quit',
  APP_GET_INFO: 'app:getInfo',

  UPDATER_GET_STATUS: 'updater:getStatus',
  UPDATER_CHECK: 'updater:check',
  UPDATER_INSTALL: 'updater:install',
  UPDATER_STATUS_CHANGED: 'updater:statusChanged',

  ACTIVITY_YEAR_GRAPH: 'activity:yearGraph',

  LEARN_GET_SETTINGS: 'learn:getSettings',
  LEARN_SAVE_SETTINGS: 'learn:saveSettings',
  LEARN_SETTINGS_CHANGED: 'learn:settingsChanged',
  LEARN_GET_RULES: 'learn:getRules',
  LEARN_APPLY_CORRECTION: 'learn:applyCorrection',
  LEARN_UNDO_CORRECTION: 'learn:undoCorrection',
  LEARN_UPDATE_RULE: 'learn:updateRule',
  LEARN_DELETE_RULE: 'learn:deleteRule',
  LEARN_RECORD_FEEDBACK: 'learn:recordFeedback',
  LEARN_SNOOZE_TEACH_ME: 'learn:snoozeTeachMe',

  PERF_LOG: 'perf:log'
};
