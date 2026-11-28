import { useEffect, useState, type ReactNode } from 'react'
import {
  CLEANUP_MODELS,
  DEFAULT_CLEANUP_PROMPT,
  LANGUAGES,
  TRANSCRIBE_MODELS,
  type AppInfo,
  type AppSettings,
  type SettingsPayload
} from '../../../shared/types'
import { acceleratorFromEvent, prettyShortcut } from '../lib/format'

interface Props {
  settings: SettingsPayload
  info: AppInfo | null
  onUpdate: (patch: Partial<AppSettings>) => void
  onRefreshInfo: () => void
}

export function SettingsPanel({ settings, info, onUpdate, onRefreshInfo }: Props) {
  const platform = info?.platform ?? 'darwin'
  const [keyDraft, setKeyDraft] = useState('')
  const [keySaved, setKeySaved] = useState(false)
  const [micStatus, setMicStatus] = useState(info?.microphoneStatus ?? 'unknown')

  useEffect(() => {
    if (info) setMicStatus(info.microphoneStatus)
  }, [info])

  async function saveKey() {
    if (!keyDraft.trim()) return
    await window.wishper.settings.setApiKey(keyDraft.trim())
    setKeyDraft('')
    setKeySaved(true)
    setTimeout(() => setKeySaved(false), 2500)
  }

  async function clearKey() {
    await window.wishper.settings.clearApiKey()
    setKeyDraft('')
    setKeySaved(false)
  }

  async function requestMic() {
    const status = await window.wishper.app.requestMicrophone()
    setMicStatus(status)
    onRefreshInfo()
  }

  return (
    <div className="settings">
      <Section title="Groq API key" description="Stored encrypted on this machine and only sent to api.groq.com.">
        <div className="row">
          <div className="row-label">
            <span>API key</span>
            <small>
              {settings.hasApiKey
                ? 'A key is saved.'
                : 'No key saved — dictation will not start until you add one.'}
            </small>
          </div>
          <div className="row-control">
            <input
              className="input"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={settings.hasApiKey ? '••••••••••••••••' : 'gsk_…'}
              value={keyDraft}
              onChange={(event) => setKeyDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void saveKey()
              }}
            />
            <button type="button" className="btn primary" onClick={() => void saveKey()} disabled={!keyDraft.trim()}>
              {keySaved ? 'Saved' : 'Save key'}
            </button>
            {settings.hasApiKey && (
              <button type="button" className="btn ghost" onClick={() => void clearKey()}>
                Remove
              </button>
            )}
          </div>
        </div>
        <div className="row">
          <div className="row-label">
            <span>Where to get a key</span>
            <small>Groq's console issues free API keys.</small>
          </div>
          <div className="row-control">
            <button
              type="button"
              className="btn ghost"
              onClick={() => void window.wishper.app.openExternal('https://console.groq.com/keys')}
            >
              console.groq.com/keys ↗
            </button>
          </div>
        </div>
      </Section>

      <Section
        title="Shortcut"
        description="Press it once anywhere to start recording, again to stop and insert."
      >
        <div className="row">
          <div className="row-label">
            <span>Global shortcut</span>
            <small>
              {settings.shortcutError
                ? settings.shortcutError
                : settings.shortcutActive
                  ? 'Registered and listening system-wide.'
                  : 'Not registered.'}
            </small>
          </div>
          <div className="row-control">
            <ShortcutRecorder
              value={settings.shortcut}
              platform={platform}
              onCommit={(shortcut) => onUpdate({ shortcut })}
            />
          </div>
        </div>
      </Section>

      <Section title="Transcription" description="Audio is sent to Groq Whisper when you stop recording.">
        <div className="row">
          <div className="row-label">
            <span>Model</span>
            <small>whisper-large-v3-turbo is the fastest and cheapest.</small>
          </div>
          <div className="row-control">
            <ModelField
              value={settings.transcribeModel}
              options={[...TRANSCRIBE_MODELS]}
              onCommit={(transcribeModel) => onUpdate({ transcribeModel })}
            />
          </div>
        </div>
        <div className="row">
          <div className="row-label">
            <span>Language</span>
            <small>Set it when auto detection guesses wrong.</small>
          </div>
          <div className="row-control">
            <select
              className="input select"
              value={settings.language}
              onChange={(event) => onUpdate({ language: event.target.value })}
            >
              {LANGUAGES.map((language) => (
                <option key={language.value || 'auto'} value={language.value}>
                  {language.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="row">
          <div className="row-label">
            <span>Auto-stop</span>
            <small>Stop recording automatically after this many seconds. 0 disables it.</small>
          </div>
          <div className="row-control">
            <NumberField
              value={settings.autoStopSeconds}
              min={0}
              max={600}
              step={10}
              suffix="s"
              onCommit={(autoStopSeconds) => onUpdate({ autoStopSeconds })}
            />
          </div>
        </div>
      </Section>

      <Section
        title="AI cleanup"
        description="Send the raw transcript to a chat model before it is inserted. Optional."
      >
        <div className="row">
          <div className="row-label">
            <span>Enable cleanup</span>
            <small>Adds one extra Groq request per dictation.</small>
          </div>
          <div className="row-control">
            <Switch
              checked={settings.cleanup.enabled}
              onChange={(enabled) => onUpdate({ cleanup: { ...settings.cleanup, enabled } })}
            />
          </div>
        </div>

        <div className={settings.cleanup.enabled ? 'cleanup-body' : 'cleanup-body disabled'}>
          <div className="row">
            <div className="row-label">
              <span>Cleanup model</span>
              <small>A different model from the transcriber, as you asked.</small>
            </div>
            <div className="row-control">
              <ModelField
                value={settings.cleanup.model}
                options={[...CLEANUP_MODELS]}
                disabled={!settings.cleanup.enabled}
                onCommit={(model) => onUpdate({ cleanup: { ...settings.cleanup, model } })}
              />
            </div>
          </div>

          <div className="row">
            <div className="row-label">
              <span>Temperature</span>
              <small>Lower stays closer to what you actually said.</small>
            </div>
            <div className="row-control">
              <NumberField
                value={settings.cleanup.temperature}
                min={0}
                max={2}
                step={0.1}
                disabled={!settings.cleanup.enabled}
                onCommit={(temperature) => onUpdate({ cleanup: { ...settings.cleanup, temperature } })}
              />
            </div>
          </div>

          <div className="row column">
            <div className="row-label">
              <span>Cleanup prompt</span>
              <small>Sent as the system message, with the transcript as the user message.</small>
            </div>
            <textarea
              className="input textarea"
              rows={9}
              spellCheck={false}
              disabled={!settings.cleanup.enabled}
              value={settings.cleanup.prompt}
              onChange={(event) =>
                onUpdate({ cleanup: { ...settings.cleanup, prompt: event.target.value } })
              }
            />
            <div className="prompt-actions">
              <button
                type="button"
                className="btn ghost"
                disabled={!settings.cleanup.enabled}
                onClick={() =>
                  onUpdate({ cleanup: { ...settings.cleanup, prompt: DEFAULT_CLEANUP_PROMPT } })
                }
              >
                Reset to default
              </button>
              <span className="hint">Saved as you type.</span>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Insertion" description="The transcript is pasted into whatever field has focus.">
        <div className="row">
          <div className="row-label">
            <span>Restore clipboard</span>
            <small>Put your previous clipboard contents back after pasting.</small>
          </div>
          <div className="row-control">
            <Switch
              checked={settings.paste.restoreClipboard}
              onChange={(restoreClipboard) =>
                onUpdate({ paste: { ...settings.paste, restoreClipboard } })
              }
            />
          </div>
        </div>
        <div className="row">
          <div className="row-label">
            <span>Paste delay</span>
            <small>Raise it if the text sometimes lands in the wrong app.</small>
          </div>
          <div className="row-control">
            <NumberField
              value={settings.paste.delayMs}
              min={0}
              max={2000}
              step={10}
              suffix="ms"
              onCommit={(delayMs) => onUpdate({ paste: { ...settings.paste, delayMs } })}
            />
          </div>
        </div>
      </Section>

      <Section title="System">
        <div className="row">
          <div className="row-label">
            <span>Start at login</span>
            <small>Keep the shortcut available after a restart.</small>
          </div>
          <div className="row-control">
            <Switch checked={settings.launchAtLogin} onChange={(launchAtLogin) => onUpdate({ launchAtLogin })} />
          </div>
        </div>
        <div className="row">
          <div className="row-label">
            <span>Sound cues</span>
            <small>A short beep when recording starts and stops.</small>
          </div>
          <div className="row-control">
            <Switch checked={settings.sounds} onChange={(sounds) => onUpdate({ sounds })} />
          </div>
        </div>
        <div className="row">
          <div className="row-label">
            <span>Floating indicator</span>
            <small>Show the small recording pill above your windows.</small>
          </div>
          <div className="row-control">
            <Switch checked={settings.showOverlay} onChange={(showOverlay) => onUpdate({ showOverlay })} />
          </div>
        </div>
      </Section>

      {platform === 'darwin' && (
        <Section
          title="macOS permissions"
          description="Dictation needs the microphone; automatic insertion needs Accessibility."
        >
          <div className="row">
            <div className="row-label">
              <span>Microphone</span>
              <small>Status: {micStatus}</small>
            </div>
            <div className="row-control">
              <button type="button" className="btn ghost" onClick={() => void requestMic()}>
                Request access
              </button>
            </div>
          </div>
          <div className="row">
            <div className="row-label">
              <span>Accessibility</span>
              <small>
                {info?.accessibilityTrusted
                  ? 'Granted — Wishper can send the paste keystroke.'
                  : 'Not granted yet — text will be copied but not pasted.'}
              </small>
            </div>
            <div className="row-control">
              <button
                type="button"
                className="btn ghost"
                onClick={() => void window.wishper.app.openAccessibilitySettings()}
              >
                Open System Settings
              </button>
            </div>
          </div>
        </Section>
      )}

      <Section title="About">
        <div className="row">
          <div className="row-label">
            <span>Version</span>
            <small>
              Wishper {info?.version ?? '—'} · Electron {info?.electron ?? '—'}
            </small>
          </div>
          <div className="row-control">
            <button type="button" className="btn ghost" onClick={() => void window.wishper.app.openUserData()}>
              Open data folder
            </button>
          </div>
        </div>
        <div className="row">
          <div className="row-label">
            <span>Privacy</span>
            <small>Audio only leaves the machine while you are dictating, straight to Groq.</small>
          </div>
          <div className="row-control">
            <button type="button" className="btn ghost" onClick={() => void window.wishper.app.quit()}>
              Quit Wishper
            </button>
          </div>
        </div>
      </Section>
    </div>
  )
}

function Section({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="card">
      <header className="card-head">
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </header>
      <div className="card-body">{children}</div>
    </section>
  )
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={checked ? 'switch on' : 'switch'}
      onClick={() => onChange(!checked)}
    >
      <span className="knob" />
    </button>
  )
}

function NumberField({
  value,
  min,
  max,
  step,
  suffix,
  disabled,
  onCommit
}: {
  value: number
  min: number
  max: number
  step: number
  suffix?: string
  disabled?: boolean
  onCommit: (next: number) => void
}) {
  const [draft, setDraft] = useState(String(value))

  useEffect(() => {
    setDraft(String(value))
  }, [value])

  function commit() {
    const parsed = Number.parseFloat(draft)
    if (!Number.isFinite(parsed)) {
      setDraft(String(value))
      return
    }
    const clamped = Math.min(max, Math.max(min, parsed))
    setDraft(String(clamped))
    if (clamped !== value) onCommit(clamped)
  }

  return (
    <div className="number">
      <input
        className="input"
        type="number"
        value={draft}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
        }}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </div>
  )
}

