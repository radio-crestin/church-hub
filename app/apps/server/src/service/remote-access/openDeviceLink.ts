import type { RTCDataChannel } from 'werift'

import { asciiJson } from './asciiJson'
import type { TunnelLink } from './tunnelSession'
import { log } from '../../utils/fileLogger'

/**
 * How much may wait on a device's channel before its large bodies and live
 * pages hold back: the most of them a small message (a click's answer) can
 * end up behind. Well under a second on a slow church upload.
 */
const WAITING_BYTES = 16 * 1024

/** The most that waits for one device: one that asks this much and takes none of it is cut off. */
const MAX_WAITING_BYTES = 32 * 1024 * 1024

/** The way to a device over its data channel; `cutOff` ends its connection. */
export function openDeviceLink(
  channel: RTCDataChannel,
  cutOff: () => void,
): TunnelLink {
  channel.bufferedAmountLowThreshold = WAITING_BYTES
  const isOpen = () => channel.readyState === 'open'
  const hasRoom = () => !isOpen() || channel.bufferedAmount <= WAITING_BYTES
  return {
    send: (text) => {
      if (!isOpen()) return
      if (channel.bufferedAmount > MAX_WAITING_BYTES) {
        log('remote-access', 'warn', 'A device takes nothing: cut off')
        cutOff()
        return
      }
      channel.send(asciiJson(text))
    },
    hasRoom,
    room: async () => {
      if (hasRoom()) return
      await new Promise<void>((resolve) => {
        const done = () => {
          low.unSubscribe()
          closed.unSubscribe()
          // In a turn of its own: over a fast network each piece brought the
          // next within one, and nothing else came to its turn for seconds.
          setImmediate(resolve)
        }
        const low = channel.bufferedAmountLow.subscribe(done)
        const closed = channel.stateChange.subscribe((state) => {
          if (state !== 'open') done()
        })
      })
    },
  }
}
