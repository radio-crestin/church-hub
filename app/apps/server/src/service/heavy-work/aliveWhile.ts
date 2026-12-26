import type { HeavyWork } from './types'

const SAY_EVERY_MS = 2_000
const STUCK_AFTER_MS = 60_000

/**
 * For a job that mostly waits for the network, where each request gives up
 * by itself: it counts as stuck only once its process stops turning, however
 * slow the line is.
 */
export async function aliveWhile<T>(
  work: HeavyWork,
  run: () => Promise<T>,
): Promise<T> {
  const saying = setInterval(() => work.expect(STUCK_AFTER_MS), SAY_EVERY_MS)
  try {
    return await run()
  } finally {
    clearInterval(saying)
  }
}
