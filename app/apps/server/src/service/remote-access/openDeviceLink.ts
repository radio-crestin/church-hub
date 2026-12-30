import type { RTCDataChannel } from 'werift'

import { asciiJson } from './asciiJson'
import type { TunnelLink } from './tunnelSession'
import { log } from '../../utils/fileLogger'

/**
 * How much may wait on a device's channel before a large body holds back: the
 * most of it a small message (a slide, a click's answer) can end up behind.
 * Well under a second on a slow church upload.
 */
const WAITING_BYTES = 64 * 1024

/**
 * The most that waits for one device. Its live pages and large bodies each
 * stop far below: a device that asks this much and takes none of it is cut off.
 */
const MAX_WAITING_BYTES = 32 * 1024 * 1024

/** The way to a device over its data channel, which knows what still waits. */
export function openDeviceLink(channel: RTCDataChannel): TunnelLink {
  channel.bufferedAmountLowThreshold = WAITING_BYTES
  let said = 0
  return {
    send: (text) => {
      if (channel.readyState !== 'open') return
      if (channel.bufferedAmount > MAX_WAITING_BYTES) {
        log('remote-access', 'warn', 'A device takes nothing: cut off')
        channel.close()
        return
      }
      const ascii = asciiJson(text)
      said += ascii.length
      channel.send(ascii)
    },
    said: () => said,
    left: () => said - channel.bufferedAmount,
    drained: async () => {
      if (channel.readyState !== 'open') return
      if (channel.bufferedAmount <= WAITING_BYTES) return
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
    },
  }
}
