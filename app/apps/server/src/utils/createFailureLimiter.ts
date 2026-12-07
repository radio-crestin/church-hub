/**
 * Counts failures by key in a sliding window: once `maxFailures` happened
 * within `windowMs`, the key waits until the oldest of them leaves it.
 */
export function createFailureLimiter(maxFailures: number, windowMs: number) {
  const failures = new Map<string, number[]>()

  const recent = (key: string, now: number) => {
    const kept = (failures.get(key) ?? []).filter((t) => now - t < windowMs)
    if (kept.length) failures.set(key, kept)
    else failures.delete(key)
    return kept
  }

  return {
    /** Seconds before `key` may try again, or 0. */
    retryAfter(key: string): number {
      const now = Date.now()
      const times = recent(key, now)
      if (times.length < maxFailures) return 0
      return Math.ceil((windowMs - (now - (times[0] ?? now))) / 1000)
    },
    /** Counts a failure of `key`. */
    record(key: string) {
      const now = Date.now()
      failures.set(key, [...recent(key, now), now])
    },
  }
}
