export type RecordingState = 'idle' | 'recording' | 'processing'

export type LogKind = 'transcription' | 'cleanup'

export interface LogEntry {
  id: string
  sessionId: string
  createdAt: number
  kind: LogKind
  model: string
  status: 'success' | 'error'
  durationMs: number
  /** Audio length in seconds, as reported by Groq. */
  audioSeconds?: number
  /** Raw transcript for cleanup calls, final transcript for transcription calls. */
  input?: string
  output?: string
  error?: string
  request: Record<string, unknown>
  response?: Record<string, unknown>
}

export interface CleanupSettings {
  enabled: boolean
  model: string
  prompt: string
  /** 0 - 2 */
  temperature: number
}

export interface PasteSettings {
  restoreClipboard: boolean
  /** Delay in ms between writing the clipboard and sending the paste keystroke. */
  delayMs: number
}

export interface AppSettings {
  /** Electron accelerator, e.g. "CommandOrControl+Shift+Space". */
  shortcut: string
  transcribeModel: string
  /** ISO-639-1 code, or "" for auto detection. */
  language: string
  /** Recording is stopped automatically after this many seconds. 0 disables. */
  autoStopSeconds: number
  cleanup: CleanupSettings
  paste: PasteSettings
  launchAtLogin: boolean
  sounds: boolean
  showOverlay: boolean
}

export interface SettingsPayload extends AppSettings {
  hasApiKey: boolean
  shortcutActive: boolean
  shortcutError?: string
}

export interface AppInfo {
  version: string
  electron: string
  platform: string
  userDataPath: string
  accessibilityTrusted: boolean
  microphoneStatus: string
}

export interface AudioPayload {
  buffer: ArrayBuffer
  mimeType: string
  extension: string
  durationMs: number
}

export const TRANSCRIBE_MODELS = [
  'whisper-large-v3-turbo',
  'whisper-large-v3',
  'distil-whisper-large-v3-en'
] as const

export const CLEANUP_MODELS = [
  'llama-3.1-8b-instant',
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-20b',
  'openai/gpt-oss-120b',
  'qwen/qwen3-32b',
  'moonshotai/kimi-k2-instruct-0905'
] as const

export const LANGUAGES: { label: string; value: string }[] = [
  { label: 'Auto detect', value: '' },
  { label: 'English', value: 'en' },
  { label: 'Hindi', value: 'hi' },
  { label: 'Spanish', value: 'es' },
  { label: 'French', value: 'fr' },
  { label: 'German', value: 'de' },
  { label: 'Italian', value: 'it' },
  { label: 'Portuguese', value: 'pt' },
  { label: 'Dutch', value: 'nl' },
  { label: 'Japanese', value: 'ja' },
  { label: 'Korean', value: 'ko' },
  { label: 'Chinese', value: 'zh' },
  { label: 'Russian', value: 'ru' },
  { label: 'Arabic', value: 'ar' },
  { label: 'Turkish', value: 'tr' },
  { label: 'Polish', value: 'pl' },
  { label: 'Indonesian', value: 'id' },
  { label: 'Vietnamese', value: 'vi' }
]

export const DEFAULT_CLEANUP_PROMPT = [
  'You clean up raw speech-to-text output.',
  '',
  'Rules:',
  "- Keep the speaker's meaning, wording and language.",
  '- Fix punctuation, capitalisation and obvious mis-hearings.',
  '- Remove filler words (um, uh, like) and false starts.',
  '- Do not add new content, commentary, quotes or markdown.',
  '- Preserve technical terms, names, code and numbers exactly.',
  '- Reply with the cleaned text only.'
].join('\n')

export const DEFAULT_SETTINGS: AppSettings = {
  shortcut: 'CommandOrControl+Shift+Space',
  transcribeModel: 'whisper-large-v3-turbo',
  language: '',
  autoStopSeconds: 120,
  cleanup: {
    enabled: false,
    model: 'llama-3.1-8b-instant',
    prompt: DEFAULT_CLEANUP_PROMPT,
    temperature: 0.2
  },
  paste: {
    restoreClipboard: true,
    delayMs: 80
  },
  launchAtLogin: false,
  sounds: true,
  showOverlay: true
}
