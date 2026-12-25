/** What one ping told of the church computer's clock. */
interface Sample {
  /** How far that clock is ahead of this device's (ms). */
  offset: number
  /** The shorter the round trip, the surer the offset. */
  roundTrip: number
}

const SAMPLES_KEPT = 5

let samples: Sample[] = []
let offset = 0

/**
 * Notes a ping's answer: `now` is the server's clock as it answered, halfway
 * between the ping leaving and the answer arriving.
 */
export function sampleServerClock(
  now: number,
  sentAt: number,
  receivedAt = Date.now(),
): void {
  const sample = {
    offset: now - (sentAt + receivedAt) / 2,
    roundTrip: receivedAt - sentAt,
  }
  samples = [sample, ...samples].slice(0, SAMPLES_KEPT)
  offset = samples.reduce((best, s) =>
    s.roundTrip < best.roundTrip ? s : best,
  ).offset
}

/** Another connection, perhaps after a sleep: only its own answers count. */
export function restartServerClock(): void {
  samples = []
}

/** The church computer's time now (epoch ms), whatever this device's says. */
export function serverNow(): number {
  return Date.now() + offset
}
