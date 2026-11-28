import { app } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { LogEntry } from '../shared/types'

const MAX_ENTRIES = 400

let entries: LogEntry[] = []
let writeTimer: NodeJS.Timeout | null = null

const historyFile = (): string => path.join(app.getPath('userData'), 'history.json')

export async function initHistory(): Promise<void> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(historyFile(), 'utf8'))
    if (Array.isArray(parsed)) {
      entries = parsed.filter((entry): entry is LogEntry => Boolean(entry && typeof entry === 'object'))
      entries = entries.slice(0, MAX_ENTRIES)
    }
  } catch {
    entries = []
  }
}

export function listHistory(): LogEntry[] {
  return entries
}

export function addHistoryEntry(entry: LogEntry): void {
  entries = [entry, ...entries].slice(0, MAX_ENTRIES)
  if (writeTimer) clearTimeout(writeTimer)
  writeTimer = setTimeout(() => {
    writeTimer = null
    void flushHistory()
  }, 200)
}

export async function flushHistory(): Promise<void> {
  if (writeTimer) {
    clearTimeout(writeTimer)
    writeTimer = null
  }
  const target = historyFile()
  try {
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, JSON.stringify(entries, null, 2), 'utf8')
  } catch {
    // Logging must never take the app down.
  }
}

export async function clearHistory(): Promise<LogEntry[]> {
  entries = []
  await flushHistory()
  return entries
}
