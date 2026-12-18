import { MixingInputError } from '../../console/mixingErrors'

/** An agent's lease is at most this long; it renews it to keep watching. */
export const MAX_LEASE_SECONDS = 3600
/** At most this many hold a lease at once, each named in at most MAX_HOLDER characters. */
export const MAX_LEASES = 20
export const MAX_HOLDER = 100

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

/**
 * How long watching goes on after the last page stops (hidden, closed): a
 * tab hidden and shown again, or a page reloaded, neither stops nor resumes
 * it, so the console isn't read in full each time.
 */
export const PAGE_GRACE_MS = 5000

let countTimelines: () => number = () => 0
const leases = new Map<string, number>()
const listeners = new Set<Listener>()
let lastWatched = false
let expiry: ReturnType<typeof setTimeout> | null = null
/** Until when watching lingers after the last page left (0: it doesn't). */
let graceUntil = 0

function dropExpired(now = Date.now()): void {
  for (const [holder, expiresAt] of leases) {
    if (expiresAt <= now) leases.delete(holder)
  }
}

function anyWatcher(): boolean {
  dropExpired()
  return countTimelines() > 0 || leases.size > 0
}

export function isWatched(): boolean {
  return anyWatcher() || Date.now() < graceUntil
}

/**
 * Tells the listeners when watching starts or stops, and wakes at the next
 * lease's end or the grace's. `pageLeft`: the last page stopped watching,
 * which lingers for PAGE_GRACE_MS; a lease let go stops at once.
 */
function update(pageLeft = false): void {
  const now = Date.now()
  if (anyWatcher()) graceUntil = 0
  else if (pageLeft && lastWatched && graceUntil === 0) {
    graceUntil = now + PAGE_GRACE_MS
  } else if (now >= graceUntil) graceUntil = 0
  const watched = isWatched()
  if (expiry) clearTimeout(expiry)
  expiry = null
  const wakes = [...leases.values(), ...(graceUntil ? [graceUntil] : [])]
  if (wakes.length > 0) {
    const next = Math.min(...wakes) - now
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
  update(true)
}

/**
 * Watches the console's own moves for `seconds` (at most an hour) on
 * behalf of `holder` (an agent run): renew it to keep watching. CH-259:
 * nobody watching, nothing is logged or streamed but the locks.
 */
export function holdWatchLease(holder: string, seconds: number): WatchLease {
  if (holder.length > MAX_HOLDER) {
    throw new MixingInputError(`\`holder\` is at most ${MAX_HOLDER} characters`)
  }
  dropExpired()
  if (!leases.has(holder) && leases.size >= MAX_LEASES) {
    throw new MixingInputError(
      `At most ${MAX_LEASES} watch at once: let one go first`,
    )
  }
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
