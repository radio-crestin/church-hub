/** A Web Lock this page holds until it lets it go, or another tab steals it. */
export interface HeldLock {
  release: () => void
  /** Settles if another tab steals the lock. */
  lost: Promise<void>
}

/**
 * Asks for the Web Lock `name` and holds it until `release()` or the
 * page's end. Null when it isn't granted: `ifAvailable` and another holds
 * it, or `signal` aborted the wait (a timeout); otherwise it waits its
 * turn.
 */
export function requestLock(
  name: string,
  options: LockOptions = {},
): Promise<HeldLock | null> {
  return new Promise((resolve) => {
    let granted = false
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
        granted = true
        return new Promise<void>((release) => resolve({ release, lost }))
      })
      // Rejected when another tab steals it (AbortError), or when `signal`
      // ends the wait before it is granted.
      .catch(() => (granted ? markLost() : resolve(null)))
  })
}

/** Holds `name` shared, waiting at most `ms`; null past that. */
export const requestSharedLock = (name: string, ms: number) =>
  requestLock(name, { mode: 'shared', signal: AbortSignal.timeout(ms) })

/** Whether this browser's tabs can share one server (Web Locks, BroadcastChannel). */
export const tabsCanShare = () =>
  'locks' in navigator && typeof BroadcastChannel !== 'undefined'
