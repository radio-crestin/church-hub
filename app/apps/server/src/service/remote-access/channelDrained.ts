import type { RTCDataChannel } from 'werift'

/**
 * How much may wait on a phone's channel before a large body holds back: the
 * most a small message (a slide, a click's answer) can end up behind. Well
 * under a second on a slow church upload.
 */
const WAITING_BYTES = 128 * 1024

/** Resolves once `channel` has room for more, or has closed. */
export function channelDrained(channel: RTCDataChannel): () => Promise<void> {
  channel.bufferedAmountLowThreshold = WAITING_BYTES / 2
  return async () => {
    if (channel.readyState !== 'open') return
    if (channel.bufferedAmount < WAITING_BYTES) return
    await new Promise<void>((resolve) => {
      const done = () => {
        low.unSubscribe()
        closed.unSubscribe()
        resolve()
      }
      const low = channel.bufferedAmountLow.subscribe(done)
      const closed = channel.stateChange.subscribe((state) => {
        if (state !== 'open') done()
      })
    })
  }
}
