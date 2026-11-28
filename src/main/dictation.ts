import { Notification, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { addHistoryEntry } from './history'
import { getApiKey, getSettings } from './settings'
import { GroqError, cleanupText, transcribe } from './groq'
import { insertText } from './paster'
import type { Recorder } from './recorder-window'
import type { Overlay } from './overlay'
import type { AppSettings, AudioPayload, LogEntry, RecordingState } from '../shared/types'

function messageOf(error: unknown): string {
  if (error instanceof GroqError) {
    return error.status ? `${error.message} (HTTP ${error.status})` : error.message
  }
  if (error instanceof Error) return error.message
  return String(error)
}

function normalizeTranscript(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function normalizeCleanup(text: string): string {
  let out = text.trim()
  out = out.replace(/^```[a-zA-Z]*\s*/, '').replace(/```$/, '').trim()
  const quoted = /^(["'“”'])([\s\S]*)\1$/.exec(out)
  if (quoted) out = quoted[2].trim()
  return out
}

export class Dictation {
  private state: RecordingState = 'idle'
  private autoStopTimer: NodeJS.Timeout | null = null
  private busy = false
  private startedAt = 0

  onStateChange: (state: RecordingState) => void = () => {}
  onLog: () => void = () => {}
  onNotice: (message: string) => void = () => {}

  constructor(
    private readonly recorder: Recorder,
    private readonly overlay: Overlay
  ) {}

  getState(): RecordingState {
    return this.state
  }

  private setState(state: RecordingState): void {
    this.state = state
    this.onStateChange(state)
  }

  async toggle(): Promise<void> {
    if (this.state === 'recording') {
      await this.stop()
      return
    }
    if (this.state === 'idle') await this.start()
  }

  async start(): Promise<void> {
    if (this.state !== 'idle' || this.busy) return

    const settings = getSettings()
    if (!getApiKey()) {
      this.onNotice('Add your Groq API key in Settings before dictating.')
      return
    }

    try {
      await this.recorder.start()
    } catch (error) {
      this.setState('idle')
      this.overlay.hide(0)
      this.fail('Microphone unavailable', error)
      return
    }

    this.startedAt = Date.now()
    this.setState('recording')
    if (settings.showOverlay) this.overlay.show('recording', this.startedAt, settings.shortcut)
    if (settings.sounds) shell.beep()

    if (settings.autoStopSeconds > 0) {
      this.autoStopTimer = setTimeout(() => {
        void this.stop()
      }, settings.autoStopSeconds * 1000)
    }
  }

  async stop(): Promise<void> {
    if (this.state !== 'recording') return
    this.clearAutoStop()

    const settings = getSettings()
    this.setState('processing')
    if (settings.showOverlay) this.overlay.show('processing', this.startedAt, settings.shortcut)
    this.busy = true

    try {
      const audio = await this.recorder.stop()
      if (audio.durationMs < 350 || audio.buffer.byteLength < 1200) {
        this.onNotice('That was too short — speak a little longer.')
        return
      }
      await this.transcribeAndInsert(audio, settings)
    } catch (error) {
      this.fail('Recording failed', error)
    } finally {
      this.busy = false
      this.setState('idle')
      if (settings.sounds) shell.beep()
      this.overlay.hide(settings.showOverlay ? 450 : 0)
    }
  }

  async cancel(): Promise<void> {
    if (this.state !== 'recording') return
    this.clearAutoStop()
    this.recorder.cancel()
    this.setState('idle')
    this.overlay.hide(0)
  }

  private clearAutoStop(): void {
    if (this.autoStopTimer) {
      clearTimeout(this.autoStopTimer)
      this.autoStopTimer = null
    }
  }

  private record(entry: LogEntry): void {
    addHistoryEntry(entry)
    this.onLog()
  }

  private async transcribeAndInsert(audio: AudioPayload, settings: AppSettings): Promise<void> {
    const apiKey = getApiKey()
    const sessionId = randomUUID()
    const requestStartedAt = Date.now()

    let transcript: string
    try {
      const result = await transcribe({
        apiKey,
        audio: audio.buffer,
        mimeType: audio.mimeType,
        extension: audio.extension,
        model: settings.transcribeModel,
        language: settings.language
      })
      transcript = normalizeTranscript(result.text)

      this.record({
        id: randomUUID(),
        sessionId,
        createdAt: requestStartedAt,
        kind: 'transcription',
        model: settings.transcribeModel,
        status: 'success',
        durationMs: Date.now() - requestStartedAt,
        audioSeconds: result.duration,
        output: transcript,
        request: {
          endpoint: 'POST /openai/v1/audio/transcriptions',
          model: settings.transcribeModel,
          language: settings.language || 'auto',
          response_format: 'verbose_json',
          mimeType: audio.mimeType,
          audioBytes: audio.buffer.byteLength,
          recordedMs: audio.durationMs
        },
        response: { text: transcript, duration: result.duration, language: result.language }
      })
    } catch (error) {
      this.record({
        id: randomUUID(),
        sessionId,
        createdAt: requestStartedAt,
        kind: 'transcription',
        model: settings.transcribeModel,
        status: 'error',
        durationMs: Date.now() - requestStartedAt,
        error: messageOf(error),
        request: {
          endpoint: 'POST /openai/v1/audio/transcriptions',
          model: settings.transcribeModel,
          language: settings.language || 'auto',
          mimeType: audio.mimeType,
          audioBytes: audio.buffer.byteLength,
          recordedMs: audio.durationMs
        }
      })
      this.fail('Transcription failed', error)
      return
    }

    if (!transcript) {
      this.onNotice('Nothing was recognised in that recording.')
      return
    }

    let finalText = transcript

    if (settings.cleanup.enabled) {
      const cleanupStartedAt = Date.now()
      const prompt = settings.cleanup.prompt.trim()
      try {
        const cleaned = await cleanupText({
          apiKey,
          model: settings.cleanup.model,
          systemPrompt: prompt || 'Clean up this speech-to-text transcription. Reply with the cleaned text only.',
          text: transcript,
          temperature: settings.cleanup.temperature
        })
        const output = normalizeCleanup(cleaned.text)
        if (output) finalText = output

        this.record({
          id: randomUUID(),
          sessionId,
          createdAt: cleanupStartedAt,
          kind: 'cleanup',
          model: settings.cleanup.model,
          status: 'success',
          durationMs: Date.now() - cleanupStartedAt,
          input: transcript,
          output: finalText,
          request: {
            endpoint: 'POST /openai/v1/chat/completions',
            model: settings.cleanup.model,
            temperature: settings.cleanup.temperature,
            max_completion_tokens: 2048,
            systemPromptSize: prompt.length
          },
          response: { text: finalText, usage: cleaned.usage }
        })
      } catch (error) {
        // Cleanup is a convenience: fall back to the raw transcript.
        this.record({
          id: randomUUID(),
          sessionId,
          createdAt: cleanupStartedAt,
          kind: 'cleanup',
          model: settings.cleanup.model,
          status: 'error',
          durationMs: Date.now() - cleanupStartedAt,
          input: transcript,
          error: messageOf(error),
          request: {
            endpoint: 'POST /openai/v1/chat/completions',
            model: settings.cleanup.model,
            temperature: settings.cleanup.temperature,
            systemPromptSize: prompt.length
          }
        })
        this.onNotice(`Cleanup failed, inserted the raw transcript. ${messageOf(error)}`)
      }
    }

    const paste = await insertText(finalText, settings.paste)
    if (paste.pasted) {
      if (settings.showOverlay) this.overlay.show('done', this.startedAt, settings.shortcut)
      return
    }

    this.onNotice(
      paste.error === 'accessibility permission is required'
        ? 'Text copied to the clipboard. Grant Wishper Accessibility permission in System Settings to insert it automatically.'
        : `Could not insert the text (${paste.error ?? 'unknown error'}). It is on your clipboard.`
    )
  }

  private fail(title: string, error: unknown): void {
    const message = messageOf(error)
    this.onNotice(`${title}: ${message}`)
    if (Notification.isSupported()) {
      new Notification({ title: `Wishper — ${title}`, body: message, silent: true }).show()
    }
  }
}
