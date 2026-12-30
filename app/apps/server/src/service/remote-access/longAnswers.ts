/**
 * Answers that take a while (a picture, a video, live events) under way at
 * once beside the devices' turns, for all devices together: each holds about
 * a megabyte for as long as its device doesn't take it.
 */
const MOST = 128

let underWay = 0

/** Takes a place for one, and answers what gives it back; null when all are taken. */
export function takeLongAnswer(): (() => void) | null {
  if (underWay >= MOST) return null
  underWay++
  return () => {
    underWay--
  }
}
