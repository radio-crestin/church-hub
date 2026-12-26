import {
  backoff,
  wakeableSleep,
} from '~/features/shared-screens/viewer/backoff'
import { readEventStream } from '~/features/shared-screens/viewer/readEventStream'
import { createLogger } from '~/utils/logger'

const logger = createLogger('church-videos')

interface FollowEvents {
  url: string
  headers?: Record<string, string>
  onEvent: (event: string, data: unknown) => void
  /** The stream can't be read now; it is tried again. */
  onDown?: () => void
  /** The service doesn't know what was asked for (any more): no other try. */
  onGone: () => void
}

/** The service's final answers: a wrong link, or a video taken off the hub. */
const GONE = new Set([400, 401, 404, 410])

/**
 * Keeps a stream of server-sent events open, opening it again with a longer
 * and longer wait when it drops, at once when the network or the page is
 * back. The service sends everything as it is now first, so a reader back
 * from a drop misses nothing. Its `end` event is final. Returns how to stop.
 */
export function followEvents({
  url,
  headers,
  onEvent,
  onDown,
  onGone,
}: FollowEvents): () => void {
  const { sleep, wake } = wakeableSleep()
  let controller = new AbortController()
  let stopped = false

  const stop = () => {
    stopped = true
    controller.abort()
    wake()
    window.removeEventListener('online', wake)
    document.removeEventListener('visibilitychange', wake)
  }
  const gone = () => {
    stop()
    onGone()
  }

  const run = async () => {
    for (let attempt = 0; !stopped; ) {
      controller = new AbortController()
      try {
        const response = await fetch(url, {
          headers,
          signal: controller.signal,
          cache: 'no-store',
        })
        if (GONE.has(response.status)) return gone()
        if (!response.ok || !response.body) {
          throw new Error(`The service answered ${response.status}`)
        }
        attempt = 0
        await readEventStream(response.body, (event, data) => {
          if (stopped) return
          if (event === 'end') gone()
          else onEvent(event, JSON.parse(data))
        })
      } catch (error) {
        if (!stopped) logger.debug('The video stream of events dropped', error)
      }
      if (stopped) return
      onDown?.()
      await sleep(backoff(attempt++, 1_000, 30_000))
    }
  }

  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)
  void run()
  return stop
}
