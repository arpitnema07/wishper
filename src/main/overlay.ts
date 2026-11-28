import { BrowserWindow, screen } from 'electron'
import path from 'node:path'
import type { OverlayState } from '../shared/api'
import { IPC } from '../shared/ipc'
import { loadPage } from './paths'

const WIDTH = 300
const HEIGHT = 76

/**
 * A small always-on-top pill that shows recording state without ever taking
 * focus away from the application the user is dictating into.
 */
export class Overlay {
  private win: BrowserWindow | null = null
  private loaded: Promise<void> | null = null
  private pending: OverlayState | null = null
  private hideTimer: NodeJS.Timeout | null = null

  private ensureWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win

    const win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    })

    win.setAlwaysOnTop(true, 'screen-saver')
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    win.setIgnoreMouseEvents(false)

    this.loaded = new Promise<void>((resolve) => {
      win.webContents.once('did-finish-load', () => {
        if (this.pending) win.webContents.send(IPC.overlayState, this.pending)
        resolve()
      })
    })

    win.on('closed', () => {
      this.win = null
      this.loaded = null
    })

    loadPage(win, 'overlay.html')
    this.win = win
    return win
  }

  private position(win: BrowserWindow): void {
    const cursor = screen.getCursorScreenPoint()
    const display = screen.getDisplayNearestPoint(cursor)
    const { x, y, width, height } = display.workArea
    win.setBounds({
      x: Math.round(x + width / 2 - WIDTH / 2),
      y: Math.round(y + height - HEIGHT - 56),
      width: WIDTH,
      height: HEIGHT
    })
  }

  show(phase: OverlayState['phase'], startedAt: number, shortcut: string): void {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer)
      this.hideTimer = null
    }
    const win = this.ensureWindow()
    const state: OverlayState = { visible: true, phase, startedAt, shortcut }
    this.pending = state
    this.position(win)
    if (!win.isVisible()) win.showInactive()
    win.webContents.send(IPC.overlayState, state)
  }

  hide(delayMs = 0): void {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer)
      this.hideTimer = null
    }
    const state: OverlayState = {
      visible: false,
      phase: 'done',
      startedAt: 0,
      shortcut: ''
    }
    this.pending = null

    const finish = (): void => {
      if (this.win && !this.win.isDestroyed()) {
        this.win.webContents.send(IPC.overlayState, state)
        this.win.hide()
      }
    }

    if (delayMs > 0) this.hideTimer = setTimeout(finish, delayMs)
    else finish()
  }
}
