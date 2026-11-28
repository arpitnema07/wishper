export function prettyShortcut(accelerator: string, platform: string): string {
  const mac = platform === 'darwin'
  return accelerator
    .split('+')
    .map((token) => {
      switch (token) {
        case 'CommandOrControl':
          return mac ? '⌘' : 'Ctrl'
        case 'Command':
        case 'Cmd':
          return mac ? '⌘' : 'Win'
        case 'Control':
        case 'Ctrl':
          return mac ? '⌃' : 'Ctrl'
        case 'Shift':
          return mac ? '⇧' : 'Shift'
        case 'Alt':
        case 'Option':
          return mac ? '⌥' : 'Alt'
        case 'Space':
          return 'Space'
        case 'Return':
          return 'Enter'
        default:
          return token
      }
    })
    .join(mac ? '' : '+')
}

const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Alt', 'Shift', 'CapsLock', 'AltGraph'])

const NAMED_KEYS: Record<string, string> = {
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Enter: 'Return',
  ' ': 'Space',
  Escape: 'Escape',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  '+': 'Plus',
  '-': 'Minus',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  ';': 'Semicolon',
  "'": 'Quote',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  '`': 'Backquote'
}

/** Turns a keydown into an Electron accelerator, or null if it is not usable. */
export function acceleratorFromEvent(event: KeyboardEvent): string | null {
  const parts: string[] = []
  if (event.metaKey) parts.push('Command')
  if (event.ctrlKey) parts.push('Control')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')

  if (parts.length === 0) return null

  const key = MODIFIER_KEYS.has(event.key) ? null : normalizeKey(event.key)
  if (!key) return null

  return [...parts, key].join('+')
}

function normalizeKey(key: string): string | null {
  if (NAMED_KEYS[key]) return NAMED_KEYS[key]
  if (key.length === 1) return key.toUpperCase()
  if (/^F\d{1,2}$/.test(key)) return key
  return null
}

export function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

export function formatSeconds(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

export function formatDuration(seconds?: number): string {
  if (typeof seconds !== 'number' || Number.isNaN(seconds)) return '—'
  return `${seconds.toFixed(1)} s audio`
}
