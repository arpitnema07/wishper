import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { WishperApi } from '../shared/api'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_event: unknown, payload: T): void => cb(payload)
  ipcRenderer.on(channel, handler as never)
  return () => {
    ipcRenderer.removeListener(channel, handler as never)
  }
}

const api: WishperApi = {
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    update: (patch) => ipcRenderer.invoke(IPC.settingsUpdate, patch),
    setApiKey: (key) => ipcRenderer.invoke(IPC.settingsSetApiKey, key),
    clearApiKey: () => ipcRenderer.invoke(IPC.settingsClearApiKey),
    onChanged: (cb) => subscribe(IPC.settingsChanged, cb)
  },
  history: {
    list: () => ipcRenderer.invoke(IPC.historyList),
    clear: () => ipcRenderer.invoke(IPC.historyClear),
    onChanged: (cb) => subscribe(IPC.historyChanged, cb)
  },
  app: {
    info: () => ipcRenderer.invoke(IPC.appInfo),
    openAccessibilitySettings: () => ipcRenderer.invoke(IPC.appOpenAccessibility),
    requestMicrophone: () => ipcRenderer.invoke(IPC.appRequestMic),
    openUserData: () => ipcRenderer.invoke(IPC.appOpenUserData),
    openExternal: (url) => ipcRenderer.invoke(IPC.appOpenExternal, url),
    quit: () => ipcRenderer.send(IPC.appQuit),
    onNotice: (cb) => subscribe(IPC.notice, cb)
  },
  recording: {
    start: () => ipcRenderer.invoke(IPC.recordingStart),
    stop: () => ipcRenderer.invoke(IPC.recordingStop),
    cancel: () => ipcRenderer.invoke(IPC.recordingCancel),
    onState: (cb) => subscribe(IPC.recordingState, cb)
  },
  recorder: {
    onStart: (cb) => subscribe(IPC.recorderStart, () => cb()),
    onStop: (cb) => subscribe(IPC.recorderStop, () => cb()),
    started: () => ipcRenderer.send(IPC.recorderStarted),
    sendAudio: (payload) => ipcRenderer.send(IPC.recorderAudio, payload),
    sendError: (message) => ipcRenderer.send(IPC.recorderError, message),
    ready: () => ipcRenderer.send(IPC.recorderReady)
  },
  overlay: {
    onState: (cb) => subscribe(IPC.overlayState, cb),
    stop: () => ipcRenderer.send(IPC.overlayStop)
  }
}

contextBridge.exposeInMainWorld('wishper', api)
