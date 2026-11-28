import { app, safeStorage } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/types'

let settings: AppSettings = structuredClone(DEFAULT_SETTINGS)
let apiKey = ''

const settingsFile = (): string => path.join(app.getPath('userData'), 'settings.json')
const secretsFile = (): string => path.join(app.getPath('userData'), 'secrets.json')

function mergeSettings(raw: unknown): AppSettings {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppSettings>
  return {
    ...structuredClone(DEFAULT_SETTINGS),
    ...parsed,
    cleanup: { ...DEFAULT_SETTINGS.cleanup, ...(parsed.cleanup ?? {}) },
    paste: { ...DEFAULT_SETTINGS.paste, ...(parsed.paste ?? {}) }
  }
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
}

function sanitize(next: AppSettings): AppSettings {
  return {
    ...next,
    shortcut: (next.shortcut || DEFAULT_SETTINGS.shortcut).trim(),
    transcribeModel: (next.transcribeModel || DEFAULT_SETTINGS.transcribeModel).trim(),
    language: (next.language ?? '').trim(),
    autoStopSeconds: Math.round(clamp(next.autoStopSeconds, 0, 600, 120)),
    cleanup: {
      ...next.cleanup,
      enabled: Boolean(next.cleanup.enabled),
      model: (next.cleanup.model || DEFAULT_SETTINGS.cleanup.model).trim(),
      prompt: next.cleanup.prompt ?? DEFAULT_SETTINGS.cleanup.prompt,
      temperature: clamp(next.cleanup.temperature, 0, 2, 0.2)
    },
    paste: {
      ...next.paste,
      restoreClipboard: Boolean(next.paste.restoreClipboard),
      delayMs: Math.round(clamp(next.paste.delayMs, 0, 2000, 80))
    }
  }
}

async function readStoredKey(): Promise<string> {
  try {
    const parsed = JSON.parse(await fs.readFile(secretsFile(), 'utf8')) as {
      value?: string
      encrypted?: boolean
    }
    if (!parsed?.value) return ''
    if (parsed.encrypted) {
      if (!safeStorage.isEncryptionAvailable()) return ''
      try {
        return safeStorage.decryptString(Buffer.from(parsed.value, 'base64'))
      } catch {
        return ''
      }
    }
    return parsed.value
  } catch {
    return ''
  }
}

async function writeStoredKey(key: string): Promise<void> {
  const target = secretsFile()
  if (!key) {
    await fs.rm(target, { force: true })
    return
  }
  await fs.mkdir(path.dirname(target), { recursive: true })
  if (safeStorage.isEncryptionAvailable()) {
    await fs.writeFile(
      target,
      JSON.stringify({ encrypted: true, value: safeStorage.encryptString(key).toString('base64') }),
      { encoding: 'utf8', mode: 0o600 }
    )
  } else {
    await fs.writeFile(target, JSON.stringify({ encrypted: false, value: key }), {
      encoding: 'utf8',
      mode: 0o600
    })
  }
}

export async function initSettings(): Promise<void> {
  try {
    settings = mergeSettings(JSON.parse(await fs.readFile(settingsFile(), 'utf8')))
  } catch {
    settings = structuredClone(DEFAULT_SETTINGS)
  }
  apiKey = await readStoredKey()
}

async function persist(): Promise<void> {
  const target = settingsFile()
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.writeFile(target, JSON.stringify(settings, null, 2), 'utf8')
}

export function getSettings(): AppSettings {
  return settings
}

export function getApiKey(): string {
  return apiKey
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  settings = sanitize({
    ...settings,
    ...patch,
    cleanup: { ...settings.cleanup, ...(patch.cleanup ?? {}) },
    paste: { ...settings.paste, ...(patch.paste ?? {}) }
  })
  await persist()
  return settings
}

export async function setApiKey(key: string): Promise<void> {
  apiKey = key.trim()
  await writeStoredKey(apiKey)
}

export async function clearApiKey(): Promise<void> {
  apiKey = ''
  await writeStoredKey('')
}