function ModelField({
  value,
  options,
  disabled,
  onCommit
}: {
  value: string
  options: string[]
  disabled?: boolean
  onCommit: (next: string) => void
}) {
  const [draft, setDraft] = useState(value)
  const listId = `models-${options[0].replace(/[^a-z0-9]/gi, '')}`

  useEffect(() => {
    setDraft(value)
  }, [value])

  return (
    <>
      <input
        className="input"
        list={listId}
        value={draft}
        spellCheck={false}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          const next = draft.trim()
          if (next && next !== value) onCommit(next)
          else if (!next) setDraft(value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
        }}
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </>
  )
}

function ShortcutRecorder({
  value,
  platform,
  onCommit
}: {
  value: string
  platform: string
  onCommit: (next: string) => void
}) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="shortcut">
      <button
        type="button"
        className={listening ? 'capture listening' : 'capture'}
        onClick={() => {
          setError(null)
          setListening(true)
        }}
        onBlur={() => setListening(false)}
        onKeyDown={(event) => {
          if (!listening) return
          event.preventDefault()
          event.stopPropagation()
          if (event.key === 'Escape') {
            setListening(false)
            return
          }
          const next = acceleratorFromEvent(event.nativeEvent)
          if (!next) {
            setError('Hold a modifier (⌘, Ctrl or Alt) with the key.')
            return
          }
          onCommit(next)
          setListening(false)
          setError(null)
        }}
      >
        {listening ? 'Press a combination…' : prettyShortcut(value, platform)}
      </button>
      {error && <small className="error">{error}</small>}
    </div>
  )
}
