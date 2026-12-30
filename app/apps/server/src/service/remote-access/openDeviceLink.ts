import type { RTCDataChannel } from 'werift'

import { asciiJson } from './asciiJson'
import { takeOfRound } from './roundShare'
import type { LinkLine, TunnelLink } from './tunnelSession'
import { log } from '../../utils/fileLogger'
import { nextTurn } from '../../utils/nextTurn'

/**
 * How much may wait on a device's channel before its large bodies and live
 * pages hold back: the most of them a small message (a click's answer) can
 * end up behind. Well under a second on a slow church upload.
 */
const WAITING_BYTES = 16 * 1024

/** The most that waits for one device: one that asks this much and takes none of it is cut off. */
const MAX_WAITING_BYTES = 32 * 1024 * 1024

interface Held {
  text: string
  sent: () => void
}

/** The way to a device over its data channel; `cutOff` ends its connection. */
export function openDeviceLink(
  channel: RTCDataChannel,
  cutOff: () => void,
): TunnelLink {
  channel.bufferedAmountLowThreshold = WAITING_BYTES
  const lines: Record<LinkLine, Held[]> = { quick: [], file: [] }
  let served: LinkLine = 'file'
  let isSending = false
  const isOpen = () => channel.readyState === 'open'

  const send = (text: string) => {
    if (!isOpen()) return
    if (channel.bufferedAmount > MAX_WAITING_BYTES) {
      log('remote-access', 'warn', 'A device takes nothing: cut off')
      cutOff()
      return
    }
    channel.send(asciiJson(text))
  }

  /** The two lines by turns: a slide waits for one piece of a file, however many files are asked. */
  const next = (): Held | undefined => {
    const other = served === 'quick' ? 'file' : 'quick'
    if (lines[other].length > 0) served = other
    return lines[served].shift()
  }

  const sendWaiting = async () => {
    if (isSending) return
    isSending = true
    while (!isOpen() || channel.bufferedAmount <= WAITING_BYTES) {
      const held = next()
      if (!held) break
      if (isOpen() && !takeOfRound(held.text.length)) await nextTurn()
      send(held.text)
      held.sent()
    }
    isSending = false
  }
  channel.bufferedAmountLow.subscribe(() => void sendWaiting())
  channel.stateChange.subscribe(() => void sendWaiting())

  return {
    send,
    sendInLine: (line, text) =>
      new Promise((sent) => {
        lines[line].push({ text, sent })
        void sendWaiting()
      }),
  }
}
