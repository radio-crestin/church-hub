import { type LiveTarget, liveHeaders, liveUrl } from './liveRequest'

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
 * Reads the church's live stream (GET /live/churches/:id/stream) with
 * fetch, since it needs the token's header: calls `onEvent` with each event
 * in order, and resolves when the stream ends (the backend closed it, the
 * network dropped it, or `signal` aborted it). Rejects with
 * LiveStreamRefused when the backend refuses it.
 */
export async function readLiveStream(
  target: LiveTarget,
  onEvent: (event: LiveEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(liveUrl(target, '/stream'), {
    headers: { ...liveHeaders(target), Accept: 'text/event-stream' },
    signal,
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new LiveStreamRefused(response.status)
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read().catch(() => ({
      value: undefined,
      done: true,
    }))
    if (done || value === undefined) return
    buffer += value.replaceAll('\r\n', '\n')
    let end = buffer.indexOf('\n\n')
    while (end >= 0) {
      const event = parseBlock(buffer.slice(0, end))
      buffer = buffer.slice(end + 2)
      if (event) onEvent(event)
      end = buffer.indexOf('\n\n')
    }
  }
}
