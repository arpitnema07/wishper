import path from 'node:path'
import type { BrowserWindow } from 'electron'

export const RENDERER_URL = process.env['ELECTRON_RENDERER_URL']

/** Loads one of the renderer HTML entries (index.html, recorder.html, overlay.html). */
export function loadPage(win: BrowserWindow, page: string): void {
  if (RENDERER_URL) {
    void win.loadURL(`${RENDERER_URL}/${page}`)
    return
  }
  void win.loadFile(path.join(__dirname, '../renderer', page))
}

/** resources/ next to the bundled main process, in dev and inside the asar. */
export function resourcesPath(): string {
  return path.join(__dirname, '../../resources')
}
