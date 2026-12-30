/**
 * How much of what waits for devices goes out in one round of the event loop,
 * all links together: a few milliseconds of work. Less, and a device a long
 * way off gets a fraction of what its network carries: it says what it got in
 * one go, and only this much took its place.
 */
const ROUND_CHARS = 64 * 1024

let sent = 0

/** Takes `size` of the round under way; false: it is used up, wait for a turn (nextTurn). */
export function takeOfRound(size: number): boolean {
  if (sent >= ROUND_CHARS) return false
  if (sent === 0) {
    setImmediate(() => {
      sent = 0
    })
  }
  sent += size
  return true
}
