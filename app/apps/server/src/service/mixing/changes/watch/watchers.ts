/** An agent's lease is at most this long; it renews it to keep watching. */
export const MAX_LEASE_SECONDS = 3600

export interface WatchLease {
  holder: string
  /** Unix ms. */
  expiresAt: number
}

export interface WatchStatus {
  /** Someone watches: the console's own moves are logged and streamed. */
  watched: boolean
  /** Pages with the Changes view open. */
  timelines: number
  leases: WatchLease[]
}

type Listener = (watched: boolean) => void

let countTimelines: () => number = () => 0
const leases = new Map<string, number>()
const listeners = new Set<Listener>()
let lastWatched = false
let expiry: ReturnType<typeof setTimeout> | null = null

function dropExpired(now = Date.now()): void {
  for (const [holder, expiresAt] of leases) {
    if (expiresAt <= now) leases.delete(holder)
  }
}

export function isWatched(): boolean {
  dropExpired()
  return countTimelines() > 0 || leases.size > 0
}

/** Tells the listeners when watching starts or stops, and wakes at the next lease's end. */
function update(): void {
  const watched = isWatched()
  if (expiry) clearTimeout(expiry)
  expiry = null
  if (leases.size > 0) {
    const next = Math.min(...leases.values()) - Date.now()
    expiry = setTimeout(update, Math.max(next, 0) + 10)
    expiry.unref?.()
  }
  if (watched === lastWatched) return
  lastWatched = watched
  for (const listener of listeners) listener(watched)
}

/** Watching started (true) or stopped (false); returns the unsubscribe. */
export function onWatchChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The WebSocket's count of pages with the Changes view open; call timelinesChanged when it may differ. */
export function countTimelinesWith(count: () => number): void {
  countTimelines = count
}

export function timelinesChanged(): void {
  update()
}

/**
 * Watches the console's own moves for `seconds` (at most an hour) on
 * behalf of `holder` (an agent run): renew it to keep watching. CH-259:
 * nobody watching, nothing is logged or streamed but the locks.
 */
export function holdWatchLease(holder: string, seconds: number): WatchLease {
  const expiresAt =
    Date.now() + Math.min(Math.max(seconds, 1), MAX_LEASE_SECONDS) * 1000
  leases.set(holder, expiresAt)
  update()
  return { holder, expiresAt }
}

export function releaseWatchLease(holder: string): boolean {
  const had = leases.delete(holder)
  update()
  return had
}

export function watchStatus(): WatchStatus {
  const watched = isWatched()
  return {
    watched,
    timelines: countTimelines(),
    leases: [...leases].map(([holder, expiresAt]) => ({ holder, expiresAt })),
  }
}
