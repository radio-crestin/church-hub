import type { SharedScreenHub } from '../sharedScreens/types'
import type { EventSink } from '../utils/serveEventStream'
import type { VideoMessage } from './types'

/**
 * Runs `start` (which sends what is so now), then `onMessage` for each
 * message on `channel`, in order: those that come while `start` reads wait
 * for it, so a newer one is never overwritten by what it read.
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
  sink.onClose(
    hub.subscribe(channel, (raw) => void inOrder(() => onMessage(JSON.parse(raw) as VideoMessage)))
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
