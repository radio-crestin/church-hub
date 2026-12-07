import type { LiveLease, LiveState } from './types'
import { retryDelay } from '../backend/retryDelay'

/** What the backend did with one published state. */
export type PublishOutcome =
  | { kind: 'accepted'; seq: number }
  /** The church PC holds the live state: this device only follows. */
  | { kind: 'pcLive'; lease: LiveLease | null }
  /** Refused for good (no permission, too large): never sent again. */
  | { kind: 'refused'; status: number }
  /** Not answered (offline, the backend down): sent again later. */
  | { kind: 'unreachable' }

interface Pending {
  id: string
  state: LiveState
}

const RETRY_BACKOFF = { firstMs: 500, maxMs: 10_000 }

/**
 * Sends this device's live states to the backend one at a time, newest
 * first: a change made while one is on its way replaces any other still
 * waiting, so a quick run of slides sends at most two. One the backend
 * didn't answer is sent again with a growing pause, unless a newer one
 * came. `onOutcome` hears what became of each sent state.
 */
export function createLivePublisher(
  send: (pending: Pending) => Promise<PublishOutcome>,
  onOutcome: (pending: Pending, outcome: PublishOutcome) => void,
) {
  let pending: Pending | null = null
  let sending = false
  let failures = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  let stopped = false

  async function sendNext(): Promise<void> {
    if (sending || stopped || !pending) return
    const next = pending
    pending = null
    sending = true
    const outcome = await send(next)
    sending = false
    if (stopped) return
    if (outcome.kind === 'unreachable') {
      pending ??= next
      failures++
      retry = setTimeout(
        () => void sendNext(),
        retryDelay(failures, RETRY_BACKOFF),
      )
    } else {
      failures = 0
      onOutcome(next, outcome)
      void sendNext()
    }
  }

  return {
    publish(id: string, state: LiveState): void {
      pending = { id, state }
      clearTimeout(retry)
      void sendNext()
    },
    /** Another device's newer state is on the screens: ours is stale. */
    dropPending(): void {
      pending = null
    },
    hasPending: () => pending !== null || sending,
    stop(): void {
      stopped = true
      pending = null
      clearTimeout(retry)
    },
  }
}

export type LivePublisher = ReturnType<typeof createLivePublisher>
