import { BrowserWindow, ipcMain } from 'electron'
import path from 'node:path'
import { IPC } from '../shared/ipc'
import type { AudioPayload } from '../shared/types'
import { loadPage } from './paths'

interface Pending<T> {
  resolve: (value: T) => void
  reject: (error: Error) => void
}

/**
 * Owns the hidden window that actually captures the microphone. Keeping the
 * capture in a renderer means we can use MediaRecorder (Opus in WebM), which
 * Groq's transcription endpoint accepts directly.
 */
export class Recorder {
  private win: BrowserWindow | null = null
  private readyPromise: Promise<void> | null = null
  private resolveReady: (() => void) | null = null
  private pendingStart: Pending<void> | null = null
  private pendingAudio: Pending<AudioPayload> | null = null

  constructor() {
    ipcMain.on(IPC.recorderReady, () => {
      this.resolveReady?.()
      this.resolveReady = null
    })

    ipcMain.on(IPC.recorderStarted, () => {
      const pending = this.pendingStart
      this.pendingStart = null
      pending?.resolve()
    })

    ipcMain.on(IPC.recorderAudio, (_event, payload: AudioPayload) => {
      const pending = this.pendingAudio
      this.pendingAudio = null
      pending?.resolve(payload)
    })

    ipcMain.on(IPC.recorderError, (_event, message: string) => {
      const error = new Error(message || 'The recorder reported an error.')
      const start = this.pendingStart
      this.pendingStart = null
      start?.reject(error)
      const audio = this.pendingAudio
      this.pendingAudio = null
      audio?.reject(error)
    })
  }

  private ensureWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win

    const win = new BrowserWindow({
      show: false,
      width: 1,
      height: 1,
      x: -2400,
      y: -2400,
      frame: false,
      skipTaskbar: true,
      focusable: false,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    })

    win.on('closed', () => {
      this.win = null
      this.readyPromise = null
      this.resolveReady = null
      this.pendingStart?.reject(new Error('The recorder window closed.'))
      this.pendingStart = null
      this.pendingAudio?.reject(new Error('The recorder window closed.'))
      this.pendingAudio = null
    })

    loadPage(win, 'recorder.html')

    this.readyPromise = new Promise<void>((resolve) => {
      this.resolveReady = resolve
    })
    this.win = win
    return win
  }

  /** Creates the hidden window early so the first press is instant. */
  async warmup(): Promise<boolean> {
    this.ensureWindow()
    return this.waitForReady()
  }

  /** Resolves true when the page has loaded and its bridge is live. */
  private async waitForReady(): Promise<boolean> {
    if (!this.readyPromise) return true
    return Promise.race([
      this.readyPromise.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 8000))
    ])
  }

  async start(): Promise<void> {
    this.ensureWindow()
    await this.waitForReady()
    const win = this.win
    if (!win || win.isDestroyed()) throw new Error('The recorder window is not available.')

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingStart = null
        reject(new Error('The microphone did not start. Check microphone permissions.'))
      }, 15000)
      this.pendingStart = {
        resolve: () => {
          clearTimeout(timer)
          resolve()
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        }
      }
      win.webContents.send(IPC.recorderStart)
    })
  }

  stop(): Promise<AudioPayload> {
    const win = this.win
    if (!win || win.isDestroyed()) return Promise.reject(new Error('The recorder is not running.'))

    return new Promise<AudioPayload>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingAudio = null
        reject(new Error('The recorder did not return audio.'))
      }, 20000)
      this.pendingAudio = {
        resolve: (payload) => {
          clearTimeout(timer)
          resolve(payload)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        }
      }
      win.webContents.send(IPC.recorderStop)
    })
  }

  /** Stops the microphone and throws the audio away. */
  cancel(): void {
    this.pendingAudio = null
    this.win?.webContents.send(IPC.recorderStop)
  }
}
