import { useMemo, useState } from 'react'
import type { LogEntry } from '../../../shared/types'
import { formatClock, formatDuration, formatSeconds } from '../lib/format'

type Filter = 'all' | 'transcription' | 'cleanup' | 'error'

interface Props {
  entries: LogEntry[]
  onClear: () => void
}

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All requests' },
  { id: 'transcription', label: 'Transcriptions' },
  { id: 'cleanup', label: 'Cleanups' },
  { id: 'error', label: 'Errors' }
]

export function ActivityList({ entries, onClear }: Props) {
  const [filter, setFilter] = useState<Filter>('all')

  const visible = useMemo(() => {
    switch (filter) {
      case 'transcription':
        return entries.filter((entry) => entry.kind === 'transcription')
      case 'cleanup':
        return entries.filter((entry) => entry.kind === 'cleanup')
      case 'error':
        return entries.filter((entry) => entry.status === 'error')
      default:
        return entries
    }
  }, [entries, filter])

  const errorCount = entries.filter((entry) => entry.status === 'error').length

  return (
    <div className="activity">
      <div className="toolbar">
        <div className="filters">
          {FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={filter === option.id ? 'chip active' : 'chip'}
              onClick={() => setFilter(option.id)}
            >
              {option.label}
              {option.id === 'error' && errorCount > 0 ? ` (${errorCount})` : ''}
            </button>
          ))}
        </div>
        <button type="button" className="btn ghost" onClick={onClear} disabled={entries.length === 0}>
          Clear log
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="empty">
          <h3>No requests yet</h3>
          <p>
            Press your shortcut anywhere, speak, and press it again. Every transcription and cleanup
            call to Groq shows up here with the model, timing and payload.
          </p>
        </div>
      ) : (
        <ul className="entries">
          {visible.map((entry) => (
            <EntryRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </div>
  )
}

function EntryRow({ entry }: { entry: LogEntry }) {
  const [open, setOpen] = useState(false)
  const failed = entry.status === 'error'
  const preview = entry.output || entry.input || entry.error || '—'

  return (
    <li className={`entry ${failed ? 'failed' : ''} ${open ? 'open' : ''}`}>
      <button type="button" className="entry-head" onClick={() => setOpen((value) => !value)}>
        <span className={`badge ${entry.kind}`}>
          {entry.kind === 'transcription' ? 'Whisper' : 'Cleanup'}
        </span>
        <span className="entry-model">{entry.model}</span>
        <span className="entry-meta">
          {typeof entry.audioSeconds === 'number' && (
            <span>{formatDuration(entry.audioSeconds)}</span>
          )}
          <span>{formatSeconds(entry.durationMs)}</span>
          <span>{formatClock(entry.createdAt)}</span>
          {failed && <span className="entry-failed">failed</span>}
        </span>
      </button>

      <p className="entry-preview">{preview}</p>

      {open && (
        <div className="entry-details">
          {entry.input && (
            <label>
              Input
              <pre>{entry.input}</pre>
            </label>
          )}
          {entry.output && (
            <label>
              Output
              <pre>{entry.output}</pre>
            </label>
          )}
          {entry.error && (
            <label>
              Error
              <pre className="error-text">{entry.error}</pre>
            </label>
          )}
          <label>
            Request
            <pre>{JSON.stringify(entry.request, null, 2)}</pre>
          </label>
          {entry.response && (
            <label>
              Response
              <pre>{JSON.stringify(entry.response, null, 2)}</pre>
            </label>
          )}
          <span className="session">session {entry.sessionId.slice(0, 8)}</span>
        </div>
      )}
    </li>
  )
}
