/**
 * A sliding window: `take(key)` answers the seconds `key` must wait before
 * acting again (0: may act now, and the act is counted).
 */
function createSlidingWindow(max: number, windowMs: number) {
  const actedAt = new Map<string, number[]>()
  return (key: string, now = Date.now()): number => {
    const recent = (actedAt.get(key) ?? []).filter(
      (time) => now - time < windowMs,
    )
    actedAt.set(key, recent)
    const [oldest] = recent
    if (recent.length >= max && oldest !== undefined) {
      return Math.ceil((oldest + windowMs - now) / 1000)
    }
    recent.push(now)
    return 0
  }
}

/** At most 5 messages per sender in 10 seconds. */
export const takeChatSendSlot = createSlidingWindow(5, 10_000)

const guestBurst = createSlidingWindow(5, 10_000)
const guestHour = createSlidingWindow(60, 60 * 60 * 1000)

/**
 * A guest link's guests together: 5 messages in 10 seconds, 60 in an hour,
 * so a link that got around can't flood the room.
 */
export function takeGuestSendSlot(linkId: string, now = Date.now()): number {
  const hour = guestHour(linkId, now)
  if (hour > 0) return hour
  return guestBurst(linkId, now)
}
