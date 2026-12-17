import { isLiveState } from './isLiveState'
import type { LiveTarget } from './liveUrl'
import {
  type LiveEvent,
  LiveStreamRefused,
  type LiveStreamRequest,
  readLiveStream,
} from './readLiveStream'
import type { LiveChange, LiveLease, LiveSnapshot } from './types'
import { createLogger } from '../../utils/logger'
import { retryDelay } from '../backend/retryDelay'

const logger = createLogger('live-sync')

export interface LiveStreamHandlers {
  onHello: (snapshot: LiveSnapshot & { peerId: string }) => void
  onChange: (change: LiveChange) => void
  onLease: (lease: LiveLease | null) => void
  /** Any other event (the mesh's, PR 2), by name. */
  onOther?: (event: LiveEvent) => void
}

const RECONNECT = { firstMs: 1000, maxMs: 30_000 }
/** A backend without live routes (an older one) is asked again this rarely. */
const NOT_AVAILABLE_MS = 10 * 60 * 1000

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve()
    })
  })

/** A state that can't be drawn is left out (isLiveState). */
function drawable<T extends { state: unknown }>(data: T): boolean {
  if (data.state === null || isLiveState(data.state)) return true
  logger.warning('A live state from the backend was malformed: left out')
  return false
}

function dispatch(event: LiveEvent, handlers: LiveStreamHandlers) {
  const data = event.data
  if (event.event === 'hello') {
    const hello = data as LiveSnapshot & { peerId: string }
    handlers.onHello(
      drawable(hello) ? hello : { ...hello, id: null, state: null },
    )
  } else if (event.event === 'state') {
    const change = data as LiveChange
    if (drawable(change)) handlers.onChange(change)
  } else if (event.event === 'lease') {
    handlers.onLease((data as { lease?: LiveLease | null }).lease ?? null)
  } else handlers.onOther?.(event)
}

/**
 * Keeps the church's live stream open until `signal` aborts: each event to
 * its handler, and a dropped stream opened again with a growing pause (the
 * hello that starts each one catches up on what was missed). Resolves once
 * aborted.
 */
export async function followLiveStream(
  target: LiveTarget,
  request: LiveStreamRequest,
  handlers: LiveStreamHandlers,
  signal: AbortSignal,
): Promise<void> {
  let failures = 0
  while (!signal.aborted) {
    let heard = false
    try {
      await readLiveStream(
        target,
        request,
        (event) => {
          heard = true
          dispatch(event, handlers)
        },
        signal,
      )
    } catch (error) {
      console.log('[T279]', 'live stream error', String(error)) // DEBUG-T279
      if (signal.aborted) return
      if (error instanceof LiveStreamRefused && error.status === 503) {
        logger.debug('The backend has no live state: asking again later')
        await wait(NOT_AVAILABLE_MS, signal)
        continue
      }
      // Offline, refused, or let go for falling silent: tried again below.
      const expected =
        error instanceof TypeError ||
        error instanceof LiveStreamRefused ||
        (error instanceof Error && error.name === 'AbortError')
      if (expected) logger.debug(`Live stream lost: ${error}`)
      else logger.warning(`Live stream failed: ${error}`)
    }
    failures = heard ? 1 : failures + 1
    console.log('[T279]', 'live stream ended; heard', heard, 'failures', failures) // DEBUG-T279
    await wait(retryDelay(failures, RECONNECT), signal)
  }
}
