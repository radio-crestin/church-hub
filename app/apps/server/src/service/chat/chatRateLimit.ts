/** At most this many messages per sender in the window. */
const MAX_MESSAGES = 5
const WINDOW_MS = 10_000

const sentAt = new Map<string, number[]>()

/**
 * Seconds the sender must wait before sending again (0: may send now);
 * a message allowed is counted.
 */
export function takeChatSendSlot(sender: string, now = Date.now()): number {
  const recent = (sentAt.get(sender) ?? []).filter(
    (time) => now - time < WINDOW_MS,
  )
  const [oldest] = recent
  if (recent.length >= MAX_MESSAGES && oldest !== undefined) {
    sentAt.set(sender, recent)
    return Math.ceil((oldest + WINDOW_MS - now) / 1000)
  }
  recent.push(now)
  sentAt.set(sender, recent)
  return 0
}
