import type {
  AppInfo,
  AppSettings,
  AudioPayload,
  LogEntry,
  RecordingState,
  SettingsPayload
} from './types'

export interface OverlayState {
  visible: boolean
  phase: 'recording' | 'processing' | 'done'
  startedAt: number
  shortcut: string
}

/**
 * The single bridge exposed on `window.wishper` in every renderer
 * (main window, hidden recorder window and the overlay).
 */
export interface WishperApi {
  settings: {
    get: () => Promise<SettingsPayload>
    update: (patch: Partial<AppSettings>) => Promise<SettingsPayload>
    setApiKey: (key: string) => Promise<SettingsPayload>
    clearApiKey: () => Promise<SettingsPayload>
    onChanged: (cb: (payload: SettingsPayload) => void) => () => void
  }
  history: {
    list: () => Promise<LogEntry[]>
    clear: () => Promise<LogEntry[]>
    onChanged: (cb: (entries: LogEntry[]) => void) => () => void
  }
  app: {
    info: () => Promise<AppInfo>
    openAccessibilitySettings: () => Promise<void>
    requestMicrophone: () => Promise<string>
    openUserData: () => Promise<void>
    openExternal: (url: string) => Promise<void>
    quit: () => void
    onNotice: (cb: (message: string) => void) => () => void
  }
  recording: {
    start: () => Promise<void>
    stop: () => Promise<void>
    cancel: () => Promise<void>
    onState: (cb: (state: RecordingState) => void) => () => void
  }
  recorder: {
    onStart: (cb: () => void) => () => void
    onStop: (cb: () => void) => () => void
    started: () => void
    sendAudio: (payload: AudioPayload) => void
    sendError: (message: string) => void
    ready: () => void
  }
  overlay: {
    onState: (cb: (state: OverlayState) => void) => () => void
    stop: () => void
  }
}
