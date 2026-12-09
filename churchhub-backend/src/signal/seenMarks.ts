/** Rooms remembered at most: past it the longest unmarked is forgotten. */
export const MAX_MARKS = 10_000

/** When this process last marked each room seen, oldest first. */
const markedAt = new Map<string, number>()

/** Whether this process marked the room seen within the last `ms`. */
export function markedWithin(secret: string, now: number, ms: number) {
  const at = markedAt.get(secret)
  return at !== undefined && now - at < ms
}

/** Remembers a mark, in at most MAX_MARKS rooms (least recently marked out). */
export function rememberMark(secret: string, now: number) {
  markedAt.delete(secret)
  markedAt.set(secret, now)
  if (markedAt.size <= MAX_MARKS) return
  const oldest = markedAt.keys().next().value
  if (oldest !== undefined) markedAt.delete(oldest)
}

export function forgetMark(secret: string) {
  markedAt.delete(secret)
}
