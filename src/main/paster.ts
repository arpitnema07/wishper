import { clipboard, systemPreferences, type NativeImage } from 'electron'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { PasteSettings } from '../shared/types'

const run = promisify(execFile)
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

interface ClipboardSnapshot {
  text: string
  html: string
  rtf: string
  image: NativeImage | null
}

function snapshotClipboard(): ClipboardSnapshot {
  const image = clipboard.readImage()
  return {
    text: clipboard.readText(),
    html: clipboard.readHTML(),
    rtf: clipboard.readRTF(),
    image: image.isEmpty() ? null : image
  }
}

function restoreClipboard(snapshot: ClipboardSnapshot, expectedText: string): void {
  // Only restore when the clipboard still holds what we put there, so a copy
  // the user made in the meantime is never clobbered.
  if (clipboard.readText() !== expectedText) return
  if (!snapshot.text && !snapshot.html && !snapshot.rtf && !snapshot.image) {
    clipboard.clear()
    return
  }
  clipboard.write({
    text: snapshot.text,
    html: snapshot.html,
    rtf: snapshot.rtf,
    image: snapshot.image ?? undefined
  })
}

export function accessibilityTrusted(): boolean {
  if (process.platform !== 'darwin') return true
  try {
    return systemPreferences.isTrustedAccessibilityClient(false)
  } catch {
    return true
  }
}

async function sendPasteKeystroke(): Promise<void> {
  if (process.platform === 'darwin') {
    await run(
      '/usr/bin/osascript',
      ['-e', 'tell application "System Events" to keystroke "v" using command down'],
      { timeout: 6000 }
    )
    return
  }

  if (process.platform === 'win32') {
    const primary = [
      '$w = New-Object -ComObject WScript.Shell;',
      'Start-Sleep -Milliseconds 20;',
      "$w.SendKeys('^v')"
    ].join(' ')

    try {
      await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', primary], {
        timeout: 15000,
        windowsHide: true
      })
      return
    } catch {
      const fallback = [
        'Add-Type -AssemblyName System.Windows.Forms;',
        'Start-Sleep -Milliseconds 20;',
        '[System.Windows.Forms.SendKeys]::SendWait("^v")'
      ].join(' ')
      await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', fallback], {
        timeout: 15000,
        windowsHide: true
      })
    }
    return
  }

  throw new Error('automatic paste is only available on macOS and Windows')
}

export interface PasteResult {
  pasted: boolean
  error?: string
}

/**
 * Puts the text on the clipboard, sends the platform paste keystroke into
 * whatever window currently has focus, then restores the old clipboard.
 */
export async function insertText(text: string, settings: PasteSettings): Promise<PasteResult> {
  const value = text.replace(/\r\n/g, '\n')
  if (!value.trim()) return { pasted: false, error: 'nothing to insert' }

  const snapshot = settings.restoreClipboard ? snapshotClipboard() : null
  clipboard.writeText(value)

  if (settings.delayMs > 0) await sleep(settings.delayMs)

  let result: PasteResult = { pasted: true }
  try {
    await sendPasteKeystroke()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    result = {
      pasted: false,
      error: process.platform === 'darwin' ? 'accessibility permission is required' : message
    }
  }

  if (snapshot) {
    // Give the target application time to read the clipboard before restoring.
    setTimeout(() => restoreClipboard(snapshot, value), 900)
  }

  return result
}
