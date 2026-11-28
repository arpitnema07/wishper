import {
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  app,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  session,
  shell,
  systemPreferences
} from 'electron'
import path from 'node:path'
import { IPC } from '../shared/ipc'
import type { AppInfo, AppSettings, RecordingState, SettingsPayload } from '../shared/types'
import { Dictation } from './dictation'
import { Overlay } from './overlay'
import { Recorder } from './recorder-window'
import { clearHistory, flushHistory, initHistory, listHistory } from './history'
import {
  clearApiKey,
  getApiKey,
  getSettings,
  initSettings,
  setApiKey,
  updateSettings
} from './settings'
import { loadPage, resourcesPath } from './paths'

const SMOKE = process.env['WISHPER_SMOKE'] === '1'

app.setName('Wishper')
if (process.platform === 'win32') app.setAppUserModelId('com.wishper.app')

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let shortcutActive = false
let shortcutError: string | undefined
let registeredShortcut = ''
let overlay: Overlay
let dictation: Dictation

function prettyShortcut(accelerator: string): string {
  const mac = process.platform === 'darwin'
  return accelerator
    .replace(/CommandOrControl|Command|Cmd/g, mac ? '⌘' : 'Ctrl')
    .replace(/Control|Ctrl/g, mac ? '⌃' : 'Ctrl')
    .replace(/Shift/g, mac ? '⇧' : 'Shift')
    .replace(/Alt|Option/g, mac ? '⌥' : 'Alt')
    .replace(/\+/g, mac ? ' ' : '+')
}

function settingsPayload(): SettingsPayload {
  return {
    ...getSettings(),
    hasApiKey: getApiKey().length > 0,
    shortcutActive,
    shortcutError
  }
}

function microphoneStatus(): string {
  try {
    return systemPreferences.getMediaAccessStatus('microphone')
  } catch {
    return 'unknown'
  }
}

function appInfo(): AppInfo {
  return {
    version: app.getVersion(),
    electron: process.versions.electron,
    platform: process.platform,
    userDataPath: app.getPath('userData'),
    accessibilityTrusted:
      process.platform === 'darwin' ? systemPreferences.isTrustedAccessibilityClient(false) : true,
    microphoneStatus: microphoneStatus()
  }
}

function broadcastSettings(): void {
  const payload = settingsPayload()
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.settingsChanged, payload)
  }
  refreshTray()
}

function broadcastState(state: RecordingState): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC.recordingState, state)
  }
  refreshTray()
}

function broadcastHistory(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC.historyChanged, listHistory())
  }
}

function showNotice(message: string): void {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.webContents.send(IPC.notice, message)
    return
  }
  if (Notification.isSupported()) {
    new Notification({ title: 'Wishper', body: message, silent: true }).show()
  }
}

function createMainWindow(): BrowserWindow {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow

  const win = new BrowserWindow({
    width: 980,
    height: 740,
    minWidth: 780,
    minHeight: 560,
    show: false,
    title: 'Wishper',
    backgroundColor: '#0a0b0d',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 18, y: 22 } : undefined,
    autoHideMenuBar: process.platform !== 'darwin',
    icon: process.platform === 'darwin' ? undefined : path.join(resourcesPath(), 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.on('ready-to-show', () => {
    if (!SMOKE) win.show()
  })

  win.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    win.hide()
  })

  win.on('closed', () => {
    mainWindow = null
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (SMOKE) {
    win.webContents.on('console-message', (details) => {
      const { level, message } = details as unknown as { level: string; message: string }
      console.log(`[renderer:${level}] ${message}`)
    })
    win.webContents.on('did-fail-load', (_event, code, description) => {
      console.log(`SMOKE_LOAD_FAIL ${code} ${description}`)
    })
  }

  loadPage(win, 'index.html')
  mainWindow = win
  return win
}

function showMainWindow(): void {
  const win = createMainWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function configurePermissions(): void {
  const allowed = new Set(['media', 'audioCapture', 'microphone'])
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowed.has(permission))
  })
  session.defaultSession.setPermissionCheckHandler((_wc, permission) =>
    allowed.has(permission)
  )
}

function configureContentSecurityPolicy(): void {
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "media-src 'self' blob:",
    "connect-src 'self' ws://localhost:* http://localhost:*",
    "object-src 'none'",
    "frame-src 'none'"
  ].join('; ')

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [policy]
      }
    })
  })
}

function registerShortcut(): void {
  const accelerator = getSettings().shortcut
  if (accelerator === registeredShortcut && shortcutActive) return

  globalShortcut.unregisterAll()
  shortcutActive = false
  shortcutError = undefined
  registeredShortcut = accelerator

  try {
    const registered = globalShortcut.register(accelerator, () => {
      void dictation.toggle()
    })
    shortcutActive = registered
    if (!registered) {
      shortcutError = `${accelerator} is already taken by another app. Choose another combination.`
    }
  } catch {
    shortcutError = `"${accelerator}" is not a valid shortcut combination.`
  }
}

function applySystemSettings(): void {
  try {
    // Only touch the login item when it actually differs: rewriting it needs
    // privileges the app does not have while running from node_modules.
    if (app.getLoginItemSettings().openAtLogin !== getSettings().launchAtLogin) {
      app.setLoginItemSettings({ openAtLogin: getSettings().launchAtLogin })
    }
  } catch {
    // Not supported on every platform/session; ignore.
  }
}

function trayImage(): Electron.NativeImage {
  const file = process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png'
  const image = nativeImage.createFromPath(path.join(resourcesPath(), file))
  if (process.platform === 'darwin') image.setTemplateImage(true)
  return image
}

