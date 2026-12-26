import type { SharedScreenHub } from '../sharedScreens/types'
import type { EventSink } from '../utils/serveEventStream'
import { MAX_WAITING } from './constants'
import type { VideoMessage } from './types'

/**
 * Runs `start` (which sends what is so now), then `onMessage` for each
 * message on `channel`, in order: those that come while `start` reads wait
 * for it, so a newer one is never overwritten by what it read. A page that
 * doesn't read them is sent no more once MAX_WAITING wait: when it reads
 * again it ends, and opens anew.
 */
export async function followChannel(
  hub: SharedScreenHub,
  channel: string,
  sink: EventSink,
  start: () => Promise<void>,
  onMessage: (message: VideoMessage) => void | Promise<void>
): Promise<void> {
  let waiting: Promise<void> = Promise.resolve()
  const inOrder = (work: () => void | Promise<void>) => {
    waiting = waiting.then(work).catch((error: unknown) => {
      // The page connects again, and reads everything afresh.
      console.error('[videos] a page stream failed:', error)
      sink.close()
    })
    return waiting
  }
  let started = () => {}
  void inOrder(() => new Promise<void>((resolve) => (started = resolve)))
  let behind = 0
  sink.onClose(
    hub.subscribe(channel, (raw) => {
      if (behind === MAX_WAITING) return sink.close()
      behind++
      void inOrder(() => onMessage(JSON.parse(raw) as VideoMessage)).finally(() => behind--)
    })
  )
  try {
    await hub.subscribed(channel)
    await start()
  } catch (error) {
    console.error('[videos] a page stream failed to start:', error)
    sink.close()
  } finally {
    started()
  }
}
