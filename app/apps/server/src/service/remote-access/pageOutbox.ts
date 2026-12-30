import { framed } from './framing'
import type { ComputerMessage } from './tunnelProtocol'
import type { TunnelLink } from './tunnelSession'

/** One live page's messages on their way to its device, and what whoever sends to it can ask of them. */
export interface PageOutbox extends LinkShare {
  send(message: ComputerMessage): void
  /** Forgets what waits, but for the message under way: half of one is of no use. */
  drop(): void
}

/** One live page's part of the link. */
export interface LinkShare {
  /** How much of what it was sent still waits here, in characters. */
  waiting(): number
  /** Resolves once no more than `most` does. */
  waitingAtMost(most: number): Promise<void>
}

const sizeOf = (message: ComputerMessage) =>
  'data' in message ? message.data.length : 0

/**
 * What one live page is sent, in order, as the link has room. The pages of a
 * device take turns, piece by piece, so a slide never waits behind a
 * terminal's long text.
 */
export function createPageOutbox(link: TunnelLink): PageOutbox {
  const messages: ComputerMessage[] = []
  let waiting = 0
  let isSending = false
  let awaited: Array<{ most: number; resolve: () => void }> = []

  const setWaiting = (now: number) => {
    waiting = now
    const isMet = ({ most }: { most: number }) => waiting <= most
    for (const { resolve } of awaited.filter(isMet)) resolve()
    awaited = awaited.filter((one) => !isMet(one))
  }

  const sendAll = async () => {
    isSending = true
    for (let next = messages[0]; next; next = messages[0]) {
      for (const text of framed(next)) {
        if (!link.hasRoom()) await link.room()
        link.send(text)
      }
      messages.shift()
      setWaiting(waiting - sizeOf(next))
    }
    isSending = false
  }

  return {
    send(message) {
      messages.push(message)
      waiting += sizeOf(message)
      if (!isSending) void sendAll()
    },
    waiting: () => waiting,
    waitingAtMost: (most) =>
      waiting <= most
        ? Promise.resolve()
        : new Promise((resolve) => awaited.push({ most, resolve })),
    drop() {
      messages.length = Math.min(messages.length, 1)
      setWaiting(messages[0] ? sizeOf(messages[0]) : 0)
    },
  }
}
