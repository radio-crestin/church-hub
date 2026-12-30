import type { TunnelLink } from './tunnelSession'

/** What one live page has been sent, and how much of it still waits on the link. */
export interface WaitingCount {
  /** Sends, and counts what that put on the link. */
  counted(send: () => void): void
  waiting(): number
}

/** Counts one live page's share of what waits: the link sends in order. */
export function countWaiting(link: TunnelLink): WaitingCount {
  /** Its messages not known to have left, oldest first: where each ends in all that was said. */
  const messages: Array<{ end: number; bytes: number }> = []
  let bytes = 0
  return {
    counted(send) {
      const start = link.said()
      send()
      const end = link.said()
      messages.push({ end, bytes: end - start })
      bytes += end - start
    },
    waiting() {
      const left = link.left()
      while (messages[0] && messages[0].end <= left) {
        bytes -= messages.shift()?.bytes ?? 0
      }
      return bytes
    },
  }
}
