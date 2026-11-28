const API_BASE = 'https://api.groq.com/openai/v1'

export class GroqError extends Error {
  status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'GroqError'
    this.status = status
  }
}

async function describeFailure(response: Response): Promise<GroqError> {
  const body = await response.text().catch(() => '')
  let message = body
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string }; message?: string }
    message = parsed.error?.message ?? parsed.message ?? body
  } catch {
    // Body was not JSON; keep the raw text.
  }
  const trimmed = String(message ?? '').trim().slice(0, 600)
  if (response.status === 401) return new GroqError('Groq rejected the API key. Check it in Settings.', 401)
  if (response.status === 429) return new GroqError('Groq rate limit hit. Wait a moment and try again.', 429)
  return new GroqError(trimmed || `Groq request failed with status ${response.status}.`, response.status)
}

export interface TranscribeResult {
  text: string
  duration?: number
  language?: string
}

export async function transcribe(options: {
  apiKey: string
  audio: ArrayBuffer
  mimeType: string
  extension: string
  model: string
  language?: string
}): Promise<TranscribeResult> {
  if (!options.apiKey) throw new GroqError('Missing Groq API key — add one in Settings.')

  const form = new FormData()
  const mime = options.mimeType || 'audio/webm'
  form.append('file', new Blob([options.audio], { type: mime }), `audio.${options.extension || 'webm'}`)
  form.append('model', options.model)
  form.append('response_format', 'verbose_json')
  form.append('temperature', '0')
  if (options.language) form.append('language', options.language)

  const response = await fetch(`${API_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${options.apiKey}` },
    body: form
  })

  if (!response.ok) throw await describeFailure(response)

  const json = (await response.json()) as {
    text?: string
    duration?: number
    language?: string
  }

  return {
    text: (json.text ?? '').trim(),
    duration: typeof json.duration === 'number' ? json.duration : undefined,
    language: json.language
  }
}

export async function cleanupText(options: {
  apiKey: string
  model: string
  systemPrompt: string
  text: string
  temperature: number
}): Promise<{ text: string; usage?: Record<string, unknown> }> {
  if (!options.apiKey) throw new GroqError('Missing Groq API key — add one in Settings.')

  const response = await fetch(`${API_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: options.model,
      temperature: options.temperature,
      max_completion_tokens: 2048,
      messages: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.text }
      ]
    })
  })

  if (!response.ok) throw await describeFailure(response)

  const json = (await response.json()) as {
    choices?: { message?: { content?: string } }[]
    usage?: Record<string, unknown>
  }

  return {
    text: json.choices?.[0]?.message?.content ?? '',
    usage: json.usage
  }
}