function refreshTray(): void {
  if (!tray) return
  const state = dictation ? dictation.getState() : 'idle'
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Wishper', click: () => showMainWindow() },
      { type: 'separator' },
      {
        label: state === 'recording' ? 'Stop recording' : 'Start recording',
        enabled: state !== 'processing',
        click: () => {
          void dictation.toggle()
        }
      },
      { type: 'separator' },
      { label: `Shortcut: ${prettyShortcut(getSettings().shortcut)}`, enabled: false },
      { type: 'separator' },
      {
        label: 'Quit Wishper',
        click: () => {
          quitting = true
          app.quit()
        }
      }
    ])
  )
}

function createTray(): void {
  tray = new Tray(trayImage())
  tray.setToolTip('Wishper — Groq dictation')
  tray.on('click', () => showMainWindow())
  refreshTray()
}

function buildMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin'
      ? [{ role: 'appMenu' as const }]
      : [{ label: 'File', submenu: [{ role: 'quit' as const }] }]),
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' }
      ]
    },
    { role: 'windowMenu' }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function registerIpc(): void {
  ipcMain.handle(IPC.settingsGet, () => settingsPayload())

  ipcMain.handle(IPC.settingsUpdate, async (_event, patch: Partial<AppSettings>) => {
    await updateSettings(patch ?? {})
    registerShortcut()
    applySystemSettings()
    broadcastSettings()
    return settingsPayload()
  })

  ipcMain.handle(IPC.settingsSetApiKey, async (_event, key: string) => {
    await setApiKey(typeof key === 'string' ? key : '')
    broadcastSettings()
    return settingsPayload()
  })

  ipcMain.handle(IPC.settingsClearApiKey, async () => {
    await clearApiKey()
    broadcastSettings()
    return settingsPayload()
  })

  ipcMain.handle(IPC.historyList, () => listHistory())
  ipcMain.handle(IPC.historyClear, async () => {
    const entries = await clearHistory()
    broadcastHistory()
    return entries
  })

  ipcMain.handle(IPC.appInfo, () => appInfo())
  ipcMain.handle(IPC.appOpenAccessibility, async () => {
    if (process.platform !== 'darwin') return
    await shell.openExternal(
      'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility'
    )
  })
  ipcMain.handle(IPC.appRequestMic, async () => {
    if (process.platform === 'darwin') {
      try {
        await systemPreferences.askForMediaAccess('microphone')
      } catch {
        // The system may refuse to prompt; the status call still reports it.
      }
    }
    return microphoneStatus()
  })
  ipcMain.handle(IPC.appOpenUserData, async () => {
    await shell.openPath(app.getPath('userData'))
  })
  ipcMain.handle(IPC.appOpenExternal, async (_event, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//.test(url)) await shell.openExternal(url)
  })

  ipcMain.on(IPC.appQuit, () => {
    quitting = true
    app.quit()
  })

  ipcMain.handle(IPC.recordingStart, () => dictation.start())
  ipcMain.handle(IPC.recordingStop, () => dictation.stop())
  ipcMain.handle(IPC.recordingCancel, () => dictation.cancel())
  ipcMain.on(IPC.overlayStop, () => {
    void dictation.stop()
  })
}

async function bootstrap(): Promise<void> {
  nativeTheme.themeSource = 'dark'

  await initSettings()
  await initHistory()

  configurePermissions()
  configureContentSecurityPolicy()
  buildMenu()

  overlay = new Overlay()
  const recorder = new Recorder()
  dictation = new Dictation(recorder, overlay)

  dictation.onStateChange = (state) => broadcastState(state)
  dictation.onLog = () => broadcastHistory()
  dictation.onNotice = (message) => showNotice(message)

  registerIpc()
  createMainWindow()
  applySystemSettings()
  registerShortcut()
  if (!SMOKE) createTray()

  void recorder
    .warmup()
    .then((ready) => {
      if (SMOKE) console.log(`SMOKE_RECORDER ready=${ready}`)
    })
    .catch((error: unknown) => {
      console.error('Recorder warmup failed:', error)
    })

  if (SMOKE) {
    const win = mainWindow
    if (win) {
      setTimeout(() => {
        const probe = `(async () => {
          const tabs = Array.from(document.querySelectorAll('.tab'))
          const settingsTab = tabs.find((node) => (node.textContent || '').includes('Settings'))
          settingsTab && settingsTab.dispatchEvent(new MouseEvent('click', { bubbles: true }))
          await new Promise((resolve) => setTimeout(resolve, 400))
          return JSON.stringify({
            heading: (document.querySelector('.brand-text h1') || {}).textContent || null,
            tabs: tabs.map((node) => (node.textContent || '').trim()),
            shortcut: (document.querySelector('kbd') || {}).textContent || null,
            cards: document.querySelectorAll('.card').length,
            rows: document.querySelectorAll('.row').length
          })
        })()`
        void win.webContents
          .executeJavaScript(probe)
          .then((result: unknown) => console.log('SMOKE_DOM', result))
          .catch((error: unknown) => console.log('SMOKE_DOM_ERROR', String(error)))
      }, 1600)
    }

    setTimeout(() => {
      const login = app.getLoginItemSettings()
      console.log(
        `SMOKE_LOGIN openAtLogin=${login.openAtLogin} exec=${process.execPath}`
      )
      console.log(`SMOKE_OK shortcut=${shortcutActive} error=${shortcutError ?? 'none'}`)
      quitting = true
      app.quit()
    }, 4200)
  }
}

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => showMainWindow())

  app.on('activate', () => showMainWindow())

  // Dictation lives in the tray/menu bar: closing the window keeps the app alive.
  app.on('window-all-closed', () => undefined)

  app.on('before-quit', () => {
    quitting = true
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    void flushHistory()
  })

  void app
    .whenReady()
    .then(bootstrap)
    .catch((error: unknown) => {
      console.error('Failed to start Wishper:', error)
      app.quit()
    })
}
