import { useCallback, useEffect, useState } from 'react'
import type { AppInfo, AppSettings, LogEntry, RecordingState, SettingsPayload } from '../../shared/types'
import { ActivityList } from './components/ActivityList'
import { SettingsPanel } from './components/SettingsPanel'
import { prettyShortcut } from './lib/format'

type Tab = 'activity' | 'settings'

const STATE_LABEL: Record<RecordingState, string> = {
  idle: 'Ready',
  recording: 'Recording',
  processing: 'Transcribing'
}

export default function App() {
  const [settings, setSettings] = useState<SettingsPayload | null>(null)
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [state, setState] = useState<RecordingState>('idle')
  const [tab, setTab] = useState<Tab>('activity')
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refreshInfo = useCallback(() => {
    void window.wishper.app.info().then(setInfo)
  }, [])

  useEffect(() => {
    void window.wishper.settings.get().then(setSettings)
    void window.wishper.history.list().then(setEntries)
    refreshInfo()

    const offSettings = window.wishper.settings.onChanged(setSettings)
    const offHistory = window.wishper.history.onChanged(setEntries)
    const offState = window.wishper.recording.onState(setState)
    const offNotice = window.wishper.app.onNotice((message) => setNotice(message))

    return () => {
      offSettings()
      offHistory()
      offState()
      offNotice()
    }
  }, [refreshInfo])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 7000)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (info) document.documentElement.dataset.platform = info.platform
  }, [info])

  const update = useCallback((patch: Partial<AppSettings>) => {
    void window.wishper.settings.update(patch).then(setSettings)
  }, [])

  const toggleRecording = useCallback(async () => {
    setBusy(true)
    try {
      if (state === 'recording') await window.wishper.recording.stop()
      else await window.wishper.recording.start()
    } finally {
      setBusy(false)
    }
  }, [state])

  const clearHistory = useCallback(async () => {
    const next = await window.wishper.history.clear()
    setEntries(next)
  }, [])

  if (!settings) {
    return <div className="boot">Loading Wishper…</div>
  }

  const platform = info?.platform ?? 'darwin'

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <div className="brand-text">
            <h1>Wishper</h1>
            <p>Groq voice dictation, wherever you type</p>
          </div>
        </div>

        <div className="topbar-actions">
          <span className={`status ${state}`}>
            <i />
            {STATE_LABEL[state]}
          </span>
          <kbd title="Global shortcut">{prettyShortcut(settings.shortcut, platform)}</kbd>
          <button
            type="button"
            className={state === 'recording' ? 'btn danger' : 'btn primary'}
            onClick={() => void toggleRecording()}
            disabled={state === 'processing' || busy}
          >
            {state === 'recording' ? 'Stop' : 'Start dictation'}
          </button>
        </div>
      </header>

      <nav className="tabs">
        <button
          type="button"
          className={tab === 'activity' ? 'tab active' : 'tab'}
          onClick={() => setTab('activity')}
        >
          Activity
          <span className="count">{entries.length}</span>
        </button>
        <button
          type="button"
          className={tab === 'settings' ? 'tab active' : 'tab'}
          onClick={() => setTab('settings')}
        >
          Settings
        </button>
      </nav>

      <main className="content">
        {tab === 'activity' ? (
          <ActivityList entries={entries} onClear={() => void clearHistory()} />
        ) : (
          <SettingsPanel
            settings={settings}
            info={info}
            onUpdate={update}
            onRefreshInfo={refreshInfo}
          />
        )}
      </main>

      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
