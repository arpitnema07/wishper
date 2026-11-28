export const IPC = {
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsSetApiKey: 'settings:set-api-key',
  settingsClearApiKey: 'settings:clear-api-key',
  settingsChanged: 'settings:changed',

  historyList: 'history:list',
  historyClear: 'history:clear',
  historyChanged: 'history:changed',

  appInfo: 'app:info',
  appOpenAccessibility: 'app:open-accessibility',
  appRequestMic: 'app:request-mic',
  appOpenUserData: 'app:open-user-data',
  appOpenExternal: 'app:open-external',
  appQuit: 'app:quit',
  notice: 'app:notice',

  recordingState: 'recording:state',
  recordingStart: 'recording:start',
  recordingStop: 'recording:stop',
  recordingCancel: 'recording:cancel',

  recorderStart: 'recorder:start',
  recorderStop: 'recorder:stop',
  recorderStarted: 'recorder:started',
  recorderAudio: 'recorder:audio',
  recorderError: 'recorder:error',
  recorderReady: 'recorder:ready',

  overlayState: 'overlay:state',
  overlayStop: 'overlay:stop'
} as const
