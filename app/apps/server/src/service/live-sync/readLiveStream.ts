import { type LiveTarget, liveUrl } from './liveUrl'

/** The backend answered the stream with an error status. */
export class LiveStreamRefused extends Error {
  constructor(readonly status: number) {
    super(`live stream: HTTP ${status}`)
  }
}

/** One server-sent event: its name and its JSON data, parsed. */
export interface LiveEvent {
  event: string
  data: unknown
}

/** The events in a block of the stream (a comment block has none). */
function parseBlock(block: string): LiveEvent | null {
  let event = 'message'
  const data: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
  }
  if (data.length === 0) return null
  return { event, data: JSON.parse(data.join('\n')) }
}

/**
 * The backend sends a comment every 15 s: a stream silent for longer is
 * dead (a backend that hangs, a proxy that dropped it), and is let go.
 */
const IDLE_MS = 45_000

/** How a stream is opened: its headers (the token's), and a query after it. */
export interface LiveStreamRequest {
  headers: Record<string, string>
  query?: string
}

/**
 * Reads the church's live stream (GET /live/churches/:id/stream, `query`
 * after it) with fetch, since it needs the token's header: calls `onEvent`
 * with each event in order, and resolves when the stream ends (the backend
 * closed it, the network dropped it, it fell silent, or `signal` aborted
 * it). Rejects with LiveStreamRefused when the backend refuses it.
 */
export async function readLiveStream(
  target: LiveTarget,
  { headers, query = '' }: LiveStreamRequest,
  onEvent: (event: LiveEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const silent = new AbortController()
  let idle: ReturnType<typeof setTimeout> | undefined
  const heard = () => {
    clearTimeout(idle)
    idle = setTimeout(() => silent.abort(), IDLE_MS)
  }
  heard()
  try {
    const response = await fetch(liveUrl(target, `/stream${query}`), {
      headers: { ...headers, Accept: 'text/event-stream' },
      signal: AbortSignal.any([signal, silent.signal]),
    })
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw new LiveStreamRefused(response.status)
    }
    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader()
    let buffer = ''
    while (true) {
      const { value, done } = await reader.read().catch(() => ({
        value: undefined,
        done: true,
      }))
      if (done || value === undefined) return
      heard()
      buffer += value.replaceAll('\r\n', '\n')
      let end = buffer.indexOf('\n\n')
      while (end >= 0) {
        const event = parseBlock(buffer.slice(0, end))
        buffer = buffer.slice(end + 2)
        if (event) onEvent(event)
        end = buffer.indexOf('\n\n')
      }
    }
  } finally {
    clearTimeout(idle)
  }
}
