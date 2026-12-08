/** A Web Lock this page holds until it lets it go, or another tab steals it. */
export interface HeldLock {
  release: () => void
  /** Settles if another tab steals the lock. */
  lost: Promise<void>
}

/**
 * Asks for the Web Lock `name` and holds it until `release()` or the
 * page's end. Null when `ifAvailable` and another holds it; otherwise it
 * waits its turn.
 */
export function requestLock(
  name: string,
  options: LockOptions = {},
): Promise<HeldLock | null> {
  return new Promise((resolve) => {
    let markLost = () => {}
    const lost = new Promise<void>((settle) => {
      markLost = settle
    })
    navigator.locks
      .request(name, options, (lock) => {
        if (!lock) {
          resolve(null)
          return
        }
        return new Promise<void>((release) => resolve({ release, lost }))
      })
      // Rejected (AbortError) when another tab steals it.
      .catch(markLost)
  })
}

/** Whether this browser's tabs can share one server (Web Locks, BroadcastChannel). */
export const tabsCanShare = () =>
  'locks' in navigator && typeof BroadcastChannel !== 'undefined'
